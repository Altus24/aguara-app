"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import { ClinicaLogoMark, IncompleteDot } from "@/components/clinica/ui";
import TareasPendientesCard from "@/components/shared/TareasPendientesCard";
import AvisosSetupFila from "@/components/shared/AvisosSetupFila";
import { useClinicaSetupStatus } from "@/lib/chapitas/useClinicaSetupStatus";
import DashboardSection from "@/components/clinica/DashboardSection";
import {
  IconBox,
  IconCalendar,
  IconCard,
  IconDollar,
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
import { ClinicAccessProvider } from "@/context/ClinicAccessContext";
import { CLINICA_LOGIN_HREF, useClinicAuth } from "@/context/ClinicAuthContext";
import { useBindPanelView, usePanelView } from "@/context/PanelViewContext";
import {
  DIAS_PRUEBA_AL_APROBAR,
  resolveClinicaAcceso,
} from "@/lib/chapitas/clinicaAcceso";
import {
  listarCitasPendientes,
  listarNotificacionesClinica,
  marcarTodasNotificacionesLeidas,
} from "@/lib/chapitas/clinicaOps";
import { obtenerAceptacionLegalClinica } from "@/lib/chapitas/aceptacionLegal";
import { actualizarClinica } from "@/lib/chapitas/clinicas";
import {
  PLAZO_APROBACION_DIAS,
  clinicaEstaPendiente,
  clinicaEstaRechazada,
} from "@/lib/chapitas/clinicaRegistro";
import { panelShellClassName } from "@/lib/chapitas/panelViewPrefs";
import { useAgendaCompacta } from "@/lib/chapitas/useAgendaCompacta";
import { usePanelShellMode } from "@/lib/chapitas/usePanelShellMode";
import { usePanelTabUrl } from "@/lib/chapitas/usePanelTabUrl";
import { formatDate } from "@/lib/dateFormat";

const DEFAULT_TAB = "dashboard";

function SectionLoading() {
  return <p className="p-4 text-sm text-slate-500">Cargando…</p>;
}

const TutoresDirectorySection = dynamic(
  () => import("@/components/clinica/TutoresDirectorySection"),
  { loading: SectionLoading },
);
const PacientesSection = dynamic(() => import("@/components/clinica/PacientesSection"), {
  loading: SectionLoading,
});
const AgendaSection = dynamic(() => import("@/components/clinica/AgendaSection"), {
  loading: SectionLoading,
});
const HistoriasSection = dynamic(() => import("@/components/clinica/HistoriasSection"), {
  loading: SectionLoading,
});
const ClientesSection = dynamic(() => import("@/components/clinica/ClientesSection"), {
  loading: SectionLoading,
});
const PagosSection = dynamic(() => import("@/components/clinica/PagosSection"), {
  loading: SectionLoading,
});
const InventarioSection = dynamic(() => import("@/components/clinica/InventarioSection"), {
  loading: SectionLoading,
});
const ConfigSection = dynamic(() => import("@/components/clinica/ConfigSection"), {
  loading: SectionLoading,
});

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: IconGrid },
  { id: "clientes", label: "Tutores", icon: IconCard },
  { id: "mascotas", label: "Mascotas", icon: IconPaw },
  { id: "citas", label: "Turnos", icon: IconCalendar },
  { id: "historiales", label: "Historias clínicas", icon: IconFile },
  { id: "pagos", label: "Pagos", icon: IconDollar },
  { id: "inventario", label: "Inventario", icon: IconBox },
  { id: "tutores", label: "Red Aguará", icon: IconUsers },
  { id: "config", label: "Configuración", icon: IconSettings },
];

/** Mientras Aguará no da el alta, solo pueden completar su ficha/configuración. */
const NAV_PENDIENTE = NAV.filter((item) => item.id === "config");

const TAB_STORAGE_KEY = "aguara_clinica_panel_tab";
const NAV_IDS = new Set(NAV.map((item) => item.id));

/** Compatibilidad con tabs viejos de v3 / original. */
const TAB_ALIASES = {
  pacientes: "mascotas",
  agenda: "citas",
  historias: "historiales",
  tratamientos: "historiales",
  proveedores: "inventario",
};

function readStoredTab() {
  if (typeof window === "undefined") return "dashboard";
  try {
    const stored = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    const mapped = TAB_ALIASES[stored] || stored;
    return NAV_IDS.has(mapped) ? mapped : "dashboard";
  } catch {
    return "dashboard";
  }
}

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

export default function ClinicaPanel() {
  const {
    clinica,
    isAuthenticated,
    authLoading,
    signOut,
    refreshClinica,
    needsAuthUpgrade,
  } = useClinicAuth();
  const { vista } = usePanelView();
  useBindPanelView("clinica", clinica?.id);
  const { useMobileShell, useDesktopShell } = usePanelShellMode(vista);
  const agendaCompacta = useAgendaCompacta();
  const router = useRouter();
  const [tab, setTab] = useState(readStoredTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [agendaFocusPendientes, setAgendaFocusPendientes] = useState(false);
  const [agendaFocusListaEspera, setAgendaFocusListaEspera] = useState(false);
  const [historialFocusId, setHistorialFocusId] = useState(null);
  const [historialFocusModo, setHistorialFocusModo] = useState(null);
  const [pendientes, setPendientes] = useState(0);
  const [notifs, setNotifs] = useState([]);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [legalPendiente, setLegalPendiente] = useState(false);
  const [setupTick, setSetupTick] = useState(0);
  const [configFocus, setConfigFocus] = useState(null);
  const [mascotasClienteFiltro, setMascotasClienteFiltro] = useState(null);
  const [mascotasPacienteFocusId, setMascotasPacienteFocusId] = useState(null);
  /** Pide reset de vista anidada sin remount (keep-alive de secciones). */
  const [nestedResetTick, setNestedResetTick] = useState(0);
  /** Tabs ya visitadas: se mantienen montadas ocultas para no re-descargar chunk ni re-fetch. */
  const [mountedTabs, setMountedTabs] = useState(() => new Set([readStoredTab()]));

  useEffect(() => {
    setMountedTabs((prev) => {
      if (prev.has(tab)) return prev;
      const next = new Set(prev);
      next.add(tab);
      return next;
    });
  }, [tab]);

  function clearTabDrilldowns() {
    setMascotasClienteFiltro(null);
    setMascotasPacienteFocusId(null);
    setHistorialFocusId(null);
    setAgendaFocusPendientes(false);
    setAgendaFocusListaEspera(false);
  }

  function selectTab(next, opts = {}) {
    const mapped = TAB_ALIASES[next] || next;
    if (!NAV_IDS.has(mapped)) return;
    const accesoNow = resolveClinicaAcceso(clinica);
    // Pendiente de alta: solo configuración.
    if (accesoNow.modo === "config" && mapped !== "config") return;
    if (accesoNow.modo === "bloqueado") return;
    const sameTab = mapped === tab;
    const fromUrl = Boolean(opts.fromUrl);
    const hasFocus =
      Boolean(opts.mascotaFocusId) ||
      Boolean(opts.clienteFiltro) ||
      Boolean(opts.historialFocusId) ||
      Boolean(opts.focusPendientes) ||
      Boolean(opts.focusListaEspera);

    if (!fromUrl) setAgendaFocusListaEspera(Boolean(opts.focusListaEspera));

    if (opts.mascotaFocusId) {
      setMascotasClienteFiltro(null);
      setHistorialFocusId(null);
      setAgendaFocusPendientes(false);
      setMascotasPacienteFocusId(String(opts.mascotaFocusId));
    } else if (opts.clienteFiltro) {
      setMascotasPacienteFocusId(null);
      setHistorialFocusId(null);
      setAgendaFocusPendientes(false);
      setMascotasClienteFiltro(opts.clienteFiltro);
    } else if (opts.historialFocusId) {
      setMascotasClienteFiltro(null);
      setMascotasPacienteFocusId(null);
      setAgendaFocusPendientes(false);
      setHistorialFocusId(opts.historialFocusId);
      setHistorialFocusModo(opts.historialFocusModo || null);
    } else if (opts.focusPendientes) {
      setMascotasClienteFiltro(null);
      setMascotasPacienteFocusId(null);
      setHistorialFocusId(null);
      setAgendaFocusPendientes(true);
    } else if (opts.focusListaEspera) {
      setMascotasClienteFiltro(null);
      setMascotasPacienteFocusId(null);
      setHistorialFocusId(null);
      setAgendaFocusPendientes(false);
    } else if (!fromUrl) {
      clearTabDrilldowns();
    }

    setMenuOpen(false);
    if (sameTab) {
      // Re-click sin foco: volver al listado de la pestaña (sin remount/refetch).
      if (!hasFocus && !fromUrl) setNestedResetTick((k) => k + 1);
    } else {
      setTab(mapped);
      // Keep-alive: al entrar desde otra pestaña sin foco a un ítem,
      // volver al listado (no dejar la última ficha abierta).
      if (!opts.mascotaFocusId && !opts.historialFocusId && !opts.clienteFiltro) {
        setNestedResetTick((k) => k + 1);
      }
    }
    try {
      window.sessionStorage.setItem(TAB_STORAGE_KEY, mapped);
    } catch {
      /* ignore */
    }
  }

  const { urlSynced } = usePanelTabUrl({
    basePath: "/clinica",
    tab,
    defaultTab: DEFAULT_TAB,
    navIds: NAV_IDS,
    aliases: TAB_ALIASES,
    onTabFromUrl: (tabId) => selectTab(tabId, { fromUrl: true }),
  });

  function goBack() {
    // Sin vista anidada: volver al dashboard.
    clearTabDrilldowns();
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

  // Al pasar a shell de escritorio (preferencia o viewport), cerrar el drawer.
  useEffect(() => {
    if (useDesktopShell) setMenuOpen(false);
  }, [useDesktopShell]);

  function goCitas({ focusPendientes = false, focusListaEspera = false } = {}) {
    selectTab("citas", { focusPendientes, focusListaEspera });
    requestAnimationFrame(() => {
      document.getElementById("clinica-v3-agenda")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function goHistorial(consultaId) {
    selectTab("historiales", { historialFocusId: consultaId || null });
  }

  function goPaciente(pacienteId) {
    if (!pacienteId) return;
    selectTab("mascotas", { mascotaFocusId: String(pacienteId) });
  }

  function onNavigateFromDashboard(next, opts = {}) {
    if (next === "citas" || next === "agenda") {
      if (opts.focusListaEspera) goCitas({ focusListaEspera: true });
      else goCitas({ focusPendientes: true });
      return;
    }
    selectTab(next, opts);
  }

  const pendienteRegistro = clinicaEstaPendiente(clinica);
  const rechazada = clinicaEstaRechazada(clinica);
  const acceso = resolveClinicaAcceso(clinica);
  const navItems = acceso.canViewOps ? NAV : NAV_PENDIENTE;
  const readOnly = acceso.modo === "lectura";
  const setup = useClinicaSetupStatus(clinica, {
    legalPendiente,
    needsAuthUpgrade,
    refreshKey: setupTick,
  });

  function irAConfig(destino = {}) {
    selectTab("config");
    setConfigFocus({ ...destino, tick: Date.now() });
  }

  async function handleSignOut() {
    setMenuOpen(false);
    await signOut();
    // Hard nav: evita soft-nav a /clinica/login (redirect server) y race de polls.
    if (typeof window !== "undefined") {
      window.location.assign(`${CLINICA_LOGIN_HREF}&from=${encodeURIComponent("/clinica")}`);
      return;
    }
    router.replace(`${CLINICA_LOGIN_HREF}&from=${encodeURIComponent("/clinica")}`);
  }

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace(`${CLINICA_LOGIN_HREF}&from=${encodeURIComponent("/clinica")}`);
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    const id = clinica?.id;
    if (!id) {
      setLegalPendiente(false);
      return undefined;
    }
    let cancelled = false;
    (async () => {
      const estado = await obtenerAceptacionLegalClinica(id).catch(() => null);
      if (cancelled) return;
      setLegalPendiente(Boolean(estado?.pendiente));
    })();
    return () => {
      cancelled = true;
    };
  }, [clinica?.id, tab]);

  // Pendiente de alta: forzar pestaña Configuración (único acceso permitido).
  useEffect(() => {
    if (!clinica || acceso.modo !== "config") return;
    if (tab !== "config") {
      setTab("config");
      try {
        window.sessionStorage.setItem(TAB_STORAGE_KEY, "config");
      } catch {
        /* ignore */
      }
    }
  }, [clinica, acceso.modo, tab]);

  useEffect(() => {
    if (!clinica?.id || !acceso.canViewOps) {
      setPendientes(0);
      setNotifs([]);
      return undefined;
    }
    let cancelled = false;
    async function loadAlerts() {
      try {
        const [citas, rows] = await Promise.all([
          listarCitasPendientes(clinica.id, { soloHorarioVigente: true }),
          listarNotificacionesClinica(clinica.id, { soloNoLeidas: true }),
        ]);
        if (cancelled) return;
        setPendientes(citas.length);
        setNotifs(rows);
        if (rows.length > 0) setAlertDismissed(false);
      } catch {
        if (!cancelled) {
          setPendientes(0);
          setNotifs([]);
        }
      }
    }
    loadAlerts();
    const timer = setInterval(loadAlerts, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [clinica?.id, tab, acceso.canViewOps]);

  // Si el superadmin da el alta o renueva acceso mientras la clínica está logueada.
  useEffect(() => {
    if (!clinica?.id) return undefined;
    if (!(pendienteRegistro || readOnly)) return undefined;
    let cancelled = false;
    async function pollEstado() {
      try {
        const { obtenerClinica } = await import("@/lib/chapitas/clinicas");
        const fresh = await obtenerClinica(clinica.id);
        if (cancelled || !fresh) return;
        const next = resolveClinicaAcceso(fresh);
        const prev = resolveClinicaAcceso(clinica);
        if (next.modo !== prev.modo || fresh.acceso_hasta !== clinica.acceso_hasta) {
          refreshClinica(fresh);
        }
      } catch {
        /* ignore */
      }
    }
    const timer = setInterval(pollEstado, 20000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [clinica, pendienteRegistro, readOnly, refreshClinica]);

  if (authLoading) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center bg-[#f8fafc] px-4 text-sm text-slate-500">
        Cargando panel…
      </section>
    );
  }

  if (!isAuthenticated || !clinica) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center bg-[#f8fafc] px-4 text-sm text-slate-500">
        Redirigiendo al ingreso…
      </section>
    );
  }

  if (rechazada) {
    return (
      <section className="mx-auto w-full max-w-lg px-4 py-16">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-[#f37021]">Aguará · Clínica</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{clinica.nombre}</h1>
          <p className="mt-1 text-sm text-slate-500">{clinica.email}</p>
          <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-semibold">Perfil rechazado</p>
            <p className="mt-1">Si creés que es un error, contactá a Aguará.</p>
          </div>
          <button
            type="button"
            className="mt-6 text-sm text-slate-500 underline"
            onClick={handleSignOut}
          >
            Cerrar sesión
          </button>
        </div>
      </section>
    );
  }

  // En Turnos ya aparece el bloque "por confirmar" con Confirmar/Ver.
  const alertsBanner =
    tab !== "citas" && (pendientes > 0 || notifs.length > 0) && !alertDismissed ? (
      <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="relative flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <p className="pr-8 text-sm font-semibold text-amber-900 sm:pr-0">
              {pendientes || notifs.length} turno
              {(pendientes || notifs.length) === 1 ? "" : "s"} pendiente
              {(pendientes || notifs.length) === 1 ? "" : "s"} de tutores
            </p>
            {notifs.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm text-amber-900">
                {notifs.slice(0, 3).map((n) => (
                  <li key={n.id} className="min-w-0">
                    {n.mensaje || n.titulo}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-amber-900/80">
                Confirmalos desde Turnos para reservar el horario.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
              onClick={() => goCitas({ focusPendientes: true })}
            >
              Ir a turnos
            </button>
            {notifs.length > 0 ? (
              <button
                type="button"
                className="rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900"
                onClick={async () => {
                  await marcarTodasNotificacionesLeidas(clinica.id);
                  setNotifs([]);
                }}
              >
                Marcar leídas
              </button>
            ) : null}
            <NotifCloseButton
              onClick={async () => {
                try {
                  if (notifs.length) await marcarTodasNotificacionesLeidas(clinica.id);
                } catch {
                  /* ignore */
                }
                setNotifs([]);
                setAlertDismissed(true);
              }}
            />
          </div>
        </div>
      </div>
    ) : null;

  function renderSidebar({ mobile = false } = {}) {
    return (
      <aside
        className={`flex w-[260px] shrink-0 flex-col border-r border-slate-200 bg-white ${
          mobile ? "h-full" : "sticky top-0 h-screen"
        }`}
      >
        <div className="flex items-center gap-3 border-b border-slate-100 px-5 py-5">
          {clinica.logo_url ? (
            <ClinicaLogoMark
              logoUrl={clinica.logo_url}
              nombre={clinica.nombre}
              size={40}
              className="rounded-xl border-slate-200"
            />
          ) : (
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#fff4eb] text-[#f37021]">
              <IconPaw className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">
              {clinica.nombre || "Aguará Clínica"}
            </p>
            <p className="text-[11px] text-slate-400">
              {pendienteRegistro
                ? "Pendiente de alta · solo configuración"
                : readOnly
                  ? "Solo lectura · renovar acceso"
                  : "Sistema de Gestión · v3"}
            </p>
          </div>
          {acceso.canViewOps ? (
            <NotifBellDropdown
              audience="clinica"
              audienceId={clinica.id}
              align={mobile ? "right" : "left"}
              onNavigate={(n) => {
                if (
                  n?.tipo === "cita_pendiente" ||
                  n?.tipo === "cita_cancelada_tutor" ||
                  n?.cita_id
                ) {
                  goCitas({ focusPendientes: true });
                }
              }}
            />
          ) : null}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navegación v3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-active={active ? "true" : "false"}
                onClick={() =>
                  item.id === "citas" && pendientes > 0
                    ? goCitas({ focusPendientes: true })
                    : selectTab(item.id)
                }
                className={`v3-nav-item flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                  active
                    ? "bg-[#fff4eb] text-[#f37021]"
                    : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                }`}
              >
                <Icon className={`h-5 w-5 shrink-0 ${active ? "text-[#f37021]" : "text-slate-400"}`} />
                <span className="flex-1 text-left">{item.label}</span>
                {item.id === "citas" && pendientes > 0 ? (
                  <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                    {pendientes}
                  </span>
                ) : null}
                {item.id === "config" && setup.incompleto ? (
                  <IncompleteDot show className="!h-2 !w-2" />
                ) : null}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-100 px-5 py-4">
          <PushEnableControl
            audience="clinica"
            audienceId={clinica.id}
            onEnabledChange={async (enabled) => {
              try {
                const updated = await actualizarClinica(clinica.id, {
                  notif_push_mobile: enabled,
                });
                refreshClinica(updated);
              } catch {
                /* ignore */
              }
            }}
          />
          <button
            type="button"
            className="relative z-20 min-h-[44px] w-full text-left text-sm font-medium text-slate-600 hover:text-slate-900"
            onClick={handleSignOut}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>
    );
  }

  const pendienteBanner = pendienteRegistro ? (
    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="font-semibold">Perfil pendiente de aprobación</p>
      <p className="mt-1 leading-6">
        Aguará App revisará tu alta en los siguientes {PLAZO_APROBACION_DIAS} días. Mientras tanto
        solo podés completar y modificar la <strong>configuración</strong> de la clínica. Al
        aprobarse tenés {DIAS_PRUEBA_AL_APROBAR} días de uso completo gratis.
      </p>
    </div>
  ) : null;

  const lecturaBanner = readOnly ? (
    <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <p className="font-semibold">Acceso vencido — solo lectura</p>
      <p className="mt-1 leading-6">
        Podés consultar tutores, mascotas, turnos e historias ya cargados, pero no crear ni
        gestionar. Renová el plan desde Configuración → Pagos (Aguará registra el pago).
        {acceso.accesoHasta
          ? ` Venció el ${formatDate(acceso.accesoHasta)}.`
          : ""}
      </p>
    </div>
  ) : null;

  const panelContent = (
    <>
      {!useMobileShell ? <PanelBackBar /> : null}
      <AvisosSetupFila
        derecha={
          !setup.loading ? (
            <TareasPendientesCard
              tareas={setup.tareas}
              onAccion={(tarea) => irAConfig(tarea.destino)}
            />
          ) : null
        }
      />
      {pendienteBanner}
      {lecturaBanner}
      {acceso.canViewOps ? alertsBanner : null}

      {acceso.canViewOps && mountedTabs.has("dashboard") ? (
        <div hidden={tab !== "dashboard"}>
          <DashboardSection
            clinicaId={clinica.id}
            onNavigate={onNavigateFromDashboard}
            isActive={tab === "dashboard"}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("tutores") ? (
        <div
          hidden={tab !== "tutores"}
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <TutoresDirectorySection
            clinicaId={clinica.id}
            clinicaNombre={clinica.nombre}
            compactHeader
            onOpenPaciente={goPaciente}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("mascotas") ? (
        <div hidden={tab !== "mascotas"}>
          <PacientesSection
            clinicaId={clinica.id}
            clinicaNombre={clinica.nombre}
            isActive={tab === "mascotas"}
            clienteFiltroId={mascotasClienteFiltro?.clienteId || null}
            clienteFiltroNombre={mascotasClienteFiltro?.nombre || ""}
            onClearClienteFiltro={() => setMascotasClienteFiltro(null)}
            initialPacienteId={mascotasPacienteFocusId}
            onInitialPacienteConsumed={() => setMascotasPacienteFocusId(null)}
            listResetTick={tab === "mascotas" ? nestedResetTick : 0}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("citas") ? (
        <div
          hidden={tab !== "citas"}
          id="clinica-v3-agenda"
          className={
            agendaCompacta
              ? "border-0 bg-transparent p-0 shadow-none"
              : "rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          }
        >
          <AgendaSection
            clinicaId={clinica.id}
            compactHeader
            isActive={tab === "citas"}
            focusPendientes={agendaFocusPendientes}
            onFocusPendientesConsumed={() => setAgendaFocusPendientes(false)}
            focusListaEspera={agendaFocusListaEspera}
            onFocusListaEsperaConsumed={() => setAgendaFocusListaEspera(false)}
            onConsultaCreada={(consultaId) => goHistorial(consultaId)}
            onOpenPaciente={goPaciente}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("historiales") ? (
        <div hidden={tab !== "historiales"}>
          <HistoriasSection
            clinicaId={clinica.id}
            isActive={tab === "historiales"}
            focusConsultaId={historialFocusId}
            focusConsultaModo={historialFocusModo}
            onFocusConsultaConsumed={() => setHistorialFocusId(null)}
            onOpenPaciente={goPaciente}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("clientes") ? (
        <div hidden={tab !== "clientes"}>
          <ClientesSection
            clinicaId={clinica.id}
            clinicaNombre={clinica.nombre}
            isActive={tab === "clientes"}
            onVerMascotasCliente={({ clienteId, nombre }) => {
              selectTab("mascotas", { clienteFiltro: { clienteId, nombre } });
            }}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("pagos") ? (
        <div hidden={tab !== "pagos"}>
          <PagosSection
            clinicaId={clinica.id}
            clinicaNombre={clinica.nombre}
            isActive={tab === "pagos"}
            readOnly={readOnly}
          />
        </div>
      ) : null}

      {acceso.canViewOps && mountedTabs.has("inventario") ? (
        <div hidden={tab !== "inventario"}>
          <InventarioSection clinicaId={clinica.id} readOnly={readOnly} />
        </div>
      ) : null}

      {mountedTabs.has("config") || acceso.modo === "config" ? (
        <div hidden={tab !== "config" && acceso.modo !== "config"}>
          <ConfigSection
            clinica={clinica}
            onSaved={(updated) => {
              refreshClinica(updated);
              setSetupTick((n) => n + 1);
            }}
            compactHeader
            legalPendiente={legalPendiente}
            onLegalAceptado={() => {
              setLegalPendiente(false);
              setSetupTick((n) => n + 1);
            }}
            configFocus={configFocus}
            tabsIncompletas={setup.tabsIncompletas}
            onSetupChanged={() => setSetupTick((n) => n + 1)}
          />
        </div>
      ) : null}
    </>
  );

  const shell = useMobileShell ? (
    <div className="clinica-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
      {menuOpen ? (
        <div className="fixed inset-0 z-40">
          <button
            type="button"
            className="absolute inset-0 z-0 bg-slate-900/30"
            aria-label="Cerrar menú"
            onClick={() => setMenuOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 z-10 shadow-xl">
            {renderSidebar({ mobile: true })}
          </div>
        </div>
      ) : null}

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur">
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
            <p className="truncate text-sm font-semibold text-slate-900">{clinica.nombre}</p>
            <p className="truncate text-xs text-slate-500">
              {navItems.find((n) => n.id === tab)?.label ||
                NAV.find((n) => n.id === tab)?.label ||
                "Panel"}
            </p>
          </div>
          {acceso.canViewOps ? (
            <NotifBellDropdown
              audience="clinica"
              audienceId={clinica.id}
              triggerClassName="h-10 w-10"
              onNavigate={(n) => {
                if (
                  n?.tipo === "cita_pendiente" ||
                  n?.tipo === "cita_cancelada_tutor" ||
                  n?.cita_id
                ) {
                  goCitas({ focusPendientes: true });
                }
              }}
            />
          ) : null}
          <button
            type="button"
            title="Configuración"
            aria-label="Ir a configuración"
            onClick={() => selectTab("config")}
            className="relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#f37021]/40 hover:bg-[#fff4eb] hover:text-[#f37021]"
          >
            <IconSettings className="h-5 w-5" />
            {setup.incompleto ? (
              <IncompleteDot show className="absolute right-1.5 top-1.5 !h-2 !w-2" />
            ) : null}
          </button>
        </div>
      </header>

      <main className="px-4 py-5 sm:px-6">{panelContent}</main>
    </div>
  ) : (
    <div className="clinica-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
      <div className="fixed inset-y-0 left-0 z-30">{renderSidebar()}</div>
      <div className="pl-[260px]">
        <div className={panelShellClassName("clinica", vista)}>
          <main className="panel-content py-2">{panelContent}</main>
        </div>
      </div>
    </div>
  );

  return (
    <ClinicAccessProvider clinica={clinica}>
      <PanelNavProvider
        value={panelNavValue}
        resetTick={nestedResetTick}
        homeTab={DEFAULT_TAB}
        urlSynced={urlSynced}
      >
        {shell}
      </PanelNavProvider>
    </ClinicAccessProvider>
  );
}
