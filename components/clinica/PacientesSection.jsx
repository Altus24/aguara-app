"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import { ConsultaForm, DetalleConsulta } from "@/components/clinica/HistoriasSection";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import {
  cardClass,
  Field,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { IconCalendar, IconFilePlus } from "@/components/clinica/v3/icons";
import { V3Modal } from "@/components/clinica/v3/ui";
import { ConsultaHistorialList } from "@/components/hc/ConsultaHistorialUi";
import { formatIdentificadorPublico } from "@/lib/chapitas/chapitaId";
import MascotaRegistroFields, {
  ESPECIES_MASCOTA,
  SEXOS_MASCOTA,
  TEMPERAMENTOS_MASCOTA,
  emptyPetFormConCabecera,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import MedicacionExtrasFields, {
  formatHorariosLabel,
  normalizeHorarios,
} from "@/components/mascotas/MedicacionExtrasFields";
import VacunasCatalogoList from "@/components/mascotas/VacunasCatalogoList";
import ReadField from "@/components/shared/ReadField";
import {
  IconAlergias,
  IconCastrado,
  IconChip,
  IconColor,
  IconEnfermedad,
  IconEspecie,
  IconId,
  IconNacimiento,
  IconNotas,
  IconPencil,
  IconPeso,
  IconRaza,
  IconSexo,
  IconSistema,
  IconTemperamento,
  IconTutor,
} from "@/components/shared/petProfileIcons";
import {
  actualizarNotasInternasPaciente,
  actualizarPaciente,
  actualizarVacuna,
  consultaPendienteCompletar,
  crearArchivosDesdeFiles,
  crearCliente,
  crearDesparasitacion,
  crearPaciente,
  crearRecordatorio,
  crearVacuna,
  listarArchivosPacienteCompletas,
  listarClientes,
  listarConsultas,
  listarDesparasitacionesPacienteCompletas,
  listarPacientes,
  listarRecordatoriosPaciente,
  listarTratamientosPaciente,
  listarVacunasPacienteCompletas,
  listarVeterinarios,
  marcarPacienteFallecido,
  obtenerPaciente,
} from "@/lib/chapitas/clinicaOps";
import { listarServiciosActivos } from "@/lib/chapitas/clinicas";
import { razasParaEspecie } from "@/lib/chapitas/razas";
import { crearTratamiento } from "@/lib/chapitas/mascotaPerfil";
import { supabase } from "@/lib/chapitas/supabaseClient";
import { confirmGuardar } from "@/lib/confirmAction";

const MAX_PHOTO_BYTES = 4 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const FICHA_NUEVO = "__nuevo__";

function castradoToForm(value) {
  if (value === true || value === "si") return "si";
  if (value === false || value === "no") return "no";
  if (value === "ns" || value == null) return "ns";
  return "";
}

function castradoLabel(value) {
  if (value === true || value === "si") return "Sí";
  if (value === false || value === "no") return "No";
  if (value === "ns" || value == null) return "No sé";
  return "—";
}

function formFromPaciente(p) {
  return {
    nombre: p?.nombre || "",
    especie: p?.especie || "Perro",
    raza: p?.raza || "",
    sexo: p?.sexo || "",
    castrado: castradoToForm(p?.castrado),
    temperamento: p?.temperamento || "",
    fecha_nacimiento: p?.fecha_nacimiento || "",
    peso: p?.peso ?? "",
    color: p?.color || "",
    chip: p?.chip || "",
    enfermedad: p?.enfermedad || "",
    alergias: p?.alergias || "",
    chapita_codigo: formatIdentificadorPublico(p?.chapita_codigo) || "",
    fallecido: Boolean(p?.fallecido),
  };
}

export default function PacientesSection({ clinicaId, compactHeader = false }) {
  const [q, setQ] = useState("");
  const [items, setItems] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState(null);
  const [showForm, setShowForm] = useState(false);

  async function reload(search = q) {
    setLoading(true);
    setError("");
    try {
      const [pacientes, clients] = await Promise.all([
        listarPacientes(clinicaId, search),
        listarClientes(clinicaId),
      ]);
      setItems(pacientes);
      setClientes(clients);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar pacientes.");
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
      <FichaPaciente
        clinicaId={clinicaId}
        pacienteId={selectedId}
        onBack={() => setSelectedId(null)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {compactHeader ? null : (
          <div>
            <h2 className="text-lg font-semibold text-aguara-ink">Pacientes</h2>
            <p className="text-sm text-stone-500">Listado de mascotas de la clínica</p>
          </div>
        )}
        <button type="button" className={primaryBtnClass} onClick={() => setShowForm((v) => !v)}>
          {showForm ? "Cerrar" : "Nueva mascota"}
        </button>
      </div>

      <div className="flex gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar por nombre, N° sistema (AG-…), chapita, especie o raza"
          className={fieldClass}
        />
        <button type="button" className={secondaryBtnClass} onClick={() => reload(q)}>
          Buscar
        </button>
      </div>

      {showForm ? (
        <NuevoPacienteForm
          clinicaId={clinicaId}
          clientes={clientes}
          onCreated={async () => {
            setShowForm(false);
            await reload();
          }}
          onClientCreated={async () => {
            setClientes(await listarClientes(clinicaId));
          }}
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
        ) : items.length === 0 ? (
          <p className="text-sm text-stone-500">Todavía no hay pacientes cargados.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {items.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  onClick={() => setSelectedId(p.id)}
                  className="flex w-full items-center justify-between gap-3 py-3 text-left hover:bg-stone-50"
                >
                  <div>
                    <p className="font-medium text-aguara-ink">
                      {p.nombre}
                      {p.fallecido ? (
                        <span className="ml-2 rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                          fallecido/a
                        </span>
                      ) : null}
                    </p>
                    <p className="text-sm text-stone-500">
                      {p.nro_sistema ? `${p.nro_sistema} · ` : ""}
                      {p.especie}
                      {p.raza ? ` · ${p.raza}` : ""} · Dueño:{" "}
                      {p.clinica_clientes?.nombre_completo || "—"}
                    </p>
                  </div>
                  <span className="text-sm text-aguara-orange">Ver ficha</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function NuevoPacienteForm({ clinicaId, clientes, onCreated, onClientCreated }) {
  const [form, setForm] = useState(() => ({
    cliente_id: "",
    chapita_codigo: "",
    nuevo_cliente_nombre: "",
    nuevo_cliente_email: "",
    nuevo_cliente_telefono: "",
    nuevo_cliente_telefono_secundario: "",
    nuevo_cliente_direccion: "",
    ...emptyPetFormConCabecera(clinicaId),
  }));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [crearDueño, setCrearDueño] = useState(false);
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    setForm((f) =>
      f.clinica_cabecera_id === clinicaId ? f : { ...f, clinica_cabecera_id: clinicaId || "" },
    );
  }, [clinicaId]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!PHOTO_TYPES.has(file.type)) {
      setError("La foto tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setError("La foto no puede superar 4 MB.");
      event.target.value = "";
      return;
    }
    setError("");
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    const url = URL.createObjectURL(file);
    previewRef.current = url;
    setFoto(file);
    setPreview(url);
  }

  async function uploadFotoPaciente() {
    if (!foto) return null;
    const extension =
      foto.type === "image/png" ? "png" : foto.type === "image/webp" ? "webp" : "jpg";
    const path = `clinica/${clinicaId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from("mascotas-fotos")
      .upload(path, foto, { contentType: foto.type, upsert: false });
    if (uploadError) {
      throw new Error(
        /bucket not found/i.test(uploadError.message)
          ? "Falta el bucket mascotas-fotos."
          : "No se pudo subir la foto.",
      );
    }
    const { data } = supabase.storage.from("mascotas-fotos").getPublicUrl(path);
    return data.publicUrl;
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const invalid = validateMascotaRegistroForm(form);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!(await confirmGuardar("el nuevo paciente"))) return;
    setSaving(true);
    setError("");
    try {
      let clienteId = form.cliente_id;
      if (crearDueño) {
        if (!form.nuevo_cliente_nombre.trim() || !form.nuevo_cliente_telefono.trim()) {
          throw new Error("Completá nombre y teléfono del dueño.");
        }
        if (!form.nuevo_cliente_email.trim()) {
          throw new Error("El email del dueño es obligatorio para que figure en Tutores Aguará.");
        }
        const cliente = await crearCliente(clinicaId, {
          nombre_completo: form.nuevo_cliente_nombre,
          email: form.nuevo_cliente_email,
          telefono: form.nuevo_cliente_telefono,
          telefono_secundario: form.nuevo_cliente_telefono_secundario,
          direccion: form.nuevo_cliente_direccion,
        });
        clienteId = cliente.id;
        await onClientCreated();
      }
      if (!clienteId) throw new Error("Seleccioná o creá un dueño.");
      const fotoUrl = await uploadFotoPaciente();
      await crearPaciente(clinicaId, {
        cliente_id: clienteId,
        nombre: form.nombre_mascota,
        especie: form.especie,
        raza: form.raza,
        sexo: form.sexo,
        castrado: form.castrado,
        fecha_nacimiento: form.fecha_nacimiento,
        peso: form.peso,
        nro_chip: form.nro_chip,
        enfermedad: form.enfermedad,
        medicacion: form.medicacion,
        datos_adicionales: form.datos_adicionales,
        foto_url: fotoUrl,
        chapita_codigo: form.chapita_codigo,
        clinica_cabecera_id: form.clinica_cabecera_id || null,
        clinica_ref_nombre: form.clinica_ref_nombre,
        clinica_ref_direccion: form.clinica_ref_direccion,
        clinica_ref_telefono: form.clinica_ref_telefono,
      });
      await onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} space-y-4`}>
      <h3 className="font-semibold text-aguara-ink">Nueva mascota</h3>
      <label className="flex items-center gap-2 text-sm text-stone-700">
        <input
          type="checkbox"
          checked={crearDueño}
          onChange={(e) => setCrearDueño(e.target.checked)}
        />
        Crear dueño nuevo
      </label>
      {crearDueño ? (
        <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/70 p-3">
          <p className="text-sm font-medium text-aguara-ink">Datos del dueño</p>
          <p className="text-xs text-stone-500">
            Con email y teléfono también queda como tutor Aguará y aparece en el buscador de
            Tutores.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Nombre y apellido *" id="np-dueno">
              <input
                id="np-dueno"
                required
                className={fieldClass}
                value={form.nuevo_cliente_nombre}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nuevo_cliente_nombre: e.target.value }))
                }
              />
            </Field>
            <Field label="Teléfono *" id="np-tel">
              <input
                id="np-tel"
                type="tel"
                required
                className={fieldClass}
                value={form.nuevo_cliente_telefono}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nuevo_cliente_telefono: e.target.value }))
                }
              />
            </Field>
            <Field label="Email *" id="np-email">
              <input
                id="np-email"
                type="email"
                required
                className={fieldClass}
                value={form.nuevo_cliente_email}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nuevo_cliente_email: e.target.value }))
                }
              />
            </Field>
            <Field label="Tel. secundario" id="np-tel2">
              <input
                id="np-tel2"
                type="tel"
                className={fieldClass}
                value={form.nuevo_cliente_telefono_secundario}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    nuevo_cliente_telefono_secundario: e.target.value,
                  }))
                }
              />
            </Field>
            <Field label="Dirección" id="np-dir" className="sm:col-span-2">
              <input
                id="np-dir"
                className={fieldClass}
                value={form.nuevo_cliente_direccion}
                onChange={(e) =>
                  setForm((f) => ({ ...f, nuevo_cliente_direccion: e.target.value }))
                }
              />
            </Field>
          </div>
        </div>
      ) : (
        <Field label="Dueño *" id="np-cliente">
          <select
            id="np-cliente"
            required
            className={fieldClass}
            value={form.cliente_id}
            onChange={(e) => setForm((f) => ({ ...f, cliente_id: e.target.value }))}
          >
            <option value="">Seleccionar…</option>
            {clientes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nombre_completo}
                {c.telefono ? ` · ${c.telefono}` : ""}
              </option>
            ))}
          </select>
        </Field>
      )}

      <MascotaRegistroFields
        form={form}
        onChange={(name, value) => setForm((f) => ({ ...f, [name]: value }))}
        preview={preview}
        onPhoto={handlePhoto}
        fieldClass={fieldClass}
        fotoInputId="np-foto"
        clinicas={clinicasCabecera}
      />

      <Field label="Código identificador (opcional)" id="np-chapita">
        <input
          id="np-chapita"
          className={fieldClass}
          placeholder="Ej. T1-004 — dejar vacío si aún no tiene"
          value={form.chapita_codigo}
          onChange={(e) => setForm((f) => ({ ...f, chapita_codigo: e.target.value }))}
        />
      </Field>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={saving} className={primaryBtnClass}>
        {saving ? "Guardando…" : "Guardar paciente"}
      </button>
    </form>
  );
}

export function FichaPaciente({ clinicaId, pacienteId, onBack, initialEditing = false }) {
  const [paciente, setPaciente] = useState(null);
  const [consultas, setConsultas] = useState([]);
  const [vacunas, setVacunas] = useState([]);
  const [desparas, setDesparas] = useState([]);
  const [archivos, setArchivos] = useState([]);
  const [recordatorios, setRecordatorios] = useState([]);
  const [tratamientos, setTratamientos] = useState([]);
  const [vets, setVets] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showCitaForm, setShowCitaForm] = useState(false);
  const [showHcForm, setShowHcForm] = useState(false);
  const [selectedConsultaId, setSelectedConsultaId] = useState(null);
  const [citaMsg, setCitaMsg] = useState("");
  const [busyFicha, setBusyFicha] = useState(false);
  const [fichaMsg, setFichaMsg] = useState("");
  const [fichaErr, setFichaErr] = useState("");
  const [despSel, setDespSel] = useState(FICHA_NUEVO);
  const [archivoSel, setArchivoSel] = useState(FICHA_NUEVO);
  const [recordatorioSel, setRecordatorioSel] = useState(FICHA_NUEVO);
  const [tratamientoSel, setTratamientoSel] = useState(FICHA_NUEVO);
  const [despForm, setDespForm] = useState({ producto: "", fecha: "", proxima_fecha: "" });
  const [archivoForm, setArchivoForm] = useState({ tipo: "estudio", files: [] });
  const archivoInputRef = useRef(null);
  const [recordatorioForm, setRecordatorioForm] = useState({
    tipo: "medicacion",
    titulo: "",
    detalle: "",
    fecha_proxima: "",
    de_por_vida: false,
    horarios: [""],
  });
  const [tratamientoForm, setTratamientoForm] = useState({
    titulo: "",
    detalle: "",
    fecha_inicio: "",
    fecha_fin: "",
    de_por_vida: false,
    horarios: [""],
  });
  const [editing, setEditing] = useState(Boolean(initialEditing));
  const [editForm, setEditForm] = useState(() => formFromPaciente(null));
  const [savingEdit, setSavingEdit] = useState(false);
  const [notasInternas, setNotasInternas] = useState("");
  const [savingNotasInternas, setSavingNotasInternas] = useState(false);
  const [showNotasInternasModal, setShowNotasInternasModal] = useState(false);

  function syncSeleccion(items, setCurrent) {
    setCurrent((prev) => {
      if (!items.length) return FICHA_NUEVO;
      if (prev !== FICHA_NUEVO && items.some((item) => String(item.id) === String(prev))) {
        return String(prev);
      }
      return String(items[0].id);
    });
  }

  async function reloadFicha() {
    const p = await obtenerPaciente(pacienteId);
    const [c, v, d, a, rec, trat, vetsRows, serviciosRows, clientesRows] = await Promise.all([
      listarConsultas(clinicaId, { pacienteId }),
      listarVacunasPacienteCompletas(p, { clinicaId }),
      listarDesparasitacionesPacienteCompletas(p, { clinicaId }),
      listarArchivosPacienteCompletas(p, { clinicaId }),
      listarRecordatoriosPaciente(pacienteId),
      listarTratamientosPaciente(pacienteId),
      listarVeterinarios(clinicaId),
      listarServiciosActivos(clinicaId),
      listarClientes(clinicaId),
    ]);
    setPaciente(p);
    setEditForm(formFromPaciente(p));
    setNotasInternas(p?.notas_internas || "");
    setConsultas(c);
    setVacunas(v);
    setDesparas(d);
    setArchivos(a);
    setRecordatorios(rec);
    setTratamientos(trat);
    setVets((vetsRows || []).filter((vet) => vet.activo !== false));
    setServicios(serviciosRows || []);
    setClientes(clientesRows || []);
    syncSeleccion(d, setDespSel);
    syncSeleccion(a, setArchivoSel);
    syncSeleccion(rec, setRecordatorioSel);
    syncSeleccion(trat, setTratamientoSel);
  }

  function cancelEditPerfil() {
    setEditForm(formFromPaciente(paciente));
    setEditing(false);
    setFichaErr("");
  }

  async function handleSavePerfil(event) {
    event.preventDefault();
    if (!paciente) return;
    if (!String(editForm.nombre || "").trim()) {
      setFichaErr("El nombre es obligatorio.");
      return;
    }
    if (!(await confirmGuardar(`el perfil de “${editForm.nombre.trim()}”`))) return;
    setSavingEdit(true);
    setFichaErr("");
    setFichaMsg("");
    try {
      const updated = await actualizarPaciente(paciente.id, {
        nombre: editForm.nombre,
        especie: editForm.especie,
        raza: editForm.raza,
        sexo: editForm.sexo,
        castrado: editForm.castrado,
        temperamento: editForm.temperamento,
        fecha_nacimiento: editForm.fecha_nacimiento,
        peso: editForm.peso,
        color: editForm.color,
        chip: editForm.chip,
        enfermedad: editForm.enfermedad,
        alergias: editForm.alergias,
        chapita_codigo: editForm.chapita_codigo,
      });
      let finalPaciente = updated;
      if (Boolean(editForm.fallecido) !== Boolean(updated.fallecido)) {
        finalPaciente = await marcarPacienteFallecido(paciente.id, Boolean(editForm.fallecido));
      }
      setPaciente((prev) => ({ ...prev, ...finalPaciente }));
      setEditForm(formFromPaciente({ ...paciente, ...finalPaciente }));
      setEditing(false);
      setFichaMsg("Datos de la mascota actualizados.");
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudo guardar el perfil.");
    } finally {
      setSavingEdit(false);
    }
  }

  function openNotasInternasModal() {
    setNotasInternas(paciente?.notas_internas || "");
    setShowNotasInternasModal(true);
    setFichaErr("");
  }

  function closeNotasInternasModal() {
    if (savingNotasInternas) return;
    setNotasInternas(paciente?.notas_internas || "");
    setShowNotasInternasModal(false);
  }

  async function handleSaveNotasInternas(event) {
    event.preventDefault();
    if (!paciente) return;
    if (!(await confirmGuardar("las notas internas de la mascota"))) return;
    setSavingNotasInternas(true);
    setFichaErr("");
    setFichaMsg("");
    try {
      const updated = await actualizarNotasInternasPaciente(paciente.id, notasInternas);
      setPaciente((prev) => ({ ...prev, ...updated }));
      setNotasInternas(updated?.notas_internas || "");
      setShowNotasInternasModal(false);
      setFichaMsg("Notas internas guardadas (solo visibles para esta clínica).");
    } catch (err) {
      setFichaErr(err instanceof Error ? err.message : "No se pudieron guardar las notas internas.");
    } finally {
      setSavingNotasInternas(false);
    }
  }

  useEffect(() => {
    setEditing(Boolean(initialEditing));
  }, [pacienteId, initialEditing]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        await reloadFicha();
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Error al cargar ficha.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, pacienteId]);

  if (loading) return <p className="text-sm text-stone-500">Cargando ficha…</p>;
  if (error) return <p className="text-sm text-red-700">{error}</p>;
  if (!paciente) return null;

  if (selectedConsultaId) {
    return (
      <DetalleConsulta
        clinicaId={clinicaId}
        consultaId={selectedConsultaId}
        vets={vets}
        onBack={() => setSelectedConsultaId(null)}
        onChanged={async () => {
          await reloadFicha();
        }}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button type="button" className={secondaryBtnClass} onClick={onBack}>
          ← Volver al listado
        </button>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={primaryBtnClass}
            onClick={() => {
              setCitaMsg("");
              setShowHcForm(false);
              setShowCitaForm((v) => !v);
            }}
          >
            <IconCalendar className="h-4 w-4" />
            {showCitaForm ? "Cerrar turno" : "Programar turno"}
          </button>
          <button
            type="button"
            className={primaryBtnClass}
            onClick={() => {
              setCitaMsg("");
              setShowCitaForm(false);
              setShowHcForm(true);
            }}
          >
            <IconFilePlus className="h-4 w-4" />
            Nueva historia clínica
          </button>
        </div>
      </div>

      <div className={cardClass}>
        {editing ? (
          <form onSubmit={handleSavePerfil} className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold text-aguara-ink">Editar datos de la mascota</h2>
                <p className="mt-1 text-sm text-stone-500">
                  Dueño: {paciente.clinica_clientes?.nombre_completo || "—"}
                  {paciente.clinica_clientes?.telefono
                    ? ` · ${paciente.clinica_clientes.telefono}`
                    : ""}
                </p>
              </div>
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={cancelEditPerfil}
                disabled={savingEdit}
              >
                Cancelar
              </button>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nombre" id="edit-pac-nombre">
                <input
                  id="edit-pac-nombre"
                  required
                  className={fieldClass}
                  value={editForm.nombre}
                  onChange={(e) => setEditForm((f) => ({ ...f, nombre: e.target.value }))}
                />
              </Field>
              <Field label="Especie" id="edit-pac-especie">
                <select
                  id="edit-pac-especie"
                  className={fieldClass}
                  value={editForm.especie}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, especie: e.target.value, raza: "" }))
                  }
                >
                  {ESPECIES_MASCOTA.map((esp) => (
                    <option key={esp} value={esp}>
                      {esp}
                    </option>
                  ))}
                  {editForm.especie && !ESPECIES_MASCOTA.includes(editForm.especie) ? (
                    <option value={editForm.especie}>{editForm.especie}</option>
                  ) : null}
                </select>
              </Field>
              <Field label="Raza" id="edit-pac-raza">
                <select
                  id="edit-pac-raza"
                  className={fieldClass}
                  value={editForm.raza}
                  onChange={(e) => setEditForm((f) => ({ ...f, raza: e.target.value }))}
                >
                  <option value="">Sin especificar</option>
                  {razasParaEspecie(editForm.especie || "Perro").map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                  {editForm.raza &&
                  !razasParaEspecie(editForm.especie || "Perro").includes(editForm.raza) ? (
                    <option value={editForm.raza}>{editForm.raza}</option>
                  ) : null}
                </select>
              </Field>
              <Field label="Sexo" id="edit-pac-sexo">
                <select
                  id="edit-pac-sexo"
                  className={fieldClass}
                  value={editForm.sexo}
                  onChange={(e) => setEditForm((f) => ({ ...f, sexo: e.target.value }))}
                >
                  <option value="">Sin especificar</option>
                  {SEXOS_MASCOTA.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Castrado/a" id="edit-pac-castrado">
                <select
                  id="edit-pac-castrado"
                  className={fieldClass}
                  value={editForm.castrado}
                  onChange={(e) => setEditForm((f) => ({ ...f, castrado: e.target.value }))}
                >
                  <option value="si">Sí</option>
                  <option value="no">No</option>
                  <option value="ns">No sé</option>
                </select>
              </Field>
              <Field label="Temperamento" id="edit-pac-temp">
                <select
                  id="edit-pac-temp"
                  className={fieldClass}
                  value={editForm.temperamento}
                  onChange={(e) => setEditForm((f) => ({ ...f, temperamento: e.target.value }))}
                >
                  <option value="">Sin especificar</option>
                  {TEMPERAMENTOS_MASCOTA.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Fecha de nacimiento" id="edit-pac-nac">
                <input
                  id="edit-pac-nac"
                  type="date"
                  className={fieldClass}
                  value={editForm.fecha_nacimiento || ""}
                  onChange={(e) =>
                    setEditForm((f) => ({ ...f, fecha_nacimiento: e.target.value }))
                  }
                />
              </Field>
              <Field label="Peso (kg)" id="edit-pac-peso">
                <input
                  id="edit-pac-peso"
                  type="number"
                  step="0.1"
                  min="0"
                  className={fieldClass}
                  value={editForm.peso}
                  onChange={(e) => setEditForm((f) => ({ ...f, peso: e.target.value }))}
                />
              </Field>
              <Field label="Color" id="edit-pac-color">
                <input
                  id="edit-pac-color"
                  className={fieldClass}
                  value={editForm.color}
                  onChange={(e) => setEditForm((f) => ({ ...f, color: e.target.value }))}
                />
              </Field>
              <Field label="Chip" id="edit-pac-chip">
                <input
                  id="edit-pac-chip"
                  className={fieldClass}
                  value={editForm.chip}
                  onChange={(e) => setEditForm((f) => ({ ...f, chip: e.target.value }))}
                />
              </Field>
              <Field label="Identificador / chapita" id="edit-pac-chapita">
                <input
                  id="edit-pac-chapita"
                  className={fieldClass}
                  value={editForm.chapita_codigo}
                  onChange={(e) => setEditForm((f) => ({ ...f, chapita_codigo: e.target.value }))}
                />
              </Field>
              <Field label="Enfermedad" id="edit-pac-enf" className="sm:col-span-2">
                <input
                  id="edit-pac-enf"
                  className={fieldClass}
                  value={editForm.enfermedad}
                  onChange={(e) => setEditForm((f) => ({ ...f, enfermedad: e.target.value }))}
                />
              </Field>
              <Field label="Alergias" id="edit-pac-alerg" className="sm:col-span-2">
                <input
                  id="edit-pac-alerg"
                  className={fieldClass}
                  value={editForm.alergias}
                  onChange={(e) => setEditForm((f) => ({ ...f, alergias: e.target.value }))}
                />
              </Field>
            </div>

            <label className="flex items-start gap-3 rounded-xl border border-stone-200 bg-stone-50/80 px-3 py-3 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-stone-300 text-aguara-orange focus:ring-aguara-orange"
                checked={editForm.fallecido}
                onChange={(e) => setEditForm((f) => ({ ...f, fallecido: e.target.checked }))}
              />
              <span>
                <span className="block font-medium text-stone-800">Fallecido/a</span>
                <span className="mt-0.5 block text-xs text-stone-500">
                  Si está vinculado a Aguará, también se actualiza la ficha del tutor.
                </span>
              </span>
            </label>

            <button type="submit" disabled={savingEdit} className={primaryBtnClass}>
              {savingEdit ? "Guardando…" : "Guardar cambios"}
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-4">
            <div className="mx-auto w-[8.5rem] shrink-0 text-center sm:mx-0 sm:text-left">
              {paciente.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={paciente.foto_url}
                  alt=""
                  className="mx-auto size-[7.5rem] rounded-xl object-cover ring-1 ring-stone-200"
                />
              ) : (
                <span className="mx-auto grid size-[7.5rem] place-items-center rounded-xl bg-[#FFF1E8] text-3xl font-semibold text-[#F26419]">
                  {paciente.nombre?.charAt(0)?.toUpperCase() || "·"}
                </span>
              )}
              <h2 className="mt-2 text-lg font-semibold leading-tight tracking-tight text-aguara-ink">
                {paciente.nombre}
              </h2>
              {paciente.fallecido ? (
                <span className="mt-1 inline-flex items-center rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-semibold text-stone-700">
                  Fallecido/a
                </span>
              ) : null}
              <button
                type="button"
                onClick={openNotasInternasModal}
                className="mt-2 w-full rounded-lg border border-stone-200 bg-stone-50/80 px-2 py-1.5 text-left transition hover:border-[#F26419]/40 hover:bg-[#FFF1E8]/60"
                title="Notas internas (solo clínica)"
              >
                <span className="flex items-center gap-1 text-[10px] font-medium uppercase tracking-wide text-[#F26419]">
                  <IconNotas className="h-3 w-3" />
                  Notas internas
                </span>
                {paciente.notas_internas?.trim() ? (
                  <p className="mt-0.5 line-clamp-3 whitespace-pre-wrap text-[11px] leading-snug text-stone-600">
                    {paciente.notas_internas}
                  </p>
                ) : (
                  <p className="mt-0.5 text-[11px] text-stone-400">Tocá para cargar…</p>
                )}
              </button>
            </div>

            <div className="relative min-w-0 flex-1 rounded-xl border border-stone-200 bg-stone-50/40 px-3 py-2.5 sm:px-3.5">
              <button
                type="button"
                title="Editar"
                aria-label="Editar datos de la mascota"
                className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-lg text-[#F26419] transition hover:bg-[#FFF1E8]"
                onClick={() => {
                  setEditForm(formFromPaciente(paciente));
                  setEditing(true);
                  setFichaMsg("");
                  setFichaErr("");
                }}
              >
                <IconPencil className="h-4 w-4" />
              </button>

              <div className="grid gap-x-5 gap-y-1.5 pr-8 sm:grid-cols-2">
                <ReadField label="Especie" value={paciente.especie} icon={<IconEspecie />} />
                <ReadField label="Color" value={paciente.color} icon={<IconColor />} />
                <ReadField label="Raza" value={paciente.raza} icon={<IconRaza />} />
                <ReadField label="Chip" value={paciente.chip} icon={<IconChip />} />
                <ReadField label="Sexo" value={paciente.sexo} icon={<IconSexo />} />
                <ReadField
                  label="N° sistema"
                  value={paciente.nro_sistema}
                  icon={<IconSistema />}
                />
                <ReadField
                  label="Castrado/a"
                  value={castradoLabel(paciente.castrado)}
                  icon={<IconCastrado />}
                />
                <ReadField
                  label="Identificador"
                  value={formatIdentificadorPublico(paciente.chapita_codigo)}
                  icon={<IconId />}
                />
                <ReadField
                  label="Fecha de nacimiento"
                  value={paciente.fecha_nacimiento ? formatDate(paciente.fecha_nacimiento) : null}
                  icon={<IconNacimiento />}
                />
                <ReadField label="Tutor" icon={<IconTutor />}>
                  {paciente.clinica_clientes?.nombre_completo ? (
                    <div>
                      <p className="text-sm font-medium text-aguara-ink">
                        {paciente.clinica_clientes.nombre_completo}
                      </p>
                      {paciente.clinica_clientes.telefono ? (
                        <p className="text-xs text-stone-500">
                          {paciente.clinica_clientes.telefono}
                        </p>
                      ) : null}
                    </div>
                  ) : (
                    <p className="text-sm text-aguara-ink">—</p>
                  )}
                </ReadField>
              </div>

              {(paciente.temperamento ||
                paciente.peso != null ||
                paciente.enfermedad ||
                paciente.alergias) && (
                <div className="mt-2 grid gap-x-5 gap-y-1.5 border-t border-stone-200/80 pt-2 pr-8 sm:grid-cols-2">
                  <ReadField
                    label="Temperamento"
                    value={paciente.temperamento}
                    icon={<IconTemperamento />}
                  />
                  <ReadField
                    label="Peso"
                    value={
                      paciente.peso != null && paciente.peso !== ""
                        ? `${paciente.peso} kg`
                        : null
                    }
                    icon={<IconPeso />}
                  />
                  <ReadField
                    label="Enfermedad"
                    value={paciente.enfermedad}
                    icon={<IconEnfermedad />}
                  />
                  <ReadField
                    label="Alergias"
                    value={paciente.alergias}
                    icon={<IconAlergias />}
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <V3Modal
        open={showNotasInternasModal}
        title="Notas internas"
        onClose={closeNotasInternasModal}
        footer={
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={savingNotasInternas}
              onClick={closeNotasInternasModal}
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={savingNotasInternas}
              className={primaryBtnClass}
              onClick={(e) => handleSaveNotasInternas(e)}
            >
              {savingNotasInternas ? "Guardando…" : "Guardar"}
            </button>
          </div>
        }
      >
        <form onSubmit={handleSaveNotasInternas} className="space-y-3">
          <p className="text-xs text-stone-500">
            Solo visibles para esta clínica. El tutor no las ve y no se transfieren a otras clínicas.
          </p>
          <textarea
            id="pac-notas-internas"
            rows={6}
            className={fieldClass}
            value={notasInternas}
            onChange={(e) => setNotasInternas(e.target.value)}
            placeholder="Observaciones internas del equipo…"
            autoFocus
          />
        </form>
      </V3Modal>

      {citaMsg ? <p className="text-sm text-emerald-700">{citaMsg}</p> : null}

      {showCitaForm ? (
        <CitaForm
          clinicaId={clinicaId}
          pacientes={[paciente]}
          clientes={clientes}
          vets={vets}
          servicios={servicios}
          lockPaciente
          omitirPendiente
          initial={{
            paciente_id: paciente.id,
            cliente_id: paciente.cliente_id || paciente.clinica_clientes?.id || "",
            estado: "confirmada",
          }}
          defaultDay={new Date()}
          onCancel={() => setShowCitaForm(false)}
          onSaved={async () => {
            setShowCitaForm(false);
            setCitaMsg(`Turno programado para ${paciente.nombre}.`);
          }}
        />
      ) : null}

      <V3Modal
        open={showHcForm}
        size="xl"
        title={`Nueva historia clínica · ${paciente.nombre}`}
        onClose={() => setShowHcForm(false)}
      >
        <ConsultaForm
          clinicaId={clinicaId}
          pacientes={[paciente]}
          clientes={
            paciente.clinica_clientes
              ? [paciente.clinica_clientes]
              : clientes.filter(
                  (c) => c.id === (paciente.cliente_id || paciente.clinica_clientes?.id),
                )
          }
          vets={vets}
          lockPaciente
          embedded
          hideTitle
          initial={{
            paciente_id: paciente.id,
            cliente_id: paciente.cliente_id || paciente.clinica_clientes?.id || "",
          }}
          onCancel={() => setShowHcForm(false)}
          onSaved={async (consulta) => {
            setShowHcForm(false);
            setCitaMsg(`Historia clínica creada para ${paciente.nombre}.`);
            await reloadFicha();
            if (consulta?.id) {
              setSelectedConsultaId(consulta.id);
            }
          }}
        />
      </V3Modal>

      <div className={cardClass}>
        <h3 className="font-semibold text-aguara-ink">Historial de consultas</h3>
        <p className="mt-1 text-xs text-stone-500">
          Incluye historias de otras clínicas con el mismo identificador (solo lectura).
        </p>
        <ConsultaHistorialList
          consultas={consultas}
          archivos={archivos}
          emptyText="Sin consultas registradas."
          onOpen={(c) => setSelectedConsultaId(c.id)}
          metaSuffixFor={(c) => {
            const porCompletar = consultaPendienteCompletar(c);
            const propia = !c.clinica_id || c.clinica_id === clinicaId;
            return (
              <p className="text-xs text-stone-500">
                {c.cerrada ? "Firmada" : porCompletar ? "Por completar" : "Borrador"}
                {!propia ? ` · compartida (${c.clinicas?.nombre || "otra clínica"})` : ""}
                {porCompletar && propia ? (
                  <span className="ml-2 inline-flex rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                    Completar
                  </span>
                ) : null}
              </p>
            );
          }}
        />
      </div>

      <div>
        <h3 className="text-base font-semibold text-aguara-ink">Cargar en la ficha</h3>
        <p className="mt-1 text-sm text-stone-500">
          Se muestra el último registro. Abrí cada sección solo para agregar uno nuevo.
        </p>
        {fichaMsg ? <p className="mt-2 text-sm text-emerald-700">{fichaMsg}</p> : null}
        {fichaErr ? <p className="mt-2 text-sm text-red-700">{fichaErr}</p> : null}
      </div>

      <div className={`${cardClass} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-semibold text-aguara-ink">Vacunas</h3>
          <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
            Catálogo completo · vencimiento a 1 año
          </span>
        </div>
        <VacunasCatalogoList
          especie={paciente.especie}
          vacunas={vacunas}
          formatDate={formatDate}
          fieldClass={fieldClass}
          primaryBtnClass={primaryBtnClass}
          secondaryBtnClass={secondaryBtnClass}
          busy={busyFicha}
          canUpdateVacuna={(v) => v.origen !== "tutor"}
          onRegistrar={async ({ nombre, fecha, proxima_fecha, imagen_url }) => {
            setBusyFicha(true);
            setFichaMsg("");
            setFichaErr("");
            try {
              await crearVacuna(clinicaId, {
                paciente_id: paciente.id,
                nombre,
                fecha,
                proxima_fecha,
                imagen_url: imagen_url || null,
              });
              setFichaMsg("Vacuna registrada.");
              await reloadFicha();
            } finally {
              setBusyFicha(false);
            }
          }}
          onActualizarFecha={async (vacuna, { fecha, proxima_fecha, imagen_url }) => {
            if (vacuna.origen === "tutor") {
              throw new Error("Las vacunas del tutor se actualizan desde el portal del tutor.");
            }
            setBusyFicha(true);
            setFichaMsg("");
            setFichaErr("");
            try {
              const patch = {
                nombre: vacuna.nombre,
                fecha,
                proxima_fecha,
                lote: vacuna.lote || null,
                notas: vacuna.notas || null,
                veterinario_id: vacuna.veterinario_id || null,
              };
              if (imagen_url !== undefined) {
                patch.imagen_url = imagen_url || null;
              }
              await actualizarVacuna(vacuna.id, patch);
              setFichaMsg("Fecha de vacuna actualizada.");
              await reloadFicha();
            } finally {
              setBusyFicha(false);
            }
          }}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-3">
        <FichaColocacionCard
          title="Desparasitación"
          items={desparas}
          selected={despSel}
          onSelect={setDespSel}
          emptyLabel="Sin desparasitaciones previas."
          optionLabel={(d) => `${d.producto} · ${formatDate(d.fecha)}`}
          renderDetalle={(d) => (
            <div className="space-y-1 text-sm text-stone-700">
              <p>
                <strong>{d.producto}</strong>
              </p>
              <p>Aplicada: {formatDate(d.fecha) || "—"}</p>
              <p>Caducidad: {formatDate(d.proxima_fecha) || "—"}</p>
            </div>
          )}
          form={
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!(await confirmGuardar(`la desparasitación “${despForm.producto.trim()}”`))) {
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
                  setDespForm({ producto: "", fecha: "", proxima_fecha: "" });
                  setFichaMsg("Desparasitación agregada.");
                  await reloadFicha();
                } catch (err) {
                  setFichaErr(
                    err instanceof Error ? err.message : "No se pudo agregar la desparasitación.",
                  );
                } finally {
                  setBusyFicha(false);
                }
              }}
            >
              <input
                required
                placeholder="Producto"
                className={fieldClass}
                value={despForm.producto}
                onChange={(e) => setDespForm((v) => ({ ...v, producto: e.target.value }))}
              />
              <label className="block text-xs text-stone-500">
                Fecha de aplicación
                <input
                  type="date"
                  className={`${fieldClass} mt-1`}
                  value={despForm.fecha}
                  onChange={(e) => setDespForm((v) => ({ ...v, fecha: e.target.value }))}
                />
              </label>
              <label className="block text-xs text-stone-500">
                Fecha de caducidad
                <input
                  type="date"
                  className={`${fieldClass} mt-1`}
                  value={despForm.proxima_fecha}
                  onChange={(e) => setDespForm((v) => ({ ...v, proxima_fecha: e.target.value }))}
                />
              </label>
              <p className="text-xs text-stone-400">
                Si cargás caducidad, aparece en los recordatorios del tutor.
              </p>
              <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                Agregar
              </button>
            </form>
          }
        />

        <FichaColocacionCard
          title="Archivo"
          items={archivos}
          selected={archivoSel}
          onSelect={setArchivoSel}
          emptyLabel="Sin archivos previos."
          optionLabel={(a) => `${a.nombre} · ${a.tipo}`}
          renderDetalle={(a) => (
            <div className="space-y-1 text-sm text-stone-700">
              <p>
                <a
                  href={a.url}
                  target="_blank"
                  rel="noreferrer"
                  className="font-medium text-aguara-orange hover:underline"
                >
                  {a.nombre}
                </a>{" "}
                <span className="text-stone-500">({a.tipo})</span>
              </p>
              <p className="text-xs text-stone-500">{formatDateTime(a.creado_en)}</p>
            </div>
          )}
          form={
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
                    consulta_id: null,
                    tipo: archivoForm.tipo,
                    files,
                  });
                  setArchivoForm({ tipo: "estudio", files: [] });
                  if (archivoInputRef.current) archivoInputRef.current.value = "";
                  setFichaMsg(
                    files.length === 1
                      ? "Archivo adjuntado."
                      : `${files.length} archivos adjuntados.`,
                  );
                  await reloadFicha();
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
                onChange={(e) => setArchivoForm((v) => ({ ...v, tipo: e.target.value }))}
              >
                <option value="estudio">Estudio</option>
                <option value="foto">Foto</option>
                <option value="lab">Laboratorio</option>
                <option value="otro">Otro</option>
              </select>
              <label className="block text-xs text-stone-500">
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
                <ul className="space-y-1 text-xs text-stone-600">
                  {archivoForm.files.map((f) => (
                    <li key={`${f.name}-${f.size}-${f.lastModified}`}>
                      {f.name} · {(f.size / 1024).toFixed(0)} KB
                    </li>
                  ))}
                </ul>
              ) : null}
              <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                {archivoForm.files?.length > 1 ? "Adjuntar archivos" : "Adjuntar"}
              </button>
              <p className="text-xs text-stone-400">
                Podés elegir varios (PDF, imágenes, Word, etc.). Máx. 20 MB c/u.
              </p>
            </form>
          }
        />

        <FichaColocacionCard
          title="Recordatorio tutor"
          items={recordatorios}
          selected={recordatorioSel}
          onSelect={setRecordatorioSel}
          emptyLabel="Sin recordatorios previos."
          optionLabel={(r) =>
            `${r.titulo}${
              r.de_por_vida
                ? " · de por vida"
                : r.fecha_proxima
                  ? ` · ${formatDate(r.fecha_proxima)}`
                  : ""
            }${formatHorariosLabel(r.horarios) ? ` · ${formatHorariosLabel(r.horarios)}` : ""}`
          }
          renderDetalle={(r) => (
            <div className="space-y-1 text-sm text-stone-700">
              <p>
                <strong>{r.titulo}</strong>{" "}
                <span className="text-stone-500">({r.tipo})</span>
                {r.activo === false ? (
                  <span className="ml-2 text-xs text-stone-400">Inactivo</span>
                ) : null}
              </p>
              {r.detalle ? <p>{r.detalle}</p> : null}
              <p>
                {r.de_por_vida
                  ? "De por vida"
                  : `Fecha: ${formatDate(r.fecha_proxima) || "—"}`}
              </p>
              {formatHorariosLabel(r.horarios) ? (
                <p>Horarios: {formatHorariosLabel(r.horarios)}</p>
              ) : null}
            </div>
          )}
          form={
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!(await confirmGuardar(`el recordatorio “${recordatorioForm.titulo.trim()}”`))) {
                  return;
                }
                setBusyFicha(true);
                setFichaMsg("");
                setFichaErr("");
                try {
                  await crearRecordatorio(clinicaId, {
                    paciente_id: paciente.id,
                    cliente_id: paciente.cliente_id || paciente.clinica_clientes?.id || null,
                    ...recordatorioForm,
                    horarios: normalizeHorarios(recordatorioForm.horarios),
                  });
                  setRecordatorioForm({
                    tipo: "medicacion",
                    titulo: "",
                    detalle: "",
                    fecha_proxima: "",
                    de_por_vida: false,
                    horarios: [""],
                  });
                  setFichaMsg("Recordatorio cargado para el tutor.");
                  await reloadFicha();
                } catch (err) {
                  setFichaErr(
                    err instanceof Error ? err.message : "No se pudo cargar el recordatorio.",
                  );
                } finally {
                  setBusyFicha(false);
                }
              }}
            >
              <select
                className={fieldClass}
                value={recordatorioForm.tipo}
                onChange={(e) => setRecordatorioForm((v) => ({ ...v, tipo: e.target.value }))}
              >
                <option value="medicacion">Medicación</option>
                <option value="control">Control</option>
                <option value="vacuna">Vacuna</option>
                <option value="otro">Otro</option>
              </select>
              <input
                required
                placeholder="Título"
                className={fieldClass}
                value={recordatorioForm.titulo}
                onChange={(e) => setRecordatorioForm((v) => ({ ...v, titulo: e.target.value }))}
              />
              <input
                placeholder="Detalle / dosis"
                className={fieldClass}
                value={recordatorioForm.detalle}
                onChange={(e) => setRecordatorioForm((v) => ({ ...v, detalle: e.target.value }))}
              />
              {recordatorioForm.tipo === "medicacion" ? (
                <MedicacionExtrasFields
                  fieldClass={fieldClass}
                  horarios={recordatorioForm.horarios}
                  onHorariosChange={(horarios) =>
                    setRecordatorioForm((v) => ({ ...v, horarios }))
                  }
                  dePorVida={recordatorioForm.de_por_vida}
                  onDePorVidaChange={(de_por_vida) =>
                    setRecordatorioForm((v) => ({
                      ...v,
                      de_por_vida,
                      fecha_proxima: de_por_vida ? "" : v.fecha_proxima,
                    }))
                  }
                  fechaFin={recordatorioForm.fecha_proxima}
                  onFechaFinChange={(fecha_proxima) =>
                    setRecordatorioForm((v) => ({ ...v, fecha_proxima }))
                  }
                  fechaFinLabel="Hasta / próxima fecha"
                />
              ) : (
                <input
                  type="date"
                  className={fieldClass}
                  value={recordatorioForm.fecha_proxima}
                  onChange={(e) =>
                    setRecordatorioForm((v) => ({ ...v, fecha_proxima: e.target.value }))
                  }
                />
              )}
              <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                Cargar para el tutor
              </button>
            </form>
          }
        />

        <FichaColocacionCard
          title="Tratamiento activo"
          items={tratamientos}
          selected={tratamientoSel}
          onSelect={setTratamientoSel}
          emptyLabel="Sin tratamientos previos."
          optionLabel={(t) =>
            `${t.titulo}${t.de_por_vida ? " · de por vida" : t.fecha_fin ? ` · hasta ${formatDate(t.fecha_fin)}` : ""}${
              formatHorariosLabel(t.horarios) ? ` · ${formatHorariosLabel(t.horarios)}` : ""
            }`
          }
          renderDetalle={(t) => (
            <div className="space-y-1 text-sm text-stone-700">
              <p>
                <strong>{t.titulo}</strong>
                {t.activo === false ? (
                  <span className="ml-2 text-xs text-stone-400">Inactivo</span>
                ) : null}
              </p>
              {t.detalle ? <p>{t.detalle}</p> : null}
              <p>Inicio: {formatDate(t.fecha_inicio) || "—"}</p>
              <p>
                {t.de_por_vida
                  ? "De por vida"
                  : `Fin: ${formatDate(t.fecha_fin) || "—"}`}
              </p>
              {formatHorariosLabel(t.horarios) ? (
                <p>Horarios: {formatHorariosLabel(t.horarios)}</p>
              ) : null}
            </div>
          )}
          form={
            <form
              className="space-y-2"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!(await confirmGuardar(`el tratamiento “${tratamientoForm.titulo.trim()}”`))) {
                  return;
                }
                setBusyFicha(true);
                setFichaMsg("");
                setFichaErr("");
                try {
                  await crearTratamiento(clinicaId, {
                    paciente_id: paciente.id,
                    ...tratamientoForm,
                    horarios: normalizeHorarios(tratamientoForm.horarios),
                  });
                  setTratamientoForm({
                    titulo: "",
                    detalle: "",
                    fecha_inicio: "",
                    fecha_fin: "",
                    de_por_vida: false,
                    horarios: [""],
                  });
                  setFichaMsg("Tratamiento guardado.");
                  await reloadFicha();
                } catch (err) {
                  setFichaErr(
                    err instanceof Error ? err.message : "No se pudo guardar el tratamiento.",
                  );
                } finally {
                  setBusyFicha(false);
                }
              }}
            >
              <input
                required
                placeholder="Nombre del tratamiento"
                className={fieldClass}
                value={tratamientoForm.titulo}
                onChange={(e) => setTratamientoForm((v) => ({ ...v, titulo: e.target.value }))}
              />
              <input
                placeholder="Detalle / indicaciones"
                className={fieldClass}
                value={tratamientoForm.detalle}
                onChange={(e) => setTratamientoForm((v) => ({ ...v, detalle: e.target.value }))}
              />
              <input
                type="date"
                className={fieldClass}
                value={tratamientoForm.fecha_inicio}
                onChange={(e) =>
                  setTratamientoForm((v) => ({ ...v, fecha_inicio: e.target.value }))
                }
                title="Inicio"
              />
              <MedicacionExtrasFields
                fieldClass={fieldClass}
                horarios={tratamientoForm.horarios}
                onHorariosChange={(horarios) =>
                  setTratamientoForm((v) => ({ ...v, horarios }))
                }
                dePorVida={tratamientoForm.de_por_vida}
                onDePorVidaChange={(de_por_vida) =>
                  setTratamientoForm((v) => ({
                    ...v,
                    de_por_vida,
                    fecha_fin: de_por_vida ? "" : v.fecha_fin,
                  }))
                }
                fechaFin={tratamientoForm.fecha_fin}
                onFechaFinChange={(fecha_fin) =>
                  setTratamientoForm((v) => ({ ...v, fecha_fin }))
                }
                fechaFinLabel="Fecha de finalización"
              />
              <button type="submit" className={primaryBtnClass} disabled={busyFicha}>
                Guardar tratamiento
              </button>
            </form>
          }
        />
      </div>
    </div>
  );
}

function FichaColocacionCard({
  title,
  items,
  selected,
  onSelect,
  optionLabel,
  renderDetalle,
  form,
  emptyLabel,
}) {
  const [agregando, setAgregando] = useState(false);
  const itemsLenRef = useRef(items.length);

  // Tras guardar un ítem nuevo, cerrar el formulario.
  useEffect(() => {
    if (agregando && items.length > itemsLenRef.current) {
      setAgregando(false);
      if (items[0]?.id) onSelect(String(items[0].id));
    }
    itemsLenRef.current = items.length;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items.length]);

  const ultimo = items[0] || null;
  const selectedItem =
    selected && selected !== FICHA_NUEVO
      ? items.find((item) => String(item.id) === String(selected)) || ultimo
      : ultimo;

  return (
    <div className={`${cardClass} space-y-3`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-aguara-ink">{title}</h3>
          {items.length > 0 ? (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-600">
              {items.length}
            </span>
          ) : null}
        </div>
        {agregando ? (
          <button
            type="button"
            className={secondaryBtnClass}
            onClick={() => {
              setAgregando(false);
              if (ultimo?.id) onSelect(String(ultimo.id));
            }}
          >
            Cerrar
          </button>
        ) : (
          <button
            type="button"
            className={secondaryBtnClass}
            onClick={() => {
              setAgregando(true);
              onSelect(FICHA_NUEVO);
            }}
          >
            Agregar
          </button>
        )}
      </div>

      {!agregando ? (
        ultimo ? (
          <div className="rounded-lg border border-stone-100 bg-stone-50 px-3 py-2">
            <p className="mb-1 text-[11px] font-medium uppercase tracking-wide text-stone-400">
              Último
            </p>
            {renderDetalle(selectedItem || ultimo)}
          </div>
        ) : (
          <p className="text-sm text-stone-500">{emptyLabel}</p>
        )
      ) : (
        <div className="space-y-2 border-t border-stone-100 pt-3">
          <p className="text-sm font-medium text-aguara-ink">Nuevo</p>
          {form}
        </div>
      )}
    </div>
  );
}
