import { requestConfirm } from './confirmBus';

/**
 * Confirmaciones estándar para guardar / eliminar en toda la app.
 * Usan un modal propio (async). Siempre: `if (!(await confirmEliminar(...))) return;`
 */

export async function confirmEliminar(detalle) {
  const message = detalle
    ? `¿Eliminar ${detalle}? Esta acción no se puede deshacer.`
    : '¿Eliminar este elemento? Esta acción no se puede deshacer.';
  return requestConfirm({
    title: 'Eliminar',
    message,
    confirmLabel: 'Eliminar',
    cancelLabel: 'Cancelar',
    danger: true,
  });
}

export async function confirmGuardar(detalle) {
  const message = detalle ? `¿Guardar ${detalle}?` : '¿Guardar los cambios?';
  return requestConfirm({
    title: 'Guardar',
    message,
    confirmLabel: 'Guardar',
    cancelLabel: 'Cancelar',
    danger: false,
  });
}

export async function confirmAccion(mensaje) {
  return requestConfirm({
    title: 'Confirmar',
    message: mensaje || '¿Confirmar esta acción?',
    confirmLabel: 'Confirmar',
    cancelLabel: 'Cancelar',
    danger: false,
  });
}

export async function confirmAprobarClinica(nombre) {
  const label = nombre ? `“${nombre}”` : 'esta clínica';
  return requestConfirm({
    title: 'Aprobar clínica',
    message: `¿Aprobar ${label}? Quedará activa con un mes de acceso incluido.`,
    confirmLabel: 'Aprobar',
    cancelLabel: 'Cancelar',
    danger: false,
  });
}

export async function confirmRechazarClinica(nombre) {
  const label = nombre ? `“${nombre}”` : 'esta clínica';
  return requestConfirm({
    title: 'Rechazar solicitud',
    message: `¿Rechazar la solicitud de ${label}? Esta acción no se puede deshacer.`,
    confirmLabel: 'Rechazar',
    cancelLabel: 'Cancelar',
    danger: true,
  });
}
