"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

import { RAZA_OTRA, esRazaOtra, razasParaEspecie } from "@/lib/chapitas/razas";

function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * Selector de raza con búsqueda mientras se escribe.
 * Misma lógica de catálogo + “Otra raza” que los formularios de clínica/tutor.
 */
export default function RazaCombobox({
  id,
  value = "",
  especie,
  options,
  onChange,
  fieldClass =
    "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500",
  placeholder = "Buscar raza…",
  emptyOptionLabel = "Sin especificar",
}) {
  const listId = useId();
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const razas = Array.isArray(options) ? options : razasParaEspecie(especie);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);

  const razaActual = String(value || "");
  const razaFueraDeLista = Boolean(razaActual) && !razas.includes(razaActual);
  const selectedCatalog =
    esRazaOtra(razaActual) || razaFueraDeLista ? RAZA_OTRA : razaActual;
  const mostrarRazaLibre = selectedCatalog === RAZA_OTRA;
  const displayClosed = selectedCatalog || "";

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return razas;
    return razas.filter((raza) => normalizeSearch(raza).includes(q));
  }, [razas, query]);

  const items = useMemo(
    () => [
      { value: "", label: emptyOptionLabel },
      ...filtered.map((raza) => ({ value: raza, label: raza })),
    ],
    [filtered, emptyOptionLabel],
  );

  useEffect(() => {
    if (!open) return;
    setHighlight(0);
  }, [query, open, especie]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event) {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, [open]);

  function selectRaza(next) {
    onChange?.(next);
    setOpen(false);
    setQuery("");
  }

  function openList() {
    setQuery("");
    setOpen(true);
    setHighlight(0);
  }

  function handleKeyDown(event) {
    if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
      event.preventDefault();
      openList();
      return;
    }
    if (!open) return;

    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      setQuery("");
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((i) => Math.min(i + 1, Math.max(items.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((i) => Math.max(i - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = items[highlight];
      if (item) selectRaza(item.value);
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && items[highlight] ? `${listId}-opt-${highlight}` : undefined}
          autoComplete="off"
          value={open ? query : displayClosed}
          placeholder={placeholder}
          onFocus={openList}
          onClick={openList}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          className={fieldClass}
        />
        {displayClosed && !open ? (
          <button
            type="button"
            className="absolute inset-y-0 right-0 px-3 text-sm text-stone-400 hover:text-stone-600"
            aria-label="Quitar raza"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              selectRaza("");
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        ) : null}
      </div>

      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-40 mt-1 max-h-56 w-full overflow-auto rounded-md border border-stone-200 bg-white py-1 shadow-lg"
        >
          {items.length === 0 ? (
            <li className="px-3 py-2 text-sm text-stone-500">Sin coincidencias</li>
          ) : (
            items.map((item, index) => {
              const active = index === highlight;
              const selected = item.value === selectedCatalog;
              return (
                <li
                  key={`${item.value || "__empty"}-${index}`}
                  id={`${listId}-opt-${index}`}
                  role="option"
                  aria-selected={selected}
                  className={`cursor-pointer px-3 py-2 text-sm ${
                    active ? "bg-orange-50 text-orange-900" : "text-stone-800"
                  } ${selected ? "font-medium" : ""}`}
                  onMouseEnter={() => setHighlight(index)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectRaza(item.value);
                  }}
                >
                  {item.label}
                </li>
              );
            })
          )}
        </ul>
      ) : null}

      {mostrarRazaLibre ? (
        <input
          id={id ? `${id}-otra` : undefined}
          className={`${fieldClass} mt-2`}
          value={esRazaOtra(razaActual) ? "" : razaActual}
          onChange={(e) =>
            onChange?.(e.target.value.trim() ? e.target.value : RAZA_OTRA)
          }
          placeholder="Escribí la raza"
          aria-label="Especificar otra raza"
        />
      ) : null}
    </div>
  );
}
