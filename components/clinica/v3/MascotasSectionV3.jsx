"use client";

import { useEffect, useMemo, useState } from "react";

import { FichaCliente } from "@/components/clinica/ClientesSection";
import { FichaPaciente, NuevoPacienteForm } from "@/components/clinica/PacientesSection";
import { formatDate } from "@/components/clinica/ui";
import { IconEdit, IconEye, IconPlus, IconPaw, IconUser } from "@/components/clinica/v3/icons";
import {
  V3Avatar,
  V3Badge,
  V3Card,
  V3Empty,
  V3Modal,
  V3PageHeader,
  V3Search,
  v3Field,
  v3PrimaryBtn,
  v3SecondaryBtn,
} from "@/components/clinica/v3/ui";
import ClinicReadOnlyBanner from "@/components/clinica/ClinicReadOnlyBanner";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import { listarClientes, listarPacientes } from "@/lib/chapitas/clinicaOps";

const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

function edadAproximada(fechaNacimiento) {
  if (!fechaNacimiento) return "—";
  const nac = new Date(fechaNacimiento);
  if (Number.isNaN(nac.getTime())) return "—";
  const hoy = new Date();
  let años = hoy.getFullYear() - nac.getFullYear();
  const mes = hoy.getMonth() - nac.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nac.getDate())) años -= 1;
  if (años < 0) return "—";
  if (años === 0) return "< 1 año";
  return `${años} año${años === 1 ? "" : "s"}`;
}

function clienteIdDePaciente(p) {
  return p?.cliente_id || p?.clinica_clientes?.id || null;
}

export default function MascotasSectionV3({
  clinicaId,
  clinicaNombre,
  onOpenPaciente,
  clienteFiltroId = null,
  clienteFiltroNombre = "",
  onClearClienteFiltro,
  initialPacienteId = null,
  onInitialPacienteConsumed,
  readOnly = false,
  isActive = true,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pacientes, setPacientes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [especieFiltro, setEspecieFiltro] = useState("todas");
  const [modalNueva, setModalNueva] = useState(false);
  const [pacienteFocusId, setPacienteFocusId] = useState(null);
  const [pacienteInitialEditing, setPacienteInitialEditing] = useState(false);
  const [clienteFocusId, setClienteFocusId] = useState(null);

  async function reloadPacientes({ silent = false } = {}) {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [rows, clients] = await Promise.all([
        listarPacientes(clinicaId),
        listarClientes(clinicaId).catch(() => []),
      ]);
      setPacientes(rows ?? []);
      setClientes(clients ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  async function openModalNueva() {
    setModalNueva(true);
    try {
      setClientes((await listarClientes(clinicaId)) ?? []);
    } catch {
      /* el formulario muestra vacío y permite alta de tutor nuevo */
    }
  }

  useEffect(() => {
    if (!initialPacienteId) return;
    setClienteFocusId(null);
    setPacienteInitialEditing(false);
    setPacienteFocusId(String(initialPacienteId));
    onInitialPacienteConsumed?.();
    // Solo reaccionamos al id entrante; el callback puede cambiar de identidad cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPacienteId]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [rows, clients] = await Promise.all([
          listarPacientes(clinicaId),
          listarClientes(clinicaId).catch(() => []),
        ]);
        if (!cancelled) {
          setPacientes(rows ?? []);
          setClientes(clients ?? []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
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

  const especies = useMemo(() => {
    const set = new Set();
    for (const p of pacientes) {
      const e = p.especie?.trim();
      if (e) set.add(e);
    }
    return [...set].sort((a, b) => a.localeCompare(b, "es"));
  }, [pacientes]);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return pacientes.filter((p) => {
      if (clienteFiltroId) {
        const cid = clienteIdDePaciente(p);
        if (String(cid) !== String(clienteFiltroId)) return false;
      }
      if (especieFiltro !== "todas" && (p.especie?.trim() || "") !== especieFiltro) {
        return false;
      }
      if (!q) return true;
      const nombre = (p.nombre || "").toLowerCase();
      const especie = (p.especie || "").toLowerCase();
      const raza = (p.raza || "").toLowerCase();
      const dueño = (p.clinica_clientes?.nombre_completo || "").toLowerCase();
      const nro = (p.nro_sistema || "").toLowerCase();
      const chapita = (p.chapita_codigo || p.mascota_chapita_id || "").toLowerCase();
      return (
        nombre.includes(q) ||
        especie.includes(q) ||
        raza.includes(q) ||
        dueño.includes(q) ||
        nro.includes(q) ||
        chapita.includes(q)
      );
    });
  }, [pacientes, busqueda, especieFiltro, clienteFiltroId]);

  function verPaciente(id, { editing = false } = {}) {
    if (typeof onOpenPaciente === "function") {
      onOpenPaciente(id, { editing });
      return;
    }
    setPacienteInitialEditing(Boolean(editing));
    setPacienteFocusId(id);
  }

  function verTutor(clienteId) {
    if (!clienteId) return;
    setClienteFocusId(clienteId);
  }

  function resetToList() {
    if (pacienteFocusId) {
      setPacienteFocusId(null);
      setPacienteInitialEditing(false);
      void reloadPacientes({ silent: true });
      return true;
    }
    if (clienteFocusId) {
      setClienteFocusId(null);
      void reloadPacientes({ silent: true });
      return true;
    }
    if (clienteFiltroId) {
      onClearClienteFiltro?.();
      return true;
    }
    return false;
  }

  usePanelNestedView(
    isActive && Boolean(pacienteFocusId || clienteFocusId || clienteFiltroId),
    resetToList,
  );

  if (pacienteFocusId) {
    return (
      <FichaPaciente
        clinicaId={clinicaId}
        pacienteId={pacienteFocusId}
        initialEditing={pacienteInitialEditing}
        panelActive={isActive}
        onBack={() => {
          setPacienteFocusId(null);
          setPacienteInitialEditing(false);
          void reloadPacientes({ silent: true });
        }}
      />
    );
  }

  if (clienteFocusId) {
    return (
      <FichaCliente
        clinicaId={clinicaId}
        clinicaNombre={clinicaNombre}
        clienteId={clienteFocusId}
        onBack={() => {
          setClienteFocusId(null);
          void reloadPacientes({ silent: true });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ClinicReadOnlyBanner show={readOnly} />
      <V3PageHeader
        title="Gestión de Mascotas"
        subtitle="Administra el registro de todas las mascotas."
        action={
          readOnly ? null : (
            <button type="button" className={v3PrimaryBtn} onClick={() => void openModalNueva()}>
              <IconPlus />
              Nueva Mascota
            </button>
          )
        }
      />

      {clienteFiltroId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#f37021]/30 bg-[#fff4eb] px-4 py-3 text-sm">
          <p className="text-slate-800">
            Mostrando mascotas de{" "}
            <strong className="font-semibold">{clienteFiltroNombre || "cliente"}</strong>
          </p>
          {typeof onClearClienteFiltro === "function" ? (
            <button
              type="button"
              className="font-medium text-[#f37021] hover:underline"
              onClick={onClearClienteFiltro}
            >
              Ver todas
            </button>
          ) : null}
        </div>
      ) : null}

      <V3Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full max-w-md">
            <V3Search
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre, N° sistema (AG-…), chapita o tutor…"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="v3-filtro-especie" className="shrink-0 text-sm text-slate-500">
              Especie
            </label>
            <select
              id="v3-filtro-especie"
              className={`${v3Field} max-w-[12rem]`}
              value={especieFiltro}
              onChange={(e) => setEspecieFiltro(e.target.value)}
            >
              <option value="todas">Todas las especies</option>
              {especies.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando mascotas…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : filtrados.length === 0 ? (
          <V3Empty
            message={
              pacientes.length === 0
                ? "Aún no hay mascotas registradas en esta clínica."
                : "No hay resultados con los filtros actuales."
            }
          />
        ) : (
          <div className="overflow-x-auto -mx-5 sm:-mx-6">
            <table className="min-w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wide text-slate-500">
                  <th className="px-5 py-3 sm:px-6">Mascota</th>
                  <th className="px-3 py-3">Datos</th>
                  <th className="px-3 py-3 text-center">Tutor</th>
                  <th className="px-3 py-3">Estado</th>
                  <th className="px-5 py-3 sm:px-6 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtrados.map((p) => {
                  const clienteId = clienteIdDePaciente(p);
                  const tutorNombre = p.clinica_clientes?.nombre_completo || "—";
                  const tel = p.clinica_clientes?.telefono || "";
                  const nacHint = p.fecha_nacimiento ? formatDate(p.fecha_nacimiento) : null;
                  const sizeClass = "text-xs text-slate-500";
                  const especie = p.especie?.trim() || "";
                  const raza = p.raza?.trim() || "";
                  const edad = edadAproximada(p.fecha_nacimiento);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/80">
                      <td className="px-5 py-3 sm:px-6">
                        <div className="flex items-center gap-3">
                          <V3Avatar name={p.nombre} tone="blue" src={p.foto_url || null} />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {p.nombre || "—"}
                            </p>
                            {p.nro_sistema ? (
                              <p className={`font-mono ${sizeClass}`}>{p.nro_sistema}</p>
                            ) : null}
                            {nacHint ? (
                              <p className={sizeClass}>Nac. {nacHint}</p>
                            ) : null}
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className={`space-y-0.5 ${sizeClass}`}>
                          <p>{especie || "—"}</p>
                          {raza ? <p>{raza}</p> : null}
                          <p className="tabular-nums">{edad}</p>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center">
                        <div className="inline-flex flex-col items-center">
                          {clienteId && tutorNombre !== "—" ? (
                            <button
                              type="button"
                              className={`${sizeClass} hover:text-[#f37021] hover:underline`}
                              onClick={() => verTutor(clienteId)}
                            >
                              {tutorNombre}
                            </button>
                          ) : (
                            <span className={sizeClass}>{tutorNombre}</span>
                          )}
                          {tel ? <span className={sizeClass}>{tel}</span> : null}
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        {p.fallecido ? (
                          <V3Badge tone="yellow">Fallecido/a</V3Badge>
                        ) : (
                          <V3Badge tone="green">Activa</V3Badge>
                        )}
                      </td>
                      <td className="px-5 py-3 sm:px-6">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            className={actionIconBtn}
                            title="Ver ficha"
                            aria-label={`Ver ${p.nombre || "mascota"}`}
                            onClick={() => verPaciente(p.id, { editing: false })}
                          >
                            <IconEye />
                          </button>
                          <button
                            type="button"
                            className={actionIconBtn}
                            title="Editar ficha"
                            aria-label={`Editar ${p.nombre || "mascota"}`}
                            onClick={() => verPaciente(p.id, { editing: true })}
                          >
                            <IconEdit />
                          </button>
                          <button
                            type="button"
                            className={actionIconBtn}
                            title="Ver perfil del tutor"
                            aria-label={`Ver tutor de ${p.nombre || "mascota"}`}
                            disabled={!clienteId}
                            onClick={() => verTutor(clienteId)}
                          >
                            <IconUser />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </V3Card>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconPaw className="h-3.5 w-3.5 text-[#f37021]" />
        {filtrados.length} mascota{filtrados.length === 1 ? "" : "s"} en vista
        {!loading && pacientes.length !== filtrados.length
          ? ` · ${pacientes.length} en total`
          : null}
      </p>

      <V3Modal
        open={modalNueva}
        size="xl"
        title="Registrar nueva mascota"
        onClose={() => setModalNueva(false)}
        footer={
          <button type="button" className={v3SecondaryBtn} onClick={() => setModalNueva(false)}>
            Cancelar
          </button>
        }
      >
        <NuevoPacienteForm
          clinicaId={clinicaId}
          clientes={clientes}
          submitLabel="Guardar mascota"
          onClientCreated={async () => {
            setClientes((await listarClientes(clinicaId)) ?? []);
          }}
          onCreated={async () => {
            setModalNueva(false);
            await reloadPacientes({ silent: true });
          }}
        />
      </V3Modal>
    </div>
  );
}
