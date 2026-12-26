"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import { IconEdit, IconPlus, IconTrash } from "@/components/panel/icons";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  SERIE_VIGENCIA_DIAS,
  cargarEsquemaClinica,
  createEsquemaItem,
  diasVidaPorDosis,
  etiquetaEtapa,
  getDefaultEsquema,
  guardarEsquemasEspecie,
  normalizarEspecieEsquema,
  normalizarVigenciaSerieItems,
  sortItems,
  vigenciaSerieItem,
} from "@/lib/chapitas/esquemaVacunacion";

const fieldClass =
  "w-full rounded-md border border-stone-200 bg-white px-2 py-1 text-xs text-aguara-ink outline-none focus:border-[#F26419]/40 focus:ring-2 focus:ring-[#F26419]/15";
const nombreFieldClass =
  "w-full min-w-0 rounded-md border border-stone-200 bg-white px-2 py-1 text-[11px] leading-snug text-aguara-ink outline-none focus:border-[#F26419]/40 focus:ring-2 focus:ring-[#F26419]/15";
const primaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#F26419] px-3 py-2 text-sm font-semibold text-white hover:bg-[#d95712] disabled:opacity-60";
const secondaryBtnClass =
  "inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 disabled:opacity-60";

function cloneEsquema(esquema) {
  return {
    ...esquema,
    items: sortItems(esquema?.items || []).map((it) => ({ ...it })),
  };
}

function moveItem(items, from, to) {
  if (to < 0 || to >= items.length) return items;
  const next = [...items];
  const [row] = next.splice(from, 1);
  next.splice(to, 0, row);
  return sortItems(next.map((it, i) => ({ ...it, orden: i })));
}

function DoseRowCompact({
  item,
  index,
  total,
  diasVida,
  vigencia,
  onChange,
  onMove,
  onRemove,
}) {
  const esPrimera = index === 0;
  const esUltima = index === total - 1;

  return (
    <div className="grid grid-cols-[1.75rem_minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 border-b border-stone-100 px-2 py-1.5 last:border-b-0 sm:grid-cols-[1.75rem_minmax(10rem,2.2fr)_4rem_4.25rem_5.25rem_auto] sm:gap-x-2">
      <div className="flex flex-col gap-0.5">
        <button
          type="button"
          className="rounded border border-stone-200 px-1 py-0 text-[9px] leading-none text-stone-400 hover:bg-stone-50 disabled:opacity-30"
          disabled={index === 0}
          onClick={() => onMove(index, index - 1)}
          title="Subir"
        >
          ▲
        </button>
        <button
          type="button"
          className="rounded border border-stone-200 px-1 py-0 text-[9px] leading-none text-stone-400 hover:bg-stone-50 disabled:opacity-30"
          disabled={index >= total - 1}
          onClick={() => onMove(index, index + 1)}
          title="Bajar"
        >
          ▼
        </button>
      </div>

      <div className="min-w-0 flex items-center gap-1.5">
        <span className="shrink-0 text-[10px] font-semibold tabular-nums text-stone-400">
          {index + 1}ª
        </span>
        <input
          className={nombreFieldClass}
          value={item.nombre}
          onChange={(e) => onChange({ ...item, nombre: e.target.value })}
          placeholder="Vacuna / dosis"
          title={item.nombre || "Vacuna / dosis"}
        />
      </div>

      <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:contents">
        {esPrimera ? (
          <span className="text-[11px] text-stone-400 sm:text-center">Inicio</span>
        ) : (
          <label className="flex items-center gap-1 text-[11px] text-stone-500 sm:justify-center">
            <span className="sm:hidden">Intervalo</span>
            <input
              type="number"
              min={1}
              className={`${fieldClass} w-14 text-center`}
              value={item.intervalo_dias ?? SERIE_VIGENCIA_DIAS}
              onChange={(e) =>
                onChange({
                  ...item,
                  intervalo_dias:
                    e.target.value === "" ? SERIE_VIGENCIA_DIAS : Number(e.target.value),
                })
              }
              title="Días desde la dosis anterior"
            />
            <span className="hidden sm:inline">d</span>
          </label>
        )}

        <span className="text-[11px] tabular-nums text-stone-500 sm:text-center">
          {diasVida != null ? `${diasVida} d` : "—"}
        </span>

        {esUltima ? (
          <OptionCombobox
            className={`${fieldClass} w-[5.5rem]`}
            value={item.frecuencia_meses ?? 12}
            onChange={(e) =>
              onChange({ ...item, frecuencia_meses: Number(e.target.value) })
            }
            title="Vigencia de la última dosis"
          >
            <option value={6}>6 meses</option>
            <option value={12}>Anual</option>
            <option value={24}>24 meses</option>
            <option value={36}>36 meses</option>
          </OptionCombobox>
        ) : (
          <span
            className="rounded bg-stone-100 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-stone-600 sm:text-center"
            title="Vigencia hasta la siguiente dosis"
          >
            {vigencia?.label || `${SERIE_VIGENCIA_DIAS} días`}
          </span>
        )}
      </div>

      <button
        type="button"
        className="justify-self-end rounded p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
        onClick={() => onRemove(item.id)}
        title="Eliminar dosis"
      >
        <IconTrash className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

function AdultoRowCompact({ item, onChange, onRemove }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b border-stone-100 px-2 py-1.5 last:border-b-0 sm:grid-cols-[minmax(10rem,2fr)_7.5rem_minmax(0,1fr)_auto]">
      <input
        className={nombreFieldClass}
        value={item.nombre}
        onChange={(e) => onChange({ ...item, nombre: e.target.value })}
        placeholder="Nombre de la vacuna"
        title={item.nombre || "Nombre de la vacuna"}
      />
      <OptionCombobox
        className={fieldClass}
        value={item.frecuencia_meses ?? 12}
        onChange={(e) => onChange({ ...item, frecuencia_meses: Number(e.target.value) })}
      >
        <option value={6}>Cada 6 meses</option>
        <option value={12}>Anual</option>
        <option value={24}>Cada 24 meses</option>
        <option value={36}>Cada 36 meses</option>
      </OptionCombobox>
      <input
        className={`${fieldClass} col-span-2 sm:col-span-1`}
        value={item.nota || ""}
        onChange={(e) => onChange({ ...item, nota: e.target.value || null })}
        placeholder="Nota opcional"
        title={item.nota || "Nota opcional"}
      />
      <button
        type="button"
        className="justify-self-end rounded p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
        onClick={() => onRemove(item.id)}
        title="Eliminar"
      >
        <IconTrash className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export default function EsquemaVacunacionConfig({ clinicaId }) {
  const [especie, setEspecie] = useState("perro");
  const [cachorro, setCachorro] = useState(() => getDefaultEsquema("perro", "cachorro"));
  const [adulto, setAdulto] = useState(() => getDefaultEsquema("perro", "adulto"));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editInicio, setEditInicio] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(
    async (esp) => {
      setLoading(true);
      setError("");
      setMessage("");
      setEditInicio(false);
      try {
        const pack = await cargarEsquemaClinica(clinicaId, esp);
        if (pack.schemaMissing) {
          setError(
            "Falta ejecutar supabase/chapitas/84_clinica_esquema_vacunacion.sql en Supabase. Mientras tanto se muestran los defaults.",
          );
        }
        setCachorro(
          cloneEsquema({
            ...pack.cachorro,
            items: normalizarVigenciaSerieItems(pack.cachorro.items),
          }),
        );
        setAdulto(cloneEsquema(pack.adulto));
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo cargar el esquema.");
        setCachorro(
          cloneEsquema({
            ...getDefaultEsquema(esp, "cachorro"),
            items: normalizarVigenciaSerieItems(getDefaultEsquema(esp, "cachorro").items),
          }),
        );
        setAdulto(cloneEsquema(getDefaultEsquema(esp, "adulto")));
      } finally {
        setLoading(false);
      }
    },
    [clinicaId],
  );

  useEffect(() => {
    void load(especie);
  }, [especie, load]);

  function updateSerieItem(id, next) {
    setCachorro((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? next : it)),
    }));
  }

  function updateAdultoItem(id, next) {
    setAdulto((prev) => ({
      ...prev,
      items: prev.items.map((it) => (it.id === id ? next : it)),
    }));
  }

  async function handleGuardar() {
    if (
      !(await confirmGuardar(
        `los esquemas de vacunación de ${especie === "gato" ? "gatos" : "perros"}`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await guardarEsquemasEspecie(clinicaId, especie, {
        cachorro: {
          inicio_dias: cachorro.inicio_dias,
          inicio_label: cachorro.inicio_label,
          items: sortItems(cachorro.items),
        },
        adulto: {
          inicio_dias: adulto.inicio_dias,
          inicio_label: adulto.inicio_label,
          items: sortItems(adulto.items),
        },
      });
      setMessage(
        "Esquemas guardados. Aplican a pacientes nuevos; los carnets existentes no se modifican.",
      );
      await load(especie);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCancelar() {
    await load(especie);
    setMessage("Cambios descartados.");
  }

  const serie = sortItems(cachorro.items).filter((it) => it.grupo === "serie");
  const esenciales = sortItems(adulto.items).filter((it) => it.grupo === "esencial");
  const opcionales = sortItems(adulto.items).filter((it) => it.grupo === "opcional");
  const vidaMap = diasVidaPorDosis(cachorro);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <h3 className="text-base font-semibold text-aguara-ink">
            Esquemas de Vacunación
          </h3>
          <HelpHint
            text={`Serie cachorro: vigencia ${SERIE_VIGENCIA_DIAS} días entre dosis; la última pasa a refuerzo anual. Los cambios aplican a pacientes nuevos; no alteran el plan de mascotas ya existentes.`}
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryBtnClass}
            disabled={saving || loading}
            onClick={() => void handleGuardar()}
          >
            {saving ? "Guardando…" : "Guardar cambios"}
          </button>
          <button
            type="button"
            className={secondaryBtnClass}
            disabled={saving || loading}
            onClick={() => void handleCancelar()}
          >
            Cancelar
          </button>
        </div>
      </div>

      <div className="flex gap-1 rounded-lg border border-stone-200 bg-stone-50 p-0.5">
        {[
          { id: "perro", label: "Perros" },
          { id: "gato", label: "Gatos" },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`flex-1 rounded-md px-3 py-1.5 text-sm font-medium transition ${
              especie === tab.id
                ? "bg-white text-[#F26419] shadow-sm"
                : "text-stone-600 hover:text-stone-900"
            }`}
            onClick={() => setEspecie(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {error ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          {error}
        </p>
      ) : null}
      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
          {message}
        </p>
      ) : null}

      {loading ? (
        <p className="text-sm text-stone-500">Cargando esquemas…</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {/* Cachorros */}
          <section className="overflow-hidden rounded-xl border border-stone-200 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 bg-stone-50/80 px-3 py-2">
              <div>
                <h4 className="text-sm font-semibold text-aguara-ink">
                  {etiquetaEtapa(especie, "cachorro")}
                </h4>
                <p className="text-[11px] text-stone-500">
                  Inicio:{" "}
                  {cachorro.inicio_label ||
                    (cachorro.inicio_dias != null
                      ? `${cachorro.inicio_dias} días de vida`
                      : "sin definir")}
                </p>
              </div>
              <button
                type="button"
                className={`${secondaryBtnClass} !px-2 !py-1 text-xs`}
                onClick={() => setEditInicio((v) => !v)}
              >
                <IconEdit className="h-3.5 w-3.5" />
                Inicio
              </button>
            </div>

            {editInicio ? (
              <div className="flex flex-wrap gap-2 border-b border-stone-100 bg-white px-3 py-2">
                <label className="text-[11px] text-stone-600">
                  Días (1ª dosis)
                  <input
                    type="number"
                    min={0}
                    className={`${fieldClass} mt-0.5 w-24`}
                    value={cachorro.inicio_dias ?? ""}
                    onChange={(e) =>
                      setCachorro((prev) => ({
                        ...prev,
                        inicio_dias:
                          e.target.value === "" ? null : Number(e.target.value),
                      }))
                    }
                  />
                </label>
                <label className="min-w-[10rem] flex-1 text-[11px] text-stone-600">
                  Etiqueta
                  <input
                    className={`${fieldClass} mt-0.5`}
                    value={cachorro.inicio_label || ""}
                    onChange={(e) =>
                      setCachorro((prev) => ({
                        ...prev,
                        inicio_label: e.target.value || null,
                      }))
                    }
                    placeholder="45 días de vida"
                  />
                </label>
              </div>
            ) : null}

            <div className="hidden border-b border-stone-100 bg-stone-50/50 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-stone-400 sm:grid sm:grid-cols-[1.75rem_minmax(10rem,2.2fr)_4rem_4.25rem_5.25rem_auto] sm:gap-x-2">
              <span />
              <span>Vacuna</span>
              <span className="text-center">Intervalo</span>
              <span className="text-center">A los</span>
              <span className="text-center">Vigencia</span>
              <span />
            </div>

            <div>
              {serie.map((item, index) => (
                <DoseRowCompact
                  key={item.id}
                  item={item}
                  index={index}
                  total={serie.length}
                  diasVida={vidaMap.get(item.id)}
                  vigencia={vigenciaSerieItem(serie, index)}
                  onChange={(next) => updateSerieItem(item.id, next)}
                  onMove={(from, to) => {
                    setCachorro((prev) => {
                      const moved = moveItem(
                        sortItems(prev.items).filter((it) => it.grupo === "serie"),
                        from,
                        to,
                      );
                      return {
                        ...prev,
                        items: normalizarVigenciaSerieItems(
                          moved.concat(prev.items.filter((it) => it.grupo !== "serie")),
                        ),
                      };
                    });
                  }}
                  onRemove={(id) =>
                    setCachorro((prev) => ({
                      ...prev,
                      items: normalizarVigenciaSerieItems(
                        prev.items.filter((it) => it.id !== id),
                      ),
                    }))
                  }
                />
              ))}
              {!serie.length ? (
                <p className="px-3 py-3 text-xs text-stone-500">Sin dosis en la serie.</p>
              ) : null}
            </div>

            <button
              type="button"
              className="flex w-full items-center justify-center gap-1 border-t border-dashed border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 hover:text-[#F26419]"
              onClick={() =>
                setCachorro((prev) => {
                  const baseNombre =
                    normalizarEspecieEsquema(especie) === "gato"
                      ? "Triple Felina"
                      : "Quíntuple";
                  return {
                    ...prev,
                    items: normalizarVigenciaSerieItems([
                      ...prev.items,
                      createEsquemaItem({
                        grupo: "serie",
                        nombre: baseNombre,
                        intervalo_dias: SERIE_VIGENCIA_DIAS,
                        frecuencia_meses: 12,
                        orden: prev.items.length,
                      }),
                    ]),
                  };
                })
              }
            >
              <IconPlus className="h-3.5 w-3.5" />
              Agregar dosis
            </button>
          </section>

          {/* Adultos */}
          <section className="space-y-3">
            <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
              <div className="border-b border-stone-100 bg-stone-50/80 px-3 py-2">
                <h4 className="text-sm font-semibold text-aguara-ink">
                  Adultos · Esenciales
                </h4>
              </div>
              <div>
                {esenciales.map((item) => (
                  <AdultoRowCompact
                    key={item.id}
                    item={item}
                    onChange={(next) => updateAdultoItem(item.id, next)}
                    onRemove={(id) =>
                      setAdulto((prev) => ({
                        ...prev,
                        items: prev.items.filter((it) => it.id !== id),
                      }))
                    }
                  />
                ))}
              </div>
              <button
                type="button"
                className="flex w-full items-center justify-center gap-1 border-t border-dashed border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 hover:text-[#F26419]"
                onClick={() =>
                  setAdulto((prev) => ({
                    ...prev,
                    items: sortItems([
                      ...prev.items,
                      createEsquemaItem({
                        grupo: "esencial",
                        nombre: "Nueva vacuna",
                        frecuencia_meses: 12,
                        orden: prev.items.length,
                      }),
                    ]),
                  }))
                }
              >
                <IconPlus className="h-3.5 w-3.5" />
                Agregar esencial
              </button>
            </div>

            <div className="overflow-hidden rounded-xl border border-stone-200 bg-white">
              <div className="border-b border-stone-100 bg-stone-50/80 px-3 py-2">
                <h4 className="text-sm font-semibold text-aguara-ink">
                  Adultos · Opcionales
                </h4>
              </div>
              <div>
                {opcionales.map((item) => (
                  <AdultoRowCompact
                    key={item.id}
                    item={item}
                    onChange={(next) => updateAdultoItem(item.id, next)}
                    onRemove={(id) =>
                      setAdulto((prev) => ({
                        ...prev,
                        items: prev.items.filter((it) => it.id !== id),
                      }))
                    }
                  />
                ))}
                {!opcionales.length ? (
                  <p className="px-3 py-2 text-xs text-stone-400">Ninguna opcional.</p>
                ) : null}
              </div>
              <button
                type="button"
                className="flex w-full items-center justify-center gap-1 border-t border-dashed border-stone-200 px-3 py-2 text-xs font-medium text-stone-600 hover:bg-stone-50 hover:text-[#F26419]"
                onClick={() =>
                  setAdulto((prev) => ({
                    ...prev,
                    items: sortItems([
                      ...prev.items,
                      createEsquemaItem({
                        grupo: "opcional",
                        nombre: "Vacuna opcional",
                        frecuencia_meses: 12,
                        orden: prev.items.length,
                      }),
                    ]),
                  }))
                }
              >
                <IconPlus className="h-3.5 w-3.5" />
                Agregar opcional
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
