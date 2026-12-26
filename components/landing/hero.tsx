import Link from "next/link";
import { Check } from "lucide-react";

import { PhonePreview } from "@/components/landing/phone-preview";
import { Reveal } from "@/components/landing/reveal";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/form";

const bullets = [
  "Contacto inmediato por WhatsApp",
  "Historial clínico y recordatorios en un solo lugar",
  "Pago único",
  "Desde $12.500 (valor promocional de lanzamiento)",
] as const;

export function Hero() {
  return (
    <section id="inicio" className="relative overflow-hidden scroll-mt-20">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(243,112,33,0.16),transparent_42%),radial-gradient(circle_at_bottom_left,rgba(244,228,208,0.7),transparent_45%)]"
      />
      <div className="relative mx-auto grid w-full max-w-[96rem] items-center gap-6 px-3 pb-14 pt-10 sm:px-4 lg:grid-cols-[minmax(0,28rem)_minmax(0,1.15fr)] lg:gap-3 lg:px-5 lg:pb-12 lg:pt-12">
        <div>
          <Reveal>
            <h1 className="max-w-xl text-balance text-4xl font-semibold tracking-tight text-aguara-ink sm:text-5xl sm:leading-[1.08]">
              La identificación y salud de tu mascota en un solo lugar
            </h1>
          </Reveal>
          <Reveal delay={90}>
            <p className="mt-5 max-w-lg text-pretty text-lg leading-8 text-stone-600">
              El identificador QR de Aguará + la app veterinaria. Si se pierde, quien la encuentra te
              contacta al instante. Registrás todo en minutos y no pagás cuotas mensuales.
            </p>
          </Reveal>
          <Reveal delay={160}>
            <ul className="mt-6 space-y-2.5">
              {bullets.map((item) => (
                <li key={item} className="flex items-start gap-2.5 text-sm text-stone-600 sm:text-[15px]">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-aguara-cream text-aguara-orange">
                    <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </Reveal>
          <Reveal delay={230}>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/comprar"
                className={`${primaryButtonClass} landing-cta-primary`}
              >
                Comprar identificador QR
              </Link>
             
            </div>
          </Reveal>
        </div>
        <Reveal delay={180} className="flex w-full justify-center lg:justify-end">
          <div className="landing-float w-[90%]">
            <PhonePreview />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
