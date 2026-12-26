"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import { ClinicaLogoMark } from "@/components/clinica/ui";
import { Logo } from "@/components/logo";
import HelpHint from "@/components/shared/HelpHint";
import {
  IconBuilding,
  IconCalendar,
  IconClock,
  IconMapPin,
  IconPhone,
} from "@/components/panel/icons";
import { useTutorAuth } from "@/context/TutorAuthContext";
import { listarServiciosActivos } from "@/lib/chapitas/clinicas";
import { listarSlotsSegunDisponibilidad } from "@/lib/chapitas/tutorPortal";
import {
  pathLoginTutorFrom,
  pathRegistroTutorFrom,
  pathSacarTurnoTutor,
} from "@/lib/chapitas/turneroPublico";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function addDaysISO(iso, days) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  const date = new Date(y, m - 1, d + days, 12, 0, 0, 0);
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function formatFechaCorta(iso) {
  const [y, m, d] = String(iso).slice(0, 10).split("-").map(Number);
  const date = new Date(y, m - 1, d, 12, 0, 0, 0);
  const raw = date.toLocaleDateString("es-AR", {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

const fieldClass =
  "w-full rounded-md border border-stone-300 px-3 py-2 text-sm text-aguara-ink outline-none focus:border-aguara-orange focus:ring-4 focus:ring-aguara-orange/15";

/**
 * Turnero público de una clínica. Al reservar, pide login/registro de tutor.
 */
export default function TurneroPublicoClinica({ clinica }) {
  const router = useRouter();
  const { isAuthenticated, authLoading } = useTutorAuth();
  const [servicios, setServicios] = useState([]);
  const [servicioId, setServicioId] = useState("");
  const [fecha, setFecha] = useState(todayISO);
  const [slots, setSlots] = useState([]);
  const [hora, setHora] = useState("");
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [error, setError] = useState("");
  const [msgSlots, setMsgSlots] = useState("");

  const clinicaId = clinica?.id;
  const minFecha = todayISO();
  const maxFecha = addDaysISO(minFecha, 60);

  const ubicacion = useMemo(
    () =>
      [clinica?.direccion, clinica?.ciudad, clinica?.provincia]
        .filter(Boolean)
        .join(" · "),
    [clinica],
  );

  useEffect(() => {
    let cancelled = false;
    async function loadServicios() {
      if (!clinicaId) return;
      try {
        const rows = await listarServiciosActivos(clinicaId);
        if (!cancelled) setServicios(rows || []);
      } catch {
        if (!cancelled) setServicios([]);
      }
    }
    loadServicios();
    return () => {
      cancelled = true;
    };
  }, [clinicaId]);

  useEffect(() => {
    let cancelled = false;
    async function loadSlots() {
      if (!clinicaId || !fecha) {
        setSlots([]);
        return;
      }
      setLoadingSlots(true);
      setError("");
      setMsgSlots("");
      setHora("");
      try {
        const data = await listarSlotsSegunDisponibilidad(clinicaId, fecha, {
          servicioId: servicioId || null,
        });
        if (cancelled) return;
        setSlots(data.slots || []);
        if (!data.algunoConAgenda) {
          setMsgSlots("Esta clínica todavía no tiene horarios de atención cargados.");
        } else if (!(data.slots || []).length) {
          setMsgSlots(
            servicioId
              ? "No hay turnos libres ese día para el servicio elegido."
              : "No hay turnos libres ese día.",
          );
        }
      } catch (err) {
        if (!cancelled) {
          setSlots([]);
          setError(
            err instanceof Error ? err.message : "No se pudieron cargar los horarios.",
          );
        }
      } finally {
        if (!cancelled) setLoadingSlots(false);
      }
    }
    loadSlots();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, fecha, servicioId]);

  function destinoTutor() {
    return pathSacarTurnoTutor({
      clinicaId,
      servicioId: servicioId || null,
      fecha,
      hora: hora || null,
    });
  }

  function irAReservar() {
    const dest = destinoTutor();
    if (!authLoading && isAuthenticated) {
      router.push(dest);
      return;
    }
    router.push(pathLoginTutorFrom(dest));
  }

  const diasRapidos = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysISO(minFecha, i)),
    [minFecha],
  );

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-10">
      <div className="mb-6 flex items-center justify-between gap-3">
        <Link href="/" className="inline-flex items-center gap-2">
          <Logo compact />
        </Link>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <Link
            href={pathLoginTutorFrom(destinoTutor())}
            className="font-medium text-aguara-orange hover:underline"
          >
            Iniciar sesión
          </Link>
          <span className="text-stone-300">·</span>
          <Link
            href={pathRegistroTutorFrom(destinoTutor())}
            className="font-medium text-stone-700 hover:underline"
          >
            Crear cuenta
          </Link>
        </div>
      </div>

      <section className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-sm">
        <div className="border-b border-stone-100 bg-gradient-to-br from-[#fff4eb] to-white px-5 py-5 sm:px-6">
          <div className="flex flex-wrap items-start gap-4">
            {clinica.logo_url ? (
              <ClinicaLogoMark
                logoUrl={clinica.logo_url}
                nombre={clinica.nombre}
                size={64}
              />
            ) : (
              <span className="grid size-16 place-items-center rounded-xl bg-white text-[#f37021] shadow-sm ring-1 ring-stone-200">
                <IconBuilding className="h-7 w-7" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold uppercase tracking-wide text-aguara-orange">
                Turnos online
              </p>
              <div className="mt-1 flex items-center gap-1.5">
                <h1 className="text-2xl font-semibold tracking-tight text-aguara-ink">
                  {clinica.nombre || "Clínica"}
                </h1>
                <HelpHint text="Elegí servicio, día y horario. Para confirmar el turno vas a iniciar sesión o crear tu cuenta de tutor. Podés elegir un horario o continuar y completarlo después." />
              </div>
              {ubicacion ? (
                <p className="mt-2 flex items-start gap-2 text-sm text-stone-600">
                  <IconMapPin className="mt-0.5 h-4 w-4 shrink-0 text-stone-400" />
                  {clinica.maps_url ? (
                    <a
                      href={clinica.maps_url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:underline"
                    >
                      {ubicacion}
                    </a>
                  ) : (
                    ubicacion
                  )}
                </p>
              ) : null}
              {clinica.telefono ? (
                <p className="mt-1.5 flex items-center gap-2 text-sm text-stone-600">
                  <IconPhone className="h-4 w-4 shrink-0 text-stone-400" />
                  <a href={`tel:${clinica.telefono}`} className="hover:underline">
                    {clinica.telefono}
                  </a>
                </p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="space-y-5 px-5 py-5 sm:px-6">
          {servicios.length > 0 ? (
            <div>
              <label
                htmlFor="turnero-servicio"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Servicio
              </label>
              <OptionCombobox
                id="turnero-servicio"
                className={fieldClass}
                value={servicioId}
                onChange={(e) => setServicioId(e.target.value)}
              >
                <option value="">Cualquier servicio</option>
                {servicios.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nombre}
                  </option>
                ))}
              </OptionCombobox>
            </div>
          ) : null}

          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-stone-800">
              <IconCalendar className="h-4 w-4 text-stone-400" />
              Día
            </p>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {diasRapidos.map((day) => {
                const active = day === fecha;
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => setFecha(day)}
                    className={`shrink-0 rounded-xl px-3 py-2 text-left text-xs font-medium transition ${
                      active
                        ? "bg-aguara-orange text-white shadow-sm"
                        : "border border-stone-200 bg-white text-stone-700 hover:border-aguara-orange/40"
                    }`}
                  >
                    <span className="block">{formatFechaCorta(day)}</span>
                  </button>
                );
              })}
            </div>
            <input
              type="date"
              className={`${fieldClass} mt-2 max-w-xs`}
              min={minFecha}
              max={maxFecha}
              value={fecha}
              onChange={(e) => setFecha(e.target.value || minFecha)}
            />
          </div>

          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-medium text-stone-800">
              <IconClock className="h-4 w-4 text-stone-400" />
              Horarios disponibles
            </p>
            {loadingSlots ? (
              <p className="text-sm text-stone-500">Buscando turnos…</p>
            ) : error ? (
              <p className="text-sm text-red-700">{error}</p>
            ) : slots.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {slots.map((slot) => {
                  const active = hora === slot;
                  return (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setHora(slot)}
                      className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                        active
                          ? "border-aguara-orange bg-aguara-orange text-white"
                          : "border-stone-200 bg-white text-stone-800 hover:border-aguara-orange/50"
                      }`}
                    >
                      {slot}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-stone-500">{msgSlots || "Sin horarios."}</p>
            )}
          </div>

          <div className="flex flex-col gap-3 border-t border-stone-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
            {hora ? (
              <p className="text-xs text-stone-500">
                Seleccionaste {formatFechaCorta(fecha)} · {hora} hs
              </p>
            ) : (
              <span />
            )}
            <div className="flex flex-wrap gap-2">
              {!isAuthenticated ? (
                <Link
                  href={pathRegistroTutorFrom(destinoTutor())}
                  className="inline-flex h-10 items-center justify-center rounded-lg border border-stone-300 bg-white px-4 text-sm font-medium text-stone-700 hover:border-stone-400"
                >
                  Crear cuenta
                </Link>
              ) : null}
              <button
                type="button"
                onClick={irAReservar}
                className="inline-flex h-10 items-center justify-center rounded-lg bg-aguara-orange px-4 text-sm font-medium text-white hover:bg-aguara-orange-deep"
              >
                {isAuthenticated ? "Continuar en mi cuenta" : "Iniciar sesión y sacar turno"}
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
