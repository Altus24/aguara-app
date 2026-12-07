import { Check } from "lucide-react";
import Link from "next/link";

import { Reveal } from "@/components/landing/reveal";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/form";

const tutorItems = [
  "Historial clínico completo",
  "Recordatorios de vacunas y desparasitación",
  "Turnos online en clínicas de la red",
  "App instalable en el celular",
  "Control total de qué se comparte",
] as const;

const clinicaItems = [
  "Turnos del día y lista de espera",
  "Historias clínicas vinculadas a tutores Aguará",
  "Recordatorios automáticos que llegan al tutor",
  "Menos papeles y más control",
  "Solicitud de permiso para ver la historia completa",
] as const;

function FeatureList({ items }: { items: readonly string[] }) {
  return (
    <ul className="mt-6 space-y-3">
      {items.map((item) => (
        <li key={item} className="flex gap-3 text-sm leading-6 text-stone-600">
          <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-aguara-cream text-aguara-orange">
            <Check className="size-3" strokeWidth={3} aria-hidden="true" />
          </span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

export function Audiences() {
  return (
    <section id="audiencias" className="scroll-mt-20 border-t border-stone-200/80">
      <div className="mx-auto grid max-w-6xl gap-8 px-6 py-20 sm:py-24 lg:grid-cols-2">
        <Reveal delay={0}>
          <article
            id="tutores"
            className="scroll-mt-20 rounded-3xl border border-stone-200/80 bg-white p-8 shadow-[0_18px_40px_-28px_rgba(26,19,17,0.35)] sm:p-10"
          >
            <p className="text-sm font-medium text-aguara-orange">Para tutores</p>
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-tight text-aguara-ink sm:text-3xl">
              Todo en un solo lugar
            </h2>
            <FeatureList items={tutorItems} />
            <Link
              href="/registro?rol=tutor"
              className={`${primaryButtonClass} landing-cta-primary mt-8`}
            >
              Soy tutor · Crear mi cuenta
            </Link>
          </article>
        </Reveal>

        <Reveal delay={120}>
          <article
            id="clinicas"
            className="scroll-mt-20 rounded-3xl border border-aguara-orange/20 bg-gradient-to-br from-aguara-cream/50 via-aguara-paper to-white p-8 ring-1 ring-aguara-orange/15 sm:p-10"
          >
            <p className="text-sm font-medium text-aguara-orange">Para clínicas</p>
            <h2 className="mt-3 text-balance text-2xl font-semibold tracking-tight text-aguara-ink sm:text-3xl">
              Agenda, pacientes e historias clínicas en un solo panel
            </h2>
            <FeatureList items={clinicaItems} />
            <Link
              href="/registro?rol=clinica"
              className={`${secondaryButtonClass} landing-cta-secondary mt-8`}
            >
              Registrar mi clínica
            </Link>
          </article>
        </Reveal>
      </div>
    </section>
  );
}
