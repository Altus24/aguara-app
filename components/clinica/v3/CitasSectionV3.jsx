"use client";

import { useEffect, useMemo, useState } from "react";

import { formatDate, formatTime } from "@/components/clinica/ui";
import { IconCalendar, IconPlus } from "@/components/clinica/v3/icons";
import {
  V3Badge,
  V3Card,
  V3Empty,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3PrimaryBtn,
  v3SecondaryBtn,
} from "@/components/clinica/v3/ui";
import {
  endOfDayISO,
  etiquetaEstado,
  listarCitasRango,
  startOfDayISO,
} from "@/lib/chapitas/clinicaOps";

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const DIAS_SEMANA = ["Lu", "Ma", "Mi", "Ju", "Vi", "Sa", "Do"];

function badgeTone(estado) {
  if (estado === "finalizada") return "green";
  if (estado === "en_atencion" || estado === "en_espera") return "yellow";
  if (estado === "confirmada") return "blue";
  if (estado === "pendiente") return "gray";
  if (estado === "cancelada" || estado === "no_asistio") return "red";
  return "gray";
}

function mismoDia(a, b) {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function inicioDia(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function inicioSemanaLunes(date) {
  const d = inicioDia(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function finSemanaDomingo(date) {
  const start = inicioSemanaLunes(date);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);
  end.setHours(23, 59, 59, 999);
  return end;
}

function citaEnDia(cita, day) {
  const raw = cita.inicio || cita.hora;
  if (!raw) return false;
  const d = new Date(raw);
  return !Number.isNaN(d.getTime()) && mismoDia(d, day);
}

function citaEntre(cita, desde, hasta) {
  const raw = cita.inicio || cita.hora;
  if (!raw) return false;
  const t = new Date(raw).getTime();
  return !Number.isNaN(t) && t >= desde.getTime() && t <= hasta.getTime();
}

function diasDelMes(year, month) {
  const first = new Date(year, month, 1);
  const last = new Date(year, month + 1, 0);
  const cells = [];
  const startPad = (first.getDay() + 6) % 7;
  for (let i = 0; i < startPad; i += 1) {
    cells.push(null);
  }
  for (let d = 1; d <= last.getDate(); d += 1) {
    cells.push(new Date(year, month, d));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export default function CitasSectionV3({ clinicaId, onNuevaCita, onEditarCita }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [citas, setCitas] = useState([]);
  const [selectedDate, setSelectedDate] = useState(() => inicioDia(new Date()));
  const [viewMonth, setViewMonth] = useState(() => ({
    year: new Date().getFullYear(),
    month: new Date().getMonth(),
  }));
  const [busqueda, setBusqueda] = useState("");
  const [modalNueva, setModalNueva] = useState(false);

  const calendarCells = useMemo(
    () => diasDelMes(viewMonth.year, viewMonth.month),
    [viewMonth.year, viewMonth.month],
  );

  const citasPorDia = useMemo(() => {
    const map = new Map();
    for (const c of citas) {
      const raw = c.inicio || c.hora;
      if (!raw) continue;
      const d = new Date(raw);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      map.set(key, (map.get(key) || 0) + 1);
    }
    return map;
  }, [citas]);

  const countDia = useMemo(
    () => citas.filter((c) => citaEnDia(c, selectedDate)).length,
    [citas, selectedDate],
  );

  const countSemana = useMemo(() => {
    const desde = inicioSemanaLunes(selectedDate);
    const hasta = finSemanaDomingo(selectedDate);
    return citas.filter((c) => citaEntre(c, desde, hasta)).length;
  }, [citas, selectedDate]);

  const citasDelDia = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const delDia = citas
      .filter((c) => citaEnDia(c, selectedDate))
      .sort((a, b) =>
        String(a.inicio || a.hora || "").localeCompare(String(b.inicio || b.hora || "")),
      );
    if (!q) return delDia;
    return delDia.filter((c) => {
      const mascota = (c.clinica_pacientes?.nombre || "").toLowerCase();
      const dueño = (c.clinica_clientes?.nombre_completo || "").toLowerCase();
      const motivo = (c.motivo || c.clinica_servicios?.nombre || "").toLowerCase();
      const vet = (c.clinica_veterinarios?.nombre || "").toLowerCase();
      return mascota.includes(q) || dueño.includes(q) || motivo.includes(q) || vet.includes(q);
    });
  }, [citas, selectedDate, busqueda]);

  const tituloLista = mismoDia(selectedDate, new Date())
    ? "Turnos de hoy"
    : `Turnos del ${formatDate(selectedDate)}`;

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const desde = startOfDayISO(new Date(viewMonth.year, viewMonth.month, 1));
        const hasta = endOfDayISO(new Date(viewMonth.year, viewMonth.month + 1, 0));
        const rows = await listarCitasRango(clinicaId, desde, hasta);
        if (!cancelled) setCitas(rows ?? []);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar los turnos.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, viewMonth.year, viewMonth.month]);

  function prevMonth() {
    setViewMonth((m) => {
      if (m.month === 0) return { year: m.year - 1, month: 11 };
      return { year: m.year, month: m.month - 1 };
    });
  }

  function nextMonth() {
    setViewMonth((m) => {
      if (m.month === 11) return { year: m.year + 1, month: 0 };
      return { year: m.year, month: m.month + 1 };
    });
  }

  function nuevaCita() {
    if (typeof onNuevaCita === "function") {
      onNuevaCita();
      return;
    }
    setModalNueva(true);
  }

  function editarCita(cita) {
    if (typeof onEditarCita === "function") {
      onEditarCita(cita);
    }
  }

  const hoy = inicioDia(new Date());

  return (
    <div className="space-y-6">
      <V3PageHeader
        title="Gestión de turnos"
        subtitle="Calendario y turnos programados de la clínica."
        action={
          <button type="button" className={v3PrimaryBtn} onClick={nuevaCita}>
            <IconPlus />
            Nuevo turno
          </button>
        }
      />

      {error ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,20rem)_1fr] xl:grid-cols-[minmax(0,22rem)_1fr]">
        <div className="space-y-4">
          <V3Card className="p-4 sm:p-5">
            <CalendarMonthHeader
              label={`${MESES[viewMonth.month]} ${viewMonth.year}`}
              onPrev={prevMonth}
              onNext={nextMonth}
            />
            <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs font-medium text-slate-500">
              {DIAS_SEMANA.map((d) => (
                <span key={d} className="py-1">
                  {d}
                </span>
              ))}
            </div>
            <div className="mt-1 grid grid-cols-7 gap-1">
              {calendarCells.map((day, idx) => {
                if (!day) {
                  return <span key={`empty-${idx}`} className="aspect-square" />;
                }
                const key = `${day.getFullYear()}-${day.getMonth()}-${day.getDate()}`;
                const n = citasPorDia.get(key) || 0;
                const selected = mismoDia(day, selectedDate);
                const esHoy = mismoDia(day, hoy);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedDate(inicioDia(day))}
                    className={[
                      "relative flex aspect-square flex-col items-center justify-center rounded-lg text-sm transition",
                      selected
                        ? "bg-[#f37021] font-semibold text-white shadow-sm"
                        : esHoy
                          ? "bg-[#fff4eb] font-medium text-[#f37021] hover:bg-orange-100"
                          : "text-slate-700 hover:bg-slate-100",
                    ].join(" ")}
                  >
                    <span>{day.getDate()}</span>
                    {n > 0 ? (
                      <span
                        className={[
                          "mt-0.5 text-[10px] font-normal tabular-nums",
                          selected ? "text-orange-100" : "text-slate-400",
                        ].join(" ")}
                      >
                        {n}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {loading ? <p className="mt-3 text-xs text-slate-500">Actualizando calendario…</p> : null}
          </V3Card>

          <V3Card title="Turnos programados">
            <dl className="grid gap-3 text-sm">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
                <dt className="text-slate-600">Día seleccionado</dt>
                <dd className="text-lg font-semibold tabular-nums text-slate-900">{countDia}</dd>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-[#fff4eb] px-3 py-2">
                <dt className="text-slate-600">Semana (lun–dom)</dt>
                <dd className="text-lg font-semibold tabular-nums text-[#f37021]">{countSemana}</dd>
              </div>
            </dl>
          </V3Card>
        </div>

        <V3Card
          title={tituloLista}
          action={
            <span className="text-xs text-slate-500">
              {loading ? "Cargando…" : `${citasDelDia.length} turno${citasDelDia.length === 1 ? "" : "s"}`}
            </span>
          }
        >
          <div className="mb-4 max-w-md">
            <V3Search
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar mascota, tutor, motivo…"
            />
          </div>

          {!loading && citasDelDia.length === 0 ? (
            <V3Empty message="No hay turnos programados para este día." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {citasDelDia.map((cita) => {
                const mascota = cita.clinica_pacientes?.nombre || "Paciente";
                const dueño = cita.clinica_clientes?.nombre_completo || "—";
                const vet = cita.clinica_veterinarios?.nombre || "—";
                const hora = formatTime(cita.inicio || cita.hora) || "—";
                const tipo =
                  cita.clinica_servicios?.nombre?.trim() || cita.motivo?.trim() || "Consulta";
                const puedeAtender =
                  cita.estado === "confirmada" ||
                  cita.estado === "en_espera" ||
                  cita.estado === "pendiente";

                return (
                  <li key={cita.id} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 flex-1 gap-3">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fff4eb] text-[#f37021]">
                        <IconCalendar className="h-4 w-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate text-sm font-semibold text-slate-900">{mascota}</p>
                          <V3Badge tone={badgeTone(cita.estado)}>
                            {etiquetaEstado(cita.estado)}
                          </V3Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {hora} · {dueño} · Vet: {vet}
                        </p>
                        <p className="mt-1 text-xs text-slate-600">{tipo}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">
                      <button
                        type="button"
                        className={v3SecondaryBtn}
                        onClick={() => editarCita(cita)}
                      >
                        Editar
                      </button>
                      {puedeAtender ? (
                        <button
                          type="button"
                          className={v3PrimaryBtn}
                          onClick={() => editarCita(cita)}
                        >
                          Atender
                        </button>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </V3Card>
      </div>

      <V3Modal
        open={modalNueva}
        title="Nuevo turno"
        onClose={() => setModalNueva(false)}
        footer={
          <button type="button" className={v3SecondaryBtn} onClick={() => setModalNueva(false)}>
            Cerrar
          </button>
        }
      >
        <p className="text-slate-600">
          Para crear un turno con paciente, veterinario y horario, usá la sección{" "}
          <strong className="font-semibold text-slate-800">Agenda</strong> del panel de la clínica,
          donde está el formulario completo de reserva.
        </p>
      </V3Modal>
    </div>
  );
}

function CalendarMonthHeader({ label, onPrev, onNext }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <button
        type="button"
        className={v3SecondaryBtn}
        aria-label="Mes anterior"
        onClick={onPrev}
      >
        ‹
      </button>
      <p className="min-w-0 flex-1 text-center text-sm font-semibold text-slate-900">{label}</p>
      <button
        type="button"
        className={v3SecondaryBtn}
        aria-label="Mes siguiente"
        onClick={onNext}
      >
        ›
      </button>
    </div>
  );
}