import { ClipboardPlus, Droplets, MessageCircle, Wallet } from "lucide-react";

import { Reveal } from "@/components/landing/reveal";

const benefits = [
  {
    icon: MessageCircle,
    title: "Recuperación rápida",
    body: "Contacto inmediato por WhatsApp o llamada + posibilidad de compartir ubicación.",
  },
  {
    icon: Wallet,
    title: "Sin cuotas mensuales",
    body: "Pagás el QR una vez. El perfil y la app quedan gratis para siempre.",
  },
  {
    icon: Droplets,
    title: "Resistente al agua",
    body: "Aguanta paseos, lluvia y baños. No se borra ni se rompe.",
  },
  {
    icon: ClipboardPlus,
    title: "Ficha médica siempre a mano",
    body: "Vacunas, tratamientos y recordatorios en un solo lugar (vos y tu veterinario).",
  },
] as const;

export function Benefits() {
  return (
    <section id="beneficios" className="scroll-mt-20 border-t border-stone-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <Reveal>
          <p className="text-sm font-medium text-aguara-orange">Beneficios principales</p>
          <h2 className="mt-3 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
            Todo lo que necesitás para cuidarla (y recuperarla)
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {benefits.map((benefit, index) => (
            <Reveal key={benefit.title} delay={index * 80}>
              <article className="landing-card-lift flex h-full gap-4 rounded-2xl border border-stone-200/80 bg-aguara-paper p-6">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-aguara-orange ring-1 ring-stone-200">
                  <benefit.icon className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold tracking-tight text-aguara-ink">
                    {benefit.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-stone-600">{benefit.body}</p>
                </div>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
