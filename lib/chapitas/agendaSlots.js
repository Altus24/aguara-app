export function parseTimeToMinutes(value) {
  const raw = String(value || "").slice(0, 5);
  const [h, m] = raw.split(":").map(Number);
  if (!Number.isFinite(h)) return NaN;
  return h * 60 + (Number.isFinite(m) ? m : 0);
}

function minutesToTime(mins) {
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function timeLabel(value) {
  return String(value || "").slice(0, 5);
}

/**
 * Une intervalos [inicio, fin) en minutos (solapados o contiguos).
 */
function mergeIntervals(intervals) {
  const sorted = [...intervals]
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && a < b)
    .sort((a, b) => a[0] - b[0]);
  if (!sorted.length) return [];
  const merged = [[sorted[0][0], sorted[0][1]]];
  for (let i = 1; i < sorted.length; i += 1) {
    const [start, end] = sorted[i];
    const last = merged[merged.length - 1];
    if (start <= last[1]) {
      last[1] = Math.max(last[1], end);
    } else {
      merged.push([start, end]);
    }
  }
  return merged;
}

/** True si [horaInicio, horaFin] queda totalmente dentro de alguna franja de apertura del día. */
export function franjaDentroDeAperturas(horaInicio, horaFin, aperturasDelDia) {
  const start = parseTimeToMinutes(horaInicio);
  const end = parseTimeToMinutes(horaFin);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return false;
  const merged = mergeIntervals(
    (aperturasDelDia || []).map((h) => [
      parseTimeToMinutes(h.hora_inicio),
      parseTimeToMinutes(h.hora_fin),
    ]),
  );
  return merged.some(([a, b]) => start >= a && end <= b);
}

const DIAS_LABEL = [
  "domingo",
  "lunes",
  "martes",
  "miércoles",
  "jueves",
  "viernes",
  "sábado",
];

/**
 * Valida que la franja del veterinario esté dentro de la apertura del local
 * para cada día indicado. Lanza Error con mensaje en español si no.
 */
export function assertFranjaDentroAperturaClinica({
  dias,
  horaInicio,
  horaFin,
  aperturas,
}) {
  const apertura = aperturas || [];
  if (!apertura.length) {
    throw new Error(
      "Primero configurá el horario de apertura de la clínica (Configuración → Horario).",
    );
  }

  const diasNorm = [...new Set((dias || []).map((d) => Number(d)))].filter(
    (d) => Number.isFinite(d) && d >= 0 && d <= 6,
  );

  for (const dia of diasNorm) {
    const delDia = apertura.filter((h) => Number(h.dia_semana) === dia && h.activo !== false);
    const nombre = DIAS_LABEL[dia] || `día ${dia}`;
    if (!delDia.length) {
      throw new Error(
        `La clínica no abre el ${nombre}. No se puede asignar agenda del veterinario ese día.`,
      );
    }
    if (!franjaDentroDeAperturas(horaInicio, horaFin, delDia)) {
      const ranges = delDia
        .map((h) => `${timeLabel(h.hora_inicio)}–${timeLabel(h.hora_fin)}`)
        .join(", ");
      throw new Error(
        `El horario del ${nombre} (${timeLabel(horaInicio)}–${timeLabel(horaFin)}) debe estar dentro de la apertura del local (${ranges}).`,
      );
    }
  }
}

/** Todos los turnos de 30 min cubiertos por horarios (sin mirar ocupación). */
export function generarSlotsDeHorario(horarios, fechaISO, slotMinutos = 30) {
  const date = new Date(`${fechaISO}T12:00:00`);
  if (Number.isNaN(date.getTime())) return [];
  const dia = date.getDay();
  const ranges = (horarios || []).filter(
    (h) => Number(h.dia_semana) === dia && h.activo !== false,
  );
  const slots = [];
  for (const range of ranges) {
    let cursor = parseTimeToMinutes(range.hora_inicio);
    const end = parseTimeToMinutes(range.hora_fin);
    while (cursor + slotMinutos <= end) {
      slots.push(minutesToTime(cursor));
      cursor += slotMinutos;
    }
  }
  return [...new Set(slots)].sort();
}

/** Genera turnos de 30 min libres dentro de los horarios. */
export function generarSlotsDisponibles(horarios, fechaISO, citasOcupadas = [], slotMinutos = 30) {
  const ocupados = new Set(
    (citasOcupadas || [])
      .filter((c) => c.inicio && !["cancelada", "no_asistio"].includes(c.estado))
      .map((c) => {
        const d = new Date(c.inicio);
        return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
      }),
  );
  return generarSlotsDeHorario(horarios, fechaISO, slotMinutos).filter(
    (label) => !ocupados.has(label),
  );
}

/** Horario de apertura/cierre del local (sin veterinario asignado). */
export function horariosAperturaClinica(horarios) {
  return (horarios || []).filter((h) => !h.veterinario_id && h.activo !== false);
}

/** Agenda propia del veterinario (sin fallback al local). */
export function horariosPropiosVeterinario(horarios, veterinarioId) {
  if (!veterinarioId) return [];
  return (horarios || []).filter(
    (h) => h.veterinario_id === veterinarioId && h.activo !== false,
  );
}

/**
 * Horarios usados para turnos del veterinario.
 * Si el local tiene apertura, el turno debe caer en ambos.
 * Compat: si el vet no tiene agenda propia y solo hay horario de local, usa el local.
 */
export function horariosDeVeterinario(horarios, veterinarioId) {
  const all = horarios || [];
  if (!veterinarioId) return horariosAperturaClinica(all);
  const propios = horariosPropiosVeterinario(all, veterinarioId);
  if (propios.length > 0) return propios;
  return horariosAperturaClinica(all);
}

/** Slots del vet recortados por apertura del local (si existe). */
export function slotsVeterinarioEnClinica(horariosAll, fechaISO, veterinarioId, slotMinutos = 30) {
  const apertura = horariosAperturaClinica(horariosAll);
  const propios = horariosPropiosVeterinario(horariosAll, veterinarioId);
  const base = propios.length ? propios : apertura;
  let slots = generarSlotsDeHorario(base, fechaISO, slotMinutos);
  if (propios.length && apertura.length) {
    const abiertos = new Set(generarSlotsDeHorario(apertura, fechaISO, slotMinutos));
    if (abiertos.size === 0) return [];
    slots = slots.filter((s) => abiertos.has(s));
  }
  return slots;
}

export function fechaHoraLocalDesdeValor(value) {
  if (!value) return { fechaISO: "", hora: "" };
  if (typeof value === "string" && value.includes("T") && !value.endsWith("Z") && !/[+-]\d{2}:\d{2}$/.test(value)) {
    const [datePart, timePart = "00:00"] = value.split("T");
    return { fechaISO: datePart, hora: timePart.slice(0, 5) };
  }
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return { fechaISO: "", hora: "" };
  const pad = (n) => String(n).padStart(2, "0");
  return {
    fechaISO: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    hora: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  };
}
