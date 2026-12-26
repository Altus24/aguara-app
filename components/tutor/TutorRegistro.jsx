"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

function safeInternalPath(value, fallback) {
  const raw = String(value || "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

import MascotaRegistroFields, {
  EMPTY_PET_FORM,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import {
  IncompleteDot,
  isBlankValue,
  withIncompleteFieldClass,
} from "@/components/clinica/ui";
import AceptacionLegal from "@/components/auth/AceptacionLegal";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import HelpHint from "@/components/shared/HelpHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { useTutorAuth } from "@/context/TutorAuthContext";
import { getAuthSession, sessionEmail } from "@/lib/chapitas/authAguara";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import { listarClinicas } from "@/lib/chapitas/tutorPortal";
import { confirmGuardar } from "@/lib/confirmAction";
import { MENSAJE_ACEPTACION_REQUERIDA } from "@/lib/legal";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 outline-none transition focus:border-[#f37021] focus:ring-2 focus:ring-[#f37021]/20";

const PHOTO_TYPES = MASCOTA_PHOTO_TYPES;

const emptyTutor = {
  nombreCompleto: "",
  email: "",
  password: "",
  passwordConfirm: "",
  telefono: "",
  telefonoSecundario: "",
  direccion: "",
  dni: "",
};

export default function TutorRegistro({ embedded = false, redirectTo = null, google = false }) {
  const { register, isAuthenticated, authLoading, hydrateFromAuth } = useTutorAuth();
  const router = useRouter();
  const afterAuthPath = safeInternalPath(redirectTo, "/tutor");
  const [tutorForm, setTutorForm] = useState(emptyTutor);
  const [petForm, setPetForm] = useState(EMPTY_PET_FORM);
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const [clinicas, setClinicas] = useState([]);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [needsEmailConfirm, setNeedsEmailConfirm] = useState(false);
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);
  const registradoRef = useRef(false);

  // Next oculta la página al navegar en vez de desmontarla: las contraseñas se
  // vacían siempre; el resto del formulario, solo si el registro ya se envió.
  useLayoutEffect(() => {
    return () => {
      setTutorForm((prev) => ({ ...prev, password: "", passwordConfirm: "" }));
      if (!registradoRef.current) return;
      registradoRef.current = false;
      setTutorForm(emptyTutor);
      setPetForm(EMPTY_PET_FORM);
      setFoto(null);
      setPreview(null);
      previewRef.current = null;
      setAceptaTerminos(false);
      setAceptaPrivacidad(false);
      setNeedsEmailConfirm(false);
    };
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.replace(afterAuthPath);
    }
  }, [authLoading, isAuthenticated, router, afterAuthPath]);

  useEffect(() => {
    if (authLoading || isAuthenticated) return;
    let cancelled = false;
    hydrateFromAuth()
      .then((row) => {
        if (!cancelled && row?.id) router.replace(afterAuthPath);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [afterAuthPath, authLoading, hydrateFromAuth, isAuthenticated, router]);

  useEffect(() => {
    if (!google) return;
    getAuthSession().then((session) => {
      const email = sessionEmail(session);
      const nombre = String(session?.user?.user_metadata?.full_name || session?.user?.user_metadata?.name || "").trim();
      setTutorForm((prev) => ({
        ...prev,
        email: email || prev.email,
        nombreCompleto: prev.nombreCompleto || nombre,
      }));
    });
  }, [google]);

  useEffect(() => {
    listarClinicas()
      .then(setClinicas)
      .catch(() => setClinicas([]));
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function updateTutor(key) {
    return (event) => setTutorForm((prev) => ({ ...prev, [key]: event.target.value }));
  }

  async function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!PHOTO_TYPES.has(file.type)) {
      setError("La foto tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    setError("");
    try {
      const prepared = await prepareMascotaPhotoFile(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(prepared);
      previewRef.current = url;
      setFoto(prepared);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
      event.target.value = "";
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");

    const nombre = tutorForm.nombreCompleto.trim();
    if (nombre.length < 2) {
      setError("Ingresá el nombre del tutor.");
      return;
    }
    const phoneDigits = String(tutorForm.telefono || "").replace(/\D/g, "");
    if (phoneDigits.length < 8) {
      setError("Ingresá un teléfono válido (mínimo 8 dígitos).");
      return;
    }
    const invalidPet = validateMascotaRegistroForm(petForm);
    if (invalidPet) {
      setError(invalidPet);
      return;
    }
    if (!google) {
      try {
        validarPasswordNueva(tutorForm.password, tutorForm.passwordConfirm, tutorForm.email);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Revisá la contraseña.");
        return;
      }
    }
    if (!aceptaTerminos || !aceptaPrivacidad) {
      setError(MENSAJE_ACEPTACION_REQUERIDA);
      return;
    }

    if (
      !(await confirmGuardar(
        `tu cuenta y la mascota “${String(petForm.nombre_mascota || "").trim()}”`,
      ))
    ) {
      return;
    }

    setSubmitting(true);
    // Se marca antes: la sesión puede redirigir antes de que termine register().
    registradoRef.current = true;
    try {
      const result = await register({
        tutor: tutorForm,
        mascota: petForm,
        foto,
        google,
        passwordConfirm: tutorForm.passwordConfirm,
        aceptaLegal: aceptaTerminos && aceptaPrivacidad,
      });
      if (result?.needsEmailConfirm) {
        setNeedsEmailConfirm(true);
        return;
      }
      // Si venís del turnero público, volvés a sacar el turno; si no, al perfil.
      router.replace(
        redirectTo
          ? afterAuthPath
          : "/tutor?tab=perfil",
      );
    } catch (err) {
      registradoRef.current = false;
      setError(err instanceof Error ? err.message : "No se pudo registrar.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!authLoading && isAuthenticated) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-stone-500">
        Redirigiendo a tu cuenta…
      </section>
    );
  }

  const formBody = (
      <form
        onSubmit={handleSubmit}
        className={
          embedded
            ? "space-y-8"
            : "mt-8 space-y-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        }
      >
        <div className="space-y-4">
          <h2 className="text-lg font-semibold text-aguara-ink">Tus datos</h2>
          <div>
            <label
              htmlFor="reg-tutor-nombre"
              className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
            >
              <IncompleteDot show={isBlankValue(tutorForm.nombreCompleto)} />
              Nombre y apellido
            </label>
            <input
              id="reg-tutor-nombre"
              required
              minLength={2}
              value={tutorForm.nombreCompleto}
              onChange={updateTutor("nombreCompleto")}
              className={withIncompleteFieldClass(
                fieldClass,
                isBlankValue(tutorForm.nombreCompleto),
              )}
            />
          </div>
          <div>
            <label
              htmlFor="reg-tutor-email"
              className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
            >
              <IncompleteDot show={isBlankValue(tutorForm.email)} />
              Email
            </label>
            <input
              id="reg-tutor-email"
              type="email"
              required
              autoComplete="email"
              readOnly={google}
              value={tutorForm.email}
              onChange={updateTutor("email")}
              className={withIncompleteFieldClass(fieldClass, isBlankValue(tutorForm.email))}
            />
          </div>
          {!google ? (
            <>
              <div>
                <label
                  htmlFor="reg-tutor-password"
                  className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
                >
                  <IncompleteDot show={isBlankValue(tutorForm.password)} />
                  Contraseña
                </label>
                <PasswordInput
                  id="reg-tutor-password"
                  required
                  autoComplete="new-password"
                  value={tutorForm.password}
                  onChange={updateTutor("password")}
                  className={withIncompleteFieldClass(fieldClass, isBlankValue(tutorForm.password))}
                />
                <PasswordRulesHint password={tutorForm.password} email={tutorForm.email} />
              </div>
              <div>
                <label
                  htmlFor="reg-tutor-password2"
                  className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
                >
                  <IncompleteDot show={isBlankValue(tutorForm.passwordConfirm)} />
                  Repetí la contraseña
                </label>
                <PasswordInput
                  id="reg-tutor-password2"
                  required
                  autoComplete="new-password"
                  value={tutorForm.passwordConfirm}
                  onChange={updateTutor("passwordConfirm")}
                  className={withIncompleteFieldClass(
                    fieldClass,
                    isBlankValue(tutorForm.passwordConfirm),
                  )}
                />
              </div>
            </>
          ) : null}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="reg-tutor-tel"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(tutorForm.telefono)} />
                Teléfono
              </label>
              <input
                id="reg-tutor-tel"
                required
                minLength={8}
                value={tutorForm.telefono}
                onChange={updateTutor("telefono")}
                className={withIncompleteFieldClass(
                  fieldClass,
                  isBlankValue(tutorForm.telefono),
                )}
              />
            </div>
            <div>
              <label
                htmlFor="reg-tutor-tel2"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Teléfono secundario (opcional)
              </label>
              <input
                id="reg-tutor-tel2"
                value={tutorForm.telefonoSecundario}
                onChange={updateTutor("telefonoSecundario")}
                className={fieldClass}
              />
            </div>
          </div>
          <div>
            <label htmlFor="reg-tutor-dni" className="mb-1 block text-sm font-medium text-stone-800">
              DNI (opcional)
            </label>
            <input
              id="reg-tutor-dni"
              inputMode="numeric"
              autoComplete="off"
              value={tutorForm.dni}
              onChange={updateTutor("dni")}
              className={fieldClass}
              placeholder="Documento del tutor"
            />
          </div>
          <div>
            <label
              htmlFor="reg-tutor-dir"
              className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
            >
              Dirección (opcional)
              <HelpHint text="Después, en tu perfil, podés completar calle, localidad y link de Maps." />
            </label>
            <input
              id="reg-tutor-dir"
              value={tutorForm.direccion}
              onChange={updateTutor("direccion")}
              className={fieldClass}
              placeholder="Ej. barrio o referencia"
            />
          </div>
        </div>

        <div className="space-y-4 border-t border-stone-100 pt-6">
          <div className="flex items-center gap-1.5">
            <h2 className="text-lg font-semibold text-aguara-ink">Tu mascota</h2>
            <HelpHint text="Se crea sin identificador. Cuando tengas el QR, lo vinculás desde el panel." />
          </div>
          <MascotaRegistroFields
            form={petForm}
            onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
            preview={preview}
            onPhoto={handlePhoto}
            fieldClass={fieldClass}
            fotoInputId="reg-tutor-foto"
            showTitle={false}
            clinicas={clinicas}
          />
        </div>

        <div className="border-t border-stone-100 pt-6">
          <AceptacionLegal
            idPrefix="reg-tutor"
            terminos={aceptaTerminos}
            privacidad={aceptaPrivacidad}
            onTerminosChange={setAceptaTerminos}
            onPrivacidadChange={setAceptaPrivacidad}
          />
        </div>

        {needsEmailConfirm ? (
          <p className="text-sm text-emerald-700" role="status">
            Te enviamos un email para confirmar la cuenta. Después iniciá sesión con la
            contraseña que elegiste.
          </p>
        ) : null}

        {error ? (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#f37021] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#d85a12] disabled:opacity-50"
        >
          {submitting ? "Registrando…" : "Crear cuenta"}
        </button>
      </form>
  );

  if (embedded) return formBody;

  return (
    <section className="mx-auto w-full max-w-2xl px-4 py-12">
      <p className="text-center text-sm font-medium text-aguara-orange">Tutores</p>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        <h1 className="text-center text-2xl font-semibold tracking-tight text-aguara-ink">
          Crear cuenta
        </h1>
        <HelpHint text="Registrá tus datos y la primera mascota. Después podés vincular un identificador QR o sumar más animales desde el panel. La contraseña tiene que ser segura." />
      </div>

      {formBody}

      <p className="mt-6 text-center text-sm text-stone-500">
        ¿Ya tenés cuenta?{" "}
        <Link
          href="/login?rol=tutor"
          className="font-medium text-aguara-orange hover:text-aguara-orange-deep"
        >
          Iniciar sesión
        </Link>
      </p>
      <p className="mt-3 text-center">
        <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}
