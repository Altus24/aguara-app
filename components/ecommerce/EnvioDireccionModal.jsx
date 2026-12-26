"use client";

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import HelpHint from "@/components/shared/HelpHint";
import {
  ciudadesDeProvincia,
  provinciaPorDefecto,
  provinciasDisponibles,
} from "@/lib/chapitas/ubicacionesAr";
import {
  emptyDireccionEnvio,
  validarDireccionEnvio,
} from "@/lib/ecommerce/direccionEnvio";
import { primaryButtonClass, secondaryButtonClass } from "@/components/ui/form";

function FloatField({
  id,
  label,
  value,
  onChange,
  error,
  as = "input",
  children,
  className = "",
  inputClassName = "",
  ...props
}) {
  const filled = String(value || "").trim().length > 0;
  const controlClass = `peer h-[3.35rem] w-full rounded-xl border bg-stone-50 px-3 pb-2 pt-5 text-sm text-aguara-ink outline-none transition ${
    error
      ? "border-red-300 focus:border-red-400 focus:ring-4 focus:ring-red-100"
      : "border-stone-200 focus:border-aguara-orange focus:bg-white focus:ring-4 focus:ring-aguara-orange/15"
  } ${inputClassName}`;

  return (
    <label className={`relative block ${className}`} htmlFor={id}>
      {as === "select" ? (
        <select
          id={id}
          value={value}
          onChange={onChange}
          className={`${controlClass} appearance-none pr-9`}
          {...props}
        >
          {children}
        </select>
      ) : (
        <input
          id={id}
          value={value}
          onChange={onChange}
          className={controlClass}
          placeholder=" "
          {...props}
        />
      )}
      <span
        className={`pointer-events-none absolute left-3 text-stone-400 transition ${
          filled || as === "select"
            ? "top-1.5 text-[11px]"
            : "top-1/2 -translate-y-1/2 text-sm peer-focus:top-1.5 peer-focus:translate-y-0 peer-focus:text-[11px]"
        }`}
      >
        {label}
      </span>
      {as === "select" ? (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-stone-400">
          <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
            <path d="M5.3 7.3 10 12l4.7-4.7 1.4 1.4L10 14.8 3.9 8.7z" />
          </svg>
        </span>
      ) : null}
      {error ? <span className="mt-1 block text-xs text-red-700">{error}</span> : null}
    </label>
  );
}

function EnvioDireccionModalForm({ initialValue, onCancel, onSave }) {
  const [form, setForm] = useState(() => ({
    ...emptyDireccionEnvio(),
    provincia: provinciaPorDefecto(),
    ...(initialValue || {}),
  }));
  const [errors, setErrors] = useState({});

  const provincias = useMemo(() => provinciasDisponibles(), []);
  const ciudades = useMemo(
    () => ciudadesDeProvincia(form.provincia),
    [form.provincia],
  );

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCancel?.();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onCancel]);

  function update(key) {
    return (event) => {
      const value = event.target.value;
      setForm((prev) => {
        const next = { ...prev, [key]: value };
        if (key === "provincia") {
          const nextCiudades = ciudadesDeProvincia(value);
          if (next.ciudad && !nextCiudades.includes(next.ciudad)) {
            next.ciudad = "";
          }
        }
        return next;
      });
      setErrors((prev) => {
        if (!prev[key] && !(key === "provincia" && prev.ciudad)) return prev;
        const next = { ...prev };
        delete next[key];
        if (key === "provincia") delete next.ciudad;
        return next;
      });
    };
  }

  function handleSubmit(event) {
    event.preventDefault();
    const nextErrors = validarDireccionEnvio(form);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    onSave?.({
      ...form,
      pais: "Argentina",
      nombre: form.nombre.trim(),
      apellidos: form.apellidos.trim(),
      direccion: form.direccion.trim(),
      instrucciones: form.instrucciones.trim(),
      codigoPostal: form.codigoPostal.trim(),
      ciudad: form.ciudad.trim(),
      provincia: form.provincia.trim(),
      telefono: form.telefono.trim(),
    });
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="envio-direccion-title"
      onClick={onCancel}
    >
      <div
        className="flex max-h-[96dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-stone-100 px-5 py-4">
          <h2
            id="envio-direccion-title"
            className="text-lg font-semibold tracking-tight text-aguara-ink"
          >
            Agregar dirección
          </h2>
          <button
            type="button"
            onClick={onCancel}
            className="grid size-8 place-items-center rounded-full text-stone-400 transition hover:bg-stone-100 hover:text-aguara-ink"
            aria-label="Cerrar"
          >
            <svg viewBox="0 0 20 20" className="size-4" fill="currentColor" aria-hidden>
              <path d="M5.3 4.2 10 8.9l4.7-4.7 1.1 1.1L11.1 10l4.7 4.7-1.1 1.1L10 11.1l-4.7 4.7-1.1-1.1L8.9 10 4.2 5.3z" />
            </svg>
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="space-y-3 overflow-y-auto px-5 py-4">
            <FloatField
              id="envio-pais"
              label="País / Región"
              as="select"
              value={form.pais}
              onChange={update("pais")}
            >
              <option value="Argentina">Argentina</option>
            </FloatField>

            <div className="grid gap-3 sm:grid-cols-2">
              <FloatField
                id="envio-nombre"
                label="Nombre"
                value={form.nombre}
                onChange={update("nombre")}
                error={errors.nombre}
                autoComplete="given-name"
              />
              <FloatField
                id="envio-apellidos"
                label="Apellidos"
                value={form.apellidos}
                onChange={update("apellidos")}
                error={errors.apellidos}
                autoComplete="family-name"
              />
            </div>

            <FloatField
              id="envio-direccion"
              label="Dirección"
              value={form.direccion}
              onChange={update("direccion")}
              error={errors.direccion}
              autoComplete="street-address"
            />

            <FloatField
              id="envio-instrucciones"
              label="Instrucciones adicionales (opcional)"
              value={form.instrucciones}
              onChange={update("instrucciones")}
              autoComplete="off"
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <FloatField
                id="envio-cp"
                label="Código postal"
                value={form.codigoPostal}
                onChange={update("codigoPostal")}
                error={errors.codigoPostal}
                autoComplete="postal-code"
                inputMode="numeric"
              />
              <FloatField
                id="envio-ciudad"
                label="Ciudad"
                as="select"
                value={form.ciudad}
                onChange={update("ciudad")}
                error={errors.ciudad}
                autoComplete="address-level2"
              >
                <option value=""> </option>
                {ciudades.map((ciudad) => (
                  <option key={ciudad} value={ciudad}>
                    {ciudad}
                  </option>
                ))}
              </FloatField>
              <FloatField
                id="envio-provincia"
                label="Provincia / Estado"
                as="select"
                value={form.provincia}
                onChange={update("provincia")}
                error={errors.provincia}
                autoComplete="address-level1"
              >
                {provincias.map((provincia) => (
                  <option key={provincia} value={provincia}>
                    {provincia}
                  </option>
                ))}
              </FloatField>
            </div>

            <div className="relative">
              <FloatField
                id="envio-telefono"
                label="Teléfono"
                value={form.telefono}
                onChange={update("telefono")}
                error={errors.telefono}
                autoComplete="tel"
                inputMode="tel"
                inputClassName="pr-10"
              />
              <span className="absolute right-3 top-[1.05rem]">
                <HelpHint text="Lo usamos para coordinar el envío a domicilio." />
              </span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 border-t border-stone-100 px-5 py-4">
            <button type="button" className={secondaryButtonClass} onClick={onCancel}>
              Cancelar
            </button>
            <button type="submit" className={primaryButtonClass}>
              Guardar dirección
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}

export default function EnvioDireccionModal({
  open,
  initialValue,
  onCancel,
  onSave,
}) {
  if (!open || typeof document === "undefined") return null;
  return (
    <EnvioDireccionModalForm
      initialValue={initialValue}
      onCancel={onCancel}
      onSave={onSave}
    />
  );
}
