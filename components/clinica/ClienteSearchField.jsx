"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import { fieldClass } from "@/components/clinica/ui";

function etiquetaCliente(c) {
  const nombre = String(c?.nombre_completo || "").trim() || "Sin nombre";
  const extra = [c?.telefono, c?.dni, c?.email].map((v) => String(v || "").trim()).filter(Boolean);
  return extra.length ? `${nombre} · ${extra.join(" · ")}` : nombre;
}

function coincide(c, q) {
  if (!q) return true;
  const haystack = [c.nombre_completo, c.telefono, c.dni, c.email]
    .map((v) => String(v || "").toLowerCase())
    .join(" ");
  return haystack.includes(q);
}

/**
 * Buscador / combobox de clientes de la clínica.
 */
export default function ClienteSearchField({
  id = "cliente-search",
  clientes = [],
  value = "",
  onChange,
  disabled = false,
  required = false,
  placeholder = "Buscar por nombre, teléfono, DNI o email…",
}) {
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = useMemo(
    () => (clientes || []).find((c) => c.id === value) || null,
    [clientes, value],
  );

  useEffect(() => {
    if (selected) setQuery(etiquetaCliente(selected));
    else if (!value) setQuery("");
  }, [selected, value]);

  useEffect(() => {
    function onDocClick(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const filtrados = useMemo(() => {
    const q = query.trim().toLowerCase();
    // Si el query es exactamente la etiqueta del seleccionado, mostrar todos al abrir.
    if (selected && query === etiquetaCliente(selected)) {
      return (clientes || []).slice(0, 40);
    }
    const list = (clientes || []).filter((c) => coincide(c, q));
    return list.slice(0, 40);
  }, [clientes, query, selected]);

  function elegir(c) {
    onChange?.(c.id);
    setQuery(etiquetaCliente(c));
    setOpen(false);
  }

  function limpiar() {
    onChange?.("");
    setQuery("");
    setOpen(true);
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="flex gap-2">
        <input
          id={id}
          type="search"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          disabled={disabled}
          required={required && !value}
          className={fieldClass}
          placeholder={placeholder}
          value={query}
          onChange={(e) => {
            const next = e.target.value;
            setQuery(next);
            setOpen(true);
            if (selected && next !== etiquetaCliente(selected)) {
              onChange?.("");
            }
          }}
          onFocus={() => {
            if (!disabled) setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") setOpen(false);
            if (e.key === "Enter" && open && filtrados[0]) {
              e.preventDefault();
              elegir(filtrados[0]);
            }
          }}
        />
        {value && !disabled ? (
          <button
            type="button"
            className="shrink-0 rounded-md border border-stone-300 px-2 text-xs text-stone-600 hover:bg-stone-50"
            onClick={limpiar}
          >
            Limpiar
          </button>
        ) : null}
      </div>

      {/* Valor oculto para validación HTML required en forms legacy */}
      <input type="hidden" value={value || ""} readOnly />

      {open && !disabled ? (
        <ul
          id={`${id}-list`}
          role="listbox"
          className="absolute z-30 mt-1 max-h-56 w-full overflow-auto rounded-md border border-stone-200 bg-white py-1 shadow-lg"
        >
          {filtrados.length === 0 ? (
            <li className="px-3 py-2 text-sm text-stone-500">Sin coincidencias.</li>
          ) : (
            filtrados.map((c) => (
              <li key={c.id} role="option" aria-selected={c.id === value}>
                <button
                  type="button"
                  className={`block w-full px-3 py-2 text-left text-sm hover:bg-[#fff4eb] ${
                    c.id === value ? "bg-[#fff4eb] font-medium text-[#f37021]" : "text-stone-800"
                  }`}
                  onClick={() => elegir(c)}
                >
                  <span className="block truncate">{c.nombre_completo || "Sin nombre"}</span>
                  {[c.telefono, c.dni, c.email].filter(Boolean).length ? (
                    <span className="mt-0.5 block truncate text-xs text-stone-500">
                      {[c.telefono, c.dni, c.email].filter(Boolean).join(" · ")}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
