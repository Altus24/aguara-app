import { formatHcMedicacionDisplay } from "@/lib/chapitas/hcMedicacion";
import { slugNombreArchivo } from "@/lib/chapitas/downloadFile";
import { formatDate, formatDateTime } from "@/lib/dateFormat";

async function loadJsPDF() {
  const mod = await import("jspdf");
  return mod.jsPDF || mod.default?.jsPDF || mod.default;
}

function texto(value) {
  const s = String(value ?? "").trim();
  return s || "—";
}

function nombreVet(consulta) {
  const desdeRelacion = consulta?.clinica_veterinarios?.nombre?.trim();
  if (desdeRelacion) return desdeRelacion;
  const firmado = String(consulta?.firmado_por || "").trim();
  if (!firmado) return "—";
  return firmado.replace(/\s*·\s*Mat\.\s*.+$/i, "").trim() || "—";
}

function nombreMascotaConsulta(consulta, mascotaNombre) {
  return (
    consulta?.mascota_nombre ||
    consulta?.clinica_pacientes?.nombre ||
    mascotaNombre ||
    "—"
  );
}

function lineasConsulta(consulta, mascotaNombre) {
  const medicacion = formatHcMedicacionDisplay(consulta?.medicacion) || consulta?.medicacion;
  const vitales = [
    consulta?.peso != null && consulta.peso !== "" ? `Peso ${consulta.peso} kg` : null,
    consulta?.temperatura != null && consulta.temperatura !== ""
      ? `Temp. ${consulta.temperatura} °C`
      : null,
    consulta?.tllc != null && String(consulta.tllc).trim()
      ? `TLLC ${consulta.tllc}`
      : null,
    consulta?.fc != null ? `FC ${consulta.fc} lpm` : null,
    consulta?.fr != null ? `FR ${consulta.fr} rpm` : null,
  ].filter(Boolean);

  return [
    ["Fecha", formatDateTime(consulta?.fecha)],
    ["Mascota", nombreMascotaConsulta(consulta, mascotaNombre)],
    ["Clínica", consulta?.clinicas?.nombre || "—"],
    ["Veterinario", nombreVet(consulta)],
    ["Estado", consulta?.cerrada ? "Firmada" : "Abierta / borrador"],
    ["Motivo", texto(consulta?.motivo)],
    ["Anamnesis", texto(consulta?.anamnesis)],
    ["Examen físico", texto(consulta?.examen_fisico)],
    ["Diagnóstico", texto(consulta?.diagnostico)],
    ["Tratamiento", texto(consulta?.tratamiento)],
    ["Medicación", texto(medicacion)],
    ["Parámetros", vitales.length ? vitales.join(" · ") : "—"],
    ["Observaciones", texto(consulta?.observaciones)],
    ["Firmado por", texto(consulta?.firmado_por)],
  ];
}

function fechaCorta(value) {
  if (!value) return "—";
  return formatDate(value) || "—";
}

/**
 * Genera y descarga un PDF con las historias clínicas de una mascota.
 * Si se pasan vacunas, desparasitaciones o archivos, también se incluyen.
 * @param {{
 *   mascotaNombre?: string,
 *   consultas?: object[],
 *   vacunas?: object[],
 *   desparasitaciones?: object[],
 *   archivos?: object[],
 *   tutorNombre?: string,
 *   filename?: string,
 * }} opts
 */
export async function descargarHistorialConsultasPdf({
  mascotaNombre = "Mascota",
  consultas = [],
  vacunas,
  desparasitaciones,
  archivos,
  tutorNombre = "",
  filename,
} = {}) {
  const rows = [...(consultas || [])].sort((a, b) => {
    const da = a?.fecha ? new Date(a.fecha).getTime() : 0;
    const db = b?.fecha ? new Date(b.fecha).getTime() : 0;
    return db - da;
  });
  const incluirExtras =
    Array.isArray(vacunas) || Array.isArray(desparasitaciones) || Array.isArray(archivos);
  if (!rows.length && !incluirExtras) {
    throw new Error("No hay historias clínicas para descargar.");
  }

  const jsPDF = await loadJsPDF();
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const marginX = 16;
  const marginTop = 16;
  const marginBottom = 16;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const maxW = pageW - marginX * 2;
  let y = marginTop;

  const ensureSpace = (neededMm) => {
    if (y + neededMm <= pageH - marginBottom) return;
    doc.addPage();
    y = marginTop;
  };

  const writeWrapped = (str, { fontSize = 10, fontStyle = "normal", color = [30, 30, 30] } = {}) => {
    doc.setFont("helvetica", fontStyle);
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    const lines = doc.splitTextToSize(String(str || ""), maxW);
    for (const line of lines) {
      ensureSpace(fontSize * 0.45 + 1.2);
      doc.text(line, marginX, y);
      y += fontSize * 0.4 + 1;
    }
  };

  const writeSectionTitle = (title) => {
    y += 4;
    ensureSpace(12);
    writeWrapped(title, {
      fontSize: 12,
      fontStyle: "bold",
      color: [15, 23, 42],
    });
    y += 2;
  };

  // Portada / encabezado
  writeWrapped("Historial clínico — Aguará", {
    fontSize: 16,
    fontStyle: "bold",
    color: [242, 100, 25],
  });
  y += 2;
  writeWrapped(mascotaNombre || "Mascota", { fontSize: 13, fontStyle: "bold" });
  if (tutorNombre) {
    writeWrapped(`Tutor: ${tutorNombre}`, { fontSize: 10, color: [80, 80, 80] });
  }
  writeWrapped(`Generado: ${formatDateTime(new Date())}`, {
    fontSize: 9,
    color: [120, 120, 120],
  });
  writeWrapped(`${rows.length} consulta${rows.length === 1 ? "" : "s"}`, {
    fontSize: 9,
    color: [120, 120, 120],
  });
  y += 4;
  doc.setDrawColor(230, 230, 230);
  doc.line(marginX, y, pageW - marginX, y);
  y += 6;

  if (!rows.length) {
    writeWrapped("Sin consultas.", { fontSize: 10, color: [80, 80, 80] });
  }

  rows.forEach((consulta, idx) => {
    ensureSpace(18);
    writeWrapped(`Consulta ${idx + 1}`, {
      fontSize: 12,
      fontStyle: "bold",
      color: [15, 23, 42],
    });
    y += 1;

    for (const [label, value] of lineasConsulta(consulta, mascotaNombre)) {
      ensureSpace(10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(100, 100, 100);
      doc.text(label, marginX, y);
      y += 4;
      writeWrapped(value, { fontSize: 10, fontStyle: "normal", color: [30, 30, 30] });
      y += 1.5;
    }

    if (idx < rows.length - 1) {
      y += 2;
      ensureSpace(6);
      doc.setDrawColor(230, 230, 230);
      doc.line(marginX, y, pageW - marginX, y);
      y += 6;
    }
  });

  if (Array.isArray(vacunas)) {
    writeSectionTitle("Vacunas");
    if (!vacunas.length) {
      writeWrapped("Sin vacunas.", { fontSize: 10, color: [80, 80, 80] });
    } else {
      for (const v of vacunas) {
        const mascota = nombreMascotaConsulta(v, mascotaNombre);
        const proxima = v.proxima_fecha ? ` · próxima ${fechaCorta(v.proxima_fecha)}` : "";
        const origen = v.origen === "tutor" ? " · cargada por el tutor" : "";
        writeWrapped(
          `${mascota} · ${texto(v.nombre)} · ${fechaCorta(v.fecha)}${proxima}${origen}`,
        );
      }
    }
  }

  if (Array.isArray(desparasitaciones)) {
    writeSectionTitle("Desparasitaciones");
    if (!desparasitaciones.length) {
      writeWrapped("Sin registros.", { fontSize: 10, color: [80, 80, 80] });
    } else {
      for (const d of desparasitaciones) {
        const mascota = nombreMascotaConsulta(d, mascotaNombre);
        const proxima = d.proxima_fecha ? ` · próxima ${fechaCorta(d.proxima_fecha)}` : "";
        writeWrapped(
          `${mascota} · ${texto(d.producto)} · ${fechaCorta(d.fecha)}${proxima}`,
        );
      }
    }
  }

  if (Array.isArray(archivos)) {
    writeSectionTitle("Archivos");
    if (!archivos.length) {
      writeWrapped("Sin archivos.", { fontSize: 10, color: [80, 80, 80] });
    } else {
      for (const a of archivos) {
        const mascota = nombreMascotaConsulta(a, mascotaNombre);
        writeWrapped(
          `${texto(a.nombre)} (${texto(a.tipo)}) · ${mascota} · ${formatDateTime(a.creado_en)}`,
        );
      }
    }
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p += 1) {
    doc.setPage(p);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(150, 150, 150);
    doc.text(`Aguará · ${p}/${pages}`, pageW / 2, pageH - 8, { align: "center" });
  }

  const name =
    filename ||
    `historial-clinico-${slugNombreArchivo(mascotaNombre)}-${formatDate(new Date()).replace(/\//g, "-")}.pdf`;
  doc.save(name);
  return name;
}

/**
 * Descarga una sola historia clínica en PDF.
 * @param {{
 *   consulta: object,
 *   mascotaNombre?: string,
 *   tutorNombre?: string,
 *   filename?: string,
 * }} opts
 */
export async function descargarConsultaHcPdf({
  consulta,
  mascotaNombre,
  tutorNombre = "",
  filename,
} = {}) {
  if (!consulta) {
    throw new Error("No hay historia clínica para descargar.");
  }
  const nombre =
    mascotaNombre ||
    consulta.mascota_nombre ||
    consulta.clinica_pacientes?.nombre ||
    "Mascota";
  const fecha = String(consulta.fecha || "").slice(0, 10) || formatDate(new Date()).replace(/\//g, "-");
  return descargarHistorialConsultasPdf({
    mascotaNombre: nombre,
    tutorNombre,
    consultas: [consulta],
    filename:
      filename ||
      `historia-clinica-${slugNombreArchivo(nombre)}-${fecha}.pdf`,
  });
}
