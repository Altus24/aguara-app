"use client";

import {
  Children,
  Fragment,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { useAnchoredPopover, useMobileSearchUi } from "@/components/ui/useAnchoredPopover";

function normalizeSearch(value) {
  return String(value || "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim();
}

function textFromChildren(children) {
  if (children == null || children === false) return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(textFromChildren).join("");
  if (isValidElement(children)) return textFromChildren(children.props.children);
  return "";
}

function collectOptions(children, into = []) {
  Children.forEach(children, (child) => {
    if (child == null || child === false || child === true) return;
    if (!isValidElement(child)) return;
    if (child.type === Fragment) {
      collectOptions(child.props.children, into);
      return;
    }
    if (child.type === "option") {
      const label = textFromChildren(child.props.children);
      const rawValue = child.props.value;
      const value =
        rawValue !== undefined && rawValue !== null ? String(rawValue) : label;
      into.push({
        value,
        label: label || value,
        disabled: Boolean(child.props.disabled),
      });
      return;
    }
    if (child.props?.children) collectOptions(child.props.children, into);
  });
  return into;
}

function emitChange(onChange, next, name) {
  if (!onChange) return;
  onChange({
    target: { value: next, name },
    currentTarget: { value: next, name },
  });
}

function widthClasses(className) {
  return String(className || "")
    .split(/\s+/)
    .filter((token) => {
      const bare = token.startsWith("!") ? token.slice(1) : token;
      return /(^|:)(w-|min-w-|max-w-)/.test(bare);
    })
    .join(" ");
}

const defaultFieldClass =
  "w-full rounded-md border border-gray-300 px-3 py-2 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500";

const searchFieldClass =
  "w-full rounded-md border border-stone-300 bg-white px-3 py-2 text-base text-aguara-ink outline-none placeholder:text-stone-400 focus:border-aguara-orange focus:ring-2 focus:ring-aguara-orange/20";

/**
 * Desplegable con lista propia, mismo diseño que el selector de raza.
 * Acepta elementos option para unificar formularios sin el picker nativo.
 * En mobile muestra un buscador dentro de la lista.
 */
const OptionCombobox = forwardRef(function OptionCombobox(
  {
    id,
    name,
    value,
    defaultValue = "",
    onChange,
    onBlur,
    options,
    children,
    className,
    fieldClass,
    placeholder,
    required = false,
    disabled = false,
    autoFocus = false,
    defaultOpen = false,
    allowClear = false,
    clearLabel = "Quitar selección",
    emptyLabel = "Sin coincidencias",
    "aria-label": ariaLabel,
  },
  ref,
) {
  const listId = useId();
  const rootRef = useRef(null);
  const anchorRef = useRef(null);
  const inputRef = useRef(null);
  const searchRef = useRef(null);
  const listRef = useRef(null);
  const hiddenRef = useRef(null);
  const openRef = useRef(false);
  const isControlled = value !== undefined;
  const [innerValue, setInnerValue] = useState(String(defaultValue ?? ""));
  const current = isControlled ? String(value ?? "") : innerValue;
  const [open, setOpen] = useState(() => Boolean(defaultOpen) && !disabled);
  const [query, setQuery] = useState("");
  const [highlight, setHighlight] = useState(0);
  const mobileSearch = useMobileSearchUi();
  const popoverBox = useAnchoredPopover(open, anchorRef, { maxHeight: 320 });

  openRef.current = open;

  const parsedOptions = useMemo(() => {
    if (Array.isArray(options)) {
      return options.map((item) =>
        typeof item === "string"
          ? { value: item, label: item, disabled: false }
          : {
              value: String(item?.value ?? ""),
              label: String(item?.label ?? item?.value ?? ""),
              disabled: Boolean(item?.disabled),
            },
      );
    }
    return collectOptions(children);
  }, [options, children]);

  const selected = parsedOptions.find((item) => item.value === current) || null;
  const emptyOption = parsedOptions.find((item) => item.value === "");
  // Vacío: placeholder (como raza). El label de la opción vacía queda para la lista.
  const displayClosed =
    current === "" ? "" : selected?.label || current;
  const inputPlaceholder =
    placeholder || emptyOption?.label || "Buscar…";
  const inputClassName = className || fieldClass || defaultFieldClass;

  const filtered = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return parsedOptions;
    return parsedOptions.filter((item) => {
      if (item.value === "") return true;
      return normalizeSearch(item.label).includes(q);
    });
  }, [parsedOptions, query]);

  useEffect(() => {
    if (!open) return;
    setHighlight(0);
  }, [query, open]);

  useEffect(() => {
    if (!open || !mobileSearch) return undefined;
    const timer = window.setTimeout(() => {
      searchRef.current?.focus();
    }, 20);
    return () => window.clearTimeout(timer);
  }, [open, mobileSearch]);

  useEffect(() => {
    if (!open) return undefined;
    function onPointerDown(event) {
      const target = event.target;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
      setQuery("");
    }
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [open]);

  function setRefs(node) {
    hiddenRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  }

  function selectValue(next) {
    const normalized = String(next ?? "");
    if (!isControlled) setInnerValue(normalized);
    emitChange(onChange, normalized, name);
    setOpen(false);
    setQuery("");
  }

  function closeList() {
    setOpen(false);
    setQuery("");
  }

  function openList() {
    if (disabled) return;
    if (!openRef.current) {
      setQuery("");
      setHighlight(0);
      setOpen(true);
    }
  }

  function handleKeyDown(event) {
    if (disabled) return;
    if (!open && (event.key === "ArrowDown" || event.key === "Enter")) {
      event.preventDefault();
      openList();
      return;
    }
    if (!open) return;

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeList();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlight((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlight((i) => Math.max(i - 1, 0));
      return;
    }
    if (event.key === "Enter") {
      event.preventDefault();
      const item = filtered[highlight];
      if (item && !item.disabled) selectValue(item.value);
    }
  }

  function handleSearchChange(next) {
    setQuery(next);
    if (!open) setOpen(true);
  }

  const list =
    open && popoverBox && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={listRef}
            data-aguara-popover=""
            className="overflow-hidden rounded-md border border-stone-200 bg-white shadow-lg"
            style={popoverBox}
          >
            {mobileSearch ? (
              <div className="border-b border-stone-100 p-2">
                <input
                  ref={searchRef}
                  type="search"
                  enterKeyHint="search"
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck={false}
                  value={query}
                  placeholder={inputPlaceholder}
                  aria-label={inputPlaceholder}
                  aria-controls={listId}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className={searchFieldClass}
                  style={{ fontSize: 16 }}
                />
              </div>
            ) : null}
            <ul
              id={listId}
              role="listbox"
              className="overflow-auto py-1"
              style={{
                maxHeight: mobileSearch
                  ? Math.max(120, (popoverBox.maxHeight || 280) - 58)
                  : popoverBox.maxHeight,
              }}
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-2 text-sm text-stone-500">{emptyLabel}</li>
              ) : (
                filtered.map((item, index) => {
                  const active = index === highlight;
                  const isSelected = item.value === current;
                  return (
                    <li
                      key={`${item.value || "__empty"}-${index}`}
                      id={`${listId}-opt-${index}`}
                      role="option"
                      aria-selected={isSelected}
                      aria-disabled={item.disabled || undefined}
                      className={`px-3 py-2 text-sm ${
                        item.disabled
                          ? "cursor-not-allowed text-stone-400"
                          : "cursor-pointer"
                      } ${
                        active && !item.disabled
                          ? "bg-orange-50 text-orange-900"
                          : "text-stone-800"
                      } ${isSelected ? "font-medium" : ""}`}
                      onMouseEnter={() => setHighlight(index)}
                      onPointerDown={(e) => {
                        e.preventDefault();
                        if (!item.disabled) selectValue(item.value);
                      }}
                    >
                      {item.label}
                    </li>
                  );
                })
              )}
            </ul>
          </div>,
          document.body,
        )
      : null;

  return (
    <div ref={rootRef} className={`relative ${widthClasses(inputClassName) || "w-full"}`}>
      <input
        ref={setRefs}
        type="text"
        name={name}
        value={current}
        required={required}
        disabled={disabled}
        tabIndex={-1}
        readOnly
        aria-hidden="true"
        className="pointer-events-none absolute h-px w-px opacity-0"
        onChange={() => {}}
      />
      <div ref={anchorRef} className="relative">
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-required={required || undefined}
          aria-label={ariaLabel}
          aria-activedescendant={
            open && filtered[highlight] ? `${listId}-opt-${highlight}` : undefined
          }
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          autoFocus={autoFocus}
          disabled={disabled}
          readOnly={mobileSearch}
          inputMode={mobileSearch ? "none" : "text"}
          value={mobileSearch || !open ? displayClosed : query}
          placeholder={inputPlaceholder}
          onFocus={openList}
          onClick={openList}
          onBlur={onBlur}
          onChange={(e) => {
            if (mobileSearch) return;
            handleSearchChange(e.target.value);
          }}
          onKeyDown={handleKeyDown}
          className={`${inputClassName} disabled:cursor-not-allowed disabled:bg-stone-50 disabled:text-stone-500`}
          style={mobileSearch ? { fontSize: 16 } : undefined}
        />
        {allowClear && displayClosed && !open && !disabled ? (
          <button
            type="button"
            className="absolute inset-y-0 right-0 px-3 text-sm text-stone-400 hover:text-stone-600"
            aria-label={clearLabel}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              selectValue("");
              inputRef.current?.focus();
            }}
          >
            ×
          </button>
        ) : null}
      </div>
      {list}
    </div>
  );
});

export default OptionCombobox;
