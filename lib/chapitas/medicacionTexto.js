/**
 * Quita de las observaciones las líneas «Medicación: …» que repiten el campo Medicación.
 * Solo coincidencias exactas: si el texto dice otra cosa, se conserva.
 * Sin medicación en el campo no se quita nada (puede ser la única copia del dato).
 */
export function quitarMedicacionRepetida(texto, medicacion) {
  const base = String(texto || "").replace(/\r\n/g, "\n");
  const med = String(medicacion || "").replace(/\r\n/g, "\n").trim();
  if (!med) return base.trim();
  const escapada = med.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const repetida = new RegExp(`^[ \\t]*Medicaci[oó]n:[ \\t]*${escapada}[ \\t]*(?:\\n|$)`, "gim");
  return base.replace(repetida, "").trim();
}
