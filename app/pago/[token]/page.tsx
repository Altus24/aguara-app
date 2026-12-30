import type { Metadata } from "next";
import { Suspense } from "react";

import PagoPublicoPage from "@/components/pagos/PagoPublicoPage";
import { NOINDEX_ROBOTS } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Pago",
  robots: NOINDEX_ROBOTS,
};

async function PagoPublicoContent({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <PagoPublicoPage token={token} />;
}

export default function PagoPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
          Cargando pago…
        </div>
      }
    >
      <PagoPublicoContent params={params} />
    </Suspense>
  );
}
