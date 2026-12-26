"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  SERIE_VIGENCIA_DIAS,
  cargarEsquemaParaMascota,
  cascadaFechasSerie,
  diasVidaPorDosis,
  esItemVacunasMultiples,
  esMascotaEsquemaAdulto,
  esquemaConEstado,
  etiquetaEtapa,
  fechaMinimaDosisSerie,
  fechaPuenteAdultoDesdeSerie,
  hoyISO,
  idsVacunasUsadasEnEsquema,
  idsVacunasUsadasEnSerie,
  normalizarEspecieEsquema,
  notasConEtapaEsquema,
  partesNombreEsquemaItem,
  proximaFechaDesdeMeses,
  proximaFechaParaItem,
  resolveClinicaIdParaEsquema,
  reglaEdicionDosisSerie,
} from "@/lib/chapitas/esquemaVacunacion";
import { formatDate as formatDateApp, parseDateToISO } from "@/lib/dateFormat";
import {
  IconCalendar,
  IconCheck,
  IconEdit,
  IconTrash,
  IconX,
} from "@/components/panel/icons";
import HelpHint from "@/components/shared/HelpHint";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  sincronizarRecordatorioTrasDosisSerie,
  sincronizarRecordatorioTrasEliminarDosis,
} from "@/lib/chapitas/esquemaRecordatorio";
import { showErrorToast, showSuccessToast } from "@/lib/toastBus";

/**
 * Vista de plan vacunatorio (cachorro/adulto) para tutor y clínica.
 * `compact`: denser layout for tutor portal.
 */
export default function EsquemaVacunasView({
  especie,
  vacunas = [],
  clinicaId: clinicaIdProp = null,
  /** Paciente de clínica: usa/congela su snapshot de plan (no sigue el default vivo). */
  pacienteId: pacienteIdProp = null,
  mascota = null,
  tutor = null,
  pacientesVinculados = null,
  /** Fecha de nacimiento (YYYY-MM-DD): si ≥ 1 año, prioriza plan adulto. */
  fechaNacimiento = null,
  formatDate,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
  canUpdateVacuna = () => true,
  onRegistrar,
  onActualizarFecha,
  onEliminar,
  busy = false,
  badgeExtra = null,
  compact = false,
  /** Si true (tutor), no se edita una dosis si hay una posterior colocada. Clínica: false. */
  strictSerieOrder = true,
  /**
   * Sincroniza recordatorio de la siguiente dosis (aviso 7 días).
   * { origen:'clinica'|'tutor', clinicaId?, tutorId?, pacienteId?, clienteId?, mascotaId? }
   */
  recordatorioSync = null,
}) {
  const esp = normalizarEspecieEsquema(especie) || "perro";
  const fechaNac =
    fechaNacimiento ||
    mascota?.fecha_nacimiento ||
    mascota?.fechaNacimiento ||
    null;
  const preferirAdulto = esMascotaEsquemaAdulto(fechaNac);
  const [etapa, setEtapa] = useState(() => (preferirAdulto ? "adulto" : "cachorro"));
  const [pack, setPack] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [editItemId, setEditItemId] = useState(null);
  const [editFecha, setEditFecha] = useState("");
  const [editMinFecha, setEditMinFecha] = useState(null);
  const [editSeparado, setEditSeparado] = useState(false);
  const [editFechasPartes, setEditFechasPartes] = useState({});
  const [localBusy, setLocalBusy] = useState(false);
  const autoEtapaAdultoRef = useRef(preferirAdulto);

  const resolvedClinicaId = useMemo(() => {
    if (clinicaIdProp) return clinicaIdProp;
    return resolveClinicaIdParaEsquema({
      mascota,
      tutor,
      pacientesVinculados:
        pacientesVinculados ||
        mascota?.pacientesVinculados ||
        [],
    });
  }, [clinicaIdProp, mascota, tutor, pacientesVinculados]);

  const resolvedPacienteId = useMemo(() => {
    if (pacienteIdProp) return pacienteIdProp;
    if (recordatorioSync?.pacienteId) return recordatorioSync.pacienteId;
    const links =
      pacientesVinculados || mascota?.pacientesVinculados || [];
    if (!resolvedClinicaId || !links.length) return null;
    const match = links.find(
      (p) => p?.id && String(p.clinica_id) === String(resolvedClinicaId),
    );
    return match?.id || links[0]?.id || null;
  }, [
    pacienteIdProp,
    recordatorioSync?.pacienteId,
    pacientesVinculados,
    mascota,
    resolvedClinicaId,
  ]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError("");
    cargarEsquemaParaMascota({
      clinicaId: resolvedClinicaId,
      pacienteId: resolvedPacienteId,
      especie: esp,
    })
      .then((data) => {
        if (!cancelled) setPack(data);
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : "No se pudo cargar el esquema.");
          setPack(null);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [resolvedClinicaId, resolvedPacienteId, esp]);

  // Mascota adulta: primero adultos (sin exigir serie cachorro). Cachorro: serie primero.
  const esquemaAdultoPreferido = useMemo(
    () =>
      preferirAdulto && pack?.adulto
        ? esquemaConEstado(pack.adulto, vacunas, {
            excludeEtapa: "cachorro",
          })
        : null,
    [preferirAdulto, pack?.adulto, vacunas],
  );
  const idsUsadosAdulto = useMemo(
    () => idsVacunasUsadasEnEsquema(esquemaAdultoPreferido),
    [esquemaAdultoPreferido],
  );
  const esquemaCachorro = useMemo(
    () =>
      pack?.cachorro
        ? esquemaConEstado(pack.cachorro, vacunas, {
            excludeEtapa: "adulto",
            excludeVacunaIds: preferirAdulto ? idsUsadosAdulto : null,
          })
        : null,
    [pack?.cachorro, vacunas, preferirAdulto, idsUsadosAdulto],
  );
  const fechaPuenteAdulto = useMemo(
    () => fechaPuenteAdultoDesdeSerie(esquemaCachorro),
    [esquemaCachorro],
  );
  const idsUsadosSerie = useMemo(
    () => idsVacunasUsadasEnSerie(esquemaCachorro),
    [esquemaCachorro],
  );
  const esquemaAdulto = useMemo(() => {
    if (!pack?.adulto) return null;
    if (preferirAdulto) return esquemaAdultoPreferido;
    return esquemaConEstado(pack.adulto, vacunas, {
      fechaPuenteAdulto,
      excludeVacunaIds: idsUsadosSerie,
      excludeEtapa: "cachorro",
    });
  }, [
    pack?.adulto,
    vacunas,
    preferirAdulto,
    esquemaAdultoPreferido,
    fechaPuenteAdulto,
    idsUsadosSerie,
  ]);
  const esquema = etapa === "adulto" ? esquemaAdulto : esquemaCachorro;
  const esquemaRaw = etapa === "adulto" ? pack?.adulto : pack?.cachorro;
  const vidaMap = useMemo(
    () => (esquemaRaw ? diasVidaPorDosis(esquemaRaw) : new Map()),
    [esquemaRaw],
  );

  const trabajando = busy || localBusy;

  function resetEdit() {
    setEditItemId(null);
    setEditFecha("");
    setEditMinFecha(null);
    setEditSeparado(false);
    setEditFechasPartes({});
  }

  useEffect(() => {
    // Si la ficha tarda en traer la fecha y resulta adulta, abrir Adultos una sola vez.
    if (!preferirAdulto || autoEtapaAdultoRef.current) return;
    autoEtapaAdultoRef.current = true;
    setEtapa("adulto");
    resetEdit();
  }, [preferirAdulto]);

  const resumen = esquema?.resumen;
  const serieItems = (esquema?.items || []).filter((it) => it.grupo === "serie");
  const esenciales = (esquema?.items || []).filter((it) => it.grupo === "esencial");
  const opcionales = (esquema?.items || []).filter((it) => it.grupo === "opcional");

  function registrosUnicosDeItem(item) {
    const seen = new Set();
    const out = [];
    const push = (v) => {
      if (!v?.id || seen.has(String(v.id))) return;
      seen.add(String(v.id));
      out.push(v);
    };
    push(item?.ultima);
    for (const c of item?.componentes || []) push(c?.ultima);
    return out;
  }

  function puedeActualizarRegistros(regs) {
    return (
      Boolean(onActualizarFecha) &&
      (regs || []).length > 0 &&
      (regs || []).every((v) => canUpdateVacuna(v))
    );
  }

  async function persistVacunaNombre(nombre, fecha, proxima_fecha, existente, etapaDestino = etapa) {
    const notasEtapa = notasConEtapaEsquema(existente?.notas || null, etapaDestino);
    const payload = { fecha, proxima_fecha, notas: notasEtapa };
    if (existente) {
      if (canUpdateVacuna(existente) && onActualizarFecha) {
        await onActualizarFecha(existente, payload);
        return;
      }
      throw new Error(
        "No se puede modificar esta fecha. Solo la clínica puede editarla.",
      );
    }
    if (onRegistrar) {
      await onRegistrar({ nombre, ...payload });
      return;
    }
    throw new Error("No se puede actualizar esta vacuna.");
  }

  async function persistItemFecha(item, fecha, proxima_fecha, etapaDestino = etapa) {
    const regs = registrosUnicosDeItem(item);
    if (item?.modoColocacion === "separado" && regs.length) {
      for (const v of regs) {
        await persistVacunaNombre(v.nombre, fecha, proxima_fecha, v, etapaDestino);
      }
      return;
    }
    await persistVacunaNombre(
      item.nombre,
      fecha,
      proxima_fecha,
      item.ultima || null,
      etapaDestino,
    );
  }

  async function eliminarRegistrosDeItem(item) {
    const regs = registrosUnicosDeItem(item);
    if (!regs.length) return;
    if (!onEliminar) {
      throw new Error("No se pueden reorganizar estas vacunas.");
    }
    for (const v of regs) {
      if (!canUpdateVacuna(v)) {
        throw new Error(
          "No se puede modificar esta fecha. Solo la clínica puede editarla.",
        );
      }
      await onEliminar(v);
    }
  }

  /** Registrar fecha nueva vs editar una ya cargada. */
  function permisoFechaItem(item) {
    const regs = registrosUnicosDeItem(item);
    if (item?.colocada) {
      if (puedeActualizarRegistros(regs)) {
        return { ok: true, modo: "editar" };
      }
      return {
        ok: false,
        motivo: "Solo la clínica puede modificar fechas ya cargadas.",
      };
    }
    if (item?.parcial) {
      const faltan = (item.componentes || []).some((c) => !c?.ultima);
      if (faltan && onRegistrar) return { ok: true, modo: "registrar" };
      if (puedeActualizarRegistros(regs)) return { ok: true, modo: "editar" };
      return {
        ok: false,
        motivo: "Solo la clínica puede modificar fechas ya cargadas.",
      };
    }
    if (onRegistrar) return { ok: true, modo: "registrar" };
    return { ok: false, motivo: "No se puede cargar esta vacuna." };
  }

  function minFechaSerieDeItem(item) {
    const serieIndex = serieItems.findIndex((it) => it.id === item.id);
    if (!(item.grupo === "serie" && serieIndex >= 0)) {
      return { serieIndex, minFechaSerie: null };
    }
    if (strictSerieOrder) {
      const regla = reglaEdicionDosisSerie(serieItems, serieIndex);
      if (!regla.ok) {
        return { serieIndex, error: regla.motivo || "No se puede editar esta dosis." };
      }
      return { serieIndex, minFechaSerie: regla.minFecha || null };
    }
    return {
      serieIndex,
      minFechaSerie: fechaMinimaDosisSerie(serieItems, serieIndex),
    };
  }

  function validarFechaMinima(fechaISO, minFechaSerie) {
    if (minFechaSerie && fechaISO < minFechaSerie) {
      showErrorToast(
        `La fecha no puede ser anterior a la dosis previa (${formatDateApp(minFechaSerie)}).`,
      );
      return false;
    }
    return true;
  }

  async function aplicarPlanTrasFecha(item, fechaISO, serieIndex, dosisCompleta) {
    if (!dosisCompleta) {
      return { extras: 0 };
    }
    const cascadaExistentes =
      item.grupo === "serie" && serieIndex >= 0
        ? cascadaFechasSerie(serieItems, serieIndex, fechaISO).filter((step) => {
            const regs = registrosUnicosDeItem(step.item);
            return regs.length > 0 && regs.every((v) => canUpdateVacuna(v));
          })
        : [];

    const cierraSerie =
      item.grupo === "serie" &&
      serieIndex >= 0 &&
      serieIndex === serieItems.length - 1;
    const adultosPendientes = cierraSerie
      ? (esquemaAdulto?.items || []).filter(
          (it) =>
            it.grupo === "esencial" &&
            it.activo !== false &&
            !it.colocada,
        )
      : [];
    const fechaAdulto = cierraSerie
      ? proximaFechaDesdeMeses(
          fechaISO,
          Number(item.frecuencia_meses) || 12,
        )
      : null;

    for (const step of cascadaExistentes) {
      await persistItemFecha(step.item, step.fecha, step.proxima_fecha);
    }
    if (fechaAdulto) {
      for (const adultoItem of adultosPendientes) {
        await persistItemFecha(
          adultoItem,
          fechaAdulto,
          proximaFechaParaItem(adultoItem, fechaAdulto),
          "adulto",
        );
      }
    }
    if (recordatorioSync && item.grupo === "serie" && serieIndex >= 0) {
      await sincronizarRecordatorioTrasDosisSerie({
        ...recordatorioSync,
        serieItems,
        fromIndex: serieIndex,
        fechaBase: fechaISO,
      }).catch((err) => {
        console.warn("[esquemaRecordatorio]", err);
      });
    }
    return {
      extras:
        cascadaExistentes.length + (fechaAdulto ? adultosPendientes.length : 0),
    };
  }

  async function handleGuardarSeparado(item, serieIndex, minFechaSerie) {
    const parts = partesNombreEsquemaItem(item.nombre);
    const componentes = item.componentes || parts.map((nombre) => ({ nombre, ultima: null }));
    const fechas = [];
    for (const parte of parts) {
      const comp = componentes.find((c) => c.nombre === parte) || { nombre: parte, ultima: null };
      const raw = editFechasPartes[parte];
      const fechaISO = raw ? parseDateToISO(raw) : null;
      if (raw && !fechaISO) {
        showErrorToast(`Fecha inválida en “${parte}”. Usá el formato DD/MM/YY.`);
        return;
      }
      const fechaFinal =
        fechaISO ||
        (comp.ultima?.fecha ? String(comp.ultima.fecha).slice(0, 10) : null);
      if (fechaFinal && !validarFechaMinima(fechaFinal, minFechaSerie)) return;
      fechas.push({ parte, fechaISO: fechaFinal, ultima: comp.ultima || null });
    }

    const conFecha = fechas.filter((f) => f.fechaISO);
    if (!conFecha.length) {
      showErrorToast("Indicá al menos una fecha.");
      return;
    }

    const eraCombinado = item.modoColocacion === "combinado" && item.colocada;
    if (eraCombinado && conFecha.length < parts.length) {
      showErrorToast("Para separar las fechas, completá todas las vacunas.");
      return;
    }

    const dosisCompleta = conFecha.length === parts.length;
    const fechaISO = conFecha
      .map((f) => f.fechaISO)
      .sort()
      .at(-1);

    const extrasPreview = dosisCompleta
      ? (item.grupo === "serie" && serieIndex >= 0
          ? cascadaFechasSerie(serieItems, serieIndex, fechaISO).filter((step) => {
              const regs = registrosUnicosDeItem(step.item);
              return regs.length > 0 && regs.every((v) => canUpdateVacuna(v));
            }).length
          : 0) +
        (item.grupo === "serie" &&
        serieIndex === serieItems.length - 1
          ? (esquemaAdulto?.items || []).filter(
              (it) =>
                it.grupo === "esencial" && it.activo !== false && !it.colocada,
            ).length
          : 0)
      : 0;

    const msgConfirm =
      extrasPreview > 0
        ? `las fechas de “${item.nombre}” y ajustar ${extrasPreview} siguientes del plan`
        : `las fechas de “${item.nombre}”`;
    if (!(await confirmGuardar(msgConfirm))) return;

    setLocalBusy(true);
    try {
      if (eraCombinado) {
        await eliminarRegistrosDeItem(item);
      }
      for (const row of fechas) {
        if (!row.fechaISO) continue;
        const existente = eraCombinado ? null : row.ultima;
        if (existente && !(canUpdateVacuna(existente) && onActualizarFecha)) {
          continue;
        }
        await persistVacunaNombre(
          row.parte,
          row.fechaISO,
          proximaFechaParaItem(item, row.fechaISO, {
            serie: serieItems,
            index: serieIndex >= 0 ? serieIndex : undefined,
          }),
          existente,
        );
      }
      const { extras } = await aplicarPlanTrasFecha(
        item,
        fechaISO,
        serieIndex,
        dosisCompleta,
      );
      resetEdit();
      showSuccessToast(
        extras
          ? `Fechas de ${item.nombre} actualizadas (+ ${extras} del plan).`
          : dosisCompleta
            ? `Fechas de ${item.nombre} actualizadas.`
            : `Fechas de ${item.nombre} guardadas. Completá el resto cuando corresponda.`,
      );
    } catch (err) {
      showErrorToast(
        err instanceof Error ? err.message : "No se pudo actualizar la fecha.",
      );
    } finally {
      setLocalBusy(false);
    }
  }

  async function handleGuardar(item) {
    const { serieIndex, minFechaSerie, error } = minFechaSerieDeItem(item);
    if (error) {
      showErrorToast(error);
      return;
    }

    if (editSeparado && esItemVacunasMultiples(item)) {
      await handleGuardarSeparado(item, serieIndex, minFechaSerie);
      return;
    }

    const fechaISO = parseDateToISO(editFecha);
    if (!fechaISO) {
      showErrorToast("Fecha inválida. Usá el formato DD/MM/YY.");
      return;
    }
    if (!validarFechaMinima(fechaISO, minFechaSerie)) return;

    const eraSeparado =
      esItemVacunasMultiples(item) &&
      (item.modoColocacion === "separado" || item.parcial);
    if (eraSeparado && !onEliminar) {
      showErrorToast("Solo la clínica puede unificar estas fechas.");
      return;
    }

    const extrasPreview =
      (item.grupo === "serie" && serieIndex >= 0
        ? cascadaFechasSerie(serieItems, serieIndex, fechaISO).filter((step) => {
            const regs = registrosUnicosDeItem(step.item);
            return regs.length > 0 && regs.every((v) => canUpdateVacuna(v));
          }).length
        : 0) +
      (item.grupo === "serie" && serieIndex === serieItems.length - 1
        ? (esquemaAdulto?.items || []).filter(
            (it) =>
              it.grupo === "esencial" && it.activo !== false && !it.colocada,
          ).length
        : 0);

    const msgConfirm =
      extrasPreview > 0
        ? `la fecha de “${item.nombre}” y ajustar ${extrasPreview} siguientes del plan`
        : `la fecha de “${item.nombre}”`;
    if (!(await confirmGuardar(msgConfirm))) return;
    setLocalBusy(true);
    try {
      if (eraSeparado) {
        await eliminarRegistrosDeItem(item);
        await persistVacunaNombre(
          item.nombre,
          fechaISO,
          proximaFechaParaItem(item, fechaISO, {
            serie: serieItems,
            index: serieIndex >= 0 ? serieIndex : undefined,
          }),
          null,
        );
      } else {
        await persistItemFecha(
          item,
          fechaISO,
          proximaFechaParaItem(item, fechaISO, {
            serie: serieItems,
            index: serieIndex >= 0 ? serieIndex : undefined,
          }),
        );
      }
      const { extras } = await aplicarPlanTrasFecha(
        item,
        fechaISO,
        serieIndex,
        true,
      );
      resetEdit();
      showSuccessToast(
        extras
          ? `Fecha de ${item.nombre} actualizada (+ ${extras} del plan).`
          : `Fecha de ${item.nombre} actualizada.`,
      );
    } catch (err) {
      showErrorToast(
        err instanceof Error ? err.message : "No se pudo actualizar la fecha.",
      );
    } finally {
      setLocalBusy(false);
    }
  }

  function canEliminarItem(item) {
    const regs = registrosUnicosDeItem(item);
    return Boolean(
      onEliminar && regs.length && regs.every((v) => canUpdateVacuna(v)),
    );
  }

  async function handleEliminar(item) {
    if (!canEliminarItem(item)) return;
    const nombre = item.nombre || item.label || "la vacuna";
    if (!(await confirmEliminar(`la vacuna “${nombre}”`))) return;
    setLocalBusy(true);
    try {
      await eliminarRegistrosDeItem(item);
      if (recordatorioSync && item.grupo === "serie") {
        await sincronizarRecordatorioTrasEliminarDosis({
          ...recordatorioSync,
          serieItems,
          deletedItemId: item.id,
        }).catch((err) => {
          console.warn("[esquemaRecordatorio]", err);
        });
      }
      if (editItemId === item.id) resetEdit();
      showSuccessToast(`Vacuna “${nombre}” eliminada.`);
    } catch (err) {
      showErrorToast(
        err instanceof Error ? err.message : "No se pudo eliminar la vacuna.",
      );
    } finally {
      setLocalBusy(false);
    }
  }

  function activarFechasSeparadas(item, fechaBaseDisplay) {
    const parts = partesNombreEsquemaItem(item.nombre);
    const next = {};
    for (const parte of parts) {
      const comp = (item.componentes || []).find((c) => c.nombre === parte);
      const cargada = comp?.ultima?.fecha
        ? String(comp.ultima.fecha).slice(0, 10)
        : item.ultima?.fecha && item.modoColocacion === "combinado"
          ? String(item.ultima.fecha).slice(0, 10)
          : null;
      next[parte] = cargada
        ? formatDateApp(cargada)
        : fechaBaseDisplay || editFecha || formatDateApp(hoyISO());
    }
    setEditFechasPartes(next);
    setEditSeparado(true);
  }

  const itemProps = {
    compact,
    formatDate: formatDate || formatDateApp,
    fieldClass,
    primaryBtnClass,
    secondaryBtnClass,
    editFecha,
    setEditFecha,
    editMinFecha,
    editSeparado,
    editFechasPartes,
    setEditFechasPartes,
    onToggleSeparado: (item, on) => {
      if (on) activarFechasSeparadas(item);
      else setEditSeparado(false);
    },
    canUnificarFechas: (item) =>
      registrosUnicosDeItem(item).length === 0 || Boolean(onEliminar),
    busy: trabajando,
  };

  function startEdit(item) {
    const serieIndex = serieItems.findIndex((it) => it.id === item.id);
    let minFecha = null;
    if (item.grupo === "serie" && serieIndex >= 0) {
      if (strictSerieOrder) {
        const regla = reglaEdicionDosisSerie(serieItems, serieIndex);
        if (!regla.ok) {
          showErrorToast(regla.motivo || "No se puede editar esta dosis.");
          return;
        }
        minFecha = regla.minFecha || null;
      } else {
        minFecha = fechaMinimaDosisSerie(serieItems, serieIndex);
      }
    }
    setEditItemId(item.id);
    setEditMinFecha(minFecha);
    // Preferir la fecha ya cargada al editar; si no, hoy (sin ir antes de la previa).
    const cargada = item.ultima?.fecha
      ? String(item.ultima.fecha).slice(0, 10)
      : null;
    const base = cargada || hoyISO();
    const fechaInicial =
      minFecha && base < minFecha ? minFecha : base;
    const fechaDisplay = formatDateApp(fechaInicial);
    setEditFecha(fechaDisplay);
    const abrirSeparado = muestraFechasSeparadas(item);
    if (abrirSeparado) {
      activarFechasSeparadas(item, fechaDisplay);
    } else {
      setEditSeparado(false);
      setEditFechasPartes({});
    }
  }

  function canEditSerieItem(item, index) {
    const permiso = permisoFechaItem(item);
    if (!permiso.ok) {
      return { ok: false, motivo: permiso.motivo };
    }
    if (!strictSerieOrder) {
      return {
        ok: true,
        minFecha: fechaMinimaDosisSerie(serieItems, index),
        modo: permiso.modo,
      };
    }
    const regla = reglaEdicionDosisSerie(serieItems, index);
    if (!regla.ok) return { ok: false, motivo: regla.motivo };
    return { ok: true, minFecha: regla.minFecha || null, modo: permiso.modo };
  }

  const rootGap = compact ? "space-y-2" : "space-y-3";
  const sectionPad = compact
    ? "overflow-hidden rounded-xl border border-stone-200 bg-white"
    : "rounded-2xl border border-stone-200 bg-white p-4";
  const tabPad = compact ? "rounded-md px-2.5 py-1.5 text-xs" : "rounded-lg px-3 py-2 text-sm";

  function intervaloSerieLabel(item, index) {
    if (index === 0) {
      return (
        esquema?.inicio_label ||
        (esquema?.inicio_dias != null ? `${esquema.inicio_dias} días de vida` : null)
      );
    }
    if (!item.intervalo_dias) return null;
    return `↓ ${item.intervalo_dias} d${
      vidaMap.get(item.id) != null ? ` · ~${vidaMap.get(item.id)} d` : ""
    }`;
  }

  return (
    <div className={rootGap}>
      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {resumen?.alDia ? (
            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
              Al día
            </span>
          ) : resumen?.hayVencidas ? (
            <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
              Con vencidas
            </span>
          ) : (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
              Sin vacunas al día
            </span>
          )}
          {!compact ? (
            <span className="text-xs text-stone-500">
              {resumen?.hayVencidas
                ? "Hay vacunas vencidas"
                : resumen?.alDia
                  ? "Sin vacunas vencidas"
                  : "Completá las dosis del plan"}
            </span>
          ) : null}
        </div>
        {badgeExtra}
      </div>

      <div
        className={`flex gap-0.5 border border-stone-200 bg-stone-100/80 p-0.5 ${
          compact ? "rounded-lg" : "rounded-xl p-1"
        }`}
      >
        {[
          { id: "cachorro", label: etiquetaEtapa(esp, "cachorro") },
          { id: "adulto", label: etiquetaEtapa(esp, "adulto") },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`flex-1 font-medium transition ${tabPad} ${
              etapa === tab.id
                ? "bg-white text-aguara-ink shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => {
              setEtapa(tab.id);
              resetEdit();
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>
      {loading ? (
        <p className="text-sm text-stone-500">Cargando plan vacunatorio…</p>
      ) : null}
      {loadError ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {loadError}
        </p>
      ) : null}

      {!loading && esquema && etapa === "cachorro" ? (
        <section className={sectionPad}>
          <div
            className={
              compact
                ? "border-b border-stone-100 bg-stone-50/80 px-3 py-2"
                : "mb-3"
            }
          >
            <h4
              className={`font-semibold text-aguara-ink ${
                compact ? "text-sm" : "text-base"
              }`}
            >
              {compact ? etiquetaEtapa(esp, "cachorro") : `Esquema Vacunación ${etiquetaEtapa(esp, "cachorro")}`}
            </h4>
            <p className="text-[11px] text-stone-500">
              Inicio:{" "}
              {esquema.inicio_label ||
                (esquema.inicio_dias != null
                  ? `${esquema.inicio_dias} días de vida`
                  : "según plan de la clínica")}
              {compact ? ` · vigencia ${SERIE_VIGENCIA_DIAS} d entre dosis` : null}
            </p>
          </div>
          {compact ? (
            <div>
              {serieItems.map((item, index) => {
                const editRule = canEditSerieItem(item, index);
                return (
                  <ItemCard
                    key={item.id}
                    {...itemProps}
                    item={item}
                    denseRow
                    doseIndex={index + 1}
                    intervaloLabel={intervaloSerieLabel(item, index)}
                    editing={editItemId === item.id}
                    onStartEdit={() => startEdit(item)}
                    onCancel={resetEdit}
                    onSave={() => void handleGuardar(item)}
                    onEliminar={() => void handleEliminar(item)}
                    canEdit={editRule.ok}
                    canEliminar={canEliminarItem(item)}
                    editDisabledReason={editRule.motivo || null}
                    actionLabel={
                      editRule.modo === "registrar" || !item.colocada
                        ? "Registrar"
                        : "Editar"
                    }
                  />
                );
              })}
              {!serieItems.length ? (
                <p className="px-3 py-2 text-xs text-stone-500">
                  No hay dosis configuradas en este esquema.
                </p>
              ) : null}
            </div>
          ) : (
            <ol className="relative">
              {serieItems.map((item, index) => (
                <li
                  key={item.id}
                  className="relative flex gap-3 pb-4 last:pb-0"
                >
                  {index < serieItems.length - 1 ? (
                    <span
                      className="absolute left-[11px] top-7 bottom-0 w-px border-l border-dashed border-stone-300"
                      aria-hidden
                    />
                  ) : null}
                  <span
                    className={`relative z-[1] mt-1 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                      item.estado === "al_dia"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                        : item.estado === "vencida" || item.estado === "parcial"
                          ? "border-amber-300 bg-amber-50 text-amber-900"
                          : "border-[#F26419]/40 bg-[#F26419]/10 text-[#F26419]"
                    }`}
                  >
                    {index + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    {(() => {
                      const editRule = canEditSerieItem(item, index);
                      return (
                        <ItemCard
                          {...itemProps}
                          item={item}
                          intervaloLabel={intervaloSerieLabel(item, index)}
                          editing={editItemId === item.id}
                          onStartEdit={() => startEdit(item)}
                          onCancel={resetEdit}
                          onSave={() => void handleGuardar(item)}
                          onEliminar={() => void handleEliminar(item)}
                          canEdit={editRule.ok}
                          canEliminar={canEliminarItem(item)}
                          editDisabledReason={editRule.motivo || null}
                          actionLabel={
                            editRule.modo === "registrar" || !item.colocada
                              ? "Registrar"
                              : "Editar"
                          }
                        />
                      );
                    })()}
                  </div>
                </li>
              ))}
              {!serieItems.length ? (
                <p className="text-sm text-stone-500">
                  No hay dosis configuradas en este esquema.
                </p>
              ) : null}
            </ol>
          )}
        </section>
      ) : null}

      {!loading && esquema && etapa === "adulto" ? (
        <div className={compact ? "space-y-2" : "space-y-4"}>
          <section className={sectionPad}>
            <div
              className={
                compact
                  ? "border-b border-stone-100 bg-stone-50/80 px-3 py-2"
                  : "mb-3"
              }
            >
              <div className="flex items-center gap-1.5">
                <h4
                  className={`font-semibold text-aguara-ink ${
                    compact ? "text-sm" : "text-base"
                  }`}
                >
                  Adultos · Esenciales
                </h4>
                {preferirAdulto || !compact ? (
                  <HelpHint
                    text={[
                      !compact ? "Vacunas esenciales (anuales)." : null,
                      preferirAdulto
                        ? `Mascota adulta: podés cargar el plan de adultos aunque la serie de ${etiquetaEtapa(esp, "cachorro").toLowerCase()} esté vacía.`
                        : null,
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  />
                ) : null}
              </div>
            </div>
            <div className={compact ? "" : "space-y-2"}>
              {esenciales.map((item) => {
                const permiso = permisoFechaItem(item);
                return (
                  <ItemCard
                    key={item.id}
                    {...itemProps}
                    item={item}
                    denseRow={compact}
                    showAnual
                    editing={editItemId === item.id}
                    onStartEdit={() => startEdit(item)}
                    onCancel={resetEdit}
                    onSave={() => void handleGuardar(item)}
                    onEliminar={() => void handleEliminar(item)}
                    canEdit={permiso.ok}
                    canEliminar={canEliminarItem(item)}
                    editDisabledReason={permiso.motivo || null}
                    actionLabel={
                      permiso.modo === "registrar" || !item.colocada
                        ? "Registrar"
                        : "Editar"
                    }
                  />
                );
              })}
              {!esenciales.length ? (
                <p className={`text-stone-500 ${compact ? "px-3 py-2 text-xs" : "text-sm"}`}>
                  Sin vacunas esenciales configuradas.
                </p>
              ) : null}
            </div>
          </section>

          {opcionales.length ? (
            <section className={sectionPad}>
              <div
                className={
                  compact
                    ? "border-b border-stone-100 bg-stone-50/80 px-3 py-2"
                    : "mb-3"
                }
              >
                <h4
                  className={`font-semibold text-stone-700 ${
                    compact ? "text-sm" : "text-sm"
                  }`}
                >
                  Adultos · Opcionales
                </h4>
              </div>
              <div className={compact ? "" : "space-y-2"}>
                {opcionales.map((item) => {
                  const permiso = permisoFechaItem(item);
                  return (
                    <ItemCard
                      key={item.id}
                      {...itemProps}
                      item={item}
                      denseRow={compact}
                      showAnual
                      editing={editItemId === item.id}
                      onStartEdit={() => startEdit(item)}
                      onCancel={resetEdit}
                      onSave={() => void handleGuardar(item)}
                      onEliminar={() => void handleEliminar(item)}
                      canEdit={permiso.ok}
                      canEliminar={canEliminarItem(item)}
                      editDisabledReason={permiso.motivo || null}
                      actionLabel={
                        permiso.modo === "registrar" || !item.colocada
                          ? "Registrar"
                          : "Editar"
                      }
                    />
                  );
                })}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function estadoBadge(item, compact) {
  const base = compact
    ? "rounded-full px-1.5 py-px text-[10px] font-medium"
    : "rounded-full px-2 py-0.5 text-[11px] font-semibold";
  if (item.estado === "al_dia") {
    return (
      <span className={`${base} bg-emerald-50 text-emerald-800`}>Al día</span>
    );
  }
  if (item.estado === "vencida") {
    return (
      <span className={`${base} bg-amber-50 text-amber-900`}>Vencida</span>
    );
  }
  if (item.estado === "parcial" || item.parcial) {
    return (
      <span className={`${base} bg-amber-50 text-amber-900`}>Parcial</span>
    );
  }
  return (
    <span className={`${base} bg-[#F26419]/12 text-[#c44f10]`}>
      {compact ? "Pendiente" : item.colocada ? "Pendiente" : "Pendiente / Sin colocar"}
    </span>
  );
}

function FechaEditRow({
  compact,
  editFecha,
  setEditFecha,
  editMinFecha = null,
  busy,
  onSave,
  onCancel,
  inline = false,
}) {
  const iso = parseDateToISO(editFecha) || "";
  const label = iso ? formatDateApp(iso) : editFecha || "DD/MM/YY";
  const minIso = editMinFecha ? String(editMinFecha).slice(0, 10) : undefined;
  const btnH = inline || compact ? "h-7 w-7" : "h-8 w-8";
  const fieldH = inline || compact ? "h-7" : "h-8";

  return (
    <div
      className={`flex min-w-0 items-center gap-0.5 ${
        inline ? "shrink-0" : "w-full gap-1"
      }`}
    >
      <div
        className={`relative flex ${fieldH} items-center gap-1 overflow-hidden rounded-md border border-stone-200 bg-white px-1.5 ${
          busy ? "opacity-60" : ""
        } ${inline ? "w-[6.75rem]" : "min-w-0 flex-1 px-2"} ${
          compact || inline ? "text-[11px]" : "text-sm"
        }`}
      >
        <IconCalendar
          className="pointer-events-none h-3.5 w-3.5 shrink-0 text-stone-400"
          aria-hidden
        />
        <span
          className={`pointer-events-none min-w-0 truncate tabular-nums ${
            iso ? "text-aguara-ink" : "text-stone-400"
          }`}
        >
          {label}
        </span>
        <input
          type="date"
          disabled={busy}
          value={iso}
          min={minIso}
          onChange={(e) => {
            let next = e.target.value;
            if (next && minIso && next < minIso) next = minIso;
            setEditFecha(next ? formatDateApp(next) : "");
          }}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.();
            } catch {
              /* ignore */
            }
          }}
          className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
          aria-label={
            minIso
              ? `Elegir fecha (mínimo ${formatDateApp(minIso)})`
              : "Elegir fecha en el calendario"
          }
        />
      </div>
      <button
        type="button"
        className={`inline-flex ${btnH} shrink-0 items-center justify-center rounded-md text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60`}
        disabled={busy}
        title="Guardar"
        aria-label="Guardar fecha"
        onClick={onSave}
      >
        <IconCheck className="h-3.5 w-3.5" />
      </button>
      <button
        type="button"
        className={`inline-flex ${btnH} shrink-0 items-center justify-center rounded-md text-red-600 transition hover:bg-red-50 disabled:opacity-60`}
        disabled={busy}
        title="Cancelar"
        aria-label="Cancelar"
        onClick={onCancel}
      >
        <IconX className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function muestraFechasSeparadas(item) {
  return Boolean(
    item?.parcial || (item?.colocada && item?.modoColocacion === "separado"),
  );
}

function fechaLinea(item, formatDate) {
  if (muestraFechasSeparadas(item)) {
    return null;
  }
  if (item.ultima) {
    return formatDate ? formatDate(item.ultima.fecha) : item.ultima.fecha;
  }
  if (item.fechaEsperada) {
    const f = formatDate
      ? formatDate(item.fechaEsperada)
      : item.fechaEsperada;
    return `próx. ${f}`;
  }
  return null;
}

function ComponentesFechas({ item, formatDate, compact }) {
  if (!muestraFechasSeparadas(item)) return null;
  const rows = item.componentes || [];
  if (!rows.length) return null;
  return (
    <ul className={`mt-0.5 space-y-0.5 ${compact ? "text-[10px]" : "text-[11px]"}`}>
      {rows.map((c) => (
        <li key={c.nombre} className="flex min-w-0 items-baseline gap-1.5 text-stone-500">
          <span className="min-w-0 truncate">{c.nombre}</span>
          <span className="tabular-nums text-stone-600">
            {c.ultima?.fecha
              ? formatDate
                ? formatDate(c.ultima.fecha)
                : c.ultima.fecha
              : "sin fecha"}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ActionIconBtn({
  title,
  onClick,
  disabled,
  danger = false,
  children,
}) {
  return (
    <button
      type="button"
      className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition disabled:opacity-50 ${
        danger
          ? "text-stone-400 hover:bg-red-50 hover:text-red-600"
          : "text-stone-400 hover:bg-stone-100 hover:text-[#F26419]"
      }`}
      disabled={disabled}
      title={title}
      aria-label={title}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function ItemCard({
  item,
  intervaloLabel = null,
  showAnual = false,
  formatDate,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
  editing,
  editFecha,
  setEditFecha,
  editMinFecha = null,
  editSeparado = false,
  editFechasPartes = {},
  setEditFechasPartes,
  onToggleSeparado,
  canUnificarFechas,
  onStartEdit,
  onCancel,
  onSave,
  onEliminar,
  busy,
  canEdit,
  canEliminar = false,
  editDisabledReason = null,
  actionLabel = "Editar",
  compact = false,
  denseRow = false,
  doseIndex = null,
}) {
  const lineaFecha = fechaLinea(item, formatDate);
  const multiple = esItemVacunasMultiples(item);
  const isRegistrar = actionLabel === "Registrar" || !item.colocada;
  const editTitle = isRegistrar ? "Registrar fecha" : "Editar fecha";
  const nombre =
    item.grupo === "serie"
      ? doseIndex != null
        ? item.nombre
        : item.label
      : item.nombre;
  const partes = multiple ? partesNombreEsquemaItem(item.nombre) : [];

  const actions =
    !editing && (canEdit || canEliminar) ? (
      <div className="flex shrink-0 items-center gap-0.5">
        {canEdit ? (
          <ActionIconBtn title={editTitle} disabled={busy} onClick={onStartEdit}>
            {isRegistrar ? (
              <IconCalendar className="h-3.5 w-3.5" />
            ) : (
              <IconEdit className="h-3.5 w-3.5" />
            )}
          </ActionIconBtn>
        ) : null}
        {canEliminar ? (
          <ActionIconBtn
            title="Eliminar vacuna"
            disabled={busy}
            danger
            onClick={onEliminar}
          >
            <IconTrash className="h-3.5 w-3.5" />
          </ActionIconBtn>
        ) : null}
      </div>
    ) : null;

  const editSeparadoActivo = Boolean(editing && multiple && editSeparado);
  const editControls = editing && !editSeparadoActivo ? (
    <FechaEditRow
      compact={denseRow || compact}
      inline={denseRow || compact}
      editFecha={editFecha}
      setEditFecha={setEditFecha}
      editMinFecha={editMinFecha}
      busy={busy}
      onSave={onSave}
      onCancel={onCancel}
    />
  ) : null;

  const mostrarToggleSeparado =
    editing &&
    multiple &&
    (!editSeparado || canUnificarFechas?.(item) !== false);
  const toggleSeparado = mostrarToggleSeparado ? (
      <button
        type="button"
        className={`font-medium text-[#F26419] underline-offset-2 hover:underline disabled:opacity-60 ${
          denseRow || compact ? "text-[10px]" : "text-[11px]"
        }`}
        disabled={busy}
        onClick={() => onToggleSeparado?.(item, !editSeparado)}
      >
        {editSeparado ? "Usar una sola fecha" : "Fechas por separado"}
      </button>
    ) : null;

  const separadoEditor = editSeparadoActivo ? (
    <div className={`mt-1.5 space-y-1 ${denseRow || compact ? "" : "mt-2"}`}>
      {partes.map((parte) => (
        <div key={parte} className="flex min-w-0 items-center gap-1.5">
          <span
            className={`min-w-0 flex-1 truncate text-stone-600 ${
              denseRow || compact ? "text-[10px]" : "text-xs"
            }`}
          >
            {parte}
          </span>
          <FechaSoloPicker
            compact={denseRow || compact}
            value={editFechasPartes[parte] || ""}
            minFecha={editMinFecha}
            busy={busy}
            ariaLabel={`Fecha de ${parte}`}
            onChange={(next) =>
              setEditFechasPartes?.((prev) => ({ ...(prev || {}), [parte]: next }))
            }
          />
        </div>
      ))}
      <div className="flex items-center justify-end gap-0.5 pt-0.5">
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-emerald-700 transition hover:bg-emerald-50 disabled:opacity-60"
          disabled={busy}
          title="Guardar"
          aria-label="Guardar fechas"
          onClick={onSave}
        >
          <IconCheck className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-red-600 transition hover:bg-red-50 disabled:opacity-60"
          disabled={busy}
          title="Cancelar"
          aria-label="Cancelar"
          onClick={onCancel}
        >
          <IconX className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  ) : null;

  const extraFechas = !editing ? (
    <ComponentesFechas item={item} formatDate={formatDate} compact={denseRow || compact} />
  ) : null;

  if (denseRow || compact) {
    return (
      <div
        className={
          denseRow
            ? "border-b border-stone-100 px-2.5 py-1.5 last:border-b-0"
            : "overflow-hidden rounded-lg border border-stone-200 bg-stone-50/60 px-2 py-1.5"
        }
      >
        <div className="flex items-center gap-2">
          {doseIndex != null ? (
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-bold ${
                item.estado === "al_dia"
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : item.estado === "vencida" || item.estado === "parcial"
                    ? "border-amber-300 bg-amber-50 text-amber-900"
                    : "border-[#F26419]/40 bg-[#F26419]/10 text-[#F26419]"
              }`}
            >
              {doseIndex}
            </span>
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5">
              <p className="truncate text-xs font-semibold text-aguara-ink">
                {nombre}
              </p>
              {intervaloLabel ? (
                <span className="text-[10px] text-stone-400">{intervaloLabel}</span>
              ) : null}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
              {estadoBadge(item, true)}
              {showAnual ? (
                <span className="text-[10px] text-stone-500">
                  {item.frecuencia_meses === 12
                    ? "Anual"
                    : item.frecuencia_meses
                      ? `Cada ${item.frecuencia_meses} m`
                      : null}
                </span>
              ) : null}
              {!editing && lineaFecha ? (
                <span
                  className={`text-[10px] tabular-nums ${
                    !item.colocada
                      ? "font-medium text-[#F26419]"
                      : "text-stone-500"
                  }`}
                >
                  {lineaFecha}
                </span>
              ) : null}
            </div>
            {extraFechas}
            {item.nota ? (
              <p className="mt-0.5 line-clamp-1 text-[10px] text-stone-500">
                {item.nota}
              </p>
            ) : null}
            {toggleSeparado}
            {separadoEditor}
          </div>
          {editing && !editSeparadoActivo ? editControls : !editing ? actions : null}
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-xl border border-stone-200 bg-stone-50/50 p-3">
      {intervaloLabel ? (
        <p className="mb-1 text-[11px] font-medium text-stone-500">{intervaloLabel}</p>
      ) : null}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <p className="font-semibold text-aguara-ink">
            {item.grupo === "serie" ? item.label : item.nombre}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            {estadoBadge(item, false)}
            {showAnual ? (
              <span className="text-[11px] text-stone-500">
                {item.frecuencia_meses === 12
                  ? "Anual"
                  : item.frecuencia_meses
                    ? `Cada ${item.frecuencia_meses} meses`
                    : null}
              </span>
            ) : null}
            {!editing && lineaFecha ? (
              <span
                className={`text-xs tabular-nums ${
                  !item.colocada
                    ? "font-medium text-[#F26419]"
                    : "text-stone-600"
                }`}
              >
                {lineaFecha}
              </span>
            ) : null}
          </div>
          {extraFechas}
          {item.nota ? (
            <p className="text-[11px] text-stone-500">{item.nota}</p>
          ) : null}
          {toggleSeparado}
          {separadoEditor}
        </div>
        {editing && !editSeparadoActivo ? editControls : !editing ? actions : null}
      </div>
    </div>
  );
}

function FechaSoloPicker({
  compact,
  value,
  minFecha = null,
  busy,
  ariaLabel,
  onChange,
}) {
  const iso = parseDateToISO(value) || "";
  const label = iso ? formatDateApp(iso) : value || "DD/MM/YY";
  const minIso = minFecha ? String(minFecha).slice(0, 10) : undefined;
  const fieldH = compact ? "h-7" : "h-8";

  return (
    <div
      className={`relative flex ${fieldH} w-[6.75rem] shrink-0 items-center gap-1 overflow-hidden rounded-md border border-stone-200 bg-white px-1.5 ${
        busy ? "opacity-60" : ""
      } ${compact ? "text-[11px]" : "text-sm"}`}
    >
      <IconCalendar
        className="pointer-events-none h-3.5 w-3.5 shrink-0 text-stone-400"
        aria-hidden
      />
      <span
        className={`pointer-events-none min-w-0 truncate tabular-nums ${
          iso ? "text-aguara-ink" : "text-stone-400"
        }`}
      >
        {label}
      </span>
      <input
        type="date"
        disabled={busy}
        value={iso}
        min={minIso}
        onChange={(e) => {
          let next = e.target.value;
          if (next && minIso && next < minIso) next = minIso;
          onChange?.(next ? formatDateApp(next) : "");
        }}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* ignore */
          }
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={ariaLabel || "Elegir fecha"}
      />
    </div>
  );
}
