/** Deja el teléfono en dígitos E.164 sin '+' (WhatsApp Cloud API). */
export function telefonoWhatsAppDigits(raw) {
  let digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  if (digits.startsWith("54")) {
    if (!digits.startsWith("549") && digits.length >= 12) {
      digits = `549${digits.slice(2)}`;
    }
    return digits;
  }
  if (digits.length === 10 || digits.length === 11) {
    return `549${digits.replace(/^9/, "")}`;
  }
  return digits;
}
