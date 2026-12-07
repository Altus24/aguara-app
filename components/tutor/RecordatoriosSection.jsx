"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import {
  Field,
  cardClass,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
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

function tipoLabel(tipo) {
  if (tipo === "medicacion") return "Medicación";
  if (tipo === "control") return "Control";
  if (tipo === "vacuna") return "Vacuna";
  return "Recordatorio";
}

const TIPOS_MANUAL = [
  { id: "otro", label: "Otro" },
  { id: "control", label: "Control" },
  { id: "vacuna", label: "Vacuna" },
];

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

  const medicacion = useMemo(() => {
    return (data.recordatorios || []).filter((r) => {
      if (r.tipo !== "medicacion") return false;
      if (r.de_por_vida) return true;
      if (!r.fecha_proxima) return true;
      return enVentanaRecordatorio(r.fecha_proxima);
    });
  }, [data.recordatorios]);

  const timeline = useMemo(() => {
    const rows = [];

    for (const v of data.vacunas || []) {
      if (!enVentanaRecordatorio(v.proxima_fecha)) continue;
      const dias = diasHastaFecha(v.proxima_fecha);
      rows.push({
        id: `vac-${v.origen || "c"}-${v.id}`,
        tipo: "Vacuna",
        title: `${petName(v)} · ${v.nombre}`,
        date: v.proxima_fecha,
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
        tipo: "Desparasitación",
        title: `${petName(d)} · ${d.producto}`,
        date: d.proxima_fecha,
        diasLabel: etiquetaDiasVencimiento(dias),
        sort: fechaSortKey(d.proxima_fecha),
      });
    }

    for (const r of data.recordatorios || []) {
      const esMed = r.tipo === "medicacion";
      // Medicación sin fecha o de por vida: solo en la sección Medicación.
      if (esMed && (r.de_por_vida || !r.fecha_proxima)) continue;
      const dias = diasHastaFecha(r.fecha_proxima);
      // Los del tutor se listan aunque estén más allá de 7 días (si no están vencidos).
      const visible =
        r.origen === "tutor" && !esMed
          ? dias != null && dias >= 0
          : enVentanaRecordatorio(r.fecha_proxima);
      if (!visible) continue;

      rows.push({
        id: `rec-${r.origen || "c"}-${r.id}`,
        recordatorioId: r.origen === "tutor" ? r.id : null,
        tipo: tipoLabel(r.tipo),
        title: `${petName(r)} · ${r.titulo}`,
        date: r.fecha_proxima,
        diasLabel: etiquetaDiasVencimiento(dias),
        detail: r.detalle,
        origen: r.origen,
        sort: fechaSortKey(r.fecha_proxima),
      });
    }

    for (const c of data.citasProximas || []) {
      const inicio = c.inicio ? String(c.inicio).slice(0, 10) : null;
      if (!enVentanaRecordatorio(inicio)) continue;
      const dias = diasHastaFecha(inicio);
      rows.push({
        id: `cita-${c.id}`,
        tipo: "Turno",
        title: `${petName(c)} · ${c.clinicas?.nombre || "Clínica"}`,
        date: c.inicio,
        dateLabel: c.inicio ? formatDateTime(c.inicio) : null,
        diasLabel: etiquetaDiasVencimiento(dias),
        detail: c.motivo || null,
        sort: fechaSortKey(c.inicio),
      });
    }

    return rows.sort((a, b) => a.sort.localeCompare(b.sort));
  }, [data.vacunas, data.desparasitaciones, data.recordatorios, data.citasProximas]);

  const pets = useMemo(
    () => (data.mascotas || []).filter((m) => m.chapita_id || m.paciente_clinico_id),
    [data.mascotas],
  );

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-aguara-ink">Recordatorios</h2>
          <p className="text-sm text-stone-500">
            Vencimientos de los próximos 7 días. Te avisamos por push con los días restantes.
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
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f37021] text-xl font-semibold leading-none text-white shadow-sm transition hover:bg-[#d85a12]"
        >
          {showAdd ? "×" : "+"}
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

      {loading ? <p className="text-sm text-stone-500">Cargando…</p> : null}

      <div className={cardClass}>
        <h3 className="font-semibold text-aguara-ink">Próximos vencimientos</h3>
        {!loading && timeline.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            No hay vencimientos próximos. Tocá + para cargar uno.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-stone-100">
            {timeline.map((item) => (
              <li
                key={item.id}
                className="flex flex-wrap items-start justify-between gap-2 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-aguara-orange">
                    {item.tipo}
                  </p>
                  <p className="font-medium text-aguara-ink">{item.title}</p>
                  {item.origen === "tutor" || item.origen === "clinica" ? (
                    <p className="text-xs text-stone-500">
                      {item.origen === "tutor" ? "cargado por vos" : "cargado por la clínica"}
                    </p>
                  ) : null}
                  {item.detail ? <p className="text-stone-500">{item.detail}</p> : null}
                  {item.recordatorioId ? (
                    <button
                      type="button"
                      className="mt-1 text-xs text-stone-500 underline"
                      onClick={async () => {
                        if (!(await confirmEliminar(`el recordatorio “${item.title}”`))) return;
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
                      }}
                    >
                      Quitar
                    </button>
                  ) : null}
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-medium text-aguara-ink">{item.diasLabel || "—"}</p>
                  <p className="text-stone-600">
                    {item.dateLabel ||
                      (item.date ? formatDate(String(item.date).slice(0, 10)) : "—")}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <MedicacionCard
        tutor={tutor}
        mascotas={data.mascotas || []}
        items={medicacion}
        onChanged={reload}
        onError={setError}
      />
    </div>
  );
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
      <div className={cardClass}>
        <p className="text-sm text-stone-500">
          Primero registrá una mascota para poder cargar un recordatorio.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} grid gap-3`}>
      <h3 className="font-semibold text-aguara-ink">Nuevo recordatorio</h3>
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
        <button
          type="button"
          className="rounded-xl px-4 py-2 text-sm text-stone-500 hover:bg-stone-100"
          onClick={onCancel}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

function MedicacionCard({ tutor, mascotas, items, onChanged, onError }) {
  const [showAdd, setShowAdd] = useState(false);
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
      setShowAdd(false);
      await onChanged();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar la medicación.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className={cardClass}>
      <h3 className="font-semibold text-aguara-ink">Medicación</h3>
      <p className="mt-1 text-sm text-stone-500">
        Podés cargarla vos o la clínica desde la historia clínica.
      </p>

      {!items?.length ? (
        <p className="mt-3 text-sm text-stone-500">Sin medicación activa.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {items.map((r) => (
            <li
              key={`${r.origen || "clinica"}-${r.id}`}
              className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-aguara-cream/40 px-3 py-2 text-sm"
            >
              <div>
                <p className="font-medium text-aguara-ink">
                  {petName(r)} · {r.titulo}
                </p>
                <p className="text-xs text-stone-500">
                  {r.origen === "tutor" ? "cargado por vos" : "cargado por la clínica"}
                </p>
                {r.de_por_vida ? (
                  <p className="font-medium text-aguara-orange">De por vida</p>
                ) : r.fecha_proxima ? (
                  <>
                    <p className="font-medium text-aguara-orange">
                      {etiquetaDiasVencimiento(diasHastaFecha(r.fecha_proxima))}
                    </p>
                    <p className="text-stone-600">Fecha: {formatDate(r.fecha_proxima)}</p>
                  </>
                ) : null}
                {formatHorariosLabel(r.horarios) ? (
                  <p className="text-stone-600">Horarios: {formatHorariosLabel(r.horarios)}</p>
                ) : null}
                {r.detalle ? <p className="text-stone-500">{r.detalle}</p> : null}
              </div>
              {r.origen === "tutor" && tutor?.id ? (
                <button
                  type="button"
                  className="text-xs text-stone-500 underline"
                  onClick={async () => {
                    if (!(await confirmEliminar(`la medicación “${r.titulo}”`))) return;
                    try {
                      await eliminarRecordatorioTutor(tutor.id, r.id);
                      await onChanged();
                    } catch (err) {
                      onError(
                        err instanceof Error ? err.message : "No se pudo eliminar la medicación.",
                      );
                    }
                  }}
                >
                  Quitar
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      {pets.length === 0 ? (
        <p className="mt-3 text-sm text-stone-500">
          Primero registrá una mascota para poder cargar medicación.
        </p>
      ) : (
        <>
          <button
            type="button"
            className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-aguara-orange hover:underline"
            aria-expanded={showAdd}
            onClick={() => {
              setShowAdd((v) => !v);
              setMessage("");
              onError("");
            }}
          >
            <span
              aria-hidden
              className={`inline-block transition-transform ${showAdd ? "rotate-90" : ""}`}
            >
              ›
            </span>
            {showAdd ? "Ocultar formulario" : "Agregar medicación"}
          </button>

          {showAdd ? (
            <form onSubmit={handleSubmit} className="mt-3 grid gap-3">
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
                onFechaFinChange={(fecha_proxima) =>
                  setForm((f) => ({ ...f, fecha_proxima }))
                }
                fechaFinLabel="Hasta / próxima fecha"
              />
              <button type="submit" disabled={saving} className={primaryBtnClass}>
                {saving ? "…" : "Agregar medicación"}
              </button>
            </form>
          ) : null}
        </>
      )}

      {message ? <p className="mt-2 text-sm text-emerald-700">{message}</p> : null}
    </div>
  );
}
