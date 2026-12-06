"use client";

import Image from "next/image";
import Link from "next/link";

/**
 * Shell compartido login/registro — estética panel v3 / inventario.
 */
export default function AuthShell({
  rol = "tutor",
  onRolChange,
  maxWidthClass = "max-w-md",
  children,
  footer,
}) {
  const isTutor = rol !== "clinica";

  return (
    <section className={`mx-auto w-full ${maxWidthClass} px-4 py-10 sm:py-12`}>
      <div className="flex flex-col items-center text-center">
        <div className="grid size-16 place-items-center rounded-xl border border-orange-100 bg-[#fff4eb] shadow-sm sm:size-[72px]">
          <Image
            src="/logo.png"
            alt=""
            width={56}
            height={56}
            className="size-12 object-contain sm:size-14"
            priority
          />
        </div>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
          Aguará
        </h1>
        <p className="mt-1 text-sm text-slate-500">Identificación y salud de tu mascota</p>
      </div>

      <div
        className="mt-6 grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm"
        role="tablist"
        aria-label="Tipo de ingreso"
      >
        <button
          type="button"
          role="tab"
          aria-selected={isTutor}
          className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${
            isTutor
              ? "bg-[#fff4eb] text-[#f37021] shadow-sm"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
          onClick={() => onRolChange?.("tutor")}
        >
          Ingreso Tutores
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={!isTutor}
          className={`rounded-lg px-3 py-2.5 text-sm font-medium transition ${
            !isTutor
              ? "bg-[#fff4eb] text-[#f37021] shadow-sm"
              : "text-slate-500 hover:bg-slate-50 hover:text-slate-800"
          }`}
          onClick={() => onRolChange?.("clinica")}
        >
          Ingreso Clínicas
        </button>
      </div>

      <div className="mt-5">{children}</div>

      {footer ? <div className="mt-6 space-y-2 text-center">{footer}</div> : null}

      <p className="mt-4 text-center">
        <Link href="/" className="text-sm text-slate-500 underline hover:text-slate-800">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}
