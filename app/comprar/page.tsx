import Link from "next/link";

import ComprarFlow from "@/components/ecommerce/ComprarFlow";
import { LandingFooter } from "@/components/landing/footer";
import { LandingHeader } from "@/components/landing/header";
import { WhatsAppFloat } from "@/components/landing/whatsapp-float";
import { JsonLd } from "@/components/seo/JsonLd";
import { formatArs, PRECIO_IDENTIFICADOR_ARS } from "@/lib/ecommerce/catalog";
import { buildPageMetadata, productJsonLd } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Comprar identificador QR para mascotas",
  description:
    "Comprá online el Identificador QR Pasador Aguará para el collar de tu perro o gato. Elegí talle, entrega en Mendoza y pagá con Mercado Pago. Sin cuotas mensuales.",
  path: "/comprar",
  keywords: [
    "comprar identificador QR mascota",
    "collar QR perro",
    "pasador QR gato",
    "chapita QR Mendoza",
  ],
});

export default function ComprarPage() {
  return (
    <div className="flex flex-1 flex-col">
      <JsonLd data={productJsonLd(PRECIO_IDENTIFICADOR_ARS)} />
      <LandingHeader />
      <main className="flex-1 bg-[radial-gradient(circle_at_top,rgba(243,112,33,0.1),transparent_40%),linear-gradient(180deg,#fffaf5,transparent_28%)]">
        <div className="mx-auto max-w-3xl px-6 py-12 sm:py-16">
          <p className="text-sm font-medium text-aguara-orange">Ecommerce Aguará</p>
          <h1 className="mt-2 text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
            Comprar identificador QR para tu mascota
          </h1>
          <p className="mt-3 max-w-xl text-pretty text-sm leading-7 text-stone-600 sm:text-base">
            Pasador de collar con QR. Activás el perfil digital al escanearlo y quien la encuentre
            te contacta al toque. Desde {formatArs(PRECIO_IDENTIFICADOR_ARS)}. Envío a domicilio o
            retiro en comercios adheridos.
          </p>

          <div className="mt-8 rounded-[1.75rem] border border-stone-200 bg-white p-5 shadow-[0_24px_60px_-40px_rgba(28,25,23,0.5)] sm:p-8">
            <ComprarFlow />
          </div>

          <p className="mt-6 text-center text-sm text-stone-500">
            ¿Ya tenés el identificador?{" "}
            <Link
              href="/registro?rol=tutor"
              className="font-medium text-aguara-orange hover:underline"
            >
              Registrate como tutor
            </Link>
          </p>
        </div>
      </main>
      <LandingFooter />
      <WhatsAppFloat />
    </div>
  );
}
