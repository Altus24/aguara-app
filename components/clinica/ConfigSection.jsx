"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import SignaturePad from "@/components/clinica/SignaturePad";
import PanelVistaPreferida from "@/components/shared/PanelVistaPreferida";
import ReadField from "@/components/shared/ReadField";
import { confirmEliminar } from "@/lib/confirmAction";
import {
  Field,
  cardClass,
  fieldClass,
  formatTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { IconEdit, IconEye, IconPlus, IconTrash } from "@/components/clinica/v3/icons";
import { V3Modal, V3PageHeader, v3PrimaryBtn, v3SecondaryBtn } from "@/components/clinica/v3/ui";
import {
  actualizarVeterinario,
  crearVeterinario,
  eliminarVeterinario,
  listarVeterinarios,
} from "@/lib/chapitas/clinicaOps";
import {
  ESPECIALIDADES_VET,
  formatEspecialidades,
  normalizeEspecialidades,
  opcionesEspecialidad,
  parseEspecialidades,
} from "@/lib/chapitas/especialidadesVet";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  ESPECIES_CLINICA,
  etiquetasEspeciesAceptadas,
  normalizeEspeciesAceptadas,
  normalizeEspeciesOtros,
} from "@/lib/chapitas/especiesClinica";
import {
  ciudadesDeProvincia,
  normalizeZonasCobertura,
  provinciaPorDefecto,
  provinciasDisponibles,
} from "@/lib/chapitas/ubicacionesAr";
import {
  DIAS_SEMANA,
  actualizarClinica,
  actualizarHorario,
  actualizarServicio,
  crearHorarios,
  crearServicio,
  eliminarHorario,
  eliminarServicio,
  esServicioGeneral,
  esServicioVacunacion,
  guardarServiciosDeVeterinario,
  listarHorarios,
  listarIdsServiciosDeVeterinario,
  listarServicios,
  listarServiciosDeVeterinario,
  listarServiciosGenerales,
  subirLogoClinica,
} from "@/lib/chapitas/clinicas";
import ConfigPagosPanel from "@/components/clinica/ConfigPagosPanel";
import RecetaConfigPanel from "@/components/clinica/RecetaConfigPanel";
import { useClinicAccess } from "@/context/ClinicAccessContext";

const SUBTABS = [
  { id: "ubicacion", label: "Perfil" },
  { id: "receta", label: "Receta" },
  { id: "horarios", label: "Horario" },
  { id: "servicios", label: "Servicios" },
  { id: "vets", label: "Veterinarios" },
  { id: "pagos", label: "Pagos" },
];

const CONFIG_TAB_KEY = "aguara_clinica_config_tab";
const CONFIG_TAB_IDS = new Set(SUBTABS.map((item) => item.id));

function readConfigTab() {
  if (typeof window === "undefined") return "ubicacion";
  try {
    const stored = window.sessionStorage.getItem(CONFIG_TAB_KEY);
    return CONFIG_TAB_IDS.has(stored) ? stored : "ubicacion";
  } catch {
    return "ubicacion";
  }
}

export default function ConfigSection({ clinica, onSaved, compactHeader = false }) {
  const [tab, setTab] = useState(readConfigTab);
  const { canConfig } = useClinicAccess();

  function selectTab(next) {
    setTab(next);
    try {
      window.sessionStorage.setItem(CONFIG_TAB_KEY, next);
    } catch {
      /* ignore */
    }
  }

  const content = (
    <>
      {!canConfig && tab !== "pagos" ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Acceso en solo lectura: podés consultar la configuración, pero no modificarla hasta
          renovar el plan.
        </p>
      ) : null}
      <div className={!canConfig && tab !== "pagos" ? "pointer-events-none opacity-70" : undefined}>
        {tab === "ubicacion" ? <Ubicacion clinica={clinica} onSaved={onSaved} /> : null}
        {tab === "receta" ? <RecetaConfigPanel clinica={clinica} onSaved={onSaved} /> : null}
        {tab === "vets" ? <Veterinarios clinicaId={clinica.id} /> : null}
        {tab === "servicios" ? <Servicios clinicaId={clinica.id} /> : null}
        {tab === "horarios" ? <Horarios clinicaId={clinica.id} /> : null}
      </div>
      {tab === "pagos" ? <ConfigPagosPanel clinica={clinica} /> : null}
    </>
  );

  if (compactHeader) {
    return (
      <div className="config-v3 space-y-6">
        <V3PageHeader
          title="Configuración"
          subtitle="Perfil, receta, horarios, servicios, equipo y pagos"
        />
        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {SUBTABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`px-4 py-2 text-sm font-medium transition ${
                tab === item.id
                  ? "border-b-2 border-[#f37021] text-[#f37021]"
                  : "text-slate-500 hover:text-slate-800"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
        {content}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold text-aguara-ink">Configuración</h2>
        <p className="text-sm text-stone-500">Datos del local, equipo y servicios</p>
      </div>
      <div className="flex flex-wrap gap-2">
        {SUBTABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTab(item.id)}
            className={`rounded-lg px-3 py-1.5 text-sm font-medium ${
              tab === item.id
                ? "bg-aguara-orange text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      {content}
    </div>
  );
}

function buildClinicaPerfilForm(clinica) {
  const sinLocal = Boolean(clinica.sin_local_comercial);
  return {
    nombre: clinica.nombre || "",
    telefono: clinica.telefono || "",
    direccion: clinica.direccion || "",
    sin_local_comercial: sinLocal,
    zonas_cobertura: normalizeZonasCobertura(
      clinica.zonas_cobertura?.length
        ? clinica.zonas_cobertura
        : sinLocal && clinica.ciudad
          ? clinica.ciudad.split(",")
          : [],
    ),
    especies_aceptadas: normalizeEspeciesAceptadas(clinica.especies_aceptadas),
    especies_otros: normalizeEspeciesOtros(clinica.especies_otros, clinica.especies_aceptadas),
    especialidades: normalizeEspecialidades(clinica.especialidades),
    especialidad_otra: "",
    mostrar_otra_especialidad: false,
    ciudad: clinica.ciudad || "",
    provincia: clinica.provincia || provinciaPorDefecto(),
    descripcion: clinica.descripcion || "",
    maps_url: clinica.maps_url || "",
    permite_citas_tutor: clinica.permite_citas_tutor !== false,
  };
}

function clinicaPerfilCompleto(clinica) {
  if (!String(clinica?.nombre || "").trim() || !String(clinica?.telefono || "").trim()) {
    return false;
  }
  if (clinica.sin_local_comercial) {
    const zonas = normalizeZonasCobertura(
      clinica.zonas_cobertura?.length
        ? clinica.zonas_cobertura
        : clinica.ciudad
          ? String(clinica.ciudad).split(",")
          : [],
    );
    return zonas.length > 0;
  }
  return Boolean(String(clinica.direccion || "").trim() && String(clinica.ciudad || "").trim());
}

function Ubicacion({ clinica, onSaved }) {
  const [form, setForm] = useState(() => buildClinicaPerfilForm(clinica));
  const [logoUrl, setLogoUrl] = useState(clinica.logo_url || "");
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState(clinica.logo_url || "");
  const [quitarLogo, setQuitarLogo] = useState(false);
  const logoInputRef = useRef(null);
  const logoPreviewRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(() => !clinicaPerfilCompleto(clinica));
  const clinicaIdRef = useRef(clinica.id);

  const provincias = useMemo(() => provinciasDisponibles(), []);
  const ciudades = useMemo(() => ciudadesDeProvincia(form.provincia), [form.provincia]);
  const especialidadesOpts = useMemo(
    () => opcionesEspecialidad(form.especialidades),
    [form.especialidades],
  );
  const [espAbiertasClinica, setEspAbiertasClinica] = useState(false);

  function resetFromClinica(next = clinica) {
    const catalog = new Set(opcionesEspecialidad());
    const parsed = normalizeEspecialidades(next.especialidades);
    const known = parsed.filter((e) => catalog.has(e));
    const custom = parsed.filter((e) => !catalog.has(e));
    setForm({
      ...buildClinicaPerfilForm(next),
      especialidades: known,
      especialidad_otra: custom.join(", "),
      mostrar_otra_especialidad: custom.length > 0,
    });
    setLogoUrl(next.logo_url || "");
    setLogoPreview(next.logo_url || "");
    setLogoFile(null);
    setQuitarLogo(false);
    setEspAbiertasClinica(false);
    if (logoInputRef.current) logoInputRef.current.value = "";
    setError("");
    setMessage("");
  }

  useEffect(() => {
    resetFromClinica(clinica);
    // Solo forzar edición al cambiar de clínica o en el primer mount si falta completar.
    // Tras guardar, onSaved actualiza `clinica` y no debe reabrir el formulario.
    if (clinicaIdRef.current !== clinica.id) {
      clinicaIdRef.current = clinica.id;
      setEditing(!clinicaPerfilCompleto(clinica));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinica.id, clinica.logo_url, clinica.nombre, clinica.telefono, clinica.direccion, clinica.sin_local_comercial, clinica.ciudad, clinica.provincia, clinica.zonas_cobertura, clinica.especies_aceptadas, clinica.especies_otros, clinica.especialidades, clinica.descripcion, clinica.maps_url, clinica.permite_citas_tutor]);

  useEffect(() => {
    return () => {
      if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
    };
  }, []);

  function onLogoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setError("El logo tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("El logo no puede superar 2 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
    const url = URL.createObjectURL(file);
    logoPreviewRef.current = url;
    setLogoFile(file);
    setLogoPreview(url);
    setQuitarLogo(false);
  }

  function cancelEdit() {
    if (logoPreviewRef.current) {
      URL.revokeObjectURL(logoPreviewRef.current);
      logoPreviewRef.current = null;
    }
    resetFromClinica(clinica);
    setEditing(false);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await confirmGuardar("el perfil de la clínica"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      let nextLogoUrl = logoUrl || null;
      if (quitarLogo) nextLogoUrl = null;
      else if (logoFile) nextLogoUrl = await subirLogoClinica(clinica.id, logoFile);

      const sinLocal = Boolean(form.sin_local_comercial);
      const zonas = normalizeZonasCobertura(form.zonas_cobertura);
      if (!sinLocal && !form.direccion.trim()) {
        throw new Error("Ingresá la dirección del local o marcá “Sin local comercial”.");
      }
      if (sinLocal && !zonas.length) {
        throw new Error("Seleccioná al menos un departamento como zona de cobertura.");
      }
      if (!sinLocal && !form.ciudad.trim()) {
        throw new Error("Seleccioná la ciudad / departamento.");
      }
      const especies = normalizeEspeciesAceptadas(form.especies_aceptadas);
      const especiesOtros = normalizeEspeciesOtros(form.especies_otros, especies);
      if (especies.includes("otros") && !especiesOtros) {
        throw new Error("Indicá qué especies incluye “Otros”.");
      }
      const especialidadesSel = [...(form.especialidades || [])];
      const otraEsp = String(form.especialidad_otra || "").trim();
      if (form.mostrar_otra_especialidad && otraEsp) {
        especialidadesSel.push(...parseEspecialidades(otraEsp));
      }
      const updated = await actualizarClinica(clinica.id, {
        nombre: form.nombre.trim(),
        telefono: form.telefono.trim(),
        direccion: sinLocal ? "" : form.direccion.trim(),
        sin_local_comercial: sinLocal,
        zonas_cobertura: sinLocal ? zonas : [],
        especies_aceptadas: especies,
        especies_otros: especiesOtros || null,
        especialidades: normalizeEspecialidades(especialidadesSel),
        ciudad: sinLocal ? zonas.join(", ") : form.ciudad.trim(),
        provincia: form.provincia.trim(),
        descripcion: form.descripcion.trim() || null,
        maps_url: form.maps_url.trim() || null,
        permite_citas_tutor: Boolean(form.permite_citas_tutor),
        logo_url: nextLogoUrl,
      });
      setLogoUrl(updated.logo_url || "");
      setLogoPreview(updated.logo_url || "");
      setLogoFile(null);
      setQuitarLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
      setForm(buildClinicaPerfilForm(updated));
      onSaved?.(updated);
      setMessage("Perfil guardado.");
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  const zonasVista = normalizeZonasCobertura(
    clinica.zonas_cobertura?.length
      ? clinica.zonas_cobertura
      : clinica.sin_local_comercial && clinica.ciudad
        ? String(clinica.ciudad).split(",")
        : [],
  );

  return (
    <div className="space-y-4">
      <PanelVistaPreferida audience="clinica" audienceId={clinica.id} />

      {!editing ? (
        <div className={`${cardClass} space-y-4`}>
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="min-w-0 font-semibold text-aguara-ink">Datos de la clínica</h3>
              <button
                type="button"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                title="Editar perfil"
                aria-label="Editar datos de la clínica"
                onClick={() => setEditing(true)}
              >
                <IconEdit className="h-4 w-4" />
              </button>
            </div>
            <p className="mt-1 text-sm text-stone-500">
              Información actual. Tocá el lápiz para modificarla.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 border-b border-stone-100 pb-4">
            {clinica.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinica.logo_url}
                alt={`Logo de ${clinica.nombre || "la clínica"}`}
                className="h-20 w-20 rounded-xl border border-stone-200 bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-400">
                Sin logo
              </div>
            )}
            <div className="min-w-0">
              <p className="text-lg font-semibold text-aguara-ink">{clinica.nombre || "—"}</p>
              <p className="text-sm text-stone-600">{clinica.telefono || "Sin teléfono"}</p>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <ReadField label="Modalidad" value={clinica.sin_local_comercial ? "Sin local comercial (a domicilio)" : "Con local comercial"} />
            {!clinica.sin_local_comercial ? (
              <ReadField label="Dirección" value={clinica.direccion} className="sm:col-span-2" />
            ) : (
              <ReadField label="Zonas de cobertura" value={zonasVista} className="sm:col-span-2" />
            )}
            <ReadField label="Provincia" value={clinica.provincia} />
            {!clinica.sin_local_comercial ? (
              <ReadField label="Ciudad / departamento" value={clinica.ciudad} />
            ) : null}
            <ReadField label="Google Maps" className="sm:col-span-2">
              {clinica.maps_url ? (
                <a
                  href={clinica.maps_url}
                  target="_blank"
                  rel="noreferrer"
                  className="break-all text-sm text-aguara-orange underline-offset-2 hover:underline"
                >
                  {clinica.maps_url}
                </a>
              ) : (
                <p className="text-sm text-aguara-ink">—</p>
              )}
            </ReadField>
            <ReadField label="Descripción" value={clinica.descripcion} className="sm:col-span-2" />
            <div className="space-y-4 sm:col-span-2">
              <ReadField label="Especialidades">
                {(() => {
                  const list = normalizeEspecialidades(clinica.especialidades);
                  if (!list.length) {
                    return <p className="text-sm text-aguara-ink">—</p>;
                  }
                  return (
                    <ul className="mt-0.5 space-y-0.5 text-sm text-aguara-ink">
                      {list.map((esp) => (
                        <li key={esp}>{esp}</li>
                      ))}
                    </ul>
                  );
                })()}
              </ReadField>
              <ReadField label="Especies que acepta">
                {(() => {
                  const list = etiquetasEspeciesAceptadas(
                    clinica.especies_aceptadas,
                    clinica.especies_otros,
                  );
                  if (!list.length) {
                    return <p className="text-sm text-aguara-ink">—</p>;
                  }
                  return (
                    <ul className="mt-0.5 space-y-0.5 text-sm text-aguara-ink">
                      {list.map((esp) => (
                        <li key={esp}>{esp}</li>
                      ))}
                    </ul>
                  );
                })()}
              </ReadField>
            </div>
            <ReadField
              label="Turnos online"
              value={
                clinica.permite_citas_tutor === false
                  ? "Los tutores no pueden solicitar ni reprogramar turnos"
                  : "Los tutores pueden solicitar / reprogramar turnos"
              }
              className="sm:col-span-2"
            />
          </div>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={`${cardClass} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-aguara-ink">Editar perfil</h3>
              <p className="mt-1 text-sm text-stone-500">Modificá los datos y guardá los cambios.</p>
            </div>
            {clinicaPerfilCompleto(clinica) ? (
              <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
                Cancelar
              </button>
            ) : null}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Logo de la clínica" id="cfg-logo" className="sm:col-span-2">
              <div className="flex flex-wrap items-center gap-4">
                {logoPreview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoPreview}
                    alt={`Logo de ${form.nombre || "la clínica"}`}
                    className="h-20 w-20 rounded-xl border border-stone-200 bg-white object-contain p-1"
                  />
                ) : (
                  <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-stone-50 text-xs text-stone-400">
                    Sin logo
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <input
                    ref={logoInputRef}
                    id="cfg-logo"
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className={fieldClass}
                    onChange={onLogoChange}
                  />
                  <p className="text-xs text-stone-400">
                    JPG, PNG o WebP · máx. 2 MB. Lo ven los tutores en turnos y perfil.
                  </p>
                  {logoPreview || logoUrl ? (
                    <button
                      type="button"
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                      title="Quitar logo"
                      aria-label="Quitar logo"
                      onClick={() => {
                        setQuitarLogo(true);
                        setLogoFile(null);
                        setLogoPreview("");
                        if (logoPreviewRef.current) {
                          URL.revokeObjectURL(logoPreviewRef.current);
                          logoPreviewRef.current = null;
                        }
                        if (logoInputRef.current) logoInputRef.current.value = "";
                      }}
                    >
                      <IconTrash className="h-4 w-4" />
                    </button>
                  ) : null}
                </div>
              </div>
            </Field>
            <Field label="Nombre" id="cfg-nombre">
              <input
                id="cfg-nombre"
                required
                className={fieldClass}
                value={form.nombre}
                onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              />
            </Field>
            <Field label="Teléfono" id="cfg-tel">
              <input
                id="cfg-tel"
                required
                className={fieldClass}
                value={form.telefono}
                onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
              />
            </Field>
            <label className="flex items-start gap-2 text-sm text-stone-700 sm:col-span-2">
              <input
                type="checkbox"
                className="mt-1"
                checked={form.sin_local_comercial}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    sin_local_comercial: e.target.checked,
                    direccion: e.target.checked ? "" : f.direccion,
                    zonas_cobertura: e.target.checked
                      ? f.zonas_cobertura?.length
                        ? f.zonas_cobertura
                        : f.ciudad
                          ? [f.ciudad]
                          : []
                      : [],
                    ciudad: e.target.checked ? "" : f.ciudad,
                  }))
                }
              />
              <span>
                <span className="font-medium">Sin local comercial</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Servicio a domicilio: sin dirección; los departamentos son las zonas de cobertura.
                </span>
              </span>
            </label>
            {!form.sin_local_comercial ? (
              <Field label="Dirección" id="cfg-dir" className="sm:col-span-2">
                <input
                  id="cfg-dir"
                  required
                  className={fieldClass}
                  value={form.direccion}
                  onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
                />
              </Field>
            ) : null}
            <Field label="Provincia" id="cfg-prov" className="sm:col-span-2">
              <select
                id="cfg-prov"
                required
                className={fieldClass}
                value={form.provincia}
                onChange={(e) => {
                  const provincia = e.target.value;
                  const nextCiudades = ciudadesDeProvincia(provincia);
                  setForm((f) => ({
                    ...f,
                    provincia,
                    ciudad: nextCiudades.includes(f.ciudad) ? f.ciudad : "",
                    zonas_cobertura: (f.zonas_cobertura || []).filter((z) =>
                      nextCiudades.includes(z),
                    ),
                  }));
                }}
              >
                {provincias.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </Field>
            {form.sin_local_comercial ? (
              <div className="sm:col-span-2">
                <p className="mb-1 text-sm font-medium text-stone-800">Zonas de cobertura</p>
                <p className="mb-2 text-xs text-stone-500">
                  Departamentos donde ofrecés atención a domicilio.
                </p>
                <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
                  {ciudades.map((departamento) => {
                    const checked = (form.zonas_cobertura || []).includes(departamento);
                    return (
                      <label
                        key={departamento}
                        className="flex items-center gap-2 text-sm text-stone-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setForm((f) => {
                              const current = f.zonas_cobertura || [];
                              return {
                                ...f,
                                zonas_cobertura: checked
                                  ? current.filter((z) => z !== departamento)
                                  : [...current, departamento],
                              };
                            })
                          }
                        />
                        {departamento}
                      </label>
                    );
                  })}
                </div>
              </div>
            ) : (
              <Field label="Ciudad / departamento" id="cfg-ciudad" className="sm:col-span-2">
                <select
                  id="cfg-ciudad"
                  required
                  className={fieldClass}
                  value={form.ciudad}
                  onChange={(e) => setForm((f) => ({ ...f, ciudad: e.target.value }))}
                  disabled={!ciudades.length}
                >
                  <option value="">Seleccioná…</option>
                  {ciudades.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                  {form.ciudad && !ciudades.includes(form.ciudad) ? (
                    <option value={form.ciudad}>{form.ciudad} (actual)</option>
                  ) : null}
                </select>
              </Field>
            )}
            <Field label="Google Maps" id="cfg-maps" className="sm:col-span-2">
              <input
                id="cfg-maps"
                type="url"
                className={fieldClass}
                value={form.maps_url}
                onChange={(e) => setForm((f) => ({ ...f, maps_url: e.target.value }))}
              />
            </Field>
            <Field label="Descripción" id="cfg-desc" className="sm:col-span-2">
              <textarea
                id="cfg-desc"
                rows={3}
                className={fieldClass}
                value={form.descripcion}
                onChange={(e) => setForm((f) => ({ ...f, descripcion: e.target.value }))}
              />
            </Field>
            <div className="relative sm:col-span-2">
              <p className="mb-1 text-sm font-medium text-stone-800">Especialidades</p>
              <p className="mb-2 text-xs text-stone-500">
                Qué ofrece la clínica. Podés marcar más de una.
              </p>
              <button
                type="button"
                id="cfg-especialidades"
                aria-expanded={espAbiertasClinica}
                onClick={() => setEspAbiertasClinica((v) => !v)}
                className={`${fieldClass} flex items-center justify-between text-left`}
              >
                <span className="truncate text-slate-700">
                  {(() => {
                    const parts = [...(form.especialidades || [])];
                    const otra = String(form.especialidad_otra || "").trim();
                    if (form.mostrar_otra_especialidad && otra) parts.push(otra);
                    return parts.length ? parts.join(", ") : "Seleccioná especialidades…";
                  })()}
                </span>
                <span className="ml-2 shrink-0 text-slate-400" aria-hidden>
                  {espAbiertasClinica ? "▴" : "▾"}
                </span>
              </button>
              {espAbiertasClinica ? (
                <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-lg">
                  {(especialidadesOpts.length ? especialidadesOpts : ESPECIALIDADES_VET).map(
                    (esp) => {
                      const checked = (form.especialidades || []).includes(esp);
                      return (
                        <label
                          key={esp}
                          className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setForm((f) => {
                                const current = f.especialidades || [];
                                return {
                                  ...f,
                                  especialidades: checked
                                    ? current.filter((e) => e !== esp)
                                    : [...current, esp],
                                };
                              })
                            }
                          />
                          {esp}
                        </label>
                      );
                    },
                  )}
                  <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border-t border-slate-100 px-2 py-1.5 text-sm text-slate-800 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      checked={form.mostrar_otra_especialidad}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setForm((f) => ({
                          ...f,
                          mostrar_otra_especialidad: on,
                          especialidad_otra: on ? f.especialidad_otra : "",
                        }));
                      }}
                    />
                    Otra (agregar)…
                  </label>
                </div>
              ) : null}
              {form.mostrar_otra_especialidad ? (
                <input
                  className={`${fieldClass} mt-2`}
                  value={form.especialidad_otra}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, especialidad_otra: e.target.value }))
                  }
                  placeholder="Escribí la especialidad"
                  aria-label="Nueva especialidad"
                />
              ) : null}
            </div>
            <div className="sm:col-span-2">
              <p className="mb-1 text-sm font-medium text-stone-800">Especies que acepta</p>
              <p className="mb-2 text-xs text-stone-500">
                Marcá las especies que atienden en esta clínica.
              </p>
              <div className="grid gap-2 rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
                {ESPECIES_CLINICA.map((especie) => {
                  const checked = (form.especies_aceptadas || []).includes(especie.codigo);
                  return (
                    <label
                      key={especie.codigo}
                      className="flex items-start gap-2 text-sm text-stone-800"
                    >
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={checked}
                        onChange={() =>
                          setForm((f) => {
                            const current = f.especies_aceptadas || [];
                            const next = checked
                              ? current.filter((c) => c !== especie.codigo)
                              : [...current, especie.codigo];
                            return {
                              ...f,
                              especies_aceptadas: next,
                              especies_otros:
                                especie.codigo === "otros" && checked ? "" : f.especies_otros,
                            };
                          })
                        }
                      />
                      <span>{especie.label}</span>
                    </label>
                  );
                })}
              </div>
              {(form.especies_aceptadas || []).includes("otros") ? (
                <Field label="Especificá otras especies" id="cfg-especies-otros" className="mt-3">
                  <input
                    id="cfg-especies-otros"
                    required
                    className={fieldClass}
                    placeholder="Ej: conejos, hurones, cerdos vietnamitas"
                    value={form.especies_otros || ""}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, especies_otros: e.target.value }))
                    }
                  />
                </Field>
              ) : null}
            </div>
            <label className="flex items-center gap-2 text-sm text-stone-700 sm:col-span-2">
              <input
                type="checkbox"
                checked={form.permite_citas_tutor}
                onChange={(e) =>
                  setForm((f) => ({ ...f, permite_citas_tutor: e.target.checked }))
                }
              />
              Permitir que tutores soliciten / reprogramen turnos online
            </label>
          </div>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? "Guardando…" : "Guardar"}
            </button>
            {clinicaPerfilCompleto(clinica) ? (
              <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
                Cancelar
              </button>
            ) : null}
          </div>
        </form>
      )}
    </div>
  );
}

const emptyVetForm = {
  nombre: "",
  email: "",
  matricula: "",
  firma_digital: "",
};

function Veterinarios({ clinicaId }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(emptyVetForm);
  const [editingId, setEditingId] = useState(null);
  const [showForm, setShowForm] = useState(false);
  const [firmaKey, setFirmaKey] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [viewingVet, setViewingVet] = useState(null);
  const [viewHorarios, setViewHorarios] = useState([]);
  const [viewServicios, setViewServicios] = useState([]);
  const [viewLoading, setViewLoading] = useState(false);

  async function reload() {
    setItems(await listarVeterinarios(clinicaId));
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyVetForm);
    setFirmaKey((k) => k + 1);
    setShowForm(true);
    setError("");
    setMessage("");
  }

  function openEdit(vet) {
    setEditingId(vet.id);
    setForm({
      nombre: vet.nombre || "",
      email: vet.email || "",
      matricula: vet.matricula || "",
      firma_digital: vet.firma_digital || "",
    });
    setFirmaKey((k) => k + 1);
    setShowForm(true);
    setError("");
    setMessage("");
  }

  async function openView(vet) {
    setViewingVet(vet);
    setViewLoading(true);
    setViewHorarios([]);
    setViewServicios([]);
    try {
      const [horarios, servicios] = await Promise.all([
        listarHorarios(clinicaId, { veterinarioId: vet.id }),
        listarServiciosDeVeterinario(vet.id),
      ]);
      setViewHorarios((horarios || []).filter((h) => h.veterinario_id === vet.id));
      setViewServicios(servicios || []);
    } catch {
      setViewHorarios([]);
      setViewServicios([]);
    } finally {
      setViewLoading(false);
    }
  }

  function closeForm() {
    if (saving) return;
    setShowForm(false);
    setEditingId(null);
    setForm(emptyVetForm);
    setError("");
    setMessage("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await confirmGuardar(editingId ? "el perfil del veterinario" : "el nuevo veterinario"))) {
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      if (!form.matricula.trim()) {
        throw new Error("La matrícula es obligatoria.");
      }
      if (!form.firma_digital) {
        throw new Error("Agregá la firma digital del veterinario.");
      }
      const existing = editingId ? items.find((v) => v.id === editingId) : null;
      const payload = {
        nombre: form.nombre,
        email: form.email,
        matricula: form.matricula,
        firma_digital: form.firma_digital,
        // La especialidad se elige abajo (checkboxes); no la pisamos desde este formulario.
        especialidad: existing?.especialidad ?? null,
      };
      if (editingId) {
        await actualizarVeterinario(editingId, payload);
      } else {
        await crearVeterinario(clinicaId, payload);
      }
      await reload();
      setShowForm(false);
      setEditingId(null);
      setForm(emptyVetForm);
      setError("");
      setMessage("Datos guardados");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el veterinario.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className={`${cardClass} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
        <div>
          <h3 className="font-semibold text-aguara-ink">Perfiles de veterinarios</h3>
          <p className="text-sm text-stone-500">
            Cada vet define su agenda y elige entre los servicios activos de la clínica.
          </p>
        </div>
        <button
          type="button"
          className={`${primaryBtnClass} !h-10 !w-10 !px-0`}
          onClick={openCreate}
          title="Nuevo veterinario"
          aria-label="Nuevo veterinario"
        >
          <IconPlus className="h-4 w-4" />
        </button>
      </div>

      {message && !showForm ? (
        <p className="text-sm text-emerald-700">{message}</p>
      ) : null}

      <div className={cardClass}>
        {items.length === 0 ? (
          <p className="text-sm text-stone-500">Todavía no hay veterinarios registrados.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {items.map((v) => (
              <li
                key={v.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-4">
                  {v.firma_digital ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={v.firma_digital}
                      alt={`Firma de ${v.nombre}`}
                      className="h-12 w-28 rounded border border-stone-200 bg-white object-contain"
                    />
                  ) : (
                    <span className="grid h-12 w-28 place-items-center rounded border border-dashed border-stone-300 text-xs text-stone-400">
                      Sin firma
                    </span>
                  )}
                  <div>
                    <p className="font-medium text-aguara-ink">{v.nombre}</p>
                    <p className="text-sm text-stone-500">
                      Mat. {v.matricula || "—"}
                      {formatEspecialidades(v.especialidad)
                        ? ` · ${formatEspecialidades(v.especialidad)}`
                        : ""}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                    title="Ver veterinario"
                    aria-label={`Ver perfil de ${v.nombre}`}
                    onClick={() => openView(v)}
                  >
                    <IconEye className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                    title="Editar perfil / horarios"
                    aria-label={`Editar perfil de ${v.nombre}`}
                    onClick={() => openEdit(v)}
                  >
                    <IconEdit className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-red-50 hover:text-red-600"
                    title="Quitar veterinario"
                    aria-label={`Quitar a ${v.nombre}`}
                    onClick={async () => {
                      if (!(await confirmEliminar(`al veterinario ${v.nombre}`))) return;
                      await eliminarVeterinario(v.id);
                      if (editingId === v.id) {
                        setShowForm(false);
                        setEditingId(null);
                      }
                      if (viewingVet?.id === v.id) setViewingVet(null);
                      await reload();
                    }}
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <V3Modal
        open={showForm}
        size="lg"
        title={editingId ? "Editar veterinario" : "Nuevo veterinario"}
        onClose={closeForm}
        footer={
          <>
            <button type="button" className={v3SecondaryBtn} onClick={closeForm} disabled={saving}>
              Cerrar
            </button>
            <button
              type="submit"
              form="vet-perfil-form"
              disabled={saving}
              className={primaryBtnClass}
              title={saving ? "Guardando…" : editingId ? "Guardar" : "Registrar"}
              aria-label={saving ? "Guardando…" : editingId ? "Guardar" : "Registrar"}
            >
              {saving ? (
                "Guardando…"
              ) : editingId ? (
                <>
                  <IconEdit className="h-4 w-4" />
                  Guardar
                </>
              ) : (
                <>
                  <IconPlus className="h-4 w-4" />
                  Registrar
                </>
              )}
            </button>
          </>
        }
      >
        <form id="vet-perfil-form" onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre y apellido" id="vet-nombre">
              <input
                id="vet-nombre"
                required
                className={fieldClass}
                value={form.nombre}
                onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              />
            </Field>
            <Field label="Matrícula" id="vet-mat">
              <input
                id="vet-mat"
                required
                placeholder="Ej: MP 12345"
                className={fieldClass}
                value={form.matricula}
                onChange={(e) => setForm((f) => ({ ...f, matricula: e.target.value }))}
              />
            </Field>
            <Field label="Email" id="vet-email">
              <input
                id="vet-email"
                type="email"
                className={fieldClass}
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
              />
            </Field>
          </div>
          <Field label="Firma digital (dibujar o subir imagen)" id="vet-firma">
            <SignaturePad
              key={firmaKey}
              value={form.firma_digital}
              onChange={(dataUrl) => setForm((f) => ({ ...f, firma_digital: dataUrl }))}
            />
            <p className="mt-1 text-xs text-stone-500">
              Podés firmar en pantalla o subir una foto/escaneo (JPG, PNG o WebP, máx. 2 MB). Se usa
              al cerrar historias clínicas.
            </p>
          </Field>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          {!editingId ? (
            <p className="text-xs text-stone-500">
              Después de registrar vas a poder cargar su horario y servicios en este mismo modal.
            </p>
          ) : null}
        </form>
        {editingId ? (
          <div className="mt-4 space-y-4 border-t border-stone-100 pt-4">
            <h4 className="text-sm font-semibold text-aguara-ink">Agenda y servicios</h4>
            <VetHorariosPanel clinicaId={clinicaId} veterinarioId={editingId} />
            <VetServiciosPanel
              clinicaId={clinicaId}
              veterinarioId={editingId}
              onSaved={() => reload().catch(() => {})}
            />
          </div>
        ) : null}
      </V3Modal>

      <V3Modal
        open={Boolean(viewingVet)}
        size="lg"
        title={viewingVet ? viewingVet.nombre : "Veterinario"}
        onClose={() => setViewingVet(null)}
        footer={
          viewingVet ? (
            <>
              <button
                type="button"
                className={v3SecondaryBtn}
                onClick={() => setViewingVet(null)}
              >
                Cerrar
              </button>
              <button
                type="button"
                className={`${primaryBtnClass} gap-2`}
                onClick={() => {
                  const vet = viewingVet;
                  setViewingVet(null);
                  openEdit(vet);
                }}
              >
                <IconEdit className="h-4 w-4" />
                Editar
              </button>
            </>
          ) : null
        }
      >
        {viewingVet ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-4">
              {viewingVet.firma_digital ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={viewingVet.firma_digital}
                  alt={`Firma de ${viewingVet.nombre}`}
                  className="h-16 w-36 rounded-lg border border-slate-200 bg-white object-contain p-1"
                />
              ) : (
                <span className="grid h-16 w-36 place-items-center rounded-lg border border-dashed border-stone-300 text-xs text-stone-400">
                  Sin firma
                </span>
              )}
              <div className="min-w-0">
                <p className="text-base font-semibold text-aguara-ink">{viewingVet.nombre}</p>
                <p className="text-sm text-stone-500">
                  Mat. {viewingVet.matricula || "—"}
                  {formatEspecialidades(viewingVet.especialidad)
                    ? ` · ${formatEspecialidades(viewingVet.especialidad)}`
                    : ""}
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <ReadField label="Nombre" value={viewingVet.nombre} />
              <ReadField label="Matrícula" value={viewingVet.matricula} />
              <ReadField label="Email" value={viewingVet.email} />
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                Agenda semanal
              </p>
              {viewLoading ? (
                <p className="mt-2 text-sm text-stone-500">Cargando…</p>
              ) : viewHorarios.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">Sin franjas cargadas.</p>
              ) : (
                <ul className="mt-2 space-y-1 text-sm text-aguara-ink">
                  {viewHorarios.map((slot) => (
                    <li key={slot.id}>
                      {DIAS_SEMANA[slot.dia_semana]} · {formatTime(slot.hora_inicio)}–
                      {formatTime(slot.hora_fin)}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
                Servicios
              </p>
              {viewLoading ? (
                <p className="mt-2 text-sm text-stone-500">Cargando…</p>
              ) : viewServicios.length === 0 ? (
                <p className="mt-2 text-sm text-stone-500">Sin servicios asignados.</p>
              ) : (
                <ul className="mt-2 flex flex-wrap gap-2">
                  {viewServicios.map((s) => (
                    <li
                      key={s.id}
                      className="rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-aguara-ink"
                    >
                      {s.nombre}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </V3Modal>
    </div>
  );
}

/** Días inclusivos entre desde/hasta (0–6). Si desde > hasta, cruza el fin de semana. */
function diasEnRango(desde, hasta) {
  const a = Number(desde);
  const b = Number(hasta);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return [];
  if (a === b) return [a];
  const out = [];
  if (a < b) {
    for (let d = a; d <= b; d += 1) out.push(d);
  } else {
    for (let d = a; d <= 6; d += 1) out.push(d);
    for (let d = 0; d <= b; d += 1) out.push(d);
  }
  return out;
}

function etiquetaRangoDias(dias) {
  if (!dias?.length) return "";
  if (dias.length === 1) return DIAS_SEMANA[dias[0]];
  const sorted = [...dias].sort((x, y) => x - y);
  const contiguo =
    sorted.length > 1 && sorted.every((d, i) => i === 0 || d === sorted[i - 1] + 1);
  if (contiguo) {
    return `${DIAS_SEMANA[sorted[0]]} a ${DIAS_SEMANA[sorted[sorted.length - 1]]}`;
  }
  return dias.map((d) => DIAS_SEMANA[d]).join(", ");
}

function toTimeInput(value) {
  if (!value) return "";
  return String(value).slice(0, 5);
}

function HorarioFranjaForm({ confirmLabel, onSave, initial = null, onCancelEdit }) {
  const editing = Boolean(initial?.id);
  const [modo, setModo] = useState("dia"); // dia | rango
  const [diaSemana, setDiaSemana] = useState("1");
  const [diaDesde, setDiaDesde] = useState("1");
  const [diaHasta, setDiaHasta] = useState("5");
  const [horaInicio, setHoraInicio] = useState("09:00");
  const [horaFin, setHoraFin] = useState("18:00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initial?.id) {
      setModo("dia");
      setDiaSemana("1");
      setDiaDesde("1");
      setDiaHasta("5");
      setHoraInicio("09:00");
      setHoraFin("18:00");
      return;
    }
    setModo("dia");
    setDiaSemana(String(initial.dia_semana ?? "1"));
    setHoraInicio(toTimeInput(initial.hora_inicio) || "09:00");
    setHoraFin(toTimeInput(initial.hora_fin) || "18:00");
  }, [initial?.id, initial?.dia_semana, initial?.hora_inicio, initial?.hora_fin]);

  const dias =
    !editing && modo === "rango" ? diasEnRango(diaDesde, diaHasta) : [Number(diaSemana)];
  const labelDias = etiquetaRangoDias(dias);

  return (
    <form
      className="space-y-2"
      onSubmit={async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const recurso =
          dias.length > 1
            ? `${confirmLabel} (${labelDias}, ${horaInicio}–${horaFin})`
            : `${confirmLabel} (${labelDias} ${horaInicio}–${horaFin})`;
        if (!(await confirmGuardar(recurso))) return;
        setSaving(true);
        try {
          await onSave({ dias, horaInicio, horaFin, horarioId: initial?.id || null });
        } catch {
          // El panel padre ya muestra el error.
        } finally {
          setSaving(false);
        }
      }}
    >
      {editing ? (
        <p className="text-xs font-medium text-[#f37021]">
          Editando {DIAS_SEMANA[Number(diaSemana)] || "horario"}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={`${secondaryBtnClass} !px-3 !py-1.5 text-xs ${
              modo === "dia" ? "!bg-[#f37021] !text-white hover:!bg-[#d85a12]" : ""
            }`}
            onClick={() => setModo("dia")}
          >
            Un día
          </button>
          <button
            type="button"
            className={`${secondaryBtnClass} !px-3 !py-1.5 text-xs ${
              modo === "rango" ? "!bg-[#f37021] !text-white hover:!bg-[#d85a12]" : ""
            }`}
            onClick={() => setModo("rango")}
          >
            Rango de días
          </button>
        </div>
      )}

      {editing || modo === "dia" ? (
        <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
          <select
            className={fieldClass}
            value={diaSemana}
            onChange={(e) => setDiaSemana(e.target.value)}
            aria-label="Día"
          >
            {DIAS_SEMANA.map((n, i) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </select>
          <input
            type="time"
            className={fieldClass}
            value={horaInicio}
            onChange={(e) => setHoraInicio(e.target.value)}
            aria-label="Hora inicio"
          />
          <input
            type="time"
            className={fieldClass}
            value={horaFin}
            onChange={(e) => setHoraFin(e.target.value)}
            aria-label="Hora fin"
          />
          <div className="flex items-center gap-1">
            <button
              type="submit"
              className={`${primaryBtnClass} !h-10 !w-10 !px-0`}
              disabled={saving}
              title={saving ? "Guardando…" : editing ? "Guardar cambios" : "Agregar horario"}
              aria-label={saving ? "Guardando…" : editing ? "Guardar cambios" : "Agregar horario"}
            >
              {editing ? <IconEdit className="h-4 w-4" /> : <IconPlus className="h-4 w-4" />}
            </button>
            {editing ? (
              <button
                type="button"
                className={`${secondaryBtnClass} !h-10 !px-3`}
                disabled={saving}
                onClick={() => onCancelEdit?.()}
              >
                Cancelar
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-2">
          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block text-xs font-medium text-stone-800">
              Desde
              <select
                className={`${fieldClass} mt-1`}
                value={diaDesde}
                onChange={(e) => setDiaDesde(e.target.value)}
              >
                {DIAS_SEMANA.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-stone-800">
              Hasta
              <select
                className={`${fieldClass} mt-1`}
                value={diaHasta}
                onChange={(e) => setDiaHasta(e.target.value)}
              >
                {DIAS_SEMANA.map((n, i) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
            <input
              type="time"
              className={fieldClass}
              value={horaInicio}
              onChange={(e) => setHoraInicio(e.target.value)}
              aria-label="Hora inicio"
            />
            <input
              type="time"
              className={fieldClass}
              value={horaFin}
              onChange={(e) => setHoraFin(e.target.value)}
              aria-label="Hora fin"
            />
            <button
              type="submit"
              className={`${primaryBtnClass} !h-10 !w-10 !px-0`}
              disabled={saving}
              title={
                saving
                  ? "Guardando…"
                  : `Agregar ${dias.length} día${dias.length === 1 ? "" : "s"}`
              }
              aria-label={
                saving
                  ? "Guardando…"
                  : `Agregar ${dias.length} día${dias.length === 1 ? "" : "s"}`
              }
            >
              <IconPlus className="h-4 w-4" />
            </button>
          </div>
          <p className="text-[11px] text-stone-500">
            Se cargará el mismo horario en: {labelDias || "—"}.
          </p>
        </div>
      )}
    </form>
  );
}

function VetHorariosPanel({ clinicaId, veterinarioId }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  async function reload() {
    const all = await listarHorarios(clinicaId, { veterinarioId });
    setItems(all.filter((h) => h.veterinario_id === veterinarioId));
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, veterinarioId]);

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div>
        <h5 className="text-sm font-semibold text-aguara-ink">Su agenda semanal</h5>
        <p className="text-xs text-stone-500">
          Podés cargar un día o un rango (ej. lunes a viernes) con el mismo horario. Solo dentro de
          la apertura del local.
        </p>
      </div>
      <HorarioFranjaForm
        confirmLabel={
          editing ? "los cambios del horario del veterinario" : "el horario del veterinario"
        }
        initial={editing}
        onCancelEdit={() => setEditing(null)}
        onSave={async ({ dias, horaInicio, horaFin, horarioId }) => {
          setError("");
          try {
            if (horarioId) {
              await actualizarHorario(horarioId, {
                diaSemana: dias[0],
                horaInicio,
                horaFin,
              });
              setEditing(null);
            } else {
              await crearHorarios(clinicaId, {
                dias,
                horaInicio,
                horaFin,
                veterinarioId,
              });
            }
            await reload();
          } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar.");
            throw err;
          }
        }}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <ul className="space-y-1 text-sm text-aguara-ink">
        {items.length === 0 ? (
          <li className="text-stone-500">Sin franjas cargadas.</li>
        ) : (
          items.map((slot) => (
            <li key={slot.id} className="flex items-center justify-between gap-3">
              <span>
                {DIAS_SEMANA[slot.dia_semana]} · {formatTime(slot.hora_inicio)}–
                {formatTime(slot.hora_fin)}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title="Editar horario"
                  aria-label={`Editar ${DIAS_SEMANA[slot.dia_semana]} ${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)}`}
                  onClick={() => setEditing(slot)}
                >
                  <IconEdit className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-red-50 hover:text-red-600"
                  title="Quitar horario"
                  aria-label={`Quitar ${DIAS_SEMANA[slot.dia_semana]} ${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)}`}
                  onClick={async () => {
                    if (
                      !(await confirmEliminar(
                        `el horario del ${DIAS_SEMANA[slot.dia_semana]} (${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)})`,
                      ))
                    ) {
                      return;
                    }
                    if (editing?.id === slot.id) setEditing(null);
                    await eliminarHorario(slot.id);
                    await reload();
                  }}
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

function VetServiciosPanel({ clinicaId, veterinarioId, onSaved }) {
  const [servicios, setServicios] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function reload() {
    const [all, ids] = await Promise.all([
      listarServicios(clinicaId),
      listarIdsServiciosDeVeterinario(veterinarioId),
    ]);
    // Solo los que la clínica ofrece (activos en Config → Servicios).
    const disponibles = (all || [])
      .filter((s) => s.activo !== false)
      .slice()
      .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"));
    setServicios(disponibles);
    const validIds = new Set(disponibles.map((s) => s.id));
    setSelected(ids.filter((id) => validIds.has(id)));
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, veterinarioId]);

  function toggle(id) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div>
        <h5 className="text-sm font-semibold text-aguara-ink">Servicios</h5>
        <p className="text-xs text-stone-500">
          Solo aparecen los servicios activos de la clínica. Al crear un turno, se listarán estos
          para este veterinario.
        </p>
      </div>
      {servicios.length === 0 ? (
        <p className="text-sm text-stone-500">
          No hay servicios activos. Activá u ofrecé servicios en la pestaña Servicios.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {servicios.map((s) => (
            <li key={s.id}>
              <label className="flex cursor-pointer items-center gap-2 text-sm text-aguara-ink">
                <input
                  type="checkbox"
                  checked={selected.includes(s.id)}
                  onChange={() => toggle(s.id)}
                />
                <span>{s.nombre}</span>
              </label>
            </li>
          ))}
        </ul>
      )}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <button
        type="button"
        className={`${primaryBtnClass} !h-10 !w-10 !px-0`}
        disabled={saving || servicios.length === 0}
        title={saving ? "Guardando…" : "Guardar servicios"}
        aria-label={saving ? "Guardando…" : "Guardar servicios"}
        onClick={async () => {
          setSaving(true);
          setError("");
          setMessage("");
          try {
            if (!(await confirmGuardar("los servicios del veterinario"))) return;
            await guardarServiciosDeVeterinario(veterinarioId, selected);
            setMessage("Servicios actualizados.");
            await reload();
            onSaved?.();
          } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudieron guardar.");
          } finally {
            setSaving(false);
          }
        }}
      >
        {saving ? <span className="text-xs">…</span> : <IconEdit className="h-4 w-4" />}
      </button>
    </div>
  );
}

function Servicios({ clinicaId }) {
  const [items, setItems] = useState([]);
  const [catalogoCodigos, setCatalogoCodigos] = useState(() => new Set());
  const [nombre, setNombre] = useState("");
  const [precio, setPrecio] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [savingNuevo, setSavingNuevo] = useState(false);

  async function reload() {
    const [rows, catalogo] = await Promise.all([
      listarServicios(clinicaId),
      listarServiciosGenerales(),
    ]);
    setCatalogoCodigos(new Set(catalogo.map((g) => String(g.codigo).toLowerCase())));
    setItems(rows);
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  const q = busqueda.trim().toLowerCase();
  function coincideBusqueda(item) {
    if (!q) return true;
    const haystack = `${item.nombre || ""} ${item.descripcion || ""}`.toLowerCase();
    return haystack.includes(q);
  }

  const generales = [];
  const vistos = new Set();
  for (const item of items) {
    if (!esServicioGeneral(item, catalogoCodigos)) continue;
    const codigo = String(item.codigo || "").toLowerCase();
    if (vistos.has(codigo)) continue;
    vistos.add(codigo);
    if (!coincideBusqueda(item)) continue;
    generales.push(item);
  }
  const propios = items
    .filter((item) => !esServicioGeneral(item, catalogoCodigos))
    .filter(coincideBusqueda);

  function resetNuevoForm() {
    setNombre("");
    setPrecio("");
    setDescripcion("");
  }

  function closeModal() {
    if (savingNuevo) return;
    setModalOpen(false);
    resetNuevoForm();
  }

  async function toggleOfrece(item) {
    setBusyId(item.id);
    setError("");
    try {
      const next = item.activo === false;
      await actualizarServicio(item.id, { activo: next });
      setItems((prev) => prev.map((s) => (s.id === item.id ? { ...s, activo: next } : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar.");
    } finally {
      setBusyId("");
    }
  }

  async function guardarPrecio(item, value) {
    setBusyId(item.id);
    setError("");
    try {
      if (!(await confirmGuardar(`el precio de “${item.nombre}”`))) return;
      const updated = await actualizarServicio(item.id, { precio: value });
      setItems((prev) => prev.map((s) => (s.id === item.id ? { ...s, ...updated } : s)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el precio.");
    } finally {
      setBusyId("");
    }
  }

  async function handleCrearServicio(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await confirmGuardar(`el servicio “${nombre.trim()}”`))) return;
    setSavingNuevo(true);
    setError("");
    try {
      await crearServicio(clinicaId, { nombre, precio, descripcion });
      resetNuevoForm();
      setModalOpen(false);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear el servicio.");
    } finally {
      setSavingNuevo(false);
    }
  }

  return (
    <div className="space-y-5">
      {error ? <p className="text-sm text-red-700">{error}</p> : null}

      <div className={`${cardClass} space-y-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="font-semibold text-aguara-ink">Servicios generales</h3>
            <p className="mt-1 text-sm text-stone-500">
              Catálogo común a todas las clínicas. Activá solo los que ofrezcan en este local. La
              vacunación, si está activa, registra historial y recordatorio.
            </p>
          </div>
          <button
            type="button"
            className={`${primaryBtnClass} !h-10 !w-10 shrink-0 !px-0`}
            title="Agregar servicio"
            aria-label="Agregar nuevo servicio"
            onClick={() => {
              resetNuevoForm();
              setModalOpen(true);
            }}
          >
            <IconPlus className="h-4 w-4" />
          </button>
        </div>
        <div className="w-full max-w-md">
          <input
            type="search"
            className={fieldClass}
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar servicio por nombre o descripción…"
            aria-label="Buscar servicios"
          />
        </div>
        <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
          {generales.length === 0 ? (
            <li className="px-4 py-8 text-center text-sm text-slate-500">
              {q
                ? "No hay servicios generales con esa búsqueda."
                : (
                  <>
                    Todavía no hay catálogo. Ejecutá{" "}
                    <code className="text-xs">60_servicios_catalogo.sql</code> en Supabase.
                  </>
                )}
            </li>
          ) : (
            generales.map((item) => {
              const ofrece = item.activo !== false;
              return (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-slate-900">{item.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {item.descripcion || "Servicio general"}
                      {esServicioVacunacion(item) ? " · historial + recordatorio" : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 text-sm text-slate-600">
                      <span className="text-slate-400">$</span>
                      <input
                        type="number"
                        className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm tabular-nums"
                        defaultValue={item.precio ?? ""}
                        disabled={busyId === item.id}
                        aria-label={`Precio de ${item.nombre}`}
                        onBlur={(e) => {
                          const next = e.target.value;
                          const prev =
                            item.precio == null || item.precio === ""
                              ? ""
                              : String(item.precio);
                          if (next === prev) return;
                          guardarPrecio(item, next);
                        }}
                      />
                    </label>
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-[#f37021]"
                      checked={ofrece}
                      disabled={busyId === item.id}
                      title={ofrece ? "Lo ofrecemos" : "No lo ofrecemos"}
                      aria-label={`${ofrece ? "Quitar" : "Agregar"} ${item.nombre}`}
                      onChange={() => toggleOfrece(item)}
                    />
                  </div>
                </li>
              );
            })
          )}
        </ul>

        <div className="border-t border-slate-100 pt-4">
          <h4 className="text-sm font-semibold text-slate-900">Servicios propios de esta clínica</h4>
          <p className="mt-1 text-xs text-slate-500">
            Agregalos con el botón +. No forman parte del catálogo general.
          </p>
          <ul className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-100">
            {propios.length === 0 ? (
              <li className="px-4 py-6 text-center text-sm text-slate-500">
                {q
                  ? "No hay servicios propios con esa búsqueda."
                  : "Sin servicios propios todavía."}
              </li>
            ) : (
              propios.map((item) => {
                const ofrece = item.activo !== false;
                return (
                  <li
                    key={item.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900">{item.nombre}</p>
                      <p className="text-xs text-slate-500">
                        {item.descripcion || "Servicio propio"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <label className="flex items-center gap-1.5 text-sm text-slate-600">
                        <span className="text-slate-400">$</span>
                        <input
                          type="number"
                          className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm tabular-nums"
                          defaultValue={item.precio ?? ""}
                          disabled={busyId === item.id}
                          aria-label={`Precio de ${item.nombre}`}
                          onBlur={(e) => {
                            const next = e.target.value;
                            const prev =
                              item.precio == null || item.precio === ""
                                ? ""
                                : String(item.precio);
                            if (next === prev) return;
                            guardarPrecio(item, next);
                          }}
                        />
                      </label>
                      <input
                        type="checkbox"
                        className="h-4 w-4 accent-[#f37021]"
                        checked={ofrece}
                        disabled={busyId === item.id}
                        title={ofrece ? "Activo" : "Inactivo"}
                        aria-label={`${ofrece ? "Desactivar" : "Activar"} ${item.nombre}`}
                        onChange={() => toggleOfrece(item)}
                      />
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                        title="Quitar servicio"
                        aria-label={`Quitar ${item.nombre}`}
                        onClick={async () => {
                          if (!(await confirmEliminar(`el servicio propio “${item.nombre}”`))) {
                            return;
                          }
                          await eliminarServicio(item.id);
                          await reload();
                        }}
                      >
                        <IconTrash className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      </div>

      <V3Modal
        open={modalOpen}
        title="Nuevo servicio"
        onClose={closeModal}
        footer={
          <>
            <button
              type="button"
              className={v3SecondaryBtn}
              disabled={savingNuevo}
              onClick={closeModal}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="cfg-nuevo-servicio"
              className={v3PrimaryBtn}
              disabled={savingNuevo || !nombre.trim()}
            >
              {savingNuevo ? "Guardando…" : "Guardar servicio"}
            </button>
          </>
        }
      >
        <form id="cfg-nuevo-servicio" className="space-y-3" onSubmit={handleCrearServicio}>
          <Field label="Nombre" id="cfg-serv-nombre">
            <input
              id="cfg-serv-nombre"
              required
              className={fieldClass}
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              placeholder="Ej. Baño medicinal"
            />
          </Field>
          <Field label="Precio" id="cfg-serv-precio">
            <input
              id="cfg-serv-precio"
              type="number"
              className={fieldClass}
              value={precio}
              onChange={(e) => setPrecio(e.target.value)}
              placeholder="0"
            />
          </Field>
          <Field label="Descripción" id="cfg-serv-desc">
            <textarea
              id="cfg-serv-desc"
              rows={2}
              className={fieldClass}
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              placeholder="Opcional"
            />
          </Field>
        </form>
      </V3Modal>
    </div>
  );
}

function Horarios({ clinicaId }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  async function reload() {
    const horarios = await listarHorarios(clinicaId);
    setItems(horarios.filter((h) => !h.veterinario_id));
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  return (
    <div className={`${cardClass} space-y-4`}>
      <div>
        <h3 className="font-semibold text-aguara-ink">Horario de apertura del local</h3>
        <p className="text-sm text-stone-500">
          Definí un día o un rango (ej. lunes a viernes) con el mismo horario. Los veterinarios
          cargan su agenda dentro de esta apertura.
        </p>
      </div>
      <HorarioFranjaForm
        confirmLabel={
          editing ? "los cambios del horario de apertura" : "el horario de apertura del local"
        }
        initial={editing}
        onCancelEdit={() => setEditing(null)}
        onSave={async ({ dias, horaInicio, horaFin, horarioId }) => {
          setError("");
          try {
            if (horarioId) {
              await actualizarHorario(horarioId, {
                diaSemana: dias[0],
                horaInicio,
                horaFin,
              });
              setEditing(null);
            } else {
              await crearHorarios(clinicaId, {
                dias,
                horaInicio,
                horaFin,
                veterinarioId: null,
              });
            }
            await reload();
          } catch (err) {
            setError(err instanceof Error ? err.message : "No se pudo guardar.");
            throw err;
          }
        }}
      />
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <ul className="space-y-2 text-sm">
        {items.length === 0 ? (
          <li className="text-stone-500">Todavía no cargaste la apertura del local.</li>
        ) : (
          items.map((slot) => (
            <li key={slot.id} className="flex items-center justify-between gap-3">
              <span>
                <span className="font-medium text-aguara-ink">Apertura</span>
                {" · "}
                {DIAS_SEMANA[slot.dia_semana]} · {formatTime(slot.hora_inicio)}–
                {formatTime(slot.hora_fin)}
              </span>
              <div className="flex items-center gap-0.5">
                <button
                  type="button"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title="Editar horario"
                  aria-label={`Editar apertura ${DIAS_SEMANA[slot.dia_semana]} ${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)}`}
                  onClick={() => setEditing(slot)}
                >
                  <IconEdit className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                  title="Quitar horario"
                  aria-label={`Quitar apertura ${DIAS_SEMANA[slot.dia_semana]} ${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)}`}
                  onClick={async () => {
                    if (
                      !(await confirmEliminar(
                        `la apertura del ${DIAS_SEMANA[slot.dia_semana]} (${formatTime(slot.hora_inicio)}–${formatTime(slot.hora_fin)})`,
                      ))
                    ) {
                      return;
                    }
                    if (editing?.id === slot.id) setEditing(null);
                    await eliminarHorario(slot.id);
                    await reload();
                  }}
                >
                  <IconTrash className="h-4 w-4" />
                </button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}

