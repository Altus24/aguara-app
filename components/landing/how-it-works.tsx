import Image from "next/image";

import { Reveal } from "@/components/landing/reveal";

const steps = [
  {
    src: "/landing/how-01-scan.png",
    title: "Escaneá el QR",
    body: "El collar abre el identificador en Aguará. Si está libre, aparece el formulario de registro.",
  },
  {
    src: "/landing/how-02-tutor.png",
    title: "Registrá al tutor",
    body: "Cargás nombre, email y teléfono una sola vez. Si ya existe, lo buscás y lo reutilizás.",
  },
  {
    src: "/landing/how-03-link.png",
    title: "Vinculá la mascota",
    body: "Cada identificador guarda una mascota. Varias pueden quedar linkeadas al mismo tutor.",
  },
  {
    src: "/landing/how-04-perfil.png",
    title: "Perfil listo",
    body: "Quien escanea ve la ficha de esa mascota y el contacto del tutor, sin listar las otras.",
    imageClassName: "size-[92%] object-contain",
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
                <div className="grid size-[148px] place-items-center overflow-hidden rounded-full bg-aguara-cream sm:size-[168px]">
                  <Image
                    src={step.src}
                    alt=""
                    width={400}
                    height={400}
                    className={"imageClassName" in step ? step.imageClassName : "size-[78%] object-contain"}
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
