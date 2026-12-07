import Link from "next/link";
import { Link2, QrCode, Smartphone, UserRound } from "lucide-react";

import { MarketingShell } from "@/components/landing/marketing-shell";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/form";
import { buildPageMetadata } from "@/lib/seo";

export const metadata = buildPageMetadata({
  title: "Cómo funciona el identificador QR para mascotas",
  description:
    "Paso a paso: escaneá el QR del collar, registrá tutor y mascota, y dejá listo el perfil digital para que te contacten si se pierde.",
  path: "/como-funciona",
  keywords: [
    "cómo funciona QR mascota",
    "registrar mascota QR",
    "perfil digital collar",
  ],
});

const steps = [
  {
    icon: QrCode,
    title: "Escaneá el QR del collar",
    body: "Con la cámara del celular abrís el identificador Aguará. Si está libre, aparece el formulario de registro. Si ya está vinculado, se muestra el perfil de esa mascota.",
  },
  {
    icon: UserRound,
    title: "Registrá al tutor una sola vez",
    body: "Cargás nombre, email y teléfono. Esos datos quedan asociados a tu cuenta de tutor y se reutilizan cuando sumás otra mascota.",
  },
  {
    icon: Link2,
    title: "Vinculá cada mascota a su QR",
    body: "Cada Identificador QR Pasador guarda una mascota. Podés tener varias mascotas bajo el mismo tutor, cada una con su propio código.",
  },
  {
    icon: Smartphone,
    title: "Perfil listo para el rescate",
    body: "Quien escanea ve la ficha de esa mascota y el contacto que configuraste, sin listar al resto de tus animales.",
  },
];

export default function ComoFuncionaPage() {
  return (
    <MarketingShell>
      <section className="border-b border-stone-200/80 bg-[radial-gradient(circle_at_top,rgba(243,112,33,0.12),transparent_42%)]">
        <div className="mx-auto max-w-3xl px-6 py-14 sm:py-20">
          <p className="text-sm font-medium text-aguara-orange">Guía rápida</p>
          <h1 className="mt-3 text-balance text-4xl font-semibold tracking-tight text-aguara-ink sm:text-5xl">
            Cómo funciona Aguará
          </h1>
          <p className="mt-5 text-pretty text-lg leading-8 text-stone-600">
            El Identificador QR convierte el collar en un enlace vivo al perfil de tu mascota.
            Sin apps obligatorias para quien la encuentra: solo escanear y contactarte.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/comprar" className={primaryButtonClass}>
              Comprar identificador QR
            </Link>
            <Link href="/faq" className={secondaryButtonClass}>
              Ver preguntas frecuentes
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-16 sm:py-20">
        <div className="grid gap-5 sm:grid-cols-2">
          {steps.map((step, index) => (
            <article
              key={step.title}
              className="rounded-2xl border border-stone-200/80 bg-white p-6 shadow-[0_18px_40px_-28px_rgba(26,19,17,0.35)]"
            >
              <div className="flex items-center justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-aguara-cream text-aguara-orange">
                  <step.icon className="size-5" aria-hidden="true" />
                </span>
                <span className="text-sm font-medium text-stone-400">0{index + 1}</span>
              </div>
              <h2 className="mt-5 text-xl font-semibold tracking-tight text-aguara-ink">
                {step.title}
              </h2>
              <p className="mt-2 text-sm leading-6 text-stone-600">{step.body}</p>
            </article>
          ))}
        </div>

        <div className="mt-14 rounded-2xl border border-stone-200 bg-aguara-mist p-6 sm:p-8">
          <h2 className="text-2xl font-semibold tracking-tight text-aguara-ink">
            ¿Ya tenés el QR o querés comprarlo?
          </h2>
          <p className="mt-3 max-w-2xl text-sm leading-6 text-stone-600">
            Si el pasador ya está en el collar, registrá tutor y mascota gratis. Si todavía no lo
            tenés, compralo online con envío o retiro en comercios adheridos.
          </p>
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <Link href="/registro?rol=tutor" className={primaryButtonClass}>
              Registrar mascota gratis
            </Link>
            <Link href="/blog" className={secondaryButtonClass}>
              Leer el blog
            </Link>
          </div>
        </div>
      </section>
    </MarketingShell>
  );
}
