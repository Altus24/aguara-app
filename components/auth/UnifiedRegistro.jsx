"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import ClinicaRegistro from "@/components/clinica/ClinicaRegistro";
import TutorRegistro from "@/components/tutor/TutorRegistro";

export default function UnifiedRegistro() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";
  const [rol, setRol] = useState(initialRol);

  useEffect(() => {
    setRol(initialRol);
  }, [initialRol]);

  function changeRol(next) {
    setRol(next);
    router.replace(`/registro?rol=${next}`, { scroll: false });
  }

  return (
    <AuthShell
      rol={rol}
      onRolChange={changeRol}
      maxWidthClass={rol === "clinica" ? "max-w-xl" : "max-w-2xl"}
      footer={
        <p className="text-sm text-slate-500">
          ¿Ya tenés cuenta?{" "}
          <Link
            href={`/login?rol=${rol}`}
            className="font-medium text-[#f37021] hover:text-[#d85a12]"
          >
            Iniciar sesión
          </Link>
        </p>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
          {rol === "clinica" ? "Registrar clínica" : "Crear cuenta"}
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          {rol === "clinica"
            ? "Completá los datos de la veterinaria y del director técnico. Por ahora la contraseña es el mismo email."
            : "Registrá tus datos y la primera mascota. Por ahora la contraseña es el mismo email."}
        </p>
        <div className="mt-5">
          {rol === "clinica" ? <ClinicaRegistro embedded /> : <TutorRegistro embedded />}
        </div>
      </div>
    </AuthShell>
  );
}
