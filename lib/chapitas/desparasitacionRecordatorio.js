import {
  actualizarRecordatorio,
  crearRecordatorio,
  listarRecordatoriosPaciente,
} from "@/lib/chapitas/clinicaOps";
import {
  etiquetaTipoDesparasitacion,
  tipoDeDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import {
  actualizarRecordatorioTutor,
  crearRecordatorioTutor,
  listarRecordatoriosTutor,
} from "@/lib/chapitas/tutorPortal";

/** Marcador en detalle para upsert del aviso de desparasitación. */
export function tagDesparasitacion(tipoOProducto) {
  const tipo =
    tipoDeDesparasitacion({ tipo: tipoOProducto, producto: tipoOProducto }) ||
    String(tipoOProducto || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-") ||
    "otro";
  return `[desparas:${tipo}]`;
}

function detalleConTag(texto, tag) {
  const base = String(texto || "").trim();
  return base.includes(tag) ? base : `${base}${base ? " " : ""}${tag}`.trim();
}

function findByTag(lista, tag) {
  return (lista || []).find(
    (r) => r?.activo !== false && String(r.detalle || "").includes(tag),
  );
}

function tituloDesparasitacion(row) {
  const tipo = tipoDeDesparasitacion(row);
  const label = etiquetaTipoDesparasitacion(tipo) || row?.producto || "Desparasitación";
  return `Desparasitación: ${label}`;
}

/**
 * Crea o actualiza el recordatorio de próxima desparasitación (aviso 7 días vía cron).
 * tipo SQL: "otro" (CHECK actual no incluye desparasitacion).
 */
export async function sincronizarRecordatorioDesparasitacion({
  origen, // 'clinica' | 'tutor'
  clinicaId = null,
  tutorId = null,
  pacienteId = null,
  clienteId = null,
  mascotaId = null,
  desparasitacion,
  proximaFecha,
}) {
  const fecha = String(proximaFecha || "").slice(0, 10);
  if (!fecha || !desparasitacion) return { ok: false };

  const tag = tagDesparasitacion(
    desparasitacion.tipo || desparasitacion.producto || "otro",
  );
  const titulo = tituloDesparasitacion(desparasitacion);
  const detalle = detalleConTag(
    "Próxima desparasitación. Aviso 7 días antes.",
    tag,
  );

  if (origen === "clinica") {
    if (!clinicaId || !pacienteId) return { ok: false };
    const existentes = await listarRecordatoriosPaciente(pacienteId);
    const found = findByTag(existentes, tag);
    if (found) {
      await actualizarRecordatorio(found.id, {
        tipo: "otro",
        titulo,
        detalle,
        fecha_proxima: fecha,
        activo: true,
        de_por_vida: false,
      });
      return { ok: true, id: found.id };
    }
    const creado = await crearRecordatorio(clinicaId, {
      paciente_id: pacienteId,
      cliente_id: clienteId || null,
      tipo: "otro",
      titulo,
      detalle,
      fecha_proxima: fecha,
    });
    return { ok: true, id: creado?.id };
  }

  if (origen === "tutor") {
    if (!tutorId || (!mascotaId && !pacienteId)) return { ok: false };
    const existentes = await listarRecordatoriosTutor(tutorId);
    const scoped = (existentes || []).filter(
      (r) =>
        (mascotaId && String(r.mascota_id) === String(mascotaId)) ||
        (pacienteId && String(r.paciente_id) === String(pacienteId)) ||
        String(r.detalle || "").includes("[desparas:"),
    );
    const found = findByTag(scoped, tag);
    if (found) {
      await actualizarRecordatorioTutor(tutorId, found.id, {
        tipo: "otro",
        titulo,
        detalle,
        fecha_proxima: fecha,
        activo: true,
        de_por_vida: false,
        mascota_id: mascotaId || found.mascota_id || null,
        paciente_id: pacienteId || found.paciente_id || null,
      });
      return { ok: true, id: found.id };
    }
    const creado = await crearRecordatorioTutor(tutorId, {
      mascota_id: mascotaId || null,
      paciente_id: pacienteId || null,
      tipo: "otro",
      titulo,
      detalle,
      fecha_proxima: fecha,
    });
    return { ok: true, id: creado?.id };
  }

  return { ok: false };
}
