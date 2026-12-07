/** Pedidos de estudio en historia clínica (uno o varios textos). */

export function emptyPedidoEstudioItem() {
  return { texto: "", incluir_diagnostico: true };
}

/**
 * Lee pedidos desde los campos de la consulta (compatible con texto plano legacy).
 * @returns {{ texto: string, incluir_diagnostico: boolean }[]}
 */
export function parsePedidosEstudio(consultaOrPayload) {
  const raw = consultaOrPayload?.pedido_estudio_texto;
  const flag = Boolean(consultaOrPayload?.agregar_pedido_estudio);
  const incluirLegacy = Boolean(consultaOrPayload?.incluir_diagnostico_pedido_estudio);

  if (!flag && !String(raw || "").trim()) return [];

  const text = String(raw || "").trim();
  if (!text) return flag ? [emptyPedidoEstudioItem()] : [];

  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) {
        const items = parsed
          .map((row) => ({
            texto: String(row?.texto ?? row?.t ?? "").trim(),
            incluir_diagnostico: Boolean(
              row?.incluir_diagnostico ?? row?.d ?? incluirLegacy,
            ),
          }))
          .filter((row) => row.texto);
        if (items.length) return items;
      }
    } catch {
      /* texto plano */
    }
  }

  return [{ texto: text, incluir_diagnostico: incluirLegacy }];
}

/** Serializa items al payload de clinica_consultas. */
export function serializePedidosEstudio(items) {
  const clean = (items || [])
    .map((row) => ({
      texto: String(row?.texto || "").trim(),
      incluir_diagnostico: Boolean(row?.incluir_diagnostico),
    }))
    .filter((row) => row.texto);

  if (!clean.length) {
    return {
      agregar_pedido_estudio: false,
      pedido_estudio_texto: null,
      incluir_diagnostico_pedido_estudio: false,
    };
  }

  if (clean.length === 1) {
    return {
      agregar_pedido_estudio: true,
      pedido_estudio_texto: clean[0].texto,
      incluir_diagnostico_pedido_estudio: clean[0].incluir_diagnostico,
    };
  }

  return {
    agregar_pedido_estudio: true,
    pedido_estudio_texto: JSON.stringify(clean),
    incluir_diagnostico_pedido_estudio: clean.some((row) => row.incluir_diagnostico),
  };
}
