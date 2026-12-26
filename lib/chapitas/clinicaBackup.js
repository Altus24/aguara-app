import { descargarBlobLocal, slugNombreArchivo } from "@/lib/chapitas/downloadFile";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { formatDateTime } from "@/lib/dateFormat";

const PAGE_SIZE = 1000;
const FILE_CONCURRENCY = 4;
const CSV_CAMPOS_OMITIDOS = new Set(["firma_imagen"]);

const TABLAS = [
  { key: "clientes", table: "clinica_clientes", label: "tutores" },
  { key: "pacientes", table: "clinica_pacientes", label: "mascotas" },
  { key: "consultas", table: "clinica_consultas", label: "consultas" },
  { key: "vacunas", table: "clinica_vacunas", label: "vacunas" },
  { key: "desparasitaciones", table: "clinica_desparasitaciones", label: "desparasitaciones" },
  { key: "tratamientos", table: "clinica_tratamientos", label: "tratamientos" },
  { key: "recordatorios", table: "clinica_recordatorios", label: "recordatorios" },
  { key: "archivos", table: "clinica_archivos", label: "archivos" },
];

async function loadJSZip() {
  const mod = await import("jszip");
  return mod.default || mod;
}

function reportar(onProgress, payload) {
  if (typeof onProgress === "function") onProgress(payload);
}

function csvCelda(value) {
  if (value == null) return "";
  const raw = typeof value === "object" ? JSON.stringify(value) : String(value);
  if (/[",\n\r]/.test(raw)) return `"${raw.replace(/"/g, '""')}"`;
  return raw;
}

function filasACsv(rows) {
  const keys = [];
  const seen = new Set();
  for (const row of rows || []) {
    for (const key of Object.keys(row || {})) {
      if (CSV_CAMPOS_OMITIDOS.has(key) || seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
    }
  }
  const lineas = [keys.join(",")];
  for (const row of rows || []) {
    lineas.push(keys.map((key) => csvCelda(row?.[key])).join(","));
  }
  return `\uFEFF${lineas.join("\r\n")}\r\n`;
}

function extensionDesdeUrl(url, fallback = "bin") {
  const path = String(url || "")
    .split("?")[0]
    .split("#")[0];
  const match = /\.([a-z0-9]{1,8})$/i.exec(path);
  return match ? match[1].toLowerCase() : fallback;
}

function extensionDesdeMime(mime) {
  const tipo = String(mime || "").split(";")[0].trim().toLowerCase();
  const map = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "application/pdf": "pdf",
  };
  return map[tipo] || "";
}

function esUrlDescargable(url) {
  return /^https?:\/\//i.test(String(url || "").trim());
}

function baseArchivo(nombre, fallback) {
  return slugNombreArchivo(String(nombre || fallback).replace(/\.[a-z0-9]{1,8}$/i, ""));
}

async function mapPool(items, limit, worker) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return [];
  let index = 0;
  async function run() {
    while (index < list.length) {
      const current = index;
      index += 1;
      await worker(list[current], current);
    }
  }
  const workers = Array.from({ length: Math.min(limit, list.length) }, () => run());
  await Promise.all(workers);
}

async function listarTablaClinica(table, clinicaId) {
  const rows = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("clinica_id", clinicaId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) {
      throw new Error(`No se pudieron leer ${table}: ${error.message}`);
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

function recolectarArchivos({ pacientes, vacunas, archivos }) {
  const items = [];
  const usados = new Set();

  function agregar(url, carpeta, base) {
    if (!esUrlDescargable(url)) return;
    const key = `${carpeta}:${url}`;
    if (usados.has(key)) return;
    usados.add(key);
    items.push({ url: String(url).trim(), carpeta, base });
  }

  for (const paciente of pacientes || []) {
    const nombre = baseArchivo(paciente?.nombre, "mascota");
    agregar(paciente?.foto_url, "archivos/fotos", `${paciente?.id || "sin-id"}-${nombre}`);
  }

  for (const archivo of archivos || []) {
    const nombre = baseArchivo(archivo?.nombre, "archivo");
    agregar(archivo?.url, "archivos/hc", `${archivo?.id || "sin-id"}-${nombre}`);
  }

  for (const vacuna of vacunas || []) {
    const nombre = baseArchivo(vacuna?.nombre, "vacuna");
    agregar(
      vacuna?.imagen_url,
      "archivos/vacunas",
      `${vacuna?.id || "sin-id"}-${nombre}`,
    );
  }

  return items;
}

async function descargarArchivo(item) {
  const res = await fetch(item.url, { mode: "cors", credentials: "omit" });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}`);
  }
  const blob = await res.blob();
  const ext =
    extensionDesdeMime(blob.type) ||
    extensionDesdeUrl(item.url, blob.type?.startsWith("image/") ? "jpg" : "bin");
  const tieneExt = /\.[a-z0-9]{1,8}$/i.test(item.base);
  const nombre = tieneExt ? item.base : `${item.base}.${ext}`;
  return { path: `${item.carpeta}/${nombre}`, blob };
}

function fechaArchivo(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function textoLeeme({ clinica, generadoEn, conteos, archivosOk, archivosFaltantes }) {
  const nombre = clinica?.nombre?.trim() || "Clínica";
  return [
    "Backup de datos — Aguará",
    "",
    `Clínica: ${nombre}`,
    `Generado: ${formatDateTime(generadoEn)}`,
    "",
    "Este archivo es una copia local de los datos de esta veterinaria:",
    "tutores/clientes, mascotas/pacientes, historias clínicas y adjuntos.",
    "Incluye fichas inactivas o dadas de baja, notas internas y datos sensibles",
    "(DNI, teléfonos, historias clínicas).",
    "",
    "Guardalo en un lugar seguro. No lo compartas por canales públicos.",
    "No incluye historias de otras clínicas, aunque el tutor haya compartido la ficha.",
    "No reemplaza el respaldo de la plataforma Aguará.",
    "",
    "Contenido:",
    `- Tutores/clientes: ${conteos.clientes}`,
    `- Mascotas/pacientes: ${conteos.pacientes}`,
    `- Consultas: ${conteos.consultas}`,
    `- Vacunas: ${conteos.vacunas}`,
    `- Desparasitaciones: ${conteos.desparasitaciones}`,
    `- Tratamientos: ${conteos.tratamientos}`,
    `- Recordatorios: ${conteos.recordatorios}`,
    `- Adjuntos de HC (metadatos): ${conteos.archivos}`,
    `- Archivos descargados: ${archivosOk}`,
    `- Archivos no descargados: ${archivosFaltantes}`,
    "",
    "Las tablas están en CSV (Excel) y en datos.json.",
    "Las fotos, estudios y comprobantes están en la carpeta archivos/.",
    "",
  ].join("\r\n");
}

/**
 * Arma y descarga un ZIP con los datos locales de la clínica.
 * @param {{ id: string, nombre?: string }} clinica
 * @param {{ onProgress?: (info: { etapa: string, mensaje: string, actual?: number, total?: number }) => void }} [opts]
 */
export async function exportarBackupClinica(clinica, { onProgress } = {}) {
  const clinicaId = clinica?.id;
  if (!clinicaId) throw new Error("No hay una clínica seleccionada.");

  const generadoEn = new Date().toISOString();
  const datos = {};

  for (let i = 0; i < TABLAS.length; i += 1) {
    const item = TABLAS[i];
    reportar(onProgress, {
      etapa: "tablas",
      mensaje: `Leyendo ${item.label}…`,
      actual: i + 1,
      total: TABLAS.length,
    });
    datos[item.key] = await listarTablaClinica(item.table, clinicaId);
  }

  const archivos = recolectarArchivos({
    pacientes: datos.pacientes,
    vacunas: datos.vacunas,
    archivos: datos.archivos,
  });

  const JSZip = await loadJSZip();
  const zip = new JSZip();
  const faltantes = [];
  let archivosOk = 0;

  zip.file(
    "datos.json",
    JSON.stringify(
      {
        generado_en: generadoEn,
        clinica: { id: clinicaId, nombre: clinica?.nombre || "" },
        ...datos,
      },
      null,
      2,
    ),
  );
  for (const item of TABLAS) {
    zip.file(`tablas/${item.key}.csv`, filasACsv(datos[item.key]));
  }

  if (archivos.length) {
    let hechos = 0;
    await mapPool(archivos, FILE_CONCURRENCY, async (item) => {
      reportar(onProgress, {
        etapa: "archivos",
        mensaje: `Descargando archivos (${hechos + 1} de ${archivos.length})…`,
        actual: hechos,
        total: archivos.length,
      });
      try {
        const downloaded = await descargarArchivo(item);
        zip.file(downloaded.path, downloaded.blob);
        archivosOk += 1;
      } catch (err) {
        faltantes.push(
          `${item.carpeta} · ${item.url} · ${err instanceof Error ? err.message : "error"}`,
        );
      } finally {
        hechos += 1;
        reportar(onProgress, {
          etapa: "archivos",
          mensaje: `Descargando archivos (${hechos} de ${archivos.length})…`,
          actual: hechos,
          total: archivos.length,
        });
      }
    });
  }

  if (faltantes.length) {
    zip.file(
      "archivos_faltantes.txt",
      ["No se pudieron descargar estos archivos:", "", ...faltantes, ""].join("\r\n"),
    );
  }

  const conteos = {
    clientes: datos.clientes.length,
    pacientes: datos.pacientes.length,
    consultas: datos.consultas.length,
    vacunas: datos.vacunas.length,
    desparasitaciones: datos.desparasitaciones.length,
    tratamientos: datos.tratamientos.length,
    recordatorios: datos.recordatorios.length,
    archivos: datos.archivos.length,
  };

  zip.file(
    "LEEME.txt",
    textoLeeme({
      clinica,
      generadoEn,
      conteos,
      archivosOk,
      archivosFaltantes: faltantes.length,
    }),
  );

  reportar(onProgress, {
    etapa: "zip",
    mensaje: "Armando el archivo ZIP…",
  });

  const blob = await zip.generateAsync({ type: "blob" });
  const slug = slugNombreArchivo(clinica?.nombre || "clinica");
  const filename = `backup-aguara-${slug}-${fechaArchivo()}.zip`;
  descargarBlobLocal(blob, filename);

  return {
    filename,
    conteos,
    archivosOk,
    archivosFaltantes: faltantes.length,
  };
}

const INSERT_CHUNK = 40;

function mimeDesdeNombre(nombre, fallback = "application/octet-stream") {
  const ext = extensionDesdeUrl(nombre, "");
  const map = {
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",
    webp: "image/webp",
    gif: "image/gif",
    pdf: "application/pdf",
  };
  return map[ext] || fallback;
}

function filaPlana(row, clinicaId) {
  const out = {};
  for (const [key, value] of Object.entries(row || {})) {
    if (
      value &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      value.id &&
      value.clinica_id
    ) {
      continue;
    }
    out[key] = value;
  }
  out.clinica_id = clinicaId;
  return out;
}

async function listarIdsTabla(table, clinicaId) {
  const ids = new Set();
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await supabase
      .from(table)
      .select("id")
      .eq("clinica_id", clinicaId)
      .order("id", { ascending: true })
      .range(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`No se pudieron leer ${table}: ${error.message}`);
    const page = data ?? [];
    for (const row of page) ids.add(row.id);
    if (page.length < PAGE_SIZE) break;
  }
  return ids;
}

async function idsExistentes(table, ids) {
  const unique = [...new Set((ids || []).filter(Boolean))];
  const found = new Set();
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = unique.slice(i, i + 100);
    const { data, error } = await supabase.from(table).select("id").in("id", chunk);
    if (error) throw new Error(`No se pudieron validar ${table}: ${error.message}`);
    for (const row of data ?? []) found.add(row.id);
  }
  return found;
}

function faltantesDe(rows, existentes) {
  return (rows || []).filter((row) => row?.id && !existentes.has(row.id));
}

function contarFaltantes(datos, actuales) {
  const conteos = {};
  let total = 0;
  for (const item of TABLAS) {
    const n = faltantesDe(datos[item.key], actuales[item.key]).length;
    conteos[item.key] = n;
    total += n;
  }
  return { conteos, total };
}

async function cargarIdsActuales(clinicaId) {
  const actuales = {};
  for (const item of TABLAS) {
    actuales[item.key] = await listarIdsTabla(item.table, clinicaId);
  }
  return actuales;
}

/**
 * Abre un ZIP de backup Aguará y valida que sea de esta clínica.
 * @param {File|Blob} file
 * @param {string} clinicaId
 */
export async function leerBackupClinicaZip(file, clinicaId) {
  if (!file) throw new Error("Elegí un archivo ZIP de backup.");
  if (!clinicaId) throw new Error("No hay una clínica seleccionada.");

  const JSZip = await loadJSZip();
  let zip;
  try {
    zip = await JSZip.loadAsync(file);
  } catch {
    throw new Error("El archivo no es un ZIP válido.");
  }

  const jsonFile = zip.file("datos.json");
  if (!jsonFile) {
    throw new Error("El ZIP no tiene datos.json. Usá un backup descargado desde Aguará.");
  }

  let datos;
  try {
    datos = JSON.parse(await jsonFile.async("string"));
  } catch {
    throw new Error("No se pudo leer datos.json del backup.");
  }

  const backupClinicaId = datos?.clinica?.id;
  if (!backupClinicaId) {
    throw new Error("El backup no indica a qué clínica pertenece.");
  }
  if (backupClinicaId !== clinicaId) {
    throw new Error("Este backup es de otra clínica. Solo se pueden recuperar datos de esta veterinaria.");
  }

  for (const item of TABLAS) {
    if (!Array.isArray(datos[item.key])) datos[item.key] = [];
  }

  return { zip, datos };
}

/**
 * Cuenta qué registros del backup no están hoy en la clínica.
 */
export async function previsualizarBackupClinica(clinica, file) {
  const clinicaId = clinica?.id;
  const { datos } = await leerBackupClinicaZip(file, clinicaId);
  const actuales = await cargarIdsActuales(clinicaId);
  const { conteos, total } = contarFaltantes(datos, actuales);
  return {
    generadoEn: datos.generado_en || null,
    clinicaNombre: datos.clinica?.nombre || "",
    faltantes: conteos,
    totalFaltantes: total,
    enBackup: Object.fromEntries(TABLAS.map((item) => [item.key, datos[item.key].length])),
  };
}

async function insertarFilas(table, rows) {
  const insertados = [];
  const errores = [];
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    const chunk = rows.slice(i, i + INSERT_CHUNK);
    const { error } = await supabase.from(table).insert(chunk);
    if (!error) {
      insertados.push(...chunk);
      continue;
    }
    for (const row of chunk) {
      const one = await supabase.from(table).insert(row);
      if (one.error) {
        errores.push(`${table} ${row.id}: ${one.error.message}`);
      } else {
        insertados.push(row);
      }
    }
  }
  return { insertados, errores };
}

function archivoEnZip(zip, carpeta, id) {
  if (!id) return null;
  const prefix = `${carpeta}/${id}-`;
  const nombre = Object.keys(zip.files).find(
    (path) => path.startsWith(prefix) && !zip.files[path].dir,
  );
  return nombre ? { nombre, file: zip.file(nombre) } : null;
}

async function blobDeZip(entry) {
  if (!entry?.file) return null;
  const blob = await entry.file.async("blob");
  const type = blob.type || mimeDesdeNombre(entry.nombre);
  return new Blob([blob], { type });
}

async function subirBlobStorage(bucket, path, blob) {
  const { error } = await supabase.storage.from(bucket).upload(path, blob, {
    contentType: blob.type || "application/octet-stream",
    upsert: false,
  });
  if (error) throw new Error(error.message || "No se pudo subir el archivo.");
  const { data } = supabase.storage.from(bucket).getPublicUrl(path);
  if (!data?.publicUrl) throw new Error("No se pudo obtener la URL del archivo.");
  return data.publicUrl;
}

/**
 * Recupera solo registros del backup que hoy no existen en esta clínica.
 * No pisa fichas ni historias ya cargadas.
 */
export async function restaurarBackupClinicaFaltantes(clinica, file, { onProgress } = {}) {
  const clinicaId = clinica?.id;
  reportar(onProgress, { etapa: "zip", mensaje: "Leyendo el backup…" });
  const { zip, datos } = await leerBackupClinicaZip(file, clinicaId);

  reportar(onProgress, { etapa: "tablas", mensaje: "Comparando con los datos actuales…" });
  const actuales = await cargarIdsActuales(clinicaId);
  const { total } = contarFaltantes(datos, actuales);
  if (!total) {
    return {
      restaurados: Object.fromEntries(TABLAS.map((item) => [item.key, 0])),
      totalRestaurados: 0,
      archivosRestaurados: 0,
      errores: [],
    };
  }

  const errores = [];
  const restaurados = Object.fromEntries(TABLAS.map((item) => [item.key, 0]));
  const ids = {
    clientes: new Set(actuales.clientes),
    pacientes: new Set(actuales.pacientes),
    consultas: new Set(actuales.consultas),
    vacunas: new Set(actuales.vacunas),
    desparasitaciones: new Set(actuales.desparasitaciones),
    tratamientos: new Set(actuales.tratamientos),
    recordatorios: new Set(actuales.recordatorios),
    archivos: new Set(actuales.archivos),
  };

  const citasIds = await listarIdsTabla("clinica_citas", clinicaId);
  const vetsIds = await listarIdsTabla("clinica_veterinarios", clinicaId);
  const tutoresIds = await idsExistentes(
    "tutores",
    datos.clientes.map((row) => row.tutor_id),
  );

  reportar(onProgress, { etapa: "tablas", mensaje: "Recuperando tutores faltantes…" });
  const clientesNuevos = faltantesDe(datos.clientes, ids.clientes).map((row) => {
    const next = filaPlana(row, clinicaId);
    if (next.tutor_id && !tutoresIds.has(next.tutor_id)) next.tutor_id = null;
    return next;
  });
  const clientesIns = await insertarFilas("clinica_clientes", clientesNuevos);
  errores.push(...clientesIns.errores);
  for (const row of clientesIns.insertados) ids.clientes.add(row.id);
  restaurados.clientes = clientesIns.insertados.length;

  reportar(onProgress, { etapa: "tablas", mensaje: "Recuperando mascotas faltantes…" });
  const pacientesNuevos = [];
  for (const row of faltantesDe(datos.pacientes, ids.pacientes)) {
    if (!row.cliente_id || !ids.clientes.has(row.cliente_id)) {
      errores.push(`clinica_pacientes ${row.id}: falta el tutor de esa mascota.`);
      continue;
    }
    pacientesNuevos.push(filaPlana(row, clinicaId));
  }
  const pacientesIns = await insertarFilas("clinica_pacientes", pacientesNuevos);
  errores.push(...pacientesIns.errores);
  for (const row of pacientesIns.insertados) ids.pacientes.add(row.id);
  restaurados.pacientes = pacientesIns.insertados.length;

  function sanitizarHijo(row, extra = {}) {
    const next = filaPlana(row, clinicaId);
    if (next.veterinario_id && !vetsIds.has(next.veterinario_id)) next.veterinario_id = null;
    if (next.cita_id && !citasIds.has(next.cita_id)) next.cita_id = null;
    if (next.cliente_id && !ids.clientes.has(next.cliente_id)) next.cliente_id = null;
    return { ...next, ...extra };
  }

  async function restaurarHijos(key, table, label, preparar) {
    reportar(onProgress, { etapa: "tablas", mensaje: `Recuperando ${label} faltantes…` });
    const rows = [];
    for (const row of faltantesDe(datos[key], ids[key])) {
      if (!row.paciente_id || !ids.pacientes.has(row.paciente_id)) {
        errores.push(`${table} ${row.id}: falta la mascota de ese registro.`);
        continue;
      }
      rows.push(preparar ? preparar(row) : sanitizarHijo(row));
    }
    const result = await insertarFilas(table, rows);
    errores.push(...result.errores);
    for (const item of result.insertados) ids[key].add(item.id);
    restaurados[key] = result.insertados.length;
    return result.insertados;
  }

  await restaurarHijos("consultas", "clinica_consultas", "consultas");
  const vacunasNuevas = await restaurarHijos("vacunas", "clinica_vacunas", "vacunas");
  await restaurarHijos("desparasitaciones", "clinica_desparasitaciones", "desparasitaciones");
  await restaurarHijos("tratamientos", "clinica_tratamientos", "tratamientos");
  await restaurarHijos("recordatorios", "clinica_recordatorios", "recordatorios", (row) =>
    sanitizarHijo(row),
  );

  reportar(onProgress, { etapa: "archivos", mensaje: "Recuperando archivos faltantes…" });
  const archivosNuevos = [];
  for (const row of faltantesDe(datos.archivos, ids.archivos)) {
    if (!row.paciente_id || !ids.pacientes.has(row.paciente_id)) {
      errores.push(`clinica_archivos ${row.id}: falta la mascota de ese archivo.`);
      continue;
    }
    const next = sanitizarHijo(row);
    if (next.consulta_id && !ids.consultas.has(next.consulta_id)) next.consulta_id = null;
    const entry = archivoEnZip(zip, "archivos/hc", row.id);
    if (entry) {
      try {
        const blob = await blobDeZip(entry);
        const ext = extensionDesdeUrl(entry.nombre, "bin");
        next.url = await subirBlobStorage(
          "clinica-archivos",
          `${clinicaId}/${row.paciente_id}/${crypto.randomUUID()}.${ext}`,
          blob,
        );
      } catch (err) {
        errores.push(
          `archivo ${row.nombre || row.id}: ${err instanceof Error ? err.message : "no se pudo subir"}`,
        );
      }
    }
    if (!next.url) {
      errores.push(`clinica_archivos ${row.id}: no hay URL ni archivo en el ZIP.`);
      continue;
    }
    archivosNuevos.push(next);
  }
  const archivosIns = await insertarFilas("clinica_archivos", archivosNuevos);
  errores.push(...archivosIns.errores);
  restaurados.archivos = archivosIns.insertados.length;

  let archivosRestaurados = 0;
  reportar(onProgress, { etapa: "archivos", mensaje: "Recuperando fotos y comprobantes…" });

  for (const paciente of pacientesIns.insertados) {
    const entry = archivoEnZip(zip, "archivos/fotos", paciente.id);
    if (!entry) continue;
    try {
      const blob = await blobDeZip(entry);
      const ext = extensionDesdeUrl(entry.nombre, "jpg");
      const url = await subirBlobStorage(
        "mascotas-fotos",
        `clinica/${clinicaId}/${paciente.id}/${crypto.randomUUID()}.${ext}`,
        blob,
      );
      const { error } = await supabase
        .from("clinica_pacientes")
        .update({ foto_url: url })
        .eq("id", paciente.id)
        .eq("clinica_id", clinicaId);
      if (error) throw new Error(error.message);
      archivosRestaurados += 1;
    } catch (err) {
      errores.push(
        `foto ${paciente.nombre || paciente.id}: ${err instanceof Error ? err.message : "no se pudo subir"}`,
      );
    }
  }

  for (const vacuna of vacunasNuevas) {
    const entry = archivoEnZip(zip, "archivos/vacunas", vacuna.id);
    if (!entry) continue;
    try {
      const blob = await blobDeZip(entry);
      const ext = extensionDesdeUrl(entry.nombre, "jpg");
      const url = await subirBlobStorage(
        "vacunas-comprobantes",
        `backup-${clinicaId}/${Date.now()}-${crypto.randomUUID()}.${ext}`,
        blob,
      );
      const { error } = await supabase
        .from("clinica_vacunas")
        .update({ imagen_url: url })
        .eq("id", vacuna.id)
        .eq("clinica_id", clinicaId);
      if (error) throw new Error(error.message);
      archivosRestaurados += 1;
    } catch (err) {
      errores.push(
        `comprobante ${vacuna.nombre || vacuna.id}: ${err instanceof Error ? err.message : "no se pudo subir"}`,
      );
    }
  }

  archivosRestaurados += archivosIns.insertados.length;

  return {
    restaurados,
    totalRestaurados: Object.values(restaurados).reduce((acc, n) => acc + n, 0),
    archivosRestaurados,
    errores,
  };
}
