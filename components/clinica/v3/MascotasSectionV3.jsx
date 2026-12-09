"use client";

import { useEffect, useMemo, useRef, useState } from "react";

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
import { ESPECIES_MASCOTA } from "@/lib/chapitas/especiesMascota";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import { listarClientes, listarPacientesPaginado } from "@/lib/chapitas/clinicaOps";

const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

const PAGE_SIZES = [6, 10, 20];
const DEFAULT_PAGE_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 320;

function edadAproximada(fechaNacimiento) {
  if (!fechaNacimiento) return "—";
  const nac = new Date(fechaNacimiento);
  if (Number.isNaN(nac.getTime())) return "—";
  const hoy = new Date();
  let meses =
    (hoy.getFullYear() - nac.getFullYear()) * 12 + (hoy.getMonth() - nac.getMonth());
  if (hoy.getDate() < nac.getDate()) meses -= 1;
  if (meses < 0) return "—";
  const años = Math.floor(meses / 12);
  const mesesRest = meses % 12;
  if (años <= 0) return mesesRest <= 0 ? "<1m" : `${mesesRest}m`;
  if (mesesRest === 0) return `${años}a`;
  return `${años}a ${mesesRest}m`;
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
  listResetTick = 0,
}) {
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [pacientes, setPacientes] = useState([]);
  const [total, setTotal] = useState(0);
  const [clientes, setClientes] = useState([]);
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [especieFiltro, setEspecieFiltro] = useState("todas");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [modalNueva, setModalNueva] = useState(false);
  const [pacienteFocusId, setPacienteFocusId] = useState(null);
  const [pacienteInitialEditing, setPacienteInitialEditing] = useState(false);
  const [clienteFocusId, setClienteFocusId] = useState(null);
  const requestSeq = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setBusquedaDebounced(busqueda.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  async function fetchPage({ offset = 0, append = false, silent = false } = {}) {
    const seq = ++requestSeq.current;
    if (append) setLoadingMore(true);
    else if (!silent) setLoading(true);
    setError("");
    try {
      const result = await listarPacientesPaginado(clinicaId, {
        q: busquedaDebounced,
        especie: especieFiltro,
        clienteId: clienteFiltroId || null,
        limit: pageSize,
        offset,
        reconciliar: offset === 0 && !append,
      });
      if (seq !== requestSeq.current) return;
      setTotal(result.total || 0);
      setPacientes((prev) => {
        if (!append) return result.rows ?? [];
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const row of result.rows || []) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          merged.push(row);
        }
        return merged;
      });
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
      if (!append) {
        setPacientes([]);
        setTotal(0);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  async function reloadPacientes({ silent = false } = {}) {
    await fetchPage({ offset: 0, append: false, silent });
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialPacienteId]);

  useEffect(() => {
    void fetchPage({ offset: 0, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, busquedaDebounced, especieFiltro, pageSize, clienteFiltroId]);

  const especies = useMemo(() => ESPECIES_MASCOTA, []);

  const mostrando = pacientes.length;
  const hayMas = mostrando < total;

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
    { chromeBack: false },
  );

  // Re-click en “Mascotas” del menú: volver al listado aunque falle el registro anidado.
  useEffect(() => {
    if (!listResetTick) return;
    resetToList();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [listResetTick]);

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
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="w-full max-w-md">
            <V3Search
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre, N° sistema (AG-…), chapita o tutor…"
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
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
            <div className="flex items-center gap-2">
              <label htmlFor="v3-page-size-mascotas" className="shrink-0 text-sm text-slate-500">
                Por página
              </label>
              <select
                id="v3-page-size-mascotas"
                className={`${v3Field} w-[4.5rem]`}
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value) || DEFAULT_PAGE_SIZE)}
              >
                {PAGE_SIZES.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando mascotas…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : pacientes.length === 0 ? (
          <V3Empty
            message={
              total === 0 && !busquedaDebounced && especieFiltro === "todas" && !clienteFiltroId
                ? "Aún no hay mascotas registradas en esta clínica."
                : "No hay resultados con los filtros actuales."
            }
          />
        ) : (
          <>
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
                  {pacientes.map((p) => {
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

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Mostrando{" "}
                <span className="font-medium tabular-nums text-slate-700">{mostrando}</span> de{" "}
                <span className="font-medium tabular-nums text-slate-700">{total}</span> mascota
                {total === 1 ? "" : "s"}
              </p>
              {hayMas ? (
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={loadingMore}
                  onClick={() => void fetchPage({ offset: pacientes.length, append: true })}
                >
                  {loadingMore ? "Cargando…" : "Ver más mascotas"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </V3Card>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconPaw className="h-3.5 w-3.5 text-[#f37021]" />
        {loading
          ? "Cargando…"
          : `Mostrando ${mostrando} de ${total} mascota${total === 1 ? "" : "s"}`}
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
