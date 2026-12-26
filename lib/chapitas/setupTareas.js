import { normalizeZonasCobertura } from "@/lib/chapitas/ubicacionesAr";
import { tutorTieneDireccion } from "@/lib/chapitas/tutorPerfilPrefs";
import { listarHorarios, listarServiciosActivos } from "@/lib/chapitas/clinicas";
import { listarVeterinarios } from "@/lib/chapitas/clinicaOps";

/** Datos mínimos del perfil de la clínica (turnero, receta y contacto). */
export function faltantesPerfilClinica(clinica) {
  const faltantes = [];
  if (!String(clinica?.nombre || "").trim()) faltantes.push("nombre");
  if (!String(clinica?.telefono || "").trim()) faltantes.push("teléfono");
  if (clinica?.sin_local_comercial) {
    const zonas = normalizeZonasCobertura(
      clinica.zonas_cobertura?.length
        ? clinica.zonas_cobertura
        : clinica.ciudad
          ? String(clinica.ciudad).split(",")
          : [],
    );
    if (!zonas.length) faltantes.push("zonas de cobertura");
  } else {
    if (!String(clinica?.direccion || "").trim()) faltantes.push("dirección");
    if (!String(clinica?.ciudad || "").trim()) faltantes.push("ciudad");
  }
  return faltantes;
}

export function faltantesPerfilTutor(tutor) {
  return [
    !String(tutor?.nombre_completo || "").trim() && "nombre",
    !String(tutor?.telefono || "").trim() && "teléfono",
    !tutorTieneDireccion(tutor) && "dirección",
  ].filter(Boolean);
}

/**
 * Conteos de configuración operativa. Si una consulta falla, se asume 0
 * para no ocultar una tarea pendiente por un error de red.
 */
function contarApertura(horarios) {
  return (horarios || []).filter((h) => !h.veterinario_id && h.activo !== false).length;
}

export async function cargarHorariosSetupClinica(clinicaId) {
  if (!clinicaId) return 0;
  const horarios = await listarHorarios(clinicaId).catch(() => []);
  return contarApertura(horarios);
}

export async function cargarEstadoSetupClinica(clinicaId) {
  if (!clinicaId) {
    return { horarios: 0, serviciosActivos: 0, veterinarios: 0 };
  }
  const [horarios, servicios, vets] = await Promise.all([
    cargarHorariosSetupClinica(clinicaId),
    listarServiciosActivos(clinicaId).catch(() => []),
    listarVeterinarios(clinicaId).catch(() => []),
  ]);
  return {
    horarios,
    serviciosActivos: (servicios || []).length,
    veterinarios: (vets || []).length,
  };
}

export function tabsIncompletasClinica(clinica, estado, { legalPendiente = false, needsAuthUpgrade = false } = {}) {
  const incompletas = new Set();
  if (
    faltantesPerfilClinica(clinica).length ||
    legalPendiente ||
    !estado?.horarios ||
    !estado?.serviciosActivos
  ) {
    incompletas.add("ubicacion");
  }
  if (faltantesPerfilClinica(clinica).length) incompletas.add("receta");
  if (!estado?.veterinarios) incompletas.add("vets");
  if (needsAuthUpgrade) incompletas.add("seguridad");
  return incompletas;
}

export function tareasSetupClinica(
  estado,
  { legalPendiente = false, needsAuthUpgrade = false } = {},
) {
  return [
    {
      id: "password",
      label: "Crear contraseña",
      hecha: !needsAuthUpgrade,
      accion: "Crear contraseña",
      destino: { tab: "seguridad" },
    },
    {
      id: "legal",
      label: "Aceptar Términos y Privacidad",
      hecha: !legalPendiente,
      accion: "Completar registro",
      destino: { tab: "ubicacion", legal: true },
    },
    {
      id: "horarios",
      label: "Añadir horarios de atención",
      hecha: Boolean(estado?.horarios),
      accion: "Cargar horarios",
      destino: { tab: "ubicacion", abrirHorarios: true },
    },
    {
      id: "servicios",
      label: "Revisar servicios",
      hecha: Boolean(estado?.serviciosActivos),
      accion: "Revisar servicios",
      destino: { tab: "ubicacion", abrirServicios: true },
    },
    {
      id: "veterinarios",
      label: "Cargar veterinarios",
      hecha: Boolean(estado?.veterinarios),
      accion: "Cargar veterinarios",
      destino: { tab: "vets", abrirNuevoVet: true },
    },
  ];
}

export function tareasSetupTutor(tutor, { registroPendiente = false } = {}) {
  const perfilOk = faltantesPerfilTutor(tutor).length === 0;
  const tareas = [
    {
      id: "perfil",
      label: "Completar perfil de tutor",
      hecha: perfilOk,
      accion: "Completar perfil",
      destino: { tab: "perfil", editarPerfil: true },
    },
  ];
  if (registroPendiente) {
    tareas.push({
      id: "legal",
      label: "Aceptar Términos y Privacidad",
      hecha: false,
      accion: "Completar registro",
      destino: { tab: "perfil", legal: true },
    });
  }
  return tareas;
}

export function tareasPendientes(tareas) {
  return (tareas || []).filter((t) => !t.hecha);
}
