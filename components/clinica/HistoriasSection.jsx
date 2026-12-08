"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import {
  cardClass,
  Field,
  fieldClass,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import ClienteSearchField from "@/components/clinica/ClienteSearchField";
import RegistrarClienteMascotaPanel from "@/components/clinica/RegistrarClienteMascotaPanel";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import { V3Badge, v3PrimaryBtn, v3SecondaryBtn } from "@/components/clinica/v3/ui";
import { IconArrowLeft } from "@/components/shared/BackButton";
import MascotaRegistroFields, {
  emptyPetFormConCabecera,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import MedicacionExtrasFields, {
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import PedidoEstudioDocumento from "@/components/clinica/PedidoEstudioDocumento";
import RecetaDocumento, { exportRecetaJpeg } from "@/components/clinica/RecetaDocumento";
import { recetaConfigDeClinica } from "@/lib/chapitas/recetaConfig";
import {
  emptyHcMedItem,
  formatHcMedicacionDisplay,
  formatHcMedicacionLines,
  parseHcMedicacion,
  serializeHcMedicacion,
} from "@/lib/chapitas/hcMedicacion";
import {
  emptyPedidoEstudioItem,
  parsePedidosEstudio,
  serializePedidosEstudio,
} from "@/lib/chapitas/pedidoEstudio";
import {
  actualizarConsulta,
  cerrarConsulta,
  consultaPendienteCompletar,
  estadoConsultaUi,
  crearArchivosDesdeFiles,
  crearConsulta,
  crearDesparasitacion,
  crearPaciente,
  crearVacuna,
  listarArchivos,
  listarClientes,
  listarConsultas,
  listarPacientes,
  listarVeterinarios,
  obtenerCliente,
  obtenerConsulta,
  obtenerPaciente,
} from "@/lib/chapitas/clinicaOps";
import { obtenerClinica } from "@/lib/chapitas/clinicas";
import { crearTratamiento } from "@/lib/chapitas/mascotaPerfil";
import { DESPARASITACION_TIPOS } from "@/lib/chapitas/desparasitaciones";
import { proximaFechaDesdeAplicacion, vacunasParaEspecie } from "@/lib/chapitas/vacunas";
import { confirmGuardar } from "@/lib/confirmAction";
import { formatDate, parseAppDate } from "@/lib/dateFormat";

export default function HistoriasSection({ clinicaId, compactHeader = false }) {
  const [consultas, setConsultas] = useState([]);
  const [pacientes, setPacientes] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [vets, setVets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const [c, p, cl, v] = await Promise.all([
        listarConsultas(clinicaId),
        listarPacientes(clinicaId),
        listarClientes(clinicaId),
        listarVeterinarios(clinicaId),
      ]);
      setConsultas(c);
      setPacientes(p);
      setClientes(cl);
      setVets(v);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las historias.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId]);

  if (selectedId) {
    return (
      <DetalleConsulta
        clinicaId={clinicaId}
        consultaId={selectedId}
        vets={vets}
        onBack={() => setSelectedId(null)}
        onChanged={async () => {
          await reload();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {compactHeader ? null : (
          <div>
            <h2 className="text-lg font-semibold text-aguara-ink">Historias clínicas</h2>
            <p className="text-sm text-stone-500">
              Consultas, diagnósticos, vacunas, desparasitaciones y archivos
            </p>
          </div>
        )}
        <button type="button" className={primaryBtnClass} onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cerrar" : "Nueva consulta"}
        </button>
      </div>

      {showForm ? (
        <ConsultaForm
          clinicaId={clinicaId}
          pacientes={pacientes}
          clientes={clientes}
          vets={vets}
          onPacientesChange={setPacientes}
          onClientesChange={setClientes}
          onSaved={async () => {
            setShowForm(false);
            await reload();
          }}
          onCancel={() => setShowForm(false)}
        />
      ) : null}

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className={cardClass}>
        {loading ? (
          <p className="text-sm text-stone-500">Cargando…</p>
        ) : consultas.length === 0 ? (
          <p className="text-sm text-stone-500">Todavía no hay consultas.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {consultas.map((c) => {
              const estado = estadoConsultaUi(c, clinicaId);
              return (
              <li key={c.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-aguara-ink">
                      {c.clinica_pacientes?.nombre || "Paciente"} · {formatDateTime(c.fecha)}
                      {estado.pendiente ? (
                        <span className="ml-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          Pendiente
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-stone-500">
                      {c.motivo || "Consulta"} · {c.clinica_veterinarios?.nombre || "Sin vet"} ·{" "}
                      {estado.label}
                      {!estado.propia
                        ? ` · compartida (${c.clinicas?.nombre || "otra clínica"})`
                        : ""}
                    </p>
                    <p className="mt-0.5 text-xs text-stone-400">
                      Última modificación:{" "}
                      {formatDateTime(c.actualizado_en || c.cerrado_en || c.creado_en || c.fecha)}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={estado.pendiente && estado.propia ? primaryBtnClass : secondaryBtnClass}
                    onClick={() => setSelectedId(c.id)}
                  >
                    {estado.pendiente && estado.propia ? "Completar" : "Ver"}
                  </button>
                </div>
              </li>
            );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}

function etiquetaMascota(p) {
  const especie = p?.especie ? ` · ${p.especie}` : "";
  const raza = p?.raza ? ` · ${p.raza}` : "";
  return `${p.nombre || "Mascota"}${especie}${raza}`;
}

const EMPTY_LIST = [];

export function ConsultaForm({
  clinicaId,
  pacientes = EMPTY_LIST,
  clientes = EMPTY_LIST,
  vets,
  onSaved,
  onCancel,
  onPacientesChange,
  onClientesChange,
  initial,
  lockPaciente = false,
  embedded = false,
  hideTitle = false,
}) {
  const pacienteInicial = pacientes.find((p) => p.id === initial?.paciente_id);
  const [clienteId, setClienteId] = useState(
    initial?.cliente_id || pacienteInicial?.cliente_id || "",
  );
  const [pacientesLocal, setPacientesLocal] = useState(pacientes);
  const [clientesLocal, setClientesLocal] = useState(clientes);
  const [form, setForm] = useState({
    paciente_id: initial?.paciente_id || "",
    veterinario_id: initial?.veterinario_id || "",
    motivo: initial?.motivo || "",
    anamnesis: initial?.anamnesis || "",
    examen_fisico: initial?.examen_fisico || "",
    diagnostico: initial?.diagnostico || "",
    tratamiento: initial?.tratamiento || "",
    peso: initial?.peso ?? "",
    temperatura: initial?.temperatura ?? "",
    observaciones: initial?.observaciones || "",
    incluir_diagnostico_receta: Boolean(initial?.incluir_diagnostico_receta),
    incluir_uso_veterinario_receta: Boolean(initial?.incluir_uso_veterinario_receta),
    agregar_pedido_estudio: Boolean(initial?.agregar_pedido_estudio),
  });
  const [medItems, setMedItems] = useState(() => parseHcMedicacion(initial?.medicacion));
  const [pedidoItems, setPedidoItems] = useState(() => {
    const parsed = parsePedidosEstudio(initial);
    return parsed.length ? parsed : [emptyPedidoEstudioItem()];
  });
  const [saving, setSaving] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const [firmaVetId, setFirmaVetId] = useState(
    () => initial?.veterinario_id || "",
  );
  const [error, setError] = useState("");
  const [showNuevoCliente, setShowNuevoCliente] = useState(false);
  const [showNuevaMascota, setShowNuevaMascota] = useState(false);
  const [petForm, setPetForm] = useState(() => emptyPetFormConCabecera(clinicaId));
  const [savingPet, setSavingPet] = useState(false);
  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    setPetForm((f) =>
      f.clinica_cabecera_id === clinicaId ? f : { ...f, clinica_cabecera_id: clinicaId || "" },
    );
  }, [clinicaId]);

  useEffect(() => {
    setPacientesLocal(pacientes);
  }, [pacientes]);

  useEffect(() => {
    setClientesLocal(clientes);
  }, [clientes]);

  useEffect(() => {
    if (form.veterinario_id && !firmaVetId) {
      setFirmaVetId(form.veterinario_id);
    }
  }, [form.veterinario_id, firmaVetId]);

  const clientesOpts = useMemo(() => {
    if (clientesLocal?.length) {
      return [...clientesLocal].sort((a, b) =>
        String(a.nombre_completo || "").localeCompare(String(b.nombre_completo || ""), "es"),
      );
    }
    const map = new Map();
    for (const p of pacientesLocal || []) {
      const id = p.cliente_id || p.clinica_clientes?.id;
      if (!id || map.has(id)) continue;
      map.set(id, {
        id,
        nombre_completo:
          p.clinica_clientes?.nombre_completo || p.cliente_nombre || "Cliente sin nombre",
      });
    }
    return [...map.values()].sort((a, b) =>
      String(a.nombre_completo).localeCompare(String(b.nombre_completo), "es"),
    );
  }, [clientesLocal, pacientesLocal]);

  const mascotasDelCliente = useMemo(() => {
    if (!clienteId) return [];
    return (pacientesLocal || []).filter(
      (p) => (p.cliente_id || p.clinica_clientes?.id) === clienteId,
    );
  }, [pacientesLocal, clienteId]);

  function handleClienteMascotaCreado({ cliente, paciente }) {
    const nextClientes = [cliente, ...clientesLocal.filter((c) => c.id !== cliente.id)];
    setClientesLocal(nextClientes);
    onClientesChange?.(nextClientes);
    const nextPacientes = [paciente, ...pacientesLocal.filter((p) => p.id !== paciente.id)];
    setPacientesLocal(nextPacientes);
    onPacientesChange?.(nextPacientes);
    setClienteId(cliente.id);
    setForm((f) => ({ ...f, paciente_id: paciente.id }));
    setShowNuevoCliente(false);
    setShowNuevaMascota(false);
    setError("");
  }

  async function handleCrearMascota(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!clienteId) {
      setError("Elegí un cliente antes de crear la mascota.");
      return;
    }
    const invalid = validateMascotaRegistroForm(petForm);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!(await confirmGuardar(`la nueva mascota “${petForm.nombre_mascota.trim()}”`))) return;
    setSavingPet(true);
    setError("");
    try {
      const creado = await crearPaciente(clinicaId, {
        cliente_id: clienteId,
        nombre: petForm.nombre_mascota,
        especie: petForm.especie,
        raza: petForm.raza,
        sexo: petForm.sexo,
        castrado: petForm.castrado,
        temperamento: petForm.temperamento,
        fecha_nacimiento: petForm.fecha_nacimiento,
        peso: petForm.peso,
        nro_chip: petForm.nro_chip,
        enfermedad: petForm.enfermedad,
        medicacion: petForm.medicacion,
        datos_adicionales: petForm.datos_adicionales,
        clinica_cabecera_id: petForm.clinica_cabecera_id || null,
        clinica_ref_nombre: petForm.clinica_ref_nombre,
        clinica_ref_direccion: petForm.clinica_ref_direccion,
        clinica_ref_telefono: petForm.clinica_ref_telefono,
      });
      const nextList = [creado, ...pacientesLocal.filter((p) => p.id !== creado.id)];
      setPacientesLocal(nextList);
      onPacientesChange?.(nextList);
      setForm((f) => ({ ...f, paciente_id: creado.id }));
      setShowNuevaMascota(false);
      setPetForm(emptyPetFormConCabecera(clinicaId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mascota.");
    } finally {
      setSavingPet(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (showNuevoCliente) {
      setError("Guardá el cliente nuevo (o cancelá) antes de continuar.");
      return;
    }
    if (showNuevaMascota) {
      setError("Guardá la nueva mascota (o cancelá) antes de continuar.");
      return;
    }
    if (!clienteId) {
      setError("Elegí el cliente.");
      return;
    }
    if (!form.paciente_id) {
      setError("Elegí una mascota del cliente (o creá una nueva).");
      return;
    }
    if (form.agregar_pedido_estudio) {
      const pedidosOk = pedidoItems.filter((p) => String(p.texto || "").trim());
      if (!pedidosOk.length) {
        setError("Redactá al menos un pedido de estudio.");
        return;
      }
    }
    const submitter = event.nativeEvent?.submitter;
    const quiereFinalizar = submitter?.dataset?.action === "finalizar";
    setFinalizando(quiereFinalizar);
    if (quiereFinalizar) {
      const vet = (vets || []).find((v) => v.id === firmaVetId);
      if (!firmaVetId || !vet) {
        setFinalizando(false);
        setError("Elegí el veterinario que firma para finalizar la consulta.");
        return;
      }
      if (!vet.firma_digital) {
        setFinalizando(false);
        setError(
          "Ese veterinario no tiene firma digital. Cargala en Configuración → Veterinarios.",
        );
        return;
      }
    }
    if (
      !(await confirmGuardar(
        quiereFinalizar
          ? "la consulta (guardar y firmar)"
          : initial?.id
            ? "los cambios de la historia clínica"
            : "la nueva historia clínica",
      ))
    ) {
      setFinalizando(false);
      return;
    }
    setSaving(true);
    setError("");
    try {
      const paciente = pacientesLocal.find((p) => p.id === form.paciente_id);
      const medicacionTexto = serializeHcMedicacion(medItems);
      const vetIdPersist = quiereFinalizar
        ? firmaVetId || form.veterinario_id || null
        : form.veterinario_id || null;
      const payload = {
        ...form,
        veterinario_id: vetIdPersist,
        medicacion: medicacionTexto,
        incluir_diagnostico_receta: Boolean(form.incluir_diagnostico_receta),
        incluir_uso_veterinario_receta: Boolean(form.incluir_uso_veterinario_receta),
        ...serializePedidosEstudio(form.agregar_pedido_estudio ? pedidoItems : []),
        cliente_id: paciente?.cliente_id || clienteId || null,
      };
      let saved = null;
      if (initial?.id) {
        saved = await actualizarConsulta(
          initial.id,
          {
            motivo: payload.motivo?.trim() || null,
            anamnesis: payload.anamnesis?.trim() || null,
            examen_fisico: payload.examen_fisico?.trim() || null,
            diagnostico: payload.diagnostico?.trim() || null,
            tratamiento: payload.tratamiento?.trim() || null,
            medicacion: payload.medicacion?.trim() || null,
            peso: payload.peso === "" || payload.peso == null ? null : Number(payload.peso),
            temperatura:
              payload.temperatura === "" || payload.temperatura == null
                ? null
                : Number(payload.temperatura),
            observaciones: payload.observaciones?.trim() || null,
            veterinario_id: payload.veterinario_id || null,
            incluir_diagnostico_receta: Boolean(payload.incluir_diagnostico_receta),
            incluir_uso_veterinario_receta: Boolean(payload.incluir_uso_veterinario_receta),
            agregar_pedido_estudio: Boolean(payload.agregar_pedido_estudio),
            pedido_estudio_texto: payload.pedido_estudio_texto || null,
            incluir_diagnostico_pedido_estudio: Boolean(
              payload.incluir_diagnostico_pedido_estudio,
            ),
          },
          { clinicaId },
        );
      } else {
        saved = await crearConsulta(clinicaId, payload);
        // También deja cada medicamento en la ficha (tratamiento activo).
        const itemsOk = parseHcMedicacion(medicacionTexto).filter((i) => i.medicamento);
        if (itemsOk.length && form.paciente_id) {
          const hoy = new Date().toISOString().slice(0, 10);
          for (const item of itemsOk) {
            try {
              const detalleParts = [];
              if (item.dosis) detalleParts.push(`Dosis: ${item.dosis}`);
              if (item.tiempo) detalleParts.push(`Tiempo: ${item.tiempo}`);
              if (item.indicaciones) detalleParts.push(`Indicaciones: ${item.indicaciones}`);
              await crearTratamiento(clinicaId, {
                paciente_id: form.paciente_id,
                titulo: item.medicamento,
                detalle: detalleParts.length ? detalleParts.join(" · ") : null,
                fecha_inicio: hoy,
                fecha_fin: null,
                de_por_vida: false,
                horarios: [],
              });
            } catch {
              // La HC ya se guardó; la ficha puede completarse después.
            }
          }
        }
      }

      let meta = { finalizada: false };
      if (quiereFinalizar && saved?.id && !saved.cerrada) {
        const vet = (vets || []).find((v) => v.id === firmaVetId);
        const firmadoPor = `${vet.nombre}${
          vet.matricula ? ` · Mat. ${vet.matricula}` : ""
        }`;
        saved = await cerrarConsulta(saved.id, {
          firmadoPor,
          firmaImagen: vet.firma_digital,
          clinicaId,
        });
        const docs = [];
        if (formatHcMedicacionLines(saved.medicacion).length > 0) docs.push("receta");
        const pedidosGuardados = parsePedidosEstudio(saved);
        for (let i = 0; i < pedidosGuardados.length; i += 1) {
          docs.push(`pedido:${i}`);
        }
        meta = {
          finalizada: true,
          abrirReceta: docs.includes("receta"),
          abrirPedido: docs.includes("pedido"),
          abrirDocs: docs,
        };
      }
      await onSaved?.(saved, meta);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
      setFinalizando(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className={embedded ? "space-y-3" : `${cardClass} space-y-3`}
    >
      {hideTitle ? null : (
        <h3 className="font-semibold text-aguara-ink">
          {initial?.id
            ? consultaPendienteCompletar(initial)
              ? "Completar historia clínica"
              : "Editar historia clínica"
            : "Nueva consulta / evolución"}
        </h3>
      )}
      {initial?.id ? (
        <p className="text-sm text-stone-500">
          Última modificación:{" "}
          {formatDateTime(
            initial.actualizado_en || initial.cerrado_en || initial.creado_en || initial.fecha,
          )}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Field label="Cliente" id="hc-cliente">
            <ClienteSearchField
              id="hc-cliente"
              clientes={clientesOpts}
              value={clienteId}
              required={!showNuevoCliente}
              disabled={Boolean(initial?.id) || lockPaciente || showNuevoCliente}
              onChange={(next) => {
                setClienteId(next);
                setShowNuevaMascota(false);
                setShowNuevoCliente(false);
                setForm((f) => {
                  const sigueValido = (pacientesLocal || []).some(
                    (p) =>
                      p.id === f.paciente_id &&
                      (p.cliente_id || p.clinica_clientes?.id) === next,
                  );
                  return { ...f, paciente_id: sigueValido ? f.paciente_id : "" };
                });
              }}
            />
          </Field>
          {!initial?.id && !lockPaciente ? (
            <button
              type="button"
              className="text-sm font-medium text-aguara-orange hover:underline"
              onClick={() => {
                setError("");
                setShowNuevaMascota(false);
                setShowNuevoCliente((v) => !v);
              }}
            >
              {showNuevoCliente ? "Cancelar registro" : "+ Registrar cliente"}
            </button>
          ) : null}
        </div>
        <div className="space-y-2">
          <Field label="Mascota" id="hc-pac">
            <select
              id="hc-pac"
              required={!showNuevaMascota && !showNuevoCliente}
              disabled={
                Boolean(initial?.id) ||
                lockPaciente ||
                !clienteId ||
                showNuevaMascota ||
                showNuevoCliente
              }
              className={fieldClass}
              value={form.paciente_id}
              onChange={(e) => setForm((f) => ({ ...f, paciente_id: e.target.value }))}
            >
              <option value="">
                {!clienteId
                  ? "Primero elegí el cliente…"
                  : mascotasDelCliente.length
                    ? "Seleccionar mascota…"
                    : "Este cliente no tiene mascotas cargadas"}
              </option>
              {mascotasDelCliente.map((p) => (
                <option key={p.id} value={p.id}>
                  {etiquetaMascota(p)}
                </option>
              ))}
            </select>
          </Field>
          {!initial?.id && !lockPaciente ? (
            <button
              type="button"
              className="text-sm font-medium text-aguara-orange hover:underline disabled:opacity-50"
              disabled={!clienteId || showNuevoCliente}
              onClick={() => {
                setError("");
                setShowNuevoCliente(false);
                setShowNuevaMascota((v) => !v);
              }}
            >
              {showNuevaMascota ? "Cancelar nueva mascota" : "+ Crear nueva mascota"}
            </button>
          ) : null}
        </div>
        <Field label="Veterinario" id="hc-vet">
          <select
            id="hc-vet"
            className={fieldClass}
            value={form.veterinario_id}
            onChange={(e) => setForm((f) => ({ ...f, veterinario_id: e.target.value }))}
          >
            <option value="">Sin asignar</option>
            {vets.map((v) => (
              <option key={v.id} value={v.id}>
                {v.nombre}
              </option>
            ))}
          </select>
        </Field>

        {showNuevoCliente ? (
          <RegistrarClienteMascotaPanel
            clinicaId={clinicaId}
            fotoInputId="hc-nuevo-cliente"
            onCancel={() => setShowNuevoCliente(false)}
            onCreated={handleClienteMascotaCreado}
          />
        ) : null}

        {showNuevaMascota ? (
          <div className="sm:col-span-2 space-y-3 rounded-xl border border-aguara-orange/25 bg-aguara-cream/30 p-3">
            <p className="text-sm font-semibold text-aguara-ink">
              Nueva mascota del cliente seleccionado
            </p>
            <MascotaRegistroFields
              form={petForm}
              onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
              fieldClass={fieldClass}
              fotoInputId="hc-nueva-mascota"
              showTitle={false}
              clinicas={clinicasCabecera}
            />
            <button
              type="button"
              disabled={savingPet || !clienteId}
              className={secondaryBtnClass}
              onClick={handleCrearMascota}
            >
              {savingPet ? "Creando mascota…" : "Guardar mascota y continuar"}
            </button>
          </div>
        ) : null}

        <Field label="Motivo" id="hc-mot" className="sm:col-span-2">
          <input
            id="hc-mot"
            className={fieldClass}
            value={form.motivo}
            onChange={(e) => setForm((f) => ({ ...f, motivo: e.target.value }))}
          />
        </Field>
        <Field label="Anamnesis" id="hc-ana" className="sm:col-span-2">
          <textarea
            id="hc-ana"
            rows={2}
            className={fieldClass}
            value={form.anamnesis}
            onChange={(e) => setForm((f) => ({ ...f, anamnesis: e.target.value }))}
          />
        </Field>
        <Field label="Examen físico" id="hc-ex" className="sm:col-span-2">
          <textarea
            id="hc-ex"
            rows={2}
            className={fieldClass}
            value={form.examen_fisico}
            onChange={(e) => setForm((f) => ({ ...f, examen_fisico: e.target.value }))}
          />
        </Field>
        <Field label="Diagnóstico" id="hc-dx" className="sm:col-span-2">
          <textarea
            id="hc-dx"
            rows={2}
            className={fieldClass}
            value={form.diagnostico}
            onChange={(e) => setForm((f) => ({ ...f, diagnostico: e.target.value }))}
          />
          <label className="mt-2 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.incluir_diagnostico_receta)}
              onChange={(e) =>
                setForm((f) => ({ ...f, incluir_diagnostico_receta: e.target.checked }))
              }
            />
            <span>Incluir diagnóstico en la receta</span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.incluir_uso_veterinario_receta)}
              onChange={(e) =>
                setForm((f) => ({ ...f, incluir_uso_veterinario_receta: e.target.checked }))
              }
            />
            <span>Incluir leyenda “USO VETERINARIO”</span>
          </label>
          <label className="mt-3 flex items-start gap-2 text-sm text-stone-700">
            <input
              type="checkbox"
              className="mt-1"
              checked={Boolean(form.agregar_pedido_estudio)}
              onChange={(e) => {
                const on = e.target.checked;
                setForm((f) => ({ ...f, agregar_pedido_estudio: on }));
                if (on) {
                  setPedidoItems((rows) =>
                    rows.length ? rows : [emptyPedidoEstudioItem()],
                  );
                }
              }}
            />
            <span>Agregar pedido de estudio</span>
          </label>
          {form.agregar_pedido_estudio ? (
            <div className="mt-3 space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
              {pedidoItems.map((item, idx) => (
                <div
                  key={`pedido-${idx}`}
                  className="space-y-3 rounded-lg border border-stone-200 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-stone-800">
                      Pedido {pedidoItems.length > 1 ? idx + 1 : ""}
                    </p>
                    {pedidoItems.length > 1 ? (
                      <button
                        type="button"
                        className="text-xs text-stone-500 underline hover:text-stone-800"
                        onClick={() =>
                          setPedidoItems((rows) => rows.filter((_, i) => i !== idx))
                        }
                      >
                        Quitar
                      </button>
                    ) : null}
                  </div>
                  <Field label="Texto del pedido" id={`hc-pedido-texto-${idx}`}>
                    <textarea
                      id={`hc-pedido-texto-${idx}`}
                      rows={3}
                      className={fieldClass}
                      placeholder="Ej. Solicito radiografía de tórax L-L y V-D"
                      value={item.texto}
                      onChange={(e) => {
                        const value = e.target.value;
                        setPedidoItems((rows) =>
                          rows.map((row, i) =>
                            i === idx ? { ...row, texto: value } : row,
                          ),
                        );
                      }}
                    />
                  </Field>
                  <label className="flex items-start gap-2 text-sm text-stone-700">
                    <input
                      type="checkbox"
                      className="mt-1"
                      checked={Boolean(item.incluir_diagnostico)}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPedidoItems((rows) =>
                          rows.map((row, i) =>
                            i === idx
                              ? { ...row, incluir_diagnostico: checked }
                              : row,
                          ),
                        );
                      }}
                    />
                    <span>Incluir diagnóstico en este pedido</span>
                  </label>
                </div>
              ))}
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() =>
                  setPedidoItems((rows) => [...rows, emptyPedidoEstudioItem()])
                }
              >
                + Otro pedido de estudio
              </button>
              <p className="text-xs text-stone-500">
                Cada pedido se guarda por separado. El documento usa el mismo encabezado que
                la receta; la firma y la fecha se agregan al generar el pedido (consulta
                firmada).
              </p>
            </div>
          ) : null}
        </Field>
        <Field label="Tratamiento" id="hc-tx">
          <textarea
            id="hc-tx"
            rows={2}
            className={fieldClass}
            value={form.tratamiento}
            onChange={(e) => setForm((f) => ({ ...f, tratamiento: e.target.value }))}
          />
        </Field>
        <div className="sm:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-medium text-stone-800">Medicación</p>
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={() => setMedItems((rows) => [...rows, emptyHcMedItem()])}
            >
              + Medicamento
            </button>
          </div>
          <div className="space-y-3">
            {medItems.map((item, index) => (
              <div
                key={`med-${index}`}
                className="rounded-xl border border-stone-200 bg-stone-50/70 p-3 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-stone-500">Medicamento {index + 1}</p>
                  <button
                    type="button"
                    className="text-xs text-stone-500 underline disabled:opacity-40"
                    disabled={medItems.length <= 1}
                    onClick={() =>
                      setMedItems((rows) =>
                        rows.length <= 1 ? [emptyHcMedItem()] : rows.filter((_, i) => i !== index),
                      )
                    }
                  >
                    Quitar
                  </button>
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  <Field label="Medicamento" id={`hc-med-nombre-${index}`}>
                    <input
                      id={`hc-med-nombre-${index}`}
                      className={fieldClass}
                      value={item.medicamento}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) =>
                            i === index ? { ...r, medicamento: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder="Ej. Prednisolona 20 mg"
                    />
                  </Field>
                  <Field label="Dosis" id={`hc-med-dosis-${index}`}>
                    <input
                      id={`hc-med-dosis-${index}`}
                      className={fieldClass}
                      value={item.dosis}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, dosis: e.target.value } : r)),
                        )
                      }
                      placeholder="Ej. 1 comprimido"
                    />
                  </Field>
                  <Field label="Tiempo (duración y frecuencia)" id={`hc-med-tiempo-${index}`}>
                    <input
                      id={`hc-med-tiempo-${index}`}
                      className={fieldClass}
                      value={item.tiempo}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) => (i === index ? { ...r, tiempo: e.target.value } : r)),
                        )
                      }
                      placeholder="Ej. 1 vez al día por 10 días"
                    />
                  </Field>
                  <Field label="Indicaciones" id={`hc-med-ind-${index}`}>
                    <input
                      id={`hc-med-ind-${index}`}
                      className={fieldClass}
                      value={item.indicaciones}
                      onChange={(e) =>
                        setMedItems((rows) =>
                          rows.map((r, i) =>
                            i === index ? { ...r, indicaciones: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder="Ej. con comida"
                    />
                  </Field>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Field label="Peso (kg)" id="hc-peso">
          <input
            id="hc-peso"
            type="number"
            step="0.1"
            className={fieldClass}
            value={form.peso}
            onChange={(e) => setForm((f) => ({ ...f, peso: e.target.value }))}
          />
        </Field>
        <Field label="Temperatura (°C)" id="hc-temp">
          <input
            id="hc-temp"
            type="number"
            step="0.1"
            className={fieldClass}
            value={form.temperatura}
            onChange={(e) => setForm((f) => ({ ...f, temperatura: e.target.value }))}
          />
        </Field>
        <Field label="Observaciones" id="hc-obs" className="sm:col-span-2">
          <textarea
            id="hc-obs"
            rows={2}
            className={fieldClass}
            value={form.observaciones}
            onChange={(e) => setForm((f) => ({ ...f, observaciones: e.target.value }))}
          />
        </Field>
      </div>
      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {showNuevoCliente ? (
        <p className="text-sm text-amber-800">
          Guardá el cliente y la mascota para poder continuar con la historia clínica.
        </p>
      ) : null}
      {showNuevaMascota ? (
        <p className="text-sm text-amber-800">
          Guardá la nueva mascota para poder continuar con la historia clínica.
        </p>
      ) : null}
      {!initial?.cerrada ? (
        <div className="rounded-xl border border-stone-200 bg-stone-50/80 p-3 space-y-2 sm:col-span-2">
          <Field label="Veterinario que firma (para finalizar)" id="hc-firma-vet-form">
            <select
              id="hc-firma-vet-form"
              className={fieldClass}
              value={firmaVetId}
              onChange={(e) => {
                const next = e.target.value;
                setFirmaVetId(next);
                if (next) setForm((f) => ({ ...f, veterinario_id: next }));
              }}
            >
              <option value="">Seleccionar veterinario…</option>
              {(vets || []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nombre}
                  {v.matricula ? ` · Mat. ${v.matricula}` : ""}
                  {!v.firma_digital ? " (sin firma)" : ""}
                </option>
              ))}
            </select>
          </Field>
          {firmaVetId && !(vets || []).find((v) => v.id === firmaVetId)?.firma_digital ? (
            <p className="text-xs text-amber-800">
              Ese veterinario no tiene firma digital. Cargala en Configuración → Veterinarios.
            </p>
          ) : (
            <p className="text-xs text-stone-500">
              Podés guardar borrador y firmar después, o finalizar ahora (guarda + firma).
            </p>
          )}
        </div>
      ) : (
        <p className="text-xs text-stone-500">
          Consulta firmada: los cambios se guardan y podés regenerar receta o pedido desde el
          detalle.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          data-action="guardar"
          disabled={saving || showNuevaMascota || showNuevoCliente || !form.paciente_id}
          className={initial?.cerrada ? primaryBtnClass : secondaryBtnClass}
        >
          {saving && !finalizando
            ? "Guardando…"
            : initial?.cerrada
              ? "Guardar cambios"
              : "Guardar borrador"}
        </button>
        {!initial?.cerrada ? (
          <button
            type="submit"
            data-action="finalizar"
            disabled={
              saving || showNuevaMascota || showNuevoCliente || !form.paciente_id || !firmaVetId
            }
            className={primaryBtnClass}
            onClick={() => setFinalizando(true)}
          >
            {saving && finalizando ? "Finalizando…" : "Finalizar y firmar"}
          </button>
        ) : null}
        <button type="button" className={secondaryBtnClass} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function DetalleConsulta({
  clinicaId,
  consultaId,
  vets,
  onBack,
  onChanged,
  hideBack = false,
  autoOpenDoc = null,
  onAutoOpenDocConsumed,
  startEditing = false,
}) {
  const [consulta, setConsulta] = useState(null);
  const [paciente, setPaciente] = useState(null);
  const [clienteTutor, setClienteTutor] = useState(null);
  const [editing, setEditing] = useState(Boolean(startEditing));
  const [pacientes, setPacientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [firmaVetId, setFirmaVetId] = useState("");
  const [busy, setBusy] = useState(false);
  const [fichaMsg, setFichaMsg] = useState("");
  const [fichaErr, setFichaErr] = useState("");
  const [busyFicha, setBusyFicha] = useState(false);
  const [openAdd, setOpenAdd] = useState(null); // vacuna | desparasitacion | archivo | medicacion
  const [vacunaForm, setVacunaForm] = useState({ nombre: "", fecha: "" });
  const [despForm, setDespForm] = useState({
    tipo: "interna",
    producto: "",
    fecha: "",
    proxima_fecha: "",
  });
  const [archivoForm, setArchivoForm] = useState({ tipo: "estudio", files: [] });
  const [medForm, setMedForm] = useState({
    titulo: "",
    detalle: "",
    fecha_inicio: new Date().toISOString().slice(0, 10),
    fecha_fin: "",
    de_por_vida: false,
    horarios: [""],
  });
  const [archivosConsulta, setArchivosConsulta] = useState([]);
  const [recetaOpen, setRecetaOpen] = useState(false);
  /** "" | "abrir" | "guardar" | "descargar" */
  const [recetaBusy, setRecetaBusy] = useState("");
  const [recetaError, setRecetaError] = useState("");
  const [recetaClinica, setRecetaClinica] = useState(null);
  const [recetaCliente, setRecetaCliente] = useState(null);
  const [pedidoOpen, setPedidoOpen] = useState(false);
  /** Índice del pedido en parsePedidosEstudio(consulta). */
  const [pedidoActivoIdx, setPedidoActivoIdx] = useState(0);
  /** "" | "abrir" | "guardar" | "descargar" */
  const [pedidoBusy, setPedidoBusy] = useState("");
  const [pedidoError, setPedidoError] = useState("");
  const [pedidoClinica, setPedidoClinica] = useState(null);
  const [pedidoCliente, setPedidoCliente] = useState(null);
  /** Cola de documentos a abrir tras finalizar: "receta" | "pedido:N" */
  const [docQueue, setDocQueue] = useState([]);
  /** Docs a persistir automáticamente al abrir el modal (post-finalizar). */
  const [autoSaveDocs, setAutoSaveDocs] = useState([]);
  const docGateRef = useRef(false);
  /** Evita doble upload por remount / Strict Mode: keys `${consultaId}:receta|pedido`. */
  const autoSaveLockRef = useRef(new Set());
  const archivoInputRef = useRef(null);
  const recetaRef = useRef(null);
  const pedidoRef = useRef(null);

  function enqueueDocs(docs) {
    const list = Array.isArray(docs) ? docs.filter(Boolean) : docs ? [docs] : [];
    if (!list.length) return;
    setDocQueue((prev) => [...prev, ...list.filter((d) => !prev.includes(d))]);
    setAutoSaveDocs((prev) => [...prev, ...list.filter((d) => !prev.includes(d))]);
  }

  function cerrarRecetaModal() {
    setRecetaOpen(false);
    setRecetaError("");
  }

  function cerrarPedidoModal() {
    setPedidoOpen(false);
    setPedidoError("");
    setPedidoActivoIdx(0);
  }

  function pedidosDeConsulta() {
    return parsePedidosEstudio(consulta);
  }

  function pedidoActivo() {
    const items = pedidosDeConsulta();
    return items[pedidoActivoIdx] || items[0] || null;
  }

  function nombreArchivoDocumento(prefijo) {
    const mascotaNombre = (paciente?.nombre || consulta?.clinica_pacientes?.nombre || "paciente")
      .replace(/[^\w\-áéíóúñÁÉÍÓÚÑ ]+/gi, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 40);
    const ahora = new Date();
    const fecha = formatDate(ahora).replace(/\//g, "-");
    const hora = `${String(ahora.getHours()).padStart(2, "0")}${String(ahora.getMinutes()).padStart(2, "0")}${String(ahora.getSeconds()).padStart(2, "0")}`;
    return `${prefijo}-${mascotaNombre || "paciente"}-${fecha}-${hora}.jpg`;
  }

  function nombreArchivoReceta() {
    return nombreArchivoDocumento("receta");
  }

  function nombreArchivoPedido() {
    return nombreArchivoDocumento("pedido-estudio");
  }

  function descargarBlobLocal(blob, filename) {
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(objectUrl);
  }

  async function waitForDocumentoReady(ref, { timeoutMs = 5000 } = {}) {
    const start = Date.now();
    while (!ref.current) {
      if (Date.now() - start > timeoutMs) {
        throw new Error("El documento no está listo para exportar.");
      }
      await new Promise((r) => requestAnimationFrame(r));
    }
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    const imgs = Array.from(ref.current.querySelectorAll("img"));
    await Promise.all(
      imgs.map((img) =>
        img.complete
          ? Promise.resolve()
          : new Promise((resolve) => {
              img.addEventListener("load", resolve, { once: true });
              img.addEventListener("error", resolve, { once: true });
            }),
      ),
    );
    await new Promise((r) => setTimeout(r, 80));
  }

  function markAutoSaveDone(kind) {
    setAutoSaveDocs((prev) => prev.filter((d) => d !== kind));
  }

  async function loadArchivosConsulta(pacienteId, consultaKey) {
    if (!pacienteId || !consultaKey) {
      setArchivosConsulta([]);
      return;
    }
    try {
      const rows = await listarArchivos(pacienteId);
      setArchivosConsulta((rows || []).filter((a) => a.consulta_id === consultaKey));
    } catch {
      setArchivosConsulta([]);
    }
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      const [c, pList] = await Promise.all([
        obtenerConsulta(consultaId),
        listarPacientes(clinicaId),
      ]);
      setConsulta(c);
      setPacientes(pList);
      setFirmaVetId(c.veterinario_id || "");

      if (c.paciente_id) {
        const pac = await obtenerPaciente(c.paciente_id);
        setPaciente(pac);
        const clienteId = c.cliente_id || pac.cliente_id || pac.clinica_clientes?.id || null;
        if (clienteId) {
          try {
            setClienteTutor(await obtenerCliente(clienteId));
          } catch {
            setClienteTutor(pac.clinica_clientes || null);
          }
        } else {
          setClienteTutor(pac.clinica_clientes || null);
        }
        const catalogo = vacunasParaEspecie(pac.especie);
        setVacunaForm((f) => ({
          nombre: f.nombre && catalogo.includes(f.nombre) ? f.nombre : catalogo[0] || "",
          fecha: f.fecha || new Date().toISOString().slice(0, 10),
        }));
        await loadArchivosConsulta(pac.id, c.id);
      } else {
        setPaciente(null);
        setClienteTutor(null);
        setArchivosConsulta([]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar la consulta.");
    } finally {
      setLoading(false);
    }
  }

  async function abrirReceta() {
    setRecetaError("");
    if (!formatHcMedicacionLines(consulta.medicacion).length) {
      setRecetaError("La historia no tiene medicación para armar la receta.");
      return false;
    }
    setRecetaBusy("abrir");
    try {
      const clienteId = consulta.cliente_id || paciente?.cliente_id || null;
      const [clinicaData, clienteData] = await Promise.all([
        obtenerClinica(clinicaId),
        clienteId ? obtenerCliente(clienteId) : Promise.resolve(null),
      ]);
      setRecetaClinica(clinicaData);
      setRecetaCliente(clienteData);
      setRecetaOpen(true);
      return true;
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo preparar la receta.");
      return false;
    } finally {
      setRecetaBusy("");
    }
  }

  async function descargarRecetaJpeg() {
    setRecetaBusy("descargar");
    setRecetaError("");
    try {
      await waitForDocumentoReady(recetaRef);
      const file = await exportRecetaJpeg(recetaRef.current, nombreArchivoReceta());
      descargarBlobLocal(file, file.name);
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo descargar la receta.");
    } finally {
      setRecetaBusy("");
    }
  }

  async function persistirRecetaJpeg({ skipConfirm = false, closeOnSuccess = true } = {}) {
    if (!paciente?.id || !consulta?.id) {
      setRecetaError("No hay paciente vinculado para guardar la receta.");
      return false;
    }
    if (!skipConfirm && !(await confirmGuardar("la receta"))) return false;
    setRecetaBusy("guardar");
    setRecetaError("");
    try {
      await waitForDocumentoReady(recetaRef);
      const file = await exportRecetaJpeg(recetaRef.current, nombreArchivoReceta());
      await crearArchivosDesdeFiles(clinicaId, {
        paciente_id: paciente.id,
        consulta_id: consulta.id,
        tipo: "receta",
        files: [file],
      });
      await loadArchivosConsulta(paciente.id, consulta.id);
      if (closeOnSuccess) cerrarRecetaModal();
      setFichaMsg("Receta guardada por separado en esta historia.");
      return true;
    } catch (err) {
      setRecetaError(err instanceof Error ? err.message : "No se pudo guardar la receta.");
      return false;
    } finally {
      setRecetaBusy("");
    }
  }

  async function guardarRecetaJpeg() {
    await persistirRecetaJpeg();
  }

  async function abrirPedidoEstudio(index = 0) {
    setPedidoError("");
    const items = pedidosDeConsulta();
    if (!items.length) {
      setPedidoError("La historia no tiene texto de pedido de estudio.");
      return false;
    }
    const idx = Math.min(Math.max(0, Number(index) || 0), items.length - 1);
    setPedidoBusy("abrir");
    try {
      const clienteId = consulta.cliente_id || paciente?.cliente_id || null;
      const [clinicaData, clienteData] = await Promise.all([
        obtenerClinica(clinicaId),
        clienteId ? obtenerCliente(clienteId) : Promise.resolve(null),
      ]);
      setPedidoClinica(clinicaData);
      setPedidoCliente(clienteData);
      setPedidoActivoIdx(idx);
      setPedidoOpen(true);
      return true;
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo preparar el pedido de estudio.",
      );
      return false;
    } finally {
      setPedidoBusy("");
    }
  }

  async function descargarPedidoJpeg() {
    setPedidoBusy("descargar");
    setPedidoError("");
    try {
      await waitForDocumentoReady(pedidoRef);
      const file = await exportRecetaJpeg(pedidoRef.current, nombreArchivoPedido());
      descargarBlobLocal(file, file.name);
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo descargar el pedido de estudio.",
      );
    } finally {
      setPedidoBusy("");
    }
  }

  async function persistirPedidoJpeg({ skipConfirm = false, closeOnSuccess = true } = {}) {
    if (!paciente?.id || !consulta?.id) {
      setPedidoError("No hay paciente vinculado para guardar el pedido de estudio.");
      return false;
    }
    if (!skipConfirm && !(await confirmGuardar("el pedido de estudio"))) return false;
    setPedidoBusy("guardar");
    setPedidoError("");
    try {
      await waitForDocumentoReady(pedidoRef);
      const file = await exportRecetaJpeg(pedidoRef.current, nombreArchivoPedido());
      await crearArchivosDesdeFiles(clinicaId, {
        paciente_id: paciente.id,
        consulta_id: consulta.id,
        tipo: "pedido_estudio",
        files: [file],
      });
      await loadArchivosConsulta(paciente.id, consulta.id);
      if (closeOnSuccess) cerrarPedidoModal();
      setFichaMsg("Pedido de estudio guardado por separado en esta historia.");
      return true;
    } catch (err) {
      setPedidoError(
        err instanceof Error ? err.message : "No se pudo guardar el pedido de estudio.",
      );
      return false;
    } finally {
      setPedidoBusy("");
    }
  }

  async function guardarPedidoJpeg() {
    await persistirPedidoJpeg();
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consultaId, clinicaId]);

  useEffect(() => {
    if (!autoOpenDoc) return;
    if (Array.isArray(autoOpenDoc)) enqueueDocs(autoOpenDoc);
    else if (autoOpenDoc === "receta" || String(autoOpenDoc).startsWith("pedido")) {
      enqueueDocs([autoOpenDoc === "pedido" ? "pedido:0" : autoOpenDoc]);
    }
    onAutoOpenDocConsumed?.();
  }, [autoOpenDoc, onAutoOpenDocConsumed]);

  useEffect(() => {
    if (recetaOpen || pedidoOpen) {
      docGateRef.current = false;
      return;
    }
    if (docGateRef.current) return;
    if (!docQueue.length || editing || loading || !consulta?.cerrada) return;

    docGateRef.current = true;
    const next = docQueue[0];
    setDocQueue((q) => q.slice(1));
    void (async () => {
      let opened = false;
      if (next === "receta") {
        opened = await abrirReceta();
      } else if (String(next).startsWith("pedido")) {
        const idx = Number(String(next).split(":")[1] || 0);
        opened = await abrirPedidoEstudio(Number.isFinite(idx) ? idx : 0);
      }
      if (!opened) {
        docGateRef.current = false;
        markAutoSaveDone(next);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    docQueue,
    editing,
    loading,
    consulta?.id,
    consulta?.cerrada,
    recetaOpen,
    pedidoOpen,
  ]);

  useEffect(() => {
    if (!recetaOpen || !consulta?.id || !autoSaveDocs.includes("receta")) return;
    const lockKey = `${consulta.id}:receta`;
    if (autoSaveLockRef.current.has(lockKey)) return;
    autoSaveLockRef.current.add(lockKey);
    void (async () => {
      try {
        await persistirRecetaJpeg({ skipConfirm: true, closeOnSuccess: false });
      } finally {
        markAutoSaveDone("receta");
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recetaOpen, autoSaveDocs, consulta?.id]);

  useEffect(() => {
    if (!pedidoOpen || !consulta?.id) return;
    const autoKey = autoSaveDocs.find((d) => String(d).startsWith("pedido"));
    if (!autoKey) return;
    const lockKey = `${consulta.id}:${autoKey}`;
    if (autoSaveLockRef.current.has(lockKey)) return;
    autoSaveLockRef.current.add(lockKey);
    void (async () => {
      try {
        await persistirPedidoJpeg({ skipConfirm: true, closeOnSuccess: false });
      } finally {
        markAutoSaveDone(autoKey);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pedidoOpen, autoSaveDocs, consulta?.id, pedidoActivoIdx]);

  if (loading) return <p className="text-sm text-stone-500">Cargando consulta…</p>;
  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!consulta) return null;

  if (editing) {
    return (
      <ConsultaForm
        clinicaId={clinicaId}
        pacientes={pacientes}
        vets={vets}
        initial={consulta}
        onCancel={() => setEditing(false)}
        onSaved={async (_saved, meta) => {
          setEditing(false);
          await load();
          await onChanged();
          const docs =
            Array.isArray(meta?.abrirDocs) && meta.abrirDocs.length
              ? meta.abrirDocs
              : [
                  meta?.abrirReceta ? "receta" : null,
                  meta?.abrirPedido ? "pedido:0" : null,
                ].filter(Boolean);
          if (docs.length) enqueueDocs(docs);
          else if (meta?.finalizada) {
            setFichaMsg(
              "Consulta firmada. Podés generar la receta o el pedido de estudio abajo.",
            );
          }
        }}
      />
    );
  }

  const nombrePaciente =
    consulta.clinica_pacientes?.nombre || paciente?.nombre || "Paciente";
  const tutor =
    clienteTutor ||
    paciente?.clinica_clientes ||
    null;
  const pacienteMeta = [
    hcFormatEspecie(paciente?.especie),
    hcFormatSexo(paciente?.sexo),
    paciente?.raza?.trim() || "",
    hcFormatEdad(paciente?.fecha_nacimiento),
    consulta.peso != null
      ? `${consulta.peso} kg`
      : paciente?.peso != null
        ? `${paciente.peso} kg`
        : "",
  ].filter(Boolean);
  const medicacionTxt = formatHcMedicacionDisplay(consulta.medicacion) || "";
  const propia = consulta.clinica_id === clinicaId;
  const porCompletar = consultaPendienteCompletar(consulta);
  const recetasGuardadas = (archivosConsulta || []).filter(
    (a) => String(a.tipo || "").toLowerCase() === "receta",
  );
  const pedidosGuardados = (archivosConsulta || []).filter((a) =>
    ["pedido_estudio", "estudio"].includes(String(a.tipo || "").toLowerCase()),
  );
  const pedidosConsulta = parsePedidosEstudio(consulta);
  const mostrarCrearReceta = true;
  const mostrarCrearPedido = pedidosConsulta.length > 0;
  const pesoParam =
    consulta.peso != null
      ? `${consulta.peso} kg`
      : paciente?.peso != null
        ? `${paciente.peso} kg`
        : null;
  const tempParam =
    consulta.temperatura != null ? `${consulta.temperatura} °C` : null;
  const tempLabel =
    consulta.temperatura == null
      ? "—"
      : Number(consulta.temperatura) >= 37.5 && Number(consulta.temperatura) <= 39.2
        ? `Normal (${tempParam})`
        : tempParam;

  return (
    <div className="space-y-5">
      {hideBack ? null : (
        <button type="button" className={v3SecondaryBtn} onClick={onBack}>
          <IconArrowLeft className="h-4 w-4" /> Volver al listado
        </button>
      )}

      <div className={hideBack ? "space-y-5" : `${cardClass} space-y-5`}>
        {/* Header — mismo patrón visual que la lectura del tutor */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-medium text-[#f37021]">Historia clínica</p>
            <h2 className="mt-0.5 text-xl font-semibold tracking-tight text-slate-900">
              {nombrePaciente}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {formatDateTime(consulta.fecha)}
              {consulta.clinicas?.nombre ? ` · ${consulta.clinicas.nombre}` : ""}
              {consulta.clinica_veterinarios?.nombre
                ? ` · ${consulta.clinica_veterinarios.nombre}${
                    consulta.clinica_veterinarios.matricula
                      ? ` · Mat. ${consulta.clinica_veterinarios.matricula}`
                      : ""
                  }`
                : ""}
            </p>
            {(tutor?.nombre_completo || pacienteMeta.length > 0) && (
              <p className="mt-1 text-xs text-slate-500">
                {tutor?.nombre_completo ? `Tutor: ${tutor.nombre_completo}` : null}
                {tutor?.nombre_completo && pacienteMeta.length ? " · " : null}
                {pacienteMeta.join(" · ")}
                {paciente?.enfermedad ? ` · Enfermedad: ${paciente.enfermedad}` : ""}
                {paciente?.alergias ? ` · Alergias: ${paciente.alergias}` : ""}
              </p>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                consulta.cerrada
                  ? "bg-emerald-50 text-emerald-800"
                  : porCompletar
                    ? "bg-orange-100 text-orange-900"
                    : "bg-amber-100 text-amber-900"
              }`}
            >
              {consulta.cerrada
                ? "Firmada"
                : porCompletar
                  ? "Por completar"
                  : "Borrador"}
            </span>
            {!propia ? (
              <span className="inline-flex rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                Solo lectura
              </span>
            ) : (
              <button
                type="button"
                className={porCompletar ? v3PrimaryBtn : v3SecondaryBtn}
                onClick={() => setEditing(true)}
              >
                {porCompletar ? "Completar" : "Editar"}
              </button>
            )}
          </div>
        </div>

        {propia && porCompletar ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
            Historia creada al finalizar el turno. Completá los datos y usá{" "}
            <strong>Finalizar y firmar</strong> cuando esté lista.
          </p>
        ) : null}
        {propia && consulta.cerrada ? (
          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">
            Consulta firmada. Podés seguir editándola; la firma queda registrada.
          </p>
        ) : null}
        {!propia ? (
          <p className="text-xs text-amber-800">
            Historia de otra clínica ({consulta.clinicas?.nombre || "—"}). Solo lectura.
          </p>
        ) : null}

        {/* Motivo, anamnesis, examen */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">
            Motivo, anamnesis y examen físico
          </h3>
          <HcTextBlock label="Motivo de consulta" value={consulta.motivo} />
          <HcTextBlock label="Anamnesis" value={consulta.anamnesis} />
          <HcTextBlock label="Examen físico" value={consulta.examen_fisico} />
          {consulta.observaciones ? (
            <HcTextBlock label="Observaciones" value={consulta.observaciones} />
          ) : null}
        </section>

        {/* Parámetros */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">Parámetros</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <HcParam label="Temperatura" value={tempLabel} />
            <HcParam label="Peso" value={pesoParam} />
            <HcParam label="Mucosas" value={consulta.mucosas} />
            <HcParam label="TLLC" value={consulta.tllc} />
          </div>
        </section>

        {/* Diagnóstico / tratamiento / medicación */}
        <section className="space-y-3">
          <h3 className="text-base font-semibold text-slate-900">Diagnóstico</h3>
          <HcTextBlock
            label="Diagnóstico"
            value={
              consulta.diagnostico
                ? `${consulta.diagnostico}${
                    consulta.incluir_diagnostico_receta ? "" : ""
                  }`
                : null
            }
          />
          {consulta.incluir_uso_veterinario_receta ? (
            <p className="text-xs text-slate-500">Leyenda USO VETERINARIO incluida en la receta.</p>
          ) : null}
          {pedidosConsulta.length ? (
            <div className="space-y-2">
              {pedidosConsulta.map((pedido, idx) => (
                <HcTextBlock
                  key={`pedido-view-${idx}`}
                  label={
                    pedidosConsulta.length > 1
                      ? `Pedido de estudio ${idx + 1}`
                      : "Pedido de estudio"
                  }
                  value={`${pedido.texto}${
                    pedido.incluir_diagnostico ? " · (incluye diagnóstico)" : ""
                  }`}
                />
              ))}
            </div>
          ) : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <HcTextBlock label="Tratamiento" value={consulta.tratamiento} />
            <HcTextBlock
              label="Medicación"
              value={medicacionTxt}
              tone="orange"
            />
          </div>
        </section>

        {/* Acciones rápidas ficha */}
        {paciente && propia ? (
          <section className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {[
                { key: "vacuna", label: "Vacuna" },
                { key: "desparasitacion", label: "Desparasitación" },
                { key: "archivo", label: "Archivo" },
                { key: "medicacion", label: "Medicación" },
              ].map((btn) => (
                <button
                  key={btn.key}
                  type="button"
                  className={`${v3SecondaryBtn} ${
                    openAdd === btn.key ? "border-[#f37021] text-[#f37021]" : ""
                  }`}
                  onClick={() =>
                    setOpenAdd((v) => (v === btn.key ? null : btn.key))
                  }
                >
                  {btn.label} <span aria-hidden>+</span>
                </button>
              ))}
            </div>
            {fichaMsg ? <p className="text-sm text-emerald-700">{fichaMsg}</p> : null}
            {fichaErr ? <p className="text-sm text-red-700">{fichaErr}</p> : null}

            {openAdd === "vacuna" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!(await confirmGuardar(`la vacuna “${vacunaForm.nombre.trim()}”`))) {
                      return;
                    }
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      const fecha =
                        vacunaForm.fecha || new Date().toISOString().slice(0, 10);
                      await crearVacuna(clinicaId, {
                        paciente_id: paciente.id,
                        nombre: vacunaForm.nombre,
                        fecha,
                        proxima_fecha: proximaFechaDesdeAplicacion(fecha),
                        veterinario_id: consulta.veterinario_id || null,
                      });
                      setFichaMsg("Vacuna cargada en la ficha del paciente.");
                      setOpenAdd(null);
                      setVacunaForm({
                        nombre: vacunasParaEspecie(paciente.especie)[0] || "",
                        fecha: new Date().toISOString().slice(0, 10),
                      });
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error ? err.message : "No se pudo cargar la vacuna.",
                      );
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                >
                  <select
                    required
                    className={fieldClass}
                    value={vacunaForm.nombre}
                    onChange={(e) =>
                      setVacunaForm((f) => ({ ...f, nombre: e.target.value }))
                    }
                  >
                    {vacunasParaEspecie(paciente.especie).map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <label className="block text-xs text-slate-500">
                    Fecha de colocación
                    <input
                      type="date"
                      required
                      className={`${fieldClass} mt-1`}
                      value={vacunaForm.fecha}
                      onChange={(e) =>
                        setVacunaForm((f) => ({ ...f, fecha: e.target.value }))
                      }
                    />
                  </label>
                  <button type="submit" className={v3PrimaryBtn} disabled={busyFicha}>
                    Guardar vacuna
                  </button>
                </form>
              </div>
            ) : null}

            {openAdd === "desparasitacion" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (
                      !(await confirmGuardar(
                        `la desparasitación “${despForm.producto.trim()}”`,
                      ))
                    ) {
                      return;
                    }
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      await crearDesparasitacion(clinicaId, {
                        paciente_id: paciente.id,
                        ...despForm,
                      });
                      setDespForm({
                        tipo: "interna",
                        producto: "",
                        fecha: "",
                        proxima_fecha: "",
                      });
                      setFichaMsg("Desparasitación cargada en la ficha del paciente.");
                      setOpenAdd(null);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error
                          ? err.message
                          : "No se pudo cargar la desparasitación.",
                      );
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                >
                  <label className="block text-xs text-slate-500">
                    Tipo
                    <select
                      required
                      className={`${fieldClass} mt-1`}
                      value={despForm.tipo}
                      onChange={(e) =>
                        setDespForm((v) => ({ ...v, tipo: e.target.value }))
                      }
                    >
                      {DESPARASITACION_TIPOS.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    required
                    placeholder="Producto"
                    className={fieldClass}
                    value={despForm.producto}
                    onChange={(e) =>
                      setDespForm((v) => ({ ...v, producto: e.target.value }))
                    }
                  />
                  <label className="block text-xs text-slate-500">
                    Fecha de aplicación
                    <input
                      type="date"
                      className={`${fieldClass} mt-1`}
                      value={despForm.fecha}
                      onChange={(e) =>
                        setDespForm((v) => ({ ...v, fecha: e.target.value }))
                      }
                    />
                  </label>
                  <label className="block text-xs text-slate-500">
                    Fecha de próxima dosis
                    <input
                      type="date"
                      className={`${fieldClass} mt-1`}
                      value={despForm.proxima_fecha}
                      onChange={(e) =>
                        setDespForm((v) => ({ ...v, proxima_fecha: e.target.value }))
                      }
                    />
                  </label>
                  <button type="submit" className={v3PrimaryBtn} disabled={busyFicha}>
                    Guardar desparasitación
                  </button>
                </form>
              </div>
            ) : null}

            {openAdd === "archivo" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const files = archivoForm.files || [];
                    if (!files.length) {
                      setFichaErr("Seleccioná al menos un archivo del ordenador.");
                      return;
                    }
                    const label =
                      files.length === 1
                        ? `el archivo “${files[0].name}”`
                        : `los ${files.length} archivos seleccionados`;
                    if (!(await confirmGuardar(label))) return;
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      await crearArchivosDesdeFiles(clinicaId, {
                        paciente_id: paciente.id,
                        consulta_id: consulta.id,
                        tipo: archivoForm.tipo,
                        files,
                      });
                      setArchivoForm({ tipo: "estudio", files: [] });
                      if (archivoInputRef.current) archivoInputRef.current.value = "";
                      await loadArchivosConsulta(paciente.id, consulta.id);
                      setFichaMsg(
                        files.length === 1
                          ? "Archivo cargado en la ficha del paciente."
                          : `${files.length} archivos cargados en la ficha del paciente.`,
                      );
                      setOpenAdd(null);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error ? err.message : "No se pudo adjuntar el archivo.",
                      );
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                >
                  <select
                    className={fieldClass}
                    value={archivoForm.tipo}
                    onChange={(e) =>
                      setArchivoForm((v) => ({ ...v, tipo: e.target.value }))
                    }
                  >
                    <option value="estudio">Estudio</option>
                    <option value="foto">Foto</option>
                    <option value="lab">Laboratorio</option>
                    <option value="receta">Receta</option>
                    <option value="otro">Otro</option>
                  </select>
                  <label className="block text-xs text-slate-500">
                    Archivos del ordenador
                    <input
                      ref={archivoInputRef}
                      required
                      type="file"
                      multiple
                      className={`${fieldClass} mt-1`}
                      onChange={(e) =>
                        setArchivoForm((v) => ({
                          ...v,
                          files: Array.from(e.target.files || []),
                        }))
                      }
                    />
                  </label>
                  {archivoForm.files?.length ? (
                    <ul className="space-y-1 text-xs text-slate-600">
                      {archivoForm.files.map((f) => (
                        <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                          {f.name} · {(f.size / 1024).toFixed(0)} KB
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <button type="submit" className={v3PrimaryBtn} disabled={busyFicha}>
                    {archivoForm.files?.length > 1 ? "Adjuntar archivos" : "Adjuntar"}
                  </button>
                </form>
              </div>
            ) : null}

            {openAdd === "medicacion" ? (
              <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                <form
                  className="space-y-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!(await confirmGuardar(`la medicación “${medForm.titulo.trim()}”`))) {
                      return;
                    }
                    setBusyFicha(true);
                    setFichaMsg("");
                    setFichaErr("");
                    try {
                      await crearTratamiento(clinicaId, {
                        paciente_id: paciente.id,
                        titulo: medForm.titulo,
                        detalle: medForm.detalle,
                        fecha_inicio: medForm.fecha_inicio,
                        fecha_fin: medForm.fecha_fin,
                        de_por_vida: medForm.de_por_vida,
                        horarios: normalizeHorarios(medForm.horarios),
                      });
                      setMedForm({
                        titulo: "",
                        detalle: "",
                        fecha_inicio: new Date().toISOString().slice(0, 10),
                        fecha_fin: "",
                        de_por_vida: false,
                        horarios: [""],
                      });
                      setFichaMsg("Medicación cargada en la ficha del paciente.");
                      setOpenAdd(null);
                    } catch (err) {
                      setFichaErr(
                        err instanceof Error ? err.message : "No se pudo cargar la medicación.",
                      );
                    } finally {
                      setBusyFicha(false);
                    }
                  }}
                >
                  <input
                    required
                    placeholder="Nombre del medicamento"
                    className={fieldClass}
                    value={medForm.titulo}
                    onChange={(e) => setMedForm((v) => ({ ...v, titulo: e.target.value }))}
                  />
                  <input
                    placeholder="Detalle / dosis"
                    className={fieldClass}
                    value={medForm.detalle}
                    onChange={(e) => setMedForm((v) => ({ ...v, detalle: e.target.value }))}
                  />
                  <label className="block text-xs text-slate-500">
                    Inicio
                    <input
                      type="date"
                      required
                      className={`${fieldClass} mt-1`}
                      value={medForm.fecha_inicio}
                      onChange={(e) =>
                        setMedForm((v) => ({ ...v, fecha_inicio: e.target.value }))
                      }
                    />
                  </label>
                  <MedicacionExtrasFields
                    fieldClass={fieldClass}
                    horarios={medForm.horarios}
                    onHorariosChange={(horarios) => setMedForm((v) => ({ ...v, horarios }))}
                    dePorVida={medForm.de_por_vida}
                    onDePorVidaChange={(de_por_vida) =>
                      setMedForm((v) => ({
                        ...v,
                        de_por_vida,
                        fecha_fin: de_por_vida ? "" : v.fecha_fin,
                      }))
                    }
                    fechaFin={medForm.fecha_fin}
                    onFechaFinChange={(fecha_fin) =>
                      setMedForm((v) => ({ ...v, fecha_fin }))
                    }
                    fechaFinLabel="Fecha de finalización"
                  />
                  <button type="submit" className={v3PrimaryBtn} disabled={busyFicha}>
                    Guardar medicación
                  </button>
                </form>
              </div>
            ) : null}
          </section>
        ) : null}

        {/* Pie firma / cerrar */}
        {consulta.cerrada ? (
          <div className="flex flex-col gap-4 rounded-xl border border-emerald-100 bg-emerald-50/90 p-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="space-y-2 text-sm text-emerald-900">
              <p>
                Firmada · {consulta.firmado_por || "—"} ·{" "}
                {formatDateTime(consulta.cerrado_en)}
              </p>
              {consulta.firma_imagen ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={consulta.firma_imagen}
                  alt="Firma digital"
                  className="h-16 w-40 rounded-lg border border-emerald-200 bg-white object-contain"
                />
              ) : null}
              {recetaError && !recetaOpen ? (
                <p className="text-sm text-red-700" role="alert">
                  {recetaError}
                </p>
              ) : null}
              {pedidoError && !pedidoOpen ? (
                <p className="text-sm text-red-700" role="alert">
                  {pedidoError}
                </p>
              ) : null}
              {propia &&
              paciente &&
              !formatHcMedicacionLines(consulta.medicacion).length ? (
                <p className="text-xs text-amber-800">
                  Agregá medicación en la historia para poder generar la receta.
                </p>
              ) : null}
              {recetasGuardadas.length || pedidosGuardados.length ? (
                <p className="text-xs text-emerald-800">
                  {recetasGuardadas.length
                    ? `${recetasGuardadas.length} receta${recetasGuardadas.length === 1 ? "" : "s"} guardada${recetasGuardadas.length === 1 ? "" : "s"}`
                    : null}
                  {recetasGuardadas.length && pedidosGuardados.length ? " · " : null}
                  {pedidosGuardados.length
                    ? `${pedidosGuardados.length} pedido${pedidosGuardados.length === 1 ? "" : "s"} de estudio`
                    : null}
                  . Podés crear otra y se guarda por separado.
                </p>
              ) : null}
            </div>
            {propia && paciente && (mostrarCrearReceta || mostrarCrearPedido) ? (
              <div className="flex flex-wrap gap-2">
                {mostrarCrearReceta ? (
                  <button
                    type="button"
                    className={v3PrimaryBtn}
                    disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                    onClick={abrirReceta}
                  >
                    {recetaBusy === "abrir"
                      ? "Preparando…"
                      : recetasGuardadas.length
                        ? "Crear otra receta"
                        : "Crear receta"}
                  </button>
                ) : null}
                {mostrarCrearPedido
                  ? pedidosConsulta.map((pedido, idx) => (
                      <button
                        key={`crear-pedido-${idx}`}
                        type="button"
                        className={v3SecondaryBtn}
                        disabled={Boolean(recetaBusy) || Boolean(pedidoBusy)}
                        onClick={() => abrirPedidoEstudio(idx)}
                        title={pedido.texto}
                      >
                        {pedidoBusy === "abrir" && pedidoActivoIdx === idx
                          ? "Preparando…"
                          : pedidosConsulta.length > 1
                            ? `Crear pedido ${idx + 1}`
                            : pedidosGuardados.length
                              ? "Crear otro pedido de estudio"
                              : "Crear pedido de estudio"}
                      </button>
                    ))
                  : null}
              </div>
            ) : null}
          </div>
        ) : propia ? (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <Field label="Veterinario que firma" id="hc-firma-vet">
              <select
                id="hc-firma-vet"
                className={fieldClass}
                value={firmaVetId}
                onChange={(e) => setFirmaVetId(e.target.value)}
              >
                <option value="">Seleccionar veterinario…</option>
                {vets.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nombre}
                    {v.matricula ? ` · Mat. ${v.matricula}` : ""}
                  </option>
                ))}
              </select>
            </Field>
            {firmaVetId ? (
              (() => {
                const vet = vets.find((v) => v.id === firmaVetId);
                if (!vet?.firma_digital) {
                  return (
                    <p className="text-sm text-amber-800">
                      Ese veterinario no tiene firma digital. Registrate en Configuración →
                      Veterinarios.
                    </p>
                  );
                }
                return (
                  <div className="flex flex-wrap items-end gap-4">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={vet.firma_digital}
                      alt={`Firma de ${vet.nombre}`}
                      className="h-16 w-40 rounded-lg border border-slate-200 bg-white object-contain"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      className={v3PrimaryBtn}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const firmadoPor = `${vet.nombre}${
                            vet.matricula ? ` · Mat. ${vet.matricula}` : ""
                          }`;
                          await cerrarConsulta(consulta.id, {
                            firmadoPor,
                            firmaImagen: vet.firma_digital,
                            clinicaId,
                          });
                          await load();
                          await onChanged();
                        } catch (err) {
                          setError(err instanceof Error ? err.message : "No se pudo cerrar.");
                        } finally {
                          setBusy(false);
                        }
                      }}
                    >
                      Cerrar / firmar consulta
                    </button>
                  </div>
                );
              })()
            ) : null}
          </div>
        ) : null}

        {archivosConsulta.length ? (
          <section className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">Archivos de esta historia</h3>
            <ul className="space-y-1.5 text-sm">
              {archivosConsulta.map((a) => {
                const tipo = String(a.tipo || "").toLowerCase();
                const etiqueta =
                  tipo === "receta"
                    ? "Receta"
                    : tipo === "pedido_estudio" || tipo === "estudio"
                      ? "Pedido de estudio"
                      : a.tipo || "archivo";
                return (
                  <li key={a.id} className="flex flex-wrap items-center gap-2">
                    <V3Badge tone="gray">{etiqueta}</V3Badge>
                    <a
                      href={a.url}
                      target="_blank"
                      rel="noreferrer"
                      className="font-medium text-[#f37021] hover:underline"
                    >
                      {a.nombre}
                    </a>
                    <span className="text-xs text-slate-400">{formatDateTime(a.creado_en)}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </div>

      {recetaOpen ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <p className="text-sm font-medium text-[#f37021]">Vista previa</p>
                <h3 className="text-lg font-semibold text-slate-900">Receta</h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={cerrarRecetaModal}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={descargarRecetaJpeg}
                >
                  {recetaBusy === "descargar" ? "Descargando…" : "Descargar"}
                </button>
                <button
                  type="button"
                  className={v3PrimaryBtn}
                  disabled={Boolean(recetaBusy)}
                  onClick={guardarRecetaJpeg}
                >
                  {recetaBusy === "guardar" ? "Guardando…" : "Guardar receta JPEG"}
                </button>
              </div>
            </div>
            {recetaError ? (
              <p className="px-4 pt-3 text-sm text-red-700 sm:px-5" role="alert">
                {recetaError}
              </p>
            ) : null}
            <div className="overflow-x-auto bg-slate-100 p-4 sm:p-6">
              <div className="mx-auto w-fit shadow-md">
                <RecetaDocumento
                  ref={recetaRef}
                  clinica={recetaClinica}
                  paciente={paciente}
                  cliente={recetaCliente}
                  medicacion={consulta.medicacion}
                  diagnostico={
                    consulta.incluir_diagnostico_receta ? consulta.diagnostico : ""
                  }
                  firmaImagen={consulta.firma_imagen}
                  firmadoPor={consulta.firmado_por}
                  fechaHoy={formatDate(new Date())}
                  config={{
                    ...recetaConfigDeClinica(recetaClinica),
                    leyenda_uso_veterinario: Boolean(
                      consulta.incluir_uso_veterinario_receta,
                    ),
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {pedidoOpen ? (
        <div className="fixed inset-0 z-[60] flex items-start justify-center overflow-y-auto bg-slate-900/50 p-4 sm:p-8">
          <div className="w-full max-w-4xl rounded-2xl border border-slate-200 bg-white shadow-xl">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-5">
              <div>
                <p className="text-sm font-medium text-[#f37021]">Vista previa</p>
                <h3 className="text-lg font-semibold text-slate-900">
                  Pedido de estudio
                  {pedidosDeConsulta().length > 1 ? ` ${pedidoActivoIdx + 1}` : ""}
                </h3>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={cerrarPedidoModal}
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  className={v3SecondaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={descargarPedidoJpeg}
                >
                  {pedidoBusy === "descargar" ? "Descargando…" : "Descargar"}
                </button>
                <button
                  type="button"
                  className={v3PrimaryBtn}
                  disabled={Boolean(pedidoBusy)}
                  onClick={guardarPedidoJpeg}
                >
                  {pedidoBusy === "guardar" ? "Guardando…" : "Guardar pedido JPEG"}
                </button>
              </div>
            </div>
            {pedidoError ? (
              <p className="px-4 pt-3 text-sm text-red-700 sm:px-5" role="alert">
                {pedidoError}
              </p>
            ) : null}
            <div className="overflow-x-auto bg-slate-100 p-4 sm:p-6">
              <div className="mx-auto w-fit shadow-md">
                <PedidoEstudioDocumento
                  ref={pedidoRef}
                  clinica={pedidoClinica}
                  paciente={paciente}
                  cliente={pedidoCliente}
                  texto={pedidoActivo()?.texto || ""}
                  diagnostico={
                    pedidoActivo()?.incluir_diagnostico ? consulta.diagnostico : ""
                  }
                  firmaImagen={consulta.firma_imagen}
                  firmadoPor={consulta.firmado_por}
                  fechaHoy={formatDate(new Date())}
                  config={recetaConfigDeClinica(pedidoClinica)}
                />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function hcFormatEspecie(especie) {
  const s = String(especie || "").trim().toLowerCase();
  if (s === "perro" || s === "canino") return "Canino";
  if (s === "gato" || s === "felino") return "Felino";
  return String(especie || "").trim();
}

function hcFormatSexo(sexo) {
  const s = String(sexo || "").trim().toLowerCase();
  if (s === "hembra") return "Hembra";
  if (s === "macho") return "Macho";
  return String(sexo || "").trim();
}

function hcFormatEdad(fechaNacimiento) {
  const birth = parseAppDate(fechaNacimiento);
  if (!birth) return "";
  const now = new Date();
  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  if (now.getDate() < birth.getDate()) months -= 1;
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 0) return "";
  if (years === 0) {
    if (months <= 0) return "menos de 1 mes";
    return months === 1 ? "1 mes" : `${months} meses`;
  }
  if (years === 1 && months === 0) return "1 año";
  if (months === 0) return `${years} años`;
  const yLabel = years === 1 ? "1 año" : `${years} años`;
  const mLabel = months === 1 ? "1 mes" : `${months} meses`;
  return `${yLabel} y ${mLabel}`;
}

function HcParam({ label, value }) {
  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 shadow-sm">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-sm font-semibold text-slate-900">{value || "—"}</p>
    </div>
  );
}

function HcTextBlock({ label, value, tone = "slate" }) {
  const tones = {
    slate: "border-slate-200 bg-slate-50",
    orange: "border-orange-100 bg-[#fff4eb]",
    blue: "border-sky-100 bg-sky-50",
  };
  return (
    <div className={`rounded-xl border px-3 py-3 shadow-sm ${tones[tone] || tones.slate}`}>
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1.5 whitespace-pre-line text-sm text-slate-800">{value || "—"}</p>
    </div>
  );
}
