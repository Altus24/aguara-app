import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";

import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";
import { WhatsAppFloat } from "@/components/landing/whatsapp-float";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/form";
import { getNavePaymentRequest, mapNaveStatus } from "@/lib/ecommerce/nave";
import { getOrderById, updateOrderStatus } from "@/lib/ecommerce/orders";

export const metadata: Metadata = {
  title: "Resultado de la compra",
  robots: { index: false, follow: false },
};

export const instant = false;

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

type SearchParams = Promise<{
  order?: string;
  status?: string;
  payment_id?: string;
  collection_status?: string;
}>;

function toneFromStatus(status: string): {
  title: string;
  body: string;
  tone: "ok" | "warn" | "bad";
} {
  if (status === "paid" || status === "success" || status === "approved") {
    return {
      title: "¡Pago aprobado!",
      body: "Gracias por tu compra. Vamos a preparar tu Identificador QR Pasador. Te contactamos con el seguimiento del envío o el retiro.",
      tone: "ok",
    };
  }
  if (
    status === "rejected" ||
    status === "cancelled" ||
    status === "failure" ||
    status === "null"
  ) {
    return {
      title: "El pago no se completó",
      body: "No se acreditó el pago. Podés intentar de nuevo o elegir otro medio de pago.",
      tone: "bad",
    };
  }
  return {
    title: "Pago en proceso",
    body: "Todavía no confirmamos el pago. Si ya pagaste, podés cerrar esta ventana: te avisamos cuando se acredite.",
    tone: "warn",
  };
}

async function ResultadoContent({ searchParams }: { searchParams: SearchParams }) {
  const params = await searchParams;
  const orderId = String(params.order || "").trim();
  const queryStatus = String(params.status || params.collection_status || "").toLowerCase();

  let orderStatus = queryStatus;
  let orderRef: string | null = orderId || null;
  let paymentRef: string | null = params.payment_id ? String(params.payment_id) : null;

  if (orderId && UUID_RE.test(orderId)) {
    try {
      const order = await getOrderById(orderId);
      if (order) {
        orderStatus = String(order.status || "").toLowerCase();
        orderRef = order.id;
        if (order.nave_payment_id) paymentRef = order.nave_payment_id;

        if (order.status === "pending" && order.nave_payment_id) {
          try {
            const pr = await getNavePaymentRequest(order.nave_payment_id);
            const mapped = mapNaveStatus(pr?.status);
            if (mapped && mapped !== "pending") {
              await updateOrderStatus(order.id, mapped);
              orderStatus = mapped;
            }
          } catch (naveErr) {
            console.error("[comprar/resultado] nave status:", naveErr);
          }
        }
      }
    } catch (err) {
      console.error("[comprar/resultado] order lookup:", err);
    }
  }

  const { title, body, tone } = toneFromStatus(orderStatus);

  const box =
    tone === "ok"
      ? "border-emerald-200 bg-emerald-50 text-emerald-950"
      : tone === "bad"
        ? "border-red-200 bg-red-50 text-red-950"
        : "border-amber-200 bg-amber-50 text-amber-950";

  return (
    <div className="mx-auto max-w-lg px-6 py-16 text-center">
      <div className={`rounded-2xl border px-6 py-8 ${box}`}>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-3 text-sm leading-7 opacity-90">{body}</p>
        {orderRef ? (
          <p className="mt-4 text-xs opacity-70">Pedido: {orderRef}</p>
        ) : null}
        {paymentRef ? (
          <p className="mt-1 text-xs opacity-70">Ref. pago: {paymentRef}</p>
        ) : null}
      </div>
      <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
        {tone === "bad" ? (
          <Link href="/comprar" className={primaryButtonClass}>
            Reintentar compra
          </Link>
        ) : (
          <Link href="/tutor/registro" className={primaryButtonClass}>
            Registrar mascota
          </Link>
        )}
        <Link href="/" className={secondaryButtonClass}>
          Volver al inicio
        </Link>
      </div>
    </div>
  );
}

export default function ComprarResultadoPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <LandingHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="mx-auto max-w-lg px-6 py-16 text-center text-sm text-stone-500">
              Cargando resultado…
            </div>
          }
        >
          <ResultadoContent searchParams={searchParams} />
        </Suspense>
      </main>
      <LandingFooter />
      <WhatsAppFloat />
    </div>
  );
}
