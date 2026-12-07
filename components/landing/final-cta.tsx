import Link from "next/link";

import { Reveal } from "@/components/landing/reveal";
import { primaryButtonClass } from "@/components/ui/form";

export function FinalCta() {
  return (
    <section id="empezar" className="scroll-mt-20 border-t border-stone-200/80">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <Reveal>
          <div className="overflow-hidden rounded-[2rem] bg-aguara-ink px-6 py-12 text-center text-white sm:px-12 sm:py-16">
            <h2 className="mx-auto max-w-2xl text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
              Conseguí el identificador Aguará
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-pretty text-sm leading-7 text-white/70 sm:text-base">
              Activá el perfil de tu mascota y quedate tranquilo. Desde $5.000 · pago único · sin
              cuotas.
            </p>
            <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Link href="/comprar" className={`${primaryButtonClass} landing-cta-primary`}>
                Comprar ahora
              </Link>
              <Link
                href="/registro?rol=tutor"
                className="landing-cta-secondary inline-flex h-11 items-center justify-center gap-2 rounded-full border border-white/30 bg-transparent px-5 text-sm font-medium text-white hover:border-white/55 hover:bg-white/10"
              >
                Ya tengo el QR · Registrarme
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
