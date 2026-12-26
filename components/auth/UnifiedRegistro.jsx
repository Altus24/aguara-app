"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import ClinicaRegistro from "@/components/clinica/ClinicaRegistro";
import HelpHint from "@/components/shared/HelpHint";
import TutorRegistro from "@/components/tutor/TutorRegistro";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { useTutorAuth } from "@/context/TutorAuthContext";

function safeInternalPath(value, fallback) {
  const raw = String(value || "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export default function UnifiedRegistro() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const fromParam = searchParams.get("from");
  const google = searchParams.get("google") === "1";
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";
  const [rol, setRol] = useState(initialRol);
  const [googleError, setGoogleError] = useState("");
  const tutorRedirectAfter = safeInternalPath(fromParam, "/tutor?tab=perfil");
  const { signInWithGoogle: googleTutor } = useTutorAuth();
  const { signInWithGoogle: googleClinica } = useClinicAuth();

  useEffect(() => {
    setRol(initialRol);
  }, [initialRol]);

  function changeRol(next) {
    setRol(next);
    const qs = new URLSearchParams();
    qs.set("rol", next);
    if (fromParam) qs.set("from", fromParam);
    if (google) qs.set("google", "1");
    router.replace(`/registro?${qs.toString()}`, { scroll: false });
  }

  const loginHref = (() => {
    const qs = new URLSearchParams();
    qs.set("rol", rol);
    if (fromParam) qs.set("from", fromParam);
    return `/login?${qs.toString()}`;
  })();

  async function handleGoogle() {
    setGoogleError("");
    try {
      if (rol === "clinica") await googleClinica("/clinica");
      else await googleTutor(tutorRedirectAfter);
    } catch (err) {
      setGoogleError(err instanceof Error ? err.message : "No se pudo continuar con Google.");
    }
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
            href={loginHref}
            className="font-medium text-[#f37021] hover:text-[#d85a12]"
          >
            Iniciar sesión
          </Link>
        </p>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex items-center gap-1.5">
          <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
            {rol === "clinica" ? "Registrar clínica" : "Crear cuenta"}
          </h2>
          <HelpHint
            text={
              google
                ? "Tu cuenta de Google ya está lista. Completá los datos para entrar al panel."
                : rol === "clinica"
                  ? "Completá los datos de la veterinaria y del director técnico. Elegí una contraseña segura: después de confirmar el email, esa es la que vas a usar para entrar."
                  : "Registrá tus datos y la primera mascota. Si una clínica ya te cargó, usá el mismo email para vincular tu ficha."
            }
          />
        </div>
        {!google ? (
          <div className="mt-5 space-y-3">
            <GoogleAuthButton onClick={handleGoogle} />
            {googleError ? <p className="text-sm text-red-700">{googleError}</p> : null}
            <p className="text-center text-xs uppercase tracking-wide text-slate-400">o con email</p>
          </div>
        ) : null}
        <div className="mt-5">
          {rol === "clinica" ? (
            <ClinicaRegistro embedded google={google} />
          ) : (
            <TutorRegistro embedded redirectTo={tutorRedirectAfter} google={google} />
          )}
        </div>
      </div>
    </AuthShell>
  );
}
