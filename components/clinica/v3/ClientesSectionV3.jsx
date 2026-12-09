"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  EditarClienteForm,
  FichaCliente,
  NuevoClienteForm,
} from "@/components/clinica/ClientesSection";
import { IconEdit, IconEye, IconPaw, IconPlus, IconUser } from "@/components/clinica/v3/icons";
import {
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
import {
  conteoPacientesPorCliente,
  listarClientesPaginado,
} from "@/lib/chapitas/clinicaOps";

const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

const PAGE_SIZES = [6, 10, 20];
const DEFAULT_PAGE_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 320;

function mergeClienteEnLista(prev, cliente) {
  if (!cliente?.id) return prev;
  const sinDup = (prev || []).filter((c) => String(c.id) !== String(cliente.id));
  return [cliente, ...sinDup];
}

export default function ClientesSectionV3({
  clinicaId,
  clinicaNombre,
  onVerMascotasCliente,
  readOnly = false,
  isActive = true,
}) {
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [clientes, setClientes] = useState([]);
  const [total, setTotal] = useState(0);
  const [conteoMascotas, setConteoMascotas] = useState(() => new Map());
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [modalNuevo, setModalNuevo] = useState(false);
  const [clienteEditId, setClienteEditId] = useState(null);
  const [clienteFocusId, setClienteFocusId] = useState(null);
  const skipActiveReload = useRef(true);
  const requestSeq = useRef(0);

  const clienteEditNombre = useMemo(() => {
    if (!clienteEditId) return "";
    return (
      clientes.find((c) => String(c.id) === String(clienteEditId))?.nombre_completo || "cliente"
    );
  }, [clienteEditId, clientes]);

  useEffect(() => {
    const t = setTimeout(() => setBusquedaDebounced(busqueda.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  async function refreshConteos() {
    try {
      setConteoMascotas(await conteoPacientesPorCliente(clinicaId));
    } catch {
      /* el listado sigue usable sin conteos */
    }
  }

  async function fetchPage({ offset = 0, append = false, silent = false } = {}) {
    const seq = ++requestSeq.current;
    if (append) setLoadingMore(true);
    else if (!silent) setLoading(true);
    setError("");
    try {
      const [result] = await Promise.all([
        listarClientesPaginado(clinicaId, {
          q: busquedaDebounced,
          limit: pageSize,
          offset,
        }),
        offset === 0 && !append ? refreshConteos() : Promise.resolve(),
      ]);
      if (seq !== requestSeq.current) return;
      setTotal(result.total || 0);
      setClientes((prev) => {
        if (!append) return result.rows ?? [];
        const seen = new Set(prev.map((c) => c.id));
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
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
      if (!append) {
        setClientes([]);
        setTotal(0);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  async function reload({ silent = false } = {}) {
    await fetchPage({ offset: 0, append: false, silent });
  }

  useEffect(() => {
    void fetchPage({ offset: 0, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, busquedaDebounced, pageSize]);

  // Keep-alive: al volver a Tutores, refrescar por si se creó un cliente desde otra pestaña.
  useEffect(() => {
    if (skipActiveReload.current) {
      skipActiveReload.current = false;
      return;
    }
    if (isActive) void reload({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const mostrando = clientes.length;
  const hayMas = mostrando < total;

  function verCliente(id) {
    setClienteFocusId(id);
  }

  function editarCliente(id) {
    if (readOnly) return;
    setClienteEditId(id);
  }

  function verMascotas(cliente) {
    if (!cliente?.id) return;
    if (typeof onVerMascotasCliente === "function") {
      onVerMascotasCliente({
        clienteId: cliente.id,
        nombre: cliente.nombre_completo || "Cliente",
      });
    }
  }

  usePanelNestedView(
    isActive && Boolean(clienteFocusId),
    () => {
      if (!clienteFocusId) return false;
      setClienteFocusId(null);
      void reload({ silent: true });
      return true;
    },
    { chromeBack: false },
  );

  if (clienteFocusId) {
    return (
      <FichaCliente
        clinicaId={clinicaId}
        clinicaNombre={clinicaNombre}
        clienteId={clienteFocusId}
        initialEditing={false}
        onBack={() => {
          setClienteFocusId(null);
          void reload({ silent: true });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ClinicReadOnlyBanner show={readOnly} />
      <V3PageHeader
        title="Gestión de Clientes"
        subtitle="Dueños, contacto y mascotas asociadas."
        action={
          readOnly ? null : (
            <button type="button" className={v3PrimaryBtn} onClick={() => setModalNuevo(true)}>
              <IconPlus />
              Nuevo Cliente
            </button>
          )
        }
      />

      <V3Card>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full max-w-md">
            <V3Search
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre, email, teléfono o DNI…"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="v3-page-size-clientes" className="shrink-0 text-sm text-slate-500">
              Por página
            </label>
            <select
              id="v3-page-size-clientes"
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

        {loading ? (
          <p className="text-sm text-slate-500">Cargando clientes…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : clientes.length === 0 ? (
          <V3Empty
            message={
              total === 0 && !busquedaDebounced
                ? "Aún no hay clientes registrados en esta clínica."
                : "No hay resultados con la búsqueda actual."
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto -mx-5 sm:-mx-6">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3 sm:px-6">Cliente</th>
                    <th className="px-3 py-3">Contacto</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Mascotas</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-5 py-3 sm:px-6 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientes.map((c) => {
                    const nMascotas = conteoMascotas.get(c.id) || 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 sm:px-6">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {c.nombre_completo || "—"}
                            </p>
                            {c.dni ? (
                              <p className="text-xs text-slate-500">DNI {c.dni}</p>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">{c.telefono || "—"}</td>
                        <td className="px-3 py-3 text-slate-600">{c.email || "—"}</td>
                        <td className="px-3 py-3">
                          {nMascotas > 0 ? (
                            <button
                              type="button"
                              className="font-semibold tabular-nums text-[#f37021] hover:underline"
                              title={`Ver mascotas de ${c.nombre_completo || "cliente"}`}
                              onClick={() => verMascotas(c)}
                            >
                              {nMascotas}
                            </button>
                          ) : (
                            <span className="tabular-nums text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {c.tutor_id ? (
                            <V3Badge tone="green">Vinculado</V3Badge>
                          ) : (
                            <V3Badge tone="gray">Local</V3Badge>
                          )}
                        </td>
                        <td className="px-5 py-3 sm:px-6">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver ficha"
                              aria-label={`Ver ${c.nombre_completo || "cliente"}`}
                              onClick={() => verCliente(c.id)}
                            >
                              <IconEye />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Editar ficha"
                              aria-label={`Editar ${c.nombre_completo || "cliente"}`}
                              disabled={readOnly}
                              onClick={() => editarCliente(c.id)}
                            >
                              <IconEdit />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver mascotas"
                              aria-label={`Ver mascotas de ${c.nombre_completo || "cliente"}`}
                              disabled={nMascotas === 0}
                              onClick={() => verMascotas(c)}
                            >
                              <IconPaw className="h-4 w-4" />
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
                <span className="font-medium tabular-nums text-slate-700">{total}</span> cliente
                {total === 1 ? "" : "s"}
              </p>
              {hayMas ? (
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={loadingMore}
                  onClick={() => void fetchPage({ offset: clientes.length, append: true })}
                >
                  {loadingMore ? "Cargando…" : "Ver más clientes"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </V3Card>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconUser className="h-3.5 w-3.5 text-[#f37021]" />
        {loading
          ? "Cargando…"
          : `Mostrando ${mostrando} de ${total} cliente${total === 1 ? "" : "s"}`}
      </p>

      <V3Modal
        open={modalNuevo}
        size="xl"
        title="Registrar nuevo cliente"
        onClose={() => setModalNuevo(false)}
        footer={
          <button type="button" className={v3SecondaryBtn} onClick={() => setModalNuevo(false)}>
            Cerrar
          </button>
        }
      >
        <NuevoClienteForm
          clinicaId={clinicaId}
          clinicaNombre={clinicaNombre}
          onCreated={async (cliente, { close = true } = {}) => {
            if (cliente?.id) {
              setClientes((prev) => mergeClienteEnLista(prev, cliente));
              setTotal((t) => t + 1);
            }
            if (close) setModalNuevo(false);
            await reload({ silent: true });
          }}
        />
      </V3Modal>

      <V3Modal
        open={Boolean(clienteEditId)}
        size="xl"
        title={`Editar cliente${clienteEditNombre ? `: ${clienteEditNombre}` : ""}`}
        onClose={() => setClienteEditId(null)}
        footer={
          <button
            type="button"
            className={v3SecondaryBtn}
            onClick={() => setClienteEditId(null)}
          >
            Cerrar
          </button>
        }
      >
        {clienteEditId ? (
          <EditarClienteForm
            key={clienteEditId}
            clinicaId={clinicaId}
            clinicaNombre={clinicaNombre}
            clienteId={clienteEditId}
            onCancel={() => setClienteEditId(null)}
            onSaved={async (updated) => {
              if (updated?.id) {
                setClientes((prev) => mergeClienteEnLista(prev, updated));
              }
              setClienteEditId(null);
              await reload({ silent: true });
            }}
          />
        ) : null}
      </V3Modal>
    </div>
  );
}
