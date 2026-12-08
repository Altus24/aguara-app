/** Campo de solo lectura para fichas de perfil (clínica / tutor). */
export default function ReadField({ label, value, icon = null, className = "", children }) {
  const empty =
    value == null ||
    (typeof value === "string" && !value.trim()) ||
    (Array.isArray(value) && value.length === 0);

  return (
    <div className={`flex items-start gap-2 ${className}`}>
      {icon ? (
        <span className="mt-0.5 grid size-5 shrink-0 place-items-center text-[#F26419]">
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 leading-tight">
        <p className="text-[10px] font-medium uppercase tracking-wide text-stone-400">{label}</p>
        {children ? (
          <div className="mt-0.5">{children}</div>
        ) : (
          <p className="whitespace-pre-wrap text-sm text-aguara-ink">
            {empty ? "—" : Array.isArray(value) ? value.join(", ") : String(value)}
          </p>
        )}
      </div>
    </div>
  );
}
