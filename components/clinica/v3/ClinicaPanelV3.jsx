"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import { ClinicaLogoMark } from "@/components/clinica/ui";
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
} from "@/components/clinica/v3/icons";
import "@/components/clinica/v3/clinica-v3.css";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { useBindPanelView, usePanelView } from "@/context/PanelViewContext";
import {
  listarCitasPendientes,
  listarNotificacionesClinica,
  listarPacientes,
  marcarNotificacionLeida,
  marcarTodasNotificacionesLeidas,
} from "@/lib/chapitas/clinicaOps";
import {
  PLAZO_APROBACION_DIAS,
  clinicaEstaAprobada,
  clinicaEstaPendiente,
  clinicaEstaRechazada,
} from "@/lib/chapitas/clinicaRegistro";
import { panelShellClassName } from "@/lib/chapitas/panelViewPrefs";
import { usePanelShellMode } from "@/lib/chapitas/usePanelShellMode";

function SectionLoading() {
  return <p className="p-4 text-sm text-slate-500">Cargando…</p>;
}

const DashboardSectionV3 = dynamic(
  () => import("@/components/clinica/v3/DashboardSectionV3"),
  { loading: SectionLoading },
);
const TutoresDirectorySection = dynamic(
  () => import("@/components/clinica/TutoresDirectorySection"),
  { loading: SectionLoading },
);
const MascotasSectionV3 = dynamic(
  () => import("@/components/clinica/v3/MascotasSectionV3"),
  { loading: SectionLoading },
);
const AgendaSection = dynamic(() => import("@/components/clinica/AgendaSection"), {
  loading: SectionLoading,
});
const HistorialesSectionV3 = dynamic(
  () => import("@/components/clinica/v3/HistorialesSectionV3"),
  { loading: SectionLoading },
);
const ClientesSectionV3 = dynamic(
  () => import("@/components/clinica/v3/ClientesSectionV3"),
  { loading: SectionLoading },
);
const PagosSectionV3 = dynamic(() => import("@/components/clinica/v3/PagosSectionV3"), {
  loading: SectionLoading,
});
const InventarioSectionV3 = dynamic(
  () => import("@/components/clinica/v3/InventarioSectionV3"),
  { loading: SectionLoading },
);
const ConfigSection = dynamic(() => import("@/components/clinica/ConfigSection"), {
  loading: SectionLoading,
});

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: IconGrid },
  { id: "tutores", label: "Tutores", icon: IconUsers },
  { id: "mascotas", label: "Mascotas", icon: IconPaw },
  { id: "citas", label: "Citas", icon: IconCalendar },
  { id: "historiales", label: "Historial", icon: IconFile },
  { id: "clientes", label: "Clientes", icon: IconCard },
  { id: "pagos", label: "Pagos", icon: IconDollar },
  { id: "inventario", label: "Inventario", icon: IconBox },
  { id: "config", label: "Configuración", icon: IconSettings },
];

const TAB_STORAGE_KEY = "aguara_clinica_v3_panel_tab";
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
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-lg leading-none text-amber-800/70 hover:bg-amber-100 hover:text-amber-950"
    >
      ×
    </button>
  );
}

export default function ClinicaPanelV3() {
  const { clinica, isAuthenticated, authLoading, signOut, refreshClinica } = useClinicAuth();
  const { vista } = usePanelView();
  useBindPanelView("clinica", clinica?.id);
  const { useMobileShell, useDesktopShell } = usePanelShellMode(vista);
  const router = useRouter();
  const [tab, setTab] = useState(readStoredTab);
  const [menuOpen, setMenuOpen] = useState(false);
  const [agendaFocusPendientes, setAgendaFocusPendientes] = useState(false);
  const [historialFocusId, setHistorialFocusId] = useState(null);
  const [pendientes, setPendientes] = useState(0);
  const [notifs, setNotifs] = useState([]);
  const [alertDismissed, setAlertDismissed] = useState(false);
  const [mascotasCount, setMascotasCount] = useState(0);
  const [mascotasClienteFiltro, setMascotasClienteFiltro] = useState(null);

  function selectTab(next) {
    const mapped = TAB_ALIASES[next] || next;
    setTab(mapped);
    setMenuOpen(false);
    if (mapped !== "mascotas") setMascotasClienteFiltro(null);
    try {
      window.sessionStorage.setItem(TAB_STORAGE_KEY, mapped);
    } catch {
      /* ignore */
    }
  }

  // Al pasar a shell de escritorio (preferencia o viewport), cerrar el drawer.
  useEffect(() => {
    if (useDesktopShell) setMenuOpen(false);
  }, [useDesktopShell]);

  function goCitas({ focusPendientes = false } = {}) {
    setAgendaFocusPendientes(focusPendientes);
    selectTab("citas");
    requestAnimationFrame(() => {
      document.getElementById("clinica-v3-agenda")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  function goHistorial(consultaId) {
    setHistorialFocusId(consultaId || null);
    selectTab("historiales");
  }

  function onNavigateFromDashboard(next) {
    if (next === "citas" || next === "agenda") {
      goCitas({ focusPendientes: true });
      return;
    }
    selectTab(next);
  }

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/clinica/login?from=/clinica");
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    if (!clinica?.id) return;
    let cancelled = false;
    async function loadAlerts() {
      try {
        const [citas, rows, pacientes] = await Promise.all([
          listarCitasPendientes(clinica.id, { soloHorarioVigente: true }),
          listarNotificacionesClinica(clinica.id, { soloNoLeidas: true }),
          listarPacientes(clinica.id),
        ]);
        if (cancelled) return;
        setPendientes(citas.length);
        setNotifs(rows);
        setMascotasCount(pacientes.length);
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
  }, [clinica?.id, tab]);

  if (authLoading || !isAuthenticated || !clinica) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center bg-[#f8fafc] px-4 text-sm text-slate-500">
        Cargando panel v3…
      </section>
    );
  }

  if (!clinicaEstaAprobada(clinica)) {
    const pendiente = clinicaEstaPendiente(clinica);
    const rechazada = clinicaEstaRechazada(clinica);
    return (
      <section className="mx-auto w-full max-w-lg px-4 py-16">
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-[#f37021]">Aguará · Clínica v3</p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-900">{clinica.nombre}</h1>
          <p className="mt-1 text-sm text-slate-500">{clinica.email}</p>
          {pendiente ? (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold">Perfil pendiente de aprobación</p>
              <p className="mt-1 leading-6">
                Aguará App revisará tu perfil en los siguientes {PLAZO_APROBACION_DIAS} días. Solo
                veterinarios matriculados pueden operar.
              </p>
            </div>
          ) : null}
          {rechazada ? (
            <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">Perfil rechazado</p>
              <p className="mt-1">Si creés que es un error, contactá a Aguará.</p>
            </div>
          ) : null}
          <button
            type="button"
            className="mt-6 text-sm text-slate-500 underline"
            onClick={() => {
              signOut();
              router.replace("/clinica/login");
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </section>
    );
  }

  const alertsBanner =
    (pendientes > 0 || notifs.length > 0) && !alertDismissed ? (
      <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-amber-900">
              {pendientes || notifs.length} turno
              {(pendientes || notifs.length) === 1 ? "" : "s"} pendiente
              {(pendientes || notifs.length) === 1 ? "" : "s"} de tutores
            </p>
            {notifs.length > 0 ? (
              <ul className="mt-2 space-y-1 text-sm text-amber-900">
                {notifs.slice(0, 3).map((n) => (
                  <li key={n.id} className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1">{n.mensaje || n.titulo}</span>
                    <NotifCloseButton
                      onClick={async () => {
                        try {
                          await marcarNotificacionLeida(n.id);
                        } catch {
                          /* ignore */
                        }
                        setNotifs((prev) => prev.filter((item) => item.id !== n.id));
                      }}
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-amber-900/80">
                Confirmalos desde Citas para reservar el horario.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-lg bg-[#f37021] px-4 py-2 text-sm font-medium text-white hover:bg-[#d85a12]"
              onClick={() => goCitas({ focusPendientes: true })}
            >
              Ir a citas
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
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#fff4eb] text-[#f37021]">
              <IconPaw className="h-5 w-5" />
            </span>
          )}
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {clinica.nombre || "Aguará Clínica"}
            </p>
            <p className="text-[11px] text-slate-400">Sistema de Gestión · v3</p>
          </div>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navegación v3">
          {NAV.map((item) => {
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
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-slate-100 px-5 py-4">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-500">
              <span>Mascotas</span>
              <span className="tabular-nums">
                {mascotasCount} / {Math.max(1000, mascotasCount)}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-[#f37021]"
                style={{
                  width: `${Math.min(100, (mascotasCount / Math.max(1000, mascotasCount)) * 100)}%`,
                }}
              />
            </div>
          </div>
          <PushEnableControl audience="clinica" audienceId={clinica.id} />
          <button
            type="button"
            className="text-xs text-slate-400 hover:text-slate-700"
            onClick={() => {
              signOut();
              router.replace("/clinica/login");
            }}
          >
            Cerrar sesión
          </button>
        </div>
      </aside>
    );
  }

  const panelContent = (
    <>
      {alertsBanner}

      {tab === "dashboard" ? (
        <DashboardSectionV3 clinicaId={clinica.id} onNavigate={onNavigateFromDashboard} />
      ) : null}

      {tab === "tutores" ? (
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <TutoresDirectorySection
            clinicaId={clinica.id}
            clinicaNombre={clinica.nombre}
            compactHeader
          />
        </div>
      ) : null}

      {tab === "mascotas" ? (
        <MascotasSectionV3
          clinicaId={clinica.id}
          clinicaNombre={clinica.nombre}
          onIrClientes={() => selectTab("clientes")}
          clienteFiltroId={mascotasClienteFiltro?.clienteId || null}
          clienteFiltroNombre={mascotasClienteFiltro?.nombre || ""}
          onClearClienteFiltro={() => setMascotasClienteFiltro(null)}
        />
      ) : null}

      {tab === "citas" ? (
        <div
          id="clinica-v3-agenda"
          className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <AgendaSection
            clinicaId={clinica.id}
            compactHeader
            focusPendientes={agendaFocusPendientes}
            onFocusPendientesConsumed={() => setAgendaFocusPendientes(false)}
            onConsultaCreada={(consultaId) => goHistorial(consultaId)}
          />
        </div>
      ) : null}

      {tab === "historiales" ? (
        <HistorialesSectionV3
          clinicaId={clinica.id}
          focusConsultaId={historialFocusId}
          onFocusConsultaConsumed={() => setHistorialFocusId(null)}
        />
      ) : null}

      {tab === "clientes" ? (
        <ClientesSectionV3
          clinicaId={clinica.id}
          clinicaNombre={clinica.nombre}
          onVerMascotasCliente={({ clienteId, nombre }) => {
            setMascotasClienteFiltro({ clienteId, nombre });
            selectTab("mascotas");
          }}
        />
      ) : null}

      {tab === "pagos" ? <PagosSectionV3 clinicaId={clinica.id} /> : null}

      {tab === "inventario" ? <InventarioSectionV3 clinicaId={clinica.id} /> : null}

      {tab === "config" ? (
        <ConfigSection clinica={clinica} onSaved={refreshClinica} compactHeader />
      ) : null}
    </>
  );

  if (useMobileShell) {
    return (
      <div className="clinica-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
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
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-slate-900">{clinica.nombre}</p>
              <p className="truncate text-xs text-slate-500">
                {NAV.find((n) => n.id === tab)?.label || "Panel"}
              </p>
            </div>
            <button
              type="button"
              title="Configuración"
              aria-label="Ir a configuración"
              onClick={() => selectTab("config")}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#f37021]/40 hover:bg-[#fff4eb] hover:text-[#f37021]"
            >
              <IconSettings className="h-5 w-5" />
            </button>
          </div>
        </header>

        <main className="px-4 py-5 sm:px-6">{panelContent}</main>
      </div>
    );
  }

  if (!useDesktopShell) {
    return (
      <section className="flex min-h-[60vh] items-center justify-center bg-[#f8fafc] px-4 text-sm text-slate-500">
        Cargando vista…
      </section>
    );
  }

  return (
    <div className="clinica-v3 min-h-screen bg-[#f8fafc] text-slate-900" data-tab={tab}>
      <div className="fixed inset-y-0 left-0 z-30">{renderSidebar()}</div>
      <div className="pl-[260px]">
        <div className={panelShellClassName("clinica", vista)}>
          <main className="panel-content py-2">{panelContent}</main>
        </div>
      </div>
    </div>
  );
}
