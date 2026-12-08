"use client";

import { useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import {
  cardClass,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import {
  buscarDirectorioRedAguara,
  listarClientes,
  listarVeterinarios,
  obtenerPaciente,
  obtenerPerfilTutorCompartido,
  solicitarCompartirPerfilTutor,
} from "@/lib/chapitas/clinicaOps";
import { listarServiciosActivos } from "@/lib/chapitas/clinicas";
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
}) {
  const [items, setItems] = useState([]);
  const [q, setQ] = useState("");
  const [searched, setSearched] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const [perfil, setPerfil] = useState(null);
  const [citaCtx, setCitaCtx] = useState(null);

  async function runSearch(rawTerm = q) {
    const term = String(rawTerm || "").trim();
    setError("");
    setMessage("");
    setPerfil(null);
    setCitaCtx(null);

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

  async function verPerfilCompartido(tutor) {
    setBusyId(tutor.id);
    setError("");
    setCitaCtx(null);
    try {
      setPerfil(await obtenerPerfilTutorCompartido(clinicaId, tutor.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el perfil.");
      setPerfil(null);
    } finally {
      setBusyId("");
    }
  }

  async function sacarTurnoMascota(mascota) {
    if (!perfil?.tutor?.id) return;
    setBusyId(mascota.id);
    setError("");
    setMessage("");
    setCitaCtx(null);
    try {
      const created = await sincronizarMascotaCompartidaEnClinica({
        clinicaId,
        tutorId: perfil.tutor.id,
        mascotaId: mascota.id,
      });
      if (!created?.id) throw new Error("No se pudo vincular la mascota como paciente.");
      const [paciente, clientes, vets, servicios] = await Promise.all([
        obtenerPaciente(created.id),
        listarClientes(clinicaId),
        listarVeterinarios(clinicaId),
        listarServiciosActivos(clinicaId),
      ]);
      setCitaCtx({
        mascotaId: mascota.id,
        paciente,
        clientes,
        vets: (vets || []).filter((v) => v.activo !== false),
        servicios: servicios || [],
      });
      setPerfil(await obtenerPerfilTutorCompartido(clinicaId, perfil.tutor.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo abrir el turno.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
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

      {perfil ? (
        <div className={cardClass}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-sm font-medium text-aguara-orange">Perfil compartido</p>
              <h3 className="text-xl font-semibold text-aguara-ink">
                {perfil.tutor.nombre_completo}
              </h3>
            </div>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => {
                setPerfil(null);
                setCitaCtx(null);
              }}
            >
              Volver a la búsqueda
            </button>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-stone-500">Email</dt>
              <dd>{perfil.tutor.email}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Teléfono</dt>
              <dd>{perfil.tutor.telefono || "—"}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Tel. secundario</dt>
              <dd>{perfil.tutor.telefono_secundario || "—"}</dd>
            </div>
            <div>
              <dt className="text-stone-500">Dirección</dt>
              <dd>{perfil.tutor.direccion || "—"}</dd>
            </div>
          </dl>
          <h4 className="mt-4 text-sm font-semibold text-aguara-ink">Mascotas</h4>
          {perfil.mascotas.length === 0 ? (
            <p className="mt-1 text-sm text-stone-500">Sin mascotas con identificador.</p>
          ) : (
            <ul className="mt-2 space-y-2 text-sm">
              {perfil.mascotas.map((m) => (
                <li
                  key={m.id}
                  className={
                    m.acceso === "completo"
                      ? "rounded-xl border border-emerald-200 bg-emerald-50/60 px-3 py-2"
                      : "rounded-xl border border-stone-200 bg-stone-50 px-3 py-2"
                  }
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <strong>{m.nombre_mascota}</strong>
                      {m.acceso === "completo" ? (
                        <>
                          {m.especie ? ` · ${m.especie}` : ""}
                          {m.raza ? ` · ${m.raza}` : ""}
                          {m.sexo ? ` · ${m.sexo}` : ""}
                          <span className="mt-1 block text-xs text-emerald-800">
                            Ficha visible (turno / autorizada)
                          </span>
                        </>
                      ) : (
                        <span className="mt-1 block text-xs text-stone-500">
                          Solo nombre · pedí acceso para ver el resto
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      className={primaryBtnClass}
                      disabled={Boolean(busyId)}
                      onClick={() => sacarTurnoMascota(m)}
                    >
                      {busyId === m.id ? "…" : "Sacar turno"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}

          {citaCtx ? (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-medium text-aguara-ink">
                Nuevo turno · {citaCtx.paciente?.nombre || "Mascota"}
              </p>
              <CitaForm
                key={citaCtx.paciente.id}
                clinicaId={clinicaId}
                pacientes={[citaCtx.paciente]}
                clientes={citaCtx.clientes}
                vets={citaCtx.vets}
                servicios={citaCtx.servicios}
                lockPaciente
                initial={{
                  paciente_id: citaCtx.paciente.id,
                  cliente_id:
                    citaCtx.paciente.cliente_id || citaCtx.paciente.clinica_clientes?.id || "",
                  estado: "confirmada",
                }}
                defaultDay={new Date()}
                onCancel={() => setCitaCtx(null)}
                onSaved={async () => {
                  setCitaCtx(null);
                  setMessage(
                    `Turno guardado para ${citaCtx.paciente?.nombre || "la mascota"}.`,
                  );
                }}
              />
            </div>
          ) : null}

          <div className="mt-4">
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={busyId === perfil.tutor.id}
              onClick={() =>
                pedirAcceso({
                  id: perfil.tutor.id,
                  nombre_completo: perfil.tutor.nombre_completo,
                })
              }
            >
              Pedir otra mascota
            </button>
          </div>
        </div>
      ) : (
        <>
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

          <div className={cardClass}>
            {loading ? (
              <p className="text-sm text-stone-500">Buscando…</p>
            ) : !searched ? (
              <p className="text-sm text-stone-500">
                Todavía no hay resultados. Buscá por N° sistema, identificador QR o chip.
              </p>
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
                          <>
                            <button
                              type="button"
                              className={primaryBtnClass}
                              disabled={busyId === t.id}
                              onClick={() => verPerfilCompartido(t)}
                            >
                              Ver perfil
                            </button>
                            <button
                              type="button"
                              className={secondaryBtnClass}
                              disabled={busyId === t.id}
                              onClick={() => pedirAcceso(t)}
                            >
                              Pedir otra mascota
                            </button>
                          </>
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
        </>
      )}
    </div>
  );
}
