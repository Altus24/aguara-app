"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import AgendaSection from "@/components/clinica/AgendaSection";
import ClientesSection from "@/components/clinica/ClientesSection";
import ConfigSection from "@/components/clinica/ConfigSection";
import HistoriasSection from "@/components/clinica/HistoriasSection";
import PacientesSection from "@/components/clinica/PacientesSection";
import TutoresDirectorySection from "@/components/clinica/TutoresDirectorySection";
import { ClinicaNavIcon } from "@/components/clinica/ClinicaNavIcons";
import DashboardSectionV2 from "@/components/clinica/v2/DashboardSectionV2";
import { ClinicaLogoMark } from "@/components/clinica/ui";
import { useClinicAuth } from "@/context/ClinicAuthContext";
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
  { id: "pacientes", label: "Pacientes", icon: "paw" },
  { id: "agenda", label: "Citas", icon: "calendar" },
  { id: "historias", label: "Historiales", icon: "file" },
  { id: "tutores", label: "Tutores", icon: "users" },
  { id: "clientes", label: "Clientes", icon: "card" },
  { id: "config", label: "Configuración", icon: "settings" },
];

const TAB_STORAGE_KEY = "aguara_clinica_v2_panel_tab";
const NAV_IDS = new Set(NAV.map((item) => item.id));

const TITLES = {
  dashboard: { title: "Dashboard", subtitle: "Resumen general de la clínica" },
  pacientes: { title: "Pacientes", subtitle: "Administrá el registro de mascotas" },
  agenda: { title: "Citas", subtitle: "Administrá las citas de la clínica" },
  historias: { title: "Historiales", subtitle: "Consulta y gestiona los registros médicos" },
  tutores: { title: "Tutores", subtitle: "Directorio de tutores Aguará" },
  clientes: { title: "Clientes", subtitle: "Clientes y cobros de la clínica" },
  config: { title: "Configuración", subtitle: "Perfil, receta, horarios y stock" },
};

function readStoredTab() {
  if (typeof window === "undefined") return "dashboard";
  try {
    const stored = window.sessionStorage.getItem(TAB_STORAGE_KEY);
    return NAV_IDS.has(stored) ? stored : "dashboard";
  } catch {
    return "dashboard";
  }
}

export default function ClinicaPanelV2() {
  const { clinica, isAuthenticated, authLoading, signOut, refreshClinica } = useClinicAuth();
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
      document.getElementById("clinica-v2-agenda")?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  }

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/clinica/login?from=/clinica/v2");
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
      <section className="flex min-h-[60vh] items-center justify-center px-4 text-sm text-stone-500">
        Cargando panel v2…
      </section>
    );
  }

  if (!clinicaEstaAprobada(clinica)) {
    const pendiente = clinicaEstaPendiente(clinica);
    const rechazada = clinicaEstaRechazada(clinica);
    return (
      <section className="mx-auto w-full max-w-lg px-4 py-12">
        <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-medium text-aguara-orange">Aguará · Clínicas v2</p>
          <h1 className="mt-2 text-2xl font-semibold text-aguara-ink">{clinica.nombre}</h1>
          <p className="mt-1 text-sm text-stone-600">{clinica.email}</p>
          {pendiente ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
              <p className="font-semibold">Perfil pendiente de aprobación</p>
              <p className="mt-1 leading-6">
                Aguará App revisará tu perfil en los siguientes {PLAZO_APROBACION_DIAS} días.
              </p>
            </div>
          ) : null}
          {rechazada ? (
            <div className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">Perfil rechazado</p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/clinica/login");
            }}
            className="mt-6 inline-flex h-10 items-center justify-center rounded-full border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700"
          >
            Cerrar sesión
          </button>
        </div>
      </section>
    );
  }

  const meta = TITLES[tab] || TITLES.dashboard;

  const sidebar = (
    <aside className="flex h-full w-[260px] flex-col border-r border-stone-200 bg-white">
      <div className="flex items-center gap-3 border-b border-stone-100 px-4 py-4">
        <ClinicaLogoMark logoUrl={clinica.logo_url} nombre={clinica.nombre} size={40} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-aguara-ink">{clinica.nombre}</p>
          <p className="text-xs text-stone-500">Panel clínica · v2</p>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Navegación v2">
        {NAV.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() =>
                item.id === "agenda" && pendientes > 0
                  ? goAgenda({ focusPendientes: true })
                  : selectTab(item.id)
              }
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-aguara-orange text-white"
                  : "text-stone-700 hover:bg-aguara-cream/60 hover:text-aguara-ink"
              }`}
            >
              <ClinicaNavIcon name={item.icon} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === "agenda" && pendientes > 0 ? (
                <span className="rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                  {pendientes}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      <div className="space-y-3 border-t border-stone-100 px-4 py-4">
        <PushEnableControl audience="clinica" audienceId={clinica.id} />
        <Link
          href="/clinica"
          className="block text-xs text-stone-500 underline-offset-2 hover:text-aguara-ink hover:underline"
        >
          Volver al panel original
        </Link>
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

  return (
    <div className="clinica-v2 min-h-screen bg-aguara-paper">
      {/* Desktop sidebar */}
      <div className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:block">{sidebar}</div>

      {/* Mobile drawer */}
      {sidebarOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-stone-900/40"
            aria-label="Cerrar menú"
            onClick={() => setSidebarOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 shadow-xl">{sidebar}</div>
        </div>
      ) : null}

      <div className="lg:pl-[260px]">
        <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/90 px-4 py-3 backdrop-blur sm:px-6">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-700 lg:hidden"
                aria-label="Abrir menú"
                onClick={() => setSidebarOpen(true)}
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <path d="M4 7h16M4 12h16M4 17h16" />
                </svg>
              </button>
              <div className="min-w-0 lg:hidden">
                <p className="truncate text-sm font-semibold text-aguara-ink">{meta.title}</p>
                <p className="truncate text-xs text-stone-500">{clinica.nombre}</p>
              </div>
              <div className="hidden min-w-0 lg:block">
                <p className="text-sm font-medium text-aguara-orange">Aguará · Clínica v2</p>
                <p className="truncate text-sm text-stone-500">{clinica.email}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="hidden rounded-full bg-aguara-cream px-3 py-1 text-xs font-medium text-aguara-ink sm:inline">
                Vista previa v2
              </span>
              <Link
                href="/clinica"
                className="rounded-full border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 hover:border-stone-400"
              >
                Panel original
              </Link>
            </div>
          </div>
        </header>

        <main className="px-4 py-5 sm:px-6 sm:py-7">
          {tab !== "dashboard" ? (
            <div className="mb-5">
              <h1 className="text-2xl font-semibold tracking-tight text-aguara-ink sm:text-3xl">
                {meta.title}
              </h1>
              <p className="mt-1 text-sm text-stone-500">{meta.subtitle}</p>
            </div>
          ) : null}

          {(pendientes > 0 || notifs.length > 0) && !alertDismissed ? (
            <div className="mb-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-amber-900">
                    {pendientes || notifs.length} turno
                    {(pendientes || notifs.length) === 1 ? "" : "s"} pendiente
                    {(pendientes || notifs.length) === 1 ? "" : "s"}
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
          ) : null}

          <div>
            {tab === "dashboard" ? (
              <DashboardSectionV2
                clinicaId={clinica.id}
                onNavigate={(next) =>
                  next === "agenda" ? goAgenda({ focusPendientes: true }) : selectTab(next)
                }
              />
            ) : null}
            {tab === "tutores" ? (
              <TutoresDirectorySection clinicaId={clinica.id} clinicaNombre={clinica.nombre} />
            ) : null}
            {tab === "pacientes" ? <PacientesSection clinicaId={clinica.id} /> : null}
            {tab === "agenda" ? (
              <div id="clinica-v2-agenda">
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
              <ConfigSection clinica={clinica} onSaved={refreshClinica} />
            ) : null}
          </div>
        </main>
      </div>
    </div>
  );
}
