"use client";

import { useEffect, useState } from "react";

import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { formatDateTime } from "@/lib/dateFormat";
import {
  aprobarClinica,
  obtenerClinica,
  rechazarClinica,
} from "@/lib/chapitas/clinicas";
import {
  CLINICA_ESTADO_PENDIENTE,
  etiquetaEstadoRegistro,
} from "@/lib/chapitas/clinicaRegistro";
import { listarVeterinarios } from "@/lib/chapitas/clinicaOps";

function Row({ label, children }) {
  if (children == null || children === "") return null;
  return (
    <div className="grid gap-1 border-b border-stone-100 py-2.5 sm:grid-cols-[11rem_1fr] sm:gap-4">
      <dt className="text-xs font-semibold uppercase tracking-wide text-stone-500">
        {label}
      </dt>
      <dd className="text-sm text-stone-800">{children}</dd>
    </div>
  );
}

export default function AdminClinicaDetalleModal({
  clinicaId,
  onClose,
  onUpdated,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [clinica, setClinica] = useState(null);
  const [director, setDirector] = useState(null);
  const [vets, setVets] = useState([]);

  useEffect(() => {
    if (!clinicaId) return undefined;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");
      try {
        const data = await obtenerClinica(clinicaId);
        if (cancelled) return;
        if (!data) {
          setError("No se encontró la clínica.");
          setClinica(null);
          return;
        }
        setClinica(data);
        const veterinarios = await listarVeterinarios(clinicaId).catch(() => []);
        if (cancelled) return;
        setVets(veterinarios || []);
        const dir =
          (veterinarios || []).find((v) => v.id === data.director_tecnico_id) ||
          (veterinarios || [])[0] ||
          null;
        setDirector(dir);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar la clínica.");
          setClinica(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [clinicaId]);

  if (!clinicaId) return null;

  const estado = clinica?.estado_registro || "aprobada";
  const pendiente = estado === CLINICA_ESTADO_PENDIENTE;
  const zonas = Array.isArray(clinica?.zonas_cobertura)
    ? clinica.zonas_cobertura.filter(Boolean)
    : [];

  async function handleAprobar() {
    if (!clinica) return;
    if (!(await confirmGuardar(`la aprobación de “${clinica.nombre}”`))) return;
    setBusy(true);
    setError("");
    try {
      const updated = await aprobarClinica(clinica.id);
      setClinica((prev) => ({ ...prev, ...updated }));
      onUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo aprobar.");
    } finally {
      setBusy(false);
    }
  }

  async function handleRechazar() {
    if (!clinica) return;
    if (!(await confirmEliminar(`la solicitud de “${clinica.nombre}” (rechazar alta)`))) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await rechazarClinica(clinica.id);
      setClinica((prev) => ({ ...prev, ...updated }));
      onUpdated?.(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo rechazar.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-stone-900/40 p-3 sm:items-center sm:p-6">
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Cerrar"
        onClick={onClose}
      />
      <div className="relative z-10 flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl">
        <header className="flex items-start justify-between gap-3 border-b border-stone-200 px-5 py-4">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-blue-700">
              Revisión de clínica
            </p>
            <h2 className="mt-1 truncate text-xl font-semibold text-stone-900">
              {clinica?.nombre || "Cargando…"}
            </h2>
            {clinica ? (
              <span
                className={`mt-2 inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                  pendiente
                    ? "bg-amber-100 text-amber-900"
                    : estado === "rechazada"
                      ? "bg-red-100 text-red-800"
                      : "bg-emerald-100 text-emerald-800"
                }`}
              >
                {etiquetaEstadoRegistro(estado)}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-stone-500 hover:bg-stone-100 hover:text-stone-800"
          >
            Cerrar
          </button>
        </header>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="py-10 text-center text-sm text-stone-500">Cargando ficha…</p>
          ) : error && !clinica ? (
            <p className="py-10 text-center text-sm text-red-700">{error}</p>
          ) : clinica ? (
            <div className="space-y-6">
              {error ? (
                <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                  {error}
                </p>
              ) : null}

              <section>
                <h3 className="mb-1 text-sm font-semibold text-stone-900">Datos de la clínica</h3>
                <dl>
                  <Row label="Nombre">{clinica.nombre}</Row>
                  <Row label="Email">{clinica.email}</Row>
                  <Row label="Teléfono">{clinica.telefono}</Row>
                  <Row label="Dirección">
                    {clinica.sin_local_comercial
                      ? "Sin local comercial"
                      : clinica.direccion || "—"}
                  </Row>
                  <Row label="Ubicación">
                    {[clinica.ciudad, clinica.provincia].filter(Boolean).join(", ") || "—"}
                  </Row>
                  {zonas.length > 0 ? (
                    <Row label="Zonas de cobertura">{zonas.join(", ")}</Row>
                  ) : null}
                  <Row label="Descripción">
                    {clinica.descripcion ? (
                      <span className="whitespace-pre-wrap">{clinica.descripcion}</span>
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="Maps / URL">
                    {clinica.maps_url ? (
                      <a
                        href={clinica.maps_url}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all text-blue-700 underline"
                      >
                        {clinica.maps_url}
                      </a>
                    ) : (
                      "—"
                    )}
                  </Row>
                  <Row label="Logo">
                    {clinica.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={clinica.logo_url}
                        alt={`Logo de ${clinica.nombre}`}
                        className="h-16 w-16 rounded-lg border border-stone-200 object-contain"
                      />
                    ) : (
                      "Sin logo"
                    )}
                  </Row>
                  <Row label="Turnos de tutores">
                    {clinica.permite_citas_tutor ? "Permitidas" : "No permitidas"}
                  </Row>
                </dl>
              </section>

              <section>
                <h3 className="mb-1 text-sm font-semibold text-stone-900">
                  Director técnico / veterinarios
                </h3>
                {director ? (
                  <dl>
                    <Row label="Nombre">{director.nombre}</Row>
                    <Row label="Matrícula">{director.matricula || "—"}</Row>
                    <Row label="Especialidad">{director.especialidad || "—"}</Row>
                    <Row label="Email">{director.email || "—"}</Row>
                    <Row label="Firma">
                      {director.firma_digital ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={director.firma_digital}
                          alt="Firma del director técnico"
                          className="h-14 max-w-[220px] rounded border border-stone-200 bg-white object-contain"
                        />
                      ) : (
                        "Sin firma cargada"
                      )}
                    </Row>
                  </dl>
                ) : (
                  <p className="text-sm text-stone-500">
                    No hay director técnico vinculado todavía.
                  </p>
                )}
                {vets.length > 1 ? (
                  <div className="mt-3 rounded-xl border border-stone-100 bg-stone-50 px-3 py-2">
                    <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Equipo ({vets.length})
                    </p>
                    <ul className="mt-1 space-y-1 text-sm text-stone-700">
                      {vets.map((v) => (
                        <li key={v.id}>
                          {v.nombre}
                          {v.matricula ? ` · Mat. ${v.matricula}` : ""}
                          {v.id === clinica.director_tecnico_id ? " · Director" : ""}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </section>

              <section>
                <h3 className="mb-1 text-sm font-semibold text-stone-900">Registro</h3>
                <dl>
                  <Row label="Estado">{etiquetaEstadoRegistro(estado)}</Row>
                  <Row label="Solicitado">
                    {clinica.solicitado_en
                      ? formatDateTime(clinica.solicitado_en)
                      : clinica.creado_en
                        ? formatDateTime(clinica.creado_en)
                        : "—"}
                  </Row>
                  <Row label="Aprobado">
                    {clinica.aprobado_en ? formatDateTime(clinica.aprobado_en) : "—"}
                  </Row>
                  <Row label="Alta">
                    {clinica.creado_en ? formatDateTime(clinica.creado_en) : "—"}
                  </Row>
                  <Row label="ID">
                    <span className="break-all font-mono text-xs">{clinica.id}</span>
                  </Row>
                </dl>
              </section>
            </div>
          ) : null}
        </div>

        <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-stone-200 bg-stone-50 px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm text-stone-700 hover:bg-stone-100"
            disabled={busy}
          >
            Cerrar
          </button>
          {pendiente ? (
            <>
              <button
                type="button"
                disabled={busy || !clinica}
                onClick={handleRechazar}
                className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
              >
                Rechazar
              </button>
              <button
                type="button"
                disabled={busy || !clinica}
                onClick={handleAprobar}
                className="rounded-md bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
              >
                {busy ? "Guardando…" : "Aprobar clínica"}
              </button>
            </>
          ) : null}
        </footer>
      </div>
    </div>
  );
}
