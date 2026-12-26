"use client";

import HelpHint from "@/components/shared/HelpHint";
import { CANAL_OPTS, toggleCanal } from "@/lib/chapitas/notifCanales";

/**
 * Preferencias de aviso de la clínica (mismo criterio que el perfil del tutor).
 */
export default function ClinicaNotificacionesCampos({
  form,
  setForm,
  enablingNotif,
  notifPendingChecked,
  notifFeedback,
  onTogglePush,
}) {
  return (
    <>
      <div className="space-y-3 border-t border-stone-100 pt-4">
        <h3 className="text-sm font-semibold text-aguara-ink">Notificaciones</h3>
        <div className="space-y-2">
          <label className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3 text-sm text-aguara-ink">
            <input
              type="checkbox"
              className="mt-0.5"
              checked={
                notifPendingChecked !== null
                  ? notifPendingChecked
                  : Boolean(form.notif_push_mobile)
              }
              disabled={enablingNotif}
              onChange={(e) => onTogglePush(e.target.checked)}
            />
            <span>
              <span className="inline-flex items-center gap-1.5 font-medium">
                Activar notificaciones push
                <HelpHint text="Avisos con sonido aunque la app esté cerrada (turnos nuevos o cancelados). En iPhone hace falta instalar Aguará en Inicio." />
              </span>
              {enablingNotif ? (
                <span className="mt-0.5 block text-stone-500">Activando…</span>
              ) : null}
            </span>
          </label>
          {enablingNotif ? (
            <p className="flex items-center gap-1.5 text-xs text-stone-500">
              Activando notificaciones
              <HelpHint text="Si el navegador pide permiso, aceptalo. Si no aparece nada, recargá la página." />
            </p>
          ) : null}
          {notifFeedback.text ? (
            <p
              className={
                notifFeedback.type === "error"
                  ? "text-sm text-red-700"
                  : "text-sm text-emerald-700"
              }
              role={notifFeedback.type === "error" ? "alert" : "status"}
            >
              {notifFeedback.text}
            </p>
          ) : null}
        </div>
      </div>

      <div className="space-y-3 border-t border-stone-100 pt-4">
        <div className="flex items-center gap-1.5">
          <h3 className="text-sm font-semibold text-aguara-ink">Canales de aviso</h3>
          <HelpHint text="Además de la campanita, podés recibir el aviso por WhatsApp y mail. Podés marcar varios." />
        </div>
        <div className="grid gap-2">
          {CANAL_OPTS.map((opt) => (
            <label
              key={opt.id}
              className="flex items-center gap-2 rounded-lg border border-stone-200 px-3 py-2 text-sm text-aguara-ink"
            >
              <input
                type="checkbox"
                checked={(form.notif_canales || []).includes(opt.id)}
                onChange={() =>
                  setForm((f) => ({
                    ...f,
                    notif_canales: toggleCanal(f.notif_canales, opt.id),
                  }))
                }
              />
              {opt.label}
            </label>
          ))}
        </div>
      </div>
    </>
  );
}
