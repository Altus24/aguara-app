/** Descarga un Blob/File en el navegador con el nombre indicado. */
export function descargarBlobLocal(blob, filename) {
  if (!blob) throw new Error("No hay archivo para descargar.");
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "archivo";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/**
 * Fuerza descarga de una URL remota (p. ej. receta/pedido en Storage).
 * El atributo `download` del <a> suele ignorarse en orígenes cruzados.
 */
export async function descargarUrlComoArchivo(url, filename = "archivo") {
  if (!url) throw new Error("No hay archivo para descargar.");
  const res = await fetch(url, { mode: "cors", credentials: "omit" });
  if (!res.ok) {
    throw new Error(`No se pudo descargar el archivo (${res.status}).`);
  }
  const blob = await res.blob();
  const name =
    String(filename || "").trim() ||
    String(url).split("?")[0].split("/").pop() ||
    "archivo";
  descargarBlobLocal(blob, name);
}

export function slugNombreArchivo(nombre) {
  return (
    String(nombre || "archivo")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "archivo"
  );
}
