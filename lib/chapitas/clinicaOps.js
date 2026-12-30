import { validarDisponibilidadVeterinario } from "@/lib/chapitas/agendaDisponibilidad";
import { validarVeterinarioOfreceServicio } from "@/lib/chapitas/clinicas";
import {
  formatIdentificadorPublico,
  getCanonicalInsertChapitaId,
  isDigitalMascotaId,
  isNroSistema,
  normalizeChapitaId,
  normalizeNroSistema,
} from "@/lib/chapitas/chapitaId";
import { dispatchPushNotification } from "@/lib/chapitas/dispatchPush";
import { formatDateTime } from "@/lib/dateFormat";
import {
  chapitaDisponibleParaActivar,
  crearMascotaConIdentificador,
  crearMascotaSinChapita,
  vincularChapitaAMascotaDigital,
} from "@/lib/chapitas/mascotasTutor";
import { supabase } from "@/lib/chapitas/supabaseClient";
import {
  buscarTutorPorContacto,
  crearTutor,
  propagarContactoTutorAMascotas,
} from "@/lib/chapitas/tutores";
import {
  espejarFallecidoEnFichaQr,
  espejarFotoEnFichaQr,
  espejarPacienteEnFichaQr,
  propagarContactoClienteLocalAFichasQr,
} from "@/lib/chapitas/syncFichaQr";
import { formatEspecialidades } from "@/lib/chapitas/especialidadesVet";
import { proximaFechaDesparasitacion } from "@/lib/chapitas/desparasitaciones";
import { proximaFechaDesdeAplicacion } from "@/lib/chapitas/vacunas";

async function propagarFotoMascotaAPacientesClinicos(mascotaId) {
  if (!mascotaId) return;
  try {
    const { propagarDatosMascotaAClinicaPacientes } = await import(
      "@/lib/chapitas/tutorPortal"
    );
    await propagarDatosMascotaAClinicaPacientes(mascotaId);
  } catch (propErr) {
    console.error("No se pudo propagar la foto a la ficha clínica:", propErr);
  }
}

function missing(error, label = "operativa clínica") {
  if (/clinica_|schema cache|does not exist/i.test(error?.message || "")) {
    return new Error(
      `Falta el esquema de ${label}. Ejecutá supabase/chapitas/11_clinica_operativa.sql en Supabase.`,
    );
  }
  return null;
}

async function run(query, label) {
  const { data, error } = await query;
  if (error) throw missing(error, label) || new Error(error.message);
  return data;
}

export const CITA_ESTADOS = [
  { id: "pendiente", label: "A confirmar" },
  { id: "confirmada", label: "Confirmado" },
  { id: "en_espera", label: "En espera" },
  { id: "en_atencion", label: "En atención" },
  { id: "finalizada", label: "Realizada" },
  { id: "no_asistio", label: "No asistió" },
  { id: "cancelada", label: "Cancelada" },
  { id: "lista_espera", label: "Lista de espera" },
];

/** Estados de agenda con color propio (leyenda: disponible / a confirmar / confirmado). */
export const CITA_ESTADOS_AGENDA = [
  { id: "pendiente", label: "A confirmar" },
  { id: "confirmada", label: "Confirmado" },
];

const ESTADOS_ABIERTOS = new Set([
  "pendiente",
  "confirmada",
  "en_espera",
  "en_atencion",
  "lista_espera",
]);

export function etiquetaEstado(estado) {
  return CITA_ESTADOS.find((e) => e.id === estado)?.label || estado;
}

/**
 * Etiqueta para el tutor en historial / citas pasadas.
 * Si la hora ya pasó y la clínica no cerró el turno, no se muestra "Confirmada".
 */
export function etiquetaEstadoCitaTutor(cita, { ahora = new Date() } = {}) {
  const estado = cita?.estado;
  const inicio = cita?.inicio ? new Date(cita.inicio) : null;
  const fin = cita?.fin ? new Date(cita.fin) : null;
  const refFin = fin && !Number.isNaN(fin.getTime()) ? fin : inicio;
  const yaPaso =
    refFin && !Number.isNaN(refFin.getTime()) ? refFin.getTime() < ahora.getTime() : false;

  if (estado === "finalizada") return "Realizada";
  if (estado === "no_asistio") return "No asistió";
  if (estado === "cancelada") return "Cancelada";
  if (yaPaso && ESTADOS_ABIERTOS.has(estado)) return "Por confirmar asistencia";
  return etiquetaEstado(estado);
}

/** True si el horario del turno ya terminó (solo mira fecha/hora, no el estado). */
export function esHorarioCitaPasado(cita, { ahora = new Date() } = {}) {
  const inicio = cita?.inicio ? new Date(cita.inicio) : null;
  const fin = cita?.fin ? new Date(cita.fin) : null;
  const refFin = fin && !Number.isNaN(fin.getTime()) ? fin : inicio;
  if (!refFin || Number.isNaN(refFin.getTime())) return false;
  return refFin.getTime() < ahora.getTime();
}

/**
 * Notificación de turno ya no debe mostrarse: terminó el día calendario del turno
 * (según fin o, si no hay, inicio). Cancelaciones/avisos del día siguen hasta medianoche.
 * Sin cita (borrada) se considera vencida.
 */
export function esNotificacionCitaVencida(cita, { ahora = new Date() } = {}) {
  if (!cita) return true;
  const inicio = cita?.inicio ? new Date(cita.inicio) : null;
  const fin = cita?.fin ? new Date(cita.fin) : null;
  const ref =
    fin && !Number.isNaN(fin.getTime())
      ? fin
      : inicio && !Number.isNaN(inicio.getTime())
        ? inicio
        : null;
  if (!ref) return true;
  const finDia = new Date(ref);
  finDia.setHours(23, 59, 59, 999);
  return ahora.getTime() > finDia.getTime();
}

export function esCitaPasada(cita, { ahora = new Date() } = {}) {
  const estado = cita?.estado;
  if (estado === "finalizada" || estado === "no_asistio" || estado === "cancelada") {
    return true;
  }
  if (estado === "en_espera" || estado === "en_atencion") return false;
  return esHorarioCitaPasado(cita, { ahora });
}

/**
 * Turno que el tutor sigue viendo en “Próximos”:
 * abierto, y todavía no terminó el día calendario (aunque el horario ya haya pasado).
 */
export function esCitaProximaTutor(cita, { ahora = new Date() } = {}) {
  if (!esCitaPasada(cita, { ahora })) return true;
  const estado = cita?.estado;
  if (estado === "finalizada" || estado === "no_asistio" || estado === "cancelada") {
    return false;
  }
  return !esNotificacionCitaVencida(cita, { ahora });
}

export function startOfDayISO(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d.toISOString();
}

export function endOfDayISO(date = new Date()) {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d.toISOString();
}

export function addDaysISO(date, days) {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function money(n) {
  return `$${Number(n || 0).toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
}

function fechaLocalISO(date = new Date()) {
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${m}-${day}`;
}

const VET_SELECT =
  "id, nombre, especialidad, email, matricula, firma_digital, color, activo";

/* ---------- Veterinarios ---------- */
export async function listarVeterinarios(clinicaId) {
  return (
    (await run(
      supabase
        .from("clinica_veterinarios")
        .select(VET_SELECT)
        .eq("clinica_id", clinicaId)
        .order("nombre"),
      "veterinarios",
    )) ?? []
  );
}

export async function obtenerVeterinario(id) {
  return run(
    supabase.from("clinica_veterinarios").select(VET_SELECT).eq("id", id).single(),
    "veterinarios",
  );
}

export async function crearVeterinario(clinicaId, payload) {
  const matricula = payload.matricula?.trim() || "";
  if (!matricula) {
    throw new Error("La matrícula profesional es obligatoria.");
  }
  return run(
    supabase
      .from("clinica_veterinarios")
      .insert({
        clinica_id: clinicaId,
        nombre: payload.nombre.trim(),
        especialidad: formatEspecialidades(payload.especialidad),
        email: payload.email?.trim() || null,
        matricula,
        firma_digital: payload.firma_digital || null,
        color: payload.color || "#F37021",
      })
      .select(VET_SELECT)
      .single(),
    "veterinarios",
  );
}

export async function actualizarVeterinario(id, payload) {
  return run(
    supabase
      .from("clinica_veterinarios")
      .update({
        nombre: payload.nombre.trim(),
        especialidad: formatEspecialidades(payload.especialidad),
        email: payload.email?.trim() || null,
        matricula: payload.matricula?.trim() || null,
        firma_digital: payload.firma_digital || null,
        color: payload.color || "#F37021",
        activo: payload.activo !== false,
      })
      .eq("id", id)
      .select(VET_SELECT)
      .single(),
    "veterinarios",
  );
}

export async function eliminarVeterinario(id) {
  await run(supabase.from("clinica_veterinarios").delete().eq("id", id), "veterinarios");
}

/* ---------- Clientes ---------- */
const CLIENTE_SELECT =
  "id, clinica_id, tutor_id, nombre_completo, email, telefono, telefono_secundario, direccion, dni, notas, activo, creado_en";
const CLIENTE_SELECT_SIN_ACTIVO =
  "id, clinica_id, tutor_id, nombre_completo, email, telefono, telefono_secundario, direccion, dni, notas, creado_en";
const CLIENTE_SELECT_LEGACY =
  "id, clinica_id, tutor_id, nombre_completo, email, telefono, telefono_secundario, direccion, notas, creado_en";

function missingDniSchema(error) {
  return /dni|schema cache|does not exist/i.test(error?.message || "");
}

function missingClienteActivoSchema(error) {
  return /activo|schema cache|does not exist/i.test(error?.message || "");
}

export async function listarClientes(clinicaId, q = "") {
  async function fetchAll(select, { includeDni = true, filterActivo = true } = {}) {
    let query = supabase
      .from("clinica_clientes")
      .select(select)
      .eq("clinica_id", clinicaId);
    if (filterActivo) query = query.eq("activo", true);
    query = query.order("nombre_completo");
    if (q.trim()) {
      query = query.or(
        includeDni
          ? `nombre_completo.ilike.%${q.trim()}%,email.ilike.%${q.trim()}%,telefono.ilike.%${q.trim()}%,dni.ilike.%${q.trim()}%`
          : `nombre_completo.ilike.%${q.trim()}%,email.ilike.%${q.trim()}%,telefono.ilike.%${q.trim()}%`,
      );
    }
    return query;
  }

  let { data, error } = await fetchAll(CLIENTE_SELECT);
  if (error && missingClienteActivoSchema(error)) {
    ({ data, error } = await fetchAll(CLIENTE_SELECT_SIN_ACTIVO, { filterActivo: false }));
  }
  if (!error) return data ?? [];
  if (missingDniSchema(error)) {
    let legacy = await fetchAll(CLIENTE_SELECT_LEGACY, {
      includeDni: false,
      filterActivo: false,
    });
    return (await run(legacy, "clientes")) ?? [];
  }
  throw new Error(
    /clinica_clientes|schema cache|does not exist/i.test(error.message)
      ? "Falta esquema de clientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql."
      : error.message || "No se pudieron listar los clientes.",
  );
}

function normalizeDniDigits(value) {
  return String(value || "").replace(/\D/g, "");
}

function dniLookupVariants(value) {
  const raw = String(value || "").trim();
  const digits = normalizeDniDigits(raw);
  const variants = new Set();
  if (raw) variants.add(raw);
  if (digits) {
    variants.add(digits);
    if (digits.length === 7 || digits.length === 8) {
      const body = digits.padStart(8, "0");
      variants.add(`${body.slice(0, 2)}.${body.slice(2, 5)}.${body.slice(5)}`);
      variants.add(`${Number(body.slice(0, 2))}.${body.slice(2, 5)}.${body.slice(5)}`);
    }
  }
  return [...variants];
}

function phonesMatch(inputDigits, ...candidates) {
  if (!inputDigits || inputDigits.length < 6) return false;
  return candidates.some((c) => {
    const dig = String(c || "").replace(/\D/g, "");
    return dig && dig === inputDigits;
  });
}

function emptyCoincidenciaTutor() {
  return {
    encontrado: false,
    tipo: null,
    registro: null,
    cliente: null,
    tutor: null,
    coincideEmail: false,
    coincideTelefono: false,
    coincideDni: false,
  };
}

function matchClienteContacto(cliente, { emailNorm, telNorm, tel2Norm, dniNorm, excludeId }) {
  if (!cliente) return null;
  if (excludeId && String(cliente.id) === String(excludeId)) return null;
  const clienteEmail = String(cliente.email || "").trim().toLowerCase();
  const clienteTel = String(cliente.telefono || "").replace(/\D/g, "");
  const clienteTel2 = String(cliente.telefono_secundario || "").replace(/\D/g, "");
  const clienteDni = normalizeDniDigits(cliente.dni);
  const coincideEmail = Boolean(emailNorm && clienteEmail && clienteEmail === emailNorm);
  const coincideTelefono = Boolean(
    phonesMatch(telNorm, clienteTel, clienteTel2) || phonesMatch(tel2Norm, clienteTel, clienteTel2),
  );
  const coincideDni = Boolean(dniNorm && clienteDni && clienteDni === dniNorm);
  if (!coincideEmail && !coincideTelefono && !coincideDni) return null;
  return { coincideEmail, coincideTelefono, coincideDni };
}

/** Candidatos acotados por email / DNI / sufijo de teléfono (evita listar todos los clientes). */
async function buscarClientesCandidatosAlta(clinicaId, { emailNorm, telNorm, tel2Norm, dniNorm }) {
  if (!clinicaId) return [];
  const select = CLIENTE_SELECT;
  const queries = [];

  if (emailNorm) {
    queries.push(
      supabase
        .from("clinica_clientes")
        .select(select)
        .eq("clinica_id", clinicaId)
        .ilike("email", emailNorm)
        .limit(8),
    );
  }

  if (dniNorm) {
    const variants = dniLookupVariants(dniNorm);
    if (variants.length) {
      queries.push(
        supabase
          .from("clinica_clientes")
          .select(select)
          .eq("clinica_id", clinicaId)
          .in("dni", variants)
          .limit(8),
      );
    }
  }

  for (const digits of [telNorm, tel2Norm]) {
    if (!digits || digits.length < 6) continue;
    const suffix = digits.slice(-8);
    queries.push(
      supabase
        .from("clinica_clientes")
        .select(select)
        .eq("clinica_id", clinicaId)
        .or(`telefono.ilike.%${suffix}%,telefono_secundario.ilike.%${suffix}%`)
        .limit(12),
    );
  }

  if (!queries.length) return [];

  const results = await Promise.all(queries);
  const byId = new Map();
  for (const { data, error } of results) {
    if (error) {
      if (missingDniSchema(error)) {
        // Reintento sin dni solo si falló por columna; el resto de queries ya cubre email/tel.
        continue;
      }
      continue;
    }
    for (const row of data || []) {
      if (row?.id) byId.set(row.id, row);
    }
  }
  return [...byId.values()];
}

/**
 * Busca tutor/cliente ya cargado por email, teléfono o DNI.
 * Primero en clientes de la clínica; si no hay, en tutores Aguará (sistema).
 */
export async function buscarCoincidenciaTutorAlta(
  clinicaId,
  {
    email = "",
    telefono = "",
    telefono_secundario = "",
    telefonoSecundario = "",
    dni = "",
    excludeId = null,
    excludeTutorId = null,
  } = {},
) {
  const emailNorm = String(email || "").trim().toLowerCase();
  const telNorm = String(telefono || "").replace(/\D/g, "");
  const tel2Norm = String(telefono_secundario || telefonoSecundario || "").replace(/\D/g, "");
  const dniNorm = normalizeDniDigits(dni);
  if (!emailNorm && telNorm.length < 6 && tel2Norm.length < 6 && !dniNorm) {
    return emptyCoincidenciaTutor();
  }

  const contactoOpts = { emailNorm, telNorm, tel2Norm, dniNorm, excludeId };
  const telefonoParaRpc =
    telNorm.length >= 6 ? telefono : telefono_secundario || telefonoSecundario || null;

  // Clínica + tutor Aguará en paralelo (antes: listarClientes completo y después RPC).
  const [candidatosCliente, tutorRpc] = await Promise.all([
    clinicaId ? buscarClientesCandidatosAlta(clinicaId, contactoOpts) : Promise.resolve([]),
    (async () => {
      try {
        const found = await buscarTutorPorContacto({
          email: emailNorm || null,
          telefono: telefonoParaRpc,
        });
        return found?.tutor?.id ? found.tutor : null;
      } catch {
        return null;
      }
    })(),
  ]);

  for (const cliente of candidatosCliente) {
    const match = matchClienteContacto(cliente, contactoOpts);
    if (match) {
      return {
        encontrado: true,
        tipo: "cliente",
        registro: cliente,
        cliente,
        tutor: null,
        ...match,
      };
    }
  }

  let tutorHit = tutorRpc;

  if (!tutorHit && emailNorm) {
    try {
      const { data } = await supabase
        .from("tutores")
        .select("id, nombre_completo, email, telefono, telefono_secundario, dni")
        .ilike("email", emailNorm)
        .limit(5);
      tutorHit =
        (data || []).find((t) => {
          if (excludeTutorId && String(t.id) === String(excludeTutorId)) return false;
          return String(t.email || "").trim().toLowerCase() === emailNorm;
        }) || null;
    } catch {
      /* ignore */
    }
  }

  if (!tutorHit && dniNorm) {
    try {
      const variants = dniLookupVariants(dni);
      if (variants.length) {
        const { data, error } = await supabase
          .from("tutores")
          .select("id, nombre_completo, email, telefono, telefono_secundario, dni")
          .in("dni", variants)
          .limit(5);
        if (!error) {
          tutorHit =
            (data || []).find((t) => {
              if (excludeTutorId && String(t.id) === String(excludeTutorId)) return false;
              return normalizeDniDigits(t.dni) === dniNorm;
            }) || null;
        } else if (missingDniSchema(error)) {
          tutorHit = null;
        }
      }
    } catch {
      /* ignore */
    }
  }

  if (!tutorHit) return emptyCoincidenciaTutor();

  // La RPC de contacto no siempre trae DNI: enriquecer si hace falta.
  if (tutorHit?.id && tutorHit.dni == null && dniNorm) {
    try {
      const { data } = await supabase
        .from("tutores")
        .select("id, nombre_completo, email, telefono, telefono_secundario, dni")
        .eq("id", tutorHit.id)
        .maybeSingle();
      if (data) tutorHit = data;
    } catch {
      /* ignore */
    }
  }

  const tEmail = String(tutorHit.email || "").trim().toLowerCase();
  const tTel = String(tutorHit.telefono || "").replace(/\D/g, "");
  const tTel2 = String(tutorHit.telefono_secundario || "").replace(/\D/g, "");
  const tDni = normalizeDniDigits(tutorHit.dni);
  let coincideEmail = Boolean(emailNorm && tEmail && tEmail === emailNorm);
  let coincideTelefono = Boolean(
    phonesMatch(telNorm, tTel, tTel2) || phonesMatch(tel2Norm, tTel, tTel2),
  );
  let coincideDni = Boolean(dniNorm && tDni && tDni === dniNorm);
  if (!coincideEmail && !coincideTelefono && !coincideDni) {
    // Hallazgo por RPC sin poder detallar el campo: informar contacto.
    coincideEmail = Boolean(emailNorm);
    coincideTelefono = Boolean(telNorm || tel2Norm);
  }

  return {
    encontrado: true,
    tipo: "tutor",
    registro: tutorHit,
    cliente: null,
    tutor: tutorHit,
    coincideEmail,
    coincideTelefono,
    coincideDni,
  };
}

/** @deprecated Preferí buscarCoincidenciaTutorAlta; se mantiene por compatibilidad. */
export async function buscarClienteCoincidentePorContacto(clinicaId, opts = {}) {
  return buscarCoincidenciaTutorAlta(clinicaId, opts);
}

export function mensajeCoincidenciaTutorAlta(coincidencia) {
  if (!coincidencia?.encontrado) return "";
  const motivos = [];
  if (coincidencia.coincideEmail) motivos.push("email");
  if (coincidencia.coincideTelefono) motivos.push("teléfono");
  if (coincidencia.coincideDni) motivos.push("DNI");
  const motivoTxt =
    motivos.length === 0
      ? "datos de contacto"
      : motivos.length === 1
        ? motivos[0]
        : `${motivos.slice(0, -1).join(", ")} y ${motivos[motivos.length - 1]}`;
  const persona = coincidencia.registro || {};
  const ambito =
    coincidencia.tipo === "cliente"
      ? "cliente en esta clínica"
      : "tutor registrado en Aguará";
  return [
    `Ya existe un ${ambito} con el mismo ${motivoTxt}.`,
    "",
    `Encontrado: ${persona.nombre_completo || "Sin nombre"}`,
    persona.email ? `Email: ${persona.email}` : null,
    persona.telefono ? `Teléfono: ${persona.telefono}` : null,
    persona.dni ? `DNI: ${persona.dni}` : null,
    "",
    coincidencia.tipo === "cliente"
      ? "Si es la misma persona, cancelá este alta y usá el cliente existente."
      : "Si es la misma persona, al continuar se vinculará con ese tutor Aguará (no hace falta duplicarlo).",
    "¿Querés continuar igual creando un registro nuevo?",
  ]
    .filter(Boolean)
    .join("\n");
}

export async function obtenerCliente(id) {
  const withDni = await supabase
    .from("clinica_clientes")
    .select(CLIENTE_SELECT)
    .eq("id", id)
    .single();
  if (!withDni.error) return withDni.data;
  if (missingClienteActivoSchema(withDni.error)) {
    const mid = await supabase
      .from("clinica_clientes")
      .select(CLIENTE_SELECT_SIN_ACTIVO)
      .eq("id", id)
      .single();
    if (!mid.error) return mid.data;
    if (missingDniSchema(mid.error)) {
      return run(
        supabase.from("clinica_clientes").select(CLIENTE_SELECT_LEGACY).eq("id", id).single(),
        "clientes",
      );
    }
    throw new Error(mid.error.message || "No se pudo cargar el cliente.");
  }
  if (missingDniSchema(withDni.error)) {
    return run(
      supabase.from("clinica_clientes").select(CLIENTE_SELECT_LEGACY).eq("id", id).single(),
      "clientes",
    );
  }
  if (withDni.error) {
    throw new Error(
      /clinica_clientes|schema cache|does not exist/i.test(withDni.error.message)
        ? "Falta esquema de clientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql."
        : withDni.error.message || "No se pudo cargar el cliente.",
    );
  }
  return withDni.data;
}

/** Busca o crea tutor Aguará para que el dueño aparezca en el directorio de tutores. */
async function actualizarTutorExistenteParaCliente(tutorRow, payload, clinicaPreferida) {
  const nombre = String(payload.nombre_completo || "").trim();
  const telefono = String(payload.telefono || "").trim();
  const telefonoSecundario = String(payload.telefono_secundario || "").trim() || null;
  const direccion = String(payload.direccion || "").trim() || null;
  const dni = String(payload.dni || "").trim() || null;
  const update = {
    nombre_completo: nombre || tutorRow.nombre_completo,
    telefono: telefono || tutorRow.telefono,
    telefono_secundario: telefonoSecundario ?? tutorRow.telefono_secundario,
    direccion: direccion ?? tutorRow.direccion,
    dni: dni ?? tutorRow.dni,
  };
  let [{ error: updErr }, preferidaResult] = await Promise.all([
    supabase.from("tutores").update(update).eq("id", tutorRow.id),
    clinicaPreferida
      ? supabase
          .from("tutores")
          .update({ clinica_preferida_id: clinicaPreferida })
          .eq("id", tutorRow.id)
          .is("clinica_preferida_id", null)
      : Promise.resolve({ error: null }),
  ]);
  if (updErr && missingDniSchema(updErr)) {
    delete update.dni;
    ({ error: updErr } = await supabase.from("tutores").update(update).eq("id", tutorRow.id));
  }
  if (
    preferidaResult?.error &&
    !/clinica_preferida|schema cache|does not exist/i.test(preferidaResult.error.message || "")
  ) {
    console.error("No se pudo asignar clínica preferida al tutor:", preferidaResult.error);
  }
  if (!updErr) {
    await propagarContactoTutorAMascotas(tutorRow.id, {
      ...tutorRow,
      ...update,
      email: tutorRow.email,
    });
  }
  return tutorRow.id;
}

export async function asegurarTutorParaCliente(
  payload,
  { clinicaPreferidaId, tutorKnown = null, busquedaHecha = false } = {},
) {
  const nombre = String(payload.nombre_completo || "").trim();
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();
  const telefono = String(payload.telefono || "").trim();
  const telefonoSecundario = String(payload.telefono_secundario || "").trim() || null;
  const direccion = String(payload.direccion || "").trim() || null;
  const dni = String(payload.dni || "").trim() || null;
  const clinicaPreferida = clinicaPreferidaId || payload.clinica_preferida_id || null;

  if (!email) return null;
  if (!telefono || telefono.replace(/\D/g, "").length < 6) {
    throw new Error("El teléfono del dueño es obligatorio (mín. 6 dígitos) para registrarlo como tutor.");
  }

  // Reutilizar hallazgo de verificarTutorAntesDeCrear (evita 2º RPC).
  // No usar coincidencia tipo "cliente": su id es de clinica_clientes, no de tutores.
  let known = null;
  if (tutorKnown?.tipo === "tutor") {
    known = tutorKnown.tutor || tutorKnown.registro || null;
  } else if (tutorKnown?.tutor?.id) {
    known = tutorKnown.tutor;
  } else if (tutorKnown?.id && tutorKnown.tipo == null && tutorKnown.clinica_id == null) {
    // Fila de tutores pasada directamente.
    known = tutorKnown;
  }
  if (known?.id) {
    return actualizarTutorExistenteParaCliente(known, payload, clinicaPreferida);
  }

  // verificarTutorAntesDeCrear ya consultó email/teléfono; no repetir la RPC.
  if (!busquedaHecha) {
    try {
      const found = await buscarTutorPorContacto({ email, telefono });
      if (found?.tutor?.id) {
        return actualizarTutorExistenteParaCliente(found.tutor, payload, clinicaPreferida);
      }
    } catch {
      // Si falla la RPC, intentamos crear igual abajo.
    }
  }

  const tutor = await crearTutor({
    nombreCompleto: nombre,
    email,
    telefono,
    telefonoSecundario,
    direccion,
    dni,
    clinicaPreferidaId: clinicaPreferida,
  });
  return tutor.id;
}

async function buscarClienteLocalExistente(clinicaId, { tutorId, email, excludeInactive = true } = {}) {
  const emailNorm = String(email || "")
    .trim()
    .toLowerCase();

  async function fetch(select, { filterActivo = true } = {}) {
    const tasks = [];
    if (tutorId) {
      let q = supabase
        .from("clinica_clientes")
        .select(select)
        .eq("clinica_id", clinicaId)
        .eq("tutor_id", tutorId)
        .order("creado_en", { ascending: true });
      if (filterActivo) q = q.eq("activo", true);
      tasks.push(q);
    }
    if (emailNorm) {
      let q = supabase
        .from("clinica_clientes")
        .select(select)
        .eq("clinica_id", clinicaId)
        .ilike("email", emailNorm)
        .order("creado_en", { ascending: true });
      if (filterActivo) q = q.eq("activo", true);
      tasks.push(q);
    }
    if (!tasks.length) return { row: null };

    const results = await Promise.all(tasks);
    const hits = [];
    for (const { data, error } of results) {
      if (error && missingClienteActivoSchema(error)) return { fallbackNoActivo: true };
      if (error && missingDniSchema(error)) return { fallbackNoDni: true };
      if (error) throw new Error(error.message || "No se pudo buscar el cliente.");
      hits.push(...(data || []));
    }
    const map = new Map();
    for (const row of hits) map.set(row.id, row);
    const ordered = [...map.values()].sort((a, b) =>
      String(a.creado_en || "").localeCompare(String(b.creado_en || "")),
    );
    return { row: ordered[0] || null };
  }

  let result = await fetch(CLIENTE_SELECT, { filterActivo: excludeInactive });
  if (result.fallbackNoActivo) {
    result = await fetch(CLIENTE_SELECT_SIN_ACTIVO, { filterActivo: false });
  }
  if (result.fallbackNoDni) {
    result = await fetch(CLIENTE_SELECT_LEGACY, { filterActivo: false });
  }
  return result.row || null;
}

export async function crearCliente(
  clinicaId,
  payload,
  { tutorKnown = null, busquedaHecha = false } = {},
) {
  // Si ya hay cliente local en esta clínica, reutilizar (evita duplicados al confirmar coincidencia).
  if (tutorKnown?.tipo === "cliente" && tutorKnown?.registro?.id) {
    const existingId = tutorKnown.registro.id;
    const updated = await actualizarCliente(existingId, payload);
    if (tutorKnown.tutor?.id || tutorKnown.registro?.tutor_id) {
      const tid = tutorKnown.tutor?.id || tutorKnown.registro.tutor_id;
      if (tid && !updated.tutor_id) {
        await supabase.from("clinica_clientes").update({ tutor_id: tid }).eq("id", existingId);
        return { ...updated, tutor_id: tid };
      }
    }
    return updated;
  }

  const tutorId = await asegurarTutorParaCliente(payload, {
    clinicaPreferidaId: clinicaId,
    tutorKnown,
    busquedaHecha,
  });
  const emailNorm = payload.email?.trim().toLowerCase() || null;
  const existente = await buscarClienteLocalExistente(clinicaId, {
    tutorId,
    email: emailNorm,
  });
  if (existente?.id) {
    const updated = await actualizarCliente(existente.id, payload);
    if (tutorId && !updated.tutor_id) {
      await supabase.from("clinica_clientes").update({ tutor_id: tutorId }).eq("id", existente.id);
      return { ...updated, tutor_id: tutorId };
    }
    return updated;
  }

  const row = {
    clinica_id: clinicaId,
    tutor_id: tutorId,
    nombre_completo: payload.nombre_completo.trim(),
    email: emailNorm,
    telefono: payload.telefono?.trim() || "",
    telefono_secundario: payload.telefono_secundario?.trim() || null,
    direccion: payload.direccion?.trim() || null,
    dni: payload.dni?.trim() || null,
    notas: payload.notas?.trim() || null,
  };
  let { data, error } = await supabase
    .from("clinica_clientes")
    .insert(row)
    .select(CLIENTE_SELECT)
    .single();
  if (error && missingDniSchema(error)) {
    delete row.dni;
    ({ data, error } = await supabase
      .from("clinica_clientes")
      .insert(row)
      .select(CLIENTE_SELECT_LEGACY)
      .single());
  }
  // Carrera / unique: otro alta creó el mismo tutor/email en la clínica.
  if (error) {
    const raced = await buscarClienteLocalExistente(clinicaId, {
      tutorId,
      email: emailNorm,
      excludeInactive: false,
    });
    if (raced?.id) {
      return actualizarCliente(raced.id, payload);
    }
    throw new Error(
      /clinica_clientes|schema cache|does not exist/i.test(error.message)
        ? "Falta esquema de clientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql."
        : error.message || "No se pudo crear el cliente.",
    );
  }
  return data;
}

export async function actualizarCliente(id, payload) {
  const row = {
    nombre_completo: payload.nombre_completo.trim(),
    email: payload.email?.trim() || null,
    telefono: payload.telefono?.trim() || "",
    telefono_secundario: payload.telefono_secundario?.trim() || null,
    direccion: payload.direccion?.trim() || null,
    dni: payload.dni?.trim() || null,
  };
  // Notas del cliente no se editan desde formularios de tutor (van en la mascota).
  if (Object.prototype.hasOwnProperty.call(payload, "notas")) {
    row.notas = payload.notas?.trim() || null;
  }
  let { data, error } = await supabase
    .from("clinica_clientes")
    .update(row)
    .eq("id", id)
    .select(CLIENTE_SELECT)
    .single();
  if (error && missingDniSchema(error)) {
    delete row.dni;
    ({ data, error } = await supabase
      .from("clinica_clientes")
      .update(row)
      .eq("id", id)
      .select(CLIENTE_SELECT_LEGACY)
      .single());
  }
  if (error) {
    throw new Error(
      /clinica_clientes|schema cache|does not exist/i.test(error.message)
        ? "Falta esquema de clientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql."
        : error.message || "No se pudo actualizar el cliente.",
    );
  }

  if (data?.tutor_id) {
    const tutorPatch = {
      nombre_completo: row.nombre_completo,
      telefono: row.telefono,
      telefono_secundario: row.telefono_secundario,
      direccion: row.direccion,
    };
    if (Object.prototype.hasOwnProperty.call(row, "dni")) {
      tutorPatch.dni = row.dni;
    }
    const { error: tutorErr } = await supabase
      .from("tutores")
      .update(tutorPatch)
      .eq("id", data.tutor_id);
    if (tutorErr && missingDniSchema(tutorErr)) {
      delete tutorPatch.dni;
      await supabase.from("tutores").update(tutorPatch).eq("id", data.tutor_id);
    }
    await propagarContactoTutorAMascotas(data.tutor_id, {
      ...tutorPatch,
      email: data.email,
    });
  } else if (data?.id) {
    // Cliente local sin tutor Aguará: el QR igual muestra este contacto.
    await propagarContactoClienteLocalAFichasQr(data.id, data);
  }

  return data;
}

/**
 * Soft-delete del paciente en la clínica (`activo = false`).
 * Conserva historial clínico, vacunas y turnos vinculados.
 */
export async function eliminarPaciente(pacienteId) {
  if (!pacienteId) throw new Error("Falta la mascota.");
  const { error } = await supabase
    .from("clinica_pacientes")
    .update({ activo: false })
    .eq("id", pacienteId);
  if (error) {
    throw missing(error, "pacientes") || new Error(error.message || "No se pudo eliminar la mascota.");
  }
}

/**
 * Soft-delete del cliente/tutor local (`activo = false`) y de sus mascotas.
 * Conserva historial clínico. Requiere `85_clinica_clientes_activo.sql`.
 * Si falta la columna `activo`, intenta el borrado hard legacy (puede fallar por FKs).
 */
export async function eliminarCliente(clienteId) {
  if (!clienteId) throw new Error("Falta el cliente.");

  const { error: pacErr } = await supabase
    .from("clinica_pacientes")
    .update({ activo: false })
    .eq("cliente_id", clienteId);
  if (pacErr && !/clinica_pacientes|schema cache|does not exist/i.test(pacErr.message || "")) {
    throw missing(pacErr, "pacientes") || new Error(pacErr.message || "No se pudieron ocultar las mascotas.");
  }

  const { error } = await supabase
    .from("clinica_clientes")
    .update({ activo: false })
    .eq("id", clienteId);

  if (!error) return;

  if (!missingClienteActivoSchema(error)) {
    throw new Error(error.message || "No se pudo eliminar el cliente.");
  }

  // Fallback sin columna activo: hard delete (puede fallar si hay historial).
  const { error: pacDelErr } = await supabase
    .from("clinica_pacientes")
    .delete()
    .eq("cliente_id", clienteId);
  if (pacDelErr) {
    throw new Error(
      /foreign key|restrict|violates/i.test(pacDelErr.message || "")
        ? "No se pudo eliminar: hay historial o turnos. Ejecutá supabase/chapitas/85_clinica_clientes_activo.sql para soft-delete."
        : pacDelErr.message || "No se pudieron eliminar las mascotas del cliente.",
    );
  }

  const { error: delErr } = await supabase.from("clinica_clientes").delete().eq("id", clienteId);
  if (delErr) {
    throw new Error(
      /foreign key|restrict|violates/i.test(delErr.message || "")
        ? "No se pudo eliminar el cliente: tiene pagos u otros datos vinculados. Ejecutá supabase/chapitas/85_clinica_clientes_activo.sql."
        : delErr.message || "No se pudo eliminar el cliente.",
    );
  }
}

const PERFIL_CAMPOS = [
  "nombre_completo",
  "telefono",
  "telefono_secundario",
  "direccion",
  "dni",
];

function normalizarPerfilPropuesto(payload) {
  return {
    nombre_completo: String(payload.nombre_completo || "").trim(),
    telefono: String(payload.telefono || "").trim(),
    telefono_secundario: String(payload.telefono_secundario || "").trim() || null,
    direccion: String(payload.direccion || "").trim() || null,
    dni: String(payload.dni || "").trim() || null,
  };
}

function perfilCambioDiff(actual, propuesto) {
  const next = normalizarPerfilPropuesto(propuesto);
  const prev = {
    nombre_completo: actual.nombre_completo || "",
    telefono: actual.telefono || "",
    telefono_secundario: actual.telefono_secundario || null,
    direccion: actual.direccion || null,
    dni: actual.dni || null,
  };
  const changed = {};
  for (const key of PERFIL_CAMPOS) {
    const a = prev[key] ?? null;
    const b = next[key] ?? null;
    if (String(a || "") !== String(b || "")) changed[key] = b;
  }
  return { prev, next, changed };
}

/**
 * Edita datos del tutor/cliente.
 * Si está vinculado a un tutor Aguará, crea solicitud pendiente (el tutor debe aceptar).
 * Si no hay tutor, actualiza solo el registro local de la clínica.
 */
export async function proponerOActualizarDatosTutor({
  clinicaId,
  clinicaNombre,
  clienteId,
  payload,
}) {
  const cliente = await obtenerCliente(clienteId);
  if (!cliente || cliente.clinica_id !== clinicaId) {
    throw new Error("Cliente no encontrado en esta clínica.");
  }

  // Las notas internas van en la mascota, no en el tutor/cliente.
  let tutorId = cliente.tutor_id || null;
  if (!tutorId && cliente.email) {
    const { data: tutorMatch } = await supabase
      .from("tutores")
      .select("id, nombre_completo, telefono, telefono_secundario, direccion, email")
      .eq("email", String(cliente.email).trim().toLowerCase())
      .maybeSingle();
    if (tutorMatch?.id) {
      tutorId = tutorMatch.id;
      await run(
        supabase.from("clinica_clientes").update({ tutor_id: tutorId }).eq("id", clienteId),
        "clientes",
      );
    }
  }

  if (!tutorId) {
    const updated = await actualizarCliente(clienteId, payload);
    return { modo: "inmediato", cliente: updated, solicitud: null };
  }

  const { data: tutor, error: tutorError } = await supabase
    .from("tutores")
    .select("id, nombre_completo, telefono, telefono_secundario, direccion, email")
    .eq("id", tutorId)
    .single();
  if (tutorError || !tutor) {
    throw new Error("No se encontró el tutor vinculado.");
  }

  const { prev, next, changed } = perfilCambioDiff(tutor, payload);
  if (Object.keys(changed).length === 0) {
    return {
      modo: "sin_cambios",
      cliente: await obtenerCliente(clienteId),
      solicitud: null,
    };
  }

  // Cancelar pendientes anteriores de la misma clínica/tutor
  await supabase
    .from("tutor_perfil_solicitudes")
    .update({ estado: "rechazada", resuelto_en: new Date().toISOString() })
    .eq("tutor_id", tutorId)
    .eq("clinica_id", clinicaId)
    .eq("estado", "pendiente");

  const { data: solicitud, error: solError } = await supabase
    .from("tutor_perfil_solicitudes")
    .insert({
      clinica_id: clinicaId,
      cliente_id: clienteId,
      tutor_id: tutorId,
      datos_anteriores: prev,
      datos_propuestos: next,
      estado: "pendiente",
    })
    .select(
      "id, clinica_id, cliente_id, tutor_id, datos_anteriores, datos_propuestos, estado, creado_en",
    )
    .single();

  if (solError) {
    if (/tutor_perfil_solicitudes|schema cache|does not exist/i.test(solError.message)) {
      throw new Error(
        "Falta esquema de cambios de perfil. Ejecutá supabase/chapitas/18_tutor_cambio_perfil.sql.",
      );
    }
    throw missing(solError, "solicitudes") || new Error(solError.message);
  }

  const campos = Object.keys(changed)
    .map((k) =>
      ({
        nombre_completo: "nombre",
        telefono: "teléfono",
        telefono_secundario: "tel. secundario",
        direccion: "dirección",
      })[k],
    )
    .filter(Boolean)
    .join(", ");

  const perfilTitulo = "Cambio de datos pendiente";
  const perfilMensaje = `${clinicaNombre || "Una clínica"} propone actualizar: ${campos || "tu perfil"}. Debés aceptarlo para que se aplique.`;
  await supabase.from("tutor_notificaciones").insert({
    tutor_id: tutorId,
    tipo: "perfil_cambio",
    titulo: perfilTitulo,
    mensaje: perfilMensaje,
    solicitud_id: solicitud.id,
    leida: false,
  });
  dispatchPushNotification({
    audience: "tutor",
    audienceId: tutorId,
    title: perfilTitulo,
    body: perfilMensaje,
    url: "/tutor",
    tag: `perfil-${solicitud.id}`,
  });

  return { modo: "pendiente_tutor", cliente, solicitud };
}

export async function listarSolicitudesPerfilClinica(clinicaId, { soloPendientes = true } = {}) {
  let query = supabase
    .from("tutor_perfil_solicitudes")
    .select(
      "id, clinica_id, cliente_id, tutor_id, datos_anteriores, datos_propuestos, estado, creado_en, resuelto_en, tutores(id, nombre_completo, email)",
    )
    .eq("clinica_id", clinicaId)
    .order("creado_en", { ascending: false })
    .limit(40);
  if (soloPendientes) query = query.eq("estado", "pendiente");
  const { data, error } = await query;
  if (error) {
    if (/tutor_perfil_solicitudes|schema cache|does not exist/i.test(error.message)) return [];
    throw missing(error, "solicitudes") || new Error(error.message);
  }
  return data ?? [];
}

/* ---------- Pacientes ---------- */
const PACIENTE_SELECT =
  "id, clinica_id, cliente_id, nombre, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, peso, color, chip, alergias, enfermedad, notas, notas_internas, foto_url, chapita_codigo, mascota_chapita_id, nro_sistema, activo, fallecido, fallecido_desde, creado_en, clinica_clientes(id, nombre_completo, telefono, email, tutor_id)";

const PACIENTE_SELECT_SIN_NOTAS_INTERNAS =
  "id, clinica_id, cliente_id, nombre, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, peso, color, chip, alergias, enfermedad, notas, foto_url, chapita_codigo, mascota_chapita_id, nro_sistema, activo, fallecido, fallecido_desde, creado_en, clinica_clientes(id, nombre_completo, telefono, email, tutor_id)";

const PACIENTE_SELECT_SIN_NRO =
  "id, clinica_id, cliente_id, nombre, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, peso, color, chip, alergias, enfermedad, notas, notas_internas, foto_url, chapita_codigo, mascota_chapita_id, activo, fallecido, fallecido_desde, creado_en, clinica_clientes(id, nombre_completo, telefono, email, tutor_id)";

const PACIENTE_SELECT_SIN_FALLECIDO =
  "id, clinica_id, cliente_id, nombre, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, peso, color, chip, alergias, enfermedad, notas, notas_internas, foto_url, chapita_codigo, mascota_chapita_id, nro_sistema, activo, creado_en, clinica_clientes(id, nombre_completo, telefono, email, tutor_id)";

const PACIENTE_SELECT_LEGACY =
  "id, clinica_id, cliente_id, nombre, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, peso, color, chip, alergias, notas, foto_url, chapita_codigo, mascota_chapita_id, activo, creado_en, clinica_clientes(id, nombre_completo, telefono, email, tutor_id)";

function withNroSistemaFallback(rows) {
  if (Array.isArray(rows)) {
    return rows.map((r) => ({ ...r, nro_sistema: r.nro_sistema ?? null }));
  }
  return rows ? { ...rows, nro_sistema: rows.nro_sistema ?? null } : rows;
}

function withNotasInternasFallback(rows) {
  if (Array.isArray(rows)) {
    return rows.map((r) => ({ ...r, notas_internas: r.notas_internas ?? null }));
  }
  return rows ? { ...rows, notas_internas: rows.notas_internas ?? null } : rows;
}

async function runPacienteSelect(buildQuery) {
  const { data, error } = await buildQuery(PACIENTE_SELECT);
  if (!error) return data;
  if (/notas_internas|schema cache|does not exist/i.test(error.message || "")) {
    const mid = await buildQuery(PACIENTE_SELECT_SIN_NOTAS_INTERNAS);
    if (!mid.error) return withNotasInternasFallback(mid.data);
  }
  if (/nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    const mid = await buildQuery(PACIENTE_SELECT_SIN_NRO);
    if (!mid.error) return withNroSistemaFallback(mid.data);
  }
  if (/fallecido|schema cache|does not exist/i.test(error.message || "")) {
    const mid = await buildQuery(PACIENTE_SELECT_SIN_FALLECIDO);
    if (!mid.error) {
      const rows = mid.data;
      if (Array.isArray(rows)) {
        return rows.map((r) => ({ ...r, fallecido: false, fallecido_desde: null }));
      }
      return rows
        ? { ...rows, fallecido: false, fallecido_desde: null }
        : rows;
    }
  }
  if (/enfermedad|schema cache|does not exist/i.test(error.message || "")) {
    const legacy = await buildQuery(PACIENTE_SELECT_LEGACY);
    if (legacy.error) throw missing(legacy.error, "pacientes") || new Error(legacy.error.message);
    return withNotasInternasFallback(withNroSistemaFallback(legacy.data));
  }
  throw missing(error, "pacientes") || new Error(error.message);
}

/** Oculta de gestión de mascotas un paciente (p. ej. al quitar clínica de cabecera). */
export async function desactivarPacienteCompartidoEnClinica(clinicaId, mascotaId) {
  if (!clinicaId || !mascotaId) return;
  const { error } = await supabase
    .from("clinica_pacientes")
    .update({ activo: false })
    .eq("clinica_id", clinicaId)
    .or(`mascota_chapita_id.eq.${mascotaId},chapita_codigo.eq.${mascotaId}`);
  if (error && !/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) {
    throw missing(error, "pacientes") || new Error(error.message);
  }
}

async function listarPermisosHcClinica(clinicaId) {
  if (!clinicaId) return [];
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("tutor_id, mascota_id, estado")
    .eq("clinica_id", clinicaId);
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message || "")) {
      return [];
    }
    if (/mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      const legacy = await supabase
        .from("tutor_compartir_clinica")
        .select("tutor_id, estado")
        .eq("clinica_id", clinicaId);
      if (legacy.error) return [];
      return (legacy.data || []).map((s) => ({ ...s, mascota_id: null }));
    }
    throw missing(error, "compartir") || new Error(error.message);
  }
  return data || [];
}

function chapitaDePacienteRow(paciente) {
  return paciente?.mascota_chapita_id || paciente?.chapita_codigo || null;
}

/** True si el tutor quitó (o no tiene activo) el permiso de HC completa para esta mascota. */
function pacienteSinPermisoHc(paciente, permisos) {
  const tutorId = paciente?.clinica_clientes?.tutor_id;
  if (!tutorId || !permisos?.length) return false;
  const share = permisos.find((s) => String(s.tutor_id) === String(tutorId));
  if (!share) return false;
  const chapita = chapitaDePacienteRow(paciente);
  if (share.mascota_id && chapita && String(share.mascota_id) !== String(chapita)) {
    return false;
  }
  return share.estado !== "aceptada";
}

async function anotarSinPermisoPacientes(clinicaId, rows) {
  const list = Array.isArray(rows) ? rows : rows ? [rows] : [];
  if (!list.length) return rows;
  const clinicId = clinicaId || list[0]?.clinica_id || null;
  if (!clinicId) {
    return Array.isArray(rows)
      ? list.map((p) => ({ ...p, sin_permiso: false }))
      : { ...list[0], sin_permiso: false };
  }
  const permisos = await listarPermisosHcClinica(clinicId);
  const annotated = list.map((p) => ({
    ...p,
    sin_permiso: pacienteSinPermisoHc(p, permisos),
  }));
  return Array.isArray(rows) ? annotated : annotated[0];
}

/**
 * Si el tutor revocó el permiso, la clínica conserva la ficha y sus HC locales.
 * Reactiva fichas que el flujo anterior había ocultado al revocar.
 */
export async function reconciliarPacientesCompartidosSinPermiso(clinicaId) {
  if (!clinicaId) return;
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("mascota_id, estado")
    .eq("clinica_id", clinicaId)
    .not("mascota_id", "is", null);
  if (error) {
    if (/tutor_compartir_clinica|mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      return;
    }
    throw missing(error, "compartir") || new Error(error.message);
  }
  const mascotaIds = [
    ...new Set(
      (data || [])
        .filter((s) => s.mascota_id && s.estado !== "aceptada")
        .map((s) => s.mascota_id),
    ),
  ];
  if (!mascotaIds.length) return;

  const { data: mascotas, error: mascotasError } = await supabase
    .from("mascotas")
    .select("id")
    .in("id", mascotaIds);
  if (mascotasError) {
    if (/mascotas|schema cache|does not exist/i.test(mascotasError.message || "")) return;
    throw missing(mascotasError, "mascotas") || new Error(mascotasError.message);
  }
  const existentes = new Set((mascotas || []).map((m) => m.id));

  for (const mascotaId of mascotaIds) {
    if (!existentes.has(mascotaId)) continue;
    const { data: fichas, error: fichasError } = await supabase
      .from("clinica_pacientes")
      .select("id, activo, creado_en")
      .eq("clinica_id", clinicaId)
      .or(`mascota_chapita_id.eq.${mascotaId},chapita_codigo.eq.${mascotaId}`);
    if (fichasError) {
      if (/clinica_pacientes|schema cache|does not exist/i.test(fichasError.message || "")) {
        return;
      }
      throw missing(fichasError, "pacientes") || new Error(fichasError.message);
    }
    const rows = fichas || [];
    if (!rows.length || rows.some((p) => p.activo !== false)) continue;
    const keep = [...rows].sort((a, b) =>
      String(b.creado_en || "").localeCompare(String(a.creado_en || "")),
    )[0];
    if (!keep?.id) continue;
    const { error: reactError } = await supabase
      .from("clinica_pacientes")
      .update({ activo: true })
      .eq("id", keep.id);
    if (reactError && !/clinica_pacientes|schema cache|does not exist/i.test(reactError.message || "")) {
      throw missing(reactError, "pacientes") || new Error(reactError.message);
    }
  }
}

async function reconciliarPacientesListado(clinicaId) {
  try {
    await reconciliarPacientesCompartidosSinPermiso(clinicaId);
  } catch (err) {
    console.error("No se pudo reconciliar pacientes compartidos:", err);
  }
  try {
    // Evita import circular con tutorPortal (tutorPortal → clinicaOps).
    const { reconciliarMascotasCabeceraEnClinica } = await import(
      "@/lib/chapitas/tutorPortal"
    );
    await reconciliarMascotasCabeceraEnClinica(clinicaId);
  } catch (err) {
    console.error("No se pudo reconciliar mascotas de cabecera:", err);
  }
}

function buildPacienteSearchOr(term, { includeNro, tutorClienteIds = [] } = {}) {
  if (!term) return null;
  const nro = normalizeNroSistema(term);
  const parts = [
    `nombre.ilike.%${term}%`,
    `especie.ilike.%${term}%`,
    `raza.ilike.%${term}%`,
    `chapita_codigo.ilike.%${term}%`,
    `mascota_chapita_id.ilike.%${term}%`,
  ];
  if (includeNro) {
    parts.push(`nro_sistema.ilike.%${term}%`);
    if (nro) parts.push(`nro_sistema.eq."${nro}"`);
  }
  if (tutorClienteIds.length) {
    parts.push(`cliente_id.in.(${tutorClienteIds.join(",")})`);
  }
  return parts.join(",");
}

async function buscarClienteIdsPorTermino(clinicaId, term) {
  const q = String(term || "").trim();
  if (!clinicaId || !q) return [];
  let { data, error } = await supabase
    .from("clinica_clientes")
    .select("id")
    .eq("clinica_id", clinicaId)
    .or(
      `nombre_completo.ilike.%${q}%,telefono.ilike.%${q}%,email.ilike.%${q}%,dni.ilike.%${q}%`,
    )
    .limit(80);
  if (error && missingDniSchema(error)) {
    ({ data, error } = await supabase
      .from("clinica_clientes")
      .select("id")
      .eq("clinica_id", clinicaId)
      .or(`nombre_completo.ilike.%${q}%,telefono.ilike.%${q}%,email.ilike.%${q}%`)
      .limit(80));
  }
  if (error) return [];
  return (data || []).map((c) => c.id).filter(Boolean);
}

/**
 * Listado liviano de pacientes con paginación server-side.
 * @returns {{ rows: object[], total: number, limit: number, offset: number }}
 */
const ORDEN_PACIENTES = {
  recientes: { column: "creado_en", ascending: false },
  antiguas: { column: "creado_en", ascending: true },
  nombre_asc: { column: "nombre", ascending: true },
  nombre_desc: { column: "nombre", ascending: false },
  nro_asc: { column: "nro_sistema", ascending: true },
  nro_desc: { column: "nro_sistema", ascending: false },
  edad_mayor: { column: "fecha_nacimiento", ascending: true },
  edad_menor: { column: "fecha_nacimiento", ascending: false },
};

export async function listarPacientesPaginado(
  clinicaId,
  {
    q = "",
    especie = "",
    estado = "todas",
    orden = "recientes",
    clienteId = null,
    limit = 6,
    offset = 0,
    reconciliar = offset === 0,
  } = {},
) {
  if (!clinicaId) return { rows: [], total: 0, limit: 6, offset: 0 };

  if (reconciliar) await reconciliarPacientesListado(clinicaId);

  const term = String(q || "").trim();
  const safeLimit = Math.min(Math.max(Number(limit) || 6, 1), 50);
  const safeOffset = Math.max(Number(offset) || 0, 0);
  const especieFiltro =
    especie && especie !== "todas" ? String(especie).trim() : "";
  const tutorClienteIds = term ? await buscarClienteIdsPorTermino(clinicaId, term) : [];

  const ordenPacientes = ORDEN_PACIENTES[orden] || ORDEN_PACIENTES.recientes;

  async function fetchPage(includeNro, orderBy, ascending = false) {
    const orFilter = buildPacienteSearchOr(term, { includeNro, tutorClienteIds });
    const selects = [
      PACIENTE_SELECT,
      PACIENTE_SELECT_SIN_NOTAS_INTERNAS,
      PACIENTE_SELECT_SIN_NRO,
      PACIENTE_SELECT_SIN_FALLECIDO,
      PACIENTE_SELECT_LEGACY,
    ];
    let lastError = null;
    for (const select of selects) {
      let query = supabase
        .from("clinica_pacientes")
        .select(select, { count: "exact" })
        .eq("clinica_id", clinicaId)
        .eq("activo", true);
      if (clienteId) query = query.eq("cliente_id", clienteId);
      if (especieFiltro) query = query.eq("especie", especieFiltro);
      const tieneFallecido = select.includes("fallecido,");
      if (estado === "fallecidas" && !tieneFallecido) return { rows: [], total: 0 };
      if (tieneFallecido && estado === "activas") query = query.eq("fallecido", false);
      if (tieneFallecido && estado === "fallecidas") query = query.eq("fallecido", true);
      if (orFilter) query = query.or(orFilter);
      const columnaOrden =
        orderBy === "nro_sistema" && !select.includes("nro_sistema") ? "creado_en" : orderBy;
      query = query
        .order(columnaOrden, { ascending, nullsFirst: false })
        .order("id", { ascending: true })
        .range(safeOffset, safeOffset + safeLimit - 1);
      const { data, error, count } = await query;
      if (!error) {
        let rows = data ?? [];
        if (select === PACIENTE_SELECT_SIN_NOTAS_INTERNAS) {
          rows = withNotasInternasFallback(rows);
        } else if (select === PACIENTE_SELECT_SIN_NRO) {
          rows = withNroSistemaFallback(rows);
        } else if (select === PACIENTE_SELECT_SIN_FALLECIDO) {
          rows = rows.map((r) => ({ ...r, fallecido: false, fallecido_desde: null }));
        } else if (select === PACIENTE_SELECT_LEGACY) {
          rows = withNotasInternasFallback(withNroSistemaFallback(rows));
        }
        return {
          rows: await anotarSinPermisoPacientes(clinicaId, rows),
          total: typeof count === "number" ? count : rows.length,
        };
      }
      lastError = error;
      const msg = error.message || "";
      if (
        /notas_internas|nro_sistema|fallecido|enfermedad|schema cache|does not exist/i.test(
          msg,
        )
      ) {
        continue;
      }
      throw missing(error, "pacientes") || new Error(msg);
    }
    throw missing(lastError, "pacientes") || new Error(lastError?.message || "No se pudieron listar mascotas.");
  }

  try {
    return {
      ...(await fetchPage(true, ordenPacientes.column, ordenPacientes.ascending)),
      limit: safeLimit,
      offset: safeOffset,
    };
  } catch (err) {
    if (/creado_en|order/i.test(err?.message || "")) {
      return { ...(await fetchPage(true, "nombre")), limit: safeLimit, offset: safeOffset };
    }
    if (/nro_sistema|schema cache|does not exist/i.test(err?.message || "")) {
      return {
        ...(await fetchPage(false, ordenPacientes.column, ordenPacientes.ascending)),
        limit: safeLimit,
        offset: safeOffset,
      };
    }
    throw err;
  }
}

export async function listarPacientes(clinicaId, q = "") {
  await reconciliarPacientesListado(clinicaId);

  const term = q.trim();
  const tutorClienteIds = term ? await buscarClienteIdsPorTermino(clinicaId, term) : [];

  try {
    const rows =
      (await runPacienteSelect((select) => {
        let query = supabase
          .from("clinica_pacientes")
          .select(select)
          .eq("clinica_id", clinicaId)
          .eq("activo", true)
          .order("nombre");
        const orFilter = buildPacienteSearchOr(term, { includeNro: true, tutorClienteIds });
        if (orFilter) query = query.or(orFilter);
        return query;
      })) ?? [];
    return anotarSinPermisoPacientes(clinicaId, rows);
  } catch (err) {
    if (!/nro_sistema|schema cache|does not exist/i.test(err?.message || "")) throw err;
    const rows =
      (await runPacienteSelect((select) => {
        let query = supabase
          .from("clinica_pacientes")
          .select(select)
          .eq("clinica_id", clinicaId)
          .eq("activo", true)
          .order("nombre");
        const orFilter = buildPacienteSearchOr(term, { includeNro: false, tutorClienteIds });
        if (orFilter) query = query.or(orFilter);
        return query;
      })) ?? [];
    return anotarSinPermisoPacientes(clinicaId, rows);
  }
}

/**
 * Listado liviano de clientes con paginación server-side.
 * @returns {{ rows: object[], total: number, limit: number, offset: number }}
 */
export async function listarClientesPaginado(
  clinicaId,
  { q = "", limit = 6, offset = 0 } = {},
) {
  if (!clinicaId) return { rows: [], total: 0, limit: 6, offset: 0 };
  const term = String(q || "").trim();
  const safeLimit = Math.min(Math.max(Number(limit) || 6, 1), 50);
  const safeOffset = Math.max(Number(offset) || 0, 0);

  async function fetchClients(select, { includeDni = true, filterActivo = true } = {}) {
    let query = supabase
      .from("clinica_clientes")
      .select(select, { count: "exact" })
      .eq("clinica_id", clinicaId);
    if (filterActivo) query = query.eq("activo", true);
    if (term) {
      query = query.or(
        includeDni
          ? `nombre_completo.ilike.%${term}%,email.ilike.%${term}%,telefono.ilike.%${term}%,dni.ilike.%${term}%`
          : `nombre_completo.ilike.%${term}%,email.ilike.%${term}%,telefono.ilike.%${term}%`,
      );
    }
    return query
      .order("creado_en", { ascending: false, nullsFirst: false })
      .range(safeOffset, safeOffset + safeLimit - 1);
  }

  let { data, error, count } = await fetchClients(CLIENTE_SELECT);
  if (error && missingClienteActivoSchema(error)) {
    ({ data, error, count } = await fetchClients(CLIENTE_SELECT_SIN_ACTIVO, {
      filterActivo: false,
    }));
  }
  if (error && missingDniSchema(error)) {
    ({ data, error, count } = await fetchClients(CLIENTE_SELECT_LEGACY, {
      includeDni: false,
      filterActivo: false,
    }));
  }
  if (error && /creado_en|order/i.test(error.message || "")) {
    let query = supabase
      .from("clinica_clientes")
      .select(CLIENTE_SELECT, { count: "exact" })
      .eq("clinica_id", clinicaId)
      .eq("activo", true);
    if (term) {
      query = query.or(
        `nombre_completo.ilike.%${term}%,email.ilike.%${term}%,telefono.ilike.%${term}%,dni.ilike.%${term}%`,
      );
    }
    ({ data, error, count } = await query
      .order("nombre_completo")
      .range(safeOffset, safeOffset + safeLimit - 1));
    if (error && missingClienteActivoSchema(error)) {
      let mid = supabase
        .from("clinica_clientes")
        .select(CLIENTE_SELECT_SIN_ACTIVO, { count: "exact" })
        .eq("clinica_id", clinicaId);
      if (term) {
        mid = mid.or(
          `nombre_completo.ilike.%${term}%,email.ilike.%${term}%,telefono.ilike.%${term}%,dni.ilike.%${term}%`,
        );
      }
      ({ data, error, count } = await mid
        .order("nombre_completo")
        .range(safeOffset, safeOffset + safeLimit - 1));
    }
    if (error && missingDniSchema(error)) {
      let legacy = supabase
        .from("clinica_clientes")
        .select(CLIENTE_SELECT_LEGACY, { count: "exact" })
        .eq("clinica_id", clinicaId);
      if (term) {
        legacy = legacy.or(
          `nombre_completo.ilike.%${term}%,email.ilike.%${term}%,telefono.ilike.%${term}%`,
        );
      }
      ({ data, error, count } = await legacy
        .order("nombre_completo")
        .range(safeOffset, safeOffset + safeLimit - 1));
    }
  }
  if (error) {
    throw new Error(
      /clinica_clientes|schema cache|does not exist/i.test(error.message)
        ? "Falta esquema de clientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql."
        : error.message || "No se pudieron listar los clientes.",
    );
  }
  return {
    rows: data ?? [],
    total: typeof count === "number" ? count : (data || []).length,
    limit: safeLimit,
    offset: safeOffset,
  };
}

/** Conteo liviano de mascotas activas por cliente (solo cliente_id). */
export async function conteoPacientesPorCliente(clinicaId) {
  if (!clinicaId) return new Map();
  const { data, error } = await supabase
    .from("clinica_pacientes")
    .select("cliente_id")
    .eq("clinica_id", clinicaId)
    .eq("activo", true);
  if (error) {
    if (/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) {
      return new Map();
    }
    throw missing(error, "pacientes") || new Error(error.message);
  }
  const counts = new Map();
  for (const p of data || []) {
    const cid = p.cliente_id;
    if (!cid) continue;
    counts.set(cid, (counts.get(cid) || 0) + 1);
  }
  return counts;
}

/** Conteo solo para los clientes visibles (página actual). */
/** Devuelve un Map clienteId → nombres de sus mascotas activas. */
export async function nombresPacientesPorClienteIds(clinicaId, clienteIds) {
  if (!clinicaId) return new Map();
  const ids = [...new Set((clienteIds || []).filter(Boolean).map(String))];
  if (!ids.length) return new Map();
  const { data, error } = await supabase
    .from("clinica_pacientes")
    .select("cliente_id, nombre")
    .eq("clinica_id", clinicaId)
    .eq("activo", true)
    .in("cliente_id", ids)
    .order("nombre");
  if (error) {
    if (/clinica_pacientes|schema cache|does not exist/i.test(error.message || "")) {
      return new Map();
    }
    throw missing(error, "pacientes") || new Error(error.message);
  }
  const nombres = new Map();
  for (const id of ids) nombres.set(id, []);
  for (const p of data || []) {
    const cid = p.cliente_id ? String(p.cliente_id) : null;
    if (!cid) continue;
    nombres.get(cid)?.push(p.nombre?.trim() || "");
  }
  return nombres;
}

async function obtenerNroSistemaMascota(mascotaId) {
  if (!mascotaId) return null;
  const { data } = await supabase
    .from("mascotas")
    .select("nro_sistema")
    .eq("id", mascotaId)
    .maybeSingle();
  return data?.nro_sistema || null;
}

export async function listarPacientesDeCliente(clienteId) {
  const { data: cliente } = await supabase
    .from("clinica_clientes")
    .select("clinica_id")
    .eq("id", clienteId)
    .maybeSingle();
  const clinicaId = cliente?.clinica_id || null;
  if (clinicaId) {
    try {
      await reconciliarPacientesCompartidosSinPermiso(clinicaId);
    } catch (err) {
      console.error("No se pudo reconciliar pacientes compartidos:", err);
    }
  }
  const rows =
    (await runPacienteSelect((select) =>
      supabase
        .from("clinica_pacientes")
        .select(select)
        .eq("cliente_id", clienteId)
        .eq("activo", true)
        .order("nombre"),
    )) ?? [];
  return anotarSinPermisoPacientes(clinicaId || rows[0]?.clinica_id, rows);
}

export async function obtenerPaciente(id) {
  const row = await runPacienteSelect((select) =>
    supabase.from("clinica_pacientes").select(select).eq("id", id).single(),
  );
  if (!row) return row;
  const anotado = await anotarSinPermisoPacientes(row.clinica_id, row);
  if (!anotado?.mascota_chapita_id) return { ...anotado, medicacion: anotado?.medicacion ?? null };
  const { data: mascota } = await supabase
    .from("mascotas")
    .select("medicacion")
    .eq("id", anotado.mascota_chapita_id)
    .maybeSingle();
  return { ...anotado, medicacion: mascota?.medicacion ?? null };
}

function notasPacienteDesdeForm(payload) {
  const parts = [];
  if (payload.medicacion?.trim()) parts.push(`Medicación: ${payload.medicacion.trim()}`);
  if (payload.datos_adicionales?.trim()) parts.push(payload.datos_adicionales.trim());
  if (payload.notas?.trim()) parts.push(payload.notas.trim());
  return parts.length ? parts.join("\n") : null;
}

function sameChapitaId(a, b) {
  const left =
    getCanonicalInsertChapitaId(a) || normalizeChapitaId(a) || String(a || "").trim();
  const right =
    getCanonicalInsertChapitaId(b) || normalizeChapitaId(b) || String(b || "").trim();
  if (!left || !right) return false;
  return left.toLowerCase() === right.toLowerCase();
}

function canonChapitaId(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) return null;
  return getCanonicalInsertChapitaId(trimmed) || normalizeChapitaId(trimmed) || trimmed;
}

/** Resuelve tutor Aguará del cliente local (y lo enlaza si coincide por email). */
async function resolverTutorIdDeCliente(clienteId) {
  if (!clienteId) return null;
  const cliente = await obtenerCliente(clienteId);
  if (!cliente) return null;

  let tutorId = cliente.tutor_id || null;
  if (!tutorId && cliente.email) {
    const { data: tutorMatch } = await supabase
      .from("tutores")
      .select("id")
      .ilike("email", String(cliente.email).trim().toLowerCase())
      .maybeSingle();
    if (tutorMatch?.id) {
      tutorId = tutorMatch.id;
      await supabase
        .from("clinica_clientes")
        .update({ tutor_id: tutorId })
        .eq("id", clienteId);
    }
  }
  return { tutorId, cliente };
}

/**
 * Activa o vincula un identificador físico a la ficha clínica (insert en `mascotas`).
 * Sin esto, `clinica_pacientes.chapita_codigo` queda “de adorno” y el QR sigue vacío.
 */
async function activarIdentificadorParaPaciente(paciente, codigoRaw, perfilPayload = {}) {
  const codigo = canonChapitaId(codigoRaw);
  if (!codigo || isDigitalMascotaId(codigo)) {
    throw new Error("Código de identificador no válido.");
  }

  const resolved = await resolverTutorIdDeCliente(paciente.cliente_id);
  const tutorId = resolved?.tutorId || null;
  const cliente = resolved?.cliente || null;
  if (!tutorId || !cliente) {
    throw new Error(
      "Para activar el identificador, el cliente debe estar vinculado a un tutor Aguará (con email).",
    );
  }

  const { data: existente } = await supabase
    .from("mascotas")
    .select("id, tutor_id, nro_sistema, foto_url")
    .eq("id", codigo)
    .maybeSingle();

  if (existente?.id) {
    if (existente.tutor_id && existente.tutor_id !== tutorId) {
      throw new Error("Ese identificador ya está activado por otro tutor.");
    }
    if (!existente.tutor_id) {
      await supabase
        .from("mascotas")
        .update({
          tutor_id: tutorId,
          nombre_mascota: perfilPayload.nombre || paciente.nombre,
          especie: perfilPayload.especie || paciente.especie || "Canino",
        })
        .eq("id", existente.id);
    }
    return {
      id: existente.id,
      nro_sistema: existente.nro_sistema ?? null,
      foto_url: existente.foto_url ?? null,
    };
  }

  const disponible = await chapitaDisponibleParaActivar(codigo);
  if (!disponible.ok) {
    throw new Error(disponible.message || "Identificador no disponible.");
  }

  const linkActual = paciente.mascota_chapita_id || null;
  if (linkActual && isDigitalMascotaId(linkActual)) {
    const result = await vincularChapitaAMascotaDigital({
      tutorId,
      mascotaDigitalId: linkActual,
      chapitaCodigo: disponible.id,
    });
    return {
      id: result.chapita_id || disponible.id,
      nro_sistema: result.nro_sistema ?? null,
      foto_url: null,
    };
  }

  const castrado =
    perfilPayload.castrado === "si" || perfilPayload.castrado === true
      ? "si"
      : perfilPayload.castrado === "no" || perfilPayload.castrado === false
        ? "no"
        : paciente.castrado === true
          ? "si"
          : paciente.castrado === false
            ? "no"
            : "ns";

  const tutorPayload = {
    id: tutorId,
    nombre_completo: cliente.nombre_completo,
    email: cliente.email,
    telefono: cliente.telefono || "",
    telefono_secundario: cliente.telefono_secundario || null,
  };
  const mascotaPayload = {
    nombre_mascota: perfilPayload.nombre || paciente.nombre,
    especie: perfilPayload.especie || paciente.especie || "Canino",
    raza: perfilPayload.raza || paciente.raza || "",
    sexo: perfilPayload.sexo || paciente.sexo || "Macho",
    castrado,
    temperamento: perfilPayload.temperamento || paciente.temperamento || "Tranquilo",
    fecha_nacimiento: perfilPayload.fecha_nacimiento || paciente.fecha_nacimiento || "",
    peso: perfilPayload.peso ?? paciente.peso ?? "",
    nro_chip: perfilPayload.chip || paciente.chip || "",
    enfermedad: perfilPayload.enfermedad || paciente.enfermedad || "",
    medicacion: "",
    datos_adicionales: perfilPayload.notas || paciente.notas || "",
  };

  const creada = await crearMascotaConIdentificador(
    tutorPayload,
    disponible.id,
    mascotaPayload,
    { fotoUrl: paciente.foto_url || null, skipCabeceraSync: true },
  );
  return {
    id: creada.id,
    nro_sistema: creada.nro_sistema ?? null,
    foto_url: creada.foto_url ?? null,
  };
}

async function insertPacienteConCompat(base) {
  let { data, error } = await supabase
    .from("clinica_pacientes")
    .insert(base)
    .select(PACIENTE_SELECT)
    .single();

  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    const withoutNro = { ...base };
    delete withoutNro.nro_sistema;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(withoutNro)
      .select(PACIENTE_SELECT_SIN_NRO)
      .single());
    if (!error && data) data = { ...data, nro_sistema: null };
  }

  if (error && /enfermedad|schema cache|does not exist/i.test(error.message || "")) {
    const legacy = { ...base };
    if (legacy.enfermedad) {
      const pref = `Enfermedad: ${legacy.enfermedad}`;
      legacy.notas = legacy.notas ? `${pref}\n${legacy.notas}` : pref;
    }
    delete legacy.enfermedad;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(legacy)
      .select(PACIENTE_SELECT_LEGACY)
      .single());
  }

  if (error && /mascota_chapita_id|schema cache|does not exist/i.test(error.message || "")) {
    const withoutChapitaLink = { ...base };
    delete withoutChapitaLink.mascota_chapita_id;
    delete withoutChapitaLink.enfermedad;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(withoutChapitaLink)
      .select(PACIENTE_SELECT_LEGACY)
      .single());
  }

  // Solo si faltan las columnas. Un check (p. ej. varios temperamentos) no debe
  // vaciar castrado/temperamento/enfermedad ni copiarlos a notas.
  if (
    error &&
    !/check constraint|violates/i.test(error.message || "") &&
    /temperamento|castrado/i.test(error.message || "") &&
    /schema cache|does not exist|could not find/i.test(error.message || "")
  ) {
    const legacy = { ...base };
    delete legacy.temperamento;
    delete legacy.castrado;
    delete legacy.enfermedad;
    const legacyNotas = [
      base.castrado === true || base.castrado === false
        ? `Castrado/a: ${base.castrado ? "Sí" : "No"}`
        : null,
      base.temperamento ? `Temperamento: ${base.temperamento}` : null,
      base.enfermedad ? `Enfermedad: ${base.enfermedad}` : null,
      legacy.notas,
    ]
      .filter(Boolean)
      .join("\n");
    legacy.notas = legacyNotas || null;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .insert(legacy)
      .select(PACIENTE_SELECT_LEGACY)
      .single());
  }

  return { data, error };
}

/**
 * Asegura una ficha en `mascotas` visible para el tutor Aguará.
 * - Si hay identificador ya activado del mismo tutor → lo reutiliza.
 * - Si el identificador está libre en inventario → lo activa para el tutor.
 * - Si el código es inválido / de otro tutor → crea mascota digital (DIG-…).
 * - Sin código → digital.
 * @returns {Promise<{ id: string, nro_sistema?: string|null, foto_url?: string|null }|null>}
 */
async function asegurarMascotaDigitalDelTutor({ clinicaId, clienteId, payload }) {
  if (!clienteId) return null;

  const cliente =
    payload?.cliente?.id && String(payload.cliente.id) === String(clienteId)
      ? payload.cliente
      : await obtenerCliente(clienteId);
  if (!cliente) return null;

  let tutorId = cliente.tutor_id || null;
  if (!tutorId && cliente.email) {
    const { data: tutorMatch } = await supabase
      .from("tutores")
      .select("id")
      .ilike("email", String(cliente.email).trim().toLowerCase())
      .maybeSingle();
    if (tutorMatch?.id) {
      tutorId = tutorMatch.id;
      await supabase
        .from("clinica_clientes")
        .update({ tutor_id: tutorId })
        .eq("id", clienteId);
    }
  }
  if (!tutorId) return null;

  const castrado =
    payload.castrado === "si" || payload.castrado === true
      ? "si"
      : payload.castrado === "no" || payload.castrado === false
        ? "no"
        : "ns";

  // Datos del cliente alcanzan para la ficha digital (evita un select extra a tutores).
  const tutorPayload = {
    id: tutorId,
    nombre_completo: cliente.nombre_completo,
    email: cliente.email,
    telefono: cliente.telefono || "",
    telefono_secundario: cliente.telefono_secundario || null,
  };
  const cabeceraId = payload.clinica_cabecera_id || null;
  const mascotaPayload = {
    nombre_mascota: payload.nombre,
    especie: payload.especie || "Canino",
    raza: payload.raza || "",
    sexo: payload.sexo || "Macho",
    castrado,
    temperamento: payload.temperamento || "Tranquilo",
    fecha_nacimiento: payload.fecha_nacimiento || "",
    peso: payload.peso ?? "",
    nro_chip: payload.nro_chip || payload.chip || "",
    enfermedad: payload.enfermedad || "",
    medicacion: payload.medicacion || "",
    datos_adicionales: payload.datos_adicionales || "",
    // Vacío / null = sin clínica de cabecera (no forzar la clínica de la sesión).
    clinica_cabecera_id: cabeceraId,
    clinica_ref_nombre: payload.clinica_ref_nombre || "",
    clinica_ref_direccion: payload.clinica_ref_direccion || "",
    clinica_ref_telefono: payload.clinica_ref_telefono || "",
  };

  // Si la cabecera es esta misma clínica, crearPaciente ya da de alta el paciente: no sync duplicado.
  const skipCabeceraSync =
    !cabeceraId || String(cabeceraId) === String(clinicaId);

  const wrap = (row) =>
    row?.id
      ? {
          id: row.id,
          nro_sistema: row.nro_sistema ?? null,
          foto_url: row.foto_url ?? payload.foto_url ?? null,
        }
      : null;

  const codigoRaw =
    String(payload.mascota_chapita_id || payload.chapita_codigo || "").trim() || null;
  const codigo = codigoRaw
    ? getCanonicalInsertChapitaId(codigoRaw) || normalizeChapitaId(codigoRaw) || codigoRaw
    : null;

  try {
    if (codigo) {
      const { data: existente } = await supabase
        .from("mascotas")
        .select("id, tutor_id, nro_sistema, foto_url")
        .eq("id", codigo)
        .maybeSingle();

      if (existente?.id) {
        if (!existente.tutor_id || existente.tutor_id === tutorId) {
          if (!existente.tutor_id) {
            await supabase
              .from("mascotas")
              .update({
                tutor_id: tutorId,
                nombre_mascota: mascotaPayload.nombre_mascota,
                especie: mascotaPayload.especie,
              })
              .eq("id", existente.id);
          }
          return wrap(existente);
        }
        throw new Error("Ese identificador ya está activado por otro tutor.");
      }

      const disponible = await chapitaDisponibleParaActivar(codigo);
      if (!disponible.ok) {
        throw new Error(
          disponible.message ||
            "No se pudo activar el identificador (no disponible o no está en inventario).",
        );
      }
      const activada = await crearMascotaConIdentificador(
        tutorPayload,
        disponible.id,
        mascotaPayload,
        {
          foto: payload.foto || null,
          fotoUrl: payload.foto_url || null,
          skipCabeceraSync,
        },
      );
      return wrap(activada);
    }

    const mascota = await crearMascotaSinChapita(tutorPayload, mascotaPayload, {
      foto: payload.foto || null,
      fotoUrl: payload.foto_url || null,
      skipCabeceraSync,
    });
    const wrapped = wrap(mascota);
    return wrapped ? { ...wrapped, recienCreada: true } : null;
  } catch (err) {
    // Si pidieron un identificador físico, no silenciar: el alta debe fallar con mensaje claro.
    if (codigo) throw err;
    console.error("No se pudo crear la ficha digital para el tutor:", err);
    return null;
  }
}

export async function crearPaciente(clinicaId, payload) {
  let fotoUrl = payload.foto_url || null;
  // Si viene File y aún no hay URL, subir antes de crear ficha clínica / digital.
  if (!fotoUrl && payload.foto) {
    const { uploadFotoMascota } = await import("@/lib/chapitas/mascotasTutor");
    fotoUrl = await uploadFotoMascota(
      `clinica/${clinicaId}`,
      payload.foto,
    );
  }

  // Una sola subida: URL lista; no reenviar File para no duplicar storage.
  const payloadConFoto = { ...payload, foto_url: fotoUrl, foto: null };
  const mascotaVinculada = await asegurarMascotaDigitalDelTutor({
    clinicaId,
    clienteId: payload.cliente_id,
    payload: payloadConFoto,
  });
  const mascotaVinculadaId = mascotaVinculada?.id || null;
  // Vincular ficha tutor (puede ser DIG- interno). El código visible solo si hay fila real en `mascotas`.
  const mascotaChapitaId =
    mascotaVinculadaId || String(payload.mascota_chapita_id || "").trim() || null;
  const codigoPayload = String(payload.chapita_codigo || "").trim() || null;
  const chapitaCodigo = formatIdentificadorPublico(mascotaVinculadaId) || null;
  if (codigoPayload && !chapitaCodigo) {
    throw new Error(
      "No se pudo activar el identificador. Verificá que esté en inventario y disponible, y que el cliente tenga tutor Aguará.",
    );
  }
  const nroSistema =
    payload.nro_sistema ||
    (mascotaVinculada && Object.prototype.hasOwnProperty.call(mascotaVinculada, "nro_sistema")
      ? mascotaVinculada.nro_sistema
      : mascotaVinculadaId
        ? await obtenerNroSistemaMascota(mascotaVinculadaId)
        : null) ||
    null;

  // Preferir foto ya conocida (subida previa o del insert) sin otro round-trip.
  if (!fotoUrl && mascotaVinculada?.foto_url) {
    fotoUrl = mascotaVinculada.foto_url;
  }

  const base = {
    clinica_id: clinicaId,
    cliente_id: payload.cliente_id,
    nombre: payload.nombre.trim(),
    especie: payload.especie?.trim() || "Canino",
    raza: payload.raza?.trim() || null,
    sexo: payload.sexo?.trim() || null,
    fecha_nacimiento: payload.fecha_nacimiento || null,
    peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
    color: payload.color?.trim() || null,
    chip: payload.chip?.trim() || payload.nro_chip?.trim() || null,
    // enfermedad ≠ alergias (antes se mezclaban)
    enfermedad: payload.enfermedad?.trim() || null,
    alergias: payload.alergias?.trim() || null,
    notas: notasPacienteDesdeForm(payload),
    foto_url: fotoUrl || null,
    chapita_codigo: chapitaCodigo,
    mascota_chapita_id: mascotaChapitaId,
    nro_sistema: nroSistema,
    temperamento: payload.temperamento || null,
    castrado:
      payload.castrado === "si" || payload.castrado === true
        ? true
        : payload.castrado === "no" || payload.castrado === false
          ? false
          : payload.castrado === "ns"
            ? null
            : null,
  };

  // Si el sync de clínica de cabecera ya creó la ficha, actualizar (con foto) en lugar de duplicar.
  // Una mascota digital recién creada todavía no puede tener ficha previa en esta clínica.
  if (mascotaChapitaId && !mascotaVinculada?.recienCreada) {
    const { data: existentes } = await supabase
      .from("clinica_pacientes")
      .select("id, foto_url, activo")
      .eq("clinica_id", clinicaId)
      .eq("mascota_chapita_id", mascotaChapitaId)
      .order("creado_en", { ascending: true });
    const keep = (existentes || []).find((r) => r.activo !== false) || (existentes || [])[0];
    if (keep?.id) {
      try {
        const patch = {
          cliente_id: base.cliente_id,
          nombre: base.nombre,
          especie: base.especie,
          raza: base.raza,
          sexo: base.sexo,
          fecha_nacimiento: base.fecha_nacimiento,
          peso: base.peso,
          color: base.color,
          chip: base.chip,
          alergias: base.alergias,
          notas: base.notas,
          foto_url: fotoUrl || keep.foto_url || null,
          chapita_codigo: base.chapita_codigo,
          mascota_chapita_id: base.mascota_chapita_id,
          temperamento: base.temperamento,
          castrado: base.castrado,
          activo: true,
        };
        if (base.enfermedad != null) patch.enfermedad = base.enfermedad;
        if (base.nro_sistema != null) patch.nro_sistema = base.nro_sistema;

        const updated = await runPacienteSelect((select) =>
          supabase.from("clinica_pacientes").update(patch).eq("id", keep.id).select(select).single(),
        );
        if (updated) {
          await espejarPacienteEnFichaQr(updated, {
            medicacion: payloadConFoto.medicacion,
          });
          try {
            const { data: snapRow } = await supabase
              .from("clinica_pacientes")
              .select("esquema_vacunacion")
              .eq("id", keep.id)
              .maybeSingle();
            if (!snapRow?.esquema_vacunacion) {
              const { adjuntarEsquemaAlCrearPaciente } = await import(
                "@/lib/chapitas/esquemaVacunacion"
              );
              await adjuntarEsquemaAlCrearPaciente(
                keep.id,
                clinicaId,
                updated.especie || base.especie,
              );
            }
          } catch (esquemaErr) {
            console.warn(
              "No se pudo adjuntar esquema de vacunación al paciente existente:",
              esquemaErr,
            );
          }
          return updated;
        }
      } catch (updErr) {
        console.error("No se pudo actualizar paciente existente tras sync:", updErr);
      }

      // Fallback mínimo: al menos la foto.
      if (fotoUrl) {
        const { error: fotoErr } = await supabase
          .from("clinica_pacientes")
          .update({ foto_url: fotoUrl, activo: true })
          .eq("id", keep.id);
        if (fotoErr) {
          console.error("No se pudo actualizar la foto del paciente existente:", fotoErr);
        } else {
          try {
            const refreshed = await obtenerPaciente(keep.id);
            if (refreshed) {
              await espejarFotoEnFichaQr(refreshed, fotoUrl);
              return refreshed;
            }
          } catch {
            /* ignore */
          }
        }
      }
    }
  }

  const { data, error } = await insertPacienteConCompat(base);

  if (error) {
    if (/clinica_pacientes_temperamento_check|temperamentos_validos/i.test(error.message || "")) {
      throw new Error(
        "No se pudo guardar más de un temperamento. Ejecutá supabase/chapitas/90_temperamento_multiple.sql en Supabase.",
      );
    }
    throw (
      (/clinica_pacientes|schema cache|does not exist/i.test(error.message)
        ? new Error("Falta el esquema de pacientes. Ejecutá supabase/chapitas/11_clinica_operativa.sql.")
        : null) || new Error(error.message || "No se pudo crear el paciente.")
    );
  }

  if (data?.id) {
    await espejarPacienteEnFichaQr(
      {
        ...data,
        mascota_chapita_id: data.mascota_chapita_id || mascotaChapitaId,
      },
      { medicacion: payloadConFoto.medicacion },
    );
    try {
      const { adjuntarEsquemaAlCrearPaciente } = await import(
        "@/lib/chapitas/esquemaVacunacion"
      );
      await adjuntarEsquemaAlCrearPaciente(data.id, clinicaId, data.especie || base.especie);
    } catch (esquemaErr) {
      console.warn("No se pudo adjuntar esquema de vacunación al paciente:", esquemaErr);
    }
  }

  return data;
}

/**
 * Busca una mascota Aguará por número de sistema (AG-000001) o identificador (T1-001, DIG-…).
 */
export async function buscarMascotaPorIdentificador(codigo) {
  const raw = String(codigo || "").trim();
  if (!raw) return null;

  const selectCols =
    "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, nro_sistema, enfermedad, medicacion, tutor_id";

  const nro = normalizeNroSistema(raw);
  if (nro || isNroSistema(raw)) {
    const key = nro || raw.toUpperCase();
    let { data, error } = await supabase
      .from("mascotas")
      .select(selectCols)
      .eq("nro_sistema", key)
      .maybeSingle();
    if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
      return null;
    }
    if (error) throw missing(error, "mascotas") || new Error(error.message);
    if (data) return data;
  }

  const id =
    getCanonicalInsertChapitaId(raw) || normalizeChapitaId(raw) || raw.toLowerCase();
  let { data, error } = await supabase
    .from("mascotas")
    .select(selectCols)
    .eq("id", id)
    .maybeSingle();
  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("mascotas")
      .select(
        "id, nombre_mascota, especie, raza, sexo, castrado, temperamento, fecha_nacimiento, foto_url, nro_chip, enfermedad, medicacion, tutor_id",
      )
      .eq("id", id)
      .maybeSingle());
    if (!error && data) return { ...data, nro_sistema: null };
  }
  if (error) throw missing(error, "mascotas") || new Error(error.message);
  return data || null;
}

/**
 * Asocia al cliente una mascota ya existente:
 * - por `pacienteId` (paciente de esta clínica → se reasigna el dueño)
 * - por `codigo` de identificador Aguará (importa / vincula como paciente)
 */
export async function asociarMascotaExistenteACliente(
  clinicaId,
  clienteId,
  { pacienteId, codigo } = {},
) {
  if (!clinicaId || !clienteId) throw new Error("Faltan clínica o cliente.");

  if (pacienteId) {
    const actual = await runPacienteSelect((select) =>
      supabase
        .from("clinica_pacientes")
        .select(select)
        .eq("id", pacienteId)
        .eq("clinica_id", clinicaId)
        .maybeSingle(),
    );
    if (!actual) {
      throw new Error("Esa mascota no pertenece a esta clínica.");
    }
    if (actual.cliente_id === clienteId) return actual;
    return runPacienteSelect((select) =>
      supabase
        .from("clinica_pacientes")
        .update({ cliente_id: clienteId, activo: true })
        .eq("id", pacienteId)
        .eq("clinica_id", clinicaId)
        .select(select)
        .single(),
    );
  }

  const mascota = await buscarMascotaPorIdentificador(codigo);
  if (!mascota) {
    throw new Error("No se encontró una mascota con ese identificador.");
  }

  const existentes =
    (await runPacienteSelect((select) =>
      supabase
        .from("clinica_pacientes")
        .select(select)
        .eq("clinica_id", clinicaId)
        .or(`mascota_chapita_id.eq.${mascota.id},chapita_codigo.eq.${mascota.id}`)
        .limit(1),
    )) || [];

  if (existentes[0]) {
    const row = existentes[0];
    if (row.cliente_id === clienteId && row.activo !== false) return row;
    return runPacienteSelect((select) =>
      supabase
        .from("clinica_pacientes")
        .update({ cliente_id: clienteId, activo: true })
        .eq("id", row.id)
        .select(select)
        .single(),
    );
  }

  return crearPaciente(clinicaId, {
    cliente_id: clienteId,
    nombre: mascota.nombre_mascota,
    especie: mascota.especie || "Canino",
    raza: mascota.raza || "",
    sexo: mascota.sexo || null,
    castrado:
      mascota.castrado === true ? "si" : mascota.castrado === false ? "no" : "ns",
    temperamento: mascota.temperamento || null,
    fecha_nacimiento: mascota.fecha_nacimiento || null,
    nro_chip: mascota.nro_chip || null,
    enfermedad: mascota.enfermedad || null,
    medicacion: mascota.medicacion || null,
    foto_url: mascota.foto_url || null,
    chapita_codigo: mascota.id,
    mascota_chapita_id: mascota.id,
    nro_sistema: mascota.nro_sistema || null,
  });
}

export async function actualizarPaciente(id, payload) {
  const actual = await obtenerPaciente(id);
  if (!actual?.id) throw new Error("No se encontró el paciente.");

  const codigoIngresadoRaw = payload.chapita_codigo?.trim() || null;
  const codigoCanonico = canonChapitaId(codigoIngresadoRaw);
  const codigoPublico = formatIdentificadorPublico(codigoCanonico);
  const linkActual = actual.mascota_chapita_id || null;
  const linkEsFisico = Boolean(linkActual && !isDigitalMascotaId(linkActual));

  let mascotaChapitaId = linkActual;
  let chapitaCodigo = formatIdentificadorPublico(linkActual) || actual.chapita_codigo || null;
  let nroSistemaExtra = null;

  if (codigoPublico) {
    let yaVinculadoOk = false;
    if (linkEsFisico && sameChapitaId(linkActual, codigoCanonico)) {
      const idLookup = canonChapitaId(linkActual) || linkActual;
      const { data: row } = await supabase
        .from("mascotas")
        .select("id")
        .eq("id", idLookup)
        .maybeSingle();
      yaVinculadoOk = Boolean(row?.id);
    }

    if (!yaVinculadoOk) {
      if (linkEsFisico && !sameChapitaId(linkActual, codigoCanonico)) {
        const idLookup = canonChapitaId(linkActual) || linkActual;
        const { data: rowActual } = await supabase
          .from("mascotas")
          .select("id")
          .eq("id", idLookup)
          .maybeSingle();
        if (rowActual?.id) {
          throw new Error(
            `Esta mascota ya tiene el identificador ${formatIdentificadorPublico(linkActual) || linkActual}. No se puede reemplazar por otro desde la clínica.`,
          );
        }
      }

      const activado = await activarIdentificadorParaPaciente(
        actual,
        codigoCanonico,
        payload,
      );
      mascotaChapitaId = activado.id;
      chapitaCodigo = formatIdentificadorPublico(activado.id) || activado.id;
      nroSistemaExtra = activado.nro_sistema || null;
    } else {
      mascotaChapitaId = linkActual;
      chapitaCodigo = formatIdentificadorPublico(linkActual) || linkActual;
    }
  } else if (linkEsFisico) {
    // No borrar un identificador ya activado dejando el campo vacío por accidente.
    chapitaCodigo = formatIdentificadorPublico(linkActual) || linkActual;
    mascotaChapitaId = linkActual;
  } else {
    chapitaCodigo = null;
  }

  const updatePayload = {
    nombre: payload.nombre.trim(),
    especie: payload.especie?.trim() || "Canino",
    raza: payload.raza?.trim() || null,
    sexo: payload.sexo?.trim() || null,
    fecha_nacimiento: payload.fecha_nacimiento || null,
    peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
    color: payload.color?.trim() || null,
    chip: payload.chip?.trim() || null,
    enfermedad: payload.enfermedad?.trim() || null,
    alergias: payload.alergias?.trim() || null,
    notas: payload.notas?.trim() || null,
    chapita_codigo: chapitaCodigo,
    mascota_chapita_id: mascotaChapitaId,
    temperamento: payload.temperamento?.trim() || null,
    castrado:
      payload.castrado === "si" || payload.castrado === true
        ? true
        : payload.castrado === "no" || payload.castrado === false
          ? false
          : payload.castrado === "ns"
            ? null
            : payload.castrado == null
              ? null
              : null,
  };
  if (nroSistemaExtra) {
    updatePayload.nro_sistema = nroSistemaExtra;
  }
  if (Object.prototype.hasOwnProperty.call(payload, "notas_internas")) {
    updatePayload.notas_internas = payload.notas_internas?.trim() || null;
  }

  let { data, error } = await supabase
    .from("clinica_pacientes")
    .update(updatePayload)
    .eq("id", id)
    .select(PACIENTE_SELECT)
    .single();

  if (error && /nro_sistema|schema cache|does not exist/i.test(error.message || "")) {
    delete updatePayload.nro_sistema;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_SIN_NRO)
      .single());
    if (!error && data) data = { ...data, nro_sistema: nroSistemaExtra || data.nro_sistema || null };
  }

  if (error && /mascota_chapita_id|schema cache|does not exist/i.test(error.message || "")) {
    delete updatePayload.mascota_chapita_id;
    delete updatePayload.nro_sistema;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_LEGACY)
      .single());
    if (!error && data) {
      data = { ...data, mascota_chapita_id: mascotaChapitaId, nro_sistema: nroSistemaExtra || null };
    }
  }

  if (error && /notas_internas|schema cache|does not exist/i.test(error.message || "")) {
    delete updatePayload.notas_internas;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_SIN_NOTAS_INTERNAS)
      .single());
    if (!error && data) data = withNotasInternasFallback(data);
    if (error && /notas_internas/i.test(error.message || "")) {
      throw new Error(
        "Falta el esquema de notas internas. Ejecutá supabase/chapitas/69_clinica_paciente_notas_internas.sql en Supabase.",
      );
    }
  }

  if (error && /fallecido|schema cache|does not exist/i.test(error.message || "")) {
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_SIN_FALLECIDO)
      .single());
    if (!error && data) data = { ...data, fallecido: false, fallecido_desde: null };
  }

  if (
    error &&
    !/check constraint|violates/i.test(error.message || "") &&
    /temperamento|castrado/i.test(error.message || "") &&
    /schema cache|does not exist|could not find/i.test(error.message || "")
  ) {
    delete updatePayload.temperamento;
    delete updatePayload.castrado;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_SIN_FALLECIDO)
      .single());
    if (!error && data) data = { ...data, fallecido: false, fallecido_desde: null };
  }

  if (error && /enfermedad|schema cache|does not exist/i.test(error.message || "")) {
    delete updatePayload.enfermedad;
    delete updatePayload.notas_internas;
    ({ data, error } = await supabase
      .from("clinica_pacientes")
      .update(updatePayload)
      .eq("id", id)
      .select(PACIENTE_SELECT_LEGACY)
      .single());
  }

  if (error && /clinica_pacientes_temperamento_check|temperamentos_validos/i.test(error.message || "")) {
    throw new Error(
      "No se pudo guardar más de un temperamento. Ejecutá supabase/chapitas/90_temperamento_multiple.sql en Supabase.",
    );
  }
  if (error) throw missing(error, "pacientes") || new Error(error.message);

  // Best-effort: la ficha pública del QR lee `mascotas` (también IDs digitales DIG-…).
  await espejarPacienteEnFichaQr(
    {
      ...data,
      mascota_chapita_id: data?.mascota_chapita_id || mascotaChapitaId,
    },
    Object.prototype.hasOwnProperty.call(payload, "medicacion")
      ? { medicacion: payload.medicacion }
      : {},
  );

  return data;
}

/**
 * Actualiza la foto de perfil del paciente clínico.
 * Si está vinculado a Aguará, también actualiza `mascotas.foto_url`.
 */
export async function actualizarFotoPacienteClinica(pacienteId, clinicaId, file) {
  if (!pacienteId) throw new Error("Falta el paciente.");
  if (!file) throw new Error("Elegí una foto.");

  const { uploadFotoMascota } = await import("@/lib/chapitas/mascotasTutor");
  const folder = clinicaId
    ? `clinica/${clinicaId}`
    : `paciente/${pacienteId}`;
  const fotoUrl = await uploadFotoMascota(folder, file);
  if (!fotoUrl) throw new Error("No se pudo subir la foto.");

  const data = await runPacienteSelect((select) =>
    supabase
      .from("clinica_pacientes")
      .update({ foto_url: fotoUrl })
      .eq("id", pacienteId)
      .select(select)
      .single(),
  );

  await espejarFotoEnFichaQr(data, fotoUrl);

  return data;
}

/** Guarda solo las notas internas (locales a esta clínica; no van al tutor ni a otras clínicas). */
export async function actualizarNotasInternasPaciente(id, notasInternas) {
  const texto = String(notasInternas || "").trim() || null;
  let { data, error } = await supabase
    .from("clinica_pacientes")
    .update({ notas_internas: texto })
    .eq("id", id)
    .select(PACIENTE_SELECT)
    .single();

  if (error && /notas_internas|schema cache|does not exist/i.test(error.message || "")) {
    throw new Error(
      "Falta el esquema de notas internas. Ejecutá supabase/chapitas/69_clinica_paciente_notas_internas.sql en Supabase.",
    );
  }
  if (error) throw missing(error, "pacientes") || new Error(error.message);
  return data;
}

/** Marca / desmarca fallecido en el paciente clínico y sincroniza la mascota Aguará si está vinculada. */
export async function marcarPacienteFallecido(pacienteId, fallecido) {
  if (!pacienteId) throw new Error("Falta el paciente.");
  const esFallecido = Boolean(fallecido);

  const { data: actual, error: readError } = await supabase
    .from("clinica_pacientes")
    .select("id, fallecido_desde, mascota_chapita_id, chapita_codigo")
    .eq("id", pacienteId)
    .single();

  if (readError) {
    if (/fallecido|schema cache|does not exist/i.test(readError.message || "")) {
      throw new Error(
        "Falta el esquema de paciente fallecido. Ejecutá supabase/chapitas/59_clinica_paciente_fallecido.sql en Supabase.",
      );
    }
    throw missing(readError, "pacientes") || new Error(readError.message);
  }

  const payload = {
    fallecido: esFallecido,
    fallecido_desde: esFallecido
      ? actual?.fallecido_desde || new Date().toISOString()
      : null,
  };

  let { data, error } = await supabase
    .from("clinica_pacientes")
    .update(payload)
    .eq("id", pacienteId)
    .select(PACIENTE_SELECT)
    .single();

  if (error) {
    if (/fallecido|schema cache|does not exist/i.test(error.message || "")) {
      throw new Error(
        "Falta el esquema de paciente fallecido. Ejecutá supabase/chapitas/59_clinica_paciente_fallecido.sql en Supabase.",
      );
    }
    throw missing(error, "pacientes") || new Error(error.message);
  }

  await espejarFallecidoEnFichaQr(
    data,
    esFallecido,
    esFallecido ? payload.fallecido_desde : null,
  );

  return data;
}

/* ---------- Citas ---------- */
const CITA_SELECT =
  "id, clinica_id, paciente_id, cliente_id, veterinario_id, servicio_id, inicio, fin, estado, motivo, notas, creado_en, clinica_pacientes(id, nombre, especie, raza), clinica_clientes(id, nombre_completo, telefono, email, tutor_id), clinica_veterinarios(id, nombre, color), clinica_servicios(id, nombre, codigo)";

export async function listarCitasRango(clinicaId, desdeISO, hastaISO, veterinarioId) {
  let query = supabase
    .from("clinica_citas")
    .select(CITA_SELECT)
    .eq("clinica_id", clinicaId)
    .neq("estado", "lista_espera")
    .gte("inicio", desdeISO)
    .lte("inicio", hastaISO)
    .order("inicio");
  if (veterinarioId) query = query.eq("veterinario_id", veterinarioId);
  return (await run(query, "citas")) ?? [];
}

export async function listarCitasHoy(clinicaId) {
  return listarCitasRango(clinicaId, startOfDayISO(), endOfDayISO());
}

/** Historias clínicas de hoy creadas sin turno asociado. */
export async function listarConsultasSinTurnoHoy(clinicaId) {
  if (!clinicaId) return [];
  try {
    const rows = await runConsultaListSelect((select) =>
      supabase
        .from("clinica_consultas")
        .select(select)
        .eq("clinica_id", clinicaId)
        .is("cita_id", null)
        .gte("fecha", startOfDayISO())
        .lte("fecha", endOfDayISO())
        .order("fecha", { ascending: true }),
    );
    return rows ?? [];
  } catch (err) {
    if (/cita_id|schema cache|does not exist/i.test(err?.message || "")) return [];
    throw err;
  }
}

export async function listarEspera(clinicaId) {
  // Dos queries: evita mezclar citas del día “en_espera” con lista_espera sin horario.
  const [esperaSala, lista] = await Promise.all([
    run(
      supabase
        .from("clinica_citas")
        .select(CITA_SELECT)
        .eq("clinica_id", clinicaId)
        .eq("estado", "en_espera")
        .gte("inicio", startOfDayISO())
        .lte("inicio", endOfDayISO())
        .order("inicio"),
      "citas",
    ),
    run(
      supabase
        .from("clinica_citas")
        .select(CITA_SELECT)
        .eq("clinica_id", clinicaId)
        .eq("estado", "lista_espera")
        .order("creado_en"),
      "citas",
    ),
  ]);
  return [...(esperaSala ?? []), ...(lista ?? [])];
}

export async function crearCita(clinicaId, payload) {
  const estado = payload.estado || "confirmada";
  if (payload.inicio) {
    await validarDisponibilidadVeterinario({
      clinicaId,
      veterinarioId: payload.veterinario_id,
      inicio: payload.inicio,
      fin: payload.fin,
      requerirVeterinario: true,
      permitirOcupado: estado === "lista_espera",
    });
  }
  await validarVeterinarioOfreceServicio(payload.veterinario_id, payload.servicio_id);

  const created = await run(
    supabase
      .from("clinica_citas")
      .insert({
        clinica_id: clinicaId,
        paciente_id: payload.paciente_id || null,
        cliente_id: payload.cliente_id || null,
        veterinario_id: payload.veterinario_id || null,
        servicio_id: payload.servicio_id || null,
        inicio: payload.inicio || null,
        fin: payload.fin || null,
        estado,
        motivo: payload.motivo?.trim() || null,
        notas: payload.notas?.trim() || null,
      })
      .select(CITA_SELECT)
      .single(),
    "citas",
  );

  if (estado === "confirmada") {
    await notificarTutorCambioCita(created, "agendada");
  }

  return created;
}

export async function actualizarCita(id, payload) {
  const estado = payload.estado;
  const inicio = payload.inicio;
  const veterinarioId = payload.veterinario_id;
  const { data: actual } = await supabase
    .from("clinica_citas")
    .select("clinica_id, veterinario_id, inicio, estado")
    .eq("id", id)
    .maybeSingle();

  const vetFinal = veterinarioId ?? actual?.veterinario_id;
  if (inicio) {
    if (actual?.clinica_id) {
      await validarDisponibilidadVeterinario({
        clinicaId: actual.clinica_id,
        veterinarioId: vetFinal,
        inicio,
        fin: payload.fin,
        citaIdExcluir: id,
        requerirVeterinario: true,
        permitirOcupado: estado === "lista_espera",
      });
    }
  }
  await validarVeterinarioOfreceServicio(vetFinal, payload.servicio_id);

  const updated = await run(
    supabase
      .from("clinica_citas")
      .update({
        ...payload,
        actualizado_en: new Date().toISOString(),
      })
      .eq("id", id)
      .select(CITA_SELECT)
      .single(),
    "citas",
  );

  if (estado === "cancelada" || estado === "no_asistio") {
    await desvincularConsultasDeCita(id, actual?.clinica_id || updated?.clinica_id);
  }

  if (
    actual?.estado === "lista_espera" &&
    updated?.estado === "confirmada" &&
    updated?.inicio
  ) {
    await notificarTutorCambioCita(updated, "confirmada");
  } else if (
    inicio &&
    actual?.inicio &&
    new Date(inicio).getTime() !== new Date(actual.inicio).getTime()
  ) {
    await notificarTutorCambioCita(updated, "reprogramada");
  }

  return updated;
}

async function resolverTutorIdDeCita(cita) {
  if (cita?.clinica_clientes?.tutor_id) return cita.clinica_clientes.tutor_id;
  if (!cita?.cliente_id) return null;
  const { data: cliente } = await supabase
    .from("clinica_clientes")
    .select("tutor_id, email")
    .eq("id", cita.cliente_id)
    .maybeSingle();
  if (cliente?.tutor_id) return cliente.tutor_id;
  const email = String(cliente?.email || "")
    .trim()
    .toLowerCase();
  if (!email) return null;
  const { data: tutor } = await supabase
    .from("tutores")
    .select("id")
    .ilike("email", email)
    .maybeSingle();
  return tutor?.id || null;
}

export async function notificarTutorCambioCita(cita, estado) {
  const tutorId = await resolverTutorIdDeCita(cita);
  if (!tutorId) return;

  const cuando = cita?.inicio ? formatDateTime(cita.inicio) : "sin horario";
  const mascota = cita?.clinica_pacientes?.nombre || "tu mascota";
  const map = {
    agendada: {
      tipo: "cita_confirmada",
      titulo: "Turno agendado",
      mensaje: `La clínica te agendó un turno para ${mascota} · ${cuando}`,
    },
    confirmada: {
      tipo: "cita_confirmada",
      titulo: "Turno confirmado",
      mensaje: `La clínica confirmó el turno de ${mascota} · ${cuando}`,
    },
    cancelada: {
      tipo: "cita_cancelada",
      titulo: "Turno cancelado",
      mensaje: `La clínica canceló el turno de ${mascota} · ${cuando}`,
    },
    reprogramada: {
      tipo: "cita_reprogramada",
      titulo: "Turno reprogramado",
      mensaje: `La clínica reprogramó el turno de ${mascota} · ${cuando}`,
    },
  };
  const payload = map[estado];
  if (!payload) return;

  const baseInsert = {
    tutor_id: tutorId,
    tipo: payload.tipo,
    titulo: payload.titulo,
    mensaje: payload.mensaje,
    leida: false,
    cita_id: cita?.id || null,
  };
  let { error } = await supabase.from("tutor_notificaciones").insert(baseInsert);
  if (error && /cita_id|schema cache|does not exist/i.test(error.message || "")) {
    delete baseInsert.cita_id;
    ({ error } = await supabase.from("tutor_notificaciones").insert(baseInsert));
  }
  if (error && !/tutor_notificaciones|schema cache|does not exist/i.test(error.message || "")) {
    console.error(error);
  } else if (!error) {
    dispatchPushNotification({
      audience: "tutor",
      audienceId: tutorId,
      title: payload.titulo,
      body: payload.mensaje,
      url: "/tutor?tab=agenda",
      tag: `cita-${payload.tipo}-${cita?.id || tutorId}`,
    });
  }
}

export async function cambiarEstadoCita(id, estado, { veterinarioId } = {}) {
  const { data: actual } = await supabase
    .from("clinica_citas")
    .select("id, veterinario_id, inicio, clinica_id, servicio_id, estado")
    .eq("id", id)
    .maybeSingle();

  if (estado === "confirmada") {
    const vetFinal = veterinarioId || actual?.veterinario_id;
    if (!vetFinal) {
      throw new Error(
        "Asigná un veterinario antes de confirmar. El tutor pidió turno según disponibilidad.",
      );
    }
    if (veterinarioId && veterinarioId !== actual?.veterinario_id) {
      if (actual?.inicio && actual?.clinica_id) {
        await validarDisponibilidadVeterinario({
          clinicaId: actual.clinica_id,
          veterinarioId,
          inicio: actual.inicio,
          citaIdExcluir: id,
          requerirVeterinario: true,
        });
      }
      await validarVeterinarioOfreceServicio(veterinarioId, actual?.servicio_id);
      const updated = await actualizarCita(id, {
        estado: "confirmada",
        veterinario_id: veterinarioId,
      });
      await marcarNotificacionesCitaLeidas(id);
      await notificarTutorCambioCita(updated, "confirmada");
      return { ...updated, consulta_creada: null };
    }
  }

  // Al quitar de la lista de espera se descarta el horario de referencia para que no aparezca en la agenda.
  const quitaDeListaEspera = actual?.estado === "lista_espera" && estado === "cancelada";
  const updated = await actualizarCita(
    id,
    quitaDeListaEspera ? { estado, inicio: null, fin: null } : { estado },
  );
  if (estado === "confirmada" || estado === "cancelada") {
    await marcarNotificacionesCitaLeidas(id);
    await notificarTutorCambioCita(updated, estado);
  }
  let consulta = null;
  if (estado === "finalizada") {
    await marcarNotificacionesCitaLeidas(id);
    try {
      consulta = await asegurarConsultaDesdeCita(updated);
    } catch (err) {
      console.error("No se pudo crear la historia clínica al finalizar el turno:", err);
    }
  }
  return { ...updated, consulta_creada: consulta };
}

/**
 * Quita de la agenda una cita ya cancelada (o no asistió) para liberar el horario.
 * No notifica de nuevo al tutor: la cancelación ya ocurrió.
 */
export async function liberarHorarioCitaCancelada(id) {
  if (!id) throw new Error("Turno inválido.");
  const { data: actual, error: readError } = await supabase
    .from("clinica_citas")
    .select("id, estado")
    .eq("id", id)
    .maybeSingle();
  if (readError) {
    throw missing(readError, "turnos") || new Error(readError.message);
  }
  if (!actual) throw new Error("No se encontró el turno.");
  if (!["cancelada", "no_asistio"].includes(actual.estado)) {
    throw new Error("Solo se puede liberar el horario de turnos cancelados o no asistidos.");
  }

  await marcarNotificacionesCitaLeidas(id);

  const { error } = await supabase.from("clinica_citas").delete().eq("id", id);
  if (error) {
    throw missing(error, "turnos") || new Error(error.message || "No se pudo liberar el horario.");
  }
  return { ok: true, id };
}

/** HC abierta sin contenido clínico → el vet debe completarla. */
export function consultaPendienteCompletar(consulta) {
  if (!consulta || consulta.cerrada) return false;
  const filled = [
    consulta.anamnesis,
    consulta.examen_fisico,
    consulta.diagnostico,
    consulta.tratamiento,
    consulta.medicacion,
  ].some((v) => String(v || "").trim());
  return !filled;
}

/**
 * Estado UI: Firmada | Por completar | Borrador.
 * `pendiente` = abierta sin contenido clínico (típico tras cita Realizada).
 */
export function estadoConsultaUi(consulta, clinicaId) {
  const propia = !consulta?.clinica_id || consulta.clinica_id === clinicaId;
  if (consulta?.cerrada) {
    return { key: "firmada", label: "Firmada", tone: "green", pendiente: false, propia };
  }
  const pendiente = consultaPendienteCompletar(consulta);
  if (pendiente) {
    return {
      key: "por_completar",
      label: "Por completar",
      tone: "orange",
      pendiente: true,
      propia,
    };
  }
  return {
    key: "borrador",
    label: "Borrador",
    tone: "yellow",
    pendiente: false,
    propia,
  };
}

/** Consulta finalizada: firmada y sin cierre pendiente. */
export function consultaCerrada(consulta) {
  return Boolean(consulta?.cerrada) && !consulta?.pendiente_cierre;
}

/** Estado en el panel de la clínica: Borrador | Cerrada. */
export function estadoConsultaClinica(consulta, clinicaId) {
  const base = estadoConsultaUi(consulta, clinicaId);
  if (consultaCerrada(consulta)) {
    return { ...base, key: "cerrada", label: "Cerrada", tone: "green" };
  }
  return { ...base, key: "borrador", label: "Borrador", tone: "yellow" };
}

/**
 * Crea (o reusa) la historia clínica vinculada a una cita finalizada,
 * marcada como abierta para que el veterinario la complete.
 */
export async function asegurarConsultaDesdeCita(cita) {
  if (!cita?.id || !cita.clinica_id || !cita.paciente_id) return null;

  const { data: existing, error: findError } = await supabase
    .from("clinica_consultas")
    .select("id")
    .eq("cita_id", cita.id)
    .maybeSingle();

  if (!findError && existing?.id) {
    return obtenerConsulta(existing.id);
  }
  if (findError && !/cita_id|schema cache|does not exist/i.test(findError.message || "")) {
    throw missing(findError, "consultas") || new Error(findError.message);
  }

  const motivoBase = String(cita.motivo || "").trim() || "Consulta";
  try {
    return await crearConsulta(cita.clinica_id, {
      paciente_id: cita.paciente_id,
      cliente_id: cita.cliente_id || cita.clinica_clientes?.id || null,
      veterinario_id: cita.veterinario_id || null,
      cita_id: cita.id,
      fecha: cita.inicio || new Date().toISOString(),
      motivo: motivoBase,
      observaciones: String(cita.notas || "").trim() || null,
    });
  } catch (err) {
    // Carrera / duplicado por cita_id: devolver la existente
    const { data: again } = await supabase
      .from("clinica_consultas")
      .select("id")
      .eq("cita_id", cita.id)
      .maybeSingle();
    if (again?.id) return obtenerConsulta(again.id);
    throw err;
  }
}

const CONSULTA_VINCULO_SELECT = "id, clinica_id, paciente_id, cita_id, fecha, motivo, cerrada";
const ESTADOS_CITA_LIBERAN_HC = new Set(["cancelada", "no_asistio"]);

export function etiquetaConsultaParaTurno(consulta) {
  if (!consulta) return "Historia clínica";
  const fecha = consulta.fecha ? formatDateTime(consulta.fecha) : "Sin fecha";
  const motivo = String(consulta.motivo || "").trim() || "Historia clínica";
  const estado = consultaCerrada(consulta) ? "Cerrada" : "Abierta";
  return `${fecha} · ${motivo} · ${estado}`;
}

async function estadosCitasPorId(citaIds) {
  const ids = [...new Set((citaIds || []).filter(Boolean))];
  if (!ids.length) return {};
  const { data, error } = await supabase
    .from("clinica_citas")
    .select("id, estado")
    .in("id", ids);
  if (error) throw missing(error, "citas") || new Error(error.message);
  return Object.fromEntries((data || []).map((c) => [String(c.id), c.estado]));
}

function citaLiberaHistoria(citaId, estados) {
  if (!citaId) return true;
  const estado = estados[String(citaId)];
  return !estado || ESTADOS_CITA_LIBERAN_HC.has(estado);
}

/** Saca el vínculo de historias de un turno cancelado o no asistido. */
export async function desvincularConsultasDeCita(citaId, clinicaId = null) {
  if (!citaId) return;
  let query = supabase
    .from("clinica_consultas")
    .select("id, clinica_id")
    .eq("cita_id", citaId);
  if (clinicaId) query = query.eq("clinica_id", clinicaId);
  const { data, error } = await query;
  if (error) {
    if (/cita_id|schema cache|does not exist/i.test(error.message || "")) return;
    throw missing(error, "consultas") || new Error(error.message);
  }
  for (const row of data || []) {
    await actualizarConsulta(
      row.id,
      { cita_id: null },
      { clinicaId: clinicaId || row.clinica_id },
    );
  }
}

/** Historias de esta mascota que se pueden vincular a un turno (sin turno, o ya de este turno). */
export async function listarConsultasParaVincularCita(clinicaId, pacienteId, citaId = null) {
  if (!clinicaId || !pacienteId) return [];
  const { data, error } = await supabase
    .from("clinica_consultas")
    .select(CONSULTA_VINCULO_SELECT)
    .eq("clinica_id", clinicaId)
    .eq("paciente_id", pacienteId)
    .order("fecha", { ascending: false });
  if (error) throw missing(error, "consultas") || new Error(error.message);
  const rows = await conCierreConsulta(data || []);
  const estados = await estadosCitasPorId(rows.map((c) => c.cita_id));
  return rows.filter(
    (c) =>
      !c.cita_id ||
      (citaId && String(c.cita_id) === String(citaId)) ||
      citaLiberaHistoria(c.cita_id, estados),
  );
}

export async function obtenerConsultaPorCitaId(citaId) {
  if (!citaId) return null;
  const { data, error } = await supabase
    .from("clinica_consultas")
    .select(CONSULTA_VINCULO_SELECT)
    .eq("cita_id", citaId)
    .maybeSingle();
  if (error && !/cita_id|schema cache|does not exist/i.test(error.message || "")) {
    throw missing(error, "consultas") || new Error(error.message);
  }
  return data ? conCierreConsulta(data) : null;
}

/**
 * Vincula (o desvincula) una historia clínica a un turno.
 * `consultaId` vacío saca el vínculo actual de ese turno.
 */
export async function vincularConsultaACita({
  clinicaId,
  citaId,
  consultaId,
  pacienteId,
} = {}) {
  if (!clinicaId || !citaId) {
    throw new Error("Falta el turno para vincular la historia clínica.");
  }

  const { data: vinculadas, error: listError } = await supabase
    .from("clinica_consultas")
    .select("id, cita_id")
    .eq("clinica_id", clinicaId)
    .eq("cita_id", citaId);
  if (listError) throw missing(listError, "consultas") || new Error(listError.message);

  const destinoId = consultaId ? String(consultaId) : "";
  for (const row of vinculadas || []) {
    if (!destinoId || String(row.id) !== destinoId) {
      await actualizarConsulta(row.id, { cita_id: null }, { clinicaId });
    }
  }

  if (!destinoId) return null;

  const consulta = await obtenerConsulta(destinoId);
  if (!consulta?.id || String(consulta.clinica_id) !== String(clinicaId)) {
    throw new Error("No encontramos esa historia clínica en esta clínica.");
  }
  if (pacienteId && String(consulta.paciente_id) !== String(pacienteId)) {
    throw new Error("La historia clínica no corresponde a esta mascota.");
  }
  if (consulta.cita_id && String(consulta.cita_id) !== String(citaId)) {
    const estados = await estadosCitasPorId([consulta.cita_id]);
    if (!citaLiberaHistoria(consulta.cita_id, estados)) {
      throw new Error("Esa historia clínica ya está vinculada a otro turno.");
    }
  }
  if (String(consulta.cita_id || "") === String(citaId)) {
    return consulta;
  }
  return actualizarConsulta(destinoId, { cita_id: citaId }, { clinicaId });
}

export async function listarCitasPendientes(clinicaId, { soloHorarioVigente = false } = {}) {
  const rows =
    (await run(
      supabase
        .from("clinica_citas")
        .select(CITA_SELECT)
        .eq("clinica_id", clinicaId)
        .eq("estado", "pendiente")
        .order("inicio", { ascending: true }),
      "citas",
    )) ?? [];
  if (!soloHorarioVigente) return rows;
  return rows.filter((c) => !esHorarioCitaPasado(c));
}

/** Elimina notifs de turnos cuyo día calendario ya terminó. */
export async function archivarNotificacionesClinicaCitasVencidas(clinicaId) {
  if (!clinicaId) return;
  const { data: notifs, error } = await supabase
    .from("clinica_notificaciones")
    .select("id, cita_id")
    .eq("clinica_id", clinicaId)
    .not("cita_id", "is", null)
    .limit(100);
  if (error) {
    if (/clinica_notificaciones|schema cache|does not exist/i.test(error.message || "")) return;
    console.error(error);
    return;
  }
  const ids = [...new Set((notifs || []).map((n) => n.cita_id).filter(Boolean))];
  if (!ids.length) return;

  const { data: citas, error: citasError } = await supabase
    .from("clinica_citas")
    .select("id, inicio, fin, estado")
    .in("id", ids);
  if (citasError) {
    console.error(citasError);
    return;
  }
  const byId = new Map((citas || []).map((c) => [c.id, c]));
  const vencidas = (notifs || [])
    .filter((n) => esNotificacionCitaVencida(byId.get(n.cita_id) || null))
    .map((n) => n.id);
  if (!vencidas.length) return;

  const { error: delError } = await supabase
    .from("clinica_notificaciones")
    .delete()
    .in("id", vencidas);
  if (delError && !/clinica_notificaciones|schema cache|does not exist/i.test(delError.message || "")) {
    console.error(delError);
  }
}

export async function listarNotificacionesClinica(clinicaId, { soloNoLeidas = false } = {}) {
  await archivarNotificacionesClinicaCitasVencidas(clinicaId);
  let query = supabase
    .from("clinica_notificaciones")
    .select("id, tipo, titulo, mensaje, cita_id, leida, creado_en")
    .eq("clinica_id", clinicaId)
    .order("creado_en", { ascending: false })
    .limit(30);
  if (soloNoLeidas) query = query.eq("leida", false);
  const { data, error } = await query;
  if (error) {
    if (/clinica_notificaciones|schema cache|does not exist/i.test(error.message)) {
      return [];
    }
    throw missing(error, "notificaciones") || new Error(error.message);
  }
  return data ?? [];
}

export async function marcarNotificacionLeida(id) {
  const { error } = await supabase
    .from("clinica_notificaciones")
    .update({ leida: true })
    .eq("id", id);
  if (error && !/clinica_notificaciones|schema cache|does not exist/i.test(error.message)) {
    throw missing(error, "notificaciones") || new Error(error.message);
  }
}

export async function marcarNotificacionesCitaLeidas(citaId) {
  if (!citaId) return;
  const { error } = await supabase
    .from("clinica_notificaciones")
    .update({ leida: true })
    .eq("cita_id", citaId);
  if (error && !/clinica_notificaciones|schema cache|does not exist/i.test(error.message)) {
    console.error(error);
  }
}

export async function marcarTodasNotificacionesLeidas(clinicaId) {
  const { error } = await supabase
    .from("clinica_notificaciones")
    .update({ leida: true })
    .eq("clinica_id", clinicaId)
    .eq("leida", false);
  if (error && !/clinica_notificaciones|schema cache|does not exist/i.test(error.message)) {
    throw missing(error, "notificaciones") || new Error(error.message);
  }
}

/* ---------- Consultas / HC ---------- */
const CONSULTA_PACIENTE_JOIN =
  "clinica_pacientes(id, nombre, especie, raza, foto_url)";

const CONSULTA_VET_JOIN_FULL =
  "clinica_veterinarios(id, nombre, matricula, firma_digital)";
const CONSULTA_VET_JOIN_LIST = "clinica_veterinarios(id, nombre, matricula)";

const CONSULTA_SELECT =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, incluir_uso_veterinario_receta, agregar_pedido_estudio, pedido_estudio_texto, incluir_diagnostico_pedido_estudio, cerrada, firmado_por, firma_imagen, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_FULL}, clinicas(id, nombre)`;

const CONSULTA_SELECT_NO_PEDIDO =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, incluir_uso_veterinario_receta, cerrada, firmado_por, firma_imagen, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_FULL}, clinicas(id, nombre)`;

const CONSULTA_SELECT_NO_USO_FLAG =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, cerrada, firmado_por, firma_imagen, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_FULL}, clinicas(id, nombre)`;

const CONSULTA_SELECT_NO_DX_FLAG =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, firma_imagen, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_FULL}, clinicas(id, nombre)`;

const CONSULTA_SELECT_LEGACY =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, firma_imagen, cerrado_en, creado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_FULL}`;

/** Listados de HC: sin firma_imagen / firma_digital (pesan mucho); el detalle usa obtenerConsulta. */
const CONSULTA_LIST_SELECT =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, incluir_uso_veterinario_receta, agregar_pedido_estudio, pedido_estudio_texto, incluir_diagnostico_pedido_estudio, cerrada, firmado_por, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_LIST}, clinicas(id, nombre)`;

const CONSULTA_LIST_SELECT_NO_PEDIDO =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, incluir_uso_veterinario_receta, cerrada, firmado_por, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_LIST}, clinicas(id, nombre)`;

const CONSULTA_LIST_SELECT_NO_USO_FLAG =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, incluir_diagnostico_receta, cerrada, firmado_por, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_LIST}, clinicas(id, nombre)`;

const CONSULTA_LIST_SELECT_NO_DX_FLAG =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, cerrado_en, creado_en, actualizado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_LIST}, clinicas(id, nombre)`;

const CONSULTA_LIST_SELECT_LEGACY =
  `id, clinica_id, paciente_id, cliente_id, veterinario_id, cita_id, fecha, motivo, anamnesis, examen_fisico, diagnostico, tratamiento, medicacion, peso, temperatura, tllc, fc, fr, observaciones, cerrada, firmado_por, cerrado_en, creado_en, ${CONSULTA_PACIENTE_JOIN}, ${CONSULTA_VET_JOIN_LIST}`;

function withConsultaRecetaFlags(row) {
  if (!row || typeof row !== "object") return row;
  const normalize = (r) => ({
    ...r,
    incluir_diagnostico_receta: Boolean(r.incluir_diagnostico_receta),
    incluir_uso_veterinario_receta: Boolean(r.incluir_uso_veterinario_receta),
    agregar_pedido_estudio: Boolean(r.agregar_pedido_estudio),
    pedido_estudio_texto: r.pedido_estudio_texto ?? null,
    incluir_diagnostico_pedido_estudio: Boolean(r.incluir_diagnostico_pedido_estudio),
  });
  if (Array.isArray(row)) {
    return row.map((r) => (r && typeof r === "object" ? normalize(r) : r));
  }
  return normalize(row);
}

function stripConsultaVitals(select) {
  return String(select).replace(/,\s*tllc,\s*fc,\s*fr/g, "");
}

function isMissingConsultaVitals(error) {
  const msg = error?.message || "";
  return /\btllc\b|\bfc\b|\bfr\b/i.test(msg) && /schema cache|does not exist|column/i.test(msg);
}

function normalizeConsultaVitales(payload) {
  return {
    tllc: String(payload?.tllc ?? "").trim() || null,
    fc: payload?.fc === "" || payload?.fc == null ? null : Number(payload.fc),
    fr: payload?.fr === "" || payload?.fr == null ? null : Number(payload.fr),
  };
}

const CIERRE_SELECT = "id, pendiente_cierre, docs_generados";
let cierreConsultaDisponible = true;

function isMissingCierreConsulta(error) {
  return /pendiente_cierre|docs_generados/i.test(error?.message || "");
}

/** Suma los datos de cierre (102) sin tocar la cadena de selects de consultas. */
async function conCierreConsulta(rows) {
  if (!rows || !cierreConsultaDisponible) return rows;
  const list = Array.isArray(rows) ? rows : [rows];
  const ids = list.filter((r) => r?.id).map((r) => r.id);
  const byId = new Map();
  for (let i = 0; i < ids.length; i += 100) {
    const { data, error } = await supabase
      .from("clinica_consultas")
      .select(CIERRE_SELECT)
      .in("id", ids.slice(i, i + 100));
    if (error) {
      if (isMissingCierreConsulta(error)) {
        cierreConsultaDisponible = false;
        return rows;
      }
      throw missing(error, "consultas") || new Error(error.message);
    }
    for (const row of data || []) byId.set(row.id, row);
  }
  const merge = (r) =>
    r?.id
      ? {
          ...r,
          pendiente_cierre: Boolean(byId.get(r.id)?.pendiente_cierre),
          docs_generados: byId.get(r.id)?.docs_generados ?? null,
        }
      : r;
  return Array.isArray(rows) ? rows.map(merge) : merge(rows);
}

async function runConsultaSelect(buildQuery) {
  return conCierreConsulta(await runConsultaSelectBase(buildQuery));
}

async function runConsultaListSelect(buildQuery) {
  return conCierreConsulta(await runConsultaListSelectBase(buildQuery));
}

async function runConsultaSelectBase(buildQuery) {
  let omitVitals = false;
  const pick = (select) => (omitVitals ? stripConsultaVitals(select) : select);
  let { data, error } = await buildQuery(CONSULTA_SELECT);
  if (!error) return withConsultaRecetaFlags(data);

  if (isMissingConsultaVitals(error)) {
    omitVitals = true;
    const stripped = await buildQuery(pick(CONSULTA_SELECT));
    if (!stripped.error) return withConsultaRecetaFlags(stripped.data);
    ({ data, error } = stripped);
  }

  if (
    /agregar_pedido_estudio|pedido_estudio_texto|incluir_diagnostico_pedido_estudio|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    const midPedido = await buildQuery(pick(CONSULTA_SELECT_NO_PEDIDO));
    if (!midPedido.error) return withConsultaRecetaFlags(midPedido.data);
    ({ data, error } = midPedido);
  }

  if (/incluir_uso_veterinario_receta|schema cache|does not exist/i.test(error.message || "")) {
    const midUso = await buildQuery(pick(CONSULTA_SELECT_NO_USO_FLAG));
    if (!midUso.error) return withConsultaRecetaFlags(midUso.data);
    return runConsultaSelectNoDx((select) => buildQuery(pick(select)), midUso.error);
  }
  if (/incluir_diagnostico_receta|schema cache|does not exist/i.test(error.message || "")) {
    return runConsultaSelectNoDx((select) => buildQuery(pick(select)), error);
  }
  if (/actualizado_en|schema cache/i.test(error.message)) {
    const legacy = await buildQuery(pick(CONSULTA_SELECT_LEGACY));
    if (legacy.error) throw missing(legacy.error, "consultas") || new Error(legacy.error.message);
    return withConsultaRecetaFlags(legacy.data);
  }
  throw missing(error, "consultas") || new Error(error.message);
}

async function runConsultaSelectNoDx(buildQuery, previousError) {
  if (/incluir_diagnostico_receta|schema cache|does not exist/i.test(previousError.message || "")) {
    const mid = await buildQuery(CONSULTA_SELECT_NO_DX_FLAG);
    if (!mid.error) return withConsultaRecetaFlags(mid.data);
    if (/actualizado_en|schema cache/i.test(mid.error.message || "")) {
      const legacy = await buildQuery(CONSULTA_SELECT_LEGACY);
      if (legacy.error) throw missing(legacy.error, "consultas") || new Error(legacy.error.message);
      return withConsultaRecetaFlags(legacy.data);
    }
    throw missing(mid.error, "consultas") || new Error(mid.error.message);
  }
  if (/actualizado_en|schema cache/i.test(previousError.message || "")) {
    const legacy = await buildQuery(CONSULTA_SELECT_LEGACY);
    if (legacy.error) throw missing(legacy.error, "consultas") || new Error(legacy.error.message);
    return withConsultaRecetaFlags(legacy.data);
  }
  throw missing(previousError, "consultas") || new Error(previousError.message);
}

/** Igual que runConsultaSelect pero sin firmas (listados de ficha / historial). */
async function runConsultaListSelectBase(buildQuery) {
  let omitVitals = false;
  const pick = (select) => (omitVitals ? stripConsultaVitals(select) : select);
  let { data, error } = await buildQuery(CONSULTA_LIST_SELECT);
  if (!error) return withConsultaRecetaFlags(data);

  if (isMissingConsultaVitals(error)) {
    omitVitals = true;
    const stripped = await buildQuery(pick(CONSULTA_LIST_SELECT));
    if (!stripped.error) return withConsultaRecetaFlags(stripped.data);
    ({ data, error } = stripped);
  }

  if (
    /agregar_pedido_estudio|pedido_estudio_texto|incluir_diagnostico_pedido_estudio|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    const midPedido = await buildQuery(pick(CONSULTA_LIST_SELECT_NO_PEDIDO));
    if (!midPedido.error) return withConsultaRecetaFlags(midPedido.data);
    ({ data, error } = midPedido);
  }

  if (/incluir_uso_veterinario_receta|schema cache|does not exist/i.test(error.message || "")) {
    const midUso = await buildQuery(pick(CONSULTA_LIST_SELECT_NO_USO_FLAG));
    if (!midUso.error) return withConsultaRecetaFlags(midUso.data);
    error = midUso.error;
  }
  if (/incluir_diagnostico_receta|schema cache|does not exist/i.test(error.message || "")) {
    const mid = await buildQuery(pick(CONSULTA_LIST_SELECT_NO_DX_FLAG));
    if (!mid.error) return withConsultaRecetaFlags(mid.data);
    error = mid.error;
  }
  if (/actualizado_en|schema cache/i.test(error.message || "")) {
    const legacy = await buildQuery(pick(CONSULTA_LIST_SELECT_LEGACY));
    if (legacy.error) throw missing(legacy.error, "consultas") || new Error(legacy.error.message);
    return withConsultaRecetaFlags(legacy.data);
  }
  throw missing(error, "consultas") || new Error(error.message);
}

/** Pacientes de cualquier clínica con la misma chapita (historial compartido). */
export async function listarPacienteIdsRelacionados(paciente) {
  const pacienteId = paciente?.id;
  if (!pacienteId) return [];
  const chapitaId = paciente.mascota_chapita_id || paciente.chapita_codigo || null;
  if (!chapitaId) return [pacienteId];

  const { data, error } = await supabase
    .from("clinica_pacientes")
    .select("id")
    .or(`mascota_chapita_id.eq.${chapitaId},chapita_codigo.eq.${chapitaId}`);

  if (error) {
    throw missing(error, "pacientes") || new Error(error.message);
  }
  const ids = [...new Set([pacienteId, ...(data || []).map((p) => p.id)])];
  return ids;
}

function chapitaDePaciente(paciente) {
  return paciente?.mascota_chapita_id || paciente?.chapita_codigo || null;
}

/**
 * Alcance de HC para un paciente: propios vs compartidos (misma chapita + permiso).
 * Reutilizar el resultado en listados *Completas evita hops duplicados.
 */
export async function resolverAlcanceHcPaciente(paciente, clinicaId) {
  const pacienteId = paciente?.id;
  if (!pacienteId) return { scopeIds: [], shared: false };

  const relatedIds = await listarPacienteIdsRelacionados(paciente);
  const tutorId = paciente.clinica_clientes?.tutor_id || null;
  const chapitaId = chapitaDePaciente(paciente);
  let scopeIds = relatedIds.length ? relatedIds : [pacienteId];
  let shared = false;
  if (clinicaId) {
    shared = tutorId
      ? await clinicaTienePermisoHc(clinicaId, tutorId, chapitaId)
      : false;
    if (!shared) scopeIds = [pacienteId];
  }
  return { scopeIds, shared };
}

/**
 * ¿El tutor autorizó a esta clínica a ver la HC completa (otras clínicas)?
 * Si se indica chapitaId, el permiso solo vale para esa mascota.
 */
export async function clinicaTienePermisoHc(clinicaId, tutorId, chapitaId = null) {
  if (!clinicaId || !tutorId) return false;
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("id, mascota_id")
    .eq("clinica_id", clinicaId)
    .eq("tutor_id", tutorId)
    .eq("estado", "aceptada")
    .maybeSingle();
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      return false;
    }
    if (/mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      const legacy = await supabase
        .from("tutor_compartir_clinica")
        .select("id")
        .eq("clinica_id", clinicaId)
        .eq("tutor_id", tutorId)
        .eq("estado", "aceptada")
        .maybeSingle();
      if (legacy.error) return false;
      // Sin columna mascota_id no se puede acotar: no abrir HC de otras clínicas.
      return false;
    }
    throw missing(error, "compartir") || new Error(error.message);
  }
  if (!data) return false;
  if (!chapitaId) return false;
  if (!data.mascota_id) return false;
  return String(data.mascota_id) === String(chapitaId);
}

/** Mapa tutor_id → mascota_id autorizada (solo permisos aceptados con mascota). */
async function permisosHcPorTutor(clinicaId) {
  const { data, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("tutor_id, mascota_id")
    .eq("clinica_id", clinicaId)
    .eq("estado", "aceptada");
  if (error) {
    if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
      return new Map();
    }
    if (/mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      return new Map();
    }
    throw missing(error, "compartir") || new Error(error.message);
  }
  const map = new Map();
  for (const row of data || []) {
    if (row.tutor_id && row.mascota_id) map.set(row.tutor_id, row.mascota_id);
  }
  return map;
}

/**
 * Historias del paciente. Con permiso activo del tutor: también otras clínicas (misma chapita).
 * Sin permiso: solo lo cargado en esta clínica (no se borra nada al revocar).
 */
export async function listarConsultasPacienteCompletas(
  paciente,
  { clinicaId, scopeIds: scopeIdsOpt } = {},
) {
  const scopeIds =
    scopeIdsOpt ||
    (await resolverAlcanceHcPaciente(paciente, clinicaId)).scopeIds;
  if (!scopeIds.length) return [];

  let builder = (select) =>
    supabase
      .from("clinica_consultas")
      .select(select)
      .in("paciente_id", scopeIds)
      .order("fecha", { ascending: false });

  if (clinicaId && scopeIds.length === 1 && scopeIds[0] === paciente.id) {
    builder = (select) =>
      supabase
        .from("clinica_consultas")
        .select(select)
        .eq("paciente_id", paciente.id)
        .eq("clinica_id", clinicaId)
        .order("fecha", { ascending: false });
  }

  const data = await runConsultaListSelect(builder);
  return data ?? [];
}

/** Últimas consultas de esta clínica para un conjunto de pacientes (sin hops de HC compartida). */
export async function listarConsultasRecientesPorPacientes(
  clinicaId,
  pacienteIds,
  { limit = 10 } = {},
) {
  const ids = [...new Set((pacienteIds || []).filter(Boolean))];
  if (!clinicaId || !ids.length) return [];
  const data = await runConsultaListSelect((select) =>
    supabase
      .from("clinica_consultas")
      .select(select)
      .eq("clinica_id", clinicaId)
      .in("paciente_id", ids)
      .order("fecha", { ascending: false })
      .limit(limit),
  );
  return data ?? [];
}

export async function listarConsultas(clinicaId, { pacienteId } = {}) {
  if (pacienteId) {
    const paciente = await obtenerPaciente(pacienteId);
    return listarConsultasPacienteCompletas(paciente, { clinicaId });
  }

  const propias = await runConsultaSelect((select) =>
    supabase
      .from("clinica_consultas")
      .select(select)
      .eq("clinica_id", clinicaId)
      .order("fecha", { ascending: false }),
  );

  const permisos = await permisosHcPorTutor(clinicaId);
  if (!permisos.size) return propias ?? [];

  const pacientes =
    (await run(
      supabase
        .from("clinica_pacientes")
        .select("id, mascota_chapita_id, chapita_codigo, clinica_clientes(tutor_id)")
        .eq("clinica_id", clinicaId)
        .eq("activo", true),
      "pacientes",
    )) ?? [];

  const conPermiso = pacientes.filter((p) => {
    const autorizada = permisos.get(p.clinica_clientes?.tutor_id);
    if (!autorizada) return false;
    const chapita = chapitaDePaciente(p);
    return chapita && String(chapita) === String(autorizada);
  });
  const chapitas = [
    ...new Set(
      conPermiso.flatMap((p) => [p.mascota_chapita_id, p.chapita_codigo]).filter(Boolean),
    ),
  ];
  if (!chapitas.length) return propias ?? [];

  const localIds = new Set(pacientes.map((p) => p.id));
  const orFilter = chapitas
    .map((c) => `mascota_chapita_id.eq.${c},chapita_codigo.eq.${c}`)
    .join(",");

  const { data: siblings, error: sibError } = await supabase
    .from("clinica_pacientes")
    .select("id")
    .or(orFilter);
  if (sibError) {
    throw missing(sibError, "pacientes") || new Error(sibError.message);
  }

  const relatedIds = (siblings || []).map((p) => p.id).filter((id) => !localIds.has(id));
  if (!relatedIds.length) return propias ?? [];

  const compartidas = await runConsultaSelect((select) =>
    supabase
      .from("clinica_consultas")
      .select(select)
      .in("paciente_id", relatedIds)
      .neq("clinica_id", clinicaId)
      .order("fecha", { ascending: false }),
  );

  const byId = new Map();
  for (const row of [...(propias || []), ...(compartidas || [])]) {
    byId.set(row.id, row);
  }
  return [...byId.values()].sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
}

export async function obtenerConsulta(id) {
  return runConsultaSelect((select) =>
    supabase.from("clinica_consultas").select(select).eq("id", id).single(),
  );
}

export async function crearConsulta(clinicaId, payload) {
  const row = {
    clinica_id: clinicaId,
    paciente_id: payload.paciente_id,
    cliente_id: payload.cliente_id || null,
    veterinario_id: payload.veterinario_id || null,
    cita_id: payload.cita_id || null,
    fecha: payload.fecha || new Date().toISOString(),
    motivo: payload.motivo?.trim() || null,
    anamnesis: payload.anamnesis?.trim() || null,
    examen_fisico: payload.examen_fisico?.trim() || null,
    diagnostico: payload.diagnostico?.trim() || null,
    tratamiento: payload.tratamiento?.trim() || null,
    medicacion: payload.medicacion?.trim() || null,
    peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
    temperatura:
      payload.temperatura === "" || payload.temperatura == null
        ? null
        : Number(payload.temperatura),
    ...normalizeConsultaVitales(payload),
    observaciones: payload.observaciones?.trim() || null,
    incluir_diagnostico_receta: Boolean(payload.incluir_diagnostico_receta),
    incluir_uso_veterinario_receta: Boolean(payload.incluir_uso_veterinario_receta),
    agregar_pedido_estudio: Boolean(payload.agregar_pedido_estudio),
    pedido_estudio_texto: payload.agregar_pedido_estudio
      ? payload.pedido_estudio_texto?.trim() || null
      : null,
    incluir_diagnostico_pedido_estudio: Boolean(
      payload.agregar_pedido_estudio && payload.incluir_diagnostico_pedido_estudio,
    ),
  };
  let omitVitals = false;
  const pickSelect = (select) => (omitVitals ? stripConsultaVitals(select) : select);
  let { data, error } = await supabase
    .from("clinica_consultas")
    .insert(row)
    .select(CONSULTA_SELECT)
    .single();
  if (error && isMissingConsultaVitals(error)) {
    omitVitals = true;
    delete row.tllc;
    delete row.fc;
    delete row.fr;
    ({ data, error } = await supabase
      .from("clinica_consultas")
      .insert(row)
      .select(pickSelect(CONSULTA_SELECT))
      .single());
  }
  if (
    error &&
    /agregar_pedido_estudio|pedido_estudio_texto|incluir_diagnostico_pedido_estudio|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    delete row.agregar_pedido_estudio;
    delete row.pedido_estudio_texto;
    delete row.incluir_diagnostico_pedido_estudio;
    ({ data, error } = await supabase
      .from("clinica_consultas")
      .insert(row)
      .select(pickSelect(CONSULTA_SELECT_NO_PEDIDO))
      .single());
  }
  if (error && /incluir_uso_veterinario_receta|schema cache|does not exist/i.test(error.message || "")) {
    delete row.incluir_uso_veterinario_receta;
    ({ data, error } = await supabase
      .from("clinica_consultas")
      .insert(row)
      .select(pickSelect(CONSULTA_SELECT_NO_USO_FLAG))
      .single());
  }
  if (error && /incluir_diagnostico_receta|schema cache|does not exist/i.test(error.message || "")) {
    delete row.incluir_diagnostico_receta;
    delete row.incluir_uso_veterinario_receta;
    ({ data, error } = await supabase
      .from("clinica_consultas")
      .insert(row)
      .select(pickSelect(CONSULTA_SELECT_NO_DX_FLAG))
      .single());
  }
  if (error) throw missing(error, "consultas") || new Error(error.message);
  return withConsultaRecetaFlags(data);
}

export async function actualizarConsulta(id, payload, { clinicaId } = {}) {
  return conCierreConsulta(await actualizarConsultaBase(id, payload, { clinicaId }));
}

async function actualizarConsultaBase(id, payload, { clinicaId } = {}) {
  if (clinicaId) {
    const actual = await obtenerConsulta(id);
    if (actual?.clinica_id && actual.clinica_id !== clinicaId) {
      throw new Error(
        "No podés editar historias clínicas de otra clínica. Solo las de tu clínica.",
      );
    }
  }

  let activePayload = {
    ...payload,
    actualizado_en: new Date().toISOString(),
  };
  let query = supabase
    .from("clinica_consultas")
    .update(activePayload)
    .eq("id", id);
  if (clinicaId) query = query.eq("clinica_id", clinicaId);

  let omitVitals = false;
  const pickSelect = (select) => (omitVitals ? stripConsultaVitals(select) : select);
  let { data, error } = await query.select(CONSULTA_SELECT).single();

  if (error && isMissingConsultaVitals(error)) {
    omitVitals = true;
    const { tllc: _t, fc: _fc, fr: _fr, ...restVitals } = activePayload;
    activePayload = restVitals;
    let vitalQuery = supabase.from("clinica_consultas").update(activePayload).eq("id", id);
    if (clinicaId) vitalQuery = vitalQuery.eq("clinica_id", clinicaId);
    ({ data, error } = await vitalQuery.select(pickSelect(CONSULTA_SELECT)).single());
    if (!error) return withConsultaRecetaFlags(data);
  }

  if (
    error &&
    /agregar_pedido_estudio|pedido_estudio_texto|incluir_diagnostico_pedido_estudio|schema cache|does not exist/i.test(
      error.message || "",
    )
  ) {
    const {
      agregar_pedido_estudio: _p1,
      pedido_estudio_texto: _p2,
      incluir_diagnostico_pedido_estudio: _p3,
      ...restPedido
    } = activePayload;
    activePayload = restPedido;
    let pedidoQuery = supabase.from("clinica_consultas").update(activePayload).eq("id", id);
    if (clinicaId) pedidoQuery = pedidoQuery.eq("clinica_id", clinicaId);
    ({ data, error } = await pedidoQuery.select(pickSelect(CONSULTA_SELECT_NO_PEDIDO)).single());
    if (!error) return withConsultaRecetaFlags(data);
  }

  if (error && /incluir_uso_veterinario_receta|schema cache|does not exist/i.test(error.message || "")) {
    const { incluir_uso_veterinario_receta: _dropUso, ...restUso } = activePayload;
    activePayload = restUso;
    let usoQuery = supabase.from("clinica_consultas").update(activePayload).eq("id", id);
    if (clinicaId) usoQuery = usoQuery.eq("clinica_id", clinicaId);
    ({ data, error } = await usoQuery.select(pickSelect(CONSULTA_SELECT_NO_USO_FLAG)).single());
    if (!error) return withConsultaRecetaFlags(data);
  }

  if (error && /incluir_diagnostico_receta|schema cache|does not exist/i.test(error.message || "")) {
    const {
      incluir_diagnostico_receta: _drop,
      incluir_uso_veterinario_receta: _dropUso2,
      ...rest
    } = activePayload;
    activePayload = rest;
    let midQuery = supabase.from("clinica_consultas").update(activePayload).eq("id", id);
    if (clinicaId) midQuery = midQuery.eq("clinica_id", clinicaId);
    ({ data, error } = await midQuery.select(pickSelect(CONSULTA_SELECT_NO_DX_FLAG)).single());
    if (!error) return withConsultaRecetaFlags(data);
  }

  if (error && /actualizado_en|schema cache/i.test(error.message || "")) {
    const { actualizado_en: _a, ...noStamp } = activePayload;
    let legacyQuery = supabase.from("clinica_consultas").update(noStamp).eq("id", id);
    if (clinicaId) legacyQuery = legacyQuery.eq("clinica_id", clinicaId);
    const { data: legacy, error: legacyError } = await legacyQuery
      .select(pickSelect(CONSULTA_SELECT_LEGACY))
      .single();
    if (legacyError) throw missing(legacyError, "consultas") || new Error(legacyError.message);
    return withConsultaRecetaFlags(legacy);
  }

  if (error) {
    if (/0 rows|PGRST116/i.test(error.message || "") || error.code === "PGRST116") {
      throw new Error(
        "No podés editar historias clínicas de otra clínica. Solo las de tu clínica.",
      );
    }
    throw missing(error, "consultas") || new Error(error.message);
  }
  return withConsultaRecetaFlags(data);
}

let cierreConsultaVerificado = false;

export async function cierreConsultaDisponibleEnEsquema() {
  if (cierreConsultaVerificado) return cierreConsultaDisponible;
  const { error } = await supabase.from("clinica_consultas").select(CIERRE_SELECT).limit(1);
  if (error && !isMissingCierreConsulta(error)) {
    throw missing(error, "consultas") || new Error(error.message);
  }
  cierreConsultaDisponible = !error;
  cierreConsultaVerificado = true;
  return cierreConsultaDisponible;
}

export async function verificarCierreConsultaDisponible() {
  const { error } = await supabase.from("clinica_consultas").select(CIERRE_SELECT).limit(1);
  if (error && isMissingCierreConsulta(error)) {
    throw new Error(
      "Falta aplicar la migración 102_consulta_pendiente_cierre.sql para firmar historias clínicas.",
    );
  }
  if (error) throw missing(error, "consultas") || new Error(error.message);
  cierreConsultaDisponible = true;
}

/** Firma la historia clínica y deja la consulta pendiente de cierre. */
export async function cerrarConsulta(id, { firmadoPor, firmaImagen, clinicaId } = {}) {
  await verificarCierreConsultaDisponible();
  return actualizarConsulta(
    id,
    {
      cerrada: true,
      pendiente_cierre: true,
      firmado_por: firmadoPor?.trim() || "Veterinario",
      firma_imagen: firmaImagen || null,
      cerrado_en: new Date().toISOString(),
    },
    { clinicaId },
  );
}

/** Marca como cerrada una consulta ya firmada. */
export async function finalizarConsulta(id, { clinicaId } = {}) {
  return actualizarConsulta(id, { pendiente_cierre: false }, { clinicaId });
}

/**
 * Borra una historia clínica de la clínica.
 * Los archivos vinculados (recetas, pedidos, adjuntos) se eliminan;
 * los pagos quedan, con `consulta_id` en null.
 */
export async function eliminarConsulta(id, { clinicaId } = {}) {
  if (!id) throw new Error("Falta la historia clínica.");
  const actual = await obtenerConsulta(id);
  if (!actual?.id) throw new Error("No se encontró la historia clínica.");
  if (clinicaId && actual.clinica_id && actual.clinica_id !== clinicaId) {
    throw new Error(
      "No podés eliminar historias clínicas de otra clínica. Solo las de tu clínica.",
    );
  }
  const scopeClinica = clinicaId || actual.clinica_id || null;

  let archivosQuery = supabase.from("clinica_archivos").delete().eq("consulta_id", id);
  if (scopeClinica) archivosQuery = archivosQuery.eq("clinica_id", scopeClinica);
  const { error: archErr } = await archivosQuery;
  if (
    archErr &&
    !/clinica_archivos|consulta_id|schema cache|does not exist/i.test(archErr.message || "")
  ) {
    throw missing(archErr, "archivos") || new Error(archErr.message);
  }

  let query = supabase.from("clinica_consultas").delete().eq("id", id).select("id");
  if (scopeClinica) query = query.eq("clinica_id", scopeClinica);
  const { data, error } = await query;
  if (error) throw missing(error, "consultas") || new Error(error.message);
  if (!data?.length) {
    throw new Error("No se pudo eliminar la historia clínica.");
  }
  return data[0];
}

/* ---------- Directorio Red Aguará + compartir perfil ---------- */

function escapeIlikeTerm(term) {
  return String(term || "")
    .trim()
    .replace(/[%_,]/g, "\\$&");
}

/** Valor seguro para filtros PostgREST `.or(...)` (guiones, etc.). */
function quoteFilterValue(value) {
  return `"${String(value ?? "").replace(/"/g, '\\"')}"`;
}

/**
 * Busca en Red Aguará solo por N° sistema, identificador QR o chip.
 * Sin término no devuelve resultados (no listar el directorio completo).
 */
export async function buscarDirectorioRedAguara(clinicaId, q) {
  const term = String(q || "").trim();
  if (!term) return [];

  const safe = escapeIlikeTerm(term);
  const nro = normalizeNroSistema(term);
  // AG-000038 es N° de sistema, no chapita. Chapitas: T1-001, códigos 8 chars, etc.
  const looksLikeNroSistema = Boolean(nro) || isNroSistema(term);
  const looksLikeChapitaId =
    !looksLikeNroSistema && /^[A-Za-z0-9]+-\d+$/i.test(term);

  const MASCOTA_DIR_SELECT =
    "id, tutor_id, nombre_mascota, nro_sistema, nro_chip, clinica_cabecera_id";
  const MASCOTA_DIR_SELECT_SIN_CABECERA =
    "id, tutor_id, nombre_mascota, nro_sistema, nro_chip";
  const MASCOTA_DIR_SELECT_MIN = "id, tutor_id, nombre_mascota, nro_sistema";
  const MASCOTA_DIR_SELECT_LEGACY = "id, tutor_id, nombre_mascota";

  async function queryMascotasDir(build) {
    let res = await build(MASCOTA_DIR_SELECT);
    if (res.error && /clinica_cabecera|schema cache|does not exist/i.test(res.error.message || "")) {
      res = await build(MASCOTA_DIR_SELECT_SIN_CABECERA);
    }
    if (res.error && /nro_chip|schema cache|does not exist/i.test(res.error.message || "")) {
      res = await build(MASCOTA_DIR_SELECT_MIN);
    }
    if (res.error && /nro_sistema|schema cache|does not exist/i.test(res.error.message || "")) {
      res = await build(MASCOTA_DIR_SELECT_LEGACY);
    }
    return res;
  }

  let mascotasRes;
  if (looksLikeNroSistema) {
    // Búsqueda exacta / normalizada por nro_sistema (mascota digital DIG-… incluida).
    mascotasRes = await queryMascotasDir((select) =>
      supabase
        .from("mascotas")
        .select(select)
        .eq("nro_sistema", nro || term.toUpperCase())
        .not("tutor_id", "is", null)
        .limit(10),
    );
    if (mascotasRes.error && /nro_sistema|schema cache|does not exist/i.test(mascotasRes.error.message || "")) {
      mascotasRes = { data: [], error: null };
    }
  } else if (looksLikeChapitaId) {
    mascotasRes = await queryMascotasDir((select) =>
      supabase
        .from("mascotas")
        .select(select)
        .eq("id", term)
        .not("tutor_id", "is", null)
        .limit(10),
    );
  } else {
    const mascotaOr = [
      `id.ilike.%${safe}%`,
      `nro_chip.ilike.%${safe}%`,
      `nro_sistema.ilike.%${safe}%`,
    ];
    if (nro) mascotaOr.push(`nro_sistema.eq.${quoteFilterValue(nro)}`);

    mascotasRes = await queryMascotasDir((select) =>
      supabase
        .from("mascotas")
        .select(select)
        .or(mascotaOr.join(","))
        .not("tutor_id", "is", null)
        .limit(40),
    );
    if (mascotasRes.error && /nro_sistema|schema cache|does not exist/i.test(mascotasRes.error.message || "")) {
      mascotasRes = await supabase
        .from("mascotas")
        .select(MASCOTA_DIR_SELECT_LEGACY)
        .ilike("id", `%${safe}%`)
        .not("tutor_id", "is", null)
        .limit(40);
    }
  }
  if (mascotasRes.error) {
    throw missing(mascotasRes.error, "mascotas") || new Error(mascotasRes.error.message);
  }

  const matchedPets = [];
  for (const m of mascotasRes.data || []) {
    if (!m.tutor_id) continue;
    matchedPets.push({
      id: m.id,
      tutor_id: m.tutor_id,
      nombre: m.nombre_mascota,
      nro_sistema: m.nro_sistema ?? null,
      nro_chip: m.nro_chip ?? null,
      identificador: formatIdentificadorPublico(m.id),
      clinica_cabecera_id: m.clinica_cabecera_id ?? null,
      paciente_id: null,
    });
  }

  if (clinicaId) {
    let pacientesRes;
    if (looksLikeNroSistema) {
      pacientesRes = await supabase
        .from("clinica_pacientes")
        .select(
          "id, nombre, nro_sistema, chip, chapita_codigo, mascota_chapita_id, cliente_id, clinica_clientes(id, tutor_id)",
        )
        .eq("clinica_id", clinicaId)
        .eq("activo", true)
        .eq("nro_sistema", nro || term.toUpperCase())
        .limit(40);
    } else {
      const pacienteOr = looksLikeChapitaId
        ? [
            `chapita_codigo.eq.${quoteFilterValue(term)}`,
            `mascota_chapita_id.eq.${quoteFilterValue(term)}`,
          ]
        : [
            `chapita_codigo.ilike.%${safe}%`,
            `mascota_chapita_id.ilike.%${safe}%`,
            `chip.ilike.%${safe}%`,
            `nro_sistema.ilike.%${safe}%`,
          ];
      if (!looksLikeChapitaId && nro) {
        pacienteOr.push(`nro_sistema.eq.${quoteFilterValue(nro)}`);
      }

      pacientesRes = await supabase
        .from("clinica_pacientes")
        .select(
          "id, nombre, nro_sistema, chip, chapita_codigo, mascota_chapita_id, cliente_id, clinica_clientes(id, tutor_id)",
        )
        .eq("clinica_id", clinicaId)
        .eq("activo", true)
        .or(pacienteOr.join(","))
        .limit(40);
    }

    if (
      pacientesRes.error &&
      /nro_sistema|schema cache|does not exist/i.test(pacientesRes.error.message || "")
    ) {
      if (looksLikeNroSistema) {
        pacientesRes = { data: [], error: null };
      } else {
        pacientesRes = await supabase
          .from("clinica_pacientes")
          .select(
            "id, nombre, chip, chapita_codigo, mascota_chapita_id, cliente_id, clinica_clientes(id, tutor_id)",
          )
          .eq("clinica_id", clinicaId)
          .eq("activo", true)
          .or(
            looksLikeChapitaId
              ? [
                  `chapita_codigo.eq.${quoteFilterValue(term)}`,
                  `mascota_chapita_id.eq.${quoteFilterValue(term)}`,
                ].join(",")
              : [
                  `chapita_codigo.ilike.%${safe}%`,
                  `mascota_chapita_id.ilike.%${safe}%`,
                  `chip.ilike.%${safe}%`,
                ].join(","),
          )
          .limit(40);
      }
    }
    if (pacientesRes.error && !/schema cache|does not exist/i.test(pacientesRes.error.message || "")) {
      throw missing(pacientesRes.error, "pacientes") || new Error(pacientesRes.error.message);
    }

    for (const p of pacientesRes.data || []) {
      const tutorId = p.clinica_clientes?.tutor_id || null;
      if (!tutorId) continue;
      const chapita = p.mascota_chapita_id || p.chapita_codigo || null;
      const samePet = (m) =>
        m.tutor_id === tutorId &&
        (String(m.nombre || "").toLowerCase() === String(p.nombre || "").toLowerCase() ||
          (chapita && String(m.id) === String(chapita)) ||
          (m.nro_sistema &&
            p.nro_sistema &&
            String(m.nro_sistema).toUpperCase() === String(p.nro_sistema).toUpperCase()));
      const already = matchedPets.some(samePet);
      if (already) {
        const existing = matchedPets.find(samePet);
        if (existing && !existing.paciente_id) existing.paciente_id = p.id;
        continue;
      }
      matchedPets.push({
        id: chapita || `pac-${p.id}`,
        tutor_id: tutorId,
        nombre: p.nombre,
        nro_sistema: p.nro_sistema ?? null,
        nro_chip: p.chip ?? null,
        identificador: formatIdentificadorPublico(chapita),
        clinica_cabecera_id: null,
        paciente_id: p.id,
      });
    }

    // Asegura paciente_id aunque la búsqueda local no haya cruzado por nro/código.
    const idsSinPaciente = [
      ...new Set(
        matchedPets
          .filter((m) => !m.paciente_id && m.id && !String(m.id).startsWith("pac-"))
          .map((m) => m.id),
      ),
    ];
    if (idsSinPaciente.length) {
      const [{ data: porChapita }, { data: porCodigo }] = await Promise.all([
        supabase
          .from("clinica_pacientes")
          .select("id, mascota_chapita_id, chapita_codigo, activo")
          .eq("clinica_id", clinicaId)
          .eq("activo", true)
          .in("mascota_chapita_id", idsSinPaciente),
        supabase
          .from("clinica_pacientes")
          .select("id, mascota_chapita_id, chapita_codigo, activo")
          .eq("clinica_id", clinicaId)
          .eq("activo", true)
          .in("chapita_codigo", idsSinPaciente),
      ]);
      const byMascotaId = new Map();
      for (const p of [...(porChapita || []), ...(porCodigo || [])]) {
        const key = p.mascota_chapita_id || p.chapita_codigo;
        if (!key || byMascotaId.has(String(key))) continue;
        byMascotaId.set(String(key), p.id);
      }
      for (const m of matchedPets) {
        if (m.paciente_id) continue;
        const pid = byMascotaId.get(String(m.id));
        if (pid) m.paciente_id = pid;
      }
    }
  }

  const tutorIds = [...new Set(matchedPets.map((m) => m.tutor_id).filter(Boolean))];
  if (!tutorIds.length) return [];

  const [{ data: tutores, error: tutoresError }, shareRes] = await Promise.all([
    supabase.from("tutores").select("id, nombre_completo").in("id", tutorIds),
    clinicaId
      ? supabase
          .from("tutor_compartir_clinica")
          .select("id, tutor_id, estado, creado_en, resuelto_en, mascota_id")
          .eq("clinica_id", clinicaId)
          .in("tutor_id", tutorIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (tutoresError) throw missing(tutoresError, "tutores") || new Error(tutoresError.message);
  if (
    shareRes.error &&
    /mascota_id|schema cache|does not exist/i.test(shareRes.error.message || "")
  ) {
    shareRes.data = [];
    shareRes.error = null;
    const legacyShare = await supabase
      .from("tutor_compartir_clinica")
      .select("id, tutor_id, estado, creado_en, resuelto_en")
      .eq("clinica_id", clinicaId)
      .in("tutor_id", tutorIds);
    if (!legacyShare.error) {
      shareRes.data = (legacyShare.data || []).map((s) => ({ ...s, mascota_id: null }));
    }
  } else if (
    shareRes.error &&
    !/tutor_compartir_clinica|schema cache|does not exist/i.test(shareRes.error.message || "")
  ) {
    throw missing(shareRes.error, "compartir") || new Error(shareRes.error.message);
  }

  const shareByTutor = new Map((shareRes.data || []).map((s) => [s.tutor_id, s]));
  const petsByTutor = new Map();
  for (const m of matchedPets) {
    const share = shareByTutor.get(m.tutor_id) || null;
    const autorizadaId = share?.estado === "aceptada" ? share.mascota_id || null : null;
    const esCabecera =
      Boolean(clinicaId) &&
      m.clinica_cabecera_id &&
      String(m.clinica_cabecera_id) === String(clinicaId);
    const yaEnClinica = Boolean(m.paciente_id) || esCabecera;
    const accesoPorCompartir =
      Boolean(autorizadaId) && String(autorizadaId) === String(m.id);
    const accesoAutorizado = yaEnClinica || accesoPorCompartir;
    const list = petsByTutor.get(m.tutor_id) || [];
    list.push({
      id: m.id,
      nombre: m.nombre,
      nro_sistema: m.nro_sistema,
      nro_chip: m.nro_chip,
      identificador: m.identificador,
      paciente_id: m.paciente_id || null,
      clinica_cabecera: esCabecera,
      ya_en_clinica: yaEnClinica,
      acceso_autorizado: accesoAutorizado,
    });
    petsByTutor.set(m.tutor_id, list);
  }

  return (tutores || []).map((t) => {
    const share = shareByTutor.get(t.id) || null;
    const pets = petsByTutor.get(t.id) || [];
    const mascotaAutorizadaId =
      share?.estado === "aceptada" ? share.mascota_id || null : null;
    // Si ya está en la clínica / es cabecera, el “ver perfil” no depende del compartir.
    const mascotaLocalId =
      pets.find((m) => m.ya_en_clinica || m.acceso_autorizado)?.id || null;
    return {
      id: t.id,
      nombre_completo: t.nombre_completo,
      mascotas: pets,
      compartir: share
        ? {
            id: share.id,
            estado: share.estado,
            creado_en: share.creado_en,
            mascota_id: share.mascota_id || null,
          }
        : null,
      perfil_compartido: Boolean(mascotaAutorizadaId || mascotaLocalId),
      mascota_autorizada_id: mascotaAutorizadaId || mascotaLocalId,
    };
  });
}

/** @deprecated Preferir buscarDirectorioRedAguara (sin listado completo). */
export async function listarDirectorioTutores(clinicaId) {
  return buscarDirectorioRedAguara(clinicaId, "");
}

export async function solicitarCompartirPerfilTutor({
  clinicaId,
  clinicaNombre,
  tutorId,
  mascotaId,
  mascotaNombre,
  mensaje,
}) {
  if (!clinicaId || !tutorId) throw new Error("Faltan datos de la solicitud.");
  if (!mascotaId || String(mascotaId).startsWith("pac-")) {
    throw new Error("Indicá la mascota (identificador) para la cual pedís acceso.");
  }

  const { data: existing } = await supabase
    .from("tutor_compartir_clinica")
    .select("id, estado, mascota_id")
    .eq("clinica_id", clinicaId)
    .eq("tutor_id", tutorId)
    .maybeSingle();

  if (existing?.estado === "pendiente") {
    throw new Error("Ya hay una solicitud pendiente para este tutor.");
  }
  let solicitud;
  if (existing) {
    const updatePayload = {
      estado: "pendiente",
      mensaje: mensaje?.trim() || null,
      resuelto_en: null,
      creado_en: new Date().toISOString(),
      mascota_id: mascotaId,
    };
    let { data, error } = await supabase
      .from("tutor_compartir_clinica")
      .update(updatePayload)
      .eq("id", existing.id)
      .select("id, clinica_id, tutor_id, estado, mensaje, creado_en, mascota_id")
      .single();
    if (error && /mascota_id|schema cache|does not exist/i.test(error.message)) {
      ({ data, error } = await supabase
        .from("tutor_compartir_clinica")
        .update({
          estado: "pendiente",
          mensaje: mensaje?.trim() || null,
          resuelto_en: null,
          creado_en: new Date().toISOString(),
        })
        .eq("id", existing.id)
        .select("id, clinica_id, tutor_id, estado, mensaje, creado_en")
        .single());
    }
    if (error) {
      if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
        throw new Error(
          "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
        );
      }
      throw missing(error, "compartir") || new Error(error.message);
    }
    solicitud = data;
  } else {
    let { data, error } = await supabase
      .from("tutor_compartir_clinica")
      .insert({
        clinica_id: clinicaId,
        tutor_id: tutorId,
        estado: "pendiente",
        mensaje: mensaje?.trim() || null,
        mascota_id: mascotaId,
      })
      .select("id, clinica_id, tutor_id, estado, mensaje, creado_en, mascota_id")
      .single();
    if (error && /mascota_id|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await supabase
        .from("tutor_compartir_clinica")
        .insert({
          clinica_id: clinicaId,
          tutor_id: tutorId,
          estado: "pendiente",
          mensaje: mensaje?.trim() || null,
        })
        .select("id, clinica_id, tutor_id, estado, mensaje, creado_en")
        .single());
    }
    if (error) {
      if (/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
        throw new Error(
          "Falta esquema de compartir perfil. Ejecutá supabase/chapitas/21_tutor_compartir_clinica.sql.",
        );
      }
      throw missing(error, "compartir") || new Error(error.message);
    }
    solicitud = data;
  }

  const petLabel = String(mascotaNombre || "").trim();
  const compartirTitulo = "Solicitud para ver una mascota";
  const compartirMensaje = petLabel
    ? `${clinicaNombre || "Una clínica"} pide acceso a la ficha de ${petLabel}. Solo esa mascota quedará visible para ellos.`
    : `${clinicaNombre || "Una clínica"} pide acceso a una mascota concreta. Solo esa mascota quedará visible para ellos.`;
  const { error: notifError } = await supabase.from("tutor_notificaciones").insert({
    tutor_id: tutorId,
    tipo: "compartir_perfil",
    titulo: compartirTitulo,
    mensaje: compartirMensaje,
    solicitud_id: null,
    leida: false,
  });
  if (
    notifError &&
    !/tutor_notificaciones|schema cache|does not exist/i.test(notifError.message)
  ) {
    console.error(notifError);
  } else if (!notifError) {
    dispatchPushNotification({
      audience: "tutor",
      audienceId: tutorId,
      title: compartirTitulo,
      body: compartirMensaje,
      url: "/tutor",
      tag: `compartir-${tutorId}`,
    });
  }

  return solicitud;
}

export async function obtenerPerfilTutorCompartido(clinicaId, tutorId) {
  const { data: share, error } = await supabase
    .from("tutor_compartir_clinica")
    .select("id, estado, mascota_id")
    .eq("clinica_id", clinicaId)
    .eq("tutor_id", tutorId)
    .eq("estado", "aceptada")
    .maybeSingle();
  if (error && !/tutor_compartir_clinica|schema cache|does not exist/i.test(error.message)) {
    throw missing(error, "compartir") || new Error(error.message);
  }
  if (!share) {
    throw new Error("El tutor todavía no aceptó compartir su perfil con esta clínica.");
  }

  const { data: tutor, error: tutorError } = await supabase
    .from("tutores")
    .select(
      "id, nombre_completo, email, telefono, telefono_secundario, direccion, clinica_preferida_id",
    )
    .eq("id", tutorId)
    .single();
  if (tutorError) throw missing(tutorError, "tutores") || new Error(tutorError.message);

  if (!share.mascota_id) {
    throw new Error(
      "El permiso compartido no tiene una mascota autorizada. Pedí acceso de nuevo por el identificador de esa mascota.",
    );
  }

  const { data: mascota, error: mascotaError } = await supabase
    .from("mascotas")
    .select("id, nombre_mascota, especie, raza, sexo, fecha_nacimiento, foto_url")
    .eq("id", share.mascota_id)
    .eq("tutor_id", tutorId)
    .maybeSingle();
  if (mascotaError) throw missing(mascotaError, "mascotas") || new Error(mascotaError.message);
  if (!mascota) {
    throw new Error("No se encontró la mascota autorizada para este permiso.");
  }

  return {
    tutor,
    mascotas: [{ ...mascota, acceso: "completo" }],
    compartir_id: share.id,
    mascota_autorizada_id: share.mascota_id,
  };
}

/* ---------- Recordatorios (tutor portal) ---------- */
function normalizeHorariosPayload(list) {
  return (Array.isArray(list) ? list : [])
    .map((h) => String(h || "").trim().slice(0, 5))
    .filter((h) => /^\d{2}:\d{2}$/.test(h));
}

export async function crearRecordatorio(clinicaId, payload) {
  const dePorVida = Boolean(payload.de_por_vida);
  return run(
    supabase
      .from("clinica_recordatorios")
      .insert({
        clinica_id: clinicaId,
        paciente_id: payload.paciente_id,
        cliente_id: payload.cliente_id || null,
        tipo: payload.tipo || "control",
        titulo: payload.titulo.trim(),
        detalle: payload.detalle?.trim() || null,
        fecha_proxima: dePorVida ? null : payload.fecha_proxima || null,
        de_por_vida: dePorVida,
        horarios: normalizeHorariosPayload(payload.horarios),
      })
      .select(
        "id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo",
      )
      .single(),
    "recordatorios",
  );
}

export async function listarRecordatoriosPaciente(pacienteId) {
  return (
    (await run(
      supabase
        .from("clinica_recordatorios")
        .select(
          "id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, creado_en",
        )
        .eq("paciente_id", pacienteId)
        .order("creado_en", { ascending: false }),
      "recordatorios",
    )) ?? []
  );
}

export async function actualizarRecordatorio(id, payload = {}) {
  if (!id) throw new Error("Falta el recordatorio.");
  const update = {};
  if (payload.tipo !== undefined) update.tipo = payload.tipo || "control";
  if (payload.titulo !== undefined) {
    const titulo = String(payload.titulo || "").trim();
    if (!titulo) throw new Error("Indicá un título para el recordatorio.");
    update.titulo = titulo;
  }
  if (payload.detalle !== undefined) update.detalle = payload.detalle?.trim() || null;
  if (payload.fecha_proxima !== undefined) {
    update.fecha_proxima = payload.fecha_proxima || null;
  }
  if (payload.de_por_vida !== undefined) {
    update.de_por_vida = Boolean(payload.de_por_vida);
    if (update.de_por_vida) update.fecha_proxima = null;
  }
  if (payload.activo !== undefined) update.activo = Boolean(payload.activo);
  if (payload.horarios !== undefined) {
    update.horarios = normalizeHorariosPayload(payload.horarios);
  }
  if (!Object.keys(update).length) throw new Error("No hay cambios para guardar.");
  return run(
    supabase
      .from("clinica_recordatorios")
      .update(update)
      .eq("id", id)
      .select(
        "id, paciente_id, tipo, titulo, detalle, fecha_proxima, de_por_vida, horarios, activo, creado_en",
      )
      .single(),
    "recordatorios",
  );
}

export async function listarTratamientosPaciente(pacienteId) {
  return (
    (await run(
      supabase
        .from("clinica_tratamientos")
        .select(
          "id, paciente_id, titulo, detalle, fecha_inicio, fecha_fin, de_por_vida, horarios, activo, creado_en",
        )
        .eq("paciente_id", pacienteId)
        .order("fecha_inicio", { ascending: false }),
      "tratamientos",
    )) ?? []
  );
}

/* ---------- Vacunas / desparasitación / archivos ---------- */
const VACUNA_CLINICA_SELECT =
  "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas, imagen_url, imagen_modificado_en, imagen_modificado_por";
const VACUNA_CLINICA_SELECT_IMAGEN =
  "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas, imagen_url";
const VACUNA_CLINICA_SELECT_LEGACY =
  "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas";

function esErrorColumnaVacunaImagenMeta(message) {
  return /imagen_modificado_en|imagen_modificado_por/i.test(message || "");
}

function esErrorColumnaImagenUrl(message) {
  return /imagen_url|schema cache|does not exist/i.test(message || "");
}

function esErrorColumnaCreadoPor(message) {
  return /creado_por/i.test(message || "");
}

export async function listarVacunas(pacienteId) {
  async function fetchRows(selectCols) {
    const { data, error } = await supabase
      .from("clinica_vacunas")
      .select(selectCols)
      .eq("paciente_id", pacienteId)
      .order("fecha", { ascending: false });
    return { data, error };
  }
  let { data, error } = await fetchRows(VACUNA_CLINICA_SELECT);
  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    ({ data, error } = await fetchRows(VACUNA_CLINICA_SELECT_IMAGEN));
  }
  if (error && esErrorColumnaImagenUrl(error.message || "")) {
    ({ data, error } = await fetchRows(VACUNA_CLINICA_SELECT_LEGACY));
  }
  if (error) throw missing(error, "vacunas") || new Error(error.message);
  return (data ?? []).map((v) => ({ ...v, origen: "clinica" }));
}

/** Vacunas clínicas (+ otras clínicas si hay permiso) + las del tutor. */
export async function listarVacunasPacienteCompletas(
  paciente,
  { clinicaId, scopeIds: scopeIdsOpt } = {},
) {
  const pacienteId = paciente?.id;
  if (!pacienteId) return [];

  const tutorId = paciente.clinica_clientes?.tutor_id || null;
  const chapitaId = chapitaDePaciente(paciente);
  const scopeIds =
    scopeIdsOpt ||
    (await resolverAlcanceHcPaciente(paciente, clinicaId)).scopeIds;
  if (!scopeIds.length) return [];

  async function loadVacunasClinica() {
    async function fetchVacunasClinica(selectCols) {
      let q = supabase
        .from("clinica_vacunas")
        .select(selectCols)
        .in("paciente_id", scopeIds)
        .order("fecha", { ascending: false });
      if (clinicaId && scopeIds.length === 1 && scopeIds[0] === pacienteId) {
        q = q.eq("clinica_id", clinicaId);
      }
      return q;
    }

    let { data: clinicas, error: clinicasError } = await fetchVacunasClinica(
      "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas, imagen_url, imagen_modificado_en, imagen_modificado_por, paciente_id, clinica_id",
    );
    if (clinicasError && esErrorColumnaVacunaImagenMeta(clinicasError.message || "")) {
      ({ data: clinicas, error: clinicasError } = await fetchVacunasClinica(
        "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas, imagen_url, paciente_id, clinica_id",
      ));
    }
    if (clinicasError && esErrorColumnaImagenUrl(clinicasError.message || "")) {
      ({ data: clinicas, error: clinicasError } = await fetchVacunasClinica(
        "id, nombre, fecha, proxima_fecha, lote, veterinario_id, notas, paciente_id, clinica_id",
      ));
    }
    if (clinicasError) {
      throw missing(clinicasError, "vacunas") || new Error(clinicasError.message);
    }
    return (clinicas ?? []).map((v) => ({ ...v, origen: "clinica" }));
  }

  async function loadVacunasTutor() {
    function applyTutorFilter(q) {
      if (chapitaId && tutorId) {
        return q.or(
          `paciente_id.in.(${scopeIds.join(",")}),and(mascota_id.eq.${chapitaId},tutor_id.eq.${tutorId})`,
        );
      }
      if (chapitaId) {
        return q.or(
          `paciente_id.in.(${scopeIds.join(",")}),mascota_id.eq.${chapitaId}`,
        );
      }
      return q.in("paciente_id", scopeIds);
    }

    let { data, error } = await applyTutorFilter(
      supabase
        .from("tutor_vacunas")
        .select(
          "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, imagen_modificado_en, imagen_modificado_por, creado_en",
        )
        .order("fecha", { ascending: false }),
    );
    if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
      ({ data, error } = await applyTutorFilter(
        supabase
          .from("tutor_vacunas")
          .select(
            "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, imagen_url, creado_en",
          )
          .order("fecha", { ascending: false }),
      ));
    }
    if (error && /imagen_url|schema cache|does not exist/i.test(error.message || "")) {
      ({ data, error } = await applyTutorFilter(
        supabase
          .from("tutor_vacunas")
          .select(
            "id, tutor_id, mascota_id, paciente_id, nombre, fecha, proxima_fecha, lote, notas, creado_en",
          )
          .order("fecha", { ascending: false }),
      ));
    }
    if (error) {
      if (/tutor_vacunas|schema cache|does not exist/i.test(error.message)) {
        return [];
      }
      throw missing(error, "vacunas tutor") || new Error(error.message);
    }
    return (data ?? []).map((v) => ({ ...v, origen: "tutor" }));
  }

  const [clinicasTagged, tutorVacunas] = await Promise.all([
    loadVacunasClinica(),
    loadVacunasTutor(),
  ]);
  return [...clinicasTagged, ...tutorVacunas].sort(
    (a, b) => new Date(b.fecha) - new Date(a.fecha),
  );
}

export async function crearVacuna(clinicaId, payload) {
  const fecha = payload.fecha || new Date().toISOString().slice(0, 10);
  const row = {
    clinica_id: clinicaId,
    paciente_id: payload.paciente_id,
    nombre: payload.nombre.trim(),
    fecha,
    proxima_fecha: payload.proxima_fecha || proximaFechaDesdeAplicacion(fecha),
    lote: payload.lote?.trim() || null,
    veterinario_id: payload.veterinario_id || null,
    notas: payload.notas?.trim() || null,
    imagen_url: payload.imagen_url || null,
  };
  if (payload.imagen_url) {
    row.imagen_modificado_en = new Date().toISOString();
    row.imagen_modificado_por =
      String(payload.imagen_modificado_por || "").trim() || null;
  }
  let { data, error } = await supabase
    .from("clinica_vacunas")
    .insert(row)
    .select(VACUNA_CLINICA_SELECT)
    .single();

  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    const {
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...withoutMeta
    } = row;
    ({ data, error } = await supabase
      .from("clinica_vacunas")
      .insert(withoutMeta)
      .select(VACUNA_CLINICA_SELECT_IMAGEN)
      .single());
  }

  if (error && esErrorColumnaImagenUrl(error.message || "")) {
    const {
      imagen_url: _drop,
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...legacy
    } = row;
    ({ data, error } = await supabase
      .from("clinica_vacunas")
      .insert(legacy)
      .select(VACUNA_CLINICA_SELECT_LEGACY)
      .single());
  }

  if (error) throw missing(error, "vacunas") || new Error(error.message);
  return data;
}

export async function actualizarVacuna(id, payload) {
  const update = {
    nombre: payload.nombre.trim(),
    fecha: payload.fecha || null,
    proxima_fecha: payload.proxima_fecha || null,
    lote: payload.lote?.trim() || null,
    notas: payload.notas?.trim() || null,
    veterinario_id: payload.veterinario_id || null,
  };
  if (Object.prototype.hasOwnProperty.call(payload, "imagen_url")) {
    update.imagen_url = payload.imagen_url || null;
    update.imagen_modificado_en = new Date().toISOString();
    update.imagen_modificado_por =
      String(payload.imagen_modificado_por || "").trim() || null;
  }

  let { data, error } = await supabase
    .from("clinica_vacunas")
    .update(update)
    .eq("id", id)
    .select(VACUNA_CLINICA_SELECT)
    .single();

  if (error && esErrorColumnaVacunaImagenMeta(error.message || "")) {
    const {
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...withoutMeta
    } = update;
    ({ data, error } = await supabase
      .from("clinica_vacunas")
      .update(withoutMeta)
      .eq("id", id)
      .select(VACUNA_CLINICA_SELECT_IMAGEN)
      .single());
  }

  if (error && esErrorColumnaImagenUrl(error.message || "")) {
    const {
      imagen_url: _drop,
      imagen_modificado_en: _e,
      imagen_modificado_por: _p,
      ...legacy
    } = update;
    ({ data, error } = await supabase
      .from("clinica_vacunas")
      .update(legacy)
      .eq("id", id)
      .select(VACUNA_CLINICA_SELECT_LEGACY)
      .single());
  }

  if (error) throw missing(error, "vacunas") || new Error(error.message);
  return data;
}

export async function eliminarVacuna(id) {
  await run(supabase.from("clinica_vacunas").delete().eq("id", id), "vacunas");
}

const DESPARAS_SELECT = "id, producto, tipo, fecha, proxima_fecha, notas";

export async function listarDesparasitaciones(pacienteId) {
  return (
    (await run(
      supabase
        .from("clinica_desparasitaciones")
        .select(DESPARAS_SELECT)
        .eq("paciente_id", pacienteId)
        .order("fecha", { ascending: false }),
      "desparasitaciones",
    )) ?? []
  );
}

/** Desparasitaciones del paciente (+ otras clínicas si hay permiso). */
export async function listarDesparasitacionesPacienteCompletas(
  paciente,
  { clinicaId, scopeIds: scopeIdsOpt } = {},
) {
  const scopeIds =
    scopeIdsOpt ||
    (await resolverAlcanceHcPaciente(paciente, clinicaId)).scopeIds;
  if (!scopeIds.length) return [];

  let q = supabase
    .from("clinica_desparasitaciones")
    .select(`${DESPARAS_SELECT}, paciente_id, clinica_id`)
    .in("paciente_id", scopeIds)
    .order("fecha", { ascending: false });
  if (clinicaId && scopeIds.length === 1 && scopeIds[0] === paciente.id) {
    q = q.eq("clinica_id", clinicaId);
  }
  const rows = (await run(q, "desparasitaciones")) ?? [];
  return rows.map((d) => ({ ...d, origen: "clinica" }));
}

export async function crearDesparasitacion(clinicaId, payload) {
  const fecha = payload.fecha || new Date().toISOString().slice(0, 10);
  return run(
    supabase
      .from("clinica_desparasitaciones")
      .insert({
        clinica_id: clinicaId,
        paciente_id: payload.paciente_id,
        producto: payload.producto.trim(),
        tipo: payload.tipo || null,
        fecha,
        proxima_fecha:
          payload.proxima_fecha || proximaFechaDesparasitacion(fecha) || null,
        notas: payload.notas?.trim() || null,
      })
      .select(DESPARAS_SELECT)
      .single(),
    "desparasitaciones",
  );
}

export async function actualizarDesparasitacion(id, payload) {
  const fecha = payload.fecha || null;
  const update = {
    producto: String(payload.producto || "").trim(),
    fecha,
    proxima_fecha:
      payload.proxima_fecha ||
      (fecha ? proximaFechaDesparasitacion(fecha) : null) ||
      null,
    notas: payload.notas?.trim() || null,
  };
  if (payload.tipo !== undefined) update.tipo = payload.tipo || null;
  return run(
    supabase
      .from("clinica_desparasitaciones")
      .update(update)
      .eq("id", id)
      .select(DESPARAS_SELECT)
      .single(),
    "desparasitaciones",
  );
}

export async function eliminarDesparasitacion(id) {
  await run(
    supabase.from("clinica_desparasitaciones").delete().eq("id", id),
    "desparasitaciones",
  );
}

export async function listarArchivos(pacienteId) {
  return (
    (await run(
      supabase
        .from("clinica_archivos")
        .select("id, consulta_id, nombre, tipo, url, creado_en")
        .eq("paciente_id", pacienteId)
        .order("creado_en", { ascending: false }),
      "archivos",
    )) ?? []
  );
}

/** Archivos ligados a un conjunto de consultas (p. ej. listado de historiales). */
export async function listarArchivosPorConsultaIds(consultaIds) {
  const ids = [...new Set((consultaIds || []).filter(Boolean))];
  if (!ids.length) return [];
  const chunkSize = 100;
  const rows = [];
  for (let i = 0; i < ids.length; i += chunkSize) {
    const chunk = ids.slice(i, i + chunkSize);
    const data =
      (await run(
        supabase
          .from("clinica_archivos")
          .select("id, consulta_id, nombre, tipo, url, creado_en")
          .in("consulta_id", chunk)
          .order("creado_en", { ascending: false }),
        "archivos",
      )) ?? [];
    rows.push(...data);
  }
  return rows;
}

/** Archivos del paciente (+ otras clínicas si hay permiso). */
export async function listarArchivosPacienteCompletas(
  paciente,
  { clinicaId, scopeIds: scopeIdsOpt } = {},
) {
  const scopeIds =
    scopeIdsOpt ||
    (await resolverAlcanceHcPaciente(paciente, clinicaId)).scopeIds;
  if (!scopeIds.length) return [];

  async function fetchArchivos(selectCols) {
    let q = supabase
      .from("clinica_archivos")
      .select(selectCols)
      .in("paciente_id", scopeIds)
      .order("creado_en", { ascending: false });
    if (clinicaId && scopeIds.length === 1 && scopeIds[0] === paciente.id) {
      q = q.eq("clinica_id", clinicaId);
    }
    const { data, error } = await q;
    return { data, error };
  }
  let { data, error } = await fetchArchivos(
    "id, consulta_id, nombre, tipo, url, creado_en, creado_por, paciente_id, clinica_id",
  );
  if (error && esErrorColumnaCreadoPor(error.message || "")) {
    ({ data, error } = await fetchArchivos(
      "id, consulta_id, nombre, tipo, url, creado_en, paciente_id, clinica_id",
    ));
  }
  if (error) throw missing(error, "archivos") || new Error(error.message);
  return data ?? [];
}

const ARCHIVO_MAX_BYTES = 20 * 1024 * 1024;

function extensionDesdeArchivo(file) {
  const fromName = String(file?.name || "")
    .split(".")
    .pop()
    ?.toLowerCase();
  if (fromName && fromName.length <= 8 && /^[a-z0-9]+$/i.test(fromName)) return fromName;
  if (file?.type === "application/pdf") return "pdf";
  if (file?.type === "image/png") return "png";
  if (file?.type === "image/webp") return "webp";
  if (file?.type === "image/jpeg") return "jpg";
  return "bin";
}

export async function subirArchivoPacienteStorage(clinicaId, pacienteId, file) {
  if (!file) throw new Error("Seleccioná un archivo.");
  if (file.size > ARCHIVO_MAX_BYTES) {
    throw new Error(`“${file.name}” supera el máximo de 20 MB.`);
  }
  const path = `${clinicaId}/${pacienteId}/${crypto.randomUUID()}.${extensionDesdeArchivo(file)}`;
  const { error: uploadError } = await supabase.storage
    .from("clinica-archivos")
    .upload(path, file, {
      contentType: file.type || "application/octet-stream",
      upsert: false,
    });
  if (uploadError) {
    throw new Error(
      /bucket not found/i.test(uploadError.message)
        ? "Falta el bucket clinica-archivos. Ejecutá supabase/chapitas/43_clinica_archivos_storage.sql."
        : uploadError.message || "No se pudo subir el archivo.",
    );
  }
  const { data } = supabase.storage.from("clinica-archivos").getPublicUrl(path);
  return data.publicUrl;
}

export async function crearArchivo(clinicaId, payload) {
  const base = {
    clinica_id: clinicaId,
    paciente_id: payload.paciente_id,
    consulta_id: payload.consulta_id || null,
    nombre: String(payload.nombre || "").trim() || "Archivo",
    tipo: payload.tipo || "otro",
    url: String(payload.url || "").trim(),
  };
  if (payload.cita_id) base.cita_id = payload.cita_id;
  const creadoPor = String(payload.creado_por || "").trim();
  if (creadoPor) base.creado_por = creadoPor;

  const selectFull =
    "id, consulta_id, cita_id, nombre, tipo, url, creado_en, creado_por";
  const selectNoPor = "id, consulta_id, cita_id, nombre, tipo, url, creado_en";

  let result = await supabase
    .from("clinica_archivos")
    .insert(base)
    .select(selectFull)
    .single();

  if (result.error && esErrorColumnaCreadoPor(result.error.message || "")) {
    const { creado_por: _omitPor, ...withoutPor } = base;
    result = await supabase
      .from("clinica_archivos")
      .insert(withoutPor)
      .select(selectNoPor)
      .single();
  }

  if (
    result.error &&
    payload.cita_id &&
    /cita_id|schema cache|does not exist/i.test(result.error.message || "")
  ) {
    const { cita_id: _omit, ...withoutCita } = base;
    result = await supabase
      .from("clinica_archivos")
      .insert(withoutCita)
      .select(
        creadoPor
          ? "id, consulta_id, nombre, tipo, url, creado_en, creado_por"
          : "id, consulta_id, nombre, tipo, url, creado_en",
      )
      .single();
    if (result.error && esErrorColumnaCreadoPor(result.error.message || "")) {
      const { creado_por: _omitPor, ...withoutPor } = withoutCita;
      result = await supabase
        .from("clinica_archivos")
        .insert(withoutPor)
        .select("id, consulta_id, nombre, tipo, url, creado_en")
        .single();
    }
  }

  if (result.error) {
    throw new Error(result.error.message || "No se pudo guardar el archivo.");
  }
  return result.data;
}

/** Orden médica u otros adjuntos del tutor ligados a un turno. */
export async function adjuntarArchivoACita(
  clinicaId,
  { paciente_id, cita_id, tipo = "orden_medica", file },
) {
  if (!paciente_id) throw new Error("Falta el paciente para adjuntar el archivo.");
  if (!file) throw new Error("Seleccioná un archivo.");
  const url = await subirArchivoPacienteStorage(clinicaId, paciente_id, file);
  return crearArchivo(clinicaId, {
    paciente_id,
    cita_id: cita_id || null,
    consulta_id: null,
    nombre: file.name || "Orden médica",
    tipo: tipo || "orden_medica",
    url,
  });
}

export async function listarArchivosPorCitaId(citaId, { tipo = null } = {}) {
  if (!citaId) return [];
  let query = supabase
    .from("clinica_archivos")
    .select("id, paciente_id, consulta_id, cita_id, nombre, tipo, url, creado_en")
    .eq("cita_id", citaId)
    .order("creado_en", { ascending: false });
  if (tipo) query = query.eq("tipo", tipo);

  const { data, error } = await query;
  if (error) {
    if (/cita_id|schema cache|does not exist/i.test(error.message || "")) {
      return [];
    }
    throw new Error(error.message || "No se pudieron cargar los archivos del turno.");
  }
  return data ?? [];
}

/** Fallback si aún no existe clinica_archivos.cita_id. */
export async function listarOrdenesMedicasPaciente(pacienteId) {
  if (!pacienteId) return [];
  const { data, error } = await supabase
    .from("clinica_archivos")
    .select("id, paciente_id, consulta_id, nombre, tipo, url, creado_en")
    .eq("paciente_id", pacienteId)
    .eq("tipo", "orden_medica")
    .order("creado_en", { ascending: false });
  if (error) {
    throw new Error(error.message || "No se pudieron cargar las órdenes médicas.");
  }
  return data ?? [];
}

/** Sube uno o más archivos desde el ordenador y los registra en la ficha. */
export async function crearArchivosDesdeFiles(
  clinicaId,
  { paciente_id, consulta_id, tipo, files, creado_por },
) {
  const list = Array.from(files || []).filter(Boolean);
  if (!list.length) throw new Error("Seleccioná al menos un archivo.");
  const creados = [];
  for (const file of list) {
    const url = await subirArchivoPacienteStorage(clinicaId, paciente_id, file);
    const row = await crearArchivo(clinicaId, {
      paciente_id,
      consulta_id: consulta_id || null,
      nombre: file.name || "Archivo",
      tipo: tipo || "otro",
      url,
      creado_por: creado_por || null,
    });
    creados.push(row);
  }
  return creados;
}

export async function actualizarArchivo(id, payload) {
  return run(
    supabase
      .from("clinica_archivos")
      .update({
        nombre: payload.nombre.trim(),
        tipo: payload.tipo || "otro",
        url: payload.url.trim(),
        ...(payload.creado_en ? { creado_en: payload.creado_en } : {}),
      })
      .eq("id", id)
      .select("id, consulta_id, nombre, tipo, url, creado_en")
      .single(),
    "archivos",
  );
}

export async function eliminarArchivo(id) {
  await run(supabase.from("clinica_archivos").delete().eq("id", id), "archivos");
}

/* ---------- Pagos ---------- */
const PAGO_SELECT =
  "id, cliente_id, paciente_id, consulta_id, monto, concepto, metodo, fecha, creado_en, estado, token_publico, clinica_clientes(nombre_completo, email, telefono)";
const PAGO_SELECT_LEGACY =
  "id, cliente_id, paciente_id, consulta_id, monto, concepto, metodo, fecha, creado_en, clinica_clientes(nombre_completo)";

function missingPagoEstadoSchema(error) {
  return /estado|token_publico|pago_publico_clinica/i.test(error?.message || "") &&
    /does not exist|schema cache|could not find/i.test(error?.message || "");
}

function errorPagos(error) {
  if (missingPagoEstadoSchema(error)) {
    return new Error(
      "Para usar el estado de los pagos, ejecutá supabase/chapitas/103_clinica_pagos_estado.sql en Supabase.",
    );
  }
  return missing(error, "pagos") || new Error(error?.message || "No se pudieron cargar los pagos.");
}

function pagoSaldado(row) {
  return String(row?.estado || "saldado") !== "pendiente";
}

export async function listarPagos(clinicaId, { clienteId, desde, hasta } = {}) {
  async function fetchAll(select) {
    let query = supabase
      .from("clinica_pagos")
      .select(select)
      .eq("clinica_id", clinicaId)
      .order("fecha", { ascending: false })
      .order("creado_en", { ascending: false });
    if (clienteId) query = query.eq("cliente_id", clienteId);
    if (desde) query = query.gte("fecha", desde);
    if (hasta) query = query.lte("fecha", hasta);
    return query;
  }

  let { data, error } = await fetchAll(PAGO_SELECT);
  if (error && missingPagoEstadoSchema(error)) {
    ({ data, error } = await fetchAll(PAGO_SELECT_LEGACY));
  }
  if (error) throw errorPagos(error);
  return data ?? [];
}

export async function crearPago(clinicaId, payload) {
  const estado = payload.estado === "pendiente" ? "pendiente" : "saldado";
  const insert = {
    clinica_id: clinicaId,
    cliente_id: payload.cliente_id,
    paciente_id: payload.paciente_id || null,
    consulta_id: payload.consulta_id || null,
    monto: Number(payload.monto),
    concepto: payload.concepto?.trim() || "Consulta",
    metodo: payload.metodo || "efectivo",
    fecha: payload.fecha || fechaLocalISO(),
    estado,
  };

  let { data, error } = await supabase
    .from("clinica_pagos")
    .insert(insert)
    .select(PAGO_SELECT)
    .single();

  if (error && missingPagoEstadoSchema(error)) {
    const legacy = { ...insert };
    delete legacy.estado;
    ({ data, error } = await supabase
      .from("clinica_pagos")
      .insert(legacy)
      .select(PAGO_SELECT_LEGACY)
      .single());
  }
  if (error) throw errorPagos(error);
  return data;
}

export async function actualizarEstadoPago(id, estado) {
  const next = estado === "pendiente" ? "pendiente" : "saldado";
  const { data, error } = await supabase
    .from("clinica_pagos")
    .update({ estado: next })
    .eq("id", id)
    .select(PAGO_SELECT)
    .single();
  if (error) throw errorPagos(error);
  return data;
}

export async function obtenerPagoPublico(token) {
  const clean = String(token || "").trim();
  if (!clean) return null;
  const { data, error } = await supabase.rpc("pago_publico_clinica", { p_token: clean });
  if (error) throw errorPagos(error);
  return data || null;
}

export async function ingresosHoy(clinicaId) {
  const hoy = fechaLocalISO();
  const rows = await listarPagos(clinicaId, { desde: hoy, hasta: hoy });
  return rows.filter(pagoSaldado).reduce((acc, row) => acc + Number(row.monto || 0), 0);
}

export async function alertasProximas(clinicaId) {
  const en5 = new Date();
  en5.setDate(en5.getDate() + 5);
  const hasta = en5.toISOString().slice(0, 10);
  const hoy = new Date().toISOString().slice(0, 10);

  const pacienteSelect =
    "clinica_pacientes(nombre, clinica_clientes(nombre_completo))";

  const [vacunas, desparas, recordatorios] = await Promise.all([
    run(
      supabase
        .from("clinica_vacunas")
        .select(`id, nombre, proxima_fecha, paciente_id, ${pacienteSelect}`)
        .eq("clinica_id", clinicaId)
        .not("proxima_fecha", "is", null)
        .gte("proxima_fecha", hoy)
        .lte("proxima_fecha", hasta)
        .order("proxima_fecha"),
      "vacunas",
    ),
    run(
      supabase
        .from("clinica_desparasitaciones")
        .select(`id, producto, tipo, proxima_fecha, paciente_id, ${pacienteSelect}`)
        .eq("clinica_id", clinicaId)
        .not("proxima_fecha", "is", null)
        .gte("proxima_fecha", hoy)
        .lte("proxima_fecha", hasta)
        .order("proxima_fecha"),
      "desparasitaciones",
    ),
    run(
      supabase
        .from("clinica_recordatorios")
        .select(
          `id, tipo, titulo, fecha_proxima, paciente_id, cliente_id, ${pacienteSelect}, clinica_clientes(nombre_completo)`,
        )
        .eq("clinica_id", clinicaId)
        .eq("activo", true)
        .not("fecha_proxima", "is", null)
        .gte("fecha_proxima", hoy)
        .lte("fecha_proxima", hasta)
        .order("fecha_proxima"),
      "recordatorios",
    ),
  ]);

  return {
    vacunas: vacunas ?? [],
    desparasitaciones: desparas ?? [],
    recordatorios: recordatorios ?? [],
  };
}
