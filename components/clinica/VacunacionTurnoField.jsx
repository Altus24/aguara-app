"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  Field,
  fieldClass,
  formatDate,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { IconCalendar, IconEdit } from "@/components/panel/icons";
import { PanelModal } from "@/components/panel/ui";
import HelpHint from "@/components/shared/HelpHint";
import OptionCombobox from "@/components/ui/OptionCombobox";
import {
  DESPARASITACION_TIPOS,
  DESPARASITACION_VIGENCIA_DIAS,
  etiquetaTipoDesparasitacion,
} from "@/lib/chapitas/desparasitaciones";
import {
  CARGA_DESPARASITACION,
  CARGA_VACUNACION,
  fechaLocalDeCita,
  hoyISO,
  nuevaDesparasitacionTurno,
  nuevaVacunaTurno,
  nuevaVacunacionTurno,
  proximaDesparasitacionTurno,
  proximaVacunaTurno,
  registrarVacunacionTurno,
  resolverCargasPendientesCita,
  validarDesparasitacionTurno,
  validarVacunacionTurno,
  vigenciaDesparasitacionPaciente,
} from "@/lib/chapitas/vacunacionTurno";
import { claveVacunaNombre, vacunasParaEspecie } from "@/lib/chapitas/vacunas";
import { confirmGuardar } from "@/lib/confirmAction";

const VACUNA_OTRA = "__otra__";

/** Muestra DD/MM/YY; el value interno sigue siendo YYYY-MM-DD. */
export function DatePickerDdMmYy({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  "aria-label": ariaLabel,
}) {
  const iso = value ? String(value).slice(0, 10) : "";
  const label = iso ? formatDate(iso) : "DD/MM/YY";

  return (
    <div
      className={`${fieldClass} relative flex items-center gap-2 ${
        disabled ? "bg-stone-50 text-stone-500" : "bg-white"
      }`}
    >
      <IconCalendar
        className="pointer-events-none h-4 w-4 shrink-0 text-stone-400"
        aria-hidden
      />
      <span
        className={`pointer-events-none min-w-0 flex-1 tabular-nums ${
          iso ? "text-aguara-ink" : "text-stone-400"
        }`}
      >
        {label}
      </span>
      <input
        id={id}
        type="date"
        disabled={disabled}
        required={required}
        value={iso}
        onChange={(e) => onChange(e.target.value || "")}
        onClick={(e) => {
          try {
            e.currentTarget.showPicker?.();
          } catch {
            /* ignore */
          }
        }}
        className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        aria-label={ariaLabel || "Elegir fecha"}
      />
    </div>
  );
}

export function useVigenciaDesparasitacion(pacienteId, mascotaId, enabled = true) {
  const [vigencia, setVigencia] = useState(null);
  useEffect(() => {
    if (!enabled || !pacienteId) return undefined;
    let cancelled = false;
    void vigenciaDesparasitacionPaciente(pacienteId, mascotaId).then((dias) => {
      if (!cancelled) setVigencia({ pacienteId, dias });
    });
    return () => {
      cancelled = true;
    };
  }, [pacienteId, mascotaId, enabled]);
  return vigencia?.pacienteId === pacienteId ? vigencia.dias : DESPARASITACION_VIGENCIA_DIAS;
}

function VacunacionCampos({ value, onChange, especie, fecha }) {
  const opciones = useMemo(() => vacunasParaEspecie(especie), [especie]);

  function setVacuna(key, patch) {
    onChange({
      ...value,
      vacunas: value.vacunas.map((v) => (v.key === key ? { ...v, ...patch } : v)),
    });
  }

  return (
    <div className="space-y-3">
      {value.vacunas.map((vacuna, index) => {
        const id = `turno-${vacuna.key}`;
        const usadas = new Set(
          value.vacunas.filter((v) => v.key !== vacuna.key).map((v) => claveVacunaNombre(v.nombre)),
        );
        const esOtra = vacuna.otra || (Boolean(vacuna.nombre) && !opciones.includes(vacuna.nombre));
        return (
          <div key={vacuna.key} className="space-y-3 rounded-xl border border-stone-200 p-3">
            {value.vacunas.length > 1 ? (
              <div className="flex items-center justify-between">
                <p className="text-sm font-medium text-aguara-ink">Vacuna {index + 1}</p>
                <button
                  type="button"
                  className="text-xs font-medium text-red-700 hover:underline"
                  onClick={() =>
                    onChange({
                      ...value,
                      vacunas: value.vacunas.filter((v) => v.key !== vacuna.key),
                    })
                  }
                >
                  Quitar
                </button>
              </div>
            ) : null}
            <div className="grid gap-3 sm:grid-cols-2">
              <Field
                label="Vacuna *"
                id={`${id}-nom`}
                help={
                  especie
                    ? `Catálogo según especie: ${especie}`
                    : "Sin mascota elegida se listan vacunas de perro y gato."
                }
              >
                <OptionCombobox
                  id={`${id}-nom`}
                  className={fieldClass}
                  value={esOtra ? VACUNA_OTRA : vacuna.nombre}
                  onChange={(e) => {
                    const next = e.target.value;
                    if (next === VACUNA_OTRA) {
                      setVacuna(vacuna.key, { otra: true, nombre: esOtra ? vacuna.nombre : "" });
                      return;
                    }
                    setVacuna(vacuna.key, { otra: false, nombre: next });
                  }}
                >
                  <option value="">Seleccionar vacuna…</option>
                  {opciones.map((nombre) => (
                    <option
                      key={nombre}
                      value={nombre}
                      disabled={usadas.has(claveVacunaNombre(nombre))}
                    >
                      {nombre}
                    </option>
                  ))}
                  <option value={VACUNA_OTRA}>Otra…</option>
                </OptionCombobox>
              </Field>
              <Field label="Próxima dosis / refuerzo" id={`${id}-prox`}>
                <DatePickerDdMmYy
                  id={`${id}-prox`}
                  value={proximaVacunaTurno(vacuna, fecha)}
                  onChange={(next) => setVacuna(vacuna.key, { proximaFecha: next })}
                  aria-label="Próxima dosis o refuerzo"
                />
              </Field>
              {esOtra ? (
                <Field label="Nombre de la vacuna *" id={`${id}-otra`} className="sm:col-span-2">
                  <input
                    id={`${id}-otra`}
                    className={fieldClass}
                    placeholder="Escribí el nombre de la vacuna"
                    value={vacuna.nombre}
                    onChange={(e) => setVacuna(vacuna.key, { otra: true, nombre: e.target.value })}
                    autoFocus
                  />
                </Field>
              ) : null}
            </div>
            <label className="flex items-center gap-2 text-sm text-aguara-ink">
              <input
                type="checkbox"
                checked={vacuna.recordatorio}
                onChange={(e) => setVacuna(vacuna.key, { recordatorio: e.target.checked })}
              />
              Programar recordatorio al tutor
            </label>
          </div>
        );
      })}
      <button
        type="button"
        className="text-sm font-medium text-aguara-orange hover:underline"
        onClick={() => onChange({ ...value, vacunas: [...value.vacunas, nuevaVacunaTurno()] })}
      >
        + Agregar otra vacuna
      </button>
    </div>
  );
}

function DesparasitacionCampos({ value, onChange, fecha, vigenciaDias }) {
  const set = (patch) => onChange({ ...value, ...patch });
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Tipo *" id="turno-desp-tipo">
        <OptionCombobox
          id="turno-desp-tipo"
          className={fieldClass}
          value={value.tipo}
          onChange={(e) => set({ tipo: e.target.value })}
        >
          {DESPARASITACION_TIPOS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.label}
            </option>
          ))}
        </OptionCombobox>
      </Field>
      <Field label="Marca / producto (opcional)" id="turno-desp-prod">
        <input
          id="turno-desp-prod"
          className={fieldClass}
          placeholder="Ej. Drontal, Advocate…"
          value={value.producto}
          onChange={(e) => set({ producto: e.target.value })}
        />
      </Field>
      <Field
        label="Próxima desparasitación"
        id="turno-desp-prox"
        help={`Se sugiere a ${vigenciaDias} días del turno, según la vigencia de la mascota.`}
      >
        <DatePickerDdMmYy
          id="turno-desp-prox"
          value={proximaDesparasitacionTurno(value, fecha, vigenciaDias)}
          onChange={(next) => set({ proximaFecha: next })}
          aria-label="Próxima desparasitación"
        />
      </Field>
      <label className="flex items-center gap-2 text-sm text-aguara-ink sm:col-span-2">
        <input
          type="checkbox"
          checked={value.recordatorio}
          onChange={(e) => set({ recordatorio: e.target.checked })}
        />
        Programar recordatorio al tutor
      </label>
    </div>
  );
}

function resumenVacunacion(vacunacion, fecha) {
  if (vacunacion.cargarLuego) return "Pendiente de carga";
  return vacunacion.vacunas
    .map((v) => `${v.nombre} · refuerzo ${formatDate(proximaVacunaTurno(v, fecha))}`)
    .join(" / ");
}

function resumenDesparasitacion(desp, fecha, vigenciaDias) {
  if (desp.cargarLuego) return "Pendiente de carga";
  const tipo = etiquetaTipoDesparasitacion(desp.tipo);
  const producto = desp.producto.trim() ? ` (${desp.producto.trim()})` : "";
  const proxima = formatDate(proximaDesparasitacionTurno(desp, fecha, vigenciaDias));
  return `${tipo}${producto} · próxima ${proxima}`;
}

function OpcionCarga({ id, label, activa, resumen, onAbrir, onQuitar }) {
  return (
    <div className="flex items-center gap-2">
      <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2 text-sm text-emerald-950">
        <input
          id={id}
          type="checkbox"
          className="mt-0.5 shrink-0"
          checked={activa}
          onChange={(e) => (e.target.checked ? onAbrir() : onQuitar())}
        />
        <span className="min-w-0 break-words">
          <span className="font-medium">{label}</span>
          {resumen ? <span className="mt-0.5 block text-xs text-emerald-900/80">{resumen}</span> : null}
        </span>
      </label>
      {resumen ? (
        <button
          type="button"
          title="Editar"
          aria-label={`Editar ${label.toLowerCase()}`}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-emerald-900/70 transition hover:bg-white hover:text-aguara-orange"
          onClick={onAbrir}
        >
          <IconEdit />
        </button>
      ) : null}
    </div>
  );
}

/** Vacunación y desparasitación de un turno nuevo. `value` = { vacunacion, desparasitacion }. */
export default function VacunacionTurnoField({
  value,
  onChange,
  especie,
  fecha,
  vigenciaDias,
  luegoPorDefecto = false,
}) {
  const [modal, setModal] = useState(null);
  const [draft, setDraft] = useState(null);
  const [error, setError] = useState("");
  const fechaAplicacion = fecha || hoyISO();

  function abrir(carga) {
    const actual = value[carga];
    setDraft(
      actual ||
        (carga === CARGA_VACUNACION
          ? nuevaVacunacionTurno(luegoPorDefecto)
          : nuevaDesparasitacionTurno(luegoPorDefecto)),
    );
    setError("");
    setModal(carga);
  }

  function cerrar() {
    setModal(null);
    setDraft(null);
    setError("");
  }

  function confirmar() {
    const invalid =
      modal === CARGA_VACUNACION
        ? validarVacunacionTurno(draft, fechaAplicacion)
        : validarDesparasitacionTurno(draft, fechaAplicacion);
    if (invalid) {
      setError(invalid);
      return;
    }
    onChange({ ...value, [modal]: draft });
    cerrar();
  }

  const esVacunacion = modal === CARGA_VACUNACION;
  const titulo = esVacunacion ? "Vacunación" : "Desparasitación";

  return (
    <div className="space-y-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
      <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-950">
        Vacunación y desparasitación
        <HelpHint text="Marcá una o ambas opciones. Podés cargar los datos ahora o dejarlos para cuando finalices el turno." />
      </p>
      <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 sm:[&>*+*]:border-l sm:[&>*+*]:border-emerald-200 sm:[&>*+*]:pl-4">
        <OpcionCarga
          id="cita-vacunacion"
          label="Vacunación"
          activa={Boolean(value.vacunacion) || modal === CARGA_VACUNACION}
          resumen={value.vacunacion ? resumenVacunacion(value.vacunacion, fechaAplicacion) : ""}
          onAbrir={() => abrir(CARGA_VACUNACION)}
          onQuitar={() => onChange({ ...value, vacunacion: null })}
        />
        <OpcionCarga
          id="cita-desparasitacion"
          label="Desparasitación"
          activa={Boolean(value.desparasitacion) || modal === CARGA_DESPARASITACION}
          resumen={
            value.desparasitacion
              ? resumenDesparasitacion(value.desparasitacion, fechaAplicacion, vigenciaDias)
              : ""
          }
          onAbrir={() => abrir(CARGA_DESPARASITACION)}
          onQuitar={() => onChange({ ...value, desparasitacion: null })}
        />
      </div>

      <PanelModal
        open={Boolean(modal)}
        title={titulo}
        onClose={cerrar}
        size="lg"
        footer={
          <>
            <button type="button" className={secondaryBtnClass} onClick={cerrar}>
              Cancelar
            </button>
            <button type="button" className={primaryBtnClass} onClick={confirmar}>
              Listo
            </button>
          </>
        }
      >
        {draft ? (
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-2 rounded-xl bg-stone-50 px-3 py-2 text-sm text-aguara-ink">
              <input
                type="checkbox"
                checked={draft.cargarLuego}
                onChange={(e) => {
                  setError("");
                  setDraft((d) => ({ ...d, cargarLuego: e.target.checked }));
                }}
              />
              <span className="flex items-center gap-1.5 font-medium">
                Cargar luego
                <HelpHint
                  text={
                    draft.cargarLuego
                      ? "El turno se crea igual y vas a poder completar estos datos al marcarlo como realizado."
                      : "Si lo cargás ahora, queda registrado en la ficha de la mascota al crear el turno."
                  }
                />
              </span>
            </label>
            {draft.cargarLuego ? null : esVacunacion ? (
              <VacunacionCampos
                value={draft}
                onChange={setDraft}
                especie={especie}
                fecha={fechaAplicacion}
              />
            ) : (
              <DesparasitacionCampos
                value={draft}
                onChange={setDraft}
                fecha={fechaAplicacion}
                vigenciaDias={vigenciaDias}
              />
            )}
            {error ? <p className="text-sm text-red-700">{error}</p> : null}
          </div>
        ) : null}
      </PanelModal>
    </div>
  );
}

/** Completa lo que quedó pendiente en un turno ya creado. */
export function CargasPendientesCitaModal({
  clinicaId,
  cita,
  cargas,
  paciente,
  finalizar = false,
  onClose,
  onFinalizar,
  onGuardado,
}) {
  const fecha = fechaLocalDeCita(cita.inicio);
  const [vacunacion, setVacunacion] = useState(() =>
    cargas.includes(CARGA_VACUNACION) ? nuevaVacunacionTurno() : null,
  );
  const [desparasitacion, setDesparasitacion] = useState(() =>
    cargas.includes(CARGA_DESPARASITACION) ? nuevaDesparasitacionTurno() : null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const registrados = useRef(new Set());
  const vigenciaDias = useVigenciaDesparasitacion(
    cita.paciente_id,
    paciente?.mascota_chapita_id || null,
    Boolean(desparasitacion),
  );
  const mascota = cita.clinica_pacientes || paciente || {};
  const nombre = mascota.nombre || "la mascota";

  async function guardar() {
    const invalid =
      validarVacunacionTurno(vacunacion, fecha) ||
      validarDesparasitacionTurno(desparasitacion, fecha);
    if (invalid) {
      setError(invalid);
      return;
    }
    const que = [vacunacion ? "la vacunación" : "", desparasitacion ? "la desparasitación" : ""]
      .filter(Boolean)
      .join(" y ");
    if (!(await confirmGuardar(`${que} de “${nombre}”`))) return;
    setSaving(true);
    setError("");
    try {
      await registrarVacunacionTurno({
        clinicaId,
        pacienteId: cita.paciente_id,
        clienteId: cita.cliente_id || cita.clinica_clientes?.id || null,
        veterinarioId: cita.veterinario_id,
        fecha,
        notas: cita.notas,
        vacunacion,
        desparasitacion,
        vigenciaDias,
        registrados: registrados.current,
      });
      const motivo = await resolverCargasPendientesCita(cita, { vacunacion, desparasitacion });
      await onGuardado(motivo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron guardar los datos.");
      setSaving(false);
    }
  }

  return (
    <PanelModal
      open
      title={`Completar datos de ${nombre}`}
      onClose={() => {
        if (!saving) onClose();
      }}
      size="lg"
      footer={
        <>
          <button type="button" className={secondaryBtnClass} disabled={saving} onClick={onClose}>
            Cancelar
          </button>
          {finalizar ? (
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={saving}
              onClick={() => void onFinalizar()}
            >
              Finalizar sin cargar
            </button>
          ) : null}
          <button
            type="button"
            className={primaryBtnClass}
            disabled={saving}
            onClick={() => void guardar()}
          >
            {saving ? "Guardando…" : finalizar ? "Guardar y finalizar" : "Guardar"}
          </button>
        </>
      }
    >
      <div className="space-y-5">
        <p className="text-sm text-stone-600">
          Este turno tiene datos pendientes. Se registrarán con fecha {formatDate(fecha)}.
        </p>
        {vacunacion ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-aguara-ink">Vacunación</h3>
            <VacunacionCampos
              value={vacunacion}
              onChange={setVacunacion}
              especie={mascota.especie || ""}
              fecha={fecha}
            />
          </section>
        ) : null}
        {desparasitacion ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-aguara-ink">Desparasitación</h3>
            <DesparasitacionCampos
              value={desparasitacion}
              onChange={setDesparasitacion}
              fecha={fecha}
              vigenciaDias={vigenciaDias}
            />
          </section>
        ) : null}
        {error ? <p className="text-sm text-red-700">{error}</p> : null}
      </div>
    </PanelModal>
  );
}
