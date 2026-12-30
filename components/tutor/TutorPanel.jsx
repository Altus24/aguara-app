"use client";

import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import {
  IconCalendar,
  IconCard,
  IconClock,
  IconFile,
  IconGrid,
  IconPaw,
  IconSettings,
  IconUsers,
} from "@/components/panel/icons";
import "@/components/panel/panel.css";
import {
  PanelBackBar,
  PanelBackButton,
  PanelNavProvider,
} from "@/components/shared/PanelNavContext";
import NotifBellDropdown from "@/components/shared/NotifBellDropdown";
import EscaneoMapa from "@/components/tutor/EscaneoMapa";
import RegistroPendienteCard from "@/components/tutor/RegistroPendienteCard";
import AuthUpgradeBanner from "@/components/auth/AuthUpgradeBanner";
import TareasPendientesCard from "@/components/shared/TareasPendientesCard";
import AvisosSetupFila from "@/components/shared/AvisosSetupFila";
import { IncompleteDot } from "@/components/tutor/ui";
import { faltantesPerfilTutor, tareasSetupTutor } from "@/lib/chapitas/setupTareas";
import DashboardSection from "@/components/tutor/DashboardSection";
import { useBindPanelView, usePanelView } from "@/context/PanelViewContext";
import { useTutorAuth } from "@/context/TutorAuthContext";
import { obtenerAceptacionLegal } from "@/lib/chapitas/aceptacionLegal";
import { panelShellClassName } from "@/lib/chapitas/panelViewPrefs";
import { usePanelShellMode } from "@/lib/chapitas/usePanelShellMode";
import { usePanelTabUrl } from "@/lib/chapitas/usePanelTabUrl";
import {
  actualizarTutor,
  getEscaneoById,
  listarNotificacionesTutor,
  listarSolicitudesCompartirTutor,
  listarSolicitudesPerfilTutor,
  marcarNotificacionTutorLeida,
  marcarNotificacionesTutorLeidas,
} from "@/lib/chapitas/tutorPortal";

function SectionLoading() {
  return <p className="text-sm text-stone-500">Cargando…</p>;
}

const AgendaSection = dynamic(() => import("@/components/tutor/AgendaSection"), {
  loading: SectionLoading,
});
const HistorialSection = dynamic(() => import("@/components/tutor/HistorialSection"), {
  loading: SectionLoading,
});
const PagosSection = dynamic(() => import("@/components/tutor/PagosSection"), {
  loading: SectionLoading,
});
const MascotasSection = dynamic(() => import("@/components/tutor/MascotasSection"), {
  loading: SectionLoading,
});
const PerfilSection = dynamic(() => import("@/components/tutor/PerfilSection"), {
  loading: SectionLoading,
});
const PermisosSection = dynamic(() => import("@/components/tutor/PermisosSection"), {
  loading: SectionLoading,
});
const RecordatoriosSection = dynamic(
  () => import("@/components/tutor/RecordatoriosSection"),
  { loading: SectionLoading },
);

function NotifCloseButton({ onClick }) {
  return (
    <button
      type="button"
      aria-label="Cerrar"
      title="Cerrar"
      onClick={onClick}
      className="absolute -right-2 -top-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-amber-800/70 hover:bg-amber-100 hover:text-amber-950 sm:static"
    >
      ×
    </button>
  );
}

const TIPOS_CITA_NOTIF = new Set(["cita_confirmada", "cita_cancelada", "cita_reprogramada"]);
const TIPOS_ESCANEO_NOTIF = new Set(["qr_escaneo"]);
const TABS_CON_TURNOS = new Set(["dashboard", "agenda", "recordatorios"]);
const POLL_AVISOS_MS = 12000;

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: IconGrid },
  { id: "recordatorios", label: "Recordatorios", icon: IconClock },
  { id: "mascotas", label: "Mis mascotas", icon: IconPaw },
  { id: "agenda", label: "Turnos", icon: IconCalendar },
  { id: "historial", label: "Historial", icon: IconFile },
  { id: "pagos", label: "Pagos", icon: IconCard },
  { id: "permisos", label: "Permisos", icon: IconUsers },
  { id: "perfil", label: "Perfil", icon: IconSettings },
];

const NAV_IDS = new Set(NAV.map((item) => item.id));
const TAB_STORAGE_KEY = "aguara_tutor_v3_panel_tab";
const DEFAULT_TAB = "dashboard";

const TAB_ALIASES = {
  citas: "agenda",
  historiales: "historial",
  config: "perfil",
};

function readStoredTab() {
  if (typeof window === "undefined") return DEFAULT_TAB;
  try {
    const fromUrl = new URLSearchParams(window.location.search).get("tab");
    const mappedUrl = TAB_ALIASES[fromUrl] || fromUrl;
    if (NAV_IDS.has(mappedUrl)) return mappedUrl;
    const stored = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    const mapped = TAB_ALIASES[stored] || stored;
    return NAV_IDS.has(mapped) ? mapped : DEFAULT_TAB;
  } catch {
    return DEFAULT_TAB;
  }
}

export default function TutorPanel() {
  const {
    tutor,
    isAuthenticated,
    authLoading,
    signOut,
    refreshTutor,
    needsAuthUpgrade,
    upgradePassword,
    signInWithGoogle,
  } = useTutorAuth();
  const { vista } = usePanelView();
  useBindPanelView("tutor", tutor?.id);
  const { useMobileShell, useDesktopShell } = usePanelShellMode(vista);
  const router = useRouter();
  const searchParams = useSearchParams();

  const [tab, setTab] = useState(readStoredTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [pendientesPerfil, setPendientesPerfil] = useState(0);
  const [notifMensaje, setNotifMensaje] = useState("");
  const [notifCita, setNotifCita] = useState(null);
  const [notifEscaneo, setNotifEscaneo] = useState(null);
  const [escaneoDetalle, setEscaneoDetalle] = useState(null);
  const [showEscaneoMapa, setShowEscaneoMapa] = useState(false);
  /** Si el tutor cerró el banner a mano, no lo reabrimos en el poll hasta nuevo escaneo. */
  const [escaneoDismissedId, setEscaneoDismissedId] = useState(null);
  const [perfilAlertDismissed, setPerfilAlertDismissed] = useState(false);
  const [perfilFocus, setPerfilFocus] = useState(null);
  /** Aceptación de términos del tutor `id` (las altas de clínica no la tienen). */
  const [registro, setRegistro] = useState(null);
  const registroListo = Boolean(tutor?.id) && registro?.id === tutor.id;
  const registroPendiente = registroListo && Boolean(registro.pendiente);
  const [agendaPrefill, setAgendaPrefill] = useState(null);
  const [mascotaPerfilId, setMascotaPerfilId] = useState(null);
  const [nestedResetTick, setNestedResetTick] = useState(0);
  const [mountedTabs, setMountedTabs] = useState(() => new Set([readStoredTab()]));
  const [citasRefreshTick, setCitasRefreshTick] = useState(0);
  const lastCitaNotifIdRef = useRef(null);
  const citasTabPrimedRef = useRef(false);
  const citasFocusAtRef = useRef(0);

  function bumpCitasRefresh() {
    setCitasRefreshTick((n) => n + 1);
  }

  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, [tab]);

  function selectTab(next, opts = {}) {
    const mapped = TAB_ALIASES[next] || next;
    if (!NAV_IDS.has(mapped)) return;
    const sameTab = mapped === tab;
    const hasFocus = Boolean(opts.agendaPrefill) || Boolean(opts.mascotaFocusId);
    const fromUrl = Boolean(opts.fromUrl);
    setMenuOpen(false);
    if (opts.agendaPrefill) {
      setAgendaPrefill(opts.agendaPrefill);
    } else if (!opts.keepPrefill) {
      setAgendaPrefill(null);
    }
    if (opts.mascotaFocusId) {
      setMascotaPerfilId(String(opts.mascotaFocusId));
    }
    if (sameTab) {
      if (!hasFocus && !fromUrl) setNestedResetTick((k) => k + 1);
    } else {
      setTab(mapped);
      // Keep-alive: al entrar sin foco a un ítem, listado principal (no la última ficha).
      if (!hasFocus) {
        if (mapped === "mascotas") setMascotaPerfilId(null);
        setNestedResetTick((k) => k + 1);
      }
    }
    try {
      window.sessionStorage.setItem(TAB_STORAGE_KEY, mapped);
    } catch {
      /* ignore */
    }
  }

  const { markApplyingFromUrl, writeTabUrl } = usePanelTabUrl({
    basePath: "/tutor",
    tab,
    defaultTab: DEFAULT_TAB,
    navIds: NAV_IDS,
    aliases: TAB_ALIASES,
    onTabFromUrl: (tabId) => selectTab(tabId, { fromUrl: true }),
  });

  function goBack() {
    // Sin vista anidada: volver al dashboard (inicio del panel tutor).
    setAgendaPrefill(null);
    if (tab !== DEFAULT_TAB) {
      selectTab(DEFAULT_TAB);
      return;
    }
    setNestedResetTick((k) => k + 1);
  }

  const panelNavValue = useMemo(
    () => ({
      goBack,
      tab,
      selectTab,
      homeTab: DEFAULT_TAB,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tab],
  );

  useEffect(() => {
    if (useDesktopShell) setMenuOpen(false);
  }, [useDesktopShell]);

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/login?rol=tutor&from=/tutor");
    }
  }, [authLoading, isAuthenticated, router]);

  // Deep links one-shot (?sacar=, ?mascota=, ?escaneo=). El tab lo sincroniza usePanelTabUrl.
  useEffect(() => {
    const sacar = searchParams.get("sacar") === "1";
    const mascota = searchParams.get("mascota");
    const clinica = searchParams.get("clinica");
    const servicio = searchParams.get("servicio");
    const fecha = searchParams.get("fecha");
    const hora = searchParams.get("hora");
    const escaneoFlag = searchParams.get("escaneo") === "1";
    if (!sacar && !mascota && !escaneoFlag) return;

    markApplyingFromUrl();
    if (escaneoFlag) {
      selectTab("mascotas", { fromUrl: true });
      setShowEscaneoMapa(true);
    } else if (sacar) {
      selectTab("agenda", {
        fromUrl: true,
        agendaPrefill: {
          openForm: true,
          mascotaId: mascota || null,
          clinicaId: clinica || null,
          servicioId: servicio || null,
          fecha: fecha || null,
          hora: hora || null,
        },
      });
    } else if (mascota) {
      selectTab("mascotas", { fromUrl: true, mascotaFocusId: mascota });
    }

    // Limpiar one-shot; conservar ?tab= para el historial del atrás nativo.
    const keepTab = sacar ? "agenda" : "mascotas";
    writeTabUrl(keepTab, { push: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!notifEscaneo?.escaneo_id) {
        setEscaneoDetalle(null);
        return;
      }
      try {
        const row = await getEscaneoById(notifEscaneo.escaneo_id);
        if (!cancelled) setEscaneoDetalle(row);
      } catch {
        if (!cancelled) setEscaneoDetalle(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [notifEscaneo?.escaneo_id]);

  // Al cambiar de pestaña se revisa otra vez: el plazo puede vencer con el panel abierto.
  useEffect(() => {
    const id = tutor?.id;
    if (!id) return undefined;
    let cancelled = false;
    (async () => {
      const estado = await obtenerAceptacionLegal(id).catch(() => null);
      if (cancelled) return;
      // Si la consulta falla se conserva lo último que se sabía.
      setRegistro((prev) => (!estado && prev?.id === id ? prev : { ...estado, id }));
    })();
    return () => {
      cancelled = true;
    };
  }, [tutor?.id, tab]);

  async function loadAlerts() {
    if (!tutor?.id) return;
    try {
      const [sols, shares, notifs] = await Promise.all([
        listarSolicitudesPerfilTutor(tutor.id, { soloPendientes: true }),
        listarSolicitudesCompartirTutor(tutor.id, { soloPendientes: true }),
        listarNotificacionesTutor(tutor.id, { soloNoLeidas: true }),
      ]);
      const pendientes = sols.length + shares.length;
      setPendientesPerfil((prev) => {
        if (prev === 0 && pendientes > 0) setPerfilAlertDismissed(false);
        return pendientes;
      });

      const citaNotif = notifs.find((n) => TIPOS_CITA_NOTIF.has(n.tipo)) || null;
      setNotifCita(citaNotif);
      if (citaNotif?.id && citaNotif.id !== lastCitaNotifIdRef.current) {
        lastCitaNotifIdRef.current = citaNotif.id;
        bumpCitasRefresh();
      }
      if (!citaNotif) lastCitaNotifIdRef.current = null;
      const escaneoNotif = notifs.find((n) => TIPOS_ESCANEO_NOTIF.has(n.tipo)) || null;
      if (escaneoNotif && escaneoNotif.id === escaneoDismissedId) {
        setNotifEscaneo(null);
      } else {
        setNotifEscaneo(escaneoNotif);
        if (escaneoNotif?.id && escaneoNotif.id !== escaneoDismissedId) {
          setEscaneoDismissedId(null);
        }
      }
      const perfilNotifs = notifs.filter(
        (n) => !TIPOS_CITA_NOTIF.has(n.tipo) && !TIPOS_ESCANEO_NOTIF.has(n.tipo),
      );
      setNotifMensaje(
        perfilNotifs[0]?.mensaje ||
          shares[0]?.clinicas?.nombre ||
          sols[0]?.clinicas?.nombre ||
          "",
      );
    } catch {
      setPendientesPerfil(0);
      setNotifMensaje("");
      setNotifCita(null);
      setNotifEscaneo(null);
    }
  }

  useEffect(() => {
    loadAlerts();
    const timer = setInterval(loadAlerts, POLL_AVISOS_MS);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor?.id, tab]);

  useEffect(() => {
    if (!TABS_CON_TURNOS.has(tab)) return undefined;
    if (!citasTabPrimedRef.current) {
      citasTabPrimedRef.current = true;
      return undefined;
    }
    bumpCitasRefresh();
    return undefined;
  }, [tab]);

  useEffect(() => {
    if (!TABS_CON_TURNOS.has(tab)) return undefined;
    const timer = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      bumpCitasRefresh();
    }, POLL_AVISOS_MS);
    return () => clearInterval(timer);
  }, [tab]);

  useEffect(() => {
    function onVisible() {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - citasFocusAtRef.current < 800) return;
      citasFocusAtRef.current = now;
      loadAlerts();
      bumpCitasRefresh();
    }
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor?.id]);

  async function syncPushFlag(enabled) {
    try {
      const updated = await actualizarTutor(tutor.id, {
        nombre_completo: tutor.nombre_completo || "",
        telefono: tutor.telefono || "",
        telefono_secundario: tutor.telefono_secundario,
        direccion: tutor.direccion,
        dni: tutor.dni,
        clinica_preferida_id: tutor.clinica_preferida_id,
        calle: tutor.calle,
        numeracion: tutor.numeracion,
        tipo_vivienda: tutor.tipo_vivienda,
        piso_depto: tutor.piso_depto,
        localidad: tutor.localidad,
        provincia: tutor.provincia,
        maps_url: tutor.maps_url,
        recordatorio_anticipacion: tutor.recordatorio_anticipacion,
        recordatorio_canales: tutor.recordatorio_canales,
        notif_push_mobile: enabled,
      });
      refreshTutor?.({ ...tutor, ...updated, email: tutor.email });
    } catch {
      /* ignore */
    }
  }

  const cargando = (
    <section className="flex min-h-[60vh] items-center justify-center bg-[#f8fafc] px-4 text-sm text-slate-500">
      Cargando panel v3…
    </section>
  );

  if (authLoading || !isAuthenticated || !tutor) return cargando;

  if (!registroListo) return cargando;

  // Plazo vencido: no se muestra nada del portal hasta completar el registro.
  if (registro.bloqueado) {
    return (
      <div className="clinica-v3 tutor-v3 min-h-screen bg-[#f8fafc] px-4 py-10 text-slate-900">
        <div className="mx-auto max-w-xl">
          <RegistroPendienteCard
            tutorId={tutor.id}
            bloqueado
            onCompletado={(updated) => {
              refreshTutor({ ...tutor, ...updated, email: tutor.email });
              setRegistro({ id: tutor.id, pendiente: false });
            }}
          />
          <button
            type="button"
            className="text-sm text-slate-500 hover:text-slate-800"
            onClick={() => {
              signOut();
              router.replace("/login?rol=tutor");
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </div>
    );
  }

  const tareasTutor = tareasSetupTutor(tutor, { registroPendiente });
  const perfilIncompleto = faltantesPerfilTutor(tutor).length > 0 || registroPendiente;

  function irAPerfil(destino = {}) {
    selectTab("perfil");
    setPerfilFocus({ ...destino, tick: Date.now() });
  }

  const alertsBanner = (
    <div className="space-y-3">
      <AvisosSetupFila
        izquierda={
          needsAuthUpgrade ? (
            <AuthUpgradeBanner
              email={tutor.email}
              rol="tutor"
              onUpgradePassword={upgradePassword}
              onGoogle={() => signInWithGoogle("/tutor")}
            />
          ) : null
        }
        derecha={
          <TareasPendientesCard
            titulo="Tareas pendientes de tu perfil"
            tareas={tareasTutor}
            onAccion={(tarea) => irAPerfil(tarea.destino)}
          />
        }
      />
      {registroPendiente ? (
        <p className="text-xs text-slate-500">
          {registro.diasRestantes === 1 ? "Te queda 1 día" : `Te quedan ${registro.diasRestantes} días`}{" "}
          para aceptar los Términos y la Política de Privacidad; después el portal se bloquea.
        </p>
      ) : null}

      {notifEscaneo ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="pr-8 text-sm font-semibold text-emerald-950 sm:pr-0">{notifEscaneo.titulo}</p>
              <p className="mt-1 text-sm text-emerald-900/80">{notifEscaneo.mensaje}</p>
              <p className="mt-2 text-xs font-medium text-emerald-800/70">
                Este aviso permanece abierto hasta que lo cierres.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {(notifEscaneo.maps_url ||
                escaneoDetalle?.maps_url ||
                escaneoDetalle?.latitud != null) && (
                <button
                  type="button"
                  className="rounded-lg border border-emerald-300 bg-white px-4 py-2 text-sm font-medium text-emerald-900 hover:bg-emerald-100/70"
                  onClick={() => setShowEscaneoMapa((v) => !v)}
                >
                  {showEscaneoMapa ? "Ocultar mapa" : "Ver mapa"}
                </button>
              )}
              <button
                type="button"
                className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
                onClick={() => {
                  // No marca como leída ni cierra: el tutor sigue viendo el aviso.
                  selectTab("mascotas");
                  setShowEscaneoMapa(true);
                }}
              >
                Ver mis mascotas
              </button>
              <NotifCloseButton
                onClick={async () => {
                  try {
                    if (notifEscaneo.id) {
                      setEscaneoDismissedId(notifEscaneo.id);
                      await marcarNotificacionTutorLeida(notifEscaneo.id);
                    } else {
                      await marcarNotificacionesTutorLeidas(tutor.id, {
                        soloTiposEscaneo: true,
                      });
                    }
                    setNotifEscaneo(null);
                    setShowEscaneoMapa(false);
                  } catch {
                    setNotifEscaneo(null);
                    setShowEscaneoMapa(false);
                  }
                }}
              />
            </div>
          </div>
          {showEscaneoMapa ? (
            <div className="mt-3">
              <EscaneoMapa
                lat={escaneoDetalle?.latitud}
                lon={escaneoDetalle?.longitud}
                mapsUrl={
                  escaneoDetalle?.maps_url || notifEscaneo.maps_url || null
                }
                label={
                  escaneoDetalle?.ubicacion_label ||
                  "Ubicación del escaneo del QR"
                }
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {notifCita ? (
        <div className="rounded-xl border border-sky-200 bg-sky-50 px-4 py-3">
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="pr-8 text-sm font-semibold text-sky-950 sm:pr-0">{notifCita.titulo}</p>
              <p className="mt-1 text-sm text-sky-900/80">{notifCita.mensaje}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
                onClick={async () => {
                  selectTab("agenda");
                  bumpCitasRefresh();
                  try {
                    await marcarNotificacionesTutorLeidas(tutor.id, { soloTiposCita: true });
                    setNotifCita(null);
                  } catch {
                    /* ignore */
                  }
                }}
              >
                Ver mis turnos
              </button>
              <NotifCloseButton
                onClick={async () => {
                  try {
                    if (notifCita.id) await marcarNotificacionTutorLeida(notifCita.id);
                    else await marcarNotificacionesTutorLeidas(tutor.id, { soloTiposCita: true });
                    setNotifCita(null);
                  } catch {
                    setNotifCita(null);
                  }
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {pendientesPerfil > 0 && !perfilAlertDismissed ? (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 flex-1">
              <p className="pr-8 text-sm font-semibold text-amber-950 sm:pr-0">
                {pendientesPerfil} solicitud{pendientesPerfil === 1 ? "" : "es"} pendiente
                {pendientesPerfil === 1 ? "" : "s"}
              </p>
              <p className="mt-1 text-sm text-amber-900/80">
                {notifMensaje ||
                  "Hay pedidos de clínicas (perfil o cambios de datos). Revisá en Perfil."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
                onClick={() => selectTab("perfil")}
              >
                Revisar en perfil
              </button>
              <NotifCloseButton
                onClick={async () => {
                  try {
                    await marcarNotificacionesTutorLeidas(tutor.id, { soloOtras: true });
                  } catch {
                    /* ignore */
                  }
                  setPerfilAlertDismissed(true);
                  setNotifMensaje("");
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

    </div>
  );

  function renderSidebar({ mobile = false } = {}) {
    return (
      <aside
        className={`flex w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white ${
          mobile ? "h-full" : "sticky top-0 h-screen"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff4eb] text-[#f37021]">
            <IconPaw className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {tutor.nombre_completo || "Tutor"}
            </p>
            <p className="text-[11px] text-slate-400">Portal tutores · v3</p>
          </div>
          <NotifBellDropdown
            audience="tutor"
            audienceId={tutor.id}
            pollMs={POLL_AVISOS_MS}
            align="left"
            onNavigate={(n) => {
              if (
                n?.tipo === "cita_confirmada" ||
                n?.tipo === "cita_cancelada" ||
                n?.tipo === "cita_reprogramada" ||
                n?.cita_id
              ) {
                selectTab("agenda");
                return;
              }
              if (n?.tipo === "qr_escaneo") {
                selectTab("mascotas");
                return;
              }
              if (
                n?.tipo === "compartir_perfil" ||
                n?.tipo === "perfil_cambio" ||
                n?.tipo === "mascota_acceso"
              ) {
                selectTab("perfil");
              }
            }}
          />
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navegación tutor v3">
          {NAV.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={active ? "true" : "false"}
                onClick={() => selectTab(item.id)}
                className={`v3-nav-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#fff4eb] text-[#f37021]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? "text-[#f37021]" : "text-slate-400"}`} />
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === "perfil" && pendientesPerfil > 0 ? (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {pendientesPerfil}
                  </span>
                ) : null}
                {item.id === "perfil" && perfilIncompleto ? (
                  <IncompleteDot show className="!h-2 !w-2" />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-100 px-5 py-4">
          <PushEnableControl
            audience="tutor"
            audienceId={tutor.id}
            onEnabledChange={syncPushFlag}
          />
          <button
            type="button"
            className="text-xs text-slate-400 hover:text-slate-700"
            onClick={() => {
              signOut();
              router.replace("/login?rol=tutor");
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>
    );
  }

  const sectionCard = (children) => (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6 config-v3">
      {children}
    </div>
  );

  // El foco (ficha / formulario) se entrega cuando la URL ya cambió de pestaña: si no,
  // el guard del "atrás" empuja la URL anterior y el panel vuelve a esa pestaña.
  const urlTab = searchParams.get("tab");

  const panelContent = (
    <div className="space-y-5">
      {!useMobileShell ? <PanelBackBar /> : null}
      {alertsBanner}

      {mountedTabs.has("dashboard") ? (
        <div hidden={tab !== "dashboard"}>
          <DashboardSection
            tutor={tutor}
            onNavigate={selectTab}
            isActive={tab === "dashboard"}
            refreshTick={citasRefreshTick}
          />
        </div>
      ) : null}

      {mountedTabs.has("recordatorios") ? (
        <div hidden={tab !== "recordatorios"}>
          <RecordatoriosSection
            tutor={tutor}
            isActive={tab === "recordatorios"}
            refreshTick={citasRefreshTick}
          />
        </div>
      ) : null}

      {mountedTabs.has("mascotas") ? (
        <div hidden={tab !== "mascotas"}>
          {sectionCard(
            <MascotasSection
              tutor={tutor}
              initialPerfilId={urlTab === "mascotas" ? mascotaPerfilId : null}
              onInitialPerfilConsumed={() => setMascotaPerfilId(null)}
              listResetTick={tab === "mascotas" ? nestedResetTick : 0}
            />,
          )}
        </div>
      ) : null}

      {mountedTabs.has("agenda") ? (
        <div hidden={tab !== "agenda"}>
          <AgendaSection
            tutor={tutor}
            prefill={urlTab === "agenda" ? agendaPrefill : null}
            onPrefillConsumed={() => setAgendaPrefill(null)}
            isActive={tab === "agenda"}
            refreshTick={citasRefreshTick}
          />
        </div>
      ) : null}

      {mountedTabs.has("historial") ? (
        <div hidden={tab !== "historial"}>
          {sectionCard(<HistorialSection tutor={tutor} />)}
        </div>
      ) : null}

      {mountedTabs.has("pagos") ? (
        <div hidden={tab !== "pagos"}>
          <PagosSection tutor={tutor} isActive={tab === "pagos"} />
        </div>
      ) : null}

      {mountedTabs.has("permisos") ? (
        <div hidden={tab !== "permisos"}>
          {sectionCard(<PermisosSection tutor={tutor} />)}
        </div>
      ) : null}

      {mountedTabs.has("perfil") ? (
        <div hidden={tab !== "perfil"}>
          <PerfilSection
            tutor={tutor}
            onSolicitudesChange={loadAlerts}
            isActive={tab === "perfil"}
            registroPendiente={registroPendiente}
            diasRestantes={registro.diasRestantes}
            onRegistroCompletado={() => setRegistro({ id: tutor.id, pendiente: false })}
            perfilFocus={(TAB_ALIASES[urlTab] || urlTab) === "perfil" ? perfilFocus : null}
          />
        </div>
      ) : null}
    </div>
  );

  const shell = useMobileShell ? (
    <div className="clinica-v3 tutor-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
      {menuOpen ? (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            className="absolute inset-0 bg-slate-900/30"
            aria-label="Cerrar menú"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 z-10 shadow-xl">
            {renderSidebar({ mobile: true })}
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur">
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
            aria-label="Abrir menú"
            onClick={() => setMenuOpen(true)}
          >
            <svg
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <PanelBackButton />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {tutor.nombre_completo}
            </p>
            <p className="truncate text-xs text-slate-500">
              {NAV.find((n) => n.id === tab)?.label || "Panel"}
            </p>
          </div>
          <NotifBellDropdown
            audience="tutor"
            audienceId={tutor.id}
            pollMs={POLL_AVISOS_MS}
            triggerClassName="h-10 w-10"
            onNavigate={(n) => {
              if (
                n?.tipo === "cita_confirmada" ||
                n?.tipo === "cita_cancelada" ||
                n?.tipo === "cita_reprogramada" ||
                n?.cita_id
              ) {
                selectTab("agenda");
                return;
              }
              if (n?.tipo === "qr_escaneo") {
                selectTab("mascotas");
                return;
              }
              if (
                n?.tipo === "compartir_perfil" ||
                n?.tipo === "perfil_cambio" ||
                n?.tipo === "mascota_acceso"
              ) {
                selectTab("perfil");
              }
            }}
          />
          <button
            type="button"
            title="Perfil"
            aria-label="Ir a perfil"
            onClick={() => selectTab("perfil")}
            className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#f37021]/40 hover:bg-[#fff4eb] hover:text-[#f37021]"
          >
            <IconSettings className="h-5 w-5" />
            {perfilIncompleto ? (
              <IncompleteDot show className="absolute right-1.5 top-1.5 !h-2 !w-2" />
            ) : null}
          </button>
        </div>
      </header>

      <main className="px-4 py-5 sm:px-6">{panelContent}</main>
    </div>
  ) : (
    <div className="clinica-v3 tutor-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
      <div className="fixed inset-y-0 left-0 z-30">{renderSidebar()}</div>
      <div className="pl-[260px]">
        <div className={panelShellClassName("tutor", vista)}>
          <main className="panel-content py-2">{panelContent}</main>
        </div>
      </div>
    </div>
  );

  return (
    <PanelNavProvider
      value={panelNavValue}
      resetTick={nestedResetTick}
      homeTab={DEFAULT_TAB}
    >
      {shell}
    </PanelNavProvider>
  );
}
