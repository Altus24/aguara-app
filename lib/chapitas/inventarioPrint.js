import { money } from "@/lib/chapitas/clinicaOps";
import { stockMinimoDe } from "@/lib/chapitas/clinicas";

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function formatFecha(iso) {
  if (!iso) return "—";
  const raw = String(iso).slice(0, 10);
  const [y, m, d] = raw.split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

/**
 * Abre una ventana de impresión del inventario filtrado por categorías.
 * @param {{
 *   clinicaNombre: string,
 *   categoriasSeleccionadas: Array<{id:string,nombre:string}>,
 *   productos: Array<object>,
 *   proveedoresById?: Map<string, {nombre?: string}>,
 * }} opts
 */
export function imprimirInventarioPorCategorias({
  clinicaNombre,
  categoriasSeleccionadas,
  productos,
  proveedoresById = new Map(),
}) {
  const cats = categoriasSeleccionadas || [];
  if (!cats.length) {
    throw new Error("Seleccioná al menos una categoría para descargar.");
  }

  const catIds = new Set(cats.map((c) => c.id));
  const catNombres = cats.map((c) => c.nombre).join(", ");
  const fecha = new Date().toLocaleString("es-AR", {
    dateStyle: "short",
    timeStyle: "short",
  });

  const rows = (productos || [])
    .filter((p) => p.categoria_id && catIds.has(p.categoria_id))
    .sort((a, b) => {
      const ca = cats.find((c) => c.id === a.categoria_id)?.nombre || "";
      const cb = cats.find((c) => c.id === b.categoria_id)?.nombre || "";
      const byCat = ca.localeCompare(cb, "es");
      if (byCat !== 0) return byCat;
      return String(a.nombre || "").localeCompare(String(b.nombre || ""), "es");
    });

  const byCat = cats.map((cat) => ({
    categoria: cat,
    items: rows.filter((p) => p.categoria_id === cat.id),
  }));

  const secciones = byCat
    .map(({ categoria, items }) => {
      const body =
        items.length === 0
          ? `<tr><td colspan="6" style="padding:10px;color:#666;">Sin ítems en esta categoría.</td></tr>`
          : items
              .map((p) => {
                const proveedor = p.proveedor_id
                  ? proveedoresById.get(p.proveedor_id)?.nombre || "—"
                  : "—";
                return `<tr>
                  <td>${escapeHtml(p.nombre)}</td>
                  <td>${escapeHtml(proveedor)}</td>
                  <td style="text-align:right;">${Number(p.stock) || 0} ${escapeHtml(p.unidad || "u")}</td>
                  <td style="text-align:right;">${stockMinimoDe(p)}</td>
                  <td>${escapeHtml(formatFecha(p.fecha_vencimiento))}</td>
                  <td style="text-align:right;">${p.precio != null ? escapeHtml(money(p.precio)) : "—"}</td>
                </tr>`;
              })
              .join("");

      return `
        <section style="margin-top:22px; page-break-inside: avoid;">
          <h2 style="margin:0 0 8px; font-size:15px; color:#111;">${escapeHtml(categoria.nombre)}</h2>
          <table>
            <thead>
              <tr>
                <th>Producto</th>
                <th>Proveedor</th>
                <th style="text-align:right;">Stock</th>
                <th style="text-align:right;">Mínimo</th>
                <th>Vencimiento</th>
                <th style="text-align:right;">Precio venta</th>
              </tr>
            </thead>
            <tbody>${body}</tbody>
          </table>
        </section>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Inventario — ${escapeHtml(clinicaNombre || "Clínica")}</title>
  <style>
    body { font-family: Arial, Helvetica, sans-serif; color: #111; margin: 24px; }
    h1 { margin: 0; font-size: 20px; }
    .meta { margin-top: 6px; color: #555; font-size: 12px; line-height: 1.5; }
    .cats { margin-top: 10px; padding: 10px 12px; background: #fff4eb; border: 1px solid #fbd5b5; border-radius: 8px; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e5e7eb; padding: 8px 6px; text-align: left; vertical-align: top; }
    th { background: #f8fafc; font-size: 11px; text-transform: uppercase; letter-spacing: .03em; color: #64748b; }
    @media print {
      body { margin: 12mm; }
      .cats { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
  </style>
</head>
<body>
  <header>
    <h1>Inventario — ${escapeHtml(clinicaNombre || "Clínica")}</h1>
    <div class="meta">
      Generado: ${escapeHtml(fecha)} · Aguará Clínica
    </div>
    <div class="cats">
      <strong>Categorías incluidas:</strong> ${escapeHtml(catNombres)}
    </div>
  </header>
  ${secciones}
  <script>
    window.onload = function () {
      window.focus();
      window.print();
    };
  </script>
</body>
</html>`;

  const win = window.open("", "_blank", "noopener,noreferrer,width=960,height=720");
  if (!win) {
    throw new Error("El navegador bloqueó la ventana de impresión. Permití pop-ups e intentá de nuevo.");
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}
