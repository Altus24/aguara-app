"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ENTREGAS as DEFAULT_ENTREGAS,
  PAGOS as DEFAULT_PAGOS,
  TALLES as DEFAULT_TALLES,
  calcularTotales,
  etiquetaStockTalle,
  formatArs,
  PRECIO_IDENTIFICADOR_ARS,
  stockDisponibleTalle,
  talleTieneStock,
} from "@/lib/ecommerce/catalog";
import {
  catalogFromConfig,
  loadEcommerceConfig,
} from "@/lib/ecommerce/config";
import { primaryButtonClass } from "@/components/ui/form";

function OptionCard({
  selected,
  onSelect,
  title,
  description,
  icon,
  marker = "check",
  disabled = false,
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      disabled={disabled}
      className={`flex w-full items-center gap-3 rounded-2xl border px-4 py-3.5 text-left transition ${
        disabled
          ? "cursor-not-allowed border-stone-200 bg-stone-50 opacity-60"
          : selected
            ? "border-aguara-orange bg-aguara-orange/10 shadow-[0_8px_24px_-16px_rgba(243,112,33,0.9)]"
            : "border-stone-200 bg-white hover:border-stone-300"
      }`}
    >
      {icon ? <span className="shrink-0 text-aguara-orange">{icon}</span> : null}
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-aguara-ink">{title}</p>
        {description ? (
          <p className="mt-0.5 text-sm leading-5 text-stone-500">{description}</p>
        ) : null}
      </div>
      <span
        className={`grid size-6 shrink-0 place-items-center rounded-full border ${
          selected
            ? "border-aguara-orange bg-aguara-orange text-white"
            : "border-stone-300 bg-white text-transparent"
        }`}
        aria-hidden
      >
        {selected ? (
          marker === "radio" ? (
            <span className="size-2 rounded-full bg-white" />
          ) : (
            <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor">
              <path d="M7.7 13.3 4.4 10l-1.4 1.4 4.7 4.7 9-9-1.4-1.4z" />
            </svg>
          )
        ) : null}
      </span>
    </button>
  );
}

function StepTitle({ n, children }) {
  return (
    <div className="mb-3 flex items-center gap-2.5">
      <span className="grid size-7 place-items-center rounded-full bg-aguara-ink text-xs font-semibold text-white">
        {n}
      </span>
      {children ? (
        <h2 className="text-base font-semibold text-aguara-ink">{children}</h2>
      ) : null}
    </div>
  );
}

function CopyDatoRow({ label, value }) {
  const [copied, setCopied] = useState(false);

  if (!value) return null;

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-stone-200 bg-white px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
        <p className="truncate font-medium text-aguara-ink">{value}</p>
      </div>
      <button
        type="button"
        onClick={handleCopy}
        className="shrink-0 rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5 text-xs font-semibold text-aguara-ink transition hover:border-aguara-orange hover:bg-aguara-orange/10"
      >
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}

function PagoIcon({ id }) {
  if (id === "bank") {
    return (
      <svg viewBox="0 0 24 24" className="size-7" fill="currentColor" aria-hidden>
        <path d="M12 3 2 8v2h20V8L12 3zm-7 8v6H3v2h18v-2h-2v-6h-2v6h-3v-6h-2v6H7v-6H5z" />
      </svg>
    );
  }
  if (id === "cuotas") {
    return (
      <svg viewBox="0 0 24 24" className="size-7" fill="none" aria-hidden>
        <circle cx="8" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="14" cy="12" r="3.2" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="11" cy="8.2" r="3.2" stroke="currentColor" strokeWidth="1.7" />
        <path
          d="M16.2 6.2c1.6.4 2.9 1.5 3.5 3"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
        />
        <path
          d="M18.6 7.2 19.8 9.2 17.6 9.8"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  // Pago QR / Débito: QR + tarjeta
  return (
    <span className="relative inline-flex size-7 items-center justify-center" aria-hidden>
      <svg viewBox="0 0 24 24" className="absolute left-0 top-0 size-[1.05rem]" fill="currentColor">
        <path d="M3 3h7v7H3V3zm2 2v3h3V5H5zm9-2h7v7h-7V3zm2 2v3h3V5h-3zM3 14h7v7H3v-7zm2 2v3h3v-3H5zm11 0h2v2h-2v-2zm-3-2h2v2h-2v-2zm3 4h2v5h-2v-5zm3-4h2v2h-2v-2zm0 4h2v2h-2v-2zm-6 2h2v3h-2v-3z" />
      </svg>
      <svg
        viewBox="0 0 24 24"
        className="absolute bottom-0 right-0 size-[1.05rem]"
        fill="currentColor"
      >
        <path d="M3 6.5A2.5 2.5 0 0 1 5.5 4h13A2.5 2.5 0 0 1 21 6.5v11a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-11zM5 8h14v2H5V8zm0 5h6v2H5v-2z" />
      </svg>
    </span>
  );
}

/**
 * Flujo de compra: talle → entrega → pago → checkout Nave / QR.
 */
export default function ComprarFlow({ compact = false }) {
  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [talleId, setTalleId] = useState("S");
  const [entregaId, setEntregaId] = useState("retiro");
  const [pagoId, setPagoId] = useState("qr_debito");
  const [cantidad, setCantidad] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingCatalog(true);
      try {
        const cfg = await loadEcommerceConfig();
        if (cancelled) return;
        const cat = catalogFromConfig(cfg);
        setCatalog(cat);
        const firstAvailable = cat.TALLES.find((t) => talleTieneStock(t, 1)) || cat.TALLES[0];
        if (firstAvailable) setTalleId(firstAvailable.id);
        if (cat.ENTREGAS[0]) setEntregaId(cat.ENTREGAS[0].id);
        const preferredPago =
          cat.PAGOS.find((p) => p.id === "qr_debito") || cat.PAGOS[0];
        if (preferredPago) setPagoId(preferredPago.id);
      } catch {
        if (cancelled) return;
        setCatalog({
          TALLES: DEFAULT_TALLES,
          ENTREGAS: DEFAULT_ENTREGAS,
          PAGOS: DEFAULT_PAGOS,
          PRECIO_IDENTIFICADOR_ARS,
          pago_qr_url: "",
          transferencia: {},
        });
      } finally {
        if (!cancelled) setLoadingCatalog(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const talles = catalog?.TALLES?.length ? catalog.TALLES : DEFAULT_TALLES;
  const entregas = catalog?.ENTREGAS?.length ? catalog.ENTREGAS : DEFAULT_ENTREGAS;
  const pagos = catalog?.PAGOS?.length ? catalog.PAGOS : DEFAULT_PAGOS;
  const talleActual = talles.find((t) => t.id === talleId) || talles[0];
  const stockTalle = stockDisponibleTalle(talleActual);
  const maxCantidad = stockTalle == null ? 20 : Math.max(1, Math.min(20, stockTalle));
  const sinStock = !talleTieneStock(talleActual, 1);
  const cantidadValida = talleTieneStock(talleActual, cantidad);

  const totales = useMemo(
    () =>
      calcularTotales({
        talleId,
        entregaId,
        cantidad,
        catalog: catalog || undefined,
      }),
    [talleId, entregaId, cantidad, catalog],
  );

  const showPagoQr = Boolean(catalog?.pago_qr_url) && pagoId === "qr_debito";

  const showTransferenciaDatos =
    pagoId === "transferencia" &&
    Boolean(
      catalog?.transferencia?.alias ||
        catalog?.transferencia?.cbu ||
        catalog?.transferencia?.titular ||
        catalog?.transferencia?.banco,
    );

  async function handleContinuar() {
    if (sinStock || !cantidadValida) {
      setError(
        sinStock
          ? "Ese talle no tiene stock disponible."
          : `Solo hay ${stockTalle} identificador${stockTalle === 1 ? "" : "es"} disponible${stockTalle === 1 ? "" : "s"} en ese talle.`,
      );
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ecommerce/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ talleId, entregaId, pagoId, cantidad }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.checkoutUrl) {
        throw new Error(data.error || "No se pudo iniciar el pago.");
      }
      window.location.href = data.checkoutUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar el pago.");
      setBusy(false);
    }
  }

  if (loadingCatalog) {
    return <p className="text-sm text-stone-500">Cargando opciones de compra…</p>;
  }

  return (
    <div className={compact ? "space-y-7" : "space-y-8"}>
      {!compact ? (
        <h2 className="text-balance text-xl font-bold tracking-tight text-aguara-ink sm:text-2xl">
          Comprar tu Identificador QR Pasador
        </h2>
      ) : null}

      <div>
        <StepTitle n={1}>Selector de Talle</StepTitle>
        <div className="grid gap-2.5">
          {talles.map((t) => {
            const stockLabel = etiquetaStockTalle(t);
            const description = [t.descripcion, stockLabel].filter(Boolean).join(" · ");
            return (
              <OptionCard
                key={t.id}
                selected={talleId === t.id}
                onSelect={() => {
                  setTalleId(t.id);
                  const stock = stockDisponibleTalle(t);
                  if (stock != null && cantidad > stock) {
                    setCantidad(Math.max(1, stock));
                  }
                }}
                title={t.label}
                description={description}
                marker="check"
                disabled={!talleTieneStock(t, 1)}
              />
            );
          })}
        </div>
      </div>

      <div>
        <StepTitle n={2}>Opción de Entrega</StepTitle>
        <div className="grid gap-2.5">
          {entregas.map((e) => (
            <OptionCard
              key={e.id}
              selected={entregaId === e.id}
              onSelect={() => setEntregaId(e.id)}
              title={e.label}
              description={e.descripcion}
              marker="radio"
            />
          ))}
        </div>
      </div>

      <div>
        <StepTitle n={3} />
        <div className="grid gap-2.5 sm:grid-cols-3">
          {pagos.map((p) => (
            <OptionCard
              key={p.id}
              selected={pagoId === p.id}
              onSelect={() => setPagoId(p.id)}
              title={p.label}
              description={p.descripcion}
              icon={<PagoIcon id={p.icon} />}
              marker="radio"
            />
          ))}
        </div>

        {showPagoQr ? (
          <div className="mt-4 flex flex-col items-center gap-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-5">
            <p className="text-sm font-medium text-aguara-ink">Escaneá para pagar</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={catalog.pago_qr_url}
              alt="QR de pago"
              className="h-48 w-48 rounded-xl bg-white object-contain p-2 shadow-sm"
            />
          </div>
        ) : null}

        {showTransferenciaDatos ? (
          <div className="mt-4 space-y-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-4 text-sm">
            <p className="font-semibold text-aguara-ink">Datos para transferir</p>
            {catalog.transferencia.titular ? (
              <p className="text-stone-600">
                Titular:{" "}
                <span className="font-medium text-aguara-ink">
                  {catalog.transferencia.titular}
                </span>
              </p>
            ) : null}
            {catalog.transferencia.banco ? (
              <p className="text-stone-600">
                Banco:{" "}
                <span className="font-medium text-aguara-ink">
                  {catalog.transferencia.banco}
                </span>
              </p>
            ) : null}
            <div className="space-y-2">
              <CopyDatoRow label="Alias" value={catalog.transferencia.alias} />
              <CopyDatoRow label="CBU / CVU" value={catalog.transferencia.cbu} />
            </div>
          </div>
        ) : null}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-stone-200 bg-stone-50/80 px-4 py-4">
        <label className="text-sm text-stone-600">
          Cantidad
          <input
            type="number"
            min={1}
            max={maxCantidad}
            className="mt-1 block h-10 w-24 rounded-xl border border-stone-200 bg-white px-3 text-sm text-aguara-ink outline-none focus:border-aguara-orange focus:ring-4 focus:ring-aguara-orange/15"
            value={cantidad}
            disabled={sinStock}
            onChange={(e) => {
              const next = Number(e.target.value) || 1;
              setCantidad(Math.max(1, Math.min(maxCantidad, next)));
            }}
          />
          {stockTalle != null ? (
            <span className="mt-1 block text-xs text-stone-500">
              {sinStock
                ? "Sin stock en este talle"
                : `${stockTalle} disponible${stockTalle === 1 ? "" : "s"}`}
            </span>
          ) : null}
        </label>
        <div className="text-right text-sm text-stone-600">
          <p>
            Identificador{totales.cantidad > 1 ? ` × ${totales.cantidad}` : ""}:{" "}
            <span className="font-medium text-aguara-ink">{formatArs(totales.subtotal)}</span>
          </p>
          <p>
            Envío:{" "}
            <span className="font-medium text-aguara-ink">
              {totales.envio === 0 ? "Gratis" : formatArs(totales.envio)}
            </span>
          </p>
        </div>
      </div>

      {error ? (
        <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800" role="alert">
          {error}
        </p>
      ) : null}

      <button
        type="button"
        className={`${primaryButtonClass} flex h-auto w-full flex-col items-center justify-center gap-0.5 py-3.5 text-base uppercase tracking-wide`}
        disabled={busy || sinStock || !cantidadValida}
        onClick={handleContinuar}
      >
        <span>{busy ? "Redirigiendo al pago…" : "Continuar compra"}</span>
        {!busy ? (
          <span className="text-xs font-medium normal-case tracking-normal text-white/90">
            Total: {formatArs(totales.total)}
          </span>
        ) : null}
      </button>
    </div>
  );
}
