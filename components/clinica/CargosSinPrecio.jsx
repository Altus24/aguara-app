"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useState } from "react";

import { fieldClass, formatDate, primaryBtnClass } from "@/components/clinica/ui";
import { invalidateClinicaCatalogCache } from "@/lib/chapitas/clinicaCatalogCache";
import { money } from "@/lib/chapitas/clinicaOps";
import { asignarServicioATurno } from "@/lib/chapitas/clinicaSaldo";
import { actualizarServicio } from "@/lib/chapitas/clinicas";
import { confirmGuardar } from "@/lib/confirmAction";

const sinValor = (precio) => precio == null || precio === "";

function CargoPendiente({ clinicaId, cargo, servicios, readOnly, onGuardado }) {
  const [servicioId, setServicioId] = useState(cargo.servicio_id || "");
  const [precio, setPrecio] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const actual = cargo.clinica_servicios;
  const opciones =
    actual && !servicios.some((s) => s.id === actual.id) ? [actual, ...servicios] : servicios;
  const elegido = opciones.find((s) => s.id === servicioId) || null;
  const faltaPrecio = Boolean(elegido) && sinValor(elegido.precio);
  const turno = [formatDate(cargo.fecha), cargo.clinica_pacientes?.nombre, cargo.concepto]
    .filter(Boolean)
    .join(" · ");

  async function onSubmit(e) {
    e.preventDefault();
    if (!elegido) return;
    const detalle = faltaPrecio
      ? `${money(precio)} como precio de “${elegido.nombre}” (se aplica a todos los turnos de ese servicio que estén sin precio)`
      : `el servicio “${elegido.nombre}” en el turno del ${formatDate(cargo.fecha)}`;
    if (!(await confirmGuardar(detalle))) return;
    setSaving(true);
    setError("");
    try {
      if (faltaPrecio) {
        await actualizarServicio(elegido.id, { precio });
        invalidateClinicaCatalogCache(clinicaId, "servicios");
      }
      if (cargo.cita_id) await asignarServicioATurno(cargo.cita_id, elegido.id);
      await onGuardado();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <li className="py-2">
      <p className="text-xs font-medium text-slate-900">{turno}</p>
      <p className="text-xs text-amber-900">
        {actual ? `El servicio “${actual.nombre}” no tiene precio.` : "Falta el servicio del turno."}
      </p>
      {readOnly ? null : (
        <form className="mt-1.5 flex flex-wrap items-center gap-2" onSubmit={onSubmit}>
          <OptionCombobox
            required
            aria-label="Servicio del turno"
            className={`${fieldClass} min-w-0 flex-1 basis-48`}
            value={servicioId}
            // Sin turno asociado solo se puede cargar el precio del servicio que ya tenía.
            disabled={saving || !cargo.cita_id}
            onChange={(e) => {
              setServicioId(e.target.value);
              setPrecio("");
            }}
          >
            <option value="">Elegir servicio…</option>
            {opciones.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} — {sinValor(s.precio) ? "sin precio" : money(s.precio)}
              </option>
            ))}
          </OptionCombobox>
          {faltaPrecio ? (
            <input
              required
              type="number"
              min="0"
              step="0.01"
              aria-label={`Precio de ${elegido.nombre}`}
              placeholder="Precio"
              className={`${fieldClass} w-32`}
              value={precio}
              disabled={saving}
              onChange={(e) => setPrecio(e.target.value)}
            />
          ) : null}
          <button type="submit" disabled={saving || !elegido} className={primaryBtnClass}>
            {saving ? "Guardando…" : "Guardar"}
          </button>
        </form>
      )}
      {error ? (
        <p className="mt-1 text-xs text-red-700" role="alert">
          {error}
        </p>
      ) : null}
    </li>
  );
}

/** Turnos realizados que no suman al saldo porque falta el servicio o su precio. */
export default function CargosSinPrecio({ cargos, ...props }) {
  if (!cargos.length) return null;
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-3.5">
      <p className="text-sm font-semibold text-amber-950">
        {cargos.length === 1
          ? "Hay 1 turno realizado que no suma al saldo"
          : `Hay ${cargos.length} turnos realizados que no suman al saldo`}
      </p>
      <ul className="mt-1 divide-y divide-amber-200">
        {cargos.map((cargo) => (
          // La key incluye el servicio para que el formulario se reinicie si cambia afuera.
          <CargoPendiente key={`${cargo.id}-${cargo.servicio_id}`} cargo={cargo} {...props} />
        ))}
      </ul>
    </div>
  );
}
