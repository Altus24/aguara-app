"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";

import { registrarAceptacionLegal } from "@/lib/chapitas/aceptacionLegal";
import { buscarCoincidenciaTutorAlta } from "@/lib/chapitas/clinicaOps";
import { crearMascotaSinChapita } from "@/lib/chapitas/mascotasTutor";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { crearTutor, normalizePhoneDigits } from "@/lib/chapitas/tutores";
import {
  actualizarPasswordSesion,
  cerrarSesionAuth,
  emailOcupadoOtroRol,
  estadoAuthTutor,
  getAuthSession,
  mensajeCuentaExistenteOtroRol,
  mfaPendiente,
  sesionVigente,
  sessionEmail,
  signInEmailPassword,
  signUpEmailPassword,
  startGoogleOAuth,
  traducirErrorAuth,
  verificarCodigoMfa,
  vincularTutorAuth,
} from "@/lib/chapitas/authAguara";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import {
  clearTutorSession,
  normalizeTutorEmail,
  readTutorSession,
  writeTutorSession,
} from "@/lib/chapitas/tutorSession";
import { MENSAJE_ACEPTACION_REQUERIDA, TERMS_VERSION } from "@/lib/legal";

const TutorAuthContext = createContext(null);

const TUTOR_SELECT =
  "id, nombre_completo, email, telefono, telefono_secundario, direccion, clinica_preferida_id";

async function fetchTutorByEmail(emailNorm) {
  const { data, error } = await supabase
    .from("tutores")
    .select(TUTOR_SELECT)
    .eq("email", emailNorm)
    .maybeSingle();
  if (error) {
    if (/tutores|schema cache|does not exist/i.test(error.message)) {
      throw new Error(
        "Falta la tabla de tutores. Ejecutá supabase/chapitas/09_tutores.sql en Supabase.",
      );
    }
    throw new Error("No se pudo iniciar sesión. Intentá de nuevo.");
  }
  return data;
}

async function fetchTutorById(id) {
  const { data, error } = await supabase
    .from("tutores")
    .select(TUTOR_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) return null;
  return data;
}

export function TutorAuthProvider({ children }) {
  const [tutor, setTutor] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [pendingAuthEmail, setPendingAuthEmail] = useState("");

  const persistTutor = useCallback((row, extra = {}) => {
    const next = { ...row, ...extra };
    writeTutorSession(next);
    setTutor(next);
    return next;
  }, []);

  const hydrateFromAuth = useCallback(async () => {
    const session = await getAuthSession();
    if (!session?.user) return null;
    if (await mfaPendiente()) {
      setMfaRequired(true);
      setPendingAuthEmail(sessionEmail(session));
      return null;
    }
    setMfaRequired(false);
    const emailNorm = sessionEmail(session);
    const linked = await vincularTutorAuth();
    const row =
      (linked?.id ? await fetchTutorById(linked.id) : null) ||
      (emailNorm ? await fetchTutorByEmail(emailNorm) : null);
    if (!row) return null;
    return persistTutor(row, {
      auth_user_id: linked?.auth_user_id || session.user.id,
      legacyAuth: false,
    });
  }, [persistTutor]);

  useEffect(() => {
    let cancelled = false;
    const cached = readTutorSession();

    async function boot() {
      try {
        const session = await getAuthSession();
        if (cancelled) return;

        if (session?.user) {
          if (await mfaPendiente()) {
            setMfaRequired(true);
            setPendingAuthEmail(sessionEmail(session));
            setTutor(null);
            setAuthLoading(false);
            return;
          }
          try {
            const hydrated = await hydrateFromAuth();
            if (cancelled) return;
            if (hydrated) {
              setAuthLoading(false);
              return;
            }
          } catch {
            // Schema aún no migrado u otro error: seguir con caché / transición.
          }
        }

        if (!cached?.id) {
          setTutor(null);
          setAuthLoading(false);
          return;
        }

        setTutor(cached);
        setAuthLoading(false);

        const fresh = await fetchTutorById(cached.id);
        if (cancelled) return;
        if (!fresh) {
          clearTutorSession();
          setTutor(null);
        } else {
          persistTutor(fresh, {
            legacyAuth: !cached.auth_user_id,
            auth_user_id: cached.auth_user_id ?? null,
          });
        }
      } catch {
        if (!cancelled) {
          if (cached?.id) setTutor(cached);
          setAuthLoading(false);
        }
      }
    }

    if (cached?.id) {
      setTutor(cached);
      setAuthLoading(false);
    }

    boot();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        setMfaRequired(false);
        setPendingAuthEmail("");
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [hydrateFromAuth, persistTutor]);

  const finishAuthTutor = useCallback(
    async (emailNorm) => {
      if (await mfaPendiente()) {
        setMfaRequired(true);
        setPendingAuthEmail(emailNorm);
        return { mfaRequired: true };
      }
      const linked = await vincularTutorAuth();
      const row =
        (linked?.id ? await fetchTutorById(linked.id) : null) ||
        (await fetchTutorByEmail(emailNorm));
      if (!row) {
        throw new Error(
          "Tu email está autenticado, pero todavía no hay ficha de tutor. Completá el registro.",
        );
      }
      const session = await getAuthSession();
      persistTutor(row, {
        auth_user_id: linked?.auth_user_id || session?.user?.id || null,
        legacyAuth: false,
      });
      setMfaRequired(false);
      return row;
    },
    [persistTutor],
  );

  const signIn = useCallback(
    async (email, password) => {
      const emailNorm = normalizeTutorEmail(email);
      const passwordRaw = String(password || "");

      if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        throw new Error("Ingresá un email válido.");
      }

      let authOk = false;
      try {
        await signInEmailPassword(emailNorm, passwordRaw);
        authOk = true;
      } catch (err) {
        const msg = String(err?.message || "");
        if (/email not confirmed/i.test(msg)) {
          throw new Error(traducirErrorAuth(err));
        }
        // Si Auth rechazó, puede ser cuenta todavía en transición.
      }
      if (authOk) {
        return await finishAuthTutor(emailNorm);
      }

      const estado = await estadoAuthTutor(emailNorm);
      if (estado?.schemaMissing) {
        // Migración 92 todavía no corrida: se mantiene el ingreso temporal.
      } else if (estado?.tiene_auth) {
        throw new Error("Credenciales incorrectas.");
      }

      const passwordNorm = passwordRaw.trim().toLowerCase();
      if (passwordNorm !== emailNorm) {
        throw new Error("Credenciales incorrectas.");
      }

      if (await emailOcupadoOtroRol(emailNorm, "tutor").catch(() => false)) {
        const clinicaEstado = await import("@/lib/chapitas/authAguara").then((m) =>
          m.estadoAuthClinica(emailNorm),
        );
        if (!clinicaEstado?.existe) {
          throw new Error(mensajeCuentaExistenteOtroRol("tutor"));
        }
        // Cuentas duales previas: se respeta la pestaña tutor.
      }

      const data = await fetchTutorByEmail(emailNorm);
      if (!data) {
        throw new Error(
          "No encontramos un tutor con ese email. Registrate o activá un identificador primero.",
        );
      }

      persistTutor(data, { legacyAuth: true, auth_user_id: null });
      return data;
    },
    [finishAuthTutor, persistTutor],
  );

  const verifyMfa = useCallback(
    async (code) => {
      await verificarCodigoMfa(code);
      const emailNorm = pendingAuthEmail || sessionEmail(await getAuthSession());
      return finishAuthTutor(emailNorm);
    },
    [finishAuthTutor, pendingAuthEmail],
  );

  const register = useCallback(
    async ({
      tutor: tutorFields,
      mascota,
      foto,
      google = false,
      passwordConfirm,
      aceptaLegal = false,
    } = {}) => {
      if (!aceptaLegal) throw new Error(MENSAJE_ACEPTACION_REQUERIDA);
      const session = await getAuthSession();
      const googleEmail = google ? sessionEmail(session) : "";
      const emailNorm = normalizeTutorEmail(tutorFields?.email || googleEmail);
      const nombreCompleto = String(tutorFields?.nombreCompleto || "").trim();
      const telefono = String(tutorFields?.telefono || "").trim();
      const telefonoSecundario = String(tutorFields?.telefonoSecundario || "").trim();
      const direccion = String(tutorFields?.direccion || "").trim();
      const dni = String(tutorFields?.dni || "").trim();

      if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        throw new Error("Ingresá un email válido.");
      }
      if (google && googleEmail && googleEmail !== emailNorm) {
        throw new Error("El email tiene que coincidir con la cuenta de Google.");
      }
      if (nombreCompleto.length < 2) {
        throw new Error("Ingresá el nombre del tutor.");
      }
      if (normalizePhoneDigits(telefono).length < 8) {
        throw new Error("Ingresá un teléfono válido (mínimo 8 dígitos).");
      }
      if (
        telefonoSecundario &&
        normalizePhoneDigits(telefonoSecundario).length > 0 &&
        normalizePhoneDigits(telefonoSecundario).length < 8
      ) {
        throw new Error("El teléfono secundario debe tener al menos 8 dígitos.");
      }
      if (!mascota && !google) {
        throw new Error("Completá los datos de la mascota.");
      }

      if (await emailOcupadoOtroRol(emailNorm, "tutor")) {
        throw new Error(mensajeCuentaExistenteOtroRol("tutor"));
      }

      const estado = await estadoAuthTutor(emailNorm);
      if (estado?.schemaMissing) {
        throw new Error(
          "Falta el esquema de autenticación. Ejecutá supabase/chapitas/92_auth_tutor_clinica.sql en Supabase.",
        );
      }
      if (estado?.tiene_auth) {
        throw new Error("Ese email ya tiene cuenta. Iniciá sesión.");
      }

      const existing = await buscarCoincidenciaTutorAlta(null, {
        email: emailNorm,
        telefono,
        telefono_secundario: telefonoSecundario,
        dni,
      });
      const claiming = Boolean(estado?.existe && !estado?.tiene_auth);
      if (existing?.encontrado && !claiming) {
        const motivos = [];
        if (existing.coincideEmail) motivos.push("email");
        if (existing.coincideTelefono) motivos.push("teléfono");
        if (existing.coincideDni) motivos.push("DNI");
        const motivoTxt =
          motivos.length === 0
            ? "email, teléfono o DNI"
            : motivos.length === 1
              ? motivos[0]
              : `${motivos.slice(0, -1).join(", ")} y ${motivos[motivos.length - 1]}`;
        throw new Error(`Ese ${motivoTxt} ya tiene cuenta. Iniciá sesión.`);
      }
      if (claiming && existing?.encontrado && !existing.coincideEmail) {
        throw new Error("Ese teléfono o DNI ya está asociado a otra ficha. Iniciá sesión o contactanos.");
      }

      let needsEmailConfirm = false;
      if (!google) {
        validarPasswordNueva(tutorFields?.password, passwordConfirm ?? tutorFields?.passwordConfirm, emailNorm);
        const signed = await signUpEmailPassword(emailNorm, tutorFields.password, {
          rol: "tutor",
          next: "/tutor?tab=perfil",
        });
        needsEmailConfirm = !signed.session;
      } else if (!session?.user) {
        throw new Error("No hay sesión de Google. Volvé a intentar el ingreso.");
      }

      let row = claiming ? await fetchTutorByEmail(emailNorm) : null;
      if (claiming && row) {
        const { actualizarTutor } = await import("@/lib/chapitas/tutores");
        row = await actualizarTutor(row.id, {
          nombreCompleto,
          telefono,
          telefonoSecundario: telefonoSecundario || null,
          direccion: direccion || null,
          dni: dni || null,
        });
      } else {
        row = await crearTutor({
          nombreCompleto,
          email: emailNorm,
          telefono,
          telefonoSecundario: telefonoSecundario || null,
          direccion: direccion || null,
          dni: dni || null,
          termsVersion: TERMS_VERSION,
        });
      }
      // Cubre las fichas que ya existían (cargadas por una clínica o una activación).
      await registrarAceptacionLegal(row.id);

      if (mascota && !claiming) {
        try {
          await crearMascotaSinChapita(row, mascota, { foto: foto || null });
        } catch (err) {
          persistTutor(row, { legacyAuth: needsEmailConfirm, auth_user_id: null });
          throw new Error(
            err instanceof Error
              ? `${err.message} Tu cuenta quedó creada: ingresá y agregá la mascota desde el panel.`
              : "Tu cuenta quedó creada, pero no se pudo guardar la mascota.",
          );
        }
      } else if (mascota && claiming) {
        try {
          await crearMascotaSinChapita(row, mascota, { foto: foto || null });
        } catch {
          // La ficha ya existía; la mascota se puede sumar después.
        }
      }

      if (needsEmailConfirm) {
        return { needsEmailConfirm: true, email: emailNorm };
      }

      const linked = await vincularTutorAuth();
      persistTutor(row, {
        auth_user_id: linked?.auth_user_id || session?.user?.id || null,
        legacyAuth: false,
      });
      return row;
    },
    [persistTutor],
  );

  const upgradePassword = useCallback(
    async (password, passwordConfirm) => {
      if (!tutor?.email) throw new Error("No hay sesión de tutor.");
      const emailNorm = normalizeTutorEmail(tutor.email);
      validarPasswordNueva(password, passwordConfirm, emailNorm);

      const session = await sesionVigente(await getAuthSession(), emailNorm);
      if (session) {
        await actualizarPasswordSesion(password);
      } else {
        try {
          const signed = await signUpEmailPassword(emailNorm, password, {
            rol: "tutor",
            next: "/tutor",
          });
          if (!signed.session) {
            return { needsEmailConfirm: true };
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : "";
          if (/ya tiene cuenta/i.test(msg)) {
            throw new Error(
              "Esta cuenta ya tiene contraseña. Cerrá sesión e ingresá con la que elegiste al registrarte, o usá Olvidé mi contraseña.",
            );
          }
          throw err;
        }
      }
      const linked = await vincularTutorAuth();
      persistTutor(tutor, { auth_user_id: linked?.auth_user_id, legacyAuth: false });
      return { ok: true };
    },
    [persistTutor, tutor],
  );

  const signInWithGoogle = useCallback(async (from) => {
    await startGoogleOAuth({ rol: "tutor", from, next: from || "/tutor" });
  }, []);

  const refreshTutor = useCallback((next) => {
    writeTutorSession(next);
    setTutor(next);
  }, []);

  const signOut = useCallback(async () => {
    clearTutorSession();
    setTutor(null);
    setMfaRequired(false);
    setPendingAuthEmail("");
    try {
      await cerrarSesionAuth();
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <TutorAuthContext.Provider
      value={{
        tutor,
        isAuthenticated: Boolean(tutor) && !mfaRequired,
        authLoading,
        mfaRequired,
        pendingAuthEmail,
        needsAuthUpgrade: Boolean(tutor) && !tutor?.auth_user_id,
        signIn,
        signInWithGoogle,
        register,
        verifyMfa,
        upgradePassword,
        hydrateFromAuth,
        refreshTutor,
        signOut,
      }}
    >
      {children}
    </TutorAuthContext.Provider>
  );
}

export function useTutorAuth() {
  const context = useContext(TutorAuthContext);
  if (!context) {
    throw new Error("useTutorAuth debe usarse dentro de TutorAuthProvider");
  }
  return context;
}
