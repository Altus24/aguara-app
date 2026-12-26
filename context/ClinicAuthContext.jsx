"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  actualizarPasswordSesion,
  cerrarSesionAuth,
  emailOcupadoOtroRol,
  estadoAuthClinica,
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
  vincularClinicaAuth,
} from "@/lib/chapitas/authAguara";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import {
  clearClinicSession,
  normalizeClinicEmail,
  readClinicSession,
  writeClinicSession,
} from "@/lib/chapitas/clinicSession";
import { registrarAceptacionLegalClinica } from "@/lib/chapitas/aceptacionLegal";
import {
  crearClinicaConDirectorTecnico,
  obtenerClinica,
  obtenerClinicaPorEmail,
} from "@/lib/chapitas/clinicas";
import { MENSAJE_ACEPTACION_REQUERIDA, TERMS_VERSION } from "@/lib/legal";
import { clinicaEstaRechazada } from "@/lib/chapitas/clinicaRegistro";

const ClinicAuthContext = createContext(null);

/** Destino de login unificado (evita /clinica/login → redirect server que a veces cuelga el soft-nav). */
export const CLINICA_LOGIN_HREF = "/login?rol=clinica";

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      },
    );
  });
}

export function ClinicAuthProvider({ children }) {
  const [clinica, setClinica] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [mfaRequired, setMfaRequired] = useState(false);
  const [pendingAuthEmail, setPendingAuthEmail] = useState("");
  /** Evita que un fetch en vuelo vuelva a escribir la sesión después de cerrar. */
  const sessionGen = useRef(0);

  const persistClinica = useCallback((row, extra = {}) => {
    const next = { ...row, ...extra };
    writeClinicSession(next);
    setClinica(next);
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
    const linked = await vincularClinicaAuth();
    const fresh =
      (linked?.id ? await obtenerClinica(linked.id) : null) ||
      (emailNorm ? await obtenerClinicaPorEmail(emailNorm) : null);
    if (!fresh) return null;
    if (clinicaEstaRechazada(fresh)) {
      throw new Error(
        "Este perfil fue rechazado por Aguará. Contactanos si necesitás reintentar el alta.",
      );
    }
    return persistClinica(fresh, {
      auth_user_id: linked?.auth_user_id || session.user.id,
      legacyAuth: false,
    });
  }, [persistClinica]);

  useEffect(() => {
    let cancelled = false;
    const cached = readClinicSession();
    const genAtStart = sessionGen.current;

    async function boot() {
      try {
        const session = await getAuthSession();
        if (cancelled || genAtStart !== sessionGen.current) return;

        if (session?.user) {
          if (await mfaPendiente()) {
            setMfaRequired(true);
            setPendingAuthEmail(sessionEmail(session));
            setClinica(null);
            setAuthLoading(false);
            return;
          }
          try {
            const hydrated = await hydrateFromAuth();
            if (cancelled || genAtStart !== sessionGen.current) return;
            if (hydrated) {
              setAuthLoading(false);
              return;
            }
          } catch {
            // Schema aún no migrado: seguir con caché / transición.
          }
        }

        if (!cached?.id) {
          setClinica(null);
          setAuthLoading(false);
          return;
        }

        setClinica(cached);
        setAuthLoading(false);

        try {
          const fresh = await withTimeout(obtenerClinica(cached.id), 8000);
          if (cancelled || genAtStart !== sessionGen.current) return;
          if (!fresh) {
            clearClinicSession();
            setClinica(null);
          } else {
            persistClinica(fresh, {
              legacyAuth: !cached.auth_user_id,
              auth_user_id: cached.auth_user_id ?? null,
            });
          }
        } catch {
          // Red/API/timeout: mantener caché temporal.
        }
      } catch {
        if (!cancelled) {
          if (cached?.id) setClinica(cached);
          setAuthLoading(false);
        }
      }
    }

    if (cached?.id) {
      setClinica(cached);
      setAuthLoading(false);
    } else {
      setClinica(null);
    }

    boot();
    return () => {
      cancelled = true;
    };
  }, [hydrateFromAuth, persistClinica]);

  const finishAuthClinica = useCallback(
    async (emailNorm) => {
      if (await mfaPendiente()) {
        setMfaRequired(true);
        setPendingAuthEmail(emailNorm);
        return { mfaRequired: true };
      }
      const linked = await vincularClinicaAuth();
      const data =
        (linked?.id ? await obtenerClinica(linked.id) : null) ||
        (await obtenerClinicaPorEmail(emailNorm));
      if (!data) {
        throw new Error(
          "Tu email está autenticado, pero todavía no hay ficha de clínica. Completá el registro.",
        );
      }
      if (clinicaEstaRechazada(data)) {
        throw new Error(
          "Este perfil fue rechazado por Aguará. Contactanos si necesitás reintentar el alta.",
        );
      }
      const session = await getAuthSession();
      persistClinica(data, {
        auth_user_id: linked?.auth_user_id || session?.user?.id || null,
        legacyAuth: false,
      });
      setMfaRequired(false);
      return data;
    },
    [persistClinica],
  );

  const signIn = useCallback(
    async (email, password) => {
      const emailNorm = normalizeClinicEmail(email);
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
      }
      if (authOk) {
        return await finishAuthClinica(emailNorm);
      }

      const estado = await estadoAuthClinica(emailNorm);
      if (!estado?.schemaMissing && estado?.tiene_auth) {
        throw new Error("Credenciales incorrectas.");
      }

      const passwordNorm = passwordRaw.trim().toLowerCase();
      if (passwordNorm !== emailNorm) {
        throw new Error("Credenciales incorrectas.");
      }

      const data = await obtenerClinicaPorEmail(emailNorm);
      if (!data) {
        throw new Error("No encontramos una clínica con ese email. Registrate primero.");
      }
      if (clinicaEstaRechazada(data)) {
        throw new Error(
          "Este perfil fue rechazado por Aguará. Contactanos si necesitás reintentar el alta.",
        );
      }

      persistClinica(data, { legacyAuth: true, auth_user_id: null });
      return data;
    },
    [finishAuthClinica, persistClinica],
  );

  const verifyMfa = useCallback(
    async (code) => {
      await verificarCodigoMfa(code);
      const emailNorm = pendingAuthEmail || sessionEmail(await getAuthSession());
      return finishAuthClinica(emailNorm);
    },
    [finishAuthClinica, pendingAuthEmail],
  );

  const register = useCallback(
    async (payload) => {
      const session = await getAuthSession();
      const google = Boolean(payload.google);
      const googleEmail = google ? sessionEmail(session) : "";
      const emailNorm = normalizeClinicEmail(payload.email || googleEmail);

      if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
        throw new Error("Ingresá un email válido.");
      }
      if (google && googleEmail && googleEmail !== emailNorm) {
        throw new Error("El email tiene que coincidir con la cuenta de Google.");
      }

      if (await emailOcupadoOtroRol(emailNorm, "clinica")) {
        throw new Error(mensajeCuentaExistenteOtroRol("clinica"));
      }

      const estado = await estadoAuthClinica(emailNorm);
      if (estado?.schemaMissing) {
        throw new Error(
          "Falta el esquema de autenticación. Ejecutá supabase/chapitas/92_auth_tutor_clinica.sql en Supabase.",
        );
      }
      if (estado?.tiene_auth) {
        throw new Error("Ese email ya tiene cuenta. Iniciá sesión.");
      }

      const matricula = String(payload.director_matricula || "").trim();
      if (matricula.length < 2) {
        throw new Error(
          "Solo veterinarios matriculados pueden crear una cuenta. Ingresá la matrícula del director técnico.",
        );
      }

      const sinLocal = Boolean(payload.sin_local_comercial);
      const zonas = Array.isArray(payload.zonas_cobertura) ? payload.zonas_cobertura : [];
      if (!sinLocal && !String(payload.direccion || "").trim()) {
        throw new Error("Ingresá la dirección del local o marcá “Sin local comercial”.");
      }
      if (sinLocal && !zonas.length) {
        throw new Error("Seleccioná al menos un departamento como zona de cobertura.");
      }
      if (
        !sinLocal &&
        !String(payload.ciudad || "").trim() &&
        !String(payload.maps_url || "").trim()
      ) {
        throw new Error(
          "Elegí una dirección de la lista, marcá el mapa o cargá coordenadas para completar la ubicación.",
        );
      }
      if (!payload.aceptaLegal) {
        throw new Error(MENSAJE_ACEPTACION_REQUERIDA);
      }

      let needsEmailConfirm = false;
      const claiming = Boolean(estado?.existe && !estado?.tiene_auth);

      if (!google) {
        validarPasswordNueva(
          payload.password,
          payload.passwordConfirm ?? payload.password,
          emailNorm,
        );
        const signed = await signUpEmailPassword(emailNorm, payload.password, {
          rol: "clinica",
          next: "/clinica",
        });
        needsEmailConfirm = !signed.session;
      } else if (!session?.user) {
        throw new Error("No hay sesión de Google. Volvé a intentar el ingreso.");
      }

      let data;
      if (claiming) {
        data = await obtenerClinicaPorEmail(emailNorm);
        if (!data) {
          throw new Error("No encontramos la ficha de la clínica para vincular.");
        }
      } else {
        data = await crearClinicaConDirectorTecnico({
          clinica: {
            nombre: payload.nombre,
            email: emailNorm,
            telefono: payload.telefono,
            direccion: sinLocal ? "" : payload.direccion,
            sin_local_comercial: sinLocal,
            zonas_cobertura: sinLocal ? zonas : [],
            ciudad: sinLocal ? "" : payload.ciudad,
            provincia: payload.provincia,
            descripcion: payload.descripcion,
            especialidades: payload.especialidades,
            maps_url: payload.maps_url,
            termsVersion: TERMS_VERSION,
          },
          director: {
            nombre: payload.director_nombre,
            matricula,
            email: payload.director_email || emailNorm,
          },
        });
      }

      // Cubre las fichas que ya existían y se vinculan al crear la cuenta.
      await registrarAceptacionLegalClinica(data.id);

      if (needsEmailConfirm) {
        return { needsEmailConfirm: true, email: emailNorm };
      }

      const linked = await vincularClinicaAuth();
      persistClinica(data, {
        auth_user_id: linked?.auth_user_id || session?.user?.id || null,
        legacyAuth: false,
      });
      return data;
    },
    [persistClinica],
  );

  const upgradePassword = useCallback(
    async (password, passwordConfirm) => {
      if (!clinica?.email) throw new Error("No hay sesión de clínica.");
      const emailNorm = normalizeClinicEmail(clinica.email);
      validarPasswordNueva(password, passwordConfirm, emailNorm);

      const session = await sesionVigente(await getAuthSession(), emailNorm);
      if (session) {
        await actualizarPasswordSesion(password);
      } else {
        try {
          const signed = await signUpEmailPassword(emailNorm, password, {
            rol: "clinica",
            next: "/clinica",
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
      const linked = await vincularClinicaAuth();
      persistClinica(clinica, { auth_user_id: linked?.auth_user_id, legacyAuth: false });
      return { ok: true };
    },
    [clinica, persistClinica],
  );

  const signInWithGoogle = useCallback(async (from) => {
    await startGoogleOAuth({ rol: "clinica", from, next: from || "/clinica" });
  }, []);

  const refreshClinica = useCallback((next) => {
    if (!next?.id) return;
    if (!readClinicSession()?.id) return;
    writeClinicSession(next);
    setClinica((prev) => {
      if (!prev?.id) return prev;
      return { ...(prev || {}), ...next };
    });
  }, []);

  const signOut = useCallback(async () => {
    sessionGen.current += 1;
    clearClinicSession();
    setClinica(null);
    setMfaRequired(false);
    setPendingAuthEmail("");
    try {
      await cerrarSesionAuth();
    } catch {
      /* ignore */
    }
  }, []);

  return (
    <ClinicAuthContext.Provider
      value={{
        clinica,
        isAuthenticated: Boolean(clinica) && !mfaRequired,
        authLoading,
        mfaRequired,
        pendingAuthEmail,
        needsAuthUpgrade: Boolean(clinica) && !clinica?.auth_user_id,
        signIn,
        signInWithGoogle,
        register,
        verifyMfa,
        upgradePassword,
        hydrateFromAuth,
        refreshClinica,
        signOut,
      }}
    >
      {children}
    </ClinicAuthContext.Provider>
  );
}

export function useClinicAuth() {
  const context = useContext(ClinicAuthContext);
  if (!context) {
    throw new Error("useClinicAuth debe usarse dentro de ClinicAuthProvider");
  }
  return context;
}
