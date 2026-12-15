import Image from "next/image";

import { Reveal } from "@/components/landing/reveal";

const benefits = [
  {
    src: "/landing/beneficio-seguridad.png",
    title: "Seguridad total",
    body: "Si se pierde, quien la encuentra abre el perfil y avisa al tutor al instante.",
  },
  {
    src: "/landing/beneficio-cuotas.png",
    title: "Sin cuotas mensuales",
    body: "Pagás el tag una vez. El perfil digital y el registro quedan sin abono recurrente.",
  },
  {
    src: "/landing/beneficio-ficha.png",
    title: "Ficha médica digital",
    body: "Vacunas, controles y tratamientos quedan en la historia clínica de la mascota.",
  },
  {
    src: "/landing/beneficio-confianza.png",
    title: "Confianza y control de datos",
    body: "Solo quien escanea ve la ficha de esa mascota. Vos autorizás a las clínicas que pueden ver la historia clínica completa.",
  },
] as const;

export function Benefits() {
  return (
    <section id="beneficios" className="scroll-mt-20 border-t border-stone-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <Reveal>
          <p className="text-sm font-medium text-aguara-orange">Beneficios principales</p>
          <h2 className="mt-3 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
            Beneficios clave
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-5 sm:grid-cols-2">
          {benefits.map((benefit, index) => (
            <Reveal key={benefit.title} delay={index * 80}>
              <article className="landing-card-lift flex h-full gap-4 overflow-visible rounded-2xl border border-stone-200/80 bg-aguara-paper p-6">
                <div className="grid size-28 shrink-0 place-items-center overflow-visible sm:size-32">
                  <Image
                    src={benefit.src}
                    alt=""
                    width={360}
                    height={360}
                    className="size-full object-contain"
                  />
                </div>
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
