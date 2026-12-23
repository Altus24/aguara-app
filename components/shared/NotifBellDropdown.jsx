"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { IconBell } from "@/components/panel/icons";
import {
  listarNotificacionesClinica,
  marcarNotificacionLeida,
  marcarTodasNotificacionesLeidas,
} from "@/lib/chapitas/clinicaOps";
import { mensajeNotificacionVisible } from "@/lib/chapitas/notificacionMensaje";
import {
  listarNotificacionesTutor,
  marcarNotificacionTutorLeida,
  marcarNotificacionesTutorLeidas,
} from "@/lib/chapitas/tutorPortal";
import { formatDateTime } from "@/lib/dateFormat";

/**
 * Campanita de notificaciones (clínica o tutor) con badge y desplegable.
 */
export default function NotifBellDropdown({
  audience = "clinica",
  audienceId,
  pollMs = 30000,
  onNavigate,
  className = "",
  triggerClassName = "h-9 w-9",
  align = "right",
}) {
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Posición del desplegable relativa a la campanita, siempre dentro de la pantalla. */
  const [panelPos, setPanelPos] = useState(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    function place() {
      const el = rootRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const viewport = document.documentElement.clientWidth;
      const width = Math.min(22 * 16, viewport - 24);
      const preferred = align === "left" ? rect.left : rect.right - width;
      const left = Math.min(Math.max(preferred, 12), viewport - 12 - width);
      setPanelPos({ left: left - rect.left, width });
    }
    place();
    window.addEventListener("resize", place);
    return () => window.removeEventListener("resize", place);
  }, [open, align]);

  const refresh = useCallback(async () => {
    if (!audienceId) {
      setItems([]);
      setUnread(0);
      return;
    }
    setLoading(true);
    try {
      if (audience === "tutor") {
        const [all, unreadRows] = await Promise.all([
          listarNotificacionesTutor(audienceId, { soloNoLeidas: false }),
          listarNotificacionesTutor(audienceId, { soloNoLeidas: true }),
        ]);
        setItems(all);
        setUnread(unreadRows.length);
      } else {
        const [all, unreadRows] = await Promise.all([
          listarNotificacionesClinica(audienceId, { soloNoLeidas: false }),
          listarNotificacionesClinica(audienceId, { soloNoLeidas: true }),
        ]);
        setItems(all);
        setUnread(unreadRows.length);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  }, [audience, audienceId]);

  useEffect(() => {
    void refresh();
    if (!audienceId || !pollMs) return undefined;
    const timer = setInterval(() => {
      void refresh();
    }, pollMs);
    return () => clearInterval(timer);
  }, [audienceId, pollMs, refresh]);

  useEffect(() => {
    if (!open) return undefined;
    function onDoc(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function onKey(event) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function handleMarkAll() {
    if (!audienceId || unread === 0) return;
    setBusy(true);
    try {
      if (audience === "tutor") {
        await marcarNotificacionesTutorLeidas(audienceId, {});
      } else {
        await marcarTodasNotificacionesLeidas(audienceId);
      }
      await refresh();
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }

  async function handleItemClick(item) {
    setBusy(true);
    try {
      if (!item.leida) {
        if (audience === "tutor") {
          await marcarNotificacionTutorLeida(item.id);
        } else {
          await marcarNotificacionLeida(item.id);
        }
        setItems((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, leida: true } : n)),
        );
        setUnread((n) => Math.max(0, n - 1));
      }
      onNavigate?.(item);
      setOpen(false);
    } catch {
      /* ignore */
    } finally {
      setBusy(false);
    }
  }

  const badge =
    unread > 99 ? "99+" : unread > 0 ? String(unread) : null;

  return (
    <div ref={rootRef} className={`relative shrink-0 ${className}`}>
      <button
        type="button"
        title="Notificaciones"
        aria-label={
          unread > 0
            ? `Notificaciones, ${unread} sin leer`
            : "Notificaciones"
        }
        aria-expanded={open}
        aria-haspopup="true"
        disabled={!audienceId}
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void refresh();
        }}
        className={`relative inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-[#f37021]/40 hover:bg-[#fff4eb] hover:text-[#f37021] disabled:opacity-50 ${triggerClassName}`}
      >
        <IconBell className="h-4.5 w-4.5 h-[18px] w-[18px]" />
        {badge ? (
          <span className="absolute -right-1 -top-1 inline-flex min-w-[1.1rem] items-center justify-center rounded-full bg-red-500 px-1 py-0.5 text-[10px] font-bold leading-none text-white shadow-sm">
            {badge}
          </span>
        ) : null}
      </button>

      {open && panelPos ? (
        <div
          role="menu"
          style={panelPos}
          className="absolute top-[calc(100%+0.4rem)] z-[60] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5">
            <p className="text-sm font-semibold text-slate-900">Notificaciones</p>
            {unread > 0 ? (
              <button
                type="button"
                className="text-[11px] font-medium text-[#f37021] hover:underline disabled:opacity-50"
                disabled={busy}
                onClick={() => void handleMarkAll()}
              >
                Marcar leídas
              </button>
            ) : null}
          </div>

          <div className="max-h-[min(24rem,60vh)] overflow-y-auto">
            {loading && items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">Cargando…</p>
            ) : items.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-slate-400">
                No hay notificaciones
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={busy}
                      onClick={() => void handleItemClick(item)}
                      className={`flex w-full flex-col gap-0.5 px-3 py-2.5 text-left transition hover:bg-[#fff4eb]/60 ${
                        item.leida ? "bg-white" : "bg-[#fff8f3]"
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        {!item.leida ? (
                          <span
                            className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-red-500"
                            aria-hidden
                          />
                        ) : (
                          <span className="mt-1.5 h-1.5 w-1.5 shrink-0" aria-hidden />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-slate-900">
                            {item.titulo || "Aviso"}
                          </p>
                          {item.mensaje ? (
                            <p className="mt-0.5 line-clamp-2 text-xs text-slate-600">
                              {mensajeNotificacionVisible(item.mensaje)}
                            </p>
                          ) : null}
                          <p className="mt-1 text-[10px] text-slate-400">
                            {formatDateTime(item.creado_en)}
                          </p>
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
