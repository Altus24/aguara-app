/**
 * Primera notificación a la izquierda y la segunda a la derecha.
 * Si una no se muestra, la otra ocupa el ancho.
 */
export default function AvisosSetupFila({ izquierda = null, derecha = null }) {
  if (!izquierda && !derecha) return null;
  return (
    <div className="mb-4 grid items-stretch gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,18rem),1fr))]">
      {izquierda ? <div className="min-w-0 empty:hidden">{izquierda}</div> : null}
      {derecha ? <div className="min-w-0 empty:hidden">{derecha}</div> : null}
    </div>
  );
}
