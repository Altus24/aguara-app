"use client";

import { useEffect, useState } from "react";

import HelpHint from "@/components/shared/HelpHint";
import { IconEdit } from "@/components/panel/icons";
import { PanelModal } from "@/components/panel/ui";
import { cardClass, primaryBtnClass, secondaryBtnClass } from "@/components/tutor/ui";
import {
  cargarVisibilidad,
  guardarVisibilidad,
  OPCIONES_VISIBILIDAD,
} from "@/lib/chapitas/visibilidadPublica";
import { confirmGuardar } from "@/lib/confirmAction";

const FORM_ID = "visibilidad-qr-form";
const SIEMPRE_VISIBLE =
  "La foto, el nombre, la raza, el temperamento y la clínica de cabecera de tu mascota se ven siempre.";

function sinTelefonos(visibilidad) {
  return !visibilidad.telefono && !visibilidad.telefono_secundario;
}

function AvisoSinTelefono() {
  return (
    <p className="text-xs text-amber-700">
      Sin teléfonos visibles, quien encuentre a tu mascota no va a poder llamarte.
    </p>
  );
}

function Casillas({ valor, onChange }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {OPCIONES_VISIBILIDAD.map(({ key, label }) => (
        <label key={key} className="flex items-center gap-2 text-sm text-stone-700">
          <input
            type="checkbox"
            className="size-4 shrink-0 accent-[#f37021]"
            checked={valor[key]}
            onChange={(e) => onChange({ ...valor, [key]: e.target.checked })}
          />
          {label}
        </label>
      ))}
    </div>
  );
}

function GrupoDatos({ titulo, opciones, chipClass }) {
  if (!opciones.length) return null;
  return (
    <div className="min-w-0">
      <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-stone-500">{titulo}</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {opciones.map(({ key, label }) => (
          <li key={key} className={`rounded-full px-2.5 py-1 text-xs font-medium ${chipClass}`}>
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Qué datos ve quien escanea el QR de esta mascota. */
export default function VisibilidadQrSection({ mascotaId }) {
  const [guardada, setGuardada] = useState(null);
  const [configurada, setConfigurada] = useState(false);
  const [borrador, setBorrador] = useState(null);
  const [editando, setEditando] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    let cancelled = false;
    cargarVisibilidad(mascotaId)
      .then((res) => {
        if (cancelled) return;
        setGuardada(res.visibilidad);
        setBorrador(res.visibilidad);
        setConfigurada(res.configurada);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [mascotaId]);

  const cambiada =
    borrador && OPCIONES_VISIBILIDAD.some(({ key }) => borrador[key] !== guardada[key]);

  function abrirEdicion() {
    setBorrador(guardada);
    setError("");
    setMsg("");
    setEditando(true);
  }

  function cerrarEdicion() {
    if (saving) return;
    setEditando(false);
    setError("");
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!(await confirmGuardar("qué datos se ven al escanear el QR"))) return;
    setSaving(true);
    setError("");
    setMsg("");
    try {
      await guardarVisibilidad(mascotaId, borrador);
      setGuardada(borrador);
      setConfigurada(true);
      setEditando(false);
      setMsg("Guardado. La ficha pública ya muestra estos datos.");
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const errorTexto = error ? (
    <p className="text-sm text-red-700" role="alert">
      {error}
    </p>
  ) : null;

  return (
    <section className={`${cardClass} mb-5 !p-4 sm:!p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-1.5">
          <h2 className="text-base font-semibold text-aguara-ink">Qué se ve al escanear el QR</h2>
          <HelpHint
            text={configurada ? SIEMPRE_VISIBLE : `Marcá los datos públicos. ${SIEMPRE_VISIBLE}`}
          />
        </div>
        {configurada ? (
          <button
            type="button"
            title="Editar"
            aria-label="Editar qué se ve al escanear el QR"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-stone-500 transition hover:bg-aguara-cream hover:text-aguara-orange"
            onClick={abrirEdicion}
          >
            <IconEdit className="h-4 w-4" />
          </button>
        ) : null}
      </div>

      {!editando && errorTexto ? <div className="mt-2">{errorTexto}</div> : null}

      {guardada && configurada ? (
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <GrupoDatos
              titulo="Se ve"
              opciones={OPCIONES_VISIBILIDAD.filter(({ key }) => guardada[key])}
              chipClass="bg-emerald-50 text-emerald-800 ring-1 ring-emerald-100"
            />
            <GrupoDatos
              titulo="Oculto"
              opciones={OPCIONES_VISIBILIDAD.filter(({ key }) => !guardada[key])}
              chipClass="bg-stone-100 text-stone-500"
            />
          </div>
          {sinTelefonos(guardada) ? <AvisoSinTelefono /> : null}
          {msg ? (
            <p className="text-sm text-emerald-700" role="status">
              {msg}
            </p>
          ) : null}
        </div>
      ) : null}

      {borrador && !configurada ? (
        <form onSubmit={handleSubmit} className="mt-3 space-y-3">
          <Casillas valor={borrador} onChange={setBorrador} />
          {sinTelefonos(borrador) ? <AvisoSinTelefono /> : null}
          <button type="submit" disabled={saving} className={primaryBtnClass}>
            {saving ? "Guardando…" : "Guardar visibilidad"}
          </button>
        </form>
      ) : null}

      <PanelModal
        open={editando}
        title="Qué se ve al escanear el QR"
        onClose={cerrarEdicion}
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={saving}
              onClick={cerrarEdicion}
            >
              Cancelar
            </button>
            <button
              type="submit"
              form={FORM_ID}
              className={primaryBtnClass}
              disabled={saving || !cambiada}
            >
              {saving ? "Guardando…" : "Guardar"}
            </button>
          </>
        }
      >
        {editando ? (
          <form id={FORM_ID} onSubmit={handleSubmit} className="space-y-3">
            <div className="flex items-center gap-1.5">
              <p className="text-sm font-medium text-aguara-ink">Datos públicos</p>
              <HelpHint text={`Marcá los datos públicos. ${SIEMPRE_VISIBLE}`} />
            </div>
            <Casillas valor={borrador} onChange={setBorrador} />
            {sinTelefonos(borrador) ? <AvisoSinTelefono /> : null}
            {errorTexto}
          </form>
        ) : null}
      </PanelModal>
    </section>
  );
}
