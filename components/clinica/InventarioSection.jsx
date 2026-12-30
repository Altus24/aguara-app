"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useMemo, useState } from "react";

import {
  IconBox,
  IconDownload,
  IconEdit,
  IconPlus,
  IconTrash,
} from "@/components/panel/icons";
import {
  InventarioFiltroHeader,
  InventarioResumenCompacto,
  InventarioTabsCompactas,
  ProductoCardCompacta,
} from "@/components/clinica/InventarioCompacto";
import { BuscadorMascotasMobile } from "@/components/clinica/MascotasListadoMobile";
import ProveedoresSection from "@/components/clinica/ProveedoresSection";
import HelpHint from "@/components/shared/HelpHint";
import {
  PanelBadge,
  PanelEmpty,
  PanelKpiCard,
  PanelModal,
  PanelPageHeader,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import { money } from "@/lib/chapitas/clinicaOps";
import {
  actualizarCategoriaProducto,
  actualizarProducto,
  crearCategoriaProducto,
  crearProducto,
  diasAlertaVencimientoDe,
  diasHastaVencimiento,
  eliminarCategoriaProducto,
  eliminarProducto,
  listarCategoriasProducto,
  listarProductos,
  listarProveedores,
  productoProximoVencer,
  productoStockBajo,
  productoVencido,
  stockMinimoDe,
  sumarStockProducto,
} from "@/lib/chapitas/clinicas";
import { imprimirInventarioPorCategorias } from "@/lib/chapitas/inventarioPrint";
import { useAgendaCompacta } from "@/lib/chapitas/useAgendaCompacta";

const IVA_PCT = 21;

const EMPTY_FORM = {
  modo: "nuevo",
  productoId: "",
  nombre: "",
  stock: "",
  stock_minimo: "3",
  unidad: "u",
  precio_costo_sin_iva: "",
  precio_costo_con_iva: "",
  ganancia_porcentaje: "",
  precio: "",
  fecha_vencimiento: "",
  dias_alerta_vencimiento: "30",
  proveedor_id: "",
  categoria_id: "",
};

function normalizarBusqueda(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function formatFecha(iso) {
  if (!iso) return "—";
  const raw = String(iso).slice(0, 10);
  const [y, m, d] = raw.split("-");
  if (!y || !m || !d) return "—";
  return `${d}/${m}/${y}`;
}

function etiquetaVencimiento(producto) {
  const dias = diasHastaVencimiento(producto);
  if (dias == null) return null;
  if (dias < 0) return { label: `Vencido hace ${Math.abs(dias)} d`, tone: "red" };
  if (dias === 0) return { label: "Vence hoy", tone: "red" };
  if (productoProximoVencer(producto)) {
    return { label: `Vence en ${dias} d`, tone: "yellow" };
  }
  return { label: `Vence en ${dias} d`, tone: "green" };
}

function roundMoney(n) {
  if (!Number.isFinite(n)) return "";
  return (Math.round(n * 100) / 100).toFixed(2);
}

function estadoStock(producto) {
  const stock = Number(producto.stock) || 0;
  const min = stockMinimoDe(producto);
  if (productoStockBajo(producto)) return { label: "Bajo stock", tone: "red" };
  if (stock <= min * 2) return { label: "Normal", tone: "yellow" };
  return { label: "Disponible", tone: "green" };
}

function preciosDesdeCostoSinIva(sinIva, ganancia) {
  const sin = Number(sinIva);
  if (!Number.isFinite(sin) || sin < 0) {
    return { conIva: "", venta: "" };
  }
  const con = sin * (1 + IVA_PCT / 100);
  const g = Number(ganancia);
  const venta =
    Number.isFinite(g) && g >= 0 ? con * (1 + g / 100) : "";
  return {
    conIva: roundMoney(con),
    venta: venta === "" ? "" : roundMoney(venta),
  };
}

function preciosDesdeCostoConIva(conIva, ganancia) {
  const con = Number(conIva);
  if (!Number.isFinite(con) || con < 0) {
    return { sinIva: "", venta: "" };
  }
  const sin = con / (1 + IVA_PCT / 100);
  const g = Number(ganancia);
  const venta =
    Number.isFinite(g) && g >= 0 ? con * (1 + g / 100) : "";
  return {
    sinIva: roundMoney(sin),
    venta: venta === "" ? "" : roundMoney(venta),
  };
}

function formFromProducto(p, { modo = "existente" } = {}) {
  return {
    modo,
    productoId: p.id,
    nombre: p.nombre || "",
    stock: modo === "editar" ? String(Number(p.stock) || 0) : "",
    stock_minimo: String(stockMinimoDe(p)),
    unidad: p.unidad || "u",
    precio_costo_sin_iva:
      p.precio_costo_sin_iva != null ? String(p.precio_costo_sin_iva) : "",
    precio_costo_con_iva:
      p.precio_costo_con_iva != null ? String(p.precio_costo_con_iva) : "",
    ganancia_porcentaje:
      p.ganancia_porcentaje != null ? String(p.ganancia_porcentaje) : "",
    precio: p.precio != null ? String(p.precio) : "",
    fecha_vencimiento: p.fecha_vencimiento
      ? String(p.fecha_vencimiento).slice(0, 10)
      : "",
    dias_alerta_vencimiento: String(diasAlertaVencimientoDe(p)),
    proveedor_id: p.proveedor_id || "",
    categoria_id: p.categoria_id || "",
  };
}

export default function InventarioSection({ clinicaId, readOnly = false }) {
  const { clinica } = useClinicAuth();
  const compactLayout = useAgendaCompacta();
  const [busqueda, setBusqueda] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [productos, setProductos] = useState([]);
  const [proveedores, setProveedores] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [tab, setTab] = useState("todos");
  const [modalOpen, setModalOpen] = useState(false);
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [nuevaCategoria, setNuevaCategoria] = useState("");
  const [categoriaModalOpen, setCategoriaModalOpen] = useState(false);
  const [editCategoriaId, setEditCategoriaId] = useState(null);
  const [editCategoriaNombre, setEditCategoriaNombre] = useState("");
  const [savingCategoria, setSavingCategoria] = useState(false);
  const [downloadIds, setDownloadIds] = useState([]);

  const proveedoresById = useMemo(() => {
    const map = new Map();
    for (const p of proveedores) map.set(p.id, p);
    return map;
  }, [proveedores]);

  const categoriasById = useMemo(() => {
    const map = new Map();
    for (const c of categorias) map.set(c.id, c);
    return map;
  }, [categorias]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [rows, prov, catsResult] = await Promise.all([
        listarProductos(clinicaId),
        listarProveedores(clinicaId).catch(() => []),
        listarCategoriasProducto(clinicaId).then(
          (cats) => ({ ok: true, cats }),
          (err) => ({ ok: false, err }),
        ),
      ]);
      setProductos(rows);
      setProveedores(prov);
      if (catsResult.ok) {
        setCategorias(catsResult.cats);
      } else {
        setCategorias([]);
        setError(
          catsResult.err instanceof Error
            ? catsResult.err.message
            : "No se pudieron cargar las categorías.",
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el inventario.");
    } finally {
      setLoading(false);
    }
  }, [clinicaId]);

  useEffect(() => {
    load();
  }, [load]);

  const bajoStock = useMemo(
    () => productos.filter((p) => productoStockBajo(p)),
    [productos],
  );

  const proximosVencimientos = useMemo(() => {
    return productos
      .filter((p) => productoProximoVencer(p))
      .sort((a, b) => (diasHastaVencimiento(a) ?? 9999) - (diasHastaVencimiento(b) ?? 9999));
  }, [productos]);

  const visibles = useMemo(() => {
    if (tab === "bajo") return bajoStock;
    if (tab === "vencimiento") return proximosVencimientos;
    return productos;
  }, [tab, productos, bajoStock, proximosVencimientos]);

  const filtrados = useMemo(() => {
    const q = normalizarBusqueda(busqueda);
    if (!q) return visibles;
    return visibles.filter((p) => {
      const proveedor = proveedoresById.get(p.proveedor_id)?.nombre;
      const categoria = categoriasById.get(p.categoria_id)?.nombre;
      return [p.nombre, proveedor, categoria].some((campo) =>
        normalizarBusqueda(campo).includes(q),
      );
    });
  }, [busqueda, visibles, proveedoresById, categoriasById]);

  const conteoPorCategoria = useMemo(() => {
    const map = new Map();
    for (const p of productos) {
      if (!p.categoria_id) continue;
      map.set(p.categoria_id, (map.get(p.categoria_id) || 0) + 1);
    }
    return map;
  }, [productos]);

  async function ensureCategorias() {
    if (categorias.length > 0) return categorias;
    try {
      const cats = await listarCategoriasProducto(clinicaId);
      setCategorias(cats);
      return cats;
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudieron cargar las categorías.",
      );
      return [];
    }
  }

  async function openModal() {
    setForm(EMPTY_FORM);
    setError("");
    await ensureCategorias();
    setModalOpen(true);
  }

  async function openEditar(producto) {
    setForm(formFromProducto(producto, { modo: "editar" }));
    setError("");
    await ensureCategorias();
    setModalOpen(true);
  }

  function openDownload() {
    setDownloadIds(categorias.map((c) => c.id));
    setDownloadOpen(true);
    setError("");
  }

  async function onEliminar(producto) {
    if (!(await confirmEliminar(`el producto “${producto.nombre}”`))) return;
    setError("");
    try {
      await eliminarProducto(producto.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el producto.");
    }
  }

  function setModo(modo) {
    setForm((f) => ({
      ...EMPTY_FORM,
      modo,
      productoId: modo === "existente" ? f.productoId : "",
    }));
  }

  function pickProductoExistente(id) {
    const p = productos.find((row) => row.id === id);
    if (!p) {
      setForm((f) => ({ ...f, productoId: id }));
      return;
    }
    setForm(formFromProducto(p, { modo: "existente" }));
  }

  function onCostoSinIvaChange(value) {
    setForm((f) => {
      const next = preciosDesdeCostoSinIva(value, f.ganancia_porcentaje);
      return {
        ...f,
        precio_costo_sin_iva: value,
        precio_costo_con_iva: next.conIva,
        precio:
          f.ganancia_porcentaje !== "" && next.venta !== "" ? next.venta : f.precio,
      };
    });
  }

  function onCostoConIvaChange(value) {
    setForm((f) => {
      const next = preciosDesdeCostoConIva(value, f.ganancia_porcentaje);
      return {
        ...f,
        precio_costo_con_iva: value,
        precio_costo_sin_iva: next.sinIva,
        precio:
          f.ganancia_porcentaje !== "" && next.venta !== "" ? next.venta : f.precio,
      };
    });
  }

  function onGananciaChange(value) {
    setForm((f) => {
      const base = Number(f.precio_costo_con_iva);
      const g = Number(value);
      const venta =
        Number.isFinite(base) && base >= 0 && Number.isFinite(g) && g >= 0
          ? roundMoney(base * (1 + g / 100))
          : f.precio;
      return { ...f, ganancia_porcentaje: value, precio: venta };
    });
  }

  async function onSubmit(e) {
    e.preventDefault();
    const esExistente = form.modo === "existente";
    const esEditar = form.modo === "editar";
    const recurso = esEditar
      ? `el producto “${form.nombre.trim() || "del inventario"}”`
      : esExistente
        ? `la recarga de stock de “${form.nombre || "el producto"}”`
        : `el producto “${form.nombre.trim()}” del inventario`;
    if (!(await confirmGuardar(recurso))) return;

    setSaving(true);
    setError("");
    try {
      const extras = {
        stock_minimo: form.stock_minimo,
        unidad: form.unidad,
        precio_costo_sin_iva: form.precio_costo_sin_iva,
        precio_costo_con_iva: form.precio_costo_con_iva,
        iva_porcentaje: IVA_PCT,
        ganancia_porcentaje: form.ganancia_porcentaje,
        precio: form.precio,
        fecha_vencimiento: form.fecha_vencimiento,
        dias_alerta_vencimiento: form.dias_alerta_vencimiento,
        proveedor_id: form.proveedor_id || null,
        categoria_id: form.categoria_id || null,
      };

      if (esEditar) {
        if (!form.productoId) throw new Error("No se encontró el producto a editar.");
        if (!form.nombre.trim()) throw new Error("Ingresá el nombre del producto.");
        await actualizarProducto(form.productoId, {
          nombre: form.nombre,
          stock: form.stock,
          ...extras,
        });
      } else if (esExistente) {
        if (!form.productoId) throw new Error("Elegí un ítem de la lista.");
        if (form.stock === "" || Number(form.stock) < 0) {
          throw new Error("Indicá la cantidad a sumar al stock.");
        }
        await sumarStockProducto(form.productoId, form.stock, extras);
      } else {
        if (!form.nombre.trim()) throw new Error("Ingresá el nombre del producto.");
        await crearProducto(clinicaId, {
          nombre: form.nombre,
          stock: form.stock,
          ...extras,
        });
      }

      setForm(EMPTY_FORM);
      setModalOpen(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el producto.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-slate-500">Cargando inventario…</p>;
  }

  return (
    <div className={compactLayout ? "@container space-y-4" : "space-y-6"}>
      {compactLayout ? (
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-1.5">
            <h1 className="whitespace-nowrap text-xl font-semibold tracking-tight text-slate-900 min-[380px]:text-[22px]">
              Inventario
            </h1>
            <IconBox className="h-5 w-5 shrink-0 text-[#f37021]" />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              className={`${panelSecondaryBtn} !h-10 !w-10 !px-0`}
              title="Descargar inventario"
              aria-label="Descargar inventario"
              onClick={openDownload}
            >
              <IconDownload className="h-5 w-5" />
            </button>
            {readOnly ? null : (
              <button
                type="button"
                className={`${panelPrimaryBtn} !h-10 !w-10 !px-0`}
                title="Nuevo ítem"
                aria-label="Nuevo ítem"
                onClick={openModal}
              >
                <IconPlus className="h-5 w-5" />
              </button>
            )}
          </div>
        </div>
      ) : (
      <PanelPageHeader
        title="Inventario"
        subtitle="Stock, costos, vencimientos y alertas de reposición"
        actionInline
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              className={`${panelSecondaryBtn} max-xl:!h-10 max-xl:!w-10 max-xl:!px-0`}
              title="Descargar inventario"
              aria-label="Descargar inventario"
              onClick={openDownload}
            >
              <IconDownload className="h-5 w-5 xl:h-4 xl:w-4" />
              <span className="hidden xl:inline">Descargar</span>
            </button>
            {readOnly ? null : (
              <button
                type="button"
                className={`${panelPrimaryBtn} max-xl:!h-10 max-xl:!w-10 max-xl:!px-0`}
                title="Nuevo ítem"
                aria-label="Nuevo ítem"
                onClick={openModal}
              >
                <IconPlus className="h-5 w-5 xl:h-4 xl:w-4" />
                <span className="hidden xl:inline">Nuevo ítem</span>
              </button>
            )}
          </div>
        }
      />
      )}

      {error && !modalOpen && !categoriaModalOpen ? (
        <p className="text-sm text-red-600" role="alert">
          {error}
        </p>
      ) : null}

      {compactLayout ? (
        <>
          <InventarioResumenCompacto
            total={productos.length}
            bajo={bajoStock.length}
            vencimientos={proximosVencimientos.length}
            tab={tab}
            onTab={setTab}
          />
          {tab === "bajo" || tab === "vencimiento" ? (
            <InventarioFiltroHeader
              tab={tab}
              count={visibles.length}
              onBack={() => setTab("todos")}
            />
          ) : (
            <InventarioTabsCompactas
              tab={tab}
              onTab={setTab}
              tabs={[
                { id: "todos", label: "Ítems", count: productos.length },
                { id: "categoria", label: "Categorías", count: categorias.length },
                { id: "proveedores", label: "Proveedores", count: proveedores.length },
              ]}
            />
          )}
        </>
      ) : (
      <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="col-span-2 min-w-0 sm:col-span-1">
          <PanelKpiCard
            centeredUntilXl
            tone="blue"
            label="Total de ítems"
            value={String(productos.length)}
            help="Productos en catálogo"
            icon={<IconBox className="h-5 w-5" />}
          />
        </div>
        <PanelKpiCard
          centeredUntilXl
          tone="red"
          label="Bajo stock"
          value={String(bajoStock.length)}
          help="Según el mínimo de cada ítem"
          icon={<IconBox className="h-5 w-5" />}
        />
        <PanelKpiCard
          centeredUntilXl
          tone="yellow"
          label="Próximos vencimientos"
          value={String(proximosVencimientos.length)}
          help="Dentro de la ventana de alerta o vencidos"
          icon={<IconBox className="h-5 w-5" />}
        />
      </div>

      <div className="flex flex-wrap gap-1 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setTab("todos")}
          className={`px-4 py-2 text-sm font-medium transition ${
            tab === "todos"
              ? "border-b-2 border-[#f37021] text-[#f37021]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Ítems
        </button>
        <button
          type="button"
          onClick={() => setTab("bajo")}
          className={`px-4 py-2 text-sm font-medium transition ${
            tab === "bajo"
              ? "border-b-2 border-[#f37021] text-[#f37021]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Bajo stock
          {bajoStock.length > 0 ? (
            <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-xs text-red-700">
              {bajoStock.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setTab("categoria")}
          className={`px-4 py-2 text-sm font-medium transition ${
            tab === "categoria"
              ? "border-b-2 border-[#f37021] text-[#f37021]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Categoría
          {categorias.length > 0 ? (
            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {categorias.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setTab("vencimiento")}
          className={`px-4 py-2 text-sm font-medium transition ${
            tab === "vencimiento"
              ? "border-b-2 border-[#f37021] text-[#f37021]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Próximos vencimientos
          {proximosVencimientos.length > 0 ? (
            <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">
              {proximosVencimientos.length}
            </span>
          ) : null}
        </button>
        <button
          type="button"
          onClick={() => setTab("proveedores")}
          className={`px-4 py-2 text-sm font-medium transition ${
            tab === "proveedores"
              ? "border-b-2 border-[#f37021] text-[#f37021]"
              : "text-slate-500 hover:text-slate-800"
          }`}
        >
          Proveedores
          {proveedores.length > 0 ? (
            <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
              {proveedores.length}
            </span>
          ) : null}
        </button>
      </div>
      </>
      )}

      {tab === "proveedores" ? (
        <ProveedoresSection
          clinicaId={clinicaId}
          embedded
          onChanged={load}
        />
      ) : tab === "categoria" ? (
        <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-slate-900">Categorías</h2>
            <button
              type="button"
              className={panelPrimaryBtn}
              title="Agregar categoría"
              aria-label="Agregar categoría"
              onClick={() => {
                setNuevaCategoria("");
                setError("");
                setCategoriaModalOpen(true);
              }}
            >
              <IconPlus />
            </button>
          </div>

          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100">
            {categorias.length === 0 ? (
              <li className="px-4 py-8 text-center text-sm text-slate-500">
                No hay categorías. Ejecutá la migración SQL o recargá.
              </li>
            ) : (
              categorias.map((c) => {
                const editing = editCategoriaId === c.id;
                return (
                <li
                  key={c.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  {editing ? (
                    <form
                      className="flex min-w-0 flex-1 flex-wrap items-center gap-2"
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const nombre = editCategoriaNombre.trim();
                        if (nombre.length < 2) {
                          setError("Ingresá un nombre de categoría.");
                          return;
                        }
                        if (nombre === c.nombre) {
                          setEditCategoriaId(null);
                          setEditCategoriaNombre("");
                          return;
                        }
                        if (!(await confirmGuardar(`la categoría “${nombre}”`))) return;
                        setSavingCategoria(true);
                        setError("");
                        try {
                          await actualizarCategoriaProducto(c.id, nombre);
                          setEditCategoriaId(null);
                          setEditCategoriaNombre("");
                          await load();
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "No se pudo actualizar la categoría.",
                          );
                        } finally {
                          setSavingCategoria(false);
                        }
                      }}
                    >
                      <input
                        autoFocus
                        required
                        minLength={2}
                        disabled={savingCategoria}
                        className={`${panelField} min-w-[180px] flex-1`}
                        value={editCategoriaNombre}
                        onChange={(e) => setEditCategoriaNombre(e.target.value)}
                        aria-label={`Nombre de la categoría ${c.nombre}`}
                      />
                      <button
                        type="submit"
                        disabled={savingCategoria}
                        className={panelPrimaryBtn}
                      >
                        Guardar
                      </button>
                      <button
                        type="button"
                        disabled={savingCategoria}
                        className={panelSecondaryBtn}
                        onClick={() => {
                          setEditCategoriaId(null);
                          setEditCategoriaNombre("");
                        }}
                      >
                        Cancelar
                      </button>
                    </form>
                  ) : (
                    <>
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{c.nombre}</p>
                    <p className="text-xs text-slate-500">
                      {conteoPorCategoria.get(c.id) || 0} ítem
                      {(conteoPorCategoria.get(c.id) || 0) === 1 ? "" : "s"}
                      {c.es_sistema ? " · Sistema" : " · Personalizada"}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                      title={`Editar ${c.nombre}`}
                      aria-label={`Editar categoría ${c.nombre}`}
                      onClick={() => {
                        setEditCategoriaId(c.id);
                        setEditCategoriaNombre(c.nombre || "");
                        setError("");
                      }}
                    >
                      <IconEdit />
                    </button>
                    <button
                      type="button"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                      title={`Descargar ${c.nombre}`}
                      aria-label={`Descargar inventario de ${c.nombre}`}
                      onClick={() => {
                        try {
                          imprimirInventarioPorCategorias({
                            clinicaNombre: clinica?.nombre || "Clínica",
                            categoriasSeleccionadas: [c],
                            productos,
                            proveedoresById,
                          });
                        } catch (err) {
                          setError(
                            err instanceof Error
                              ? err.message
                              : "No se pudo generar la descarga.",
                          );
                        }
                      }}
                    >
                      <IconDownload />
                    </button>
                    {!c.es_sistema ? (
                      <button
                        type="button"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-600"
                        title="Eliminar categoría"
                        aria-label={`Eliminar ${c.nombre}`}
                        onClick={async () => {
                          if (!(await confirmEliminar(`la categoría “${c.nombre}”`))) return;
                          try {
                            await eliminarCategoriaProducto(c.id);
                            if (editCategoriaId === c.id) {
                              setEditCategoriaId(null);
                              setEditCategoriaNombre("");
                            }
                            await load();
                          } catch (err) {
                            setError(
                              err instanceof Error
                                ? err.message
                                : "No se pudo eliminar la categoría.",
                            );
                          }
                        }}
                      >
                        <IconTrash />
                      </button>
                    ) : null}
                  </div>
                    </>
                  )}
                </li>
                );
              })
            )}
          </ul>
        </section>
      ) : compactLayout ? (
        <section className="space-y-3">
          <BuscadorMascotasMobile
            value={busqueda}
            onChange={setBusqueda}
            label="Buscar productos por nombre, proveedor o categoría"
            placeholder="Buscar producto, proveedor…"
          />
          {filtrados.length === 0 ? (
            <PanelEmpty
              message={
                visibles.length > 0
                  ? "No hay productos que coincidan con la búsqueda."
                  : tab === "bajo"
                    ? "No hay productos con stock bajo."
                    : tab === "vencimiento"
                      ? "No hay próximos vencimientos en alerta."
                      : "El inventario está vacío. Agregá un ítem."
              }
            />
          ) : (
            <>
              <ul className="grid gap-3 @2xl:grid-cols-2">
                {filtrados.map((p) => {
                  const venc = etiquetaVencimiento(p);
                  return (
                    <ProductoCardCompacta
                      key={p.id}
                      producto={p}
                      categoria={p.categoria_id ? categoriasById.get(p.categoria_id) : null}
                      proveedor={p.proveedor_id ? proveedoresById.get(p.proveedor_id) : null}
                      estado={estadoStock(p)}
                      fecha={formatFecha(p.fecha_vencimiento)}
                      venc={venc && productoVencido(p) ? { ...venc, tone: "red" } : venc}
                      onEditar={() => openEditar(p)}
                      onEliminar={() => onEliminar(p)}
                    />
                  );
                })}
              </ul>
              <p className="pt-1 text-center text-sm text-slate-500">
                Mostrando <span className="tabular-nums">{filtrados.length}</span> de{" "}
                <span className="tabular-nums">{visibles.length}</span> producto
                {visibles.length === 1 ? "" : "s"}
              </p>
            </>
          )}
        </section>
      ) : (
      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        {visibles.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-slate-500">
            {tab === "bajo"
              ? "No hay productos con stock bajo."
              : tab === "vencimiento"
                ? "No hay próximos vencimientos en alerta."
                : "El inventario está vacío. Agregá un ítem."}
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-medium uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Producto</th>
                  <th className="px-5 py-3">Categoría</th>
                  <th className="px-5 py-3">Proveedor</th>
                  <th className="px-5 py-3">Stock</th>
                  <th className="px-5 py-3">Mínimo</th>
                  <th className="px-5 py-3">Vencimiento</th>
                  <th className="px-5 py-3">Venta</th>
                  <th className="px-5 py-3">Estado</th>
                  <th className="px-5 py-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibles.map((p) => {
                  const estado = estadoStock(p);
                  const venc = etiquetaVencimiento(p);
                  const proveedor = p.proveedor_id
                    ? proveedoresById.get(p.proveedor_id)
                    : null;
                  const categoria = p.categoria_id
                    ? categoriasById.get(p.categoria_id)
                    : null;
                  return (
                    <tr key={p.id} className="text-slate-700">
                      <td className="px-5 py-3 font-medium text-slate-900">{p.nombre}</td>
                      <td className="px-5 py-3 text-slate-600">
                        {categoria?.nombre || (
                          <span className="text-slate-400">Sin categoría</span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-slate-600">
                        {proveedor?.nombre || (
                          <span className="text-slate-400">Sin asignar</span>
                        )}
                      </td>
                      <td className="px-5 py-3 tabular-nums">
                        {Number(p.stock) || 0} {p.unidad || "u"}
                      </td>
                      <td className="px-5 py-3 tabular-nums">{stockMinimoDe(p)}</td>
                      <td className="px-5 py-3">
                        <div className="tabular-nums">{formatFecha(p.fecha_vencimiento)}</div>
                        {venc ? (
                          <div className="mt-1">
                            <PanelBadge tone={productoVencido(p) ? "red" : venc.tone}>
                              {venc.label}
                            </PanelBadge>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">Sin fecha</span>
                        )}
                      </td>
                      <td className="px-5 py-3 tabular-nums">
                        {p.precio != null ? money(p.precio) : "—"}
                        {p.ganancia_porcentaje != null ? (
                          <span className="ml-1 text-xs text-slate-400">
                            (+{Number(p.ganancia_porcentaje)}%)
                          </span>
                        ) : null}
                      </td>
                      <td className="px-5 py-3">
                        <PanelBadge tone={estado.tone}>{estado.label}</PanelBadge>
                      </td>
                      <td className="px-5 py-3">
                        <div className="flex items-center justify-end gap-1">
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
      )}

      <PanelModal
        open={modalOpen}
        title={
          form.modo === "editar"
            ? "Editar ítem de inventario"
            : form.modo === "existente"
              ? "Sumar stock a ítem existente"
              : "Nuevo ítem de inventario"
        }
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
              form="v3-inventario-form"
              className={panelPrimaryBtn}
              disabled={saving}
            >
              {saving
                ? "Guardando…"
                : form.modo === "editar"
                  ? "Guardar cambios"
                  : form.modo === "existente"
                    ? "Sumar al stock"
                    : "Guardar ítem"}
            </button>
          </>
        }
      >
        <form id="v3-inventario-form" className="space-y-4" onSubmit={onSubmit}>
          {form.modo !== "editar" ? (
            <div className="grid gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setModo("nuevo")}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition ${
                  form.modo === "nuevo"
                    ? "border-[#f37021] bg-[#fff4eb] text-[#f37021]"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <span className="font-semibold">Ítem nuevo</span>
                <span className="mt-0.5 block text-xs opacity-80">Crear producto en el catálogo</span>
              </button>
              <button
                type="button"
                onClick={() => setModo("existente")}
                disabled={productos.length === 0}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  form.modo === "existente"
                    ? "border-[#f37021] bg-[#fff4eb] text-[#f37021]"
                    : "border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                <span className="font-semibold">Ítem existente</span>
                <span className="mt-0.5 block text-xs opacity-80">
                  Elegir de la lista y sumar stock
                </span>
              </button>
            </div>
          ) : null}

          {form.modo === "existente" ? (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Producto cargado</span>
              <OptionCombobox
                required
                className={panelField}
                value={form.productoId}
                onChange={(e) => pickProductoExistente(e.target.value)}
              >
                <option value="">Elegí un ítem…</option>
                {productos.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre} · stock actual {Number(p.stock) || 0} {p.unidad || "u"}
                  </option>
                ))}
              </OptionCombobox>
            </label>
          ) : (
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Nombre</span>
              <input
                required
                className={panelField}
                value={form.nombre}
                onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
              />
            </label>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Categoría</span>
              <OptionCombobox
                className={panelField}
                value={form.categoria_id}
                onChange={(e) => setForm((f) => ({ ...f, categoria_id: e.target.value }))}
              >
                <option value="">Sin categoría</option>
                {categorias.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre}
                  </option>
                ))}
              </OptionCombobox>
              {categorias.length === 0 ? (
                <span className="text-[11px] text-red-600">
                  No hay categorías cargadas. Ejecutá
                  {" "}
                  <code>57_clinica_producto_categorias.sql</code>
                  {" "}
                  y
                  {" "}
                  <code>80_clinica_producto_categorias_codigo_sistema.sql</code>
                  {" "}
                  y recargá.
                </span>
              ) : null}
            </label>
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                Proveedor
                {proveedores.length === 0 ? (
                  <HelpHint text="Cargá proveedores en la pestaña Proveedores para asignarlos acá." />
                ) : null}
              </span>
              <OptionCombobox
                className={panelField}
                value={form.proveedor_id}
                onChange={(e) => setForm((f) => ({ ...f, proveedor_id: e.target.value }))}
              >
                <option value="">Sin proveedor</option>
                {proveedores.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </OptionCombobox>
              {proveedores.length === 0 ? (
                <span className="text-[11px] text-slate-400">Sin proveedores</span>
              ) : null}
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">
                {form.modo === "existente"
                  ? "Cantidad a sumar"
                  : form.modo === "editar"
                    ? "Stock actual"
                    : "Stock inicial"}
              </span>
              <input
                required
                type="number"
                min="0"
                step="1"
                className={panelField}
                value={form.stock}
                onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Stock mínimo (alerta)</span>
              <input
                required
                type="number"
                min="0"
                step="1"
                className={panelField}
                value={form.stock_minimo}
                onChange={(e) => setForm((f) => ({ ...f, stock_minimo: e.target.value }))}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Unidad</span>
              <input
                className={panelField}
                value={form.unidad}
                onChange={(e) => setForm((f) => ({ ...f, unidad: e.target.value }))}
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Costos e IVA ({IVA_PCT}%)
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">Precio de costo s/IVA</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={panelField}
                  value={form.precio_costo_sin_iva}
                  onChange={(e) => onCostoSinIvaChange(e.target.value)}
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">Precio de costo c/IVA</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className={panelField}
                  value={form.precio_costo_con_iva}
                  onChange={(e) => onCostoConIvaChange(e.target.value)}
                />
              </label>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                % de ganancia
                <HelpHint text="Calcula la venta sobre el costo con IVA. Podés editar el precio a mano." />
              </span>
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="Ej: 30"
                className={panelField}
                value={form.ganancia_porcentaje}
                onChange={(e) => onGananciaChange(e.target.value)}
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-slate-600">Precio de venta</span>
              <input
                type="number"
                min="0"
                step="0.01"
                className={panelField}
                value={form.precio}
                onChange={(e) => setForm((f) => ({ ...f, precio: e.target.value }))}
              />
            </label>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 p-3">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
              Vencimiento
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-slate-600">Fecha de vencimiento</span>
                <input
                  type="date"
                  className={panelField}
                  value={form.fecha_vencimiento}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, fecha_vencimiento: e.target.value }))
                  }
                />
              </label>
              <label className="block space-y-1.5">
                <span className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                  Días antes para alerta
                  <HelpHint text="Ej: 30 = avisar cuando falten 30 días o menos." />
                </span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  required
                  className={panelField}
                  value={form.dias_alerta_vencimiento}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, dias_alerta_vencimiento: e.target.value }))
                  }
                />
              </label>
            </div>
          </div>

          {error && modalOpen ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </PanelModal>

      <PanelModal
        open={categoriaModalOpen}
        title="Nueva categoría"
        onClose={() => !savingCategoria && setCategoriaModalOpen(false)}
        footer={
          <>
            <button
              type="button"
              className={panelSecondaryBtn}
              disabled={savingCategoria}
              onClick={() => setCategoriaModalOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form="v3-categoria-form"
              className={panelPrimaryBtn}
              disabled={savingCategoria}
            >
              {savingCategoria ? "Guardando…" : "Agregar"}
            </button>
          </>
        }
      >
        <form
          id="v3-categoria-form"
          className="space-y-4"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!(await confirmGuardar(`la categoría “${nuevaCategoria.trim()}”`))) return;
            setSavingCategoria(true);
            setError("");
            try {
              await crearCategoriaProducto(clinicaId, nuevaCategoria);
              setNuevaCategoria("");
              setCategoriaModalOpen(false);
              await load();
            } catch (err) {
              setError(
                err instanceof Error ? err.message : "No se pudo crear la categoría.",
              );
            } finally {
              setSavingCategoria(false);
            }
          }}
        >
          <label className="block space-y-1.5">
            <span className="text-xs font-medium text-slate-600">Nombre</span>
            <input
              autoFocus
              required
              minLength={2}
              disabled={savingCategoria}
              className={panelField}
              placeholder="Ej: Vacunas"
              value={nuevaCategoria}
              onChange={(e) => setNuevaCategoria(e.target.value)}
            />
          </label>
          {error && categoriaModalOpen ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </form>
      </PanelModal>

      <PanelModal
        open={downloadOpen}
        title="Descargar inventario"
        help="Elegí una o varias categorías. El documento incluye encabezado de la clínica y las categorías seleccionadas."
        onClose={() => setDownloadOpen(false)}
        footer={
          <>
            <button
              type="button"
              className={panelSecondaryBtn}
              onClick={() => setDownloadOpen(false)}
            >
              Cancelar
            </button>
            <button
              type="button"
              className={panelPrimaryBtn}
              onClick={() => {
                try {
                  const seleccionadas = categorias.filter((c) =>
                    downloadIds.includes(c.id),
                  );
                  imprimirInventarioPorCategorias({
                    clinicaNombre: clinica?.nombre || "Clínica",
                    categoriasSeleccionadas: seleccionadas,
                    productos,
                    proveedoresById,
                  });
                  setDownloadOpen(false);
                } catch (err) {
                  setError(
                    err instanceof Error
                      ? err.message
                      : "No se pudo generar la descarga.",
                  );
                }
              }}
            >
              <IconDownload />
              Imprimir / PDF
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={panelSecondaryBtn}
              onClick={() => setDownloadIds(categorias.map((c) => c.id))}
            >
              Todas
            </button>
            <button
              type="button"
              className={panelSecondaryBtn}
              onClick={() => setDownloadIds([])}
            >
              Ninguna
            </button>
          </div>
          <ul className="space-y-2">
            {categorias.map((c) => {
              const checked = downloadIds.includes(c.id);
              return (
                <li key={c.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3 py-2.5 hover:bg-slate-50">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-slate-300 text-[#f37021] focus:ring-[#f37021]"
                      checked={checked}
                      onChange={(e) => {
                        setDownloadIds((ids) =>
                          e.target.checked
                            ? [...ids, c.id]
                            : ids.filter((id) => id !== c.id),
                        );
                      }}
                    />
                    <span className="text-sm font-medium text-slate-800">{c.nombre}</span>
                    <span className="ml-auto text-xs text-slate-400">
                      {conteoPorCategoria.get(c.id) || 0} ítems
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {error && downloadOpen ? (
            <p className="text-sm text-red-600" role="alert">
              {error}
            </p>
          ) : null}
        </div>
      </PanelModal>
    </div>
  );
}
