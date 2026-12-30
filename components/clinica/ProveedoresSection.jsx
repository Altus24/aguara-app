"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import {
  IconEdit,
  IconExternalLink,
  IconPlus,
  IconTrash,
  IconTruck,
} from "@/components/panel/icons";
import {
  PanelBadge,
  PanelKpiCard,
  PanelModal,
  PanelPageHeader,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  armarPedidosSugeridos,
  actualizarProveedor,
  crearProveedor,
  diasHastaVencimiento,
  eliminarProveedor,
  listarProductos,
  listarProveedores,
} from "@/lib/chapitas/clinicas";

const EMPTY_FORM = {
  nombre: "",
  direccion: "",
  telefono: "",
  sitio_web: "",
};

function motivoLabel(motivo) {
  if (motivo === "stock_bajo") return "Stock bajo";
  if (motivo === "vencido") return "Vencido";
  if (motivo === "vencimiento") return "Vence pronto";
  return motivo;
}

function motivoTone(motivo) {
  if (motivo === "stock_bajo" || motivo === "vencido") return "red";
  if (motivo === "vencimiento") return "yellow";
  return "gray";
}

function normalizeWebHref(url) {
  const raw = String(url || "").trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `https://${raw}`;
}

export default function ProveedoresSection({
  clinicaId,
  embedded = false,
  onChanged,
}) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [proveedores, setProveedores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [pedidoGenerado, setPedidoGenerado] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [prov, prods] = await Promise.all([
        listarProveedores(clinicaId),
        listarProductos(clinicaId),
      ]);
      setProveedores(prov);
      setProductos(prods);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar proveedores.");
    } finally {
      setLoading(false);
    }
  }, [clinicaId]);

  useEffect(() => {
    load();
  }, [load]);

  const pedidos = useMemo(
    () => armarPedidosSugeridos(productos, proveedores),
    [productos, proveedores],
  );

  function openNuevo() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError("");
    setModalOpen(true);
  }

  function openEditar(p) {
    setEditingId(p.id);
    setForm({
      nombre: p.nombre || "",
      direccion: p.direccion || "",
      telefono: p.telefono || "",
      sitio_web: p.sitio_web || "",
    });
    setError("");
    setModalOpen(true);
  }

  async function onSubmit(e) {
    e.preventDefault();
    const recurso = editingId
      ? `el proveedor “${form.nombre.trim()}”`
      : `el nuevo proveedor “${form.nombre.trim()}”`;
    if (!(await confirmGuardar(recurso))) return;

    setSaving(true);
    setError("");
    try {
      if (editingId) {
        await actualizarProveedor(editingId, form);
      } else {
        await crearProveedor(clinicaId, form);
      }
      setModalOpen(false);
      setForm(EMPTY_FORM);
      setEditingId(null);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el proveedor.");
    } finally {
      setSaving(false);
    }
  }

  async function onEliminar(p) {
    if (!(await confirmEliminar(`el proveedor “${p.nombre}”`))) return;
    setError("");
    try {
      await eliminarProveedor(p.id);
      await load();
      onChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el proveedor.");
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando proveedores…</p>;
  }

  return (
    <div className="space-y-6">
      {embedded ? (
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-slate-900">Proveedores</h2>
            <HelpHint text="Contactos de compra y pedidos sugeridos por stock o vencimiento" />
          </div>
          <button type="button" className={panelPrimaryBtn} onClick={openNuevo}>
            <IconPlus />
          </button>
        </div>
      ) : (
        <PanelPageHeader
          title="Proveedores"
          subtitle="Contactos de compra y pedidos sugeridos por stock o vencimiento"
          action={
            <button type="button" className={panelPrimaryBtn} onClick={openNuevo}>
              <IconPlus />
            </button>
          }
        />
      )}

      {error && !modalOpen ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      {!embedded ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <PanelKpiCard
            tone="blue"
            label="Proveedores"
            value={String(proveedores.length)}
            help="Cargados en el catálogo"
            icon={<IconTruck className="h-5 w-5" />}
          />
          <PanelKpiCard
            tone="yellow"
            label="Pedidos sugeridos"
            value={String(pedidos.totalItems)}
            help="Stock bajo o vencimiento cercano"
            icon={<IconTruck className="h-5 w-5" />}
          />
        </div>
      ) : null}

      <section className="rounded-xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm">
        <div
          className={`flex flex-wrap items-center justify-between gap-2 ${pedidoGenerado ? "mb-4" : ""}`}
        >
          <div className="flex items-center gap-1.5">
            <h2 className="text-base font-semibold text-slate-900">Pedido sugerido</h2>
            <HelpHint text="Se arma con los ítems que tienen stock bajo o están cerca de vencer." />
          </div>
          {!pedidoGenerado ? (
            <button
              type="button"
              className={panelSecondaryBtn}
              onClick={() => setPedidoGenerado(true)}
            >
              Generar
            </button>
          ) : pedidos.totalItems > 0 ? (
            <PanelBadge tone="yellow">{pedidos.totalItems} ítems</PanelBadge>
          ) : null}
        </div>

        {!pedidoGenerado ? null : pedidos.totalItems === 0 ? (
          <p className="text-sm text-slate-500">
            No hay pedidos sugeridos por ahora. Asigná un proveedor a cada producto en Inventario.
          </p>
        ) : (
          <div className="space-y-4">
            {pedidos.groups.map((group) => (
              <div
                key={group.proveedor?.id || "sin-proveedor"}
                className="overflow-hidden rounded-xl border border-amber-100 bg-white"
              >
                <div className="border-b border-amber-50 bg-amber-50/50 px-4 py-3">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                    {group.proveedor?.nombre || "Sin proveedor asignado"}
                    {!group.proveedor ? (
                      <HelpHint text="Asigná un proveedor en Inventario para agrupar este pedido." />
                    ) : null}
                  </p>
                  {group.proveedor ? (
                    <p className="mt-0.5 text-xs text-slate-500">
                      {[group.proveedor.telefono, group.proveedor.sitio_web]
                        .filter(Boolean)
                        .join(" · ") || "Sin contacto"}
                    </p>
                  ) : null}
                </div>
                <ul className="divide-y divide-slate-100">
                  {group.items.map(({ producto, cantidad, motivos }) => {
                    const dias = diasHastaVencimiento(producto);
                    return (
                      <li
                        key={producto.id}
                        className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900">{producto.nombre}</p>
                          <p className="mt-0.5 text-xs text-slate-500">
                            Stock {Number(producto.stock) || 0} {producto.unidad || "u"}
                            {dias != null
                              ? ` · ${
                                  dias < 0
                                    ? `vencido hace ${Math.abs(dias)} d`
                                    : dias === 0
                                      ? "vence hoy"
                                      : `vence en ${dias} d`
                                }`
                              : ""}
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {motivos.map((m) => (
                              <PanelBadge key={m} tone={motivoTone(m)}>
                                {motivoLabel(m)}
                              </PanelBadge>
                            ))}
                          </div>
                        </div>
                        <div className="text-right">
                          <p className="text-xs uppercase tracking-wide text-slate-400">Pedir</p>
                          <p className="text-base font-semibold tabular-nums text-[#f37021]">
                            {cantidad} {producto.unidad || "u"}
                          </p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">Lista de proveedores</h2>
        </div>
        {proveedores.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            Todavía no hay proveedores. Agregá el primero para usarlo en inventario y pedidos.
          </p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {proveedores.map((p) => {
              const href = normalizeWebHref(p.sitio_web);
              return (
                <li
                  key={p.id}
                  className="flex items-start justify-between gap-3 px-5 py-4"
                >
                  <div className="min-w-0 flex-1 break-words">
                    <p className="font-semibold text-slate-900">{p.nombre}</p>
                    {p.direccion ? (
                      <p className="mt-1 text-sm text-slate-600">{p.direccion}</p>
                    ) : null}
                    <p className="mt-1 text-sm text-slate-500">
                      {[p.telefono, p.sitio_web].filter(Boolean).join(" · ") || "Sin contacto"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {href ? (
                      <a
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        title="Abrir sitio web"
                        aria-label={`Abrir sitio web de ${p.nombre}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                      >
                        <IconExternalLink />
                      </a>
                    ) : null}
                    <button
                      type="button"
                      title="Editar"
                      aria-label={`Editar ${p.nombre}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                      onClick={() => openEditar(p)}
                    >
                      <IconEdit />
                    </button>
                    <button
                      type="button"
                      title="Eliminar"
                      aria-label={`Eliminar ${p.nombre}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                      onClick={() => onEliminar(p)}
                    >
                      <IconTrash />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <PanelModal
        open={modalOpen}
        title={editingId ? "Editar proveedor" : "Nuevo proveedor"}
        onClose={() => !saving && setModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={saving}
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="v3-proveedor-form"
              className={panelPrimaryBtn}
              disabled={saving}
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </>
        }
      >
        <form id="v3-proveedor-form" className="space-y-4" onSubmit={onSubmit}>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Nombre</span>
            <input
              required
              minLength={2}
              className={panelField}
              value={form.nombre}
              onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Dirección</span>
            <input
              className={panelField}
              value={form.direccion}
              onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Teléfono</span>
              <input
                className={panelField}
                value={form.telefono}
                onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Sitio web</span>
              <input
                type="text"
                inputMode="url"
                placeholder="www.ejemplo.com"
                className={panelField}
                value={form.sitio_web}
                onChange={(e) => setForm((f) => ({ ...f, sitio_web: e.target.value }))}
              />
            </label>
          </div>
          {error && modalOpen ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </PanelModal>
    </div>
  );
}
