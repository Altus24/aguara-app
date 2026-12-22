import Image from "next/image";

import { Reveal } from "@/components/landing/reveal";

const steps = [
  {
    src: "/landing/how-step-01-centro.png",
    title: "Escaneá el QR",
    body: "Escaneás el identificador para acceder al registro en el sistema Aguará App.",
  },
  {
    src: "/landing/how-step-02-borde.png",
    title: "Registro del tutor",
    body: "Subís tus datos, para que te contacten cuando tu mascota se pierde o para sacar turnos en las clínicas adheridas.",
  },
  {
    src: "/landing/how-step-03-centro.png",
    title: "Vinculá la mascota",
    body: "Cargá los datos de tu mascota con foto, edad, temperamento, enfermedades.",
  },
  {
    src: "/landing/how-step-04-borde.png",
    title: "Perfil listo",
    body: "Quien escanea el QR te va a poder enviar la ubicación y contactarte al instante. Además de ver los datos básicos más importantes de tu mascota.",
  },
] as const;

export function HowItWorks() {
  return (
    <section id="como-funciona" className="scroll-mt-20 border-t border-stone-200/80">
      <div className="mx-auto max-w-6xl px-6 py-20 sm:py-24">
        <Reveal>
          <p className="text-sm font-medium text-aguara-orange">Cómo funciona</p>
          <h2 className="mt-3 max-w-2xl text-balance text-3xl font-semibold tracking-tight text-aguara-ink sm:text-4xl">
            Del QR a la tranquilidad en 4 pasos
          </h2>
        </Reveal>
        <div className="mt-12 grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => (
            <Reveal key={step.title} delay={index * 90}>
              <article className="flex h-full flex-col items-center text-center">
                <div className="relative size-[148px] overflow-hidden rounded-full sm:size-[168px]">
                  <Image
                    src={step.src}
                    alt=""
                    width={400}
                    height={400}
                    className="size-full object-contain"
                  />
                </div>
                <h3 className="mt-4 text-lg font-semibold tracking-tight text-aguara-ink">
                  <span className="text-stone-400">0{index + 1}</span>
                  <span className="mx-2 text-stone-300">|</span>
                  {step.title}
                </h3>
                <p className="mt-2 max-w-[18rem] text-sm leading-6 text-stone-600">{step.body}</p>
              </article>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
