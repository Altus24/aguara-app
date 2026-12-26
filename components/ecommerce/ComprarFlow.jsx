"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import EnvioDireccionModal from "@/components/ecommerce/EnvioDireccionModal";
import { useTutorAuth } from "@/context/TutorAuthContext";
import {
  CANTIDAD_MAX_POR_TALLE,
  ENTREGAS as DEFAULT_ENTREGAS,
  PAGOS as DEFAULT_PAGOS,
  TALLES as DEFAULT_TALLES,
  calcularTotales,
  detalleVisualTalle,
  etiquetaItemsPedido,
  etiquetaStockTalle,
  formatArs,
  imagenTalle,
  normalizarItemsPedido,
  PRECIO_IDENTIFICADOR_ARS,
  stockDisponibleTalle,
  talleTieneStock,
} from "@/lib/ecommerce/catalog";
import {
  catalogFromConfig,
  loadEcommerceConfig,
} from "@/lib/ecommerce/config";
import {
  direccionEnvioCompleta,
  emptyDireccionEnvio,
  etiquetaDireccionEnvio,
  mensajePedidoEnvioWhatsApp,
} from "@/lib/ecommerce/direccionEnvio";
import { whatsappHref } from "@/lib/ecommerce/whatsapp";
import { requestConfirm } from "@/lib/confirmBus";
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

function StepTitle({ n, children, subtitle }) {
  return (
    <div className="mb-4">
      <div className="flex items-center gap-2.5">
        <span className="grid size-7 place-items-center rounded-full bg-aguara-ink text-xs font-semibold text-white">
          {n}
        </span>
        {children ? (
          <h2 className="text-base font-semibold text-aguara-ink sm:text-lg">{children}</h2>
        ) : null}
      </div>
      {subtitle ? (
        <p className="mt-1 pl-[2.375rem] text-sm text-stone-500">{subtitle}</p>
      ) : null}
    </div>
  );
}

function tagTalleClass(talleId) {
  const id = String(talleId || "").toUpperCase();
  if (id === "M" || id === "XL") {
    return "bg-orange-50 text-aguara-orange";
  }
  return "bg-emerald-50 text-emerald-700";
}

function TalleCard({
  talle,
  selected,
  cantidad,
  onCantidad,
}) {
  const stock = stockDisponibleTalle(talle);
  const sinStock = !talleTieneStock(talle, 1);
  const maxCantidad = stock == null
    ? CANTIDAD_MAX_POR_TALLE
    : Math.max(1, Math.min(CANTIDAD_MAX_POR_TALLE, stock));
  const detalle = detalleVisualTalle(talle);
  const stockLabel = etiquetaStockTalle(talle);
  const stockBajo = stock != null && stock > 0 && stock <= 5;
  const imagen = imagenTalle(talle.id);
  const qty = Math.max(0, Number(cantidad) || 0);

  function cambiarCantidad(next) {
    if (sinStock) return;
    onCantidad(Math.max(0, Math.min(maxCantidad, next)));
  }

  return (
    <div
      role="checkbox"
      aria-checked={selected}
      aria-disabled={sinStock}
      tabIndex={sinStock ? -1 : 0}
      onClick={() => {
        if (sinStock) return;
        if (qty <= 0) cambiarCantidad(1);
      }}
      onKeyDown={(e) => {
        if (sinStock) return;
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (qty <= 0) cambiarCantidad(1);
        }
      }}
      className={`flex flex-col rounded-2xl border p-3.5 text-left transition sm:p-4 ${
        sinStock
          ? "cursor-not-allowed border-stone-200 bg-stone-50 opacity-60"
          : selected
            ? "cursor-pointer border-aguara-orange bg-[#fff6ef] shadow-[0_10px_28px_-18px_rgba(243,112,33,0.95)]"
            : "cursor-pointer border-stone-200 bg-white hover:border-stone-300"
      }`}
    >
      <div className="grid grid-cols-[6.75rem_minmax(0,1fr)] gap-3 sm:grid-cols-[8.25rem_minmax(0,1fr)] sm:gap-4">
        <div className="relative aspect-square overflow-hidden rounded-xl bg-[#ece2d6]">
          {imagen ? (
            <Image
              src={imagen}
              alt={`Identificador ${talle.label}`}
              fill
              sizes="132px"
              className="object-contain p-1.5"
            />
          ) : (
            <div className="grid h-full place-items-center px-2 text-center text-xs text-stone-500">
              {talle.label}
            </div>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2">
            <p className="text-base font-semibold text-aguara-ink sm:text-lg">{talle.label}</p>
            <span
              className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${
                selected
                  ? "border-aguara-orange bg-aguara-orange text-white"
                  : "border-stone-300 bg-white text-transparent"
              }`}
              aria-hidden
            >
              {selected ? (
                <svg viewBox="0 0 20 20" className="size-3.5" fill="currentColor">
                  <path d="M7.7 13.3 4.4 10l-1.4 1.4 4.7 4.7 9-9-1.4-1.4z" />
                </svg>
              ) : null}
            </span>
          </div>

          {detalle.tag ? (
            <span
              className={`mt-1.5 inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${tagTalleClass(talle.id)}`}
            >
              {detalle.tag}
            </span>
          ) : null}

          {stockLabel ? (
            <p
              className={`mt-1.5 text-sm font-medium ${
                sinStock ? "text-red-600" : stockBajo ? "text-red-500" : "text-aguara-orange"
              }`}
            >
              {stockLabel}
            </p>
          ) : null}

          <dl className="mt-2 space-y-0.5 text-xs leading-5 text-stone-500 sm:text-[13px]">
            {detalle.para ? (
              <div>
                <dt className="inline">Para: </dt>
                <dd className="inline text-stone-600">{detalle.para}</dd>
              </div>
            ) : null}
            {detalle.collar ? (
              <div>
                <dt className="inline">Collar: </dt>
                <dd className="inline text-stone-600">{detalle.collar}</dd>
              </div>
            ) : null}
            {detalle.peso ? (
              <div>
                <dt className="inline">Peso: </dt>
                <dd className="inline text-stone-600">{detalle.peso}</dd>
              </div>
            ) : null}
            {!detalle.para && !detalle.collar && !detalle.peso && detalle.raw ? (
              <p>{detalle.raw}</p>
            ) : null}
          </dl>
        </div>
      </div>

      <div className="mt-3 flex items-center justify-end gap-2">
        <span className="text-sm text-stone-500">Cantidad:</span>
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-stone-200 bg-white">
          <button
            type="button"
            className="grid size-8 place-items-center text-stone-600 transition hover:bg-stone-50 disabled:opacity-40"
            disabled={sinStock || qty <= 0}
            aria-label={`Bajar cantidad de ${talle.label}`}
            onClick={(e) => {
              e.stopPropagation();
              cambiarCantidad(qty - 1);
            }}
          >
            −
          </button>
          <span className="min-w-7 px-1 text-center text-sm font-medium tabular-nums text-aguara-ink">
            {qty}
          </span>
          <button
            type="button"
            className="grid size-8 place-items-center text-stone-600 transition hover:bg-stone-50 disabled:opacity-40"
            disabled={sinStock || qty >= maxCantidad}
            aria-label={`Subir cantidad de ${talle.label}`}
            onClick={(e) => {
              e.stopPropagation();
              cambiarCantidad(qty + 1);
            }}
          >
            +
          </button>
        </div>
      </div>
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
  const router = useRouter();
  const { tutor } = useTutorAuth();
  const [catalog, setCatalog] = useState(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [cantidades, setCantidades] = useState({ S: 1 });
  const [entregaId, setEntregaId] = useState("retiro");
  const [pagoId, setPagoId] = useState("qr_debito");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [direccionEnvio, setDireccionEnvio] = useState(() => emptyDireccionEnvio());
  const [modalDireccionOpen, setModalDireccionOpen] = useState(false);
  const [entregaPreviaId, setEntregaPreviaId] = useState("retiro");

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
        if (firstAvailable) setCantidades({ [firstAvailable.id]: 1 });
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
  const itemsPedido = useMemo(
    () =>
      normalizarItemsPedido({
        items: talles.map((t) => ({ talleId: t.id, cantidad: cantidades[t.id] || 0 })),
        catalog: catalog || { TALLES: talles },
      }),
    [talles, cantidades, catalog],
  );
  const hayPedido = itemsPedido.length > 0;
  const stockPedidoOk = itemsPedido.every((item) => talleTieneStock(item.talle, item.cantidad));

  const totales = useMemo(
    () =>
      calcularTotales({
        items: itemsPedido,
        entregaId,
        catalog: catalog || undefined,
      }),
    [itemsPedido, entregaId, catalog],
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

  const pagoActual = pagos.find((p) => p.id === pagoId) || pagos[0];
  const direccionLista = direccionEnvioCompleta(direccionEnvio);

  const direccionInicial = useMemo(() => {
    if (direccionLista) return direccionEnvio;
    const nombreCompleto = String(tutor?.nombre_completo || "").trim();
    const partes = nombreCompleto.split(/\s+/).filter(Boolean);
    return {
      ...emptyDireccionEnvio(),
      ...direccionEnvio,
      nombre: direccionEnvio.nombre || partes[0] || "",
      apellidos: direccionEnvio.apellidos || partes.slice(1).join(" "),
      telefono: direccionEnvio.telefono || String(tutor?.telefono || "").trim(),
      direccion: direccionEnvio.direccion || String(tutor?.direccion || "").trim(),
    };
  }, [direccionEnvio, direccionLista, tutor]);

  function seleccionarEntrega(id) {
    if (id === "envio") {
      if (entregaId !== "envio") setEntregaPreviaId(entregaId);
      setEntregaId("envio");
      setError("");
      setModalDireccionOpen(true);
      return;
    }
    setEntregaId(id);
    setError("");
  }

  function cancelarDireccion() {
    setModalDireccionOpen(false);
    if (!direccionEnvioCompleta(direccionEnvio)) {
      setEntregaId(entregaPreviaId || "retiro");
    }
  }

  function guardarDireccion(next) {
    setDireccionEnvio(next);
    setEntregaId("envio");
    setModalDireccionOpen(false);
    setError("");
  }

  async function preguntarRegistroTutor() {
    if (tutor?.id) return;
    const quiereRegistrarse = await requestConfirm({
      title: "Registrar tutor",
      message:
        "El pedido se abrió en WhatsApp. ¿Querés registrar tu perfil de tutor ahora?",
      confirmLabel: "Sí, registrarme",
      cancelLabel: "Ahora no",
    });
    if (quiereRegistrarse) {
      router.push("/registro?rol=tutor");
    }
  }

  async function handleContinuar() {
    if (!hayPedido) {
      setError("Elegí al menos un talle.");
      return;
    }
    if (!stockPedidoOk) {
      const faltante = itemsPedido.find((item) => !talleTieneStock(item.talle, item.cantidad));
      const stock = stockDisponibleTalle(faltante?.talle);
      setError(
        stock == null
          ? "Revisá el stock de los talles elegidos."
          : `Solo hay ${stock} identificador${stock === 1 ? "" : "es"} disponible${stock === 1 ? "" : "s"} en ${faltante?.talle?.label || "ese talle"}.`,
      );
      return;
    }

    if (entregaId === "envio") {
      if (!direccionLista) {
        setError("Completá la dirección de envío para continuar.");
        setModalDireccionOpen(true);
        return;
      }
      setBusy(true);
      setError("");
      try {
        const mensaje = mensajePedidoEnvioWhatsApp({
          items: itemsPedido,
          cantidad: totales.cantidad,
          entrega: totales.entrega,
          pago: pagoActual,
          totales,
          direccion: direccionEnvio,
        });
        const href = whatsappHref(mensaje);
        const win = window.open(href, "_blank", "noopener,noreferrer");
        if (!win) {
          window.location.href = href;
          return;
        }
        await preguntarRegistroTutor();
      } catch (err) {
        setError(err instanceof Error ? err.message : "No se pudo abrir WhatsApp.");
      } finally {
        setBusy(false);
      }
      return;
    }

    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/ecommerce/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: itemsPedido.map((item) => ({
            talleId: item.talleId,
            cantidad: item.cantidad,
          })),
          entregaId,
          pagoId,
        }),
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
        <StepTitle n={1} subtitle="Podés elegir más de un talle y la cantidad de cada uno">
          Selector de Talle
        </StepTitle>
        <div
          className="grid gap-3 sm:grid-cols-2"
          role="group"
          aria-label="Selector de talle"
        >
          {talles.map((t) => {
            const qty = cantidades[t.id] || 0;
            return (
              <TalleCard
                key={t.id}
                talle={t}
                selected={qty > 0}
                cantidad={qty}
                onCantidad={(next) => {
                  setCantidades((prev) => ({ ...prev, [t.id]: next }));
                  setError("");
                }}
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
              onSelect={() => seleccionarEntrega(e.id)}
              title={e.label}
              description={e.descripcion}
              marker="radio"
            />
          ))}
        </div>
        {entregaId === "envio" && direccionLista ? (
          <div className="mt-3 rounded-2xl border border-stone-200 bg-stone-50 px-4 py-3 text-sm">
            <p className="font-medium text-aguara-ink">Dirección de envío</p>
            <p className="mt-1 text-stone-600">{etiquetaDireccionEnvio(direccionEnvio)}</p>
            <button
              type="button"
              className="mt-2 text-sm font-medium text-aguara-orange hover:underline"
              onClick={() => setModalDireccionOpen(true)}
            >
              Editar dirección
            </button>
          </div>
        ) : null}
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
        <p className="text-sm text-stone-600">
          {hayPedido ? etiquetaItemsPedido(itemsPedido) : "Elegí al menos un talle"}
          {totales.cantidad > 0 ? (
            <span className="mt-1 block text-xs text-stone-500">
              {totales.cantidad} identificador{totales.cantidad === 1 ? "" : "es"}
            </span>
          ) : null}
        </p>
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
        disabled={busy || !hayPedido || !stockPedidoOk}
        onClick={handleContinuar}
      >
        <span>
          {busy
            ? entregaId === "envio"
              ? "Abriendo WhatsApp…"
              : "Redirigiendo al pago…"
            : entregaId === "envio"
              ? "Enviar pedido por WhatsApp"
              : "Continuar compra"}
        </span>
        {!busy ? (
          <span className="text-xs font-medium normal-case tracking-normal text-white/90">
            Total: {formatArs(totales.total)}
          </span>
        ) : null}
      </button>

      <EnvioDireccionModal
        open={modalDireccionOpen}
        initialValue={direccionInicial}
        onCancel={cancelarDireccion}
        onSave={guardarDireccion}
      />
    </div>
  );
}
