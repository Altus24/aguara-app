/**
 * Reglas de contraseña para tutores y clínicas.
 * Distinta del email; no se normaliza a minúsculas.
 */

export const PASSWORD_MIN_LENGTH = 8;

export function passwordChecks(password, email = "") {
  const value = String(password || "");
  const emailNorm = String(email || "").trim().toLowerCase();
  return {
    length: value.length >= PASSWORD_MIN_LENGTH,
    lower: /[a-záéíóúñü]/.test(value),
    upper: /[A-ZÁÉÍÓÚÑÜ]/.test(value),
    number: /\d/.test(value),
    distinctFromEmail: Boolean(value) && value.trim().toLowerCase() !== emailNorm,
  };
}

export function passwordEsSegura(password, email = "") {
  const checks = passwordChecks(password, email);
  return checks.length && checks.lower && checks.upper && checks.number && checks.distinctFromEmail;
}

export function mensajePasswordInsegura(password, email = "") {
  const checks = passwordChecks(password, email);
  if (!checks.length) {
    return `La contraseña tiene que tener al menos ${PASSWORD_MIN_LENGTH} caracteres.`;
  }
  if (!checks.lower || !checks.upper) {
    return "La contraseña tiene que incluir mayúsculas y minúsculas.";
  }
  if (!checks.number) {
    return "La contraseña tiene que incluir al menos un número.";
  }
  if (!checks.distinctFromEmail) {
    return "La contraseña no puede ser igual al email.";
  }
  return "";
}

export function validarPasswordNueva(password, confirm, email = "") {
  const msg = mensajePasswordInsegura(password, email);
  if (msg) throw new Error(msg);
  if (String(password || "") !== String(confirm || "")) {
    throw new Error("Las contraseñas no coinciden.");
  }
}

export const PASSWORD_HINT =
  "Mínimo 8 caracteres, con mayúscula, minúscula y un número. No uses el email.";
