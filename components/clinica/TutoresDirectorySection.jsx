"use client";

import { useState } from "react";

import {
  cardClass,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import HelpHint from "@/components/shared/HelpHint";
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

function mascotaIdValido(mascota) {
  const id = String(mascota?.id || "").trim();
  if (!id || id.startsWith("pac-")) return null;
  return id;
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
  const [busyKey, setBusyKey] = useState("");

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

  async function pedirAcceso(tutor, mascota) {
    const mascotaId = mascotaIdValido(mascota);
    if (!mascotaId) {
      setError("Para pedir acceso necesitás el identificador de esa mascota.");
      return;
    }
    const key = `${tutor.id}:${mascotaId}`;
    setBusyKey(key);
    setError("");
    setMessage("");
    try {
      await solicitarCompartirPerfilTutor({
        clinicaId,
        clinicaNombre,
        tutorId: tutor.id,
        mascotaId,
        mascotaNombre: mascota.nombre,
      });
      setMessage(
        `Solicitud enviada a ${tutor.nombre_completo} para ver a ${mascota.nombre}. Solo esa mascota quedará visible si acepta.`,
      );
      if (searched && q.trim()) await runSearch(q);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo enviar la solicitud.");
    } finally {
      setBusyKey("");
    }
  }

  async function verPerfilMascota(tutor, mascotaPreferida = null) {
    const yaLocal =
      mascotaPreferida?.ya_en_clinica ||
      mascotaPreferida?.paciente_id ||
      mascotaPreferida?.acceso_autorizado;
    const autorizadaId =
      (yaLocal && mascotaPreferida?.id) ||
      tutor.mascota_autorizada_id ||
      tutor.compartir?.mascota_id ||
      null;
    if (!autorizadaId) {
      setError("No hay una mascota autorizada. Pedí acceso por su identificador.");
      return;
    }
    const mascota =
      (mascotaPreferida &&
      (yaLocal || String(mascotaPreferida.id) === String(autorizadaId))
        ? mascotaPreferida
        : null) ||
      (tutor.mascotas || []).find((m) => String(m.id) === String(autorizadaId));
    if (!mascota) {
      setError(
        `El acceso autorizado es solo para ${autorizadaId}. Esta búsqueda es de otra mascota.`,
      );
      return;
    }
    if (typeof onOpenPaciente !== "function") {
      setError("No se puede abrir el perfil de la mascota en este panel.");
      return;
    }

    const key = `${tutor.id}:ver:${mascota.id}`;
    setBusyKey(key);
    setError("");
    setMessage("");
    try {
      let pacienteId = mascota.paciente_id || null;
      if (!pacienteId && String(mascota.id || "").startsWith("pac-")) {
        pacienteId = String(mascota.id).slice(4);
      }
      if (!pacienteId) {
        const mascotaId = mascotaIdValido(mascota) || autorizadaId;
        if (!mascotaId) {
          throw new Error("No se pudo identificar la mascota autorizada.");
        }
        const created = await sincronizarMascotaCompartidaEnClinica({
          clinicaId,
          tutorId: tutor.id,
          mascotaId,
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
      setBusyKey("");
    }
  }

  return (
    <div className="flex min-h-[min(70vh,40rem)] flex-col gap-5">
      <div className="shrink-0 space-y-5">
        <div className="flex items-center gap-1.5">
          <h2
            className={
              compactHeader
                ? "text-base font-semibold text-aguara-ink"
                : "text-lg font-semibold text-aguara-ink"
            }
          >
            Red Aguará
          </h2>
          <HelpHint
            text="Buscá por N° de sistema, identificador QR o número de chip. Si la mascota ya es paciente de esta clínica (o te eligió como cabecera), podés ver el perfil sin pedir acceso. Completá el dato y presioná Enter (o Buscar) para ver resultados."
            label="Ayuda: Red Aguará"
          />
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
                {items.flatMap((t) => {
                  const estado = t.compartir?.estado;
                  const autorizadaId = t.mascota_autorizada_id || t.compartir?.mascota_id || null;
                  const mascotas = t.mascotas?.length ? t.mascotas : [null];
                  return mascotas.map((m, idx) => {
                    const mascotaId = mascotaIdValido(m);
                    const busyPedir = busyKey === `${t.id}:${mascotaId || ""}`;
                    const busyVer = busyKey.startsWith(`${t.id}:ver:`);
                    const yaEnClinica = Boolean(m?.ya_en_clinica || m?.paciente_id);
                    // Paciente local / cabecera, o permiso de compartir aceptado.
                    const esAutorizada = Boolean(
                      m?.acceso_autorizado ||
                        yaEnClinica ||
                        (estado === "aceptada" &&
                          autorizadaId &&
                          mascotaId &&
                          String(autorizadaId) === String(mascotaId)),
                    );
                    const autorizadaOtra =
                      !yaEnClinica &&
                      estado === "aceptada" &&
                      autorizadaId &&
                      mascotaId &&
                      String(autorizadaId) !== String(mascotaId);
                    const pendienteEsta =
                      !yaEnClinica &&
                      estado === "pendiente" &&
                      t.compartir?.mascota_id &&
                      mascotaId &&
                      String(t.compartir.mascota_id) === String(mascotaId);
                    const meta = m ? detalleMascotaBusqueda(m) : null;
                    return (
                      <li
                        key={`${t.id}-${mascotaId || idx}`}
                        className="flex flex-wrap items-start justify-between gap-3 py-3"
                      >
                        <div>
                          <p className="font-medium text-aguara-ink">{t.nombre_completo}</p>
                          <p className="text-sm text-stone-500">
                            {m
                              ? meta
                                ? `${m.nombre} (${meta})`
                                : m.nombre
                              : "Sin mascota coincidente"}
                          </p>
                          {pendienteEsta ? (
                            <p className="mt-1 text-xs text-amber-700">
                              Solicitud pendiente de aceptación
                              {m?.nombre ? ` · ${m.nombre}` : ""}
                            </p>
                          ) : null}
                          {yaEnClinica ? (
                            <p className="mt-1 text-xs text-emerald-700">
                              {m?.clinica_cabecera
                                ? "Clínica de cabecera · ya podés ver el perfil"
                                : "Ya es paciente de esta clínica"}
                            </p>
                          ) : esAutorizada ? (
                            <p className="mt-1 text-xs text-emerald-700">
                              Acceso autorizado a esta mascota
                            </p>
                          ) : null}
                          {autorizadaOtra ? (
                            <p className="mt-1 text-xs text-stone-500">
                              Acceso autorizado a otra mascota del tutor ({autorizadaId}), no a
                              esta.
                            </p>
                          ) : null}
                          {estado === "rechazada" &&
                          t.compartir?.mascota_id &&
                          String(t.compartir.mascota_id) === String(mascotaId) ? (
                            <p className="mt-1 text-xs text-stone-500">Solicitud rechazada</p>
                          ) : null}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {esAutorizada ? (
                            <button
                              type="button"
                              className={primaryBtnClass}
                              disabled={busyVer}
                              onClick={() => verPerfilMascota(t, m)}
                            >
                              {busyVer ? "…" : "Ver perfil"}
                            </button>
                          ) : (
                            <button
                              type="button"
                              className={secondaryBtnClass}
                              disabled={!mascotaId || busyPedir || pendienteEsta}
                              onClick={() => pedirAcceso(t, m)}
                            >
                              {pendienteEsta
                                ? "Pendiente…"
                                : estado === "rechazada" &&
                                    String(t.compartir?.mascota_id || "") === String(mascotaId)
                                  ? "Volver a solicitar"
                                  : "Pedir acceso"}
                            </button>
                          )}
                        </div>
                      </li>
                    );
                  });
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
