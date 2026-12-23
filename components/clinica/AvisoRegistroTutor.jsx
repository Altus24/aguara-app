import { DIAS_PLAZO_REGISTRO } from "@/lib/legal";

const boxClass = "rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950";

/** Para los formularios donde la clínica da de alta a un tutor. */
export function AvisoAltaTutorClinica() {
  return (
    <div className={boxClass} role="note">
      <p className="font-semibold">El registro del tutor queda incompleto</p>
      <p className="mt-0.5">
        La clínica no puede aceptar los Términos ni la Política de Privacidad en su nombre. Pedile que
        ingrese al portal y complete su registro: tiene {DIAS_PLAZO_REGISTRO} días, después el portal
        se le bloquea hasta que lo haga.
      </p>
    </div>
  );
}

/** Para la ficha de un tutor que todavía no aceptó. */
export function AvisoTutorSinAceptar({ email, bloqueado, diasRestantes }) {
  const plazo = bloqueado
    ? "Se venció el plazo: su portal está bloqueado hasta que lo complete."
    : `Le ${diasRestantes === 1 ? "queda 1 día" : `quedan ${diasRestantes} días`} antes de que se le bloquee el portal.`;

  return (
    <div className={boxClass} role="status">
      <p className="font-semibold">Registro pendiente: falta aceptar Términos y Privacidad</p>
      <p className="mt-0.5">
        {plazo} Pedile que ingrese{email ? ` con ${email}` : ""}. Si es su primer ingreso, la
        contraseña es el mismo email.
      </p>
    </div>
  );
}
