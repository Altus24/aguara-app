"use client";

export default function GoogleAuthButton({ onClick, disabled, label = "Continuar con Google" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:opacity-50"
    >
      <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4">
        <path
          fill="#4285F4"
          d="M23.49 12.27c0-.82-.07-1.64-.23-2.43H12v4.6h6.46a5.52 5.52 0 0 1-2.4 3.63v3h3.88c2.27-2.09 3.55-5.17 3.55-8.8Z"
        />
        <path
          fill="#34A853"
          d="M12 24c3.24 0 5.97-1.07 7.96-2.93l-3.88-3c-1.08.74-2.47 1.18-4.08 1.18-3.14 0-5.8-2.12-6.75-4.97H1.24v3.09A12 12 0 0 0 12 24Z"
        />
        <path
          fill="#FBBC05"
          d="M5.25 14.28A7.2 7.2 0 0 1 4.87 12c0-.79.14-1.56.38-2.28V6.63H1.24A12 12 0 0 0 0 12c0 1.94.46 3.77 1.24 5.37l4.01-3.09Z"
        />
        <path
          fill="#EA4335"
          d="M12 4.75c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.96 1.14 15.24 0 12 0A12 12 0 0 0 1.24 6.63l4.01 3.09C6.2 6.87 8.86 4.75 12 4.75Z"
        />
      </svg>
      {label}
    </button>
  );
}
