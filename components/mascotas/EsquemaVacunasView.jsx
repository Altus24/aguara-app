"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  SERIE_VIGENCIA_DIAS,
  cargarEsquemaParaMascota,
  cascadaFechasSerie,
  diasVidaPorDosis,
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

  async function persistItemFecha(item, fecha, proxima_fecha, etapaDestino = etapa) {
    const notasEtapa = notasConEtapaEsquema(item.ultima?.notas || null, etapaDestino);
    const payload = { fecha, proxima_fecha, notas: notasEtapa };
    const ultima = item.ultima;
    if (ultima) {
      if (canUpdateVacuna(ultima) && onActualizarFecha) {
        await onActualizarFecha(ultima, payload);
        return;
      }
      throw new Error(
        "No se puede modificar esta fecha. Solo la clínica puede editarla.",
      );
    }
    if (onRegistrar) {
      await onRegistrar({ nombre: item.nombre, ...payload });
      return;
    }
    throw new Error("No se puede actualizar esta vacuna.");
  }

  /** Registrar fecha nueva vs editar una ya cargada. */
  function permisoFechaItem(item) {
    if (item?.ultima) {
      if (canUpdateVacuna(item.ultima) && onActualizarFecha) {
        return { ok: true, modo: "editar" };
      }
      return {
        ok: false,
        motivo: "Solo la clínica puede modificar fechas ya cargadas.",
      };
    }
    if (onRegistrar) return { ok: true, modo: "registrar" };
    return { ok: false, motivo: "No se puede cargar esta vacuna." };
  }

  async function handleGuardar(item) {
    const fechaISO = parseDateToISO(editFecha);
    if (!fechaISO) {
      showErrorToast("Fecha inválida. Usá el formato DD/MM/YY.");
      return;
    }
    const serieIndex = serieItems.findIndex((it) => it.id === item.id);
    let minFechaSerie = null;
    if (item.grupo === "serie" && serieIndex >= 0) {
      if (strictSerieOrder) {
        const regla = reglaEdicionDosisSerie(serieItems, serieIndex);
        if (!regla.ok) {
          showErrorToast(regla.motivo || "No se puede editar esta dosis.");
          return;
        }
        minFechaSerie = regla.minFecha || null;
      } else {
        minFechaSerie = fechaMinimaDosisSerie(serieItems, serieIndex);
      }
      if (minFechaSerie && fechaISO < minFechaSerie) {
        showErrorToast(
          `La fecha no puede ser anterior a la dosis previa (${formatDateApp(minFechaSerie)}).`,
        );
        return;
      }
    }
    // Solo esta dosis: las siguientes quedan pendientes con fecha esperada en el plan.
    // Si ya había dosis posteriores colocadas, reacomoda sus fechas (sin crear nuevas).
    const cascadaExistentes =
      item.grupo === "serie" && serieIndex >= 0
        ? cascadaFechasSerie(serieItems, serieIndex, fechaISO).filter(
            (step) => step.item?.ultima && canUpdateVacuna(step.item.ultima),
          )
        : [];

    // Puente a adultos solo al registrar/editar la última dosis de la serie.
    // Solo esenciales: opcionales (p. ej. Bordetella) no se marcan al día solas.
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

    const extras =
      cascadaExistentes.length + (fechaAdulto ? adultosPendientes.length : 0);
    const msgConfirm =
      extras > 0
        ? `la fecha de “${item.nombre}” y ajustar ${extras} siguientes del plan`
        : `la fecha de “${item.nombre}”`;
    if (!(await confirmGuardar(msgConfirm))) return;
    setLocalBusy(true);
    try {
      await persistItemFecha(
        item,
        fechaISO,
        proximaFechaParaItem(item, fechaISO, {
          serie: serieItems,
          index: serieIndex >= 0 ? serieIndex : undefined,
        }),
      );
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
    return Boolean(onEliminar && item?.ultima && canUpdateVacuna(item.ultima));
  }

  async function handleEliminar(item) {
    if (!canEliminarItem(item)) return;
    const nombre = item.nombre || item.label || "la vacuna";
    if (!(await confirmEliminar(`la vacuna “${nombre}”`))) return;
    setLocalBusy(true);
    try {
      await onEliminar(item.ultima);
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

  const itemProps = {
    compact,
    formatDate: formatDate || formatDateApp,
    fieldClass,
    primaryBtnClass,
    secondaryBtnClass,
    editFecha,
    setEditFecha,
    editMinFecha,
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
    setEditFecha(formatDateApp(fechaInicial));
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
      {preferirAdulto && etapa === "adulto" ? (
        <p className={`text-stone-500 ${compact ? "text-[11px]" : "text-xs"}`}>
          Mascota adulta: podés cargar el plan de adultos aunque la serie de{" "}
          {etiquetaEtapa(esp, "cachorro").toLowerCase()} esté vacía.
        </p>
      ) : null}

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
                        : item.estado === "vencida"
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
              <h4
                className={`font-semibold text-aguara-ink ${
                  compact ? "text-sm" : "text-base"
                }`}
              >
                Adultos · Esenciales
              </h4>
              {!compact ? (
                <p className="text-[11px] text-stone-500">Vacunas esenciales (anuales)</p>
              ) : null}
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

function fechaLinea(item, formatDate) {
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
  const isRegistrar = actionLabel === "Registrar" || !item.colocada;
  const editTitle = isRegistrar ? "Registrar fecha" : "Editar fecha";
  const nombre =
    item.grupo === "serie"
      ? doseIndex != null
        ? item.nombre
        : item.label
      : item.nombre;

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

  const editControls = editing ? (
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
                  : item.estado === "vencida"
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
            {item.nota ? (
              <p className="mt-0.5 line-clamp-1 text-[10px] text-stone-500">
                {item.nota}
              </p>
            ) : null}
          </div>
          {editing ? editControls : actions}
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
          {item.nota ? (
            <p className="text-[11px] text-stone-500">{item.nota}</p>
          ) : null}
        </div>
        {editing ? editControls : actions}
      </div>
    </div>
  );
}
