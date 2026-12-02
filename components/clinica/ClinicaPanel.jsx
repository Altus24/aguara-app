"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import AgendaSection from "@/components/clinica/AgendaSection";
import { ClinicaNavIcon } from "@/components/clinica/ClinicaNavIcons";
import ClientesSection from "@/components/clinica/ClientesSection";
import ConfigSection from "@/components/clinica/ConfigSection";
import DashboardSection from "@/components/clinica/DashboardSection";
import HistoriasSection from "@/components/clinica/HistoriasSection";
import PacientesSection from "@/components/clinica/PacientesSection";
import TutoresDirectorySection from "@/components/clinica/TutoresDirectorySection";
import DashboardSectionV2 from "@/components/clinica/v2/DashboardSectionV2";
import { ClinicaLogoMark } from "@/components/clinica/ui";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { useBindPanelView, usePanelView } from "@/context/PanelViewContext";
import {
  listarCitasPendientes,
  listarNotificacionesClinica,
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

function NotifCloseButton({ onClick, className = "text-stone-500 hover:text-stone-800" }) {
  return (
    <button
      type="button"
      aria-label="Cerrar notificación"
      title="Cerrar"
      onClick={onClick}
      className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg leading-none ${className}`}
    >
      ×
    </button>
  );
}

const NAV = [
  { id: "dashboard", label: "Dashboard", icon: "grid" },
  { id: "tutores", label: "Tutores", icon: "users" },
  { id: "pacientes", label: "Pacientes", icon: "paw" },
  { id: "agenda", label: "Agenda", icon: "calendar" },
  { id: "historias", label: "Historias", icon: "file" },
  { id: "clientes", label: "Clientes", icon: "card" },
  { id: "config", label: "Configuración", icon: "settings" },
];

const MOBILE_TITLES = {
  dashboard: "Dashboard",
  tutores: "Tutores",
  pacientes: "Pacientes",
  agenda: "Agenda",
  historias: "Historias",
  clientes: "Clientes",
  config: "Configuración",
};

const TAB_STORAGE_KEY = "aguara_clinica_panel_tab";
const NAV_IDS = new Set(NAV.map((item) => item.id));

function readStoredTab() {
  if (typeof window === "undefined") return "dashboard";
  try {
    const stored = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    return NAV_IDS.has(stored) ? stored : "dashboard";
  } catch {
    return "dashboard";
  }
}

export default function ClinicaPanel() {
  const { clinica, isAuthenticated, authLoading, signOut, refreshClinica } = useClinicAuth();
  const { vista } = usePanelView();
  useBindPanelView("clinica", clinica?.id);
  const { useMobileShell, useDesktopShell } = usePanelShellMode(vista);
  const router = useRouter();
  const [tab, setTab] = useState(readStoredTab);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [agendaFocusPendientes, setAgendaFocusPendientes] = useState(false);
  const [pendientes, setPendientes] = useState(0);
  const [notifs, setNotifs] = useState([]);
  const [alertDismissed, setAlertDismissed] = useState(false);

  function selectTab(next) {
    setTab(next);
    setSidebarOpen(false);
    try {
      window.sessionStorage.setItem(TAB_STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
  }

  function goAgenda({ focusPendientes = false } = {}) {
    setAgendaFocusPendientes(focusPendientes);
    selectTab("agenda");
    requestAnimationFrame(() => {
      const el =
        document.getElementById("clinica-agenda") ||
        document.getElementById("clinica-agenda-mobile");
      el?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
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
  }, [clinica?.id, tab]);

  if (authLoading || !isAuthenticated || !clinica) {
    return (
      <section
        className={`${panelShellClassName("clinica", vista)} py-16 text-center text-sm text-stone-500`}
      >
        Cargando…
      </section>
    );
  }

  if (!clinicaEstaAprobada(clinica)) {
    const pendiente = clinicaEstaPendiente(clinica);
    const rechazada = clinicaEstaRechazada(clinica);
    return (
      <section className="panel-shell mx-auto w-full max-w-lg py-12">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-aguara-orange">Aguará · Clínicas</p>
          <h1 className="mt-2 text-2xl font-semibold text-aguara-ink">{clinica.nombre}</h1>
          <p className="mt-1 text-sm text-stone-600">{clinica.email}</p>

          {pendiente ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold">Perfil pendiente de aprobación</p>
              <p className="mt-1 leading-6">
                Aguará App revisará tu perfil en los siguientes {PLAZO_APROBACION_DIAS} días.
                Solo veterinarios matriculados pueden operar; tu director técnico ya quedó
                asociado a la solicitud.
              </p>
              <p className="mt-2 leading-6">
                Te avisamos cuando esté aprobado. Hasta entonces el panel permanece bloqueado.
              </p>
            </div>
          ) : null}

          {rechazada ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">Perfil rechazado</p>
              <p className="mt-1 leading-6">
                Esta solicitud no fue aprobada. Si creés que es un error, contactá a Aguará.
              </p>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/clinica/login");
            }}
            className="mt-6 inline-flex h-10 items-center justify-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:border-stone-400"
          >
            Cerrar sesión
          </button>
        </div>
        <p className="mt-6 text-center">
          <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
            Volver al inicio
          </Link>
        </p>
      </section>
    );
  }

  function onNavClick(itemId) {
    if (itemId === "agenda" && pendientes > 0) {
      goAgenda({ focusPendientes: true });
      return;
    }
    selectTab(itemId);
  }

  const alertsBanner =
    (pendientes > 0 || notifs.length > 0) && !alertDismissed ? (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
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
                      className="text-amber-900/60 hover:bg-amber-100 hover:text-amber-950"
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
                Confirmalos desde la agenda para reservar el horario.
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className="rounded-full bg-aguara-orange px-4 py-2 text-sm font-medium text-white"
              onClick={() => goAgenda({ focusPendientes: true })}
            >
              Ir a agenda
            </button>
            {notifs.length > 0 ? (
              <button
                type="button"
                className="rounded-full border border-amber-300 bg-white px-4 py-2 text-sm text-amber-900"
                onClick={async () => {
                  await marcarTodasNotificacionesLeidas(clinica.id);
                  setNotifs([]);
                }}
              >
                Marcar leídas
              </button>
            ) : null}
            <NotifCloseButton
              className="text-amber-900/70 hover:bg-amber-100 hover:text-amber-950"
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

  function renderPanelContent(variant) {
    const useMobileDashboard = variant === "mobile";
    return (
      <>
        {tab === "dashboard" ? (
          useMobileDashboard ? (
            <DashboardSectionV2
              clinicaId={clinica.id}
              onNavigate={(next) =>
                next === "agenda" ? goAgenda({ focusPendientes: true }) : selectTab(next)
              }
            />
          ) : (
            <DashboardSection
              clinicaId={clinica.id}
              onNavigate={(next) =>
                next === "agenda" ? goAgenda({ focusPendientes: true }) : selectTab(next)
              }
            />
          )
        ) : null}
        {tab === "tutores" ? (
          <TutoresDirectorySection clinicaId={clinica.id} clinicaNombre={clinica.nombre} />
        ) : null}
        {tab === "pacientes" ? <PacientesSection clinicaId={clinica.id} /> : null}
        {tab === "agenda" ? (
          <div id={variant === "mobile" ? "clinica-agenda-mobile" : "clinica-agenda"}>
            <AgendaSection
              clinicaId={clinica.id}
              focusPendientes={agendaFocusPendientes}
              onFocusPendientesConsumed={() => setAgendaFocusPendientes(false)}
            />
          </div>
        ) : null}
        {tab === "historias" ? <HistoriasSection clinicaId={clinica.id} /> : null}
        {tab === "clientes" ? (
          <ClientesSection clinicaId={clinica.id} clinicaNombre={clinica.nombre} />
        ) : null}
        {tab === "config" ? (
          <ConfigSection
            clinica={clinica}
            onSaved={refreshClinica}
            compactHeader={variant === "mobile"}
          />
        ) : null}
      </>
    );
  }

  const mobileDrawer = (
    <aside className="flex h-full w-[min(86vw,280px)] flex-col border-r border-stone-200 bg-white">
      <div className="flex items-center gap-3 border-b border-stone-100 px-4 py-4">
        <ClinicaLogoMark logoUrl={clinica.logo_url} nombre={clinica.nombre} size={40} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-aguara-ink">{clinica.nombre}</p>
          <p className="text-xs text-stone-500">Panel clínica</p>
        </div>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Menú móvil">
        {NAV.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavClick(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-aguara-orange text-white"
                  : "text-stone-700 hover:bg-aguara-cream/60 hover:text-aguara-ink"
              }`}
            >
              <ClinicaNavIcon name={item.icon} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === "agenda" && pendientes > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/25 text-white" : "bg-amber-500 text-white"
                  }`}
                >
                  {pendientes}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
      <div className="space-y-3 border-t border-stone-100 px-4 py-4">
        <PushEnableControl audience="clinica" audienceId={clinica.id} />
        <button
          type="button"
          onClick={() => {
            signOut();
            router.replace("/clinica/login");
          }}
          className="text-sm text-stone-500 underline-offset-2 hover:text-aguara-ink hover:underline"
        >
          Cerrar sesión
        </button>
      </div>
    </aside>
  );

  if (useMobileShell) {
    return (
      <div className="min-h-screen bg-aguara-paper">
        {sidebarOpen ? (
          <div className="fixed inset-0 z-40">
            <button
              type="button"
              className="absolute inset-0 bg-stone-900/40"
              aria-label="Cerrar menú"
              onClick={() => setSidebarOpen(false)}
            />
            <div className="absolute inset-y-0 left-0 shadow-xl">{mobileDrawer}</div>
          </div>
        ) : null}

        <header className="sticky top-0 z-20 border-b border-stone-200 bg-aguara-paper/95 px-4 py-3 backdrop-blur">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-aguara-ink"
              aria-label="Abrir menú"
              onClick={() => setSidebarOpen(true)}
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
              <p className="truncate text-sm font-semibold text-aguara-ink">
                {MOBILE_TITLES[tab] || "Panel clínica"}
              </p>
              <p className="truncate text-xs text-stone-500">{clinica.nombre}</p>
            </div>
            <ClinicaLogoMark logoUrl={clinica.logo_url} nombre={clinica.nombre} size={36} />
          </div>
        </header>

        <main className="px-4 py-5">
          {alertsBanner ? <div className="mb-5">{alertsBanner}</div> : null}
          {renderPanelContent("mobile")}
          <p className="mt-10 text-center">
            <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
              Volver al inicio
            </Link>
          </p>
        </main>
      </div>
    );
  }

  if (!useDesktopShell) {
    return (
      <section className="px-4 py-16 text-center text-sm text-stone-500">Cargando vista…</section>
    );
  }

  return (
    <section className={panelShellClassName("clinica", vista)}>
      <div className="panel-header">
        <div className="flex items-start gap-3">
          <ClinicaLogoMark logoUrl={clinica.logo_url} nombre={clinica.nombre} size={56} />
          <div>
            <p className="text-sm font-medium text-aguara-orange">Panel clínica</p>
            <h1 className="panel-header__title mt-1 font-semibold text-aguara-ink">
              {clinica.nombre}
            </h1>
            <p className="mt-2 text-sm text-stone-600">{clinica.email}</p>
          </div>
        </div>
        <div className="panel-header__actions">
          <PushEnableControl audience="clinica" audienceId={clinica.id} />
          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/clinica/login");
            }}
            className="text-sm text-stone-500 underline-offset-2 transition hover:text-aguara-ink hover:underline"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      {alertsBanner ? <div className="mt-6">{alertsBanner}</div> : null}

      <nav className="panel-nav" aria-label="Secciones del panel">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => onNavClick(item.id)}
            className={`panel-nav__btn ${
              tab === item.id
                ? "bg-aguara-orange text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
            }`}
          >
            {item.label}
            {item.id === "agenda" && pendientes > 0 ? (
              <span className="ml-2 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                {pendientes}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="panel-content">{renderPanelContent("desktop")}</div>

      <p className="mt-10 text-center">
        <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}
