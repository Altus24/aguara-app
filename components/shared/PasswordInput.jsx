"use client";

import { useLayoutEffect, useState } from "react";

import { IconEye, IconEyeOff } from "@/components/panel/icons";

/**
 * Input de contraseña con botón para mostrar / ocultar.
 * Acepta las mismas props que un <input>, más className del campo.
 */
export default function PasswordInput({
  className = "",
  id,
  disabled = false,
  ...rest
}) {
  const [visible, setVisible] = useState(false);

  // Al salir de la pantalla (Next la oculta, no la desmonta) vuelve a quedar oculta.
  useLayoutEffect(() => () => setVisible(false), []);

  return (
    <div className="relative">
      <input
        {...rest}
        id={id}
        type={visible ? "text" : "password"}
        disabled={disabled}
        className={`${className} pr-11`.trim()}
      />
      <button
        type="button"
        tabIndex={-1}
        disabled={disabled}
        className="absolute inset-y-0 right-0 inline-flex w-10 items-center justify-center rounded-r-md text-stone-400 transition hover:text-stone-700 disabled:opacity-50"
        aria-label={visible ? "Ocultar contraseña" : "Ver contraseña"}
        title={visible ? "Ocultar contraseña" : "Ver contraseña"}
        onClick={() => setVisible((v) => !v)}
      >
        {visible ? <IconEyeOff className="h-4 w-4" /> : <IconEye className="h-4 w-4" />}
      </button>
    </div>
  );
}
