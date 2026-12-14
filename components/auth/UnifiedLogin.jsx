"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import PasswordInput from "@/components/shared/PasswordInput";
import { panelField, panelPrimaryBtn } from "@/components/panel/ui";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import { useTutorAuth } from "@/context/TutorAuthContext";

function safeInternalPath(value, fallback) {
  const raw = String(value || "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export default function UnifiedLogin() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const {
    signIn: signInTutor,
    isAuthenticated: tutorAuth,
    authLoading: tutorLoading,
  } = useTutorAuth();
  const {
    signIn: signInClinica,
    isAuthenticated: clinicAuth,
    authLoading: clinicLoading,
  } = useClinicAuth();

  const fromParam = searchParams.get("from");
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";

  const [rol, setRol] = useState(initialRol);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setRol(initialRol);
  }, [initialRol]);

  const tutorDest = useMemo(() => {
    const from = safeInternalPath(fromParam, "/tutor");
    return from.startsWith("/clinica") ? "/tutor" : from;
  }, [fromParam]);

  const clinicDest = useMemo(() => {
    const from = safeInternalPath(fromParam, "/clinica");
    return from.startsWith("/tutor") ? "/clinica" : from;
  }, [fromParam]);

  useEffect(() => {
    if (tutorLoading || clinicLoading) return;
    if (rol === "tutor" && tutorAuth) {
      router.replace(tutorDest);
      return;
    }
    if (rol === "clinica" && clinicAuth) {
      router.replace(clinicDest);
    }
  }, [tutorLoading, clinicLoading, tutorAuth, clinicAuth, rol, tutorDest, clinicDest, router]);

  function changeRol(next) {
    setRol(next);
    setError("");
    const qs = new URLSearchParams();
    qs.set("rol", next);
    if (fromParam) qs.set("from", fromParam);
    router.replace(`/login?${qs.toString()}`, { scroll: false });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (rol === "clinica") {
        await signInClinica(email, password);
        router.replace(clinicDest);
      } else {
        await signInTutor(email, password);
        router.replace(tutorDest);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setSubmitting(false);
    }
  }

  if (
    (rol === "tutor" && !tutorLoading && tutorAuth) ||
    (rol === "clinica" && !clinicLoading && clinicAuth)
  ) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
        Redirigiendo…
      </section>
    );
  }

  const helpText =
    rol === "clinica"
      ? "Usá el email de la clínica. Por ahora la contraseña es el mismo email."
      : "Usá el email con el que te registraste. Por ahora la contraseña es el mismo email.";

  return (
    <AuthShell
      rol={rol}
      onRolChange={changeRol}
      footer={
        <>
          <p className="text-sm text-slate-500">
            ¿Todavía no tenés cuenta?{" "}
            <Link
              href={`/registro?rol=${rol}`}
              className="font-medium text-[#f37021] hover:text-[#d85a12]"
            >
              Registrate
            </Link>
          </p>
        </>
      }
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
          Iniciar sesión
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">{helpText}</p>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="login-email" className="mb-1 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              className={panelField}
            />
          </div>
          <div>
            <label
              htmlFor="login-password"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Contraseña
            </label>
            <PasswordInput
              id="login-password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className={panelField}
            />
            <p className="mt-1.5 text-xs text-slate-500">Temporal: ingresá nuevamente tu email.</p>
          </div>

          {error ? (
            <p className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className={`${panelPrimaryBtn} h-10 w-full`}
          >
            {submitting ? "Ingresando…" : "Ingresar"}
          </button>
        </form>
      </div>
    </AuthShell>
  );
}
