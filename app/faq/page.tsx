import Link from "next/link";

import { MarketingShell } from "@/components/landing/marketing-shell";
import { JsonLd } from "@/components/seo/JsonLd";
import { primaryButtonClass } from "@/components/ui/form";
import { FAQ_ITEMS } from "@/lib/faq/content";
import { buildPageMetadata, faqPageJsonLd } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Preguntas frecuentes sobre el identificador QR",
  description:
    "Respondemos dudas sobre el Identificador QR Aguará: registro, cuotas, compra, talles, clínicas y qué ve quien encuentra a tu mascota.",
  path: "/faq",
  keywords: [
    "FAQ identificador QR mascota",
    "preguntas chapita QR",
    "Aguará ayuda",
  ],
});

export default function FaqPage() {
  return (
    <MarketingShell>
      <JsonLd data={faqPageJsonLd(FAQ_ITEMS)} />
      <section className="border-b border-stone-200/80 bg-[radial-gradient(circle_at_top,rgba(243,112,33,0.12),transparent_42%)]">
        <div className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
          <p className="text-sm font-medium text-aguara-orange">Ayuda</p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-aguara-ink sm:text-5xl">
            Preguntas frecuentes
          </h1>
          <p className="mt-5 text-pretty text-lg leading-8 text-stone-600">
            Todo lo esencial sobre el identificador QR para mascotas, el registro del tutor y la
            compra online.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-14 sm:py-16">
        <div className="space-y-4">
          {FAQ_ITEMS.map((item) => (
            <details
              key={item.question}
              className="group rounded-2xl border border-stone-200/80 bg-white p-5 open:shadow-[0_18px_40px_-28px_rgba(26,19,17,0.35)]"
            >
              <summary className="cursor-pointer list-none text-base font-semibold tracking-tight text-aguara-ink marker:content-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-start justify-between gap-4">
                  {item.question}
                  <span className="mt-0.5 text-aguara-orange transition group-open:rotate-45">+</span>
                </span>
              </summary>
              <p className="mt-3 text-sm leading-7 text-stone-600">{item.answer}</p>
            </details>
          ))}
        </div>

        <div className="mt-12 rounded-2xl border border-stone-200 bg-aguara-mist p-6">
          <h2 className="text-xl font-semibold text-aguara-ink">¿Listo para empezar?</h2>
          <p className="mt-2 text-sm leading-6 text-stone-600">
            Comprá el identificador o mirá el paso a paso completo.
          </p>
          <div className="mt-5 flex flex-col gap-3 sm:flex-row">
            <Link href="/comprar" className={primaryButtonClass}>
              Comprar identificador QR
            </Link>
            <Link
              href="/como-funciona"
              className="inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-medium text-aguara-orange hover:text-aguara-orange-deep"
            >
              Cómo funciona
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
