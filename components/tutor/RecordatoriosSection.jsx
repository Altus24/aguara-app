"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";

import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import {
  IconCalendar,
  IconPill,
  IconPlus,
} from "@/components/clinica/v3/icons";
import { V3Modal } from "@/components/clinica/v3/ui";
import {
  Field,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  diasHastaFecha,
  enVentanaRecordatorio,
  etiquetaDiasVencimiento,
} from "@/lib/chapitas/recordatoriosVentana";
import {
  crearRecordatorioTutor,
  eliminarRecordatorioTutor,
  historialClinicoTutor,
  listarCitasTutor,
  listarMascotasTutorCompletas,
} from "@/lib/chapitas/tutorPortal";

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

function IconSyringe({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="M14 3l7 7M16.5 5.5l-2 2M19.5 8.5l-2 2" strokeLinecap="round" />
      <path d="M13 8.5 4.5 17A2.1 2.1 0 0 0 7.5 20L16 11.5" strokeLinejoin="round" />
      <path d="M5 19l-2 2M11 10l2 2" strokeLinecap="round" />
    </svg>
  );
}

function IconHeart({ className = "h-5 w-5" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="1.7">
      <path
        d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconChevronRight({ className = "h-4 w-4" }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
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
    Icon: IconCalendar,
  },
  vacuna: {
    wrap: "bg-orange-50 text-[#F26419]",
    label: "text-[#F26419]",
    Icon: IconSyringe,
  },
  desparasitacion: {
    wrap: "bg-sky-50 text-sky-700",
    label: "text-sky-700",
    Icon: IconHeart,
  },
  medicacion: {
    wrap: "bg-violet-50 text-violet-700",
    label: "text-violet-700",
    Icon: IconPill,
  },
  turno: {
    wrap: "bg-[#FFF1E8] text-[#F26419]",
    label: "text-[#F26419]",
    Icon: IconCalendar,
  },
  otro: {
    wrap: "bg-slate-100 text-slate-600",
    label: "text-slate-600",
    Icon: IconCalendar,
  },
};

const TIPOS_MANUAL = [
  { id: "otro", label: "Otro" },
  { id: "control", label: "Control" },
  { id: "vacuna", label: "Vacuna" },
];

const cardSoft =
  "rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm sm:p-5";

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
  const [orden, setOrden] = useState("fecha");
  const [showAllMeds, setShowAllMeds] = useState(false);
  const [showAddMed, setShowAddMed] = useState(false);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [hist, pets, citas] = await Promise.all([
        historialClinicoTutor(tutor.id, tutor.email),
        listarMascotasTutorCompletas(tutor.id, tutor.email),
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
      setLoading(false);
    }
  }, [tutor.id, tutor.email]);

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
      // Medicación activa se lista siempre (no solo en la ventana de 7 días).
      if (r.de_por_vida || !r.fecha_proxima) return true;
      const dias = diasHastaFecha(r.fecha_proxima);
      // Ocultar solo si la fecha de fin ya pasó.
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
        href: v.mascota_id ? `/tutor/mascota/${encodeURIComponent(v.mascota_id)}` : null,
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
        href: d.mascota_id ? `/tutor/mascota/${encodeURIComponent(d.mascota_id)}` : null,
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
        recordatorioId: r.origen === "tutor" ? r.id : null,
        tipoKey: tipoKeyFromLabel(tipoLabel(r.tipo)),
        tipo: tipoLabel(r.tipo),
        mascota: petName(r),
        especie: petEspecie(r, petsByKey),
        title: r.titulo,
        detail: r.detalle || null,
        date: r.fecha_proxima,
        dias,
        diasLabel: etiquetaDiasVencimiento(dias),
        origen: r.origen,
        href: r.mascota_id ? `/tutor/mascota/${encodeURIComponent(r.mascota_id)}` : null,
        sort: fechaSortKey(r.fecha_proxima),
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
        href: null,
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Recordatorios
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Organizá y no olvides lo importante para el cuidado de tus mascotas.
          </p>
        </div>
        <button
          type="button"
          aria-label="Agregar recordatorio"
          title="Agregar recordatorio"
          aria-expanded={showAdd}
          onClick={() => {
            setShowAdd((v) => !v);
            setError("");
          }}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#f37021] text-white shadow-sm transition hover:bg-[#d85a12]"
        >
          {showAdd ? "×" : <IconPlus className="h-4 w-4" />}
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {showAdd ? (
        <AddRecordatorioForm
          tutor={tutor}
          pets={pets}
          onCancel={() => setShowAdd(false)}
          onError={setError}
          onSaved={async () => {
            setShowAdd(false);
            await reload();
          }}
        />
      ) : null}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <IconCalendar className="h-4 w-4 text-[#F26419]" />
            Próximos recordatorios
          </h3>
          <label className="inline-flex items-center gap-2 text-sm text-slate-500">
            <span>Ordenar por:</span>
            <select
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 outline-none focus:border-[#f37021] focus:ring-2 focus:ring-[#f37021]/20"
              value={orden}
              onChange={(e) => setOrden(e.target.value)}
            >
              <option value="fecha">Fecha</option>
              <option value="tipo">Tipo</option>
              <option value="mascota">Mascota</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando…</p>
        ) : timeline.length === 0 ? (
          <div className={`${cardSoft} text-center`}>
            <p className="text-sm font-medium text-slate-700">No hay vencimientos próximos</p>
            <p className="mt-1 text-sm text-slate-500">
              Tocá + para cargar un recordatorio.
            </p>
          </div>
        ) : (
          <ul className="space-y-3">
            {timeline.map((item) => (
              <li key={item.id}>
                <RecordatorioCard
                  item={item}
                  onDelete={
                    item.recordatorioId
                      ? async () => {
                          if (!(await confirmEliminar(`el recordatorio “${item.title}”`))) {
                            return;
                          }
                          try {
                            await eliminarRecordatorioTutor(tutor.id, item.recordatorioId);
                            await reload();
                          } catch (err) {
                            setError(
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
        onShowAddChange={setShowAddMed}
        onChanged={reload}
        onError={setError}
      />

      <p className="flex items-center justify-center gap-2 pb-2 text-center text-xs text-slate-400">
        <IconShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
        Cumplir con los recordatorios mejora la salud y el bienestar de tus mascotas.
      </p>
    </div>
  );
}

function RecordatorioCard({ item, onDelete }) {
  const style = TIPO_STYLE[item.tipoKey] || TIPO_STYLE.otro;
  const Icon = style.Icon;
  const body = (
    <article className={`${cardSoft} transition hover:border-[#F26419]/30`}>
      <div className="flex items-center gap-3 sm:gap-4">
        <div className="min-w-[4.75rem] shrink-0 text-center sm:min-w-[5.5rem]">
          <span
            className={`mx-auto inline-flex size-11 items-center justify-center rounded-xl ${style.wrap}`}
          >
            <Icon className="h-5 w-5" />
          </span>
          <p className={`mt-1.5 text-xs font-semibold ${style.label}`}>{item.tipo}</p>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="truncate text-base font-semibold text-slate-900">{item.mascota}</p>
            {item.especie ? (
              <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
                {item.especie}
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-sm text-slate-700">{item.title}</p>
          {item.detail ? (
            <p className="mt-0.5 truncate text-sm text-slate-500">{item.detail}</p>
          ) : null}
          {onDelete ? (
            <button
              type="button"
              className="mt-1 text-xs text-slate-400 underline hover:text-red-600"
              onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onDelete();
              }}
            >
              Quitar
            </button>
          ) : null}
        </div>

        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-[#F26419]">{diasCortos(item.dias)}</p>
          <p className="mt-1 inline-flex items-center justify-end gap-1 text-xs text-slate-500">
            <IconCalendar className="h-3.5 w-3.5" />
            {item.dateLabel || formatFechaCorta(item.date)}
          </p>
        </div>

        <span className="hidden text-slate-300 sm:inline-flex">
          <IconChevronRight className="h-4 w-4" />
        </span>
      </div>
    </article>
  );

  if (item.href) {
    return (
      <Link href={item.href} className="block">
        {body}
      </Link>
    );
  }
  return body;
}

function AddRecordatorioForm({ tutor, pets, onCancel, onSaved, onError }) {
  const unicaKey =
    pets.length === 1 ? pets[0].chapita_id || pets[0].paciente_clinico_id : "";
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    mascota_key: unicaKey,
    tipo: "otro",
    titulo: "",
    detalle: "",
    fecha_proxima: "",
  });

  useEffect(() => {
    if (unicaKey) {
      setForm((f) => (f.mascota_key ? f : { ...f, mascota_key: unicaKey }));
    }
  }, [unicaKey]);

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
    if (!(await confirmGuardar(`el recordatorio “${form.titulo.trim()}”`))) return;
    setSaving(true);
    onError("");
    try {
      await crearRecordatorioTutor(tutor.id, {
        mascota_id: pet.chapita_id || null,
        paciente_id: pet.paciente_clinico_id || null,
        tipo: form.tipo || "otro",
        titulo: form.titulo,
        detalle: form.detalle,
        fecha_proxima: form.fecha_proxima,
        de_por_vida: false,
        horarios: [],
      });
      await onSaved();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar el recordatorio.");
    } finally {
      setSaving(false);
    }
  }

  if (pets.length === 0) {
    return (
      <div className={cardSoft}>
        <p className="text-sm text-slate-500">
          Primero registrá una mascota para poder cargar un recordatorio.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardSoft} grid gap-3`}>
      <h3 className="font-semibold text-slate-900">Nuevo recordatorio</h3>
      <Field label="Mascota" id="rec-manual-mascota">
        <select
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
        </select>
      </Field>
      <Field label="Tipo" id="rec-manual-tipo">
        <select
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
        </select>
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
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtnClass}>
          {saving ? "…" : "Guardar recordatorio"}
        </button>
        <button type="button" className={secondaryBtnClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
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
  onChanged,
  onError,
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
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

  useEffect(() => {
    if (unicaMascotaKey) {
      setForm((f) => (f.mascota_key ? f : { ...f, mascota_key: unicaMascotaKey }));
    }
  }, [unicaMascotaKey]);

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
    if (!(await confirmGuardar(`la medicación “${form.titulo.trim()}”`))) return;
    setSaving(true);
    setMessage("");
    onError("");
    try {
      await crearRecordatorioTutor(tutor.id, {
        mascota_id: pet.chapita_id || null,
        paciente_id: pet.paciente_clinico_id || null,
        tipo: "medicacion",
        titulo: form.titulo,
        detalle: form.detalle,
        fecha_proxima: form.fecha_proxima || null,
        de_por_vida: form.de_por_vida,
        horarios: normalizeHorarios(form.horarios),
      });
      setForm({
        mascota_key: pets.length === 1 ? pets[0].chapita_id || pets[0].paciente_clinico_id : "",
        titulo: "",
        detalle: "",
        fecha_proxima: "",
        de_por_vida: false,
        horarios: [""],
      });
      setMessage("Medicación agregada.");
      onShowAddChange(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar la medicación.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
            <IconPill className="h-4 w-4 text-[#F26419]" />
            Medicación
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            Medicamentos activos y próximos a administrar.
          </p>
        </div>
        {items.length > 3 ? (
          <button
            type="button"
            className="text-sm font-medium text-[#F26419] hover:underline"
            onClick={onToggleAll}
          >
            {showAll ? "Ver menos" : "Ver todos los medicamentos >"}
          </button>
        ) : null}
      </div>

      {!items?.length ? (
        <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-200 bg-slate-50/80 px-5 py-10 text-center">
          <span className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-white text-slate-400 shadow-sm ring-1 ring-slate-200">
            <IconPill className="h-6 w-6" />
          </span>
          <p className="text-sm font-semibold text-slate-800">No hay medicamentos activos</p>
          <p className="mt-1 max-w-md text-sm text-slate-500">
            Cuando agregues medicamentos para tus mascotas, aparecerán aquí para que lleves un
            mejor control.
          </p>
          {pets.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              Primero registrá una mascota para poder cargar medicación.
            </p>
          ) : (
            <button
              type="button"
              className={`${primaryBtnClass} mt-5`}
              onClick={() => {
                onShowAddChange(true);
                setMessage("");
                onError("");
              }}
            >
              <IconPlus className="h-4 w-4" />
              Agregar medicamento
            </button>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {visibles.map((r) => (
            <li key={`${r.origen || "clinica"}-${r.id}`} className={cardSoft}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-slate-900">
                      {petName(r)} · {r.titulo}
                    </p>
                    <span className="inline-flex rounded-full bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700 ring-1 ring-inset ring-violet-600/15">
                      Medicación
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {r.origen === "tutor" ? "Cargado por vos" : "Cargado por la clínica"}
                  </p>
                  {r.de_por_vida ? (
                    <p className="mt-1 text-sm font-medium text-[#F26419]">De por vida</p>
                  ) : r.fecha_proxima ? (
                    <p className="mt-1 text-sm text-slate-600">
                      <span className="font-medium text-[#F26419]">
                        {etiquetaDiasVencimiento(diasHastaFecha(r.fecha_proxima))}
                      </span>
                      {" · "}
                      {formatFechaCorta(r.fecha_proxima)}
                    </p>
                  ) : null}
                  {formatHorariosLabel(r.horarios) ? (
                    <p className="text-sm text-slate-600">
                      Horarios: {formatHorariosLabel(r.horarios)}
                    </p>
                  ) : null}
                  {r.detalle ? <p className="text-sm text-slate-500">{r.detalle}</p> : null}
                </div>
                {r.origen === "tutor" && tutor?.id ? (
                  <button
                    type="button"
                    className="text-xs text-slate-400 underline hover:text-red-600"
                    onClick={async () => {
                      if (!(await confirmEliminar(`la medicación “${r.titulo}”`))) return;
                      try {
                        await eliminarRecordatorioTutor(tutor.id, r.id);
                        await onChanged();
                      } catch (err) {
                        onError(
                          err instanceof Error
                            ? err.message
                            : "No se pudo eliminar la medicación.",
                        );
                      }
                    }}
                  >
                    Quitar
                  </button>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}

      {pets.length > 0 && items.length > 0 ? (
        <button
          type="button"
          className={`${primaryBtnClass} w-full sm:w-auto`}
          onClick={() => {
            onShowAddChange(true);
            setMessage("");
            onError("");
          }}
        >
          <IconPlus className="h-4 w-4" />
          Agregar medicamento
        </button>
      ) : null}

      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <V3Modal
        open={Boolean(showAdd && pets.length > 0)}
        onClose={() => onShowAddChange(false)}
        title="Agregar medicamento"
        size="md"
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => onShowAddChange(false)}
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
              {saving ? "…" : "Agregar medicación"}
            </button>
          </>
        }
      >
        <form id="rec-med-form" onSubmit={handleSubmit} className="grid gap-3">
          <Field label="Mascota" id="rec-med-mascota">
            <select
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
            </select>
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
      </V3Modal>
    </section>
  );
}
