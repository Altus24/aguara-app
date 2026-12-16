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
  clearClinicSession,
  normalizeClinicEmail,
  readClinicSession,
  writeClinicSession,
} from "@/lib/chapitas/clinicSession";
import {
  crearClinicaConDirectorTecnico,
  obtenerClinica,
  obtenerClinicaPorEmail,
} from "@/lib/chapitas/clinicas";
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
  /** Evita que un fetch en vuelo vuelva a escribir la sesión después de cerrar. */
  const sessionGen = useRef(0);

  useEffect(() => {
    let cancelled = false;
    const cached = readClinicSession();
    const genAtStart = sessionGen.current;

    // Sin sesión: salir del loading al toque (el panel redirige al login).
    if (!cached?.id) {
      setClinica(null);
      setAuthLoading(false);
      return undefined;
    }

    // Con sesión: pintar de inmediato con caché; refrescar en background.
    setClinica(cached);
    setAuthLoading(false);

    async function refresh() {
      try {
        const fresh = await withTimeout(obtenerClinica(cached.id), 8000);
        if (cancelled || genAtStart !== sessionGen.current) return;
        if (!fresh) {
          clearClinicSession();
          setClinica(null);
        } else {
          writeClinicSession(fresh);
          setClinica(fresh);
        }
      } catch {
        // Red/API/timeout: mantener caché temporal.
      }
    }

    refresh();
    return () => {
      cancelled = true;
    };
  }, []);

  const signIn = useCallback(async (email, password) => {
    const emailNorm = normalizeClinicEmail(email);
    const passwordNorm = String(password || "").trim().toLowerCase();

    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      throw new Error("Ingresá un email válido.");
    }

    // Temporal: la contraseña es el mismo email.
    if (passwordNorm !== emailNorm) {
      throw new Error("Credenciales incorrectas.");
    }

    const data = await obtenerClinicaPorEmail(emailNorm);
    if (!data) {
      throw new Error(
        "No encontramos una clínica con ese email. Registrate primero.",
      );
    }
    if (clinicaEstaRechazada(data)) {
      throw new Error(
        "Este perfil fue rechazado por Aguará. Contactanos si necesitás reintentar el alta.",
      );
    }

    writeClinicSession(data);
    setClinica(data);
    return data;
  }, []);

  const register = useCallback(async (payload) => {
    const emailNorm = normalizeClinicEmail(payload.email);
    const passwordNorm = String(payload.password || "").trim().toLowerCase();

    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      throw new Error("Ingresá un email válido.");
    }
    if (passwordNorm !== emailNorm) {
      throw new Error("Por ahora la contraseña debe ser el mismo email.");
    }

    const matricula = String(payload.director_matricula || "").trim();
    if (matricula.length < 2) {
      throw new Error("Solo veterinarios matriculados pueden crear una cuenta. Ingresá la matrícula del director técnico.");
    }

    const sinLocal = Boolean(payload.sin_local_comercial);
    const zonas = Array.isArray(payload.zonas_cobertura)
      ? payload.zonas_cobertura
      : [];
    if (!sinLocal && !String(payload.direccion || "").trim()) {
      throw new Error("Ingresá la dirección del local o marcá “Sin local comercial”.");
    }
    if (sinLocal && !zonas.length) {
      throw new Error("Seleccioná al menos un departamento como zona de cobertura.");
    }
    if (!sinLocal && !String(payload.ciudad || "").trim() && !String(payload.maps_url || "").trim()) {
      throw new Error(
        "Elegí una dirección de la lista, marcá el mapa o cargá coordenadas para completar la ubicación.",
      );
    }

    const data = await crearClinicaConDirectorTecnico({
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
      },
      director: {
        nombre: payload.director_nombre,
        matricula,
        email: payload.director_email || emailNorm,
      },
    });

    writeClinicSession(data);
    setClinica(data);
    return data;
  }, []);

  const refreshClinica = useCallback((next) => {
    if (!next?.id) return;
    // No rehidratar si ya no hay sesión (p. ej. poll en vuelo tras cerrar sesión).
    if (!readClinicSession()?.id) return;
    writeClinicSession(next);
    setClinica((prev) => {
      if (!prev?.id) return prev;
      return { ...(prev || {}), ...next };
    });
  }, []);

  const signOut = useCallback(() => {
    sessionGen.current += 1;
    clearClinicSession();
    setClinica(null);
  }, []);

  return (
    <ClinicAuthContext.Provider
      value={{
        clinica,
        isAuthenticated: Boolean(clinica),
        authLoading,
        signIn,
        register,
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
