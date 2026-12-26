'use client';

import HelpHint from "@/components/shared/HelpHint";
import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useState } from 'react';
import { confirmAccion, confirmEliminar, confirmGuardar } from '@/lib/confirmAction';
import { formatDateTime } from '@/lib/dateFormat';
import { generateChapitaQrSvg } from '@/lib/chapitas/chapitaQr';
import {
  hydrateAdminQrConfig,
  persistAdminQrConfig,
} from '@/lib/chapitas/adminQrConfig';
import {
  DEFAULT_QR_ESTILO,
  LOGO_CENTRO_PCT_MAX,
  LOGO_CENTRO_PCT_MIN,
  LOGO_VERTICAL_PCT_DEFAULT,
  LOGO_VERTICAL_PCT_MAX,
  LOGO_VERTICAL_PCT_MIN,
  NOMBRE_ESPACIO_PX_MAX,
  NOMBRE_ESPACIO_PX_MIN,
  NOMBRE_TAMANO_PX_MAX,
  NOMBRE_TAMANO_PX_MIN,
  QR_ECC_OPTIONS,
  QR_NOMBRE_POSICIONES,
  QR_TAMANO_CM_MAX,
  QR_TAMANO_CM_MIN,
  QR_TAMANO_CM_STEP,
  QR_VERTICAL_ALTO_CM,
  QR_VERTICAL_ANCHO_CM,
  QR_VERTICAL_LADO_CM_DEFAULT,
  QR_VERTICAL_LADO_CM_MAX,
  QR_VERTICAL_LADO_CM_MIN,
  QR_VERTICAL_LADO_CM_STEP,
  applyLogoVerticalPreset,
  deleteQrPlantilla,
  getActivePlantillaId,
  loadQrEstilo,
  loadQrPlantillas,
  normalizeQrEstilo,
  saveQrEstilo,
  saveQrPlantilla,
  setActivePlantillaId,
} from '@/lib/chapitas/qrEstilo';

const PREVIEW_ID = 'preview-estilo';

const SUBTABS = [
  { id: 'editar', label: 'Editar' },
  { id: 'plantillas', label: 'Plantillas guardadas' },
];

export default function QrEstiloSection({ onSaved }) {
  const [subTab, setSubTab] = useState('editar');
  const [form, setForm] = useState(() => normalizeQrEstilo(DEFAULT_QR_ESTILO));
  const [plantillas, setPlantillas] = useState([]);
  const [activePlantillaId, setActiveId] = useState(null);
  const [editingPlantillaId, setEditingPlantillaId] = useState(null);
  const [nombrePlantilla, setNombrePlantilla] = useState('');
  const [previewSvg, setPreviewSvg] = useState('');
  const [previewLive, setPreviewLive] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  function applyLocalState() {
    const estilo = loadQrEstilo();
    setForm(estilo);
    setPlantillas(loadQrPlantillas());
    const activeId = getActivePlantillaId();
    setActiveId(activeId);
    if (activeId) {
      const active = loadQrPlantillas().find((p) => p.id === activeId);
      if (active) setNombrePlantilla(active.nombre);
    } else {
      setNombrePlantilla('');
    }
  }

  useEffect(() => {
    let cancelled = false;
    applyLocalState();
    (async () => {
      try {
        await hydrateAdminQrConfig();
        if (!cancelled) applyLocalState();
      } catch {
        /* seguir con local */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function syncSharedConfig() {
    try {
      await persistAdminQrConfig();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Se guardó en esta PC, pero no se pudo sincronizar con las demás.',
      );
    }
  }

  useEffect(() => {
    if (!previewLive || subTab !== 'editar') return undefined;
    let cancelled = false;
    const estilo = normalizeQrEstilo(form);
    setPreviewLoading(true);
    const timer = setTimeout(async () => {
      try {
        const svg = await generateChapitaQrSvg(PREVIEW_ID, estilo);
        if (!cancelled) setPreviewSvg(svg);
      } catch {
        if (!cancelled) setPreviewSvg('');
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    }, 160);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [form, previewLive, subTab]);

  function refreshPlantillas() {
    setPlantillas(loadQrPlantillas());
  }

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }));
    setSavedMsg('');
    setErrorMsg('');
  }

  function toggleLogoVertical(checked) {
    setSavedMsg('');
    setErrorMsg('');
    if (checked) {
      setForm((prev) => applyLogoVerticalPreset(prev));
      return;
    }
    setForm((prev) =>
      normalizeQrEstilo({
        ...prev,
        logo_vertical: false,
        logo_porcentaje: Math.min(
          LOGO_CENTRO_PCT_MAX,
          Math.max(LOGO_CENTRO_PCT_MIN, prev.logo_porcentaje ?? 18),
        ),
      }),
    );
  }

  async function runPreview() {
    setPreviewLive(true);
    setPreviewLoading(true);
    setErrorMsg('');
    try {
      const svg = await generateChapitaQrSvg(PREVIEW_ID, normalizeQrEstilo(form));
      setPreviewSvg(svg);
    } catch {
      setPreviewSvg('');
      setErrorMsg('No se pudo generar la vista previa.');
    } finally {
      setPreviewLoading(false);
    }
  }

  async function handleSaveActivo(e) {
    e.preventDefault();
    if (!(await confirmGuardar('el estilo activo del QR'))) return;
    const next = saveQrEstilo(form);
    setForm(next);
    await syncSharedConfig();
    setSavedMsg(
      'Estilo activo guardado (sincronizado). Los ZIP y descargas nuevas usarán estos valores.',
    );
    onSaved?.(next);
  }

  async function handleReset() {
    const next = saveQrEstilo(DEFAULT_QR_ESTILO);
    setForm(next);
    setActivePlantillaId(null);
    setActiveId(null);
    setEditingPlantillaId(null);
    setNombrePlantilla('');
    await syncSharedConfig();
    setSavedMsg('Estilo restablecido a los valores por defecto.');
    onSaved?.(next);
  }

  async function handleAplicarPlantilla(plantilla) {
    const next = normalizeQrEstilo(plantilla.estilo);
    setForm(next);
    setActivePlantillaId(plantilla.id);
    setActiveId(plantilla.id);
    setEditingPlantillaId(null);
    setNombrePlantilla(plantilla.nombre);
    const saved = saveQrEstilo(next);
    await syncSharedConfig();
    setSavedMsg(`Plantilla “${plantilla.nombre}” aplicada como estilo activo.`);
    setErrorMsg('');
    onSaved?.(saved);
  }

  function handleEditarPlantilla(plantilla) {
    const next = normalizeQrEstilo(plantilla.estilo);
    setForm(next);
    setEditingPlantillaId(plantilla.id);
    setActivePlantillaId(plantilla.id);
    setActiveId(plantilla.id);
    setNombrePlantilla(plantilla.nombre);
    setSubTab('editar');
    setPreviewLive(true);
    setSavedMsg(`Editando “${plantilla.nombre}”. Cambiá los valores y tocá “Guardar cambios”.`);
    setErrorMsg('');
  }

  function handleCancelarEdicion() {
    setEditingPlantillaId(null);
    setNombrePlantilla('');
    setSavedMsg('Edición cancelada.');
    setErrorMsg('');
    setSubTab('plantillas');
  }

  async function handleGuardarPlantilla() {
    const name = nombrePlantilla.trim();
    if (!name) {
      setErrorMsg('Indicá un nombre para la plantilla.');
      return;
    }

    const sameName = plantillas.find(
      (p) =>
        p.nombre.toLowerCase() === name.toLowerCase() &&
        p.id !== editingPlantillaId
    );

    if (sameName) {
      if (
        !(await confirmAccion(
          `Ya existe una plantilla llamada “${sameName.nombre}”. ¿Querés sobrescribirla?`,
        ))
      ) {
        return;
      }
      try {
        const saved = saveQrPlantilla(name, form, sameName.id);
        const nextEstilo = saveQrEstilo(form);
        await syncSharedConfig();
        refreshPlantillas();
        setActiveId(saved.id);
        setEditingPlantillaId(null);
        setNombrePlantilla('');
        setForm(nextEstilo);
        setSavedMsg(`Plantilla “${saved.nombre}” sobrescrita.`);
        setErrorMsg('');
        onSaved?.(nextEstilo);
        setSubTab('plantillas');
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la plantilla.');
      }
      return;
    }

    try {
      const saved = saveQrPlantilla(name, form, null);
      const nextEstilo = saveQrEstilo(form);
      await syncSharedConfig();
      refreshPlantillas();
      setActiveId(saved.id);
      setEditingPlantillaId(null);
      setNombrePlantilla('');
      setForm(nextEstilo);
      setSavedMsg(`Plantilla “${saved.nombre}” creada.`);
      setErrorMsg('');
      onSaved?.(nextEstilo);
      setSubTab('plantillas');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la plantilla.');
    }
  }

  async function handleGuardarCambiosEdicion() {
    if (!editingPlantillaId) {
      setErrorMsg('No hay una plantilla en edición.');
      return;
    }
    const editing = plantillas.find((p) => p.id === editingPlantillaId);
    if (!editing) {
      setErrorMsg('La plantilla en edición ya no existe.');
      setEditingPlantillaId(null);
      return;
    }

    const name = nombrePlantilla.trim() || editing.nombre;
    const conflict = plantillas.find(
      (p) => p.id !== editingPlantillaId && p.nombre.toLowerCase() === name.toLowerCase()
    );
    if (conflict) {
      setErrorMsg(`Ya existe otra plantilla llamada “${conflict.nombre}”. Elegí otro nombre.`);
      return;
    }

    try {
      const saved = saveQrPlantilla(name, form, editingPlantillaId);
      const nextEstilo = saveQrEstilo(form);
      await syncSharedConfig();
      refreshPlantillas();
      setActiveId(saved.id);
      setEditingPlantillaId(null);
      setNombrePlantilla('');
      setForm(nextEstilo);
      setSavedMsg(`Cambios de “${saved.nombre}” guardados.`);
      setErrorMsg('');
      onSaved?.(nextEstilo);
      setSubTab('plantillas');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar los cambios.');
    }
  }

  async function handleEliminarPlantilla(id) {
    const item = plantillas.find((p) => p.id === id);
    if (!item) return;
    if (!(await confirmEliminar(`la plantilla “${item.nombre}”`))) return;
    const next = deleteQrPlantilla(id);
    await syncSharedConfig();
    setPlantillas(next);
    if (activePlantillaId === id) {
      setActiveId(null);
    }
    if (editingPlantillaId === id) {
      setEditingPlantillaId(null);
      setNombrePlantilla('');
    }
    setSavedMsg(`Plantilla “${item.nombre}” eliminada.`);
  }

  const estiloNorm = normalizeQrEstilo(form);
  const plantillaEnEdicion = plantillas.find((p) => p.id === editingPlantillaId);
  // Escala visual: el marco de preview = máximo 4×4 cm; el QR ocupa el % real.
  const previewScaleW = Math.min(
    1,
    Math.max(0.05, estiloNorm.tamano_ancho_cm / QR_TAMANO_CM_MAX),
  );
  const previewScaleH = Math.min(
    1,
    Math.max(0.05, estiloNorm.tamano_alto_cm / QR_TAMANO_CM_MAX),
  );

  return (
    <div className="mb-10 space-y-6">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xl font-semibold text-blue-700">Personalizar QR</h2>
        <HelpHint text="Marca oficial: módulos rounded (#0F172A), ojos naranja (#E05A17), logo circular o vertical (chapita 2×4 cm), ECC H y tipografía Inter Bold con tracking amplio. Definí el tamaño en cm, guardá plantillas y usá la vista previa antes de exportar." />
      </div>

      <div className="flex flex-wrap gap-2">
        {SUBTABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setSubTab(item.id)}
            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
              subTab === item.id
                ? 'bg-blue-700 text-white'
                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
            }`}
          >
            {item.id === 'plantillas'
              ? `${item.label} (${plantillas.length})`
              : item.label}
          </button>
        ))}
      </div>

      {savedMsg && subTab === 'plantillas' ? (
        <p className="text-sm text-green-700">{savedMsg}</p>
      ) : null}

      {subTab === 'plantillas' ? (
        <div className="rounded-lg bg-white p-6 shadow-md">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <h3 className="text-lg font-semibold text-blue-700">Plantillas guardadas</h3>
              <HelpHint text="Cada guardado con un nombre nuevo crea una plantilla aparte. Si todavía no hay plantillas, andá a Editar, configurá el QR y usá “Guardar como nueva”." />
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingPlantillaId(null);
                setNombrePlantilla('');
                setSubTab('editar');
              }}
              className="rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800"
            >
              Nueva desde el editor
            </button>
          </div>

          {plantillas.length === 0 ? (
            <p className="text-sm text-gray-500">Todavía no hay plantillas.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {plantillas.map((p) => {
                const e = normalizeQrEstilo(p.estilo);
                const isActive = activePlantillaId === p.id;
                const isEditing = editingPlantillaId === p.id;
                return (
                  <li
                    key={p.id}
                    className={`flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between ${
                      isEditing || isActive ? 'bg-blue-50/60 -mx-2 px-2 rounded-md' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-gray-900">
                        {p.nombre}
                        {isEditing ? (
                          <span className="ml-2 text-xs font-normal text-amber-700">
                            (editando)
                          </span>
                        ) : isActive ? (
                          <span className="ml-2 text-xs font-normal text-blue-700">
                            (estilo activo)
                          </span>
                        ) : null}
                      </p>
                      <p className="text-sm text-gray-600">
                        {(e.tamano_ancho_cm ?? e.tamano_cm)}×
                        {(e.tamano_alto_cm ?? e.tamano_cm)} cm
                        {e.logo_vertical ? ' · vertical' : ''}
                        {e.logo_vertical
                          ? ` · QR ${e.qr_vertical_lado_cm}×${e.qr_vertical_lado_cm} cm`
                          : ''}{' '}
                        · nombre {e.mostrar_texto === false ? 'off' : e.nombre_posicion} · logo{' '}
                        {e.mostrar_logo === false
                          ? 'off'
                          : e.logo_vertical
                            ? `abajo ${e.logo_porcentaje}%`
                            : `${e.logo_porcentaje}%`}{' '}
                        · ECC {e.complejidad}
                        {e.mostrar_texto !== false && e.texto_marca
                          ? ` · “${e.texto_marca}”`
                          : ''}
                      </p>
                      {p.actualizado_en ? (
                        <p className="text-xs text-gray-400">
                          Actualizada{' '}
                          {formatDateTime(p.actualizado_en)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditarPlantilla(p)}
                        className="rounded-md bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
                      >
                        Editar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleAplicarPlantilla(p)}
                        className="rounded-md border border-blue-600 px-3 py-1.5 text-sm font-medium text-blue-700 hover:bg-blue-50"
                      >
                        Aplicar
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEliminarPlantilla(p.id)}
                        className="rounded-md border border-red-200 px-3 py-1.5 text-sm text-red-700 hover:bg-red-50"
                      >
                        Eliminar
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch">
          <form
            onSubmit={handleSaveActivo}
            className="w-full space-y-5 rounded-lg bg-white p-6 shadow-md lg:max-h-[70vh] lg:min-w-0 lg:w-[min(420px,42%)] lg:flex-none lg:overflow-y-auto"
          >
            <div
              className={`rounded-md border p-3 space-y-3 ${
                plantillaEnEdicion
                  ? 'border-amber-200 bg-amber-50/70'
                  : 'border-blue-100 bg-blue-50/60'
              }`}
            >
              {plantillaEnEdicion ? (
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-amber-900">
                        Editando plantilla
                      </p>
                      <HelpHint text="Podés renombrarla abajo." label="Ayuda: Editando plantilla" />
                    </div>
                    <p className="text-xs text-amber-800">
                      Original: {plantillaEnEdicion.nombre}.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCancelarEdicion}
                    className="text-xs text-amber-900 underline"
                  >
                    Cancelar edición
                  </button>
                </div>
              ) : null}
              <label className="block">
                <span className="mb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                  {plantillaEnEdicion ? 'Nombre de la plantilla' : 'Nombre de la nueva plantilla'}
                  <HelpHint
                    text={
                      plantillaEnEdicion
                        ? '“Guardar cambios” actualiza esta plantilla. “Guardar como nueva” crea otra sin tocar la original.'
                        : 'Desde “Plantillas guardadas” podés editar una existente con el botón Editar.'
                    }
                    label="Ayuda: Plantilla"
                  />
                </span>
                <input
                  type="text"
                  maxLength={60}
                  value={nombrePlantilla}
                  onChange={(e) => {
                    setNombrePlantilla(e.target.value);
                    setErrorMsg('');
                  }}
                  placeholder="Ej. Identificador 3 cm clásico"
                  className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                {plantillaEnEdicion ? (
                  <button
                    type="button"
                    onClick={handleGuardarCambiosEdicion}
                    className="rounded-md bg-amber-700 px-3 py-2 text-sm font-medium text-white hover:bg-amber-800"
                  >
                    Guardar cambios
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={handleGuardarPlantilla}
                  className="rounded-md bg-blue-700 px-3 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Guardar como nueva
                </button>
                <button
                  type="button"
                  onClick={runPreview}
                  className="rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-white"
                >
                  {previewLive ? 'Actualizar vista previa' : 'Vista previa'}
                </button>
              </div>
            </div>

            <fieldset>
              <legend className="mb-2 text-sm font-medium text-gray-700">
                Tamaño final (ancho × alto)
              </legend>
              <div className="space-y-4">
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Ancho (cm)
                  </span>
                  <input
                    type="range"
                    min={QR_TAMANO_CM_MIN}
                    max={QR_TAMANO_CM_MAX}
                    step={QR_TAMANO_CM_STEP}
                    value={form.tamano_ancho_cm ?? DEFAULT_QR_ESTILO.tamano_ancho_cm}
                    onChange={(e) => updateField('tamano_ancho_cm', Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-500">{QR_TAMANO_CM_MIN}</span>
                    <input
                      type="number"
                      min={QR_TAMANO_CM_MIN}
                      max={QR_TAMANO_CM_MAX}
                      step={QR_TAMANO_CM_STEP}
                      value={form.tamano_ancho_cm ?? DEFAULT_QR_ESTILO.tamano_ancho_cm}
                      onChange={(e) => updateField('tamano_ancho_cm', Number(e.target.value))}
                      className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm"
                    />
                    <span className="text-xs text-gray-500">{QR_TAMANO_CM_MAX}</span>
                  </div>
                </label>
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    Alto (cm)
                  </span>
                  <input
                    type="range"
                    min={QR_TAMANO_CM_MIN}
                    max={QR_TAMANO_CM_MAX}
                    step={QR_TAMANO_CM_STEP}
                    value={form.tamano_alto_cm ?? DEFAULT_QR_ESTILO.tamano_alto_cm}
                    onChange={(e) => updateField('tamano_alto_cm', Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-500">{QR_TAMANO_CM_MIN}</span>
                    <input
                      type="number"
                      min={QR_TAMANO_CM_MIN}
                      max={QR_TAMANO_CM_MAX}
                      step={QR_TAMANO_CM_STEP}
                      value={form.tamano_alto_cm ?? DEFAULT_QR_ESTILO.tamano_alto_cm}
                      onChange={(e) => updateField('tamano_alto_cm', Number(e.target.value))}
                      className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm"
                    />
                    <span className="text-xs text-gray-500">{QR_TAMANO_CM_MAX}</span>
                  </div>
                </label>
              </div>
              <div className="mt-2 flex items-start gap-1.5">
                <p className="text-xs text-gray-500">
                  {estiloNorm.tamano_ancho_cm} × {estiloNorm.tamano_alto_cm} cm · ≈{' '}
                  {estiloNorm.tamano_final_w} × {estiloNorm.tamano_final_h} px a 300 DPI.
                </p>
                <HelpHint
                  text={
                    form.logo_vertical
                      ? `Modelo vertical (preset ${QR_VERTICAL_ANCHO_CM}×${QR_VERTICAL_ALTO_CM} cm). El tamaño de la chapita y el del QR se ajustan por separado.`
                      : 'El QR se estira para llenar ese espacio (puede quedar más ancho que alto).'
                  }
                  label="Ayuda: Tamaño"
                />
              </div>
            </fieldset>

            <div className="space-y-3 rounded-md border border-orange-100 bg-orange-50/60 p-3">
              <label className="flex items-start gap-2 text-sm font-medium text-gray-800">
                <input
                  type="checkbox"
                  className="mt-0.5 rounded border-gray-300 text-blue-700 focus:ring-blue-600"
                  checked={form.logo_vertical === true}
                  onChange={(e) => toggleLogoVertical(e.target.checked)}
                />
                <span className="flex items-center gap-1.5">
                  Logo vertical (chapita {QR_VERTICAL_ANCHO_CM}×{QR_VERTICAL_ALTO_CM} cm)
                  <HelpHint
                    text={`QR arriba, “AGUARÁ APP” al medio y el zorro abajo. Al activarlo aplica el tamaño ${QR_VERTICAL_ANCHO_CM}×${QR_VERTICAL_ALTO_CM} cm (modificable).`}
                    label="Ayuda: Logo vertical"
                  />
                </span>
              </label>

              {form.logo_vertical ? (
                <fieldset className="space-y-3 border-t border-orange-100/80 pt-3">
                  <legend className="flex items-center gap-1.5 text-sm font-medium text-gray-800">
                    Tamaño del QR (solo vertical)
                    <HelpHint text="Ancho y alto en cm, siempre iguales (proporción cuadrada)." label="Ayuda: Tamaño del QR" />
                  </legend>
                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">
                      Ancho × alto del QR (cm)
                    </span>
                    <input
                      type="range"
                      min={QR_VERTICAL_LADO_CM_MIN}
                      max={Math.min(
                        QR_VERTICAL_LADO_CM_MAX,
                        estiloNorm.tamano_ancho_cm,
                        estiloNorm.tamano_alto_cm * 0.75,
                      )}
                      step={QR_VERTICAL_LADO_CM_STEP}
                      value={form.qr_vertical_lado_cm ?? QR_VERTICAL_LADO_CM_DEFAULT}
                      onChange={(e) =>
                        updateField('qr_vertical_lado_cm', Number(e.target.value))
                      }
                      className="w-full accent-orange-600"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-gray-500">
                        {QR_VERTICAL_LADO_CM_MIN}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={QR_VERTICAL_LADO_CM_MIN}
                          max={QR_VERTICAL_LADO_CM_MAX}
                          step={QR_VERTICAL_LADO_CM_STEP}
                          value={form.qr_vertical_lado_cm ?? QR_VERTICAL_LADO_CM_DEFAULT}
                          onChange={(e) =>
                            updateField('qr_vertical_lado_cm', Number(e.target.value))
                          }
                          className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm"
                          aria-label="Ancho del QR en cm"
                        />
                        <span className="text-sm text-gray-500">×</span>
                        <input
                          type="number"
                          min={QR_VERTICAL_LADO_CM_MIN}
                          max={QR_VERTICAL_LADO_CM_MAX}
                          step={QR_VERTICAL_LADO_CM_STEP}
                          value={form.qr_vertical_lado_cm ?? QR_VERTICAL_LADO_CM_DEFAULT}
                          onChange={(e) =>
                            updateField('qr_vertical_lado_cm', Number(e.target.value))
                          }
                          className="w-20 rounded-md border border-gray-300 px-2 py-1 text-sm"
                          aria-label="Alto del QR en cm"
                        />
                        <span className="text-sm text-gray-600">cm</span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {QR_VERTICAL_LADO_CM_MAX}
                      </span>
                    </div>
                  </label>
                  <div className="flex items-center gap-1.5">
                    <p className="text-xs text-gray-500">
                      QR {estiloNorm.qr_vertical_lado_cm}×{estiloNorm.qr_vertical_lado_cm} cm
                    </p>
                    <HelpHint text="Escuadras finas en las 4 esquinas de la chapita." label="Ayuda: QR vertical" />
                  </div>
                </fieldset>
              ) : null}
            </div>

            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-blue-700 focus:ring-blue-600"
                      checked={form.mostrar_texto !== false}
                      onChange={(e) => updateField('mostrar_texto', e.target.checked)}
                    />
                    Mostrar texto de marca
                  </label>
                  {form.mostrar_texto === false ? (
                    <HelpHint
                      text="El QR se genera sin el texto de marca. El patrón usa todo el alto disponible."
                      label="Ayuda: Texto de marca"
                    />
                  ) : form.logo_vertical ? (
                    <HelpHint
                      text="En el modelo vertical el texto queda fijo entre el QR y el logo."
                      label="Ayuda: Texto de marca"
                    />
                  ) : null}
                </div>
                {form.mostrar_texto !== false ? (
                  <button
                    type="button"
                    className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50"
                    onClick={() => updateField('mostrar_texto', false)}
                  >
                    Quitar texto
                  </button>
                ) : (
                  <button
                    type="button"
                    className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-50"
                    onClick={() => updateField('mostrar_texto', true)}
                  >
                    Restaurar texto
                  </button>
                )}
              </div>
              {form.mostrar_texto !== false ? (
                <>
                  {!form.logo_vertical ? (
                    <fieldset>
                      <legend className="mb-2 text-sm font-medium text-gray-700">
                        Posición del nombre
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {QR_NOMBRE_POSICIONES.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => updateField('nombre_posicion', opt.id)}
                            className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                              form.nombre_posicion === opt.id
                                ? 'bg-blue-700 text-white'
                                : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  ) : null}

                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">
                      Tamaño del nombre (px)
                    </span>
                    <input
                      type="range"
                      min={NOMBRE_TAMANO_PX_MIN}
                      max={NOMBRE_TAMANO_PX_MAX}
                      step={1}
                      value={form.nombre_tamano ?? DEFAULT_QR_ESTILO.nombre_tamano}
                      onChange={(e) => updateField('nombre_tamano', Number(e.target.value))}
                      className="w-full accent-blue-700"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-gray-500">{NOMBRE_TAMANO_PX_MIN}</span>
                      <input
                        type="number"
                        min={NOMBRE_TAMANO_PX_MIN}
                        max={NOMBRE_TAMANO_PX_MAX}
                        value={form.nombre_tamano ?? DEFAULT_QR_ESTILO.nombre_tamano}
                        onChange={(e) => updateField('nombre_tamano', Number(e.target.value))}
                        className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm"
                      />
                      <span className="text-xs text-gray-500">{NOMBRE_TAMANO_PX_MAX}</span>
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">
                      Espacio entre nombre y QR (px)
                    </span>
                    <input
                      type="range"
                      min={NOMBRE_ESPACIO_PX_MIN}
                      max={NOMBRE_ESPACIO_PX_MAX}
                      step={1}
                      value={form.nombre_espacio ?? DEFAULT_QR_ESTILO.nombre_espacio}
                      onChange={(e) => updateField('nombre_espacio', Number(e.target.value))}
                      className="w-full accent-blue-700"
                    />
                    <div className="mt-1 flex items-center justify-between gap-2">
                      <span className="text-xs text-gray-500">{NOMBRE_ESPACIO_PX_MIN}</span>
                      <input
                        type="number"
                        min={NOMBRE_ESPACIO_PX_MIN}
                        max={NOMBRE_ESPACIO_PX_MAX}
                        value={form.nombre_espacio ?? DEFAULT_QR_ESTILO.nombre_espacio}
                        onChange={(e) => updateField('nombre_espacio', Number(e.target.value))}
                        className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm"
                      />
                      <span className="text-xs text-gray-500">{NOMBRE_ESPACIO_PX_MAX}</span>
                    </div>
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-sm font-medium text-gray-700">
                      Texto de marca
                    </span>
                    <input
                      type="text"
                      maxLength={40}
                      value={form.texto_marca}
                      onChange={(e) => updateField('texto_marca', e.target.value)}
                      className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
                      placeholder="AGUARÁ APP"
                    />
                  </label>
                </>
              ) : null}
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
                    <input
                      type="checkbox"
                      className="rounded border-gray-300 text-blue-700 focus:ring-blue-600"
                      checked={form.mostrar_logo !== false}
                      onChange={(e) => updateField('mostrar_logo', e.target.checked)}
                    />
                    {form.logo_vertical
                      ? 'Mostrar logo Aguará abajo'
                      : 'Mostrar logo Aguará en el centro'}
                  </label>
                  {form.mostrar_logo === false ? (
                    <HelpHint
                      text={
                        form.logo_vertical
                          ? 'La chapita se genera sin el zorro inferior. Guardá el estilo activo para aplicarlo a las tiradas.'
                          : 'El QR se genera sin imagen central. Guardá el estilo activo para aplicarlo a las tiradas.'
                      }
                      label="Ayuda: Logo"
                    />
                  ) : null}
                </div>
                {form.mostrar_logo !== false ? (
                  <button
                    type="button"
                    className="rounded-md border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-red-700 transition hover:bg-red-50"
                    onClick={() => updateField('mostrar_logo', false)}
                  >
                    Quitar logo
                  </button>
                ) : (
                  <button
                    type="button"
                    className="rounded-md border border-blue-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-700 transition hover:bg-blue-50"
                    onClick={() => updateField('mostrar_logo', true)}
                  >
                    Restaurar logo
                  </button>
                )}
              </div>
              {form.mostrar_logo !== false ? (
                <label className="block">
                  <span className="mb-1 block text-sm font-medium text-gray-700">
                    {form.logo_vertical
                      ? 'Tamaño del logo (% del ancho)'
                      : 'Tamaño del logo (% del QR)'}
                  </span>
                  <input
                    type="range"
                    min={form.logo_vertical ? LOGO_VERTICAL_PCT_MIN : LOGO_CENTRO_PCT_MIN}
                    max={form.logo_vertical ? LOGO_VERTICAL_PCT_MAX : LOGO_CENTRO_PCT_MAX}
                    step={1}
                    value={
                      form.logo_porcentaje ??
                      (form.logo_vertical ? LOGO_VERTICAL_PCT_DEFAULT : 20)
                    }
                    onChange={(e) => updateField('logo_porcentaje', Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-xs text-gray-500">
                      {form.logo_vertical ? LOGO_VERTICAL_PCT_MIN : LOGO_CENTRO_PCT_MIN}%
                    </span>
                    <div className="flex items-center gap-1">
                      <input
                        type="number"
                        min={form.logo_vertical ? LOGO_VERTICAL_PCT_MIN : LOGO_CENTRO_PCT_MIN}
                        max={form.logo_vertical ? LOGO_VERTICAL_PCT_MAX : LOGO_CENTRO_PCT_MAX}
                        value={
                          form.logo_porcentaje ??
                          (form.logo_vertical ? LOGO_VERTICAL_PCT_DEFAULT : 20)
                        }
                        onChange={(e) => updateField('logo_porcentaje', Number(e.target.value))}
                        className="w-24 rounded-md border border-gray-300 px-2 py-1 text-sm"
                      />
                      <span className="text-sm text-gray-600">%</span>
                    </div>
                    <span className="text-xs text-gray-500">
                      {form.logo_vertical ? LOGO_VERTICAL_PCT_MAX : LOGO_CENTRO_PCT_MAX}%
                    </span>
                  </div>
                </label>
              ) : null}
            </div>

            <label className="block">
              <span className="mb-1 block text-sm font-medium text-gray-700">
                Estilo de módulos
              </span>
              <OptionCombobox
                value={form.modulos_estilo || 'rounded'}
                onChange={(e) => updateField('modulos_estilo', e.target.value)}
                className="w-full rounded-md border border-gray-300 px-3 py-2 text-sm"
              >
                <option value="rounded">Rounded (oficial · Opción B)</option>
                <option value="square">Cuadrados clásicos</option>
              </OptionCombobox>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-gray-700">Color módulos</span>
                <input
                  type="color"
                  value={form.color_modulos || '#0F172A'}
                  onChange={(e) => updateField('color_modulos', e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-md border border-gray-300 bg-white p-1"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-gray-700">Color ojos</span>
                <input
                  type="color"
                  value={form.color_ojos || '#E05A17'}
                  onChange={(e) => updateField('color_ojos', e.target.value)}
                  className="h-10 w-full cursor-pointer rounded-md border border-gray-300 bg-white p-1"
                />
              </label>
            </div>

            <fieldset>
              <legend className="mb-2 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                Complejidad del patrón
                <HelpHint
                  text={QR_ECC_OPTIONS.map((opt) => `${opt.label}: ${opt.hint}`).join('. ') + '.'}
                  label="Ayuda: Complejidad del patrón"
                />
              </legend>
              <div className="space-y-2">
                {QR_ECC_OPTIONS.map((opt) => (
                  <label
                    key={opt.id}
                    className={`flex cursor-pointer items-start gap-3 rounded-md border px-3 py-2 text-sm transition ${
                      form.complejidad === opt.id
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-200'
                    }`}
                  >
                    <input
                      type="radio"
                      name="complejidad"
                      value={opt.id}
                      checked={form.complejidad === opt.id}
                      onChange={() => updateField('complejidad', opt.id)}
                      className="mt-1 accent-blue-700"
                    />
                    <span className="font-medium text-gray-800">{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-wrap gap-3 pt-2">
              <button
                type="submit"
                className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
              >
                Usar como estilo activo
              </button>
              <button
                type="button"
                onClick={handleReset}
                className="rounded-md border border-gray-300 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50"
              >
                Restablecer
              </button>
            </div>
            {savedMsg ? <p className="text-sm text-green-700">{savedMsg}</p> : null}
            {errorMsg ? <p className="text-sm text-red-600">{errorMsg}</p> : null}
          </form>

          <div className="flex w-full flex-col rounded-lg bg-white p-4 shadow-md lg:min-h-[70vh] lg:min-w-0 lg:flex-1 xl:p-6">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h3 className="text-sm font-semibold text-gray-800">Vista previa</h3>
                <HelpHint text="Tocá Vista previa para ver el QR. Después se actualiza en tiempo real al cambiar valores." />
              </div>
              <button
                type="button"
                onClick={runPreview}
                className="rounded-md bg-blue-700 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-800"
              >
                {previewLive ? 'Actualizar' : 'Vista previa'}
              </button>
            </div>

            {!previewLive && !previewSvg ? (
              <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-3 rounded-md border border-dashed border-gray-200 bg-gray-50 p-4 text-center lg:min-h-0">
                <p className="text-sm text-gray-500">Todavía no hay vista previa.</p>
                <button
                  type="button"
                  onClick={runPreview}
                  className="rounded-md bg-blue-700 px-4 py-2 text-sm font-medium text-white hover:bg-blue-800"
                >
                  Vista previa
                </button>
              </div>
            ) : (
              <div className="flex min-h-[320px] flex-1 flex-col items-center justify-center gap-2 rounded-md border border-dashed border-gray-200 bg-gray-50 p-3 lg:min-h-0">
                {previewLoading && !previewSvg ? (
                  <p className="text-sm text-gray-500">Generando…</p>
                ) : previewSvg ? (
                  <>
                    {/* Marco = máximo 4×4 cm; el QR ocupa el mismo % que ancho/alto. */}
                    <div
                      className="relative w-full max-w-[min(100%,520px)]"
                      style={{ aspectRatio: '1 / 1' }}
                    >
                      <div
                        className="pointer-events-none absolute inset-0 rounded-sm border border-dashed border-gray-300/80"
                        title={`Referencia ${QR_TAMANO_CM_MAX}×${QR_TAMANO_CM_MAX} cm`}
                        aria-hidden
                      />
                      <div
                        className="absolute left-1/2 top-1/2 overflow-hidden rounded-sm bg-white shadow-sm ring-1 ring-gray-200 [&_svg]:block [&_svg]:h-full [&_svg]:w-full"
                        style={{
                          width: `${previewScaleW * 100}%`,
                          height: `${previewScaleH * 100}%`,
                          transform: 'translate(-50%, -50%)',
                        }}
                        dangerouslySetInnerHTML={{ __html: previewSvg }}
                      />
                    </div>
                    <p className="text-[11px] text-gray-400">
                      Escala relativa al máximo {QR_TAMANO_CM_MAX}×{QR_TAMANO_CM_MAX} cm ·{' '}
                      {estiloNorm.tamano_ancho_cm}×{estiloNorm.tamano_alto_cm} cm
                    </p>
                  </>
                ) : (
                  <p className="text-sm text-gray-500">No se pudo generar la vista previa.</p>
                )}
              </div>
            )}

            <p className="mt-3 text-xs text-gray-500">
              {estiloNorm.tamano_ancho_cm}×{estiloNorm.tamano_alto_cm} cm
              {estiloNorm.logo_vertical ? ' · vertical' : ''}
              {estiloNorm.logo_vertical
                ? ` · QR ${estiloNorm.qr_vertical_lado_cm}×${estiloNorm.qr_vertical_lado_cm} cm`
                : ''}{' '}
              · nombre{' '}
              {estiloNorm.mostrar_texto === false
                ? 'off'
                : estiloNorm.logo_vertical
                  ? 'entre QR y logo'
                  : form.nombre_posicion}
              {estiloNorm.mostrar_texto !== false
                ? ` · gap ${estiloNorm.nombre_espacio}px`
                : ''}{' '}
              · logo{' '}
              {estiloNorm.mostrar_logo === false
                ? 'off'
                : estiloNorm.logo_vertical
                  ? `abajo ${estiloNorm.logo_porcentaje}%`
                  : `${estiloNorm.logo_porcentaje}%`}{' '}
              · ECC {form.complejidad}
              {previewLive ? ' · actualización en vivo' : ''}
              {previewLoading ? ' · regenerando…' : ''}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
