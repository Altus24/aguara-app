import {
  crearDesparasitacion,
  crearRecordatorio,
  crearVacuna,
} from "@/lib/chapitas/clinicaOps";
import {
  DESPARASITACION_VIGENCIA_DIAS,
  etiquetaTipoDesparasitacion,
  proximaFechaDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import { leerVigenciaDesparasitacion } from "@/lib/chapitas/desparasitacionVigencia";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { claveVacunaNombre, proximaFechaDesdeAplicacion } from "@/lib/chapitas/vacunas";

export const CARGA_VACUNACION = "vacunacion";
export const CARGA_DESPARASITACION = "desparasitacion";

const MARCA_PENDIENTE = {
  [CARGA_VACUNACION]: "Vacunación (datos luego)",
  [CARGA_DESPARASITACION]: "Desparasitación (datos luego)",
};

let secuenciaVacuna = 0;

export function hoyISO() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function fechaLocalDeCita(inicio) {
  const d = inicio ? new Date(inicio) : null;
  if (!d || Number.isNaN(d.getTime())) return hoyISO();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

// `proximaFecha` vacía significa que se calcula desde la fecha del turno.
export function nuevaVacunaTurno() {
  secuenciaVacuna += 1;
  return {
    key: `vac-${secuenciaVacuna}`,
    nombre: "",
    otra: false,
    proximaFecha: "",
    recordatorio: true,
  };
}

export function nuevaVacunacionTurno(cargarLuego = false) {
  return { cargarLuego, vacunas: [nuevaVacunaTurno()] };
}

export function nuevaDesparasitacionTurno(cargarLuego = false) {
  return {
    cargarLuego,
    tipo: "interna",
    producto: "",
    proximaFecha: "",
    recordatorio: true,
  };
}

export function proximaVacunaTurno(vacuna, fecha) {
  return vacuna.proximaFecha || proximaFechaDesdeAplicacion(fecha) || "";
}

export function proximaDesparasitacionTurno(desp, fecha, vigenciaDias) {
  return desp.proximaFecha || proximaFechaDesparasitacion(fecha, vigenciaDias) || "";
}

export async function vigenciaDesparasitacionPaciente(pacienteId, mascotaId = null) {
  if (!pacienteId) return DESPARASITACION_VIGENCIA_DIAS;
  try {
    let chapitaId = mascotaId;
    if (!chapitaId) {
      const { data } = await supabase
        .from("clinica_pacientes")
        .select("mascota_chapita_id")
        .eq("id", pacienteId)
        .maybeSingle();
      chapitaId = data?.mascota_chapita_id || null;
    }
    return await leerVigenciaDesparasitacion({ pacienteId, mascotaId: chapitaId });
  } catch {
    return DESPARASITACION_VIGENCIA_DIAS;
  }
}

export function validarVacunacionTurno(vacunacion, fecha) {
  if (!vacunacion || vacunacion.cargarLuego) return "";
  const vistas = new Set();
  for (const vacuna of vacunacion.vacunas) {
    const nombre = vacuna.nombre.trim();
    if (!nombre) return "Indicá el nombre de cada vacuna.";
    const clave = claveVacunaNombre(nombre);
    if (vistas.has(clave)) return `La vacuna “${nombre}” está repetida.`;
    vistas.add(clave);
    if (vacuna.proximaFecha && fecha && vacuna.proximaFecha <= fecha) {
      return `El refuerzo de “${nombre}” tiene que ser posterior a la fecha del turno.`;
    }
  }
  return vacunacion.vacunas.length ? "" : "Agregá al menos una vacuna.";
}

export function validarDesparasitacionTurno(desp, fecha) {
  if (!desp || desp.cargarLuego) return "";
  if (!desp.tipo) return "Elegí si la desparasitación es interna, externa o ambas.";
  if (desp.proximaFecha && fecha && desp.proximaFecha <= fecha) {
    return "La próxima desparasitación tiene que ser posterior a la fecha del turno.";
  }
  return "";
}

function textoVacunacion(vacunacion) {
  if (vacunacion.cargarLuego) return MARCA_PENDIENTE[CARGA_VACUNACION];
  const nombres = vacunacion.vacunas.map((v) => v.nombre.trim()).filter(Boolean);
  return `Vacunación: ${nombres.join(", ")}`;
}

function textoDesparasitacion(desp) {
  if (desp.cargarLuego) return MARCA_PENDIENTE[CARGA_DESPARASITACION];
  const tipo =
    desp.tipo === "ambas"
      ? "interna y externa"
      : etiquetaTipoDesparasitacion(desp.tipo).toLowerCase();
  return `Desparasitación ${tipo}`.trim();
}

export function motivoVacunacionTurno({ vacunacion, desparasitacion }) {
  return [
    vacunacion ? textoVacunacion(vacunacion) : "",
    desparasitacion ? textoDesparasitacion(desparasitacion) : "",
  ]
    .filter(Boolean)
    .join(" + ");
}

export function cargasPendientesDe({ vacunacion, desparasitacion }) {
  return [
    vacunacion?.cargarLuego ? CARGA_VACUNACION : null,
    desparasitacion?.cargarLuego ? CARGA_DESPARASITACION : null,
  ].filter(Boolean);
}

function esColumnaAusente(error) {
  const msg = `${error?.message || ""} ${error?.code || ""}`;
  return /cargas_pendientes/i.test(msg) && /schema cache|does not exist|42703|PGRST204/i.test(msg);
}

function pendientesDesdeMotivo(motivo) {
  const texto = String(motivo || "");
  return Object.entries(MARCA_PENDIENTE)
    .filter(([, marca]) => texto.includes(marca))
    .map(([carga]) => carga);
}

export async function leerCargasPendientesCita(cita) {
  if (!cita?.id || !cita.paciente_id) return [];
  const { data, error } = await supabase
    .from("clinica_citas")
    .select("cargas_pendientes, motivo")
    .eq("id", cita.id)
    .maybeSingle();
  if (error) {
    if (esColumnaAusente(error)) return pendientesDesdeMotivo(cita.motivo);
    throw new Error(error.message);
  }
  const guardadas = (data?.cargas_pendientes || []).filter((c) => MARCA_PENDIENTE[c]);
  // Turnos creados antes de la migración 101 solo tienen la marca en el motivo.
  return guardadas.length ? guardadas : pendientesDesdeMotivo(data?.motivo);
}

async function actualizarMotivoCita(citaId, motivo) {
  const { error } = await supabase.from("clinica_citas").update({ motivo }).eq("id", citaId);
  if (error) throw new Error(error.message);
}

export async function guardarCargasPendientesCita(cita, cargas) {
  if (!cita?.id || !cargas.length) return;
  const { error } = await supabase
    .from("clinica_citas")
    .update({ cargas_pendientes: cargas })
    .eq("id", cita.id);
  if (!error) return;
  if (!esColumnaAusente(error)) throw new Error(error.message);

  const motivo = String(cita.motivo || "");
  const faltantes = cargas.map((c) => MARCA_PENDIENTE[c]).filter((m) => !motivo.includes(m));
  if (faltantes.length) {
    await actualizarMotivoCita(cita.id, [motivo, ...faltantes].filter(Boolean).join(" · "));
  }
}

export async function resolverCargasPendientesCita(cita, { vacunacion, desparasitacion }) {
  const { data: actual, error: readError } = await supabase
    .from("clinica_citas")
    .select("motivo")
    .eq("id", cita.id)
    .maybeSingle();
  if (readError) throw new Error(readError.message);

  const motivoActual = String(actual?.motivo || "");
  let motivo = motivoActual;
  if (vacunacion) {
    motivo = motivo.replace(MARCA_PENDIENTE[CARGA_VACUNACION], () => textoVacunacion(vacunacion));
  }
  if (desparasitacion) {
    motivo = motivo.replace(MARCA_PENDIENTE[CARGA_DESPARASITACION], () =>
      textoDesparasitacion(desparasitacion),
    );
  }

  const update = { cargas_pendientes: [] };
  if (motivo !== motivoActual) update.motivo = motivo;
  const { error } = await supabase.from("clinica_citas").update(update).eq("id", cita.id);
  if (!error) return motivo;
  if (!esColumnaAusente(error)) throw new Error(error.message);
  if (motivo !== motivoActual) await actualizarMotivoCita(cita.id, motivo);
  return motivo;
}

/**
 * Registra en la ficha lo cargado para el turno.
 * `registrados` (Set) evita duplicar si se reintenta después de un error.
 */
export async function registrarVacunacionTurno({
  clinicaId,
  pacienteId,
  clienteId,
  veterinarioId,
  fecha,
  notas,
  vacunacion,
  desparasitacion,
  vigenciaDias = DESPARASITACION_VIGENCIA_DIAS,
  registrados = new Set(),
}) {
  async function unaVez(key, fn) {
    if (registrados.has(key)) return;
    await fn();
    registrados.add(key);
  }

  if (vacunacion && !vacunacion.cargarLuego) {
    for (const vacuna of vacunacion.vacunas) {
      const nombre = vacuna.nombre.trim();
      const proxima = proximaVacunaTurno(vacuna, fecha) || null;
      await unaVez(vacuna.key, () =>
        crearVacuna(clinicaId, {
          paciente_id: pacienteId,
          nombre,
          fecha,
          proxima_fecha: proxima,
          veterinario_id: veterinarioId || null,
          notas: notas || null,
        }),
      );
      if (vacuna.recordatorio && proxima) {
        await unaVez(`${vacuna.key}-rec`, () =>
          crearRecordatorio(clinicaId, {
            paciente_id: pacienteId,
            cliente_id: clienteId || null,
            tipo: "vacuna",
            titulo: `Refuerzo: ${nombre}`,
            detalle: "Recordatorio de vacunación",
            fecha_proxima: proxima,
          }),
        );
      }
    }
  }

  if (desparasitacion && !desparasitacion.cargarLuego) {
    const tipoLabel =
      etiquetaTipoDesparasitacion(desparasitacion.tipo) || desparasitacion.tipo;
    const proxima = proximaDesparasitacionTurno(desparasitacion, fecha, vigenciaDias) || null;
    await unaVez("desp", () =>
      crearDesparasitacion(clinicaId, {
        paciente_id: pacienteId,
        tipo: desparasitacion.tipo || null,
        producto: desparasitacion.producto.trim() || tipoLabel,
        fecha,
        proxima_fecha: proxima,
        notas: notas || null,
      }),
    );
    if (desparasitacion.recordatorio && proxima) {
      await unaVez("desp-rec", () =>
        crearRecordatorio(clinicaId, {
          paciente_id: pacienteId,
          cliente_id: clienteId || null,
          tipo: "otro",
          titulo: `Desparasitación: ${tipoLabel}`,
          detalle: "Recordatorio de desparasitación",
          fecha_proxima: proxima,
        }),
      );
    }
  }
}
