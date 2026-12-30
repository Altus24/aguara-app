"use client";

import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";

import PedidoEstudioDocumento from "@/components/clinica/PedidoEstudioDocumento";
import RecetaDocumento, { exportRecetaJpeg } from "@/components/clinica/RecetaDocumento";
import {
  actualizarArchivo,
  actualizarConsulta,
  cierreConsultaDisponibleEnEsquema,
  crearArchivo,
  eliminarArchivo,
  finalizarConsulta,
  listarArchivosPorConsultaIds,
  obtenerCliente,
  obtenerConsulta,
  obtenerPaciente,
  subirArchivoPacienteStorage,
} from "@/lib/chapitas/clinicaOps";
import { obtenerClinica } from "@/lib/chapitas/clinicas";
import { descargarBlobLocal } from "@/lib/chapitas/downloadFile";
import { parseHcMedicacion, serializeHcMedicacion } from "@/lib/chapitas/hcMedicacion";
import { parsePedidosEstudio } from "@/lib/chapitas/pedidoEstudio";
import { recetaConfigDeClinica } from "@/lib/chapitas/recetaConfig";
import { formatDate } from "@/lib/dateFormat";

async function recetaGuardada(consultaId) {
  const rows = await listarArchivosPorConsultaIds([consultaId]);
  return rows.find((a) => String(a.tipo || "").toLowerCase() === "receta") || null;
}

async function waitForDocReady(ref, { timeoutMs = 6000 } = {}) {
  const start = Date.now();
  while (!ref.current) {
    if (Date.now() - start > timeoutMs) {
      throw new Error("El documento no está listo para exportar.");
    }
    await new Promise((r) => requestAnimationFrame(r));
  }
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const imgs = Array.from(ref.current.querySelectorAll("img"));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise((resolve) => {
            img.addEventListener("load", resolve, { once: true });
            img.addEventListener("error", resolve, { once: true });
          }),
    ),
  );
  await new Promise((r) => setTimeout(r, 80));
}

function nombreMascota(paciente) {
  return (
    String(paciente?.nombre || "la mascota")
      .replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/gi, "")
      .trim()
      .replace(/\s+/g, " ")
      .slice(0, 60) || "la mascota"
  );
}

function nombreArchivoReceta(paciente) {
  return `Receta de ${nombreMascota(paciente)}.jpg`;
}

function nombreArchivoPedido(paciente, idx, total) {
  const base = `Pedido de estudio de ${nombreMascota(paciente)}`;
  return total > 1 ? `${base} ${idx + 1}.jpg` : `${base}.jpg`;
}

function pedidosConTexto(consulta) {
  return parsePedidosEstudio(consulta).filter((p) => String(p.texto || "").trim());
}

/** En borradores sin firmar, los documentos usan la firma del veterinario elegido. */
function conFirmaDocumento(consulta) {
  if (consulta.cerrada) return consulta;
  const vet = consulta.clinica_veterinarios;
  if (!vet?.nombre) return { ...consulta, firmado_por: "", firma_imagen: null };
  return {
    ...consulta,
    firmado_por: `${vet.nombre}${vet.matricula ? ` · Mat. ${vet.matricula}` : ""}`,
    firma_imagen: vet.firma_digital || null,
  };
}

/** Huella del contenido que se imprime en la receta y en cada pedido. */
function huellaDocumentos(consulta) {
  const diagnostico = String(consulta.diagnostico || "").trim();
  const medicacion = serializeHcMedicacion(parseHcMedicacion(consulta.medicacion));
  const firma = [
    consulta.firmado_por || "",
    Boolean(consulta.firma_imagen),
    consulta.peso ?? null,
  ];
  return {
    receta: medicacion
      ? JSON.stringify([
          medicacion,
          consulta.incluir_diagnostico_receta ? diagnostico : "",
          Boolean(consulta.incluir_uso_veterinario_receta),
          firma,
        ])
      : "",
    pedidos: pedidosConTexto(consulta).map((p) =>
      JSON.stringify([p.texto.trim(), p.incluir_diagnostico ? diagnostico : "", firma]),
    ),
  };
}

/**
 * Genera, actualiza y descarga la receta y los pedidos de estudio de una historia firmada.
 * Cada historia conserva una sola receta vigente: al editar se reemplaza su archivo.
 */
export default function useRecetaConsulta(clinicaId) {
  const docRef = useRef(null);
  const busyRef = useRef(false);
  const [doc, setDoc] = useState(null);
  const [recetaBusyId, setRecetaBusyId] = useState(null);

  const cargarContexto = useCallback(
    async (consulta, { permitirBorrador = false } = {}) => {
      if (consulta.clinica_id !== clinicaId) {
        throw new Error("Solo podés generar recetas de historias de tu clínica.");
      }
      if (!consulta.cerrada && !permitirBorrador) {
        throw new Error("Firmá la historia clínica para generar la receta.");
      }
      if (!consulta.paciente_id) {
        throw new Error("No hay paciente vinculado para guardar la receta.");
      }
      const [clinica, paciente] = await Promise.all([
        obtenerClinica(clinicaId),
        obtenerPaciente(consulta.paciente_id),
      ]);
      const clienteId = consulta.cliente_id || paciente?.cliente_id || null;
      const cliente = clienteId ? await obtenerCliente(clienteId) : null;
      return { clinica, paciente, cliente };
    },
    [clinicaId],
  );

  const exportar = useCallback(async (contenido, nombre) => {
    const peso = contenido.consulta.peso;
    setDoc(
      peso != null && peso !== ""
        ? { ...contenido, paciente: { ...contenido.paciente, peso } }
        : contenido,
    );
    try {
      await waitForDocReady(docRef);
      return await exportRecetaJpeg(docRef.current, nombre);
    } finally {
      setDoc(null);
      await new Promise((r) => requestAnimationFrame(r));
    }
  }, []);

  const guardarArchivo = useCallback(
    async (consulta, contexto, file, tipo, existente) => {
      const pacienteId = contexto.paciente.id;
      const url = await subirArchivoPacienteStorage(clinicaId, pacienteId, file);
      const archivo = existente
        ? await actualizarArchivo(existente.id, {
            nombre: file.name,
            tipo,
            url,
            creado_en: new Date().toISOString(),
          })
        : await crearArchivo(clinicaId, {
            paciente_id: pacienteId,
            consulta_id: consulta.id,
            nombre: file.name,
            tipo,
            url,
          });
      descargarBlobLocal(file, file.name);
      return archivo;
    },
    [clinicaId],
  );

  const generarYGuardar = useCallback(
    async (consulta, contexto) => {
      const file = await exportar(
        { ...contexto, consulta },
        nombreArchivoReceta(contexto.paciente),
      );
      const existente = await recetaGuardada(consulta.id);
      return guardarArchivo(consulta, contexto, file, "receta", existente);
    },
    [exportar, guardarArchivo],
  );

  const run = useCallback(async (consultaId, task) => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setRecetaBusyId(consultaId);
    try {
      return await task();
    } finally {
      busyRef.current = false;
      setRecetaBusyId(null);
    }
  }, []);

  /** Guarda los cambios de la receta, reemplaza el archivo y lo descarga. */
  const actualizarReceta = useCallback(
    (consultaId, cambios, { onConsultaSaved } = {}) =>
      run(consultaId, async () => {
        const actual = await obtenerConsulta(consultaId);
        const contexto = await cargarContexto(actual);
        let saved = await actualizarConsulta(consultaId, cambios, { clinicaId });
        onConsultaSaved?.(saved);
        const archivo = await generarYGuardar(saved, contexto);
        if (saved.docs_generados) {
          saved = await actualizarConsulta(
            consultaId,
            {
              docs_generados: {
                ...saved.docs_generados,
                receta: huellaDocumentos(saved).receta,
              },
            },
            { clinicaId },
          );
        }
        return { consulta: saved, archivo };
      }),
    [run, clinicaId, cargarContexto, generarYGuardar],
  );

  /**
   * Genera y descarga la receta y los pedidos nuevos o modificados
   * desde la última generación.
   */
  const sincronizar = useCallback(
    async (original, anterior = null, { soloPedidos = false } = {}) => {
      const consulta = conFirmaDocumento(original);
      const actual = huellaDocumentos(consulta);
      if (!actual.receta && !actual.pedidos.length && !consulta.docs_generados && !anterior) {
        return { consulta: original, generados: 0 };
      }
      const conEsquema = await cierreConsultaDisponibleEnEsquema();
      const guardada =
        consulta.docs_generados ||
        (anterior ? huellaDocumentos(conFirmaDocumento(anterior)) : null);
      if (!guardada && !actual.receta && !actual.pedidos.length) {
        return { consulta: original, generados: 0 };
      }
      const previa = guardada || { receta: "", pedidos: [] };
      const previos = Array.isArray(previa.pedidos) ? previa.pedidos : [];
      const archivos = (await listarArchivosPorConsultaIds([consulta.id])).sort(
        (a, b) => new Date(a.creado_en) - new Date(b.creado_en),
      );
      const recetaPrevia = archivos.findLast(
        (a) => String(a.tipo || "").toLowerCase() === "receta",
      );
      const pedidosGuardados = archivos.filter(
        (a) => String(a.tipo || "").toLowerCase() === "pedido_estudio",
      );
      const pedidosPrevios = Array.isArray(previa.pedidoIds)
        ? previa.pedidoIds.map((id) => pedidosGuardados.find((a) => a.id === id))
        : pedidosGuardados;
      const pedidoIds = pedidosPrevios.map((a) => a?.id ?? null);
      const pedidos = pedidosConTexto(consulta);
      const cambiaReceta =
        !soloPedidos &&
        Boolean(actual.receta) &&
        (actual.receta !== previa.receta || !recetaPrevia);
      const pedidosCambiados = pedidos
        .map((pedido, idx) => ({ pedido, idx }))
        .filter(
          ({ idx }) => actual.pedidos[idx] !== previos[idx] || !pedidosPrevios[idx],
        );

      let generados = 0;
      if (cambiaReceta || pedidosCambiados.length) {
        const contexto = await cargarContexto(consulta, { permitirBorrador: true });
        if (cambiaReceta) {
          const file = await exportar(
            { ...contexto, consulta },
            nombreArchivoReceta(contexto.paciente),
          );
          await guardarArchivo(consulta, contexto, file, "receta", recetaPrevia);
          generados += 1;
        }
        for (const { pedido, idx } of pedidosCambiados) {
          const file = await exportar(
            { ...contexto, consulta, pedido },
            nombreArchivoPedido(contexto.paciente, idx, pedidos.length),
          );
          const archivo = await guardarArchivo(
            consulta,
            contexto,
            file,
            "pedido_estudio",
            pedidosPrevios[idx],
          );
          pedidoIds[idx] = archivo?.id ?? null;
          generados += 1;
        }
      }

      if (guardada) {
        if (!soloPedidos && !actual.receta && previa.receta && recetaPrevia) {
          await eliminarArchivo(recetaPrevia.id);
        }
        for (let idx = pedidos.length; idx < previos.length; idx += 1) {
          if (pedidosPrevios[idx]) await eliminarArchivo(pedidosPrevios[idx].id);
        }
      }

      if (!conEsquema) return { consulta: original, generados };
      if (
        !generados &&
        consulta.docs_generados &&
        actual.receta === previa.receta &&
        JSON.stringify(actual.pedidos) === JSON.stringify(previos)
      ) {
        return { consulta: original, generados };
      }
      const saved = await actualizarConsulta(
        consulta.id,
        {
          docs_generados: {
            ...actual,
            receta: soloPedidos ? previa.receta || "" : actual.receta,
            pedidoIds: pedidos.map((_, idx) => pedidoIds[idx] ?? null),
          },
        },
        { clinicaId },
      );
      return { consulta: saved, generados };
    },
    [clinicaId, cargarContexto, exportar, guardarArchivo],
  );

  /** Guarda los cambios de los pedidos de estudio y descarga los modificados. */
  const actualizarPedidos = useCallback(
    (consultaId, cambios, { onConsultaSaved } = {}) =>
      run(consultaId, async () => {
        const actual = await obtenerConsulta(consultaId);
        await cargarContexto(actual);
        const saved = await actualizarConsulta(consultaId, cambios, { clinicaId });
        onConsultaSaved?.(saved);
        return sincronizar(saved, actual, { soloPedidos: true });
      }),
    [run, clinicaId, cargarContexto, sincronizar],
  );

  /** Genera y descarga los documentos nuevos o modificados de una historia. */
  const generarDocumentos = useCallback(
    (consulta, anterior = null) => run(consulta.id, () => sincronizar(consulta, anterior)),
    [run, sincronizar],
  );

  /** Actualiza los documentos modificados y cierra la consulta. */
  const cerrarConDocumentos = useCallback(
    (consulta) =>
      run(consulta.id, async () => {
        const { generados } = await sincronizar(consulta);
        const cerrada = await finalizarConsulta(consulta.id, { clinicaId });
        return { consulta: cerrada, generados };
      }),
    [run, sincronizar, clinicaId],
  );

  const recetaHost =
    doc && typeof document !== "undefined"
      ? createPortal(
          <div
            aria-hidden
            className="pointer-events-none fixed left-[-10000px] top-0 z-[-1] opacity-0"
          >
            {doc.pedido ? (
              <PedidoEstudioDocumento
                ref={docRef}
                clinica={doc.clinica}
                paciente={doc.paciente}
                cliente={doc.cliente}
                texto={doc.pedido.texto}
                diagnostico={doc.pedido.incluir_diagnostico ? doc.consulta.diagnostico : ""}
                firmaImagen={doc.consulta.firma_imagen}
                firmadoPor={doc.consulta.firmado_por}
                fechaHoy={formatDate(new Date())}
                config={recetaConfigDeClinica(doc.clinica)}
              />
            ) : (
              <RecetaDocumento
                ref={docRef}
                clinica={doc.clinica}
                paciente={doc.paciente}
                cliente={doc.cliente}
                medicacion={doc.consulta.medicacion}
                diagnostico={
                  doc.consulta.incluir_diagnostico_receta ? doc.consulta.diagnostico : ""
                }
                firmaImagen={doc.consulta.firma_imagen}
                firmadoPor={doc.consulta.firmado_por}
                fechaHoy={formatDate(new Date())}
                config={{
                  ...recetaConfigDeClinica(doc.clinica),
                  leyenda_uso_veterinario: Boolean(doc.consulta.incluir_uso_veterinario_receta),
                }}
              />
            )}
          </div>,
          document.body,
        )
      : null;

  return {
    actualizarReceta,
    actualizarPedidos,
    generarDocumentos,
    cerrarConDocumentos,
    recetaHost,
    recetaBusyId,
  };
}
