"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useRef, useState } from "react";

import SignaturePad from "@/components/clinica/SignaturePad";
import HelpHint from "@/components/shared/HelpHint";
import PanelVistaPreferida from "@/components/shared/PanelVistaPreferida";
import ReadField from "@/components/shared/ReadField";
import { confirmEliminar } from "@/lib/confirmAction";
import {
  Field,
  IncompleteDot,
  cardClass,
  fieldClass,
  formatTime,
  incompleteGroupBoxClass,
  isBlankValue,
  primaryBtnClass,
  secondaryBtnClass,
  withIncompleteFieldClass,
} from "@/components/clinica/ui";
import { IconCopy, IconEdit, IconEye, IconExternalLink, IconMapPin, IconPhone, IconPlus, IconTrash } from "@/components/panel/icons";
import { PanelModal, PanelPageHeader, panelPrimaryBtn, panelSecondaryBtn } from "@/components/panel/ui";
import {
  actualizarVeterinario,
  crearVeterinario,
  eliminarVeterinario,
  listarVeterinarios,
} from "@/lib/chapitas/clinicaOps";
import { formatEspecialidades } from "@/lib/chapitas/especialidadesVet";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  CATALOGO_ESPECIES_CLINICA,
  etiquetasEspeciesAceptadas,
  normalizeEspeciesAceptadas,
} from "@/lib/chapitas/especiesClinica";
import {
  ciudadesDeProvincia,
  normalizeZonasCobertura,
  provinciaPorDefecto,
  provinciasDisponibles,
} from "@/lib/chapitas/ubicacionesAr";
import { pathTurneroClinica } from "@/lib/chapitas/turneroPublico";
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
  listarServiciosActivos,
  listarServiciosDeVeterinario,
  listarServiciosGenerales,
  subirLogoClinica,
} from "@/lib/chapitas/clinicas";
import {
  IMAGE_COMPRESS_LOGO,
  IMAGE_UPLOAD_TYPES,
  prepareImageFileForUpload,
} from "@/lib/compressImage";
import ClinicaNotificacionesCampos from "@/components/clinica/ClinicaNotificacionesCampos";
import RegistroLegalClinica from "@/components/clinica/RegistroLegalClinica";
import ConfigPagosPanel from "@/components/clinica/ConfigPagosPanel";
import BackupDatosPanel from "@/components/clinica/BackupDatosPanel";
import EsquemaVacunacionConfig from "@/components/clinica/EsquemaVacunacionConfig";
import RecetaConfigPanel from "@/components/clinica/RecetaConfigPanel";
import MfaSettingsPanel from "@/components/auth/MfaSettingsPanel";
import AuthUpgradeForm from "@/components/auth/AuthUpgradeForm";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { useClinicAccess } from "@/context/ClinicAccessContext";
import { faltantesPerfilClinica } from "@/lib/chapitas/setupTareas";
import {
  emptyClinicaNotifForm,
  pedirPermisoNotificacionesClinica,
} from "@/lib/chapitas/clinicaNotifPrefs";
import { labelsFromCanales } from "@/lib/chapitas/notifCanales";

const SUBTABS = [
  { id: "ubicacion", label: "Perfil" },
  { id: "receta", label: "Receta" },
  { id: "esquemas", label: "Esquemas" },
  { id: "vets", label: "Veterinarios" },
  { id: "pagos", label: "Pagos" },
  { id: "seguridad", label: "Seguridad" },
  { id: "datos", label: "Datos" },
];

const CONFIG_TAB_KEY = "aguara_clinica_config_tab";
const CONFIG_TAB_IDS = new Set(SUBTABS.map((item) => item.id));
/** Pestañas que ahora viven dentro del perfil. */
const CONFIG_TAB_ALIASES = { horarios: "ubicacion", servicios: "ubicacion" };

function normalizeConfigTab(tab) {
  const mapped = CONFIG_TAB_ALIASES[tab] || tab;
  return CONFIG_TAB_IDS.has(mapped) ? mapped : "ubicacion";
}

function readConfigTab() {
  if (typeof window === "undefined") return "ubicacion";
  try {
    const stored = window.sessionStorage.getItem(CONFIG_TAB_KEY);
    return normalizeConfigTab(stored);
  } catch {
    return "ubicacion";
  }
}

export default function ConfigSection({
  clinica,
  onSaved,
  compactHeader = false,
  legalPendiente = false,
  onLegalAceptado,
  configFocus = null,
  tabsIncompletas = null,
  onSetupChanged,
}) {
  const [tab, setTab] = useState(readConfigTab);
  const { needsAuthUpgrade, upgradePassword, signInWithGoogle } = useClinicAuth();
  const { canConfig, canViewOps } = useClinicAccess();
  const subtabs = canViewOps ? SUBTABS : SUBTABS.filter((item) => item.id !== "datos");
  const tabActivo = tab === "datos" && !canViewOps ? "ubicacion" : tab;
  const tabSinBloqueo = tabActivo === "pagos" || tabActivo === "seguridad" || tabActivo === "datos";
  const [editarPerfilTick, setEditarPerfilTick] = useState(0);
  const [abrirHorariosTick, setAbrirHorariosTick] = useState(0);
  const [abrirServiciosTick, setAbrirServiciosTick] = useState(0);
  const [abrirNuevoVetTick, setAbrirNuevoVetTick] = useState(0);
  const incompletas = tabsIncompletas || new Set();

  function selectTab(next) {
    const mapped = normalizeConfigTab(next);
    setTab(mapped);
    try {
      window.sessionStorage.setItem(CONFIG_TAB_KEY, mapped);
    } catch {
      /* ignore */
    }
  }

  const [legalAbierto, setLegalAbierto] = useState(false);

  useEffect(() => {
    if (!configFocus?.tick) return;
    const rawTab = configFocus.tab;
    if (rawTab) {
      selectTab(rawTab);
    }
    if (configFocus.legal) setLegalAbierto(true);
    if (configFocus.editarPerfil) setEditarPerfilTick((n) => n + 1);
    if (configFocus.abrirHorarios || rawTab === "horarios") {
      setAbrirHorariosTick((n) => n + 1);
    }
    if (configFocus.abrirServicios || rawTab === "servicios") {
      setAbrirServiciosTick((n) => n + 1);
    }
    if (configFocus.abrirNuevoVet) {
      setAbrirNuevoVetTick((n) => n + 1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configFocus?.tick]);

  function marcarSetupCambiado() {
    onSetupChanged?.();
  }

  const content = (
    <>
      {legalPendiente ? (
        <>
          <PanelModal
            open={legalAbierto}
            title="Completá el registro"
            onClose={() => setLegalAbierto(false)}
          >
            <RegistroLegalClinica
              clinicaId={clinica.id}
              onCompletado={() => {
                setLegalAbierto(false);
                onLegalAceptado?.();
              }}
            />
          </PanelModal>
        </>
      ) : null}
      {!canConfig && !tabSinBloqueo ? (
        <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Acceso en solo lectura: podés consultar la configuración, pero no modificarla hasta
          renovar el plan.
        </p>
      ) : null}
      <div
        className={
          !canConfig && !tabSinBloqueo
            ? "pointer-events-none opacity-70"
            : undefined
        }
      >
        <div hidden={tabActivo !== "ubicacion"}>
          <Ubicacion
            clinica={clinica}
            onSaved={(updated) => {
              onSaved?.(updated);
              marcarSetupCambiado();
            }}
            legalPendiente={legalPendiente}
            startEditTick={editarPerfilTick}
            startHorariosTick={abrirHorariosTick}
            startServiciosTick={abrirServiciosTick}
            onSetupChanged={marcarSetupCambiado}
          />
        </div>
        {tabActivo === "receta" ? <RecetaConfigPanel clinica={clinica} onSaved={onSaved} /> : null}
        {tabActivo === "vets" ? (
          <Veterinarios
            clinicaId={clinica.id}
            onChanged={marcarSetupCambiado}
            startCreateTick={abrirNuevoVetTick}
          />
        ) : null}
        {tabActivo === "esquemas" ? <EsquemaVacunacionConfig clinicaId={clinica.id} /> : null}
        {tabActivo === "seguridad" ? (
          <div className="space-y-4">
            {needsAuthUpgrade ? (
              <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
                <div className="flex items-center gap-1.5">
                  <h3 className="text-sm font-semibold text-slate-900">Creá tu contraseña</h3>
                  <HelpHint text="Ingresaste con tu email como contraseña temporal. Elegí una contraseña segura o vinculá Google para proteger la cuenta." />
                </div>
                {clinica.email ? (
                  <p className="text-sm text-slate-500">
                    Cuenta: <span className="font-medium text-slate-700">{clinica.email}</span>
                  </p>
                ) : null}
                <AuthUpgradeForm
                  email={clinica.email}
                  rol="clinica"
                  onUpgradePassword={upgradePassword}
                  onGoogle={() => signInWithGoogle("/clinica")}
                  className="space-y-3"
                />
              </div>
            ) : null}
            <MfaSettingsPanel
              key={clinica.auth_user_id || "legacy"}
              email={clinica.email}
            />
          </div>
        ) : null}
        {tabActivo === "datos" && canViewOps ? <BackupDatosPanel clinica={clinica} /> : null}
      </div>
      {tabActivo === "pagos" ? <ConfigPagosPanel clinica={clinica} /> : null}
    </>
  );

  if (compactHeader) {
    return (
      <div className="config-v3 space-y-6">
        <PanelPageHeader
          title="Configuración"
          subtitle="Perfil, receta, esquemas, equipo, pagos y backup"
        />
        <div className="flex flex-wrap gap-1 border-b border-slate-200">
          {subtabs.map((item) => {
            const incompleta = incompletas.has(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => selectTab(item.id)}
                className={`relative px-4 py-2 text-sm font-medium transition ${
                  tabActivo === item.id
                    ? "border-b-2 border-[#f37021] text-[#f37021]"
                    : "text-slate-500 hover:text-slate-800"
                }`}
                aria-label={incompleta ? `${item.label} (información incompleta)` : item.label}
              >
                {item.label}
                {incompleta ? (
                  <IncompleteDot show className="absolute right-1.5 top-1.5 !h-2 !w-2" />
                ) : null}
              </button>
            );
          })}
        </div>
        {content}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-1.5">
        <h2 className="text-lg font-semibold text-aguara-ink">Configuración</h2>
        <HelpHint text="Datos del local, equipo y backup" label="Ayuda: Configuración" />
      </div>
      <div className="flex flex-wrap gap-2">
        {subtabs.map((item) => {
          const incompleta = incompletas.has(item.id);
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`relative rounded-lg px-3 py-1.5 text-sm font-medium ${
                tabActivo === item.id
                  ? "bg-aguara-orange text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
              aria-label={incompleta ? `${item.label} (información incompleta)` : item.label}
            >
              {item.label}
              {incompleta ? (
                <IncompleteDot show className="absolute -right-0.5 -top-0.5 !h-2 !w-2 ring-2 ring-white" />
              ) : null}
            </button>
          );
        })}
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
    especies_aceptadas: normalizeEspeciesAceptadas(
      clinica.especies_aceptadas,
      clinica.especies_otros,
    ),
    ciudad: clinica.ciudad || "",
    provincia: clinica.provincia || provinciaPorDefecto(),
    descripcion: clinica.descripcion || "",
    maps_url: clinica.maps_url || "",
    permite_citas_tutor: clinica.permite_citas_tutor !== false,
    ...emptyClinicaNotifForm(clinica),
  };
}

function LinkTurneroCard({
  turneroPath,
  turneroUrl,
  enabled,
  linkMsg,
  onCopy,
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm sm:px-5">
      <div className="flex items-center justify-between gap-3">
        <p className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
          Link del turnero
          {!enabled ? (
            <HelpHint text="Activá los turnos online en el perfil para compartir este link." />
          ) : null}
        </p>
        {enabled ? (
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
              title="Copiar link del turnero"
              aria-label="Copiar link del turnero"
              onClick={onCopy}
            >
              <IconCopy className="h-4 w-4" />
            </button>
            <a
              href={turneroPath}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
              title="Abrir turnero"
              aria-label="Abrir turnero"
            >
              <IconExternalLink className="h-4 w-4" />
            </a>
          </div>
        ) : null}
      </div>
      {enabled ? (
        <p className="mt-0.5 break-all text-xs font-medium text-slate-700">{turneroUrl}</p>
      ) : (
        <p className="mt-0.5 text-sm text-slate-500">—</p>
      )}
      {enabled && linkMsg ? (
        <p className="mt-1 text-xs text-emerald-700">{linkMsg}</p>
      ) : null}
    </div>
  );
}

function PerfilSeccionTitulo({ title, onAdd, addLabel, incomplete = false, help }) {
  return (
    <div className="flex items-center gap-1.5">
      <p className="text-sm font-semibold text-aguara-ink">{title}</p>
      {help ? <HelpHint text={help} /> : null}
      <IncompleteDot show={incomplete} />
      {onAdd ? (
        <button
          type="button"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[#f37021] transition hover:bg-[#fff4eb]"
          title={addLabel}
          aria-label={addLabel}
          onClick={onAdd}
        >
          <IconPlus className="h-4 w-4" />
        </button>
      ) : null}
    </div>
  );
}

function Ubicacion({
  clinica,
  onSaved,
  legalPendiente = false,
  startEditTick = 0,
  startHorariosTick = 0,
  startServiciosTick = 0,
  onSetupChanged,
}) {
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
  const [logoError, setLogoError] = useState("");
  const [linkMsg, setLinkMsg] = useState("");
  const [editing, setEditing] = useState(false);
  const [enablingNotif, setEnablingNotif] = useState(false);
  const [notifPendingChecked, setNotifPendingChecked] = useState(null);
  const [notifFeedback, setNotifFeedback] = useState({ type: "", text: "" });
  const clinicaIdRef = useRef(clinica.id);

  const turneroPath = pathTurneroClinica(clinica.id);
  const turneroUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${turneroPath}`
      : turneroPath;

  async function copiarLinkTurnero() {
    setLinkMsg("");
    try {
      const url =
        typeof window !== "undefined"
          ? `${window.location.origin}${turneroPath}`
          : turneroPath;
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
      } else {
        const input = document.createElement("input");
        input.value = url;
        document.body.appendChild(input);
        input.select();
        document.execCommand("copy");
        document.body.removeChild(input);
      }
      setLinkMsg("Link copiado. Podés compartirlo con tutores.");
    } catch {
      setLinkMsg("No se pudo copiar. Copiá el link a mano.");
    }
  }

  const provincias = useMemo(() => provinciasDisponibles(), []);
  const ciudades = useMemo(() => ciudadesDeProvincia(form.provincia), [form.provincia]);
  const [serviciosActivos, setServiciosActivos] = useState([]);
  const [horariosApertura, setHorariosApertura] = useState([]);
  const [horarioModalOpen, setHorarioModalOpen] = useState(false);
  const [serviciosModalOpen, setServiciosModalOpen] = useState(false);

  function resetFromClinica(next = clinica) {
    setForm(buildClinicaPerfilForm(next));
    setLogoUrl(next.logo_url || "");
    setLogoPreview(next.logo_url || "");
    setLogoFile(null);
    setQuitarLogo(false);
    if (logoInputRef.current) logoInputRef.current.value = "";
    setError("");
    setLogoError("");
    setMessage("");
    setNotifFeedback({ type: "", text: "" });
    setNotifPendingChecked(null);
  }

  useEffect(() => {
    if (editing) return undefined;
    let cancelled = false;
    listarServiciosActivos(clinica.id)
      .then((rows) => {
        if (!cancelled) setServiciosActivos(rows || []);
      })
      .catch(() => {
        if (!cancelled) setServiciosActivos([]);
      });
    listarHorarios(clinica.id)
      .then((rows) => {
        if (cancelled) return;
        setHorariosApertura(
          (rows || [])
            .filter((h) => !h.veterinario_id && h.activo !== false)
            .sort((a, b) => Number(a.dia_semana) - Number(b.dia_semana)),
        );
      })
      .catch(() => {
        if (!cancelled) setHorariosApertura([]);
      });
    return () => {
      cancelled = true;
    };
  }, [clinica.id, editing, horarioModalOpen, serviciosModalOpen]);

  useEffect(() => {
    if (!startEditTick) return;
    setEditing(true);
  }, [startEditTick]);

  useEffect(() => {
    if (!startHorariosTick) return;
    setEditing(false);
    setServiciosModalOpen(false);
    setHorarioModalOpen(true);
  }, [startHorariosTick]);

  useEffect(() => {
    if (!startServiciosTick) return;
    setEditing(false);
    setHorarioModalOpen(false);
    setServiciosModalOpen(true);
  }, [startServiciosTick]);

  useEffect(() => {
    resetFromClinica(clinica);
    // Al cambiar de clínica, volver a la vista. El formulario no se abre solo si faltan datos.
    if (clinicaIdRef.current !== clinica.id) {
      clinicaIdRef.current = clinica.id;
      setEditing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinica.id, clinica.logo_url, clinica.nombre, clinica.telefono, clinica.direccion, clinica.sin_local_comercial, clinica.ciudad, clinica.provincia, clinica.zonas_cobertura, clinica.especies_aceptadas, clinica.especies_otros, clinica.descripcion, clinica.maps_url, clinica.permite_citas_tutor, clinica.notif_push_mobile, clinica.notif_canales]);

  useEffect(() => {
    return () => {
      if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
    };
  }, []);

  async function onLogoChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!IMAGE_UPLOAD_TYPES.has(file.type)) {
      setLogoError("El logo tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    setLogoError("");
    try {
      const prepared = await prepareImageFileForUpload(file, IMAGE_COMPRESS_LOGO);
      if (logoPreviewRef.current) URL.revokeObjectURL(logoPreviewRef.current);
      const url = URL.createObjectURL(prepared);
      logoPreviewRef.current = url;
      setLogoFile(prepared);
      setLogoPreview(url);
      setQuitarLogo(false);
    } catch (err) {
      setLogoError(err instanceof Error ? err.message : "No se pudo procesar el logo.");
      event.target.value = "";
    }
  }

  function cancelEdit() {
    if (logoPreviewRef.current) {
      URL.revokeObjectURL(logoPreviewRef.current);
      logoPreviewRef.current = null;
    }
    resetFromClinica(clinica);
    setEditing(false);
  }

  async function handleToggleNotifMobile(checked) {
    setError("");
    setNotifFeedback({ type: "", text: "" });
    setNotifPendingChecked(checked);
    setEnablingNotif(true);
    try {
      if (!checked) {
        const { disablePushNotifications } = await import("@/lib/chapitas/pushClient");
        await disablePushNotifications();
        setForm((f) => ({ ...f, notif_push_mobile: false }));
        setNotifFeedback({
          type: "ok",
          text: "Notificaciones push desactivadas. Guardá el perfil para confirmar.",
        });
        return;
      }
      await pedirPermisoNotificacionesClinica(clinica.id);
      setForm((f) => ({ ...f, notif_push_mobile: true }));
      setNotifFeedback({
        type: "ok",
        text: "Notificaciones push activadas. Guardá el perfil para confirmar.",
      });
    } catch (err) {
      setForm((f) => ({ ...f, notif_push_mobile: false }));
      setNotifFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "No se pudieron activar las notificaciones.",
      });
    } finally {
      setNotifPendingChecked(null);
      setEnablingNotif(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!(await confirmGuardar("el perfil de la clínica"))) return;
    setSaving(true);
    setError("");
    setLogoError("");
    setMessage("");
    try {
      let nextLogoUrl = logoUrl || null;
      if (quitarLogo) nextLogoUrl = null;
      else if (logoFile) {
        try {
          nextLogoUrl = await subirLogoClinica(clinica.id, logoFile);
        } catch (logoErr) {
          setLogoError(
            logoErr instanceof Error ? logoErr.message : "No se pudo subir el logo.",
          );
          return;
        }
      }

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
      const updated = await actualizarClinica(clinica.id, {
        nombre: form.nombre.trim(),
        telefono: form.telefono.trim(),
        direccion: sinLocal ? "" : form.direccion.trim(),
        sin_local_comercial: sinLocal,
        zonas_cobertura: sinLocal ? zonas : [],
        especies_aceptadas: especies,
        especies_otros: null,
        ciudad: sinLocal ? zonas.join(", ") : form.ciudad.trim(),
        provincia: form.provincia.trim(),
        descripcion: form.descripcion.trim() || null,
        maps_url: form.maps_url.trim() || null,
        permite_citas_tutor: Boolean(form.permite_citas_tutor),
        logo_url: nextLogoUrl,
        notif_push_mobile: Boolean(form.notif_push_mobile),
        notif_canales: form.notif_canales,
      });
      setLogoUrl(updated.logo_url || "");
      setLogoPreview(updated.logo_url || "");
      setLogoFile(null);
      setQuitarLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
      setForm(buildClinicaPerfilForm(updated));
      onSaved?.(updated);
      setLogoError("");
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
  const ubicacionPrincipal = clinica.sin_local_comercial
    ? zonasVista.join(", ")
    : String(clinica.direccion || "").trim();
  const ubicacionSecundaria = clinica.sin_local_comercial
    ? String(clinica.provincia || "").trim()
    : [clinica.ciudad, clinica.provincia]
        .map((v) => String(v || "").trim())
        .filter(Boolean)
        .join(", ");
  const mostrarUbicacionSecundaria =
    Boolean(ubicacionSecundaria) &&
    !ubicacionPrincipal.toLowerCase().includes(ubicacionSecundaria.toLowerCase());
  const faltantesPerfil = faltantesPerfilClinica(clinica);
  const faltantes = [
    ...faltantesPerfil,
    legalPendiente && "términos y privacidad",
  ].filter(Boolean);
  const datosIncompletos = faltantes.length > 0;
  const etiquetaEditar = datosIncompletos
    ? "Editar perfil (hay datos incompletos)"
    : "Editar perfil";

  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-2 md:items-start">
        <PanelVistaPreferida audience="clinica" audienceId={clinica.id} />
        <LinkTurneroCard
          turneroPath={turneroPath}
          turneroUrl={turneroUrl}
          enabled={clinica.permite_citas_tutor !== false}
          linkMsg={linkMsg}
          onCopy={copiarLinkTurnero}
        />
      </div>

      {!editing ? (
        <div className={`${cardClass} space-y-4`}>
          {faltantesPerfil.length ? (
            <div className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-950">
              <p className="font-semibold">Tenés datos incompletos</p>
              <p className="mt-1 text-orange-900/80">
                Falta completar: {faltantesPerfil.join(", ")}. Usá el ícono de editar para
                cargarlos.
              </p>
            </div>
          ) : null}
          <h3 className="font-semibold text-aguara-ink">Datos de la clínica</h3>

          <div className="flex flex-wrap items-start gap-4 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
            {clinica.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={clinica.logo_url}
                alt={`Logo de ${clinica.nombre || "la clínica"}`}
                className="h-20 w-20 rounded-xl border border-stone-200 bg-white object-contain p-1"
              />
            ) : (
              <div className="flex h-20 w-20 items-center justify-center rounded-xl border border-dashed border-stone-300 bg-white text-xs text-stone-400">
                Sin logo
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-center gap-1">
                <p className="min-w-0 truncate text-lg font-semibold text-aguara-ink">
                  {clinica.nombre || "—"}
                </p>
                <button
                  type="button"
                  className="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  title={etiquetaEditar}
                  aria-label={etiquetaEditar}
                  onClick={() => setEditing(true)}
                >
                  <IconEdit className="h-4 w-4" />
                  <IncompleteDot
                    show={datosIncompletos}
                    className="absolute -right-1 -top-1 !h-2.5 !w-2.5 ring-2 ring-white"
                  />
                </button>
              </div>
              <p className="mt-0.5 flex items-center gap-1.5 text-sm text-stone-600">
                <IconPhone className="h-3.5 w-3.5 shrink-0 text-stone-400" />
                {clinica.telefono || "Sin teléfono"}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="flex min-w-0 items-start gap-1.5 text-sm text-stone-600">
                  <IconMapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-stone-400" />
                  <span className="min-w-0">
                    <span className="font-medium text-aguara-ink">
                      {ubicacionPrincipal || "—"}
                    </span>
                    {mostrarUbicacionSecundaria ? (
                      <span className="mt-0.5 block text-xs text-stone-500">
                        {ubicacionSecundaria}
                      </span>
                    ) : null}
                    {clinica.sin_local_comercial ? (
                      <span className="mt-0.5 block text-[10px] font-medium uppercase tracking-wide text-stone-400">
                        Zonas de cobertura
                      </span>
                    ) : null}
                  </span>
                </p>
                {clinica.maps_url ? (
                  <a
                    href={clinica.maps_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-aguara-orange underline-offset-2 hover:underline"
                  >
                    Google Maps
                    <IconExternalLink className="h-3.5 w-3.5" />
                  </a>
                ) : null}
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <p className="text-sm font-semibold text-aguara-ink">Datos generales</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <ReadField
                label="Modalidad"
                value={
                  clinica.sin_local_comercial
                    ? "Sin local comercial (a domicilio)"
                    : "Con local comercial"
                }
              />
              <ReadField label="Descripción" value={clinica.descripcion} />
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
                    <ul className="mt-1 flex flex-wrap gap-1.5">
                      {list.map((esp) => (
                        <li
                          key={esp}
                          className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-aguara-ink"
                          title={esp}
                        >
                          {esp}
                        </li>
                      ))}
                    </ul>
                  );
                })()}
              </ReadField>
            </div>
          </section>

          <section className="space-y-3">
            <PerfilSeccionTitulo
              title="Horario"
              onAdd={() => setHorarioModalOpen(true)}
              addLabel="Cargar horario"
              incomplete={horariosApertura.length === 0}
              help="Usá el + para cargar el horario de apertura."
            />
            {horariosApertura.length ? (
              <ul className="flex flex-wrap gap-1.5">
                {horariosApertura.map((slot) => (
                  <li
                    key={slot.id}
                    className="inline-flex rounded-full bg-stone-100 px-2.5 py-1 text-xs font-medium text-aguara-ink"
                  >
                    {DIAS_SEMANA[slot.dia_semana]} · {formatTime(slot.hora_inicio)}–
                    {formatTime(slot.hora_fin)}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-aguara-ink">—</p>
            )}
          </section>

          <div className="grid gap-4 md:grid-cols-2 md:items-start">
            <section className="space-y-3">
              <PerfilSeccionTitulo
                title="Servicios que ofrece"
                onAdd={() => setServiciosModalOpen(true)}
                addLabel="Gestionar servicios"
                incomplete={serviciosActivos.length === 0}
                help="Usá el + para activar o agregar servicios."
              />
              {serviciosActivos.length ? (
                <ul className="flex flex-wrap gap-1.5">
                  {serviciosActivos.map((s) => (
                    <li
                      key={s.id}
                      className="inline-flex rounded-full bg-[#fff4eb] px-2.5 py-1 text-xs font-medium text-aguara-orange"
                    >
                      {s.nombre}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-aguara-ink">—</p>
              )}
            </section>

            <section className="space-y-2">
              <div className="flex items-center gap-1.5">
                <p className="text-sm font-semibold text-aguara-ink">Turnos online</p>
                <HelpHint
                  text={
                    clinica.permite_citas_tutor === false
                      ? "Los tutores no pueden solicitar ni reprogramar turnos"
                      : "Los tutores pueden solicitar / reprogramar turnos"
                  }
                />
              </div>
              <p
                className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  clinica.permite_citas_tutor === false
                    ? "bg-stone-100 text-stone-600"
                    : "bg-[#fff4eb] text-aguara-orange"
                }`}
              >
                {clinica.permite_citas_tutor === false
                  ? "Turnos online desactivados"
                  : "Turnos online activos"}
              </p>
            </section>
          </div>

          <section className="space-y-3">
            <p className="text-sm font-semibold text-aguara-ink">Notificaciones</p>
            <div className="grid gap-4 sm:grid-cols-2">
              <ReadField
                label="Push en el celular"
                value={clinica.notif_push_mobile ? "Activadas" : "Desactivadas"}
              />
              <ReadField
                label="Canales"
                value={labelsFromCanales(clinica.notif_canales)}
              />
            </div>
          </section>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className={`${cardClass} space-y-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-1.5">
              <h3 className="font-semibold text-aguara-ink">Editar perfil</h3>
              <HelpHint text="Modificá los datos y guardá los cambios. El horario y la oferta de la clínica se gestionan con el + en la vista del perfil." />
            </div>
            <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
              Cancelar
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field
              label="Logo de la clínica"
              id="cfg-logo"
              className="sm:col-span-2"
              help="JPG, PNG o WebP · máx. 2 MB (comprimimos automáticamente si hace falta). Lo ven los tutores en turnos y perfil."
            >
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
              {logoError ? (
                <p className="mt-2 text-sm text-red-700" role="alert">
                  {logoError}
                </p>
              ) : null}
            </Field>
            <Field label="Nombre" id="cfg-nombre" incomplete={isBlankValue(form.nombre)}>
              <input
                id="cfg-nombre"
                required
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.nombre))}
                value={form.nombre}
                onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              />
            </Field>
            <Field label="Teléfono" id="cfg-tel" incomplete={isBlankValue(form.telefono)}>
              <input
                id="cfg-tel"
                required
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.telefono))}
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
              <span className="inline-flex items-center gap-1.5">
                <span className="font-medium">Sin local comercial</span>
                <HelpHint text="Servicio a domicilio: sin dirección; los departamentos son las zonas de cobertura." />
              </span>
            </label>
            {!form.sin_local_comercial ? (
              <Field
                label="Dirección"
                id="cfg-dir"
                className="sm:col-span-2"
                incomplete={isBlankValue(form.direccion)}
              >
                <input
                  id="cfg-dir"
                  required
                  className={withIncompleteFieldClass(fieldClass, isBlankValue(form.direccion))}
                  value={form.direccion}
                  onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
                />
              </Field>
            ) : null}
            <Field
              label="Provincia"
              id="cfg-prov"
              className="sm:col-span-2"
              incomplete={isBlankValue(form.provincia)}
            >
              <OptionCombobox
                id="cfg-prov"
                required
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.provincia))}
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
              </OptionCombobox>
            </Field>
            {form.sin_local_comercial ? (
              <div className="sm:col-span-2">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800">
                  <IncompleteDot show={isBlankValue(form.zonas_cobertura)} />
                  Zonas de cobertura
                  <HelpHint text="Departamentos donde ofrecés atención a domicilio." />
                </p>
                <div
                  className={`grid max-h-56 gap-2 overflow-y-auto p-3 sm:grid-cols-2 ${
                    isBlankValue(form.zonas_cobertura)
                      ? incompleteGroupBoxClass
                      : "rounded-xl border border-stone-200 bg-stone-50"
                  }`}
                >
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
              <Field
                label="Ciudad / departamento"
                id="cfg-ciudad"
                className="sm:col-span-2"
                incomplete={isBlankValue(form.ciudad)}
              >
                <OptionCombobox
                  id="cfg-ciudad"
                  required
                  className={withIncompleteFieldClass(fieldClass, isBlankValue(form.ciudad))}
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
                </OptionCombobox>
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
            <div className="sm:col-span-2">
              <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800">
                Especies que acepta
                <HelpHint text="Marcá las especies que atienden en esta clínica." />
              </p>
              <div className="grid max-h-64 gap-2 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
                {CATALOGO_ESPECIES_CLINICA.map((especie) => {
                  const checked = (form.especies_aceptadas || []).includes(especie);
                  return (
                    <label
                      key={especie}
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
                              ? current.filter((c) => c !== especie)
                              : [...current, especie];
                            return { ...f, especies_aceptadas: next };
                          })
                        }
                      />
                      <span>{especie}</span>
                    </label>
                  );
                })}
              </div>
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
          <ClinicaNotificacionesCampos
            form={form}
            setForm={setForm}
            enablingNotif={enablingNotif}
            notifPendingChecked={notifPendingChecked}
            notifFeedback={notifFeedback}
            onTogglePush={handleToggleNotifMobile}
          />
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving} className={primaryBtnClass}>
              {saving ? "Guardando…" : "Guardar"}
            </button>
            <button type="button" className={secondaryBtnClass} onClick={cancelEdit} disabled={saving}>
              Cancelar
            </button>
          </div>
        </form>
      )}

      <PanelModal
        open={horarioModalOpen}
        title="Horario de apertura"
        onClose={() => setHorarioModalOpen(false)}
        size="lg"
      >
        <Horarios
          clinicaId={clinica.id}
          embedded
          onChanged={() => onSetupChanged?.()}
        />
      </PanelModal>

      <PanelModal
        open={serviciosModalOpen}
        title="Servicios que ofrece"
        onClose={() => setServiciosModalOpen(false)}
        size="xl"
      >
        <Servicios
          clinicaId={clinica.id}
          embedded
          onChanged={() => onSetupChanged?.()}
        />
      </PanelModal>
    </div>
  );
}

const emptyVetForm = {
  nombre: "",
  email: "",
  matricula: "",
  firma_digital: "",
};

function Veterinarios({ clinicaId, onChanged, startCreateTick = 0 }) {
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
  const vetServiciosSaveRef = useRef(null);

  async function reload() {
    setItems(await listarVeterinarios(clinicaId));
    onChanged?.();
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  useEffect(() => {
    if (!startCreateTick) return;
    openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startCreateTick]);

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
    if (
      !(await confirmGuardar(
        editingId
          ? "el perfil y los servicios del veterinario"
          : "el nuevo veterinario",
      ))
    ) {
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
        // La especialidad la sincroniza guardarServiciosDeVeterinario.
        especialidad: existing?.especialidad ?? null,
      };
      if (editingId) {
        const vetId = editingId;
        await actualizarVeterinario(vetId, payload);
        // Persistir checkboxes de servicios (antes estaban solo en un botón aparte).
        if (typeof vetServiciosSaveRef.current === "function") {
          await vetServiciosSaveRef.current();
        }
        await reload();
        setError("");
        setMessage("Perfil y servicios del veterinario guardados.");
        setShowForm(false);
        setEditingId(null);
        setForm(emptyVetForm);
      } else {
        const created = await crearVeterinario(clinicaId, payload);
        await reload();
        // Mantener el modal abierto en modo edición para cargar agenda y servicios.
        setEditingId(created.id);
        setForm({
          nombre: created.nombre || payload.nombre,
          email: created.email || payload.email || "",
          matricula: created.matricula || payload.matricula,
          firma_digital: created.firma_digital || payload.firma_digital || "",
        });
        setError("");
        setMessage(
          "Veterinario registrado. Completá su agenda y servicios en la sección de abajo.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el veterinario.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className={`${cardClass} flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between`}>
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-aguara-ink">Perfiles de veterinarios</h3>
          <HelpHint text="Cada vet define su agenda y elige entre los servicios activos de la clínica." />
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

      <PanelModal
        open={showForm}
        size="lg"
        title={editingId ? "Editar veterinario" : "Nuevo veterinario"}
        onClose={closeForm}
        footer={
          <>
            <button type="button" className={panelSecondaryBtn} onClick={closeForm} disabled={saving}>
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
            <Field
              label="Nombre y apellido"
              id="vet-nombre"
              help={
                editingId
                  ? undefined
                  : "Después de registrar vas a poder cargar su horario y servicios en este mismo modal."
              }
            >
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
          <Field
            label="Firma digital (dibujar o subir imagen)"
            id="vet-firma"
            help="Podés firmar en pantalla o subir una foto/escaneo (JPG, PNG o WebP, máx. 2 MB; comprimimos si hace falta). Se usa al cerrar historias clínicas."
          >
            <SignaturePad
              key={firmaKey}
              value={form.firma_digital}
              onChange={(dataUrl) => setForm((f) => ({ ...f, firma_digital: dataUrl }))}
            />
          </Field>
          {error ? <p className="text-sm text-red-700">{error}</p> : null}
          {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        </form>
        {editingId ? (
          <div className="mt-4 space-y-4 border-t border-stone-100 pt-4">
            <h4 className="text-sm font-semibold text-aguara-ink">Agenda y servicios</h4>
            <VetHorariosPanel clinicaId={clinicaId} veterinarioId={editingId} />
            <VetServiciosPanel
              clinicaId={clinicaId}
              veterinarioId={editingId}
              saveRef={vetServiciosSaveRef}
              onSaved={() => reload().catch(() => {})}
            />
          </div>
        ) : null}
      </PanelModal>

      <PanelModal
        open={Boolean(viewingVet)}
        size="lg"
        title={viewingVet ? viewingVet.nombre : "Veterinario"}
        onClose={() => setViewingVet(null)}
        footer={
          viewingVet ? (
            <>
              <button
                type="button"
                className={panelSecondaryBtn}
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
      </PanelModal>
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

/** Opciones cada 15 min — evita el picker nativo (azul del SO). */
const HORAS_QUARTERS = Array.from({ length: 24 * 4 }, (_, i) => {
  const h = String(Math.floor(i / 4)).padStart(2, "0");
  const m = String((i % 4) * 15).padStart(2, "0");
  return `${h}:${m}`;
});

function HorarioTimeSelect({ value, onChange, className, "aria-label": ariaLabel }) {
  const v = toTimeInput(value) || "09:00";
  const options =
    v && !HORAS_QUARTERS.includes(v) ? [v, ...HORAS_QUARTERS] : HORAS_QUARTERS;
  return (
    <OptionCombobox
      className={className}
      value={v}
      aria-label={ariaLabel}
      onChange={(e) => onChange(e.target.value)}
    >
      {options.map((t) => (
        <option key={t} value={t}>
          {t}
        </option>
      ))}
    </OptionCombobox>
  );
}

function HorarioFranjaForm({
  confirmLabel,
  onSave,
  initial = null,
  onCancelEdit,
  diasHabilitados = null,
}) {
  const editing = Boolean(initial?.id);
  const diasOpts = useMemo(() => {
    const all = DIAS_SEMANA.map((n, i) => ({ i, n }));
    if (!Array.isArray(diasHabilitados) || !diasHabilitados.length) return all;
    const set = new Set(diasHabilitados.map((d) => Number(d)));
    if (initial?.id != null && initial.dia_semana != null) {
      set.add(Number(initial.dia_semana));
    }
    const filtered = all.filter((d) => set.has(d.i));
    return filtered.length ? filtered : all;
  }, [diasHabilitados, initial?.id, initial?.dia_semana]);
  const primerDia = String(diasOpts[0]?.i ?? 1);
  const ultimoDia = String(diasOpts[diasOpts.length - 1]?.i ?? 5);

  const [modo, setModo] = useState("dia"); // dia | rango
  const [diaSemana, setDiaSemana] = useState(primerDia);
  const [diaDesde, setDiaDesde] = useState(primerDia);
  const [diaHasta, setDiaHasta] = useState(ultimoDia);
  const [horaInicio, setHoraInicio] = useState("09:00");
  const [horaFin, setHoraFin] = useState("18:00");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!initial?.id) {
      setModo("dia");
      setDiaSemana(primerDia);
      setDiaDesde(primerDia);
      setDiaHasta(ultimoDia);
      setHoraInicio("09:00");
      setHoraFin("18:00");
      return;
    }
    setModo("dia");
    setDiaSemana(String(initial.dia_semana ?? primerDia));
    setHoraInicio(toTimeInput(initial.hora_inicio) || "09:00");
    setHoraFin(toTimeInput(initial.hora_fin) || "18:00");
  }, [initial?.id, initial?.dia_semana, initial?.hora_inicio, initial?.hora_fin, primerDia, ultimoDia]);

  useEffect(() => {
    if (editing) return;
    const allowed = new Set(diasOpts.map((d) => String(d.i)));
    if (!allowed.has(String(diaSemana))) setDiaSemana(primerDia);
    if (!allowed.has(String(diaDesde))) setDiaDesde(primerDia);
    if (!allowed.has(String(diaHasta))) setDiaHasta(ultimoDia);
  }, [diasOpts, diaSemana, diaDesde, diaHasta, primerDia, ultimoDia, editing]);

  const diasHabilitadosSet = useMemo(
    () => new Set(diasOpts.map((d) => d.i)),
    [diasOpts],
  );
  const dias =
    !editing && modo === "rango"
      ? diasEnRango(diaDesde, diaHasta).filter((d) => diasHabilitadosSet.has(d))
      : [Number(diaSemana)];
  const labelDias = etiquetaRangoDias(dias);

  // Cajas chicas a ancho fijo para caber en una sola fila (sin bajar text-sm).
  const boxBase = `${fieldClass} !h-9 !min-h-9 !py-1.5 !px-2 min-w-0`;
  const dayBox = `${boxBase} !w-[7rem]`;
  const timeBox = `${boxBase} !w-[5.25rem]`;
  const addBtnClass = `${primaryBtnClass} !h-9 !w-9 !min-w-9 !px-0 shrink-0`;
  const rowClass = "flex flex-wrap items-end gap-1.5";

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
        <div className={rowClass}>
          <OptionCombobox
            className={dayBox}
            value={diaSemana}
            onChange={(e) => setDiaSemana(e.target.value)}
            aria-label="Día"
          >
            {diasOpts.map(({ i, n }) => (
              <option key={n} value={i}>
                {n}
              </option>
            ))}
          </OptionCombobox>
          <HorarioTimeSelect
            className={timeBox}
            value={horaInicio}
            onChange={setHoraInicio}
            aria-label="Hora inicio"
          />
          <HorarioTimeSelect
            className={timeBox}
            value={horaFin}
            onChange={setHoraFin}
            aria-label="Hora fin"
          />
          <div className="flex items-center gap-1">
            <button
              type="submit"
              className={addBtnClass}
              disabled={saving}
              title={saving ? "Guardando…" : editing ? "Guardar cambios" : "Agregar horario"}
              aria-label={saving ? "Guardando…" : editing ? "Guardar cambios" : "Agregar horario"}
            >
              {editing ? <IconEdit className="h-4 w-4" /> : <IconPlus className="h-4 w-4" />}
            </button>
            {editing ? (
              <button
                type="button"
                className={`${secondaryBtnClass} !h-9 !px-3`}
                disabled={saving}
                onClick={() => onCancelEdit?.()}
              >
                Cancelar
              </button>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="space-y-1.5">
          <div className={rowClass}>
            <label className="block text-xs font-medium text-stone-800">
              Desde
              <OptionCombobox
                className={`${dayBox} mt-1 block`}
                value={diaDesde}
                onChange={(e) => setDiaDesde(e.target.value)}
              >
                {diasOpts.map(({ i, n }) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </OptionCombobox>
            </label>
            <label className="block text-xs font-medium text-stone-800">
              Hasta
              <OptionCombobox
                className={`${dayBox} mt-1 block`}
                value={diaHasta}
                onChange={(e) => setDiaHasta(e.target.value)}
              >
                {diasOpts.map(({ i, n }) => (
                  <option key={n} value={i}>
                    {n}
                  </option>
                ))}
              </OptionCombobox>
            </label>
            <HorarioTimeSelect
              className={timeBox}
              value={horaInicio}
              onChange={setHoraInicio}
              aria-label="Hora inicio"
            />
            <HorarioTimeSelect
              className={timeBox}
              value={horaFin}
              onChange={setHoraFin}
              aria-label="Hora fin"
            />
            <button
              type="submit"
              className={addBtnClass}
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
  const [apertura, setApertura] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  async function reload() {
    const all = await listarHorarios(clinicaId);
    setApertura((all || []).filter((h) => !h.veterinario_id && h.activo !== false));
    setItems((all || []).filter((h) => h.veterinario_id === veterinarioId));
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, veterinarioId]);

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div>
        <div className="flex items-center gap-1.5">
          <h5 className="text-sm font-semibold text-aguara-ink">Su agenda semanal</h5>
          <HelpHint text="Podés cargar un día o un rango (ej. lunes a viernes) con el mismo horario. Debe quedar dentro de la apertura del local." />
        </div>
        {apertura.length === 0 ? (
          <p className="mt-1 text-xs text-amber-800">
            Todavía no hay horario de apertura. Configuralo en Configuración → Perfil, en
            Horario, antes de cargar la agenda del veterinario.
          </p>
        ) : (
          <div className="mt-2">
            <p className="mb-1 text-xs font-medium text-stone-600">Apertura del local</p>
            <ul className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-stone-600 sm:grid-cols-2 md:grid-cols-3">
              {[...apertura]
                .sort((a, b) => Number(a.dia_semana) - Number(b.dia_semana))
                .map((h) => (
                  <li key={h.id || `${h.dia_semana}-${h.hora_inicio}`}>
                    <span className="font-medium text-stone-700">
                      {DIAS_SEMANA[h.dia_semana]}
                    </span>
                    {` ${formatTime(h.hora_inicio)}–${formatTime(h.hora_fin)}`}
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
      <HorarioFranjaForm
        confirmLabel={
          editing ? "los cambios del horario del veterinario" : "el horario del veterinario"
        }
        initial={editing}
        diasHabilitados={[
          ...new Set(apertura.map((h) => Number(h.dia_semana)).filter((d) => d >= 0 && d <= 6)),
        ]}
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

function VetServiciosPanel({ clinicaId, veterinarioId, onSaved, saveRef }) {
  const [servicios, setServicios] = useState([]);
  const [selected, setSelected] = useState([]);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const selectedRef = useRef([]);

  useEffect(() => {
    selectedRef.current = selected;
  }, [selected]);

  async function reload() {
    const [all, ids] = await Promise.all([
      listarServicios(clinicaId),
      listarIdsServiciosDeVeterinario(veterinarioId),
    ]);
    // Solo los que la clínica ofrece (activos en Config → Perfil).
    const disponibles = (all || [])
      .filter((s) => s.activo !== false)
      .slice()
      .sort((a, b) => String(a.nombre || "").localeCompare(String(b.nombre || ""), "es"));
    setServicios(disponibles);
    const validIds = new Set(disponibles.map((s) => String(s.id)));
    const nextSelected = (ids || [])
      .map((id) => String(id))
      .filter((id) => validIds.has(id));
    setSelected(nextSelected);
    selectedRef.current = nextSelected;
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, veterinarioId]);

  // Permite que el "Guardar" del modal persista también estos checkboxes.
  useEffect(() => {
    if (!saveRef) return undefined;
    saveRef.current = async () => {
      await guardarServiciosDeVeterinario(veterinarioId, selectedRef.current);
    };
    return () => {
      saveRef.current = null;
    };
  }, [saveRef, veterinarioId]);

  function toggle(id) {
    const sid = String(id);
    setSelected((prev) =>
      prev.includes(sid) ? prev.filter((x) => x !== sid) : [...prev, sid],
    );
  }

  return (
    <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
      <div className="flex items-center gap-1.5">
        <h5 className="text-sm font-semibold text-aguara-ink">Servicios que atiende</h5>
        <HelpHint text="Marcá los servicios activos de la clínica que este veterinario ofrece. Se guardan al pulsar Guardar abajo o el botón de esta sección." />
      </div>
      {servicios.length === 0 ? (
        <p className="text-sm text-stone-500">
          No hay servicios activos. Activá u ofrecé servicios en Configuración → Perfil.
        </p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {servicios.map((s) => {
            const sid = String(s.id);
            return (
              <li key={sid}>
                <label className="flex cursor-pointer items-center gap-2 text-sm text-aguara-ink">
                  <input
                    type="checkbox"
                    checked={selected.includes(sid)}
                    onChange={() => toggle(sid)}
                  />
                  <span>{s.nombre}</span>
                </label>
              </li>
            );
          })}
        </ul>
      )}
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <button
        type="button"
        className={`${primaryBtnClass} gap-2`}
        disabled={saving || servicios.length === 0}
        onClick={async () => {
          setSaving(true);
          setError("");
          setMessage("");
          try {
            if (!(await confirmGuardar("los servicios del veterinario"))) return;
            await guardarServiciosDeVeterinario(veterinarioId, selectedRef.current);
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
        {saving ? "Guardando…" : "Guardar servicios"}
      </button>
    </div>
  );
}

function Servicios({ clinicaId, onChanged, embedded = false }) {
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
    onChanged?.();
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
      onChanged?.();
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

      <div className={`${embedded ? "space-y-4" : `${cardClass} space-y-4`}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h3 className="font-semibold text-aguara-ink">Servicios generales</h3>
            <HelpHint text="Catálogo común a todas las clínicas. Activá solo los que ofrezcan en este local. La vacunación, si está activa, registra historial y recordatorio." />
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
          <div className="flex items-center gap-1.5">
            <h4 className="text-sm font-semibold text-slate-900">Servicios propios de esta clínica</h4>
            <HelpHint text="Agregalos con el botón +. No forman parte del catálogo general." />
          </div>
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

      <PanelModal
        open={modalOpen}
        title="Nuevo servicio"
        onClose={closeModal}
        footer={
          <>
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={savingNuevo}
              onClick={closeModal}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="cfg-nuevo-servicio"
              className={panelPrimaryBtn}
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
      </PanelModal>
    </div>
  );
}

function Horarios({ clinicaId, onChanged, embedded = false }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);

  async function reload() {
    const horarios = await listarHorarios(clinicaId);
    setItems(horarios.filter((h) => !h.veterinario_id));
    onChanged?.();
  }

  useEffect(() => {
    reload().catch((err) => setError(err.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  return (
    <div className={`${embedded ? "space-y-4" : `${cardClass} space-y-4`}`}>
      <div className="flex items-center gap-1.5">
        {embedded ? (
          <p className="text-sm font-semibold text-aguara-ink">Horario de apertura del local</p>
        ) : (
          <h3 className="font-semibold text-aguara-ink">Horario de apertura del local</h3>
        )}
        <HelpHint text="Definí un día o un rango (ej. lunes a viernes) con el mismo horario. Los veterinarios cargan su agenda dentro de esta apertura." />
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

