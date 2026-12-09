"use client";

import { useEffect, useMemo, useState } from "react";

import {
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
  v3PrimaryBtn,
  v3SecondaryBtn,
} from "@/components/clinica/v3/ui";
import ClinicReadOnlyBanner from "@/components/clinica/ClinicReadOnlyBanner";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import { listarClientes, listarPacientes } from "@/lib/chapitas/clinicaOps";

const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

export default function ClientesSectionV3({
  clinicaId,
  clinicaNombre,
  onVerMascotasCliente,
  readOnly = false,
  isActive = true,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [clientes, setClientes] = useState([]);
  const [conteoMascotas, setConteoMascotas] = useState(() => new Map());
  const [busqueda, setBusqueda] = useState("");
  const [modalNuevo, setModalNuevo] = useState(false);
  const [clienteFocusId, setClienteFocusId] = useState(null);
  const [clienteInitialEditing, setClienteInitialEditing] = useState(false);

  async function reload({ silent = false } = {}) {
    if (!silent) setLoading(true);
    setError("");
    try {
      const [clientesRows, pacientesRows] = await Promise.all([
        listarClientes(clinicaId),
        listarPacientes(clinicaId),
      ]);
      const counts = new Map();
      for (const p of pacientesRows || []) {
        const cid = p.cliente_id || p.clinica_clientes?.id;
        if (!cid) continue;
        counts.set(cid, (counts.get(cid) || 0) + 1);
      }
      setClientes(clientesRows ?? []);
      setConteoMascotas(counts);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [clientesRows, pacientesRows] = await Promise.all([
          listarClientes(clinicaId),
          listarPacientes(clinicaId),
        ]);
        if (cancelled) return;
        const counts = new Map();
        for (const p of pacientesRows || []) {
          const cid = p.cliente_id || p.clinica_clientes?.id;
          if (!cid) continue;
          counts.set(cid, (counts.get(cid) || 0) + 1);
        }
        setClientes(clientesRows ?? []);
        setConteoMascotas(counts);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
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

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) => {
      const nombre = (c.nombre_completo || "").toLowerCase();
      const email = (c.email || "").toLowerCase();
      const telefono = (c.telefono || "").toLowerCase();
      const dni = (c.dni || "").toLowerCase();
      return (
        nombre.includes(q) || email.includes(q) || telefono.includes(q) || dni.includes(q)
      );
    });
  }, [clientes, busqueda]);

  function verCliente(id, { editing = false } = {}) {
    setClienteInitialEditing(Boolean(editing));
    setClienteFocusId(id);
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

  usePanelNestedView(isActive && Boolean(clienteFocusId), () => {
    if (!clienteFocusId) return false;
    setClienteFocusId(null);
    setClienteInitialEditing(false);
    void reload({ silent: true });
    return true;
  });

  if (clienteFocusId) {
    return (
      <FichaCliente
        clinicaId={clinicaId}
        clinicaNombre={clinicaNombre}
        clienteId={clienteFocusId}
        initialEditing={clienteInitialEditing}
        onBack={() => {
          setClienteFocusId(null);
          setClienteInitialEditing(false);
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
        <div className="mb-4 w-full max-w-md">
          <V3Search
            value={busqueda}
            onChange={setBusqueda}
            placeholder="Buscar por nombre, email, teléfono o DNI…"
          />
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando clientes…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : filtrados.length === 0 ? (
          <V3Empty
            message={
              clientes.length === 0
                ? "Aún no hay clientes registrados en esta clínica."
                : "No hay resultados con la búsqueda actual."
            }
          />
        ) : (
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
                {filtrados.map((c) => {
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
                            onClick={() => verCliente(c.id, { editing: false })}
                          >
                            <IconEye />
                          </button>
                          <button
                            type="button"
                            className={actionIconBtn}
                            title="Editar ficha"
                            aria-label={`Editar ${c.nombre_completo || "cliente"}`}
                            onClick={() => verCliente(c.id, { editing: true })}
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
        )}
      </V3Card>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconUser className="h-3.5 w-3.5 text-[#f37021]" />
        {filtrados.length} cliente{filtrados.length === 1 ? "" : "s"} en vista
        {!loading && clientes.length !== filtrados.length
          ? ` · ${clientes.length} en total`
          : null}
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
          onCreated={async () => {
            setModalNuevo(false);
            await reload({ silent: true });
          }}
        />
      </V3Modal>
    </div>
  );
}
