"use client";

import { useState } from "react";

import {
  cardClass,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import {
  buscarDirectorioRedAguara,
  solicitarCompartirPerfilTutor,
} from "@/lib/chapitas/clinicaOps";
import { sincronizarMascotaCompartidaEnClinica } from "@/lib/chapitas/tutorPortal";

function detalleMascotaBusqueda(m) {
  const bits = [];
  if (m.nro_sistema) bits.push(m.nro_sistema);
  if (m.identificador) bits.push(m.identificador);
  if (m.nro_chip) bits.push(`Chip ${m.nro_chip}`);
  return bits.length ? bits.join(" · ") : null;
}

export default function TutoresDirectorySection({
  clinicaId,
  clinicaNombre,
  compactHeader = false,
  onOpenPaciente,
}) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");

  async function runSearch(rawTerm = q) {
    const term = String(rawTerm || "").trim();
    setError("");
    setMessage("");

    if (!term) {
      setItems([]);
      setSearched(false);
      setError("Escribí un N° sistema, identificador QR o chip y presioná Enter.");
      return;
    }

    setLoading(true);
    setSearched(true);
    try {
      setItems(await buscarDirectorioRedAguara(clinicaId, term));
    } catch (err) {
      setItems([]);
      setError(err instanceof Error ? err.message : "No se pudo buscar en Red Aguará.");
    } finally {
      setLoading(false);
    }
  }

  async function pedirAcceso(tutor) {
    setBusyId(tutor.id);
    setError("");
    setMessage("");
    try {
      await solicitarCompartirPerfilTutor({
        clinicaId,
        clinicaNombre,
        tutorId: tutor.id,
      });
      setMessage(`Solicitud enviada a ${tutor.nombre_completo}. Esperá su aceptación.`);
      if (searched && q.trim()) await runSearch(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setBusyId("");
    }
  }

  async function verPerfilMascota(tutor) {
    const mascota = tutor.mascotas?.[0] || null;
    if (!mascota) {
      setError("No hay mascota asociada a este resultado.");
      return;
    }
    if (typeof onOpenPaciente !== "function") {
      setError("No se puede abrir el perfil de la mascota en este panel.");
      return;
    }

    setBusyId(tutor.id);
    setError("");
    setMessage("");
    try {
      let pacienteId = mascota.paciente_id || null;
      if (!pacienteId && String(mascota.id || "").startsWith("pac-")) {
        pacienteId = String(mascota.id).slice(4);
      }
      if (!pacienteId) {
        if (String(mascota.id || "").startsWith("pac-")) {
          throw new Error("No se pudo identificar la mascota.");
        }
        const created = await sincronizarMascotaCompartidaEnClinica({
          clinicaId,
          tutorId: tutor.id,
          mascotaId: mascota.id,
        });
        pacienteId = created?.id || null;
      }
      if (!pacienteId) {
        throw new Error("No se pudo abrir el perfil de la mascota.");
      }
      onOpenPaciente(pacienteId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el perfil.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="flex min-h-[min(70vh,40rem)] flex-col gap-5">
      <div className="shrink-0 space-y-5">
        <div>
          {compactHeader ? null : (
            <h2 className="text-lg font-semibold text-aguara-ink">Red Aguará</h2>
          )}
          <p className={`text-sm text-stone-500 ${compactHeader ? "" : "mt-1"}`}>
            Buscá por N° de sistema, identificador QR o número de chip. Completá el dato y
            presioná Enter. Los nombres solo aparecen después de buscar.
          </p>
        </div>

        {error ? (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            void runSearch(q);
          }}
        >
          <input
            className={fieldClass}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="N° sistema, identificador QR o chip"
            autoComplete="off"
            inputMode="search"
            enterKeyHint="search"
          />
          <button type="submit" className={primaryBtnClass} disabled={loading}>
            {loading ? "Buscando…" : "Buscar"}
          </button>
        </form>
        <p className="text-xs text-stone-500">
          Completá el dato y presioná Enter (o Buscar) para ver resultados.
        </p>

        {loading || searched ? (
          <div className={cardClass}>
            {loading ? (
              <p className="text-sm text-stone-500">Buscando…</p>
            ) : items.length === 0 ? (
              <p className="text-sm text-stone-500">
                No se encontraron coincidencias para “{q.trim()}”.
              </p>
            ) : (
              <ul className="divide-y divide-stone-100">
                {items.map((t) => {
                  const estado = t.compartir?.estado;
                  return (
                    <li
                      key={t.id}
                      className="flex flex-wrap items-start justify-between gap-3 py-3"
                    >
                      <div>
                        <p className="font-medium text-aguara-ink">{t.nombre_completo}</p>
                        <p className="text-sm text-stone-500">
                          {t.mascotas.length === 0
                            ? "Sin mascotas coincidentes"
                            : t.mascotas
                                .map((m) => {
                                  const meta = detalleMascotaBusqueda(m);
                                  return meta ? `${m.nombre} (${meta})` : m.nombre;
                                })
                                .join(" · ")}
                        </p>
                        {estado === "pendiente" ? (
                          <p className="mt-1 text-xs text-amber-700">
                            Solicitud pendiente de aceptación
                          </p>
                        ) : null}
                        {estado === "aceptada" ? (
                          <p className="mt-1 text-xs text-emerald-700">Perfil compartido</p>
                        ) : null}
                        {estado === "rechazada" ? (
                          <p className="mt-1 text-xs text-stone-500">Solicitud rechazada</p>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {estado === "aceptada" ? (
                          <button
                            type="button"
                            className={primaryBtnClass}
                            disabled={busyId === t.id}
                            onClick={() => verPerfilMascota(t)}
                          >
                            {busyId === t.id ? "…" : "Ver perfil"}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={secondaryBtnClass}
                            disabled={busyId === t.id || estado === "pendiente"}
                            onClick={() => pedirAcceso(t)}
                          >
                            {estado === "pendiente"
                              ? "Pendiente…"
                              : estado === "rechazada"
                                ? "Volver a solicitar"
                                : "Pedir acceso"}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ) : null}
      </div>

      <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-4 py-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/brand/red-aguara.jpg"
          alt="Red Aguará"
          className="mx-auto h-full max-h-full w-full max-w-[22rem] object-contain sm:max-w-[26rem]"
        />
      </div>
    </div>
  );
}
