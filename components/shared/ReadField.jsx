/** Campo de solo lectura para fichas de perfil (clínica / tutor). */
export default function ReadField({ label, value, className = "", children }) {
  const empty =
    value == null ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0);

  return (
    <div className={className}>
      <p className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</p>
      {children ? (
        <div className="mt-1">{children}</div>
      ) : (
        <p className="mt-0.5 whitespace-pre-wrap text-sm text-aguara-ink">
          {empty ? "—" : Array.isArray(value) ? value.join(", ") : String(value)}
        </p>
      )}
    </div>
  );
}
