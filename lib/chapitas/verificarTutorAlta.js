import {
  buscarCoincidenciaTutorAlta,
  mensajeCoincidenciaTutorAlta,
} from "@/lib/chapitas/clinicaOps";
import { confirmAccion } from "@/lib/confirmAction";

/**
 * Antes de crear un tutor/cliente: avisa si ya existe email, teléfono o DNI
 * en la clínica o en Aguará.
 *
 * @returns {Promise<false|{ ok: true, coincidencia: object|null }>}
 *   false si el usuario cancela; objeto truthy si puede continuar
 *   (incluye la coincidencia hallada para reutilizar en crearCliente).
 */
export async function verificarTutorAntesDeCrear(
  clinicaId,
  { email, telefono, telefono_secundario, telefonoSecundario, dni, excludeId, excludeTutorId } = {},
) {
  const coincidencia = await buscarCoincidenciaTutorAlta(clinicaId, {
    email,
    telefono,
    telefono_secundario,
    telefonoSecundario,
    dni,
    excludeId,
    excludeTutorId,
  });
  if (!coincidencia?.encontrado) {
    return { ok: true, coincidencia: null };
  }
  if (!(await confirmAccion(mensajeCoincidenciaTutorAlta(coincidencia)))) {
    return false;
  }
  return { ok: true, coincidencia };
}
