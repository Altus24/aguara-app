import {
  cerrarRecuperacion,
  enPaginaRestablecer,
  recuperacionPendiente,
} from "@/lib/chapitas/recoverySession";
import { supabase } from "@/lib/chapitas/supabaseClient";

const OAUTH_ROL_KEY = "aguara_oauth_rol";
const OAUTH_FROM_KEY = "aguara_oauth_from";

export function missingAuthSchema(error) {
  return /auth_user_id|vincular_tutor_auth|vincular_clinica_auth|email_ocupado_otro_rol|tutor_auth_estado|clinica_auth_estado|schema cache|does not exist/i.test(
    error?.message || "",
  );
}

export function authSchemaMissingError() {
  return new Error(
    "Falta el esquema de autenticación. Ejecutá supabase/chapitas/92_auth_tutor_clinica.sql en Supabase.",
  );
}

export function safeInternalPath(value, fallback) {
  const raw = String(value || "").trim();
  if (!raw.startsWith("/") || raw.startsWith("//")) return fallback;
  return raw;
}

export function authCallbackUrl({ rol, next, includeQuery = true } = {}) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  if (!includeQuery) return `${origin}/auth/callback`;
  const qs = new URLSearchParams();
  if (rol) qs.set("rol", rol);
  if (next) qs.set("next", next);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return `${origin}/auth/callback${suffix}`;
}

export function rememberOAuthIntent({ rol, from } = {}) {
  if (typeof window === "undefined") return;
  try {
    if (rol) window.sessionStorage.setItem(OAUTH_ROL_KEY, rol);
    if (from) window.sessionStorage.setItem(OAUTH_FROM_KEY, from);
    else window.sessionStorage.removeItem(OAUTH_FROM_KEY);
  } catch {
    /* ignore */
  }
}

export function readOAuthIntent() {
  if (typeof window === "undefined") return { rol: "", from: "" };
  try {
    return {
      rol: window.sessionStorage.getItem(OAUTH_ROL_KEY) || "",
      from: window.sessionStorage.getItem(OAUTH_FROM_KEY) || "",
    };
  } catch {
    return { rol: "", from: "" };
  }
}

export function clearOAuthIntent() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(OAUTH_ROL_KEY);
    window.sessionStorage.removeItem(OAUTH_FROM_KEY);
  } catch {
    /* ignore */
  }
}

export async function getAuthSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (enPaginaRestablecer()) return null;
  if (data.session && recuperacionPendiente()) {
    await cerrarRecuperacion(supabase);
    return null;
  }
  return data.session ?? null;
}

/**
 * Comprueba contra el servidor una sesión guardada antes de usarla para cambiar la contraseña.
 * Puede ser de un usuario ya borrado ("User from sub claim in JWT does not exist") o, si se pasa
 * `email`, de otra cuenta abierta en este navegador. En esos casos la descarta y devuelve null.
 */
export async function sesionVigente(session, email = "") {
  if (!session) return null;
  const { data, error } = await supabase.auth.getUser();
  // Un corte de red o un error del servidor no invalida la sesión.
  if (error && ![401, 403, 404].includes(error.status) && error.name !== "AuthSessionMissingError") {
    throw new Error(traducirErrorAuth(error));
  }
  if (data?.user && (!email || sessionEmail(data.user) === email)) return session;
  await supabase.auth.signOut({ scope: "local" });
  return null;
}

/** Antes de iniciar otro flujo de Auth, para no arrastrar una recuperación a medias. */
async function descartarRecuperacion() {
  if (recuperacionPendiente()) await cerrarRecuperacion(supabase);
}

export async function getAuthUser() {
  const session = await getAuthSession();
  return session?.user ?? null;
}

export function sessionEmail(sessionOrUser) {
  const email =
    sessionOrUser?.email ||
    sessionOrUser?.user?.email ||
    sessionOrUser?.user_metadata?.email ||
    "";
  return String(email).trim().toLowerCase();
}

/** PostgREST a veces devuelve `json` como texto; sin parsear, `data.id` queda vacío. */
export function parseRpcJson(data) {
  if (data == null) return data;
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  return data;
}

function rpcFlagTrue(data) {
  const value = parseRpcJson(data);
  return value === true || value === "true" || value === "t";
}

/** Tras el enlace del mail, PKCE puede tardar un instante en dejar la sesión. */
export async function esperarSesionAuth({ attempts = 10, delayMs = 200 } = {}) {
  for (let i = 0; i < attempts; i += 1) {
    const session = await getAuthSession();
    if (session?.user) return session;
    await new Promise((resolve) => setTimeout(resolve, delayMs));
  }
  return getAuthSession();
}

export async function mfaPendiente() {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) return false;
  return data?.nextLevel === "aal2" && data?.currentLevel !== "aal2";
}

export async function listarFactoresTotp() {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return (data?.totp || []).filter((f) => f.status === "verified");
}

export async function verificarCodigoMfa(code) {
  const factors = await listarFactoresTotp();
  const factor = factors[0];
  if (!factor) throw new Error("No hay un segundo factor activo en esta cuenta.");
  const challenge = await supabase.auth.mfa.challenge({ factorId: factor.id });
  if (challenge.error) throw challenge.error;
  const verified = await supabase.auth.mfa.verify({
    factorId: factor.id,
    challengeId: challenge.data.id,
    code: String(code || "").trim(),
  });
  if (verified.error) throw new Error("Código incorrecto. Probá de nuevo.");
  return verified.data;
}

export async function iniciarAltaTotp() {
  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "Aguará",
  });
  if (error) throw error;
  return data;
}

export async function confirmarAltaTotp(factorId, code) {
  const challenge = await supabase.auth.mfa.challenge({ factorId });
  if (challenge.error) throw challenge.error;
  const verified = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.data.id,
    code: String(code || "").trim(),
  });
  if (verified.error) throw new Error("Código incorrecto. Revisá la app autenticadora.");
  return verified.data;
}

export async function desactivarTotp(factorId) {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

export async function emailOcupadoOtroRol(email, rol) {
  const { data, error } = await supabase.rpc("email_ocupado_otro_rol", {
    p_email: email,
    p_rol: rol,
  });
  if (error) {
    if (missingAuthSchema(error)) throw authSchemaMissingError();
    throw error;
  }
  return rpcFlagTrue(data);
}

export async function estadoAuthTutor(email) {
  const { data, error } = await supabase.rpc("tutor_auth_estado", { p_email: email });
  if (error) {
    if (missingAuthSchema(error)) return { existe: false, schemaMissing: true };
    throw error;
  }
  const parsed = parseRpcJson(data);
  return parsed && typeof parsed === "object" ? parsed : { existe: false };
}

export async function estadoAuthClinica(email) {
  const { data, error } = await supabase.rpc("clinica_auth_estado", { p_email: email });
  if (error) {
    if (missingAuthSchema(error)) return { existe: false, schemaMissing: true };
    throw error;
  }
  const parsed = parseRpcJson(data);
  return parsed && typeof parsed === "object" ? parsed : { existe: false };
}

/**
 * Situación de un email antes de pedir el enlace de recuperación, según la pestaña elegida.
 * Devuelve "ok" | "sin_password" | "otro_rol" | "no_registrado".
 */
export async function estadoCuentaParaRecuperar(email, rol) {
  const [consultarRol, consultarOtroRol] =
    rol === "clinica"
      ? [estadoAuthClinica, estadoAuthTutor]
      : [estadoAuthTutor, estadoAuthClinica];
  const cuenta = await consultarRol(email);
  // Sin la migración 92 no se puede consultar: no se bloquea el envío.
  if (cuenta.schemaMissing || cuenta.tiene_auth) return "ok";
  if (cuenta.existe) return "sin_password";
  return (await consultarOtroRol(email)).existe ? "otro_rol" : "no_registrado";
}

export async function vincularTutorAuth() {
  const { data, error } = await supabase.rpc("vincular_tutor_auth");
  if (error) {
    if (missingAuthSchema(error)) throw authSchemaMissingError();
    throw new Error(error.message || "No se pudo vincular la cuenta de tutor.");
  }
  const parsed = parseRpcJson(data);
  return parsed && typeof parsed === "object" ? parsed : { id: null };
}

export async function vincularClinicaAuth() {
  const { data, error } = await supabase.rpc("vincular_clinica_auth");
  if (error) {
    if (missingAuthSchema(error)) throw authSchemaMissingError();
    throw new Error(error.message || "No se pudo vincular la cuenta de clínica.");
  }
  const parsed = parseRpcJson(data);
  return parsed && typeof parsed === "object" ? parsed : { id: null };
}

export async function signUpEmailPassword(email, password, { rol, next } = {}) {
  await descartarRecuperacion();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      emailRedirectTo: authCallbackUrl({ rol, next }),
      data: { aguara_rol: rol || null },
    },
  });
  if (error) throw new Error(traducirErrorAuth(error));
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error("Ese email ya tiene cuenta. Iniciá sesión.");
  }
  return data;
}

export async function signInEmailPassword(email, password) {
  await descartarRecuperacion();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function startGoogleOAuth({ rol, from } = {}) {
  await descartarRecuperacion();
  rememberOAuthIntent({ rol, from });
  // Sin query string: Supabase compara el redirectTo exacto contra la allow list.
  // El rol y el destino quedan en sessionStorage (rememberOAuthIntent).
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: authCallbackUrl({ includeQuery: false }),
      queryParams: { prompt: "select_account" },
    },
  });
  if (error) throw new Error(traducirErrorAuth(error));
}

export async function pedirResetPassword(email, rol) {
  await descartarRecuperacion();
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const redirectTo = `${origin}/restablecer${rol ? `?rol=${encodeURIComponent(rol)}` : ""}`;
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
  if (error) throw new Error(traducirErrorAuth(error));
}

export async function actualizarPasswordSesion(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw new Error(traducirErrorAuth(error));
}

export async function cerrarSesionAuth() {
  await supabase.auth.signOut();
}

export function traducirErrorAuth(error) {
  const msg = String(error?.message || error || "");
  if (/invalid login credentials/i.test(msg)) return "Credenciales incorrectas.";
  if (/email not confirmed/i.test(msg)) {
    return "Confirmá tu email antes de ingresar. Revisá la bandeja de entrada.";
  }
  if (/user already registered/i.test(msg)) return "Ese email ya tiene cuenta. Iniciá sesión.";
  if (/password/i.test(msg) && /least|weak|short/i.test(msg)) {
    return "La contraseña no cumple los requisitos de seguridad.";
  }
  if (/rate limit|too many/i.test(msg)) return "Demasiados intentos. Esperá un momento.";
  if (/sub claim|session.*(missing|not found)/i.test(msg)) {
    return "Tu sesión quedó vencida. Cerrá sesión, volvé a ingresar y probá de nuevo.";
  }
  if (/provider is not enabled|unsupported provider/i.test(msg)) {
    return "El ingreso con Google todavía no está habilitado. Pedile a Aguará que lo active en Supabase.";
  }
  return msg || "No se pudo completar la autenticación.";
}

export function mensajeCuentaExistenteOtroRol(rolPedido) {
  return rolPedido === "clinica"
    ? "Ese email ya está registrado como tutor. Usá otro email para la clínica."
    : "Ese email ya está registrado como clínica. Usá otro email para el tutor.";
}
