"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useMemo, useState } from "react";

import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import { IconCalendar, IconEdit, IconPlus, IconTrash } from "@/components/panel/icons";
import { PanelModal } from "@/components/panel/ui";
import {
  Field,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import {
  IconControl,
  IconDesparasitacion,
  IconMedicacionRec,
  IconRecordatorio,
  IconTurno,
  IconVacuna,
} from "@/components/tutor/recordatorioIcons";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  diasHastaFecha,
  enVentanaRecordatorio,
  etiquetaDiasVencimiento,
} from "@/lib/chapitas/recordatoriosVentana";
import {
  actualizarRecordatorioTutor,
  crearRecordatorioTutor,
  eliminarRecordatorioTutor,
  historialClinicoTutor,
  listarCitasTutor,
  listarMascotasTutorCompletas,
} from "@/lib/chapitas/tutorPortal";
import { showErrorToast, showSuccessToast } from "@/lib/toastBus";

/** Quita marcas internas `[esquema:…]` del texto visible. */
function detalleVisible(texto) {
  return String(texto || "")
    .replace(/\s*\[esquema:[^\]]*\]/gi, "")
    .trim();
}

function fechaSortKey(value) {
  if (!value) return "9999-12-31";
  return String(value).slice(0, 10);
}

function petName(row) {
  return row?.mascota_nombre || row?.clinica_pacientes?.nombre || "Mascota";
}

function petEspecie(row, petsByKey) {
  const fromRow =
    row?.especie ||
    row?.clinica_pacientes?.especie ||
    row?.mascota_especie ||
    null;
  if (fromRow) return fromRow;
  const key = row?.mascota_id || row?.paciente_id || row?.chapita_id;
  if (key && petsByKey?.has(key)) return petsByKey.get(key)?.especie || null;
  const byName = [...(petsByKey?.values?.() || [])].find(
    (p) => p.nombre && p.nombre === petName(row),
  );
  return byName?.especie || null;
}

function petKeyFromRow(row) {
  return row?.mascota_id || row?.paciente_id || "";
}

function tipoLabel(tipo) {
  if (tipo === "medicacion") return "Medicación";
  if (tipo === "control") return "Control";
  if (tipo === "vacuna") return "Vacuna";
  if (tipo === "desparasitacion") return "Desparasitación";
  if (tipo === "turno") return "Turno";
  return "Recordatorio";
}

function tipoKeyFromLabel(label) {
  const t = String(label || "").toLowerCase();
  if (t.includes("vacuna")) return "vacuna";
  if (t.includes("desparas")) return "desparasitacion";
  if (t.includes("control")) return "control";
  if (t.includes("medic")) return "medicacion";
  if (t.includes("turno")) return "turno";
  return "otro";
}

function formatFechaCorta(value) {
  if (!value) return "—";
  const raw = String(value).slice(0, 10);
  const d = new Date(`${raw}T12:00:00`);
  if (Number.isNaN(d.getTime())) return formatDate(raw);
  return d.toLocaleDateString("es-AR", {
    day: "2-digit",
    month: "short",
    year: "2-digit",
  });
}

function diasCortos(dias) {
  if (dias == null) return "—";
  if (dias === 0) return "Hoy";
  if (dias === 1) return "1 día";
  return `${dias} días`;
}

function fechaInputValue(value) {
  if (!value) return "";
  return String(value).slice(0, 10);
}

function IconShieldCheck({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3Z" strokeLinejoin="round" />
      <path d="m9 12 2 2 4-4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const TIPO_STYLE = {
  control: {
    wrap: "bg-emerald-50 text-emerald-700",
    label: "text-emerald-700",
    Icon: IconControl,
  },
  vacuna: {
    wrap: "bg-orange-50 text-[#F26419]",
    label: "text-[#F26419]",
    Icon: IconVacuna,
  },
  desparasitacion: {
    wrap: "bg-sky-50 text-sky-700",
    label: "text-sky-700",
    Icon: IconDesparasitacion,
  },
  medicacion: {
    wrap: "bg-violet-50 text-violet-700",
    label: "text-violet-700",
    Icon: IconMedicacionRec,
  },
  turno: {
    wrap: "bg-[#FFF1E8] text-[#F26419]",
    label: "text-[#F26419]",
    Icon: IconTurno,
  },
  otro: {
    wrap: "bg-slate-100 text-slate-600",
    label: "text-slate-600",
    Icon: IconRecordatorio,
  },
};

const TIPOS_MANUAL = [
  { id: "otro", label: "Otro" },
  { id: "control", label: "Control" },
  { id: "vacuna", label: "Vacuna" },
];

const cardSoft =
  "rounded-lg border border-slate-200/80 bg-white px-3 py-2.5 shadow-sm";

const actionBtnClass =
  "inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-[#F26419]";
const actionDangerBtnClass =
  "inline-flex size-7 items-center justify-center rounded-md text-slate-400 transition hover:bg-red-50 hover:text-red-600";

export default function RecordatoriosSection({ tutor }) {
  const [data, setData] = useState({
    mascotas: [],
    vacunas: [],
    desparasitaciones: [],
    recordatorios: [],
    citasProximas: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState(null);
  const [orden, setOrden] = useState("fecha");
  const [showAllMeds, setShowAllMeds] = useState(false);
  const [showAddMed, setShowAddMed] = useState(false);
  const [editingMed, setEditingMed] = useState(null);

  const reload = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
      setError("");
    }
    try {
      const [hist, pets, citas] = await Promise.all([
        historialClinicoTutor(tutor.id, tutor.email),
        listarMascotasTutorCompletas(tutor.id, tutor.email, {
          includeClinicos: false,
        }),
        listarCitasTutor(tutor.id, tutor.email),
      ]);
      setData({
        ...hist,
        mascotas: pets.mascotas || hist.mascotas || [],
        citasProximas: citas.proximas || [],
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar recordatorios.");
    } finally {
      if (!silent) setLoading(false);
    }
  }, [tutor.id, tutor.email]);

  function quitarRecordatorioLocal(recordatorioId) {
    if (!recordatorioId) return;
    setData((prev) => ({
      ...prev,
      recordatorios: (prev.recordatorios || []).filter(
        (r) => String(r.id) !== String(recordatorioId),
      ),
    }));
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      await reload();
      if (cancelled) return;
      fetch(
        `/api/cron/recordatorios-vencimiento?tutorId=${encodeURIComponent(tutor.id)}`,
        { method: "POST", keepalive: true },
      ).catch(() => {});
    })();
    return () => {
      cancelled = true;
    };
  }, [reload, tutor.id]);

  const petsByKey = useMemo(() => {
    const map = new Map();
    for (const m of data.mascotas || []) {
      if (m.chapita_id) map.set(m.chapita_id, m);
      if (m.paciente_clinico_id) map.set(m.paciente_clinico_id, m);
    }
    return map;
  }, [data.mascotas]);

  const medicacion = useMemo(() => {
    return (data.recordatorios || []).filter((r) => {
      if (r.tipo !== "medicacion") return false;
      if (r.activo === false) return false;
      if (r.de_por_vida || !r.fecha_proxima) return true;
      const dias = diasHastaFecha(r.fecha_proxima);
      return dias == null || dias >= 0;
    });
  }, [data.recordatorios]);

  const timeline = useMemo(() => {
    const rows = [];

    for (const v of data.vacunas || []) {
      if (!enVentanaRecordatorio(v.proxima_fecha)) continue;
      const dias = diasHastaFecha(v.proxima_fecha);
      rows.push({
        id: `vac-${v.origen || "c"}-${v.id}`,
        tipoKey: "vacuna",
        tipo: "Vacuna",
        mascota: petName(v),
        especie: petEspecie(v, petsByKey),
        title: v.nombre,
        detail: v.lote ? `Lote ${v.lote}` : "Refuerzo",
        date: v.proxima_fecha,
        dias,
        diasLabel: etiquetaDiasVencimiento(dias),
        origen: v.origen,
        sort: fechaSortKey(v.proxima_fecha),
      });
    }

    for (const d of data.desparasitaciones || []) {
      if (!enVentanaRecordatorio(d.proxima_fecha)) continue;
      const dias = diasHastaFecha(d.proxima_fecha);
      rows.push({
        id: `desp-${d.id}`,
        tipoKey: "desparasitacion",
        tipo: "Desparasitación",
        mascota: petName(d),
        especie: petEspecie(d, petsByKey),
        title: d.producto,
        detail: d.tipo || "Desparasitación",
        date: d.proxima_fecha,
        dias,
        diasLabel: etiquetaDiasVencimiento(dias),
        sort: fechaSortKey(d.proxima_fecha),
      });
    }

    for (const r of data.recordatorios || []) {
      const esMed = r.tipo === "medicacion";
      if (esMed && (r.de_por_vida || !r.fecha_proxima)) continue;
      const dias = diasHastaFecha(r.fecha_proxima);
      const visible =
        r.origen === "tutor" && !esMed
          ? dias != null && dias >= 0
          : enVentanaRecordatorio(r.fecha_proxima);
      if (!visible) continue;

      rows.push({
        id: `rec-${r.origen || "c"}-${r.id}`,
        // Medicación se edita/quita desde la sección Medicación.
        recordatorioId: r.origen === "tutor" && !esMed ? r.id : null,
        tipoKey: tipoKeyFromLabel(tipoLabel(r.tipo)),
        tipo: tipoLabel(r.tipo),
        mascota: petName(r),
        especie: petEspecie(r, petsByKey),
        title: r.titulo,
        detail: detalleVisible(r.detalle) || null,
        date: r.fecha_proxima,
        dias,
        diasLabel: etiquetaDiasVencimiento(dias),
        origen: r.origen,
        sort: fechaSortKey(r.fecha_proxima),
        editData:
          r.origen === "tutor" && !esMed
            ? {
                id: r.id,
                mascota_key: petKeyFromRow(r),
                tipo: r.tipo || "otro",
                titulo: r.titulo || "",
                detalle: r.detalle || "",
                fecha_proxima: fechaInputValue(r.fecha_proxima),
              }
            : null,
      });
    }

    for (const c of data.citasProximas || []) {
      const inicio = c.inicio ? String(c.inicio).slice(0, 10) : null;
      if (!enVentanaRecordatorio(inicio)) continue;
      const dias = diasHastaFecha(inicio);
      rows.push({
        id: `cita-${c.id}`,
        tipoKey: "turno",
        tipo: "Turno",
        mascota: petName(c),
        especie: petEspecie(c, petsByKey),
        title: c.clinicas?.nombre || "Clínica",
        detail: c.motivo || null,
        date: c.inicio,
        dateLabel: c.inicio ? formatDateTime(c.inicio) : null,
        dias,
        diasLabel: etiquetaDiasVencimiento(dias),
        sort: fechaSortKey(c.inicio),
      });
    }

    rows.sort((a, b) => {
      if (orden === "mascota") {
        const cmp = String(a.mascota).localeCompare(String(b.mascota), "es");
        if (cmp) return cmp;
      }
      if (orden === "tipo") {
        const cmp = String(a.tipo).localeCompare(String(b.tipo), "es");
        if (cmp) return cmp;
      }
      return a.sort.localeCompare(b.sort);
    });

    return rows;
  }, [
    data.vacunas,
    data.desparasitaciones,
    data.recordatorios,
    data.citasProximas,
    petsByKey,
    orden,
  ]);

  const pets = useMemo(
    () => (data.mascotas || []).filter((m) => m.chapita_id || m.paciente_clinico_id),
    [data.mascotas],
  );

  const medsVisibles = showAllMeds ? medicacion : medicacion.slice(0, 3);

  return (
    <div className="space-y-5">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Recordatorios
          </h1>
          <button
            type="button"
            aria-label="Agregar recordatorio"
            title="Agregar recordatorio"
            onClick={() => {
              if (pets.length === 0) {
                setError("Primero registrá una mascota para poder cargar un recordatorio.");
                return;
              }
              setEditing(null);
              setShowAdd(true);
              setError("");
            }}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f37021] text-white shadow-sm transition hover:bg-[#d85a12]"
          >
            <IconPlus className="h-4 w-4" />
          </button>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Organizá y no olvides lo importante para el cuidado de tus mascotas.
        </p>
      </div>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <RecordatorioForm
        open={Boolean(showAdd || editing)}
        tutor={tutor}
        pets={pets}
        initial={editing}
        onCancel={() => {
          setShowAdd(false);
          setEditing(null);
        }}
        onError={setError}
        onSaved={async () => {
          setShowAdd(false);
          setEditing(null);
          void reload({ silent: true });
        }}
      />

      <section className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <IconTurno className="h-3.5 w-3.5 text-[#F26419]" />
            Próximos recordatorios
          </h3>
          <label className="inline-flex items-center gap-1.5 text-xs text-slate-500">
            <span>Ordenar:</span>
            <OptionCombobox
              className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none focus:border-[#f37021] focus:ring-2 focus:ring-[#f37021]/20"
              value={orden}
              onChange={(e) => setOrden(e.target.value)}
            >
              <option value="fecha">Fecha</option>
              <option value="tipo">Tipo</option>
              <option value="mascota">Mascota</option>
            </OptionCombobox>
          </label>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando…</p>
        ) : timeline.length === 0 ? (
          <div className={`${cardSoft} text-center`}>
            <p className="text-sm font-medium text-slate-700">No hay vencimientos próximos</p>
            <p className="mt-0.5 text-xs text-slate-500">
              Tocá + para cargar un recordatorio.
            </p>
          </div>
        ) : (
          <ul className="space-y-1.5">
            {timeline.map((item) => (
              <li key={item.id}>
                <RecordatorioCard
                  item={item}
                  onEdit={
                    item.editData
                      ? () => {
                          setShowAdd(false);
                          setEditing(item.editData);
                          setError("");
                        }
                      : null
                  }
                  onDelete={
                    item.recordatorioId
                      ? async () => {
                          if (!(await confirmEliminar(`el recordatorio “${item.title}”`))) {
                            return;
                          }
                          const id = item.recordatorioId;
                          try {
                            quitarRecordatorioLocal(id);
                            if (editing?.id === id) setEditing(null);
                            await eliminarRecordatorioTutor(tutor.id, id);
                            showSuccessToast("Recordatorio eliminado.");
                          } catch (err) {
                            await reload({ silent: true });
                            showErrorToast(
                              err instanceof Error
                                ? err.message
                                : "No se pudo eliminar el recordatorio.",
                            );
                          }
                        }
                      : null
                  }
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <MedicacionCard
        tutor={tutor}
        mascotas={data.mascotas || []}
        items={medicacion}
        visibles={medsVisibles}
        showAll={showAllMeds}
        onToggleAll={() => setShowAllMeds((v) => !v)}
        showAdd={showAddMed}
        onShowAddChange={(open) => {
          setShowAddMed(open);
          if (open) setEditingMed(null);
        }}
        editing={editingMed}
        onEditingChange={setEditingMed}
        onChanged={() => reload({ silent: true })}
        onRemoveLocal={quitarRecordatorioLocal}
        onError={setError}
      />

      <p className="flex items-center justify-center gap-2 pb-2 text-center text-xs text-slate-400">
        <IconShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
        Cumplir con los recordatorios mejora la salud y el bienestar de tus mascotas.
      </p>
    </div>
  );
}

function RecordatorioCard({ item, onEdit, onDelete }) {
  const style = TIPO_STYLE[item.tipoKey] || TIPO_STYLE.otro;
  const Icon = style.Icon;

  return (
    <article className={cardSoft}>
      <div className="flex items-center gap-2.5">
        <div className="flex w-[3.75rem] shrink-0 flex-col items-center text-center">
          <span
            className={`inline-flex size-8 items-center justify-center rounded-lg ${style.wrap}`}
          >
            <Icon className="h-4 w-4" />
          </span>
          <p className={`mt-0.5 truncate text-[10px] font-semibold leading-tight ${style.label}`}>
            {item.tipo}
          </p>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <p className="truncate text-sm font-semibold text-slate-900">{item.mascota}</p>
            {item.especie ? (
              <span className="inline-flex rounded-full bg-emerald-50 px-1.5 py-px text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                {item.especie}
              </span>
            ) : null}
          </div>
          <p className="truncate text-xs text-slate-700">
            {item.title}
            {item.detail ? (
              <span className="text-slate-400"> · {item.detail}</span>
            ) : null}
          </p>
        </div>

        <div className="flex shrink-0 flex-col items-end gap-0.5">
          <p className="text-xs font-semibold text-[#F26419]">{diasCortos(item.dias)}</p>
          <p className="inline-flex items-center gap-0.5 text-[10px] text-slate-500">
            <IconCalendar className="h-3 w-3" />
            {item.dateLabel || formatFechaCorta(item.date)}
          </p>
          {onEdit || onDelete ? (
            <div className="mt-0.5 flex items-center">
              {onEdit ? (
                <button
                  type="button"
                  className={actionBtnClass}
                  onClick={onEdit}
                  aria-label="Editar recordatorio"
                  title="Editar"
                >
                  <IconEdit className="h-3.5 w-3.5" />
                </button>
              ) : null}
              {onDelete ? (
                <button
                  type="button"
                  className={actionDangerBtnClass}
                  onClick={onDelete}
                  aria-label="Quitar recordatorio"
                  title="Quitar"
                >
                  <IconTrash className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </article>
  );
}

function emptyRecordatorioForm(unicaKey = "") {
  return {
    mascota_key: unicaKey,
    tipo: "otro",
    titulo: "",
    detalle: "",
    fecha_proxima: "",
  };
}

function RecordatorioForm({ open, tutor, pets, initial, onCancel, onSaved, onError }) {
  const isEdit = Boolean(initial?.id);
  const unicaKey =
    pets.length === 1 ? pets[0].chapita_id || pets[0].paciente_clinico_id : "";
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(() => emptyRecordatorioForm(unicaKey));

  useEffect(() => {
    if (!open) return;
    if (initial?.id) {
      setForm({
        mascota_key: initial.mascota_key || unicaKey,
        tipo:
          initial.tipo && TIPOS_MANUAL.some((t) => t.id === initial.tipo)
            ? initial.tipo
            : "otro",
        titulo: initial.titulo || "",
        detalle: initial.detalle || "",
        fecha_proxima: initial.fecha_proxima || "",
      });
      return;
    }
    setForm(emptyRecordatorioForm(unicaKey));
  }, [open, initial, unicaKey]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!tutor?.id) return;
    const pet = pets.find(
      (m) => (m.chapita_id || m.paciente_clinico_id) === form.mascota_key,
    );
    if (!pet) {
      onError("Elegí una mascota.");
      return;
    }
    if (!form.fecha_proxima) {
      onError("Indicá la fecha del recordatorio.");
      return;
    }
    const titulo = form.titulo.trim();
    if (!(await confirmGuardar(`el recordatorio “${titulo}”`))) return;
    setSaving(true);
    onError("");
    try {
      const payload = {
        mascota_id: pet.chapita_id || null,
        paciente_id: pet.paciente_clinico_id || null,
        tipo: form.tipo || "otro",
        titulo,
        detalle: form.detalle,
        fecha_proxima: form.fecha_proxima,
        de_por_vida: false,
        horarios: [],
      };
      if (isEdit) {
        await actualizarRecordatorioTutor(tutor.id, initial.id, payload);
      } else {
        await crearRecordatorioTutor(tutor.id, payload);
      }
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar el recordatorio.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PanelModal
      open={Boolean(open && pets.length > 0)}
      onClose={onCancel}
      title={isEdit ? "Editar recordatorio" : "Nuevo recordatorio"}
      size="md"
      footer={
        <>
          <button
            type="button"
            className={secondaryBtnClass}
            onClick={onCancel}
            disabled={saving}
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="rec-manual-form"
            disabled={saving}
            className={primaryBtnClass}
          >
            {saving ? "…" : isEdit ? "Guardar cambios" : "Guardar recordatorio"}
          </button>
        </>
      }
    >
      <form id="rec-manual-form" onSubmit={handleSubmit} className="grid gap-3">
        <Field label="Mascota" id="rec-manual-mascota">
          <OptionCombobox
            id="rec-manual-mascota"
            required
            className={fieldClass}
            value={form.mascota_key}
            onChange={(e) => setForm((f) => ({ ...f, mascota_key: e.target.value }))}
          >
            <option value="">Elegí una mascota</option>
            {pets.map((m) => (
              <option
                key={m.chapita_id || m.paciente_clinico_id}
                value={m.chapita_id || m.paciente_clinico_id}
              >
                {m.nombre}
              </option>
            ))}
          </OptionCombobox>
        </Field>
        <Field label="Tipo" id="rec-manual-tipo">
          <OptionCombobox
            id="rec-manual-tipo"
            className={fieldClass}
            value={form.tipo}
            onChange={(e) => setForm((f) => ({ ...f, tipo: e.target.value }))}
          >
            {TIPOS_MANUAL.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </OptionCombobox>
        </Field>
        <Field label="Título" id="rec-manual-titulo">
          <input
            id="rec-manual-titulo"
            required
            className={fieldClass}
            value={form.titulo}
            onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
            placeholder="Ej. Control anual, baño, etc."
          />
        </Field>
        <Field label="Fecha" id="rec-manual-fecha">
          <input
            id="rec-manual-fecha"
            type="date"
            required
            className={fieldClass}
            value={form.fecha_proxima}
            onChange={(e) => setForm((f) => ({ ...f, fecha_proxima: e.target.value }))}
          />
        </Field>
        <Field label="Detalle (opcional)" id="rec-manual-det">
          <input
            id="rec-manual-det"
            className={fieldClass}
            value={form.detalle}
            onChange={(e) => setForm((f) => ({ ...f, detalle: e.target.value }))}
            placeholder="Notas…"
          />
        </Field>
      </form>
    </PanelModal>
  );
}

function MedicacionCard({
  tutor,
  mascotas,
  items,
  visibles,
  showAll,
  onToggleAll,
  showAdd,
  onShowAddChange,
  editing,
  onEditingChange,
  onRemoveLocal,
  onChanged,
  onError,
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    mascota_key: "",
    titulo: "",
    detalle: "",
    fecha_proxima: "",
    de_por_vida: false,
    horarios: [""],
  });

  const pets = useMemo(
    () => (mascotas || []).filter((m) => m.chapita_id || m.paciente_clinico_id),
    [mascotas],
  );
  const unicaMascotaKey =
    pets.length === 1 ? pets[0].chapita_id || pets[0].paciente_clinico_id : "";
  const isEdit = Boolean(editing?.id);
  const modalOpen = Boolean((showAdd || isEdit) && pets.length > 0);

  useEffect(() => {
    if (editing?.id) {
      setForm({
        mascota_key: petKeyFromRow(editing) || unicaMascotaKey,
        titulo: editing.titulo || "",
        detalle: editing.detalle || "",
        fecha_proxima: fechaInputValue(editing.fecha_proxima),
        de_por_vida: Boolean(editing.de_por_vida),
        horarios:
          Array.isArray(editing.horarios) && editing.horarios.length
            ? editing.horarios
            : [""],
      });
      return;
    }
    if (unicaMascotaKey) {
      setForm((f) => (f.mascota_key ? f : { ...f, mascota_key: unicaMascotaKey }));
    }
  }, [editing, unicaMascotaKey]);

  function resetForm() {
    setForm({
      mascota_key: pets.length === 1 ? pets[0].chapita_id || pets[0].paciente_clinico_id : "",
      titulo: "",
      detalle: "",
      fecha_proxima: "",
      de_por_vida: false,
      horarios: [""],
    });
  }

  function closeModal() {
    onShowAddChange(false);
    onEditingChange(null);
    resetForm();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!tutor?.id) return;
    const pet = pets.find(
      (m) => (m.chapita_id || m.paciente_clinico_id) === form.mascota_key,
    );
    if (!pet) {
      onError("Elegí una mascota.");
      return;
    }
    const titulo = form.titulo.trim();
    if (!(await confirmGuardar(`la medicación “${titulo}”`))) return;
    setSaving(true);
    onError("");
    try {
      const payload = {
        mascota_id: pet.chapita_id || null,
        paciente_id: pet.paciente_clinico_id || null,
        tipo: "medicacion",
        titulo,
        detalle: form.detalle,
        fecha_proxima: form.fecha_proxima || null,
        de_por_vida: form.de_por_vida,
        horarios: normalizeHorarios(form.horarios),
      };
      if (isEdit) {
        await actualizarRecordatorioTutor(tutor.id, editing.id, payload);
      } else {
        await crearRecordatorioTutor(tutor.id, payload);
      }
      onShowAddChange(false);
      onEditingChange(null);
      resetForm();
      showSuccessToast(isEdit ? "Medicación actualizada." : "Medicación agregada.");
      await onChanged();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo guardar la medicación.";
      onError(msg);
      showErrorToast(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <IconMedicacionRec className="h-3.5 w-3.5 text-[#F26419]" />
            Medicación
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Medicamentos activos y próximos a administrar.
          </p>
        </div>
        {items.length > 3 ? (
          <button
            type="button"
            className="text-xs font-medium text-[#F26419] hover:underline"
            onClick={onToggleAll}
          >
            {showAll ? "Ver menos" : "Ver todos >"}
          </button>
        ) : null}
      </div>

      {!items?.length ? (
        <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 bg-slate-50/80 px-4 py-6 text-center">
          <span className="mb-2 inline-flex size-10 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
            <IconMedicacionRec className="h-5 w-5" />
          </span>
          <p className="text-sm font-semibold text-slate-800">No hay medicamentos activos</p>
          <p className="mt-0.5 max-w-md text-xs text-slate-500">
            Cuando agregues medicamentos, aparecerán acá.
          </p>
          {pets.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Primero registrá una mascota para poder cargar medicación.
            </p>
          ) : (
            <button
              type="button"
              className={`${primaryBtnClass} mt-3`}
              onClick={() => {
                onEditingChange(null);
                onShowAddChange(true);
                onError("");
              }}
            >
              <IconPlus className="h-4 w-4" />
              Agregar medicamento
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-1.5">
          {visibles.map((r) => {
            const meta = [
              r.de_por_vida
                ? "De por vida"
                : r.fecha_proxima
                  ? `${etiquetaDiasVencimiento(diasHastaFecha(r.fecha_proxima))} · ${formatFechaCorta(r.fecha_proxima)}`
                  : null,
              formatHorariosLabel(r.horarios)
                ? `Horarios: ${formatHorariosLabel(r.horarios)}`
                : null,
              r.detalle || null,
            ]
              .filter(Boolean)
              .join(" · ");

            return (
              <li key={`${r.origen || "clinica"}-${r.id}`} className={cardSoft}>
                <div className="flex items-center gap-2.5">
                  <span
                    className={`inline-flex size-8 shrink-0 items-center justify-center rounded-lg ${TIPO_STYLE.medicacion.wrap}`}
                  >
                    <IconMedicacionRec className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {petName(r)} · {r.titulo}
                      </p>
                      <span className="inline-flex rounded-full bg-violet-50 px-1.5 py-px text-[10px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-600/15">
                        {r.origen === "tutor" ? "Tutor" : "Clínica"}
                      </span>
                    </div>
                    {meta ? (
                      <p className="truncate text-xs text-slate-500">{meta}</p>
                    ) : null}
                  </div>
                  {r.origen === "tutor" && tutor?.id ? (
                    <div className="flex shrink-0 items-center">
                      <button
                        type="button"
                        className={actionBtnClass}
                        aria-label="Editar medicación"
                        title="Editar"
                        onClick={() => {
                          onShowAddChange(false);
                          onEditingChange(r);
                          onError("");
                        }}
                      >
                        <IconEdit className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        className={actionDangerBtnClass}
                        aria-label="Quitar medicación"
                        title="Quitar"
                        onClick={async () => {
                          if (!(await confirmEliminar(`la medicación “${r.titulo}”`))) return;
                          try {
                            onRemoveLocal?.(r.id);
                            if (editing?.id === r.id) onEditingChange(null);
                            await eliminarRecordatorioTutor(tutor.id, r.id);
                            showSuccessToast("Medicación eliminada.");
                          } catch (err) {
                            await onChanged?.();
                            const msg =
                              err instanceof Error
                                ? err.message
                                : "No se pudo eliminar la medicación.";
                            onError(msg);
                            showErrorToast(msg);
                          }
                        }}
                      >
                        <IconTrash className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {pets.length > 0 && items.length > 0 ? (
        <button
          type="button"
          className={`${primaryBtnClass} w-full sm:w-auto`}
          onClick={() => {
            onEditingChange(null);
            resetForm();
            onShowAddChange(true);
            onError("");
          }}
        >
          <IconPlus className="h-4 w-4" />
          Agregar medicamento
        </button>
      ) : null}

      <PanelModal
        open={modalOpen}
        onClose={closeModal}
        title={isEdit ? "Editar medicamento" : "Agregar medicamento"}
        size="md"
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={closeModal}
              disabled={saving}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="rec-med-form"
              disabled={saving}
              className={primaryBtnClass}
            >
              {saving ? "…" : isEdit ? "Guardar cambios" : "Agregar medicación"}
            </button>
          </>
        }
      >
        <form id="rec-med-form" onSubmit={handleSubmit} className="grid gap-3">
          <Field label="Mascota" id="rec-med-mascota">
            <OptionCombobox
              id="rec-med-mascota"
              required
              className={fieldClass}
              value={form.mascota_key}
              onChange={(e) => setForm((f) => ({ ...f, mascota_key: e.target.value }))}
            >
              <option value="">Elegí una mascota</option>
              {pets.map((m) => (
                <option
                  key={m.chapita_id || m.paciente_clinico_id}
                  value={m.chapita_id || m.paciente_clinico_id}
                >
                  {m.nombre}
                </option>
              ))}
            </OptionCombobox>
          </Field>
          <Field label="Medicación" id="rec-med-titulo">
            <input
              id="rec-med-titulo"
              required
              className={fieldClass}
              value={form.titulo}
              onChange={(e) => setForm((f) => ({ ...f, titulo: e.target.value }))}
              placeholder="Nombre del medicamento"
            />
          </Field>
          <Field label="Detalle / indicaciones" id="rec-med-det">
            <input
              id="rec-med-det"
              className={fieldClass}
              value={form.detalle}
              onChange={(e) => setForm((f) => ({ ...f, detalle: e.target.value }))}
              placeholder="Dosis… (opcional)"
            />
          </Field>
          <MedicacionExtrasFields
            fieldClass={fieldClass}
            horarios={form.horarios}
            onHorariosChange={(horarios) => setForm((f) => ({ ...f, horarios }))}
            dePorVida={form.de_por_vida}
            onDePorVidaChange={(de_por_vida) =>
              setForm((f) => ({
                ...f,
                de_por_vida,
                fecha_proxima: de_por_vida ? "" : f.fecha_proxima,
              }))
            }
            fechaFin={form.fecha_proxima}
            onFechaFinChange={(fecha_proxima) => setForm((f) => ({ ...f, fecha_proxima }))}
            fechaFinLabel="Hasta / próxima fecha"
          />
        </form>
      </PanelModal>
    </section>
  );
}
