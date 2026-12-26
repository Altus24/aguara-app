"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useState } from "react";

import AuthShell from "@/components/auth/AuthShell";
import HelpHint from "@/components/shared/HelpHint";
import GoogleAuthButton from "@/components/auth/GoogleAuthButton";
import MfaChallengeForm from "@/components/auth/MfaChallengeForm";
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
  const tutorAuthCtx = useTutorAuth();
  const clinicAuthCtx = useClinicAuth();
  const {
    signIn: signInTutor,
    signInWithGoogle: googleTutor,
    verifyMfa: verifyMfaTutor,
    signOut: signOutTutor,
    isAuthenticated: tutorAuth,
    authLoading: tutorLoading,
    mfaRequired: tutorMfa,
  } = tutorAuthCtx;
  const {
    signIn: signInClinica,
    signInWithGoogle: googleClinica,
    verifyMfa: verifyMfaClinica,
    signOut: signOutClinica,
    isAuthenticated: clinicAuth,
    authLoading: clinicLoading,
    mfaRequired: clinicMfa,
  } = clinicAuthCtx;

  const fromParam = searchParams.get("from");
  const mfaParam = searchParams.get("mfa") === "1";
  const registered = searchParams.get("registered") === "1";
  const passwordUpdated = searchParams.get("password") === "ok";
  const emailConfirmed = searchParams.get("confirmado") === "1";
  const initialRol =
    String(searchParams.get("rol") || "").toLowerCase() === "clinica" ? "clinica" : "tutor";

  const [rol, setRol] = useState(initialRol);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const mfaRequired = rol === "clinica" ? clinicMfa : tutorMfa;

  useEffect(() => {
    setRol(initialRol);
  }, [initialRol]);

  // Con cacheComponents, Next oculta la página al navegar en vez de desmontarla:
  // sin esto, las credenciales siguen cargadas al volver.
  useLayoutEffect(() => {
    return () => {
      setEmail("");
      setPassword("");
      setError("");
    };
  }, []);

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
    if (mfaRequired || mfaParam) return;
    if (rol === "tutor" && tutorAuth) {
      router.replace(tutorDest);
      return;
    }
    if (rol === "clinica" && clinicAuth) {
      router.replace(clinicDest);
    }
  }, [
    tutorLoading,
    clinicLoading,
    tutorAuth,
    clinicAuth,
    rol,
    tutorDest,
    clinicDest,
    router,
    mfaRequired,
    mfaParam,
  ]);

  function changeRol(next) {
    setRol(next);
    setEmail("");
    setPassword("");
    setError("");
    const qs = new URLSearchParams();
    qs.set("rol", next);
    if (fromParam) qs.set("from", fromParam);
    router.replace(`/login?${qs.toString()}`, { scroll: false });
  }

  async function afterPasswordLogin(result) {
    if (result?.mfaRequired) return;
    if (rol === "clinica") router.replace(clinicDest);
    else router.replace(tutorDest);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      if (rol === "clinica") {
        const result = await signInClinica(email, password);
        await afterPasswordLogin(result);
      } else {
        const result = await signInTutor(email, password);
        await afterPasswordLogin(result);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "No se pudo iniciar sesión.";
      if (/Completá el registro/i.test(msg)) {
        router.replace(`/registro?rol=${rol}${fromParam ? `&from=${encodeURIComponent(fromParam)}` : ""}`);
        return;
      }
      setError(msg);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleGoogle() {
    setError("");
    setSubmitting(true);
    try {
      const from = rol === "clinica" ? clinicDest : tutorDest;
      if (rol === "clinica") await googleClinica(from);
      else await googleTutor(from);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar con Google.");
      setSubmitting(false);
    }
  }

  async function handleMfa(code) {
    if (rol === "clinica") {
      await verifyMfaClinica(code);
      router.replace(clinicDest);
    } else {
      await verifyMfaTutor(code);
      router.replace(tutorDest);
    }
  }

  async function cancelMfa() {
    if (rol === "clinica") await signOutClinica();
    else await signOutTutor();
    router.replace(`/login?rol=${rol}`);
  }

  if (
    !mfaRequired &&
    !mfaParam &&
    ((rol === "tutor" && !tutorLoading && tutorAuth) ||
      (rol === "clinica" && !clinicLoading && clinicAuth))
  ) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-slate-500">
        Redirigiendo…
      </section>
    );
  }

  const helpText =
    registered || emailConfirmed
      ? "Ingresá con el email y la contraseña que elegiste al registrarte."
      : rol === "clinica"
        ? "Usá el email y la contraseña de la clínica. Si la cuenta es anterior y todavía no tiene contraseña propia, el ingreso temporal con el email sigue disponible."
        : "Usá el email y la contraseña que creaste. Si una clínica te cargó y todavía no elegiste una, en el primer ingreso la contraseña es el mismo email.";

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
        {mfaRequired || mfaParam ? (
          <MfaChallengeForm onVerify={handleMfa} onCancel={cancelMfa} />
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              <h2 className="text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                Iniciar sesión
              </h2>
              <HelpHint text={helpText} />
            </div>

            {registered ? (
              <p className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                Te enviamos un email para confirmar la cuenta. Después iniciá sesión con la
                contraseña que elegiste.
              </p>
            ) : null}

            {emailConfirmed ? (
              <p className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                Email confirmado. Ingresá con tu email y la contraseña que elegiste al registrarte.
              </p>
            ) : null}

            {passwordUpdated ? (
              <p className="mt-3 rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                Contraseña actualizada. Ingresá con la nueva.
              </p>
            ) : null}

            <div className="mt-5">
              <GoogleAuthButton onClick={handleGoogle} disabled={submitting} />
            </div>
            <p className="my-4 text-center text-xs uppercase tracking-wide text-slate-400">o con email</p>

            <form onSubmit={handleSubmit} className="space-y-4">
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
                <div className="mb-1 flex items-center justify-between gap-2">
                  <label htmlFor="login-password" className="block text-sm font-medium text-slate-700">
                    Contraseña
                  </label>
                  <Link
                    href={`/recuperar?rol=${rol}`}
                    className="text-xs font-medium text-[#f37021] hover:text-[#d85a12]"
                  >
                    Olvidé mi contraseña
                  </Link>
                </div>
                <PasswordInput
                  id="login-password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  className={panelField}
                />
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
          </>
        )}
      </div>
    </AuthShell>
  );
}
