import {
  buscarCoincidenciaTutorAlta,
  mensajeCoincidenciaTutorAlta,
} from "@/lib/chapitas/clinicaOps";
import { confirmAccion } from "@/lib/confirmAction";

/**
 * Antes de crear un tutor/cliente: avisa si ya existe email, teléfono o DNI
 * en la clínica o en Aguará. Devuelve false si el usuario cancela.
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
  if (!coincidencia?.encontrado) return true;
  return confirmAccion(mensajeCoincidenciaTutorAlta(coincidencia));
}
