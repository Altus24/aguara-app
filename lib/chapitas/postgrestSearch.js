/**
 * Helpers para filtros PostgREST `.or(...ilike...)`.
 * Sin comillas, un email como `a@b.com` se rompe: el `.` parte el valor del filtro.
 */

/** Quita comodines LIKE y comillas; conserva `@` y `.` del email. */
export function sanitizeSearchTerm(q) {
  return String(q || "")
    .trim()
    .replace(/[%_]/g, " ")
    .replace(/["\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Para comparar un valor exacto con `ilike`: sin esto, `_` y `%` actúan como comodines. */
export function escapeLike(value) {
  return String(value || "").replace(/[\\%_]/g, "\\$&");
}

/**
 * Arma `col.ilike."%term%",col2.ilike."%term%"` para `.or(...)`.
 * @param {string[]} columns
 * @param {string} term
 * @returns {string|null}
 */
export function orIlike(columns, term) {
  const t = sanitizeSearchTerm(term);
  if (!t || !columns?.length) return null;
  const pattern = `"%${t}%"`;
  return columns.map((col) => `${col}.ilike.${pattern}`).join(",");
}
