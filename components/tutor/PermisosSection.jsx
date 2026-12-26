"use client";

import { useEffect, useState } from "react";

import { PanelPageHeader } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import { cardClass, formatDate, secondaryBtnClass } from "@/components/tutor/ui";
import { confirmAccion } from "@/lib/confirmAction";
import {
  listarClinicasCabeceraTutor,
  listarPermisosHcTutor,
  quitarClinicaCabeceraTutor,
  revocarCompartirHcTutor,
} from "@/lib/chapitas/tutorPortal";

export default function PermisosSection({ tutor }) {
  const [permisos, setPermisos] = useState([]);
  const [cabeceras, setCabeceras] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [revokingId, setRevokingId] = useState("");
  const [expandido, setExpandido] = useState(false);
  const [expandidoCabecera, setExpandidoCabecera] = useState(false);

  const permisosVisibles = expandido ? permisos : permisos.slice(0, 1);
  const permisosOcultos = Math.max(0, permisos.length - 1);
  const cabecerasVisibles = expandidoCabecera ? cabeceras : cabeceras.slice(0, 3);
  const cabecerasOcultas = Math.max(0, cabeceras.length - 3);

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [perms, cabs] = await Promise.all([
        listarPermisosHcTutor(tutor.id),
        listarClinicasCabeceraTutor(tutor.id).catch(() => []),
      ]);
      setPermisos(perms);
      setCabeceras(cabs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los permisos.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [perms, cabs] = await Promise.all([
          listarPermisosHcTutor(tutor.id),
          listarClinicasCabeceraTutor(tutor.id).catch(() => []),
        ]);
        if (!cancelled) {
          setPermisos(perms);
          setCabeceras(cabs);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar los permisos.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [tutor.id]);

  async function handleRevocar(permiso) {
    const clinicaLabel = permiso.clinicas?.nombre || "esta clínica";
    if (
      !(await confirmAccion(
        `¿Quitar el permiso de ${clinicaLabel}? Vas a conservar las historias clínicas. Esa clínica seguirá viendo la mascota como “sin permiso” y solo las HC que generó.`,
      ))
    ) {
      return;
    }
    setRevokingId(permiso.id);
    setError("");
    setMessage("");
    try {
      await revocarCompartirHcTutor(tutor.id, permiso.id);
      setMessage(
        `Permiso quitado a ${clinicaLabel}. Conservás las historias clínicas. La clínica solo ve las HC que generó.`,
      );
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar el permiso.");
    } finally {
      setRevokingId("");
    }
  }

  async function handleQuitarCabecera(item) {
    const clinicaLabel = item.clinicas?.nombre || "esta clínica";
    const mascotaLabel = item.mascota_nombre || "la mascota";
    if (
      !(await confirmAccion(
        `¿Quitar a ${clinicaLabel} como clínica de cabecera de ${mascotaLabel}? Si no hay otro permiso de historial, dejará de verla en su gestión.`,
      ))
    ) {
      return;
    }
    setRevokingId(item.id);
    setError("");
    setMessage("");
    try {
      await quitarClinicaCabeceraTutor(tutor.id, item.mascota_id);
      setMessage(`Se quitó la clínica de cabecera de ${mascotaLabel}.`);
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo quitar la clínica de cabecera.");
    } finally {
      setRevokingId("");
    }
  }

  return (
    <div className="space-y-5">
      <PanelPageHeader
        title="Permisos"
        subtitle="Clínicas de cabecera de tus mascotas y clínicas con acceso al historial completo"
      />

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <div className={cardClass}>
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-aguara-ink">Clínicas de cabecera</h3>
          <HelpHint text="Las elegiste desde el perfil de cada mascota. Esa clínica puede ver y gestionar la mascota; no es lo mismo que autorizar el historial completo a otra clínica." />
        </div>
        {loading ? (
          <p className="mt-3 text-sm text-stone-500">Cargando…</p>
        ) : cabeceras.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            Ninguna mascota tiene clínica de cabecera. Podés asignarla desde el perfil de la
            mascota.
          </p>
        ) : (
          <div className="mt-3">
            <ul className="divide-y divide-stone-100">
              {cabecerasVisibles.map((c) => (
                <li
                  key={c.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-aguara-ink">
                      {c.clinicas?.nombre || "Clínica"}
                      {c.clinicas?.ciudad ? ` · ${c.clinicas.ciudad}` : ""}
                    </p>
                    <p className="text-sm text-stone-500">
                      Clínica de cabecera de {c.mascota_nombre || "mascota"}
                      {c.nro_sistema ? ` · ${c.nro_sistema}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={secondaryBtnClass}
                    disabled={Boolean(revokingId)}
                    onClick={() => handleQuitarCabecera(c)}
                  >
                    {revokingId === c.id ? "…" : "Quitar cabecera"}
                  </button>
                </li>
              ))}
            </ul>
            {cabecerasOcultas > 0 ? (
              <button
                type="button"
                className="mt-2 text-sm font-medium text-aguara-orange hover:underline"
                onClick={() => setExpandidoCabecera((v) => !v)}
              >
                {expandidoCabecera
                  ? "Ver menos"
                  : `Ver más (${cabecerasOcultas})`}
              </button>
            ) : null}
          </div>
        )}
      </div>

      <div className={cardClass}>
        <div className="flex items-center gap-1.5">
          <h3 className="font-semibold text-aguara-ink">Permisos para compartir historial</h3>
          <HelpHint text="Clínicas que autorizaste a ver tu historia clínica completa (por solicitud en Red Aguará o al pedir un turno). Podés quitar el permiso cuando quieras: conservás las historias, y esa clínica solo sigue viendo las HC que generó." />
        </div>
        {loading ? (
          <p className="mt-3 text-sm text-stone-500">Cargando permisos…</p>
        ) : permisos.length === 0 ? (
          <p className="mt-3 text-sm text-stone-500">
            Ninguna clínica tiene permiso de historial activo. Cuando aceptes una solicitud (en
            Perfil) o autorices al pedir un turno, aparece acá.
          </p>
        ) : (
          <div className="mt-3">
            <ul className="divide-y divide-stone-100">
              {permisosVisibles.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-start justify-between gap-3 py-3"
                >
                  <div>
                    <p className="font-medium text-aguara-ink">
                      {p.clinicas?.nombre || "Clínica"}
                      {p.clinicas?.ciudad ? ` · ${p.clinicas.ciudad}` : ""}
                    </p>
                    <p className="text-sm text-stone-500">
                      {p.mascota_nombre
                        ? `Historial autorizado: ${p.mascota_nombre}`
                        : "Perfil / historial autorizado"}
                      {p.resuelto_en
                        ? ` · desde ${formatDate(String(p.resuelto_en).slice(0, 10))}`
                        : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={secondaryBtnClass}
                    disabled={Boolean(revokingId)}
                    onClick={() => handleRevocar(p)}
                  >
                    {revokingId === p.id ? "…" : "Quitar permiso"}
                  </button>
                </li>
              ))}
            </ul>
            {permisosOcultos > 0 ? (
              <button
                type="button"
                className="mt-2 text-sm font-medium text-aguara-orange hover:underline"
                onClick={() => setExpandido((v) => !v)}
              >
                {expandido
                  ? "Ver menos"
                  : `Ver más (${permisosOcultos} anterior${permisosOcultos === 1 ? "" : "es"})`}
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
