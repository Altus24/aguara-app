"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import PushEnableControl from "@/components/chapitas/PushEnableControl";
import { ClinicaNavIcon } from "@/components/clinica/ClinicaNavIcons";
import AgendaSection from "@/components/tutor/AgendaSection";
import HistorialSection from "@/components/tutor/HistorialSection";
import MascotasSection from "@/components/tutor/MascotasSection";
import PerfilSection from "@/components/tutor/PerfilSection";
import PermisosSection from "@/components/tutor/PermisosSection";
import RecordatoriosSection from "@/components/tutor/RecordatoriosSection";
import { useBindPanelView, usePanelView } from "@/context/PanelViewContext";
import { useTutorAuth } from "@/context/TutorAuthContext";
import { panelShellClassName } from "@/lib/chapitas/panelViewPrefs";
import { usePanelShellMode } from "@/lib/chapitas/usePanelShellMode";
import {
  actualizarTutor,
  listarNotificacionesTutor,
  listarSolicitudesCompartirTutor,
  listarSolicitudesPerfilTutor,
  marcarNotificacionTutorLeida,
  marcarNotificacionesTutorLeidas,
} from "@/lib/chapitas/tutorPortal";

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

const TIPOS_CITA_NOTIF = new Set(["cita_confirmada", "cita_cancelada", "cita_reprogramada"]);
const TIPOS_ESCANEO_NOTIF = new Set(["qr_escaneo"]);

const NAV = [
  { id: "recordatorios", label: "Recordatorios", icon: "clock" },
  { id: "mascotas", label: "Mis mascotas", icon: "paw" },
  { id: "agenda", label: "Mis citas", icon: "calendar" },
  { id: "historial", label: "Historial clínico", icon: "file" },
  { id: "permisos", label: "Permisos", icon: "users" },
  { id: "perfil", label: "Perfil", icon: "settings" },
];

const MOBILE_TITLES = {
  recordatorios: "Recordatorios",
  mascotas: "Mis mascotas",
  agenda: "Mis citas",
  historial: "Historial",
  permisos: "Permisos",
  perfil: "Perfil",
};

const ALLOWED_TABS = new Set(NAV.map((item) => item.id));
const DEFAULT_TAB = "recordatorios";

export default function TutorPanel() {
  const { tutor, isAuthenticated, authLoading, signOut, refreshTutor } = useTutorAuth();
  const { vista } = usePanelView();
  useBindPanelView("tutor", tutor?.id);
  const { useMobileShell, useDesktopShell } = usePanelShellMode(vista);
  const router = useRouter();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState(() => {
    if (typeof window === "undefined") return DEFAULT_TAB;
    try {
      const fromUrl = new URLSearchParams(window.location.search).get("tab");
      const stored = window.sessionStorage.getItem("aguara_tutor_panel_tab");
      if (ALLOWED_TABS.has(fromUrl)) return fromUrl;
      return ALLOWED_TABS.has(stored) ? stored : DEFAULT_TAB;
    } catch {
      return DEFAULT_TAB;
    }
  });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [pendientesPerfil, setPendientesPerfil] = useState(0);
  const [notifMensaje, setNotifMensaje] = useState("");
  const [notifCita, setNotifCita] = useState(null);
  const [notifEscaneo, setNotifEscaneo] = useState(null);
  const [perfilAlertDismissed, setPerfilAlertDismissed] = useState(false);
  const [agendaPrefill, setAgendaPrefill] = useState(null);

  function selectTab(next) {
    setTab(next);
    setSidebarOpen(false);
    try {
      window.sessionStorage.setItem("aguara_tutor_panel_tab", next);
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (!authLoading && !isAuthenticated) {
      router.replace("/tutor/login?from=/tutor");
    }
  }, [authLoading, isAuthenticated, router]);

  useEffect(() => {
    const tabParam = searchParams.get("tab");
    if (ALLOWED_TABS.has(tabParam)) selectTab(tabParam);

    const sacar = searchParams.get("sacar") === "1";
    const mascota = searchParams.get("mascota");
    if (sacar || mascota) {
      setAgendaPrefill({
        openForm: sacar,
        mascotaId: mascota || null,
      });
      if (sacar) selectTab("agenda");
      router.replace("/tutor", { scroll: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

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
      const escaneoNotif = notifs.find((n) => TIPOS_ESCANEO_NOTIF.has(n.tipo)) || null;
      setNotifEscaneo(escaneoNotif);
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
    const timer = setInterval(loadAlerts, 30000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutor?.id, tab]);

  if (authLoading || !isAuthenticated || !tutor) {
    return (
      <section
        className={`${panelShellClassName("tutor", vista)} py-16 text-center text-sm text-stone-500`}
      >
        Cargando…
      </section>
    );
  }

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

  const alertsBlock = (
    <>
      {notifEscaneo ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-emerald-950">{notifEscaneo.titulo}</p>
              <p className="mt-1 text-sm text-emerald-900/80">{notifEscaneo.mensaje}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-full bg-aguara-orange px-4 py-2 text-sm font-medium text-white"
                onClick={async () => {
                  selectTab("mascotas");
                  try {
                    await marcarNotificacionesTutorLeidas(tutor.id, { soloTiposEscaneo: true });
                    setNotifEscaneo(null);
                  } catch {
                    /* ignore */
                  }
                }}
              >
                Ver mis mascotas
              </button>
              <NotifCloseButton
                className="text-emerald-800/70 hover:bg-emerald-100 hover:text-emerald-950"
                onClick={async () => {
                  try {
                    if (notifEscaneo.id) await marcarNotificacionTutorLeida(notifEscaneo.id);
                    else
                      await marcarNotificacionesTutorLeidas(tutor.id, { soloTiposEscaneo: true });
                    setNotifEscaneo(null);
                  } catch {
                    setNotifEscaneo(null);
                  }
                }}
              />
            </div>
          </div>
        </div>
      ) : null}

      {notifCita ? (
        <div className="rounded-2xl border border-sky-200 bg-sky-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-sky-950">{notifCita.titulo}</p>
              <p className="mt-1 text-sm text-sky-900/80">{notifCita.mensaje}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                className="rounded-full bg-aguara-orange px-4 py-2 text-sm font-medium text-white"
                onClick={async () => {
                  selectTab("agenda");
                  try {
                    await marcarNotificacionesTutorLeidas(tutor.id, { soloTiposCita: true });
                    setNotifCita(null);
                  } catch {
                    /* ignore */
                  }
                }}
              >
                Ver mis citas
              </button>
              <NotifCloseButton
                className="text-sky-800/70 hover:bg-sky-100 hover:text-sky-950"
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
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-amber-950">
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
                className="rounded-full bg-aguara-orange px-4 py-2 text-sm font-medium text-white"
                onClick={() => selectTab("perfil")}
              >
                Revisar en perfil
              </button>
              <NotifCloseButton
                className="text-amber-900/70 hover:bg-amber-100 hover:text-amber-950"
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
    </>
  );

  const panelContent = (
    <>
      {tab === "mascotas" ? <MascotasSection tutor={tutor} /> : null}
      {tab === "agenda" ? (
        <AgendaSection
          tutor={tutor}
          prefill={agendaPrefill}
          onPrefillConsumed={() => setAgendaPrefill(null)}
        />
      ) : null}
      {tab === "historial" ? <HistorialSection tutor={tutor} /> : null}
      {tab === "recordatorios" ? <RecordatoriosSection tutor={tutor} /> : null}
      {tab === "permisos" ? <PermisosSection tutor={tutor} /> : null}
      {tab === "perfil" ? (
        <PerfilSection
          tutor={tutor}
          onSolicitudesChange={loadAlerts}
          compactHeader={useMobileShell}
        />
      ) : null}
    </>
  );

  const mobileDrawer = (
    <aside className="flex h-full w-[min(86vw,280px)] flex-col border-r border-stone-200 bg-white">
      <div className="border-b border-stone-100 px-4 py-4">
        <p className="text-xs font-medium text-aguara-orange">Portal tutores</p>
        <p className="mt-1 truncate text-sm font-semibold text-aguara-ink">
          {tutor.nombre_completo}
        </p>
        <p className="truncate text-xs text-stone-500">{tutor.email}</p>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Menú móvil tutor">
        {NAV.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => selectTab(item.id)}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? "bg-aguara-orange text-white"
                  : "text-stone-700 hover:bg-aguara-cream/60 hover:text-aguara-ink"
              }`}
            >
              <ClinicaNavIcon name={item.icon} />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === "perfil" && pendientesPerfil > 0 ? (
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                    active ? "bg-white/25 text-white" : "bg-amber-500 text-white"
                  }`}
                >
                  {pendientesPerfil}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
      <div className="space-y-3 border-t border-stone-100 px-4 py-4">
        <PushEnableControl
          audience="tutor"
          audienceId={tutor.id}
          onEnabledChange={syncPushFlag}
        />
        <button
          type="button"
          onClick={() => {
            signOut();
            router.replace("/tutor/login");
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
                {MOBILE_TITLES[tab] || "Portal tutores"}
              </p>
              <p className="truncate text-xs text-stone-500">{tutor.nombre_completo}</p>
            </div>
          </div>
        </header>

        <main className="space-y-5 px-4 py-5">
          {alertsBlock}
          {panelContent}
          <p className="pt-4 text-center">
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
    <section key={`tutor-shell-${vista}`} className={panelShellClassName("tutor", vista)}>
      <div className="panel-header">
        <div>
          <p className="text-sm font-medium text-aguara-orange">Portal tutores</p>
          <h1 className="panel-header__title mt-1 font-semibold text-aguara-ink">
            Hola, {tutor.nombre_completo}
          </h1>
          <p className="mt-2 text-sm text-stone-600">{tutor.email}</p>
        </div>
        <div className="panel-header__actions">
          <PushEnableControl
            audience="tutor"
            audienceId={tutor.id}
            onEnabledChange={syncPushFlag}
          />
          <button
            type="button"
            onClick={() => {
              signOut();
              router.replace("/tutor/login");
            }}
            className="text-sm text-stone-500 underline-offset-2 transition hover:text-aguara-ink hover:underline"
          >
            Cerrar sesión
          </button>
        </div>
      </div>

      <div className="mt-6 space-y-5">{alertsBlock}</div>

      <nav className="panel-nav" aria-label="Secciones del portal">
        {NAV.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => selectTab(item.id)}
            className={`panel-nav__btn ${
              tab === item.id
                ? "bg-aguara-orange text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
            }`}
          >
            {item.label}
            {item.id === "perfil" && pendientesPerfil > 0 ? (
              <span className="ml-2 rounded-full bg-amber-500 px-1.5 py-0.5 text-[10px] text-white">
                {pendientesPerfil}
              </span>
            ) : null}
          </button>
        ))}
      </nav>

      <div className="panel-content">{panelContent}</div>

      <p className="mt-10 text-center">
        <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}
