import Image from "next/image";

import { Reveal } from "@/components/landing/reveal";

const benefits = [
  {
    src: "/landing/beneficio-seguridad-v2.png",
    title: "Seguridad para tu mascota",
    body: "Si se pierde, quien la encuentra abre el perfil y avisa al tutor al instante.",
  },
  {
    src: "/landing/beneficio-cuotas-v2.png",
    title: "Sin cuotas mensuales",
    body: "Comprás el identificador QR una vez, y el perfil digital e historial clínico de tu mascota es gratuito de por vida.",
  },
  {
    src: "/landing/beneficio-ficha-v2.png",
    title: "Ficha médica digital",
    body: "Vacunas, controles y tratamientos quedan en la historia clínica de la mascota.",
  },
  {
    src: "/landing/beneficio-datos-v2.png",
    title: "Control de datos",
    body: "Quien escanea el identificador QR de tu mascota solo ve información básica y los datos de contacto. Su historia clínica es privada para vos y su clínica de cabecera.",
  },
] as const;

export function Benefits() {
  return (
    <section id="beneficios" className="scroll-mt-20 border-t border-stone-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <Reveal>
          <p className="text-sm font-medium text-aguara-orange">Beneficios para el tutor</p>
          <h2 className="mt-3 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
            Beneficios para el tutor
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
