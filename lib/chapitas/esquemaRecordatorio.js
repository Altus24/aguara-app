import {
  actualizarRecordatorio,
  crearRecordatorio,
  listarRecordatoriosPaciente,
} from "@/lib/chapitas/clinicaOps";
import {
  cascadaFechasSerie,
  proximaFechaDesdeMeses,
} from "@/lib/chapitas/esquemaVacunacion";
import {
  actualizarRecordatorioTutor,
  crearRecordatorioTutor,
  listarRecordatoriosTutor,
} from "@/lib/chapitas/tutorPortal";

/** Marcador en detalle para upsert/desactivar recordatorios del esquema. */
export function tagEsquemaDosis(itemId) {
  return `[esquema:${String(itemId || "").trim()}]`;
}

export function tagEsquemaRefuerzoAdulto(especieKey = "serie") {
  return `[esquema:refuerzo-adulto:${especieKey}]`;
}

function detalleConTag(texto, tag) {
  const base = String(texto || "").trim();
  return base.includes(tag) ? base : `${base}${base ? " " : ""}${tag}`.trim();
}

function findByTag(lista, tag) {
  return (lista || []).find(
    (r) =>
      r?.activo !== false &&
      String(r.detalle || "").includes(tag),
  );
}

/**
 * Próxima dosis pendiente tras `fromIndex` (fecha según intervalos).
 * @returns {{ item: object, fecha: string, index: number }|null}
 */
export function siguienteDosisEsquema(serieItems, fromIndex, fechaBase) {
  const serie = (serieItems || []).filter((it) => it.grupo === "serie" || !it.grupo);
  const i = Number(fromIndex);
  if (!Number.isFinite(i) || i < 0 || i >= serie.length - 1) return null;
  const steps = cascadaFechasSerie(serie, i, fechaBase);
  const step = steps[0];
  if (!step?.fecha || !step?.item) return null;
  // Si ya está colocada, no crear recordatorio de esa dosis.
  if (step.item.colocada) return null;
  return { item: step.item, fecha: step.fecha, index: i + 1 };
}

async function upsertClinica({
  clinicaId,
  pacienteId,
  clienteId,
  tag,
  titulo,
  detalle,
  fecha,
  existentes,
}) {
  const found = findByTag(existentes, tag);
  const det = detalleConTag(detalle, tag);
  if (found) {
    return actualizarRecordatorio(found.id, {
      tipo: "vacuna",
      titulo,
      detalle: det,
      fecha_proxima: fecha,
      activo: true,
      de_por_vida: false,
    });
  }
  return crearRecordatorio(clinicaId, {
    paciente_id: pacienteId,
    cliente_id: clienteId || null,
    tipo: "vacuna",
    titulo,
    detalle: det,
    fecha_proxima: fecha,
  });
}

async function upsertTutor({
  tutorId,
  mascotaId,
  pacienteId,
  tag,
  titulo,
  detalle,
  fecha,
  existentes,
}) {
  const found = findByTag(existentes, tag);
  const det = detalleConTag(detalle, tag);
  if (found) {
    return actualizarRecordatorioTutor(tutorId, found.id, {
      tipo: "vacuna",
      titulo,
      detalle: det,
      fecha_proxima: fecha,
      activo: true,
      de_por_vida: false,
      mascota_id: mascotaId || found.mascota_id || null,
      paciente_id: pacienteId || found.paciente_id || null,
    });
  }
  return crearRecordatorioTutor(tutorId, {
    mascota_id: mascotaId || null,
    paciente_id: pacienteId || null,
    tipo: "vacuna",
    titulo,
    detalle: det,
    fecha_proxima: fecha,
  });
}

async function desactivarPorTagClinica(existentes, tag) {
  const found = findByTag(existentes, tag);
  if (!found) return null;
  return actualizarRecordatorio(found.id, { activo: false });
}

async function desactivarPorTagTutor(tutorId, existentes, tag) {
  const found = findByTag(existentes, tag);
  if (!found) return null;
  return actualizarRecordatorioTutor(tutorId, found.id, { activo: false });
}

/**
 * Tras registrar/editar una dosis de la serie: desactiva el aviso de esa dosis
 * y crea/actualiza el de la siguiente pendiente (aviso 7 días vía cron).
 * En la última dosis, programa el refuerzo anual.
 */
export async function sincronizarRecordatorioTrasDosisSerie({
  origen, // 'clinica' | 'tutor'
  clinicaId = null,
  tutorId = null,
  pacienteId = null,
  clienteId = null,
  mascotaId = null,
  serieItems = [],
  fromIndex,
  fechaBase,
}) {
  const serie = (serieItems || []).filter((it) => it.grupo === "serie" || !it.grupo);
  const i = Number(fromIndex);
  if (!Number.isFinite(i) || i < 0 || i >= serie.length) return { ok: false };

  const fecha = String(fechaBase || "").slice(0, 10);
  if (!fecha) return { ok: false };

  const itemActual = serie[i];
  const tagActual = tagEsquemaDosis(itemActual.id);
  const tagAdulto = tagEsquemaRefuerzoAdulto("serie");
  const esUltima = i === serie.length - 1;

  if (origen === "clinica") {
    if (!clinicaId || !pacienteId) return { ok: false };
    const existentes = await listarRecordatoriosPaciente(pacienteId);
    await desactivarPorTagClinica(existentes, tagActual);

    if (!esUltima) {
      const next = siguienteDosisEsquema(serie, i, fecha);
      if (!next) return { ok: true, next: null };
      const tagNext = tagEsquemaDosis(next.item.id);
      await upsertClinica({
        clinicaId,
        pacienteId,
        clienteId,
        tag: tagNext,
        titulo: `Vacuna pendiente: ${next.item.nombre}`,
        detalle: "Próxima dosis del esquema. Aviso 7 días antes.",
        fecha: next.fecha,
        existentes,
      });
      await desactivarPorTagClinica(existentes, tagAdulto);
      return { ok: true, next };
    }

    const fechaAdulto = proximaFechaDesdeMeses(
      fecha,
      Number(itemActual.frecuencia_meses) || 12,
    );
    if (fechaAdulto) {
      await upsertClinica({
        clinicaId,
        pacienteId,
        clienteId,
        tag: tagAdulto,
        titulo: `Refuerzo anual: ${itemActual.nombre}`,
        detalle: "Refuerzo post serie de cachorro/gatito. Aviso 7 días antes.",
        fecha: fechaAdulto,
        existentes,
      });
    }
    return { ok: true, next: null, refuerzoAdulto: fechaAdulto };
  }

  if (origen === "tutor") {
    if (!tutorId || (!mascotaId && !pacienteId)) return { ok: false };
    const existentes = await listarRecordatoriosTutor(tutorId);
    const delScope = (lista) =>
      (lista || []).filter(
        (r) =>
          (mascotaId && String(r.mascota_id) === String(mascotaId)) ||
          (pacienteId && String(r.paciente_id) === String(pacienteId)) ||
          String(r.detalle || "").includes("[esquema:"),
      );
    const scoped = delScope(existentes);
    await desactivarPorTagTutor(tutorId, scoped, tagActual);

    if (!esUltima) {
      const next = siguienteDosisEsquema(serie, i, fecha);
      if (!next) return { ok: true, next: null };
      const tagNext = tagEsquemaDosis(next.item.id);
      await upsertTutor({
        tutorId,
        mascotaId,
        pacienteId,
        tag: tagNext,
        titulo: `Vacuna pendiente: ${next.item.nombre}`,
        detalle: "Próxima dosis del esquema. Aviso 7 días antes.",
        fecha: next.fecha,
        existentes: scoped,
      });
      await desactivarPorTagTutor(tutorId, scoped, tagAdulto);
      return { ok: true, next };
    }

    const fechaAdulto = proximaFechaDesdeMeses(
      fecha,
      Number(itemActual.frecuencia_meses) || 12,
    );
    if (fechaAdulto) {
      await upsertTutor({
        tutorId,
        mascotaId,
        pacienteId,
        tag: tagAdulto,
        titulo: `Refuerzo anual: ${itemActual.nombre}`,
        detalle: "Refuerzo post serie de cachorro/gatito. Aviso 7 días antes.",
        fecha: fechaAdulto,
        existentes: scoped,
      });
    }
    return { ok: true, next: null, refuerzoAdulto: fechaAdulto };
  }

  return { ok: false };
}

/**
 * Al eliminar una dosis colocada: quita su recordatorio asociado y el de la siguiente
 * generado desde ella; si queda una dosis previa colocada, regenera el aviso.
 */
export async function sincronizarRecordatorioTrasEliminarDosis({
  origen,
  clinicaId = null,
  tutorId = null,
  pacienteId = null,
  clienteId = null,
  mascotaId = null,
  serieItems = [],
  deletedItemId,
}) {
  const serie = (serieItems || []).filter((it) => it.grupo === "serie" || !it.grupo);
  const idx = serie.findIndex((it) => String(it.id) === String(deletedItemId));
  if (idx < 0) return { ok: false };

  const tag = tagEsquemaDosis(deletedItemId);
  const tagAdulto = tagEsquemaRefuerzoAdulto("serie");
  const nextItem = serie[idx + 1];
  const tagNext = nextItem ? tagEsquemaDosis(nextItem.id) : null;

  if (origen === "clinica" && clinicaId && pacienteId) {
    const existentes = await listarRecordatoriosPaciente(pacienteId);
    await desactivarPorTagClinica(existentes, tag);
    if (tagNext) await desactivarPorTagClinica(existentes, tagNext);
    await desactivarPorTagClinica(existentes, tagAdulto);

    // Regenerar desde la última dosis previa aún colocada.
    for (let p = idx - 1; p >= 0; p -= 1) {
      if (!serie[p]?.colocada || !serie[p]?.ultima?.fecha) continue;
      return sincronizarRecordatorioTrasDosisSerie({
        origen: "clinica",
        clinicaId,
        pacienteId,
        clienteId,
        serieItems: serie,
        fromIndex: p,
        fechaBase: serie[p].ultima.fecha,
      });
    }
    return { ok: true };
  }

  if (origen === "tutor" && tutorId) {
    const existentes = await listarRecordatoriosTutor(tutorId);
    const scoped = (existentes || []).filter(
      (r) =>
        (mascotaId && String(r.mascota_id) === String(mascotaId)) ||
        (pacienteId && String(r.paciente_id) === String(pacienteId)) ||
        String(r.detalle || "").includes("[esquema:"),
    );
    await desactivarPorTagTutor(tutorId, scoped, tag);
    if (tagNext) await desactivarPorTagTutor(tutorId, scoped, tagNext);
    await desactivarPorTagTutor(tutorId, scoped, tagAdulto);

    for (let p = idx - 1; p >= 0; p -= 1) {
      if (!serie[p]?.colocada || !serie[p]?.ultima?.fecha) continue;
      return sincronizarRecordatorioTrasDosisSerie({
        origen: "tutor",
        tutorId,
        mascotaId,
        pacienteId,
        serieItems: serie,
        fromIndex: p,
        fechaBase: serie[p].ultima.fecha,
      });
    }
    return { ok: true };
  }

  return { ok: false };
}
