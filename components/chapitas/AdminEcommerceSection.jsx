"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useState } from "react";

import {
  DEFAULT_ECOMMERCE_CONFIG,
  loadEcommerceConfig,
  saveEcommerceConfig,
  uploadPagoQr,
} from "@/lib/ecommerce/config";
import { formatArs, stockDisponibleTalle } from "@/lib/ecommerce/catalog";
import HelpHint from "@/components/shared/HelpHint";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";

const fieldClass =
  "w-full rounded-md border border-blue-200 px-3 py-2 text-sm text-gray-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200";

function emptyTalle() {
  return { id: "", label: "", descripcion: "", activo: true, stock: "" };
}

function emptyPago() {
  return { id: "", label: "", descripcion: "", icon: "qr", activo: true };
}

export default function AdminEcommerceSection() {
  const [config, setConfig] = useState(DEFAULT_ECOMMERCE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingQr, setUploadingQr] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await loadEcommerceConfig();
      setConfig(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la configuración.");
      setConfig(DEFAULT_ECOMMERCE_CONFIG);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function updateField(key, value) {
    setConfig((prev) => ({ ...prev, [key]: value }));
  }

  function updateTalle(index, key, value) {
    setConfig((prev) => {
      const talles = prev.talles.map((t, i) => (i === index ? { ...t, [key]: value } : t));
      return { ...prev, talles };
    });
  }

  function updateEntrega(index, key, value) {
    setConfig((prev) => {
      const entregas = prev.entregas.map((e, i) =>
        i === index ? { ...e, [key]: value } : e,
      );
      return { ...prev, entregas };
    });
  }

  function updatePago(index, key, value) {
    setConfig((prev) => {
      const pagos = prev.pagos.map((p, i) => (i === index ? { ...p, [key]: value } : p));
      return { ...prev, pagos };
    });
  }

  async function handleSave(event) {
    event.preventDefault();
    if (!(await confirmGuardar("la configuración de compra online"))) return;
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const saved = await saveEcommerceConfig(config);
      setConfig(saved);
      setMessage("Configuración de compra guardada.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  async function handleQrUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setUploadingQr(true);
    setError("");
    setMessage("");
    try {
      const url = await uploadPagoQr(file);
      setConfig((prev) => ({ ...prev, pago_qr_url: url }));
      setMessage("QR de pago cargado. Guardá la configuración para aplicarlo.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir el QR.");
    } finally {
      setUploadingQr(false);
    }
  }

  async function removeQr() {
    if (!(await confirmEliminar("el QR de pago online"))) return;
    setConfig((prev) => ({ ...prev, pago_qr_url: "" }));
  }

  if (loading) {
    return <p className="text-sm text-gray-600">Cargando configuración de compra…</p>;
  }

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex items-center gap-1.5">
        <h2 className="text-xl font-semibold text-blue-700">Compra online</h2>
        <HelpHint text="Valores, stock de identificadores, talles, envío, métodos de pago y QR para cobrar online. Se usan en /comprar." />
      </div>

      {message ? (
        <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
          {message}
        </p>
      ) : null}
      {error ? (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-blue-800">Valores</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-gray-700">
            Nombre del producto
            <input
              className={`${fieldClass} mt-1`}
              value={config.producto_nombre}
              onChange={(e) => updateField("producto_nombre", e.target.value)}
            />
          </label>
          <label className="block text-sm text-gray-700">
            Precio identificador (ARS)
            <input
              type="number"
              min={0}
              step={100}
              className={`${fieldClass} mt-1`}
              value={config.precio_identificador_ars}
              onChange={(e) => updateField("precio_identificador_ars", e.target.value)}
            />
            <span className="mt-1 block text-xs text-gray-500">
              Actual: {formatArs(config.precio_identificador_ars)}
            </span>
          </label>
          <label className="block text-sm text-gray-700">
            Valor del envío (ARS)
            <input
              type="number"
              min={0}
              step={100}
              className={`${fieldClass} mt-1`}
              value={config.precio_envio_ars}
              onChange={(e) => updateField("precio_envio_ars", e.target.value)}
            />
          </label>
          <label className="block text-sm text-gray-700">
            Envío gratis desde (unidades)
            <input
              type="number"
              min={1}
              className={`${fieldClass} mt-1`}
              value={config.envio_gratis_desde}
              onChange={(e) => updateField("envio_gratis_desde", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <h3 className="text-base font-semibold text-blue-800">
              Identificadores y talles
            </h3>
            <HelpHint text="El stock disponible de cada identificador se muestra en la compra online. Vacío = sin límite. Al confirmarse un pago, se descuenta automáticamente." />
          </div>
          <button
            type="button"
            className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100"
            onClick={() =>
              setConfig((prev) => ({ ...prev, talles: [...prev.talles, emptyTalle()] }))
            }
          >
            + Agregar talle
          </button>
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          {config.talles
            .filter((t) => t.activo !== false)
            .map((t, index) => {
              const stock = stockDisponibleTalle(t);
              const sinLimite = stock == null;
              return (
                <div
                  key={`stock-resumen-${t.id || index}`}
                  className={`rounded-xl p-4 ${
                    !sinLimite && stock <= 0 ? "bg-red-50" : "bg-blue-50"
                  }`}
                >
                  <p className="text-xs text-gray-600">{t.label || t.id || "Talle"}</p>
                  <p
                    className={`text-2xl font-bold ${
                      !sinLimite && stock <= 0 ? "text-red-800" : "text-blue-800"
                    }`}
                  >
                    {sinLimite ? "Sin límite" : stock}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">Stock disponible</p>
                </div>
              );
            })}
        </div>
        <div className="space-y-3">
          {config.talles.map((t, index) => (
            <div
              key={`talle-${index}`}
              className="grid gap-2 rounded-xl border border-blue-50 bg-blue-50/40 p-3 sm:grid-cols-4"
            >
              <label className="text-xs text-gray-600">
                ID
                <input
                  className={`${fieldClass} mt-1`}
                  value={t.id}
                  onChange={(e) => updateTalle(index, "id", e.target.value)}
                  placeholder="S"
                />
              </label>
              <label className="text-xs text-gray-600">
                Etiqueta
                <input
                  className={`${fieldClass} mt-1`}
                  value={t.label}
                  onChange={(e) => updateTalle(index, "label", e.target.value)}
                  placeholder="Talle S"
                />
              </label>
              <label className="text-xs text-gray-600">
                Stock disponible
                <input
                  type="number"
                  min={0}
                  className={`${fieldClass} mt-1`}
                  value={t.stock == null ? "" : t.stock}
                  onChange={(e) =>
                    updateTalle(index, "stock", e.target.value === "" ? "" : e.target.value)
                  }
                  placeholder="Sin límite"
                />
              </label>
              <label className="text-xs text-gray-600">
                Descripción
                <input
                  className={`${fieldClass} mt-1`}
                  value={t.descripcion}
                  onChange={(e) => updateTalle(index, "descripcion", e.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-3">
                <input
                  type="checkbox"
                  checked={t.activo !== false}
                  onChange={(e) => updateTalle(index, "activo", e.target.checked)}
                />
                Activo en la compra
              </label>
              <button
                type="button"
                className="text-sm text-red-700 hover:underline"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    talles: prev.talles.filter((_, i) => i !== index),
                  }))
                }
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-blue-800">Entrega / envío</h3>
        <div className="space-y-3">
          {config.entregas.map((e, index) => (
            <div
              key={`entrega-${index}`}
              className="grid gap-2 rounded-xl border border-blue-50 bg-blue-50/40 p-3 sm:grid-cols-2"
            >
              <label className="text-xs text-gray-600">
                ID
                <input
                  className={`${fieldClass} mt-1`}
                  value={e.id}
                  onChange={(ev) => updateEntrega(index, "id", ev.target.value)}
                />
              </label>
              <label className="text-xs text-gray-600">
                Etiqueta
                <input
                  className={`${fieldClass} mt-1`}
                  value={e.label}
                  onChange={(ev) => updateEntrega(index, "label", ev.target.value)}
                />
              </label>
              <label className="text-xs text-gray-600 sm:col-span-2">
                Descripción
                <input
                  className={`${fieldClass} mt-1`}
                  value={e.descripcion}
                  onChange={(ev) => updateEntrega(index, "descripcion", ev.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={e.activo !== false}
                  onChange={(ev) => updateEntrega(index, "activo", ev.target.checked)}
                />
                Activo
              </label>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-blue-800">Métodos de pago</h3>
          <button
            type="button"
            className="rounded-lg bg-blue-50 px-3 py-1.5 text-sm font-medium text-blue-800 hover:bg-blue-100"
            onClick={() =>
              setConfig((prev) => ({ ...prev, pagos: [...prev.pagos, emptyPago()] }))
            }
          >
            + Agregar método
          </button>
        </div>
        <div className="space-y-3">
          {config.pagos.map((p, index) => (
            <div
              key={`pago-${index}`}
              className="grid gap-2 rounded-xl border border-blue-50 bg-blue-50/40 p-3 sm:grid-cols-4"
            >
              <label className="text-xs text-gray-600">
                ID
                <input
                  className={`${fieldClass} mt-1`}
                  value={p.id}
                  onChange={(e) => updatePago(index, "id", e.target.value)}
                  placeholder="qr_debito"
                />
              </label>
              <label className="text-xs text-gray-600">
                Etiqueta
                <input
                  className={`${fieldClass} mt-1`}
                  value={p.label}
                  onChange={(e) => updatePago(index, "label", e.target.value)}
                />
              </label>
              <label className="text-xs text-gray-600">
                Ícono
                <OptionCombobox
                  className={`${fieldClass} mt-1`}
                  value={p.icon || "qr"}
                  onChange={(e) => updatePago(index, "icon", e.target.value)}
                >
                  <option value="qr">QR</option>
                  <option value="bank">Banco</option>
                  <option value="cuotas">Cuotas</option>
                </OptionCombobox>
              </label>
              <label className="text-xs text-gray-600 sm:col-span-4">
                Descripción
                <input
                  className={`${fieldClass} mt-1`}
                  value={p.descripcion}
                  onChange={(e) => updatePago(index, "descripcion", e.target.value)}
                />
              </label>
              <label className="flex items-center gap-2 text-sm text-gray-700 sm:col-span-3">
                <input
                  type="checkbox"
                  checked={p.activo !== false}
                  onChange={(e) => updatePago(index, "activo", e.target.checked)}
                />
                Activo
              </label>
              <button
                type="button"
                className="text-sm text-red-700 hover:underline"
                onClick={() =>
                  setConfig((prev) => ({
                    ...prev,
                    pagos: prev.pagos.filter((_, i) => i !== index),
                  }))
                }
              >
                Quitar
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <h3 className="text-base font-semibold text-blue-800">Datos de transferencia</h3>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm text-gray-700">
            Titular
            <input
              className={`${fieldClass} mt-1`}
              value={config.transferencia_titular}
              onChange={(e) => updateField("transferencia_titular", e.target.value)}
            />
          </label>
          <label className="block text-sm text-gray-700">
            Banco
            <input
              className={`${fieldClass} mt-1`}
              value={config.transferencia_banco}
              onChange={(e) => updateField("transferencia_banco", e.target.value)}
            />
          </label>
          <label className="block text-sm text-gray-700">
            Alias
            <input
              className={`${fieldClass} mt-1`}
              value={config.transferencia_alias}
              onChange={(e) => updateField("transferencia_alias", e.target.value)}
            />
          </label>
          <label className="block text-sm text-gray-700">
            CBU / CVU
            <input
              className={`${fieldClass} mt-1`}
              value={config.transferencia_cbu}
              onChange={(e) => updateField("transferencia_cbu", e.target.value)}
            />
          </label>
        </div>
      </section>

      <section className="space-y-4 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-1.5">
          <h3 className="text-base font-semibold text-blue-800">QR para pago online</h3>
          <HelpHint text="Subí la imagen del QR de pago que se muestra al comprador cuando elige pago QR / transferencia." />
        </div>
        {config.pago_qr_url ? (
          <div className="flex flex-wrap items-start gap-4">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={config.pago_qr_url}
              alt="QR de pago"
              className="h-40 w-40 rounded-xl border border-blue-100 bg-white object-contain p-2"
            />
            <div className="space-y-2">
              <a
                href={config.pago_qr_url}
                target="_blank"
                rel="noreferrer"
                className="block text-sm font-medium text-blue-700 hover:underline"
              >
                Abrir imagen
              </a>
              <button
                type="button"
                className="text-sm text-red-700 hover:underline"
                onClick={removeQr}
              >
                Quitar QR
              </button>
            </div>
          </div>
        ) : (
          <p className="text-sm text-gray-500">Todavía no hay QR cargado.</p>
        )}
        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-100">
          {uploadingQr ? "Subiendo…" : "Cargar imagen QR"}
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            disabled={uploadingQr}
            onChange={handleQrUpload}
          />
        </label>
      </section>

      <div className="flex flex-wrap gap-3">
        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-medium text-white hover:bg-blue-800 disabled:opacity-60"
        >
          {saving ? "Guardando…" : "Guardar configuración"}
        </button>
        <button
          type="button"
          className="rounded-lg border border-blue-200 bg-white px-5 py-2.5 text-sm font-medium text-blue-800 hover:bg-blue-50"
          onClick={load}
        >
          Recargar
        </button>
      </div>
    </form>
  );
}
