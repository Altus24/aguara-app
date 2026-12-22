"use client";

import { useEffect, useMemo, useRef, useState } from "react";

import CitaForm from "@/components/clinica/CitaForm";
import { ConsultaForm, DetalleConsulta, detalleEliminarHistoria } from "@/components/clinica/HistoriasSection";
import { FichaPaciente } from "@/components/clinica/PacientesSection";
import useHcJpegExport from "@/components/clinica/useHcJpegExport";
import useClinicaCabeceraOptions from "@/components/clinica/useClinicaCabeceraOptions";
import ArchivoConsultaDownloadButton from "@/components/hc/ArchivoConsultaDownloadButton";
import { archivosConsultaPorTipo } from "@/components/hc/ConsultaHistorialUi";
import { IconArrowLeft } from "@/components/shared/BackButton";
import {
  IconCalendar,
  IconCalendarPlus,
  IconCard,
  IconCheck,
  IconClock,
  IconDownload,
  IconEdit,
  IconEye,
  IconFilePlus,
  IconMail,
  IconMapPin,
  IconMoreVertical,
  IconPaw,
  IconPhone,
  IconPlus,
  IconTrash,
  IconUser,
  IconX,
} from "@/components/panel/icons";
import {
  PanelBadge,
  PanelCard,
  PanelEmpty,
  PanelModal,
  PanelPageHeader,
  PanelSearch,
  panelField,
  panelPrimaryBtn,
  panelSecondaryBtn,
} from "@/components/panel/ui";
import {
  cardClass,
  Field,
  fieldClass,
  formatDate,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/clinica/ui";
import { calcEdad } from "@/lib/chapitas/tutorPortal";
import MascotaRegistroFields, {
  EMPTY_PET_FORM,
  especieParaGuardar,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import { formatIdentificadorPublico } from "@/lib/chapitas/chapitaId";
import ClinicReadOnlyBanner from "@/components/clinica/ClinicReadOnlyBanner";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import {
  asociarMascotaExistenteACliente,
  buscarMascotaPorIdentificador,
  conteoPacientesPorClienteIds,
  crearCliente,
  crearPaciente,
  crearPago,
  eliminarCliente,
  eliminarConsulta,
  listarCitasRango,
  listarClientesPaginado,
  listarArchivosPorConsultaIds,
  listarConsultasRecientesPorPacientes,
  listarPacientesDeCliente,
  listarPacientesPaginado,
  listarPagos,
  listarSolicitudesPerfilClinica,
  listarVeterinarios,
  money,
  obtenerCliente,
  proponerOActualizarDatosTutor,
  solicitarCompartirPerfilTutor,
} from "@/lib/chapitas/clinicaOps";
import { listarServiciosActivos } from "@/lib/chapitas/clinicas";
import { loadCached } from "@/lib/chapitas/clinicaCatalogCache";
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from "@/lib/chapitas/mascotasTutor";
import { verificarTutorAntesDeCrear } from "@/lib/chapitas/verificarTutorAlta";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";


const actionIconBtn =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition hover:bg-[#fff4eb] hover:text-[#f37021] disabled:pointer-events-none disabled:opacity-40";

const PAGE_SIZES = [6, 10, 20];
const DEFAULT_PAGE_SIZE = 6;
const SEARCH_DEBOUNCE_MS = 320;

function mergeClienteEnLista(prev, cliente) {
  if (!cliente?.id) return prev;
  const sinDup = (prev || []).filter((c) => String(c.id) !== String(cliente.id));
  return [cliente, ...sinDup];
}

export default function ClientesSection({
  clinicaId,
  clinicaNombre,
  onVerMascotasCliente,
  readOnly = false,
  isActive = true,
}) {
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [clientes, setClientes] = useState([]);
  const [total, setTotal] = useState(0);
  const [conteoMascotas, setConteoMascotas] = useState(() => new Map());
  const [busqueda, setBusqueda] = useState("");
  const [busquedaDebounced, setBusquedaDebounced] = useState("");
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);
  const [modalNuevo, setModalNuevo] = useState(false);
  const [clienteEditId, setClienteEditId] = useState(null);
  const [clienteFocusId, setClienteFocusId] = useState(null);
  const skipActiveReload = useRef(true);
  const requestSeq = useRef(0);

  const clienteEditNombre = useMemo(() => {
    if (!clienteEditId) return "";
    return (
      clientes.find((c) => String(c.id) === String(clienteEditId))?.nombre_completo || "cliente"
    );
  }, [clienteEditId, clientes]);

  useEffect(() => {
    const t = setTimeout(() => setBusquedaDebounced(busqueda.trim()), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [busqueda]);

  async function refreshConteosPara(rows, { merge = false } = {}) {
    try {
      const ids = (rows || []).map((c) => c.id).filter(Boolean);
      const partial = await conteoPacientesPorClienteIds(clinicaId, ids);
      setConteoMascotas((prev) => {
        if (!merge) return partial;
        const next = new Map(prev);
        for (const [id, n] of partial) next.set(id, n);
        return next;
      });
    } catch {
      /* el listado sigue usable sin conteos */
    }
  }

  async function fetchPage({ offset = 0, append = false, silent = false } = {}) {
    const seq = ++requestSeq.current;
    if (append) setLoadingMore(true);
    else if (!silent) setLoading(true);
    setError("");
    try {
      const result = await listarClientesPaginado(clinicaId, {
        q: busquedaDebounced,
        limit: pageSize,
        offset,
      });
      if (seq !== requestSeq.current) return;
      setTotal(result.total || 0);
      const rows = result.rows ?? [];
      setClientes((prev) => {
        if (!append) return rows;
        const seen = new Set(prev.map((c) => c.id));
        const merged = [...prev];
        for (const row of rows) {
          if (seen.has(row.id)) continue;
          seen.add(row.id);
          merged.push(row);
        }
        return merged;
      });
      void refreshConteosPara(rows, { merge: append });
    } catch (err) {
      if (seq !== requestSeq.current) return;
      setError(err instanceof Error ? err.message : "No se pudieron cargar los clientes.");
      if (!append) {
        setClientes([]);
        setTotal(0);
      }
    } finally {
      if (seq === requestSeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }

  async function reload({ silent = false } = {}) {
    await fetchPage({ offset: 0, append: false, silent });
  }

  useEffect(() => {
    void fetchPage({ offset: 0, append: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, busquedaDebounced, pageSize]);

  // Keep-alive: al volver a Tutores, refrescar por si se creó un cliente desde otra pestaña.
  useEffect(() => {
    if (skipActiveReload.current) {
      skipActiveReload.current = false;
      return;
    }
    if (isActive) void reload({ silent: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isActive]);

  const mostrando = clientes.length;
  const hayMas = mostrando < total;

  function verCliente(id) {
    setClienteFocusId(id);
  }

  function editarCliente(id) {
    if (readOnly) return;
    setClienteEditId(id);
  }

  async function onEliminarCliente(c) {
    if (readOnly || !c?.id) return;
    const nombre = c.nombre_completo || "este tutor";
    if (!(await confirmEliminar(`al tutor “${nombre}” y sus mascotas de esta clínica`))) {
      return;
    }
    setError("");
    try {
      await eliminarCliente(c.id);
      if (String(clienteFocusId) === String(c.id)) setClienteFocusId(null);
      if (String(clienteEditId) === String(c.id)) setClienteEditId(null);
      await reload({ silent: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar el tutor.");
    }
  }

  function verMascotas(cliente) {
    if (!cliente?.id) return;
    if (typeof onVerMascotasCliente === "function") {
      onVerMascotasCliente({
        clienteId: cliente.id,
        nombre: cliente.nombre_completo || "Cliente",
      });
    }
  }

  usePanelNestedView(
    isActive && Boolean(clienteFocusId),
    () => {
      if (!clienteFocusId) return false;
      setClienteFocusId(null);
      void reload({ silent: true });
      return true;
    },
    { chromeBack: false },
  );

  if (clienteFocusId) {
    return (
      <FichaCliente
        clinicaId={clinicaId}
        clinicaNombre={clinicaNombre}
        clienteId={clienteFocusId}
        initialEditing={false}
        readOnly={readOnly}
        onBack={() => {
          setClienteFocusId(null);
          void reload({ silent: true });
        }}
      />
    );
  }

  return (
    <div className="space-y-6">
      <ClinicReadOnlyBanner show={readOnly} />
      <PanelPageHeader
        title="Gestión de Clientes"
        subtitle="Dueños, contacto y mascotas asociadas."
        action={
          readOnly ? null : (
            <button type="button" className={panelPrimaryBtn} onClick={() => setModalNuevo(true)}>
              <IconPlus />
              Nuevo Cliente
            </button>
          )
        }
      />

      <PanelCard>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="w-full max-w-md">
            <PanelSearch
              value={busqueda}
              onChange={setBusqueda}
              placeholder="Buscar por nombre, email, teléfono o DNI…"
            />
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="v3-page-size-clientes" className="shrink-0 text-sm text-slate-500">
              Por página
            </label>
            <select
              id="v3-page-size-clientes"
              className={`${panelField} w-[4.5rem]`}
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value) || DEFAULT_PAGE_SIZE)}
            >
              {PAGE_SIZES.map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-500">Cargando clientes…</p>
        ) : error ? (
          <p className="text-sm text-red-600" role="alert">
            {error}
          </p>
        ) : clientes.length === 0 ? (
          <PanelEmpty
            message={
              total === 0 && !busquedaDebounced
                ? "Aún no hay clientes registrados en esta clínica."
                : "No hay resultados con la búsqueda actual."
            }
          />
        ) : (
          <>
            <div className="overflow-x-auto -mx-5 sm:-mx-6">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium uppercase tracking-wide text-slate-500">
                    <th className="px-5 py-3 sm:px-6">Cliente</th>
                    <th className="px-3 py-3">Contacto</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Mascotas</th>
                    <th className="px-3 py-3">Estado</th>
                    <th className="px-5 py-3 sm:px-6 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {clientes.map((c) => {
                    const nMascotas = conteoMascotas.get(c.id) || 0;
                    return (
                      <tr key={c.id} className="hover:bg-slate-50/80">
                        <td className="px-5 py-3 sm:px-6">
                          <div className="min-w-0">
                            <p className="truncate font-medium text-slate-900">
                              {c.nombre_completo || "—"}
                            </p>
                            {c.dni ? (
                              <p className="text-xs text-slate-500">DNI {c.dni}</p>
                            ) : null}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-slate-700">{c.telefono || "—"}</td>
                        <td className="px-3 py-3 text-slate-600">{c.email || "—"}</td>
                        <td className="px-3 py-3">
                          {nMascotas > 0 ? (
                            <button
                              type="button"
                              className="font-semibold tabular-nums text-[#f37021] hover:underline"
                              title={`Ver mascotas de ${c.nombre_completo || "cliente"}`}
                              onClick={() => verMascotas(c)}
                            >
                              {nMascotas}
                            </button>
                          ) : (
                            <span className="tabular-nums text-slate-400">0</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          {c.tutor_id ? (
                            <PanelBadge tone="green">Vinculado</PanelBadge>
                          ) : (
                            <PanelBadge tone="gray">Local</PanelBadge>
                          )}
                        </td>
                        <td className="px-5 py-3 sm:px-6">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver ficha"
                              aria-label={`Ver ${c.nombre_completo || "cliente"}`}
                              onClick={() => verCliente(c.id)}
                            >
                              <IconEye />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Editar ficha"
                              aria-label={`Editar ${c.nombre_completo || "cliente"}`}
                              disabled={readOnly}
                              onClick={() => editarCliente(c.id)}
                            >
                              <IconEdit />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Ver mascotas"
                              aria-label={`Ver mascotas de ${c.nombre_completo || "cliente"}`}
                              disabled={nMascotas === 0}
                              onClick={() => verMascotas(c)}
                            >
                              <IconPaw className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              className={actionIconBtn}
                              title="Eliminar tutor"
                              aria-label={`Eliminar ${c.nombre_completo || "cliente"}`}
                              disabled={readOnly}
                              onClick={() => void onEliminarCliente(c)}
                            >
                              <IconTrash className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-slate-500">
                Mostrando{" "}
                <span className="font-medium tabular-nums text-slate-700">{mostrando}</span> de{" "}
                <span className="font-medium tabular-nums text-slate-700">{total}</span> cliente
                {total === 1 ? "" : "s"}
              </p>
              {hayMas ? (
                <button
                  type="button"
                  className={panelSecondaryBtn}
                  disabled={loadingMore}
                  onClick={() => void fetchPage({ offset: clientes.length, append: true })}
                >
                  {loadingMore ? "Cargando…" : "Ver más clientes"}
                </button>
              ) : null}
            </div>
          </>
        )}
      </PanelCard>

      <p className="flex items-center gap-1.5 text-xs text-slate-500">
        <IconUser className="h-3.5 w-3.5 text-[#f37021]" />
        {loading
          ? "Cargando…"
          : `Mostrando ${mostrando} de ${total} cliente${total === 1 ? "" : "s"}`}
      </p>

      <PanelModal
        open={modalNuevo}
        size="xl"
        title="Registrar nuevo cliente"
        onClose={() => setModalNuevo(false)}
        footer={
          <button type="button" className={panelSecondaryBtn} onClick={() => setModalNuevo(false)}>
            Cerrar
          </button>
        }
      >
        <NuevoClienteForm
          clinicaId={clinicaId}
          clinicaNombre={clinicaNombre}
          onCreated={async (cliente, { close = true } = {}) => {
            if (cliente?.id) {
              setClientes((prev) => mergeClienteEnLista(prev, cliente));
              setTotal((t) => t + 1);
            }
            if (close) setModalNuevo(false);
            // Refresco en segundo plano: no bloquear el “guardado OK” con conteos/listado.
            void reload({ silent: true });
          }}
        />
      </PanelModal>

      <PanelModal
        open={Boolean(clienteEditId)}
        size="xl"
        title={`Editar cliente${clienteEditNombre ? `: ${clienteEditNombre}` : ""}`}
        onClose={() => setClienteEditId(null)}
        footer={
          <button
            type="button"
            className={panelSecondaryBtn}
            onClick={() => setClienteEditId(null)}
          >
            Cerrar
          </button>
        }
      >
        {clienteEditId ? (
          <EditarClienteForm
            key={clienteEditId}
            clinicaId={clinicaId}
            clinicaNombre={clinicaNombre}
            clienteId={clienteEditId}
            onCancel={() => setClienteEditId(null)}
            onSaved={async (updated) => {
              if (updated?.id) {
                setClientes((prev) => mergeClienteEnLista(prev, updated));
              }
              setClienteEditId(null);
            }}
          />
        ) : null}
      </PanelModal>
    </div>
  );
}
export function NuevoClienteForm({ clinicaId, clinicaNombre, onCreated }) {
  const [form, setForm] = useState({
    nombre_completo: "",
    email: "",
    telefono: "",
    telefono_secundario: "",
    direccion: "",
    dni: "",
  });
  const [mascotaModo, setMascotaModo] = useState("ninguna"); // ninguna | crear | asociar
  const [petForm, setPetForm] = useState(() => ({ ...EMPTY_PET_FORM }));
  const [codigoIdentificador, setCodigoIdentificador] = useState("");
  const [mascotaPreview, setMascotaPreview] = useState(null);
  const [pacienteExistenteId, setPacienteExistenteId] = useState("");
  const [pacientesClinica, setPacientesClinica] = useState([]);
  const [buscando, setBuscando] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [creadoOk, setCreadoOk] = useState(false);
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);

  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  async function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!MASCOTA_PHOTO_TYPES.has(file.type)) {
      setError("La foto tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    setError("");
    try {
      const prepared = await prepareMascotaPhotoFile(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(prepared);
      previewRef.current = url;
      setFoto(prepared);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
      event.target.value = "";
    }
  }

  useEffect(() => {
    if (mascotaModo !== "asociar") return;
    let cancelled = false;
    (async () => {
      try {
        const result = await listarPacientesPaginado(clinicaId, {
          limit: 40,
          offset: 0,
          reconciliar: false,
        });
        if (!cancelled) setPacientesClinica(result.rows || []);
      } catch {
        if (!cancelled) setPacientesClinica([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mascotaModo, clinicaId]);

  async function handleBuscarIdentificador() {
    setError("");
    setMascotaPreview(null);
    setPacienteExistenteId("");
    if (!codigoIdentificador.trim()) {
      setError("Ingresá el código del identificador.");
      return;
    }
    setBuscando(true);
    try {
      const m = await buscarMascotaPorIdentificador(codigoIdentificador);
      if (!m) throw new Error("No se encontró una mascota con ese identificador.");
      setMascotaPreview(m);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo buscar la mascota.");
    } finally {
      setBuscando(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!form.email.trim()) {
      setError("El email es obligatorio para que el dueño figure en Tutores Aguará.");
      return;
    }
    if (mascotaModo === "crear") {
      const invalid = validateMascotaRegistroForm(petForm);
      if (invalid) {
        setError(invalid);
        return;
      }
    }
    if (mascotaModo === "asociar") {
      if (!pacienteExistenteId && !mascotaPreview?.id && !codigoIdentificador.trim()) {
        setError("Buscá un identificador o elegí una mascota ya cargada en la clínica.");
        return;
      }
    }

    const verif = await verificarTutorAntesDeCrear(clinicaId, {
      email: form.email,
      telefono: form.telefono,
      telefono_secundario: form.telefono_secundario,
      dni: form.dni,
    });
    if (!verif) return;

    const confirmLabel =
      mascotaModo === "crear"
        ? `el cliente “${form.nombre_completo.trim()}” y la mascota “${petForm.nombre_mascota.trim()}”`
        : mascotaModo === "asociar"
          ? `el cliente “${form.nombre_completo.trim()}” y la asociación de mascota`
          : `el cliente “${form.nombre_completo.trim()}”`;
    if (!(await confirmGuardar(confirmLabel))) return;

    setSaving(true);
    try {
      const cliente = await crearCliente(clinicaId, form, {
        tutorKnown: verif.coincidencia,
        busquedaHecha: true,
      });
      try {
        if (mascotaModo === "crear") {
          await crearPaciente(clinicaId, {
            cliente_id: cliente.id,
            cliente,
            nombre: petForm.nombre_mascota,
            especie: especieParaGuardar(petForm),
            raza: petForm.raza,
            sexo: petForm.sexo,
            castrado: petForm.castrado,
            temperamento: petForm.temperamento,
            color: petForm.color,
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
            foto,
          });
        } else if (mascotaModo === "asociar") {
          await asociarMascotaExistenteACliente(clinicaId, cliente.id, {
            pacienteId: pacienteExistenteId || null,
            codigo: pacienteExistenteId ? null : mascotaPreview?.id || codigoIdentificador,
          });
        }
      } catch (petErr) {
        // El cliente ya quedó persistido: refrescar lista aunque falle la mascota.
        await onCreated?.(cliente, { close: false });
        throw new Error(
          `El cliente se guardó, pero no se pudo guardar la mascota: ${
            petErr instanceof Error ? petErr.message : "error desconocido"
          }`,
        );
      }
      setCreadoOk(true);
      await onCreated?.(cliente, { close: false });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear.");
    } finally {
      setSaving(false);
    }
  }

  if (creadoOk) {
    return (
      <div className={`${cardClass} space-y-3`}>
        <h3 className="font-semibold text-aguara-ink">Cliente creado</h3>
        <p className="text-sm text-stone-600">
          El tutor entra al portal con su email y el mismo email como contraseña. En el primer
          ingreso le pedimos crear una contraseña propia. Recordá pedirle que complete calle,
          localidad y Maps. En este alta solo se guarda una dirección simple, si la cargaste.
        </p>
        <button
          type="button"
          className={primaryBtnClass}
          onClick={() => onCreated?.(null, { close: true })}
        >
          Listo
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className={`${cardClass} space-y-4`}>
      <h3 className="font-semibold text-aguara-ink">Nuevo cliente</h3>
      <p className="text-xs text-stone-500">
        Con email y teléfono también se crea/vincula el tutor Aguará y aparece en el buscador de
        Tutores. El primer ingreso al portal es con el email y el mismo email como contraseña;
        después le pedimos crear una propia. Pedile que complete calle, barrio y Maps en su perfil
        Aguará (acá solo hay una dirección simple).
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre y apellido" id="cli-nom">
          <input
            id="cli-nom"
            required
            className={fieldClass}
            value={form.nombre_completo}
            onChange={(e) => setForm((f) => ({ ...f, nombre_completo: e.target.value }))}
          />
        </Field>
        <Field label="Teléfono" id="cli-tel">
          <input
            id="cli-tel"
            required
            className={fieldClass}
            value={form.telefono}
            onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
          />
        </Field>
        <Field label="Email *" id="cli-email">
          <input
            id="cli-email"
            type="email"
            required
            className={fieldClass}
            value={form.email}
            onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          />
        </Field>
        <Field label="Tel. secundario" id="cli-tel2">
          <input
            id="cli-tel2"
            className={fieldClass}
            value={form.telefono_secundario}
            onChange={(e) => setForm((f) => ({ ...f, telefono_secundario: e.target.value }))}
          />
        </Field>
        <Field label="DNI" id="cli-dni">
          <input
            id="cli-dni"
            inputMode="numeric"
            autoComplete="off"
            className={fieldClass}
            value={form.dni}
            onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value }))}
          />
        </Field>
        <Field label="Dirección (opcional)" id="cli-dir" className="sm:col-span-2">
          <input
            id="cli-dir"
            className={fieldClass}
            value={form.direccion}
            onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
            placeholder="Referencia breve"
          />
          <p className="mt-1 text-xs text-stone-500">
            El detalle (calle, localidad, Maps) lo completa el tutor en su perfil.
          </p>
        </Field>
      </div>

      <div className="space-y-3 border-t border-stone-100 pt-4">
        <p className="text-sm font-semibold text-aguara-ink">Mascota</p>
        <div className="flex flex-wrap gap-2">
          {[
            { id: "crear", label: "Crear mascota nueva" },
            { id: "asociar", label: "Asociar mascota existente" },
            { id: "ninguna", label: "Sin mascota por ahora" },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              className={`rounded-lg border px-3 py-1.5 text-sm font-medium transition ${
                mascotaModo === opt.id
                  ? "border-aguara-orange bg-aguara-cream/50 text-aguara-ink"
                  : "border-stone-200 bg-white text-stone-600 hover:border-stone-300"
              }`}
              onClick={() => {
                setMascotaModo(opt.id);
                setError("");
                setMascotaPreview(null);
                setPacienteExistenteId("");
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {mascotaModo === "crear" ? (
          <MascotaRegistroFields
            form={petForm}
            onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
            fieldClass={fieldClass}
            fotoInputId="nuevo-cli-mascota"
            showTitle={false}
            clinicas={clinicasCabecera}
            preview={preview}
            onPhoto={handlePhoto}
          />
        ) : null}

        {mascotaModo === "asociar" ? (
          <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50/60 p-3">
            <Field label="N° sistema o identificador Aguará" id="cli-asoc-codigo">
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="cli-asoc-codigo"
                  className={fieldClass}
                  placeholder="Ej. AG-000001 o T1-001"
                  value={codigoIdentificador}
                  onChange={(e) => {
                    setCodigoIdentificador(e.target.value);
                    setMascotaPreview(null);
                  }}
                />
                <button
                  type="button"
                  className={secondaryBtnClass}
                  disabled={buscando}
                  onClick={handleBuscarIdentificador}
                >
                  {buscando ? "Buscando…" : "Buscar"}
                </button>
              </div>
            </Field>
            {mascotaPreview ? (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                Encontrada: <strong>{mascotaPreview.nombre_mascota}</strong>
                {mascotaPreview.especie ? ` · ${mascotaPreview.especie}` : ""}
                {mascotaPreview.raza ? ` · ${mascotaPreview.raza}` : ""}
                <span className="mt-0.5 block text-xs text-emerald-800/80">
                  {mascotaPreview.nro_sistema
                    ? `${mascotaPreview.nro_sistema} · `
                    : ""}
                  ID {mascotaPreview.id}
                </span>
              </p>
            ) : null}

            <Field label="O elegir mascota ya cargada en esta clínica" id="cli-asoc-pac">
              <select
                id="cli-asoc-pac"
                className={fieldClass}
                value={pacienteExistenteId}
                onChange={(e) => {
                  setPacienteExistenteId(e.target.value);
                  if (e.target.value) {
                    setMascotaPreview(null);
                    setCodigoIdentificador("");
                  }
                }}
              >
                <option value="">— Ninguna —</option>
                {pacientesClinica.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                    {p.especie ? ` · ${p.especie}` : ""}
                    {p.clinica_clientes?.nombre_completo
                      ? ` (dueño actual: ${p.clinica_clientes.nombre_completo})`
                      : ""}
                  </option>
                ))}
              </select>
            </Field>
            <p className="text-xs text-stone-500">
              Si elegís una mascota de la clínica, pasa a este cliente. Si usás el identificador,
              se importa o vincula la ficha Aguará.
            </p>
          </div>
        ) : null}
      </div>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      <button type="submit" disabled={saving} className={primaryBtnClass}>
        {saving
          ? "Guardando…"
          : mascotaModo === "ninguna"
            ? "Guardar cliente"
            : "Guardar cliente y mascota"}
      </button>
    </form>
  );
}

function NuevaMascotaEnClienteForm({
  clinicaId,
  clinicaNombre,
  clienteId,
  clienteNombre,
  onCreated,
  onCancel,
}) {
  /** 'elegir' | 'crear' | 'existente' */
  const [paso, setPaso] = useState("elegir");
  const [petForm, setPetForm] = useState(() => ({ ...EMPTY_PET_FORM }));
  const [chapitaCodigo, setChapitaCodigo] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const [buscarCodigo, setBuscarCodigo] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [encontrada, setEncontrada] = useState(null);
  const [busquedaMsg, setBusquedaMsg] = useState("");

  const clinicasCabecera = useClinicaCabeceraOptions(clinicaId);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  async function handlePhoto(event) {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!MASCOTA_PHOTO_TYPES.has(file.type)) {
      setError("La foto tiene que ser JPG, PNG o WebP.");
      event.target.value = "";
      return;
    }
    setError("");
    try {
      const prepared = await prepareMascotaPhotoFile(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(prepared);
      previewRef.current = url;
      setFoto(prepared);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo procesar la foto.");
      event.target.value = "";
    }
  }

  async function handleBuscarExistente(event) {
    event.preventDefault();
    const codigo = String(buscarCodigo || "").trim();
    setError("");
    setMessage("");
    setEncontrada(null);
    setBusquedaMsg("");
    if (!codigo) {
      setBusquedaMsg("Ingresá el N° de sistema o el código del QR.");
      return;
    }
    setBuscando(true);
    try {
      const row = await buscarMascotaPorIdentificador(codigo);
      if (!row) {
        setBusquedaMsg(
          "No encontramos esa mascota en Aguará. Revisá el código o creala como nueva.",
        );
        return;
      }
      setEncontrada(row);
    } catch (err) {
      setBusquedaMsg(err instanceof Error ? err.message : "No se pudo buscar.");
    } finally {
      setBuscando(false);
    }
  }

  async function handleAsociarExistente() {
    if (!encontrada?.id) return;
    const nombre = encontrada.nombre_mascota || "la mascota";
    const confirmLabel = clienteNombre
      ? `asociar “${nombre}” a “${clienteNombre}”`
      : `asociar “${nombre}” a este cliente`;
    if (!(await confirmGuardar(confirmLabel))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await asociarMascotaExistenteACliente(clinicaId, clienteId, {
        codigo: encontrada.id,
      });
      await onCreated(nombre);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo asociar la mascota.");
    } finally {
      setSaving(false);
    }
  }

  async function handlePedirAcceso() {
    if (!encontrada?.id || !encontrada?.tutor_id) {
      setError("Esa mascota no tiene tutor Aguará para pedir acceso.");
      return;
    }
    if (
      !(await confirmGuardar(
        `pedir acceso a “${encontrada.nombre_mascota || "la mascota"}” en Red Aguará`,
      ))
    ) {
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await solicitarCompartirPerfilTutor({
        clinicaId,
        clinicaNombre,
        tutorId: encontrada.tutor_id,
        mascotaId: encontrada.id,
        mascotaNombre: encontrada.nombre_mascota,
      });
      setMessage(
        `Solicitud enviada. Cuando el tutor acepte, vas a poder ver a ${
          encontrada.nombre_mascota || "la mascota"
        }.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo pedir acceso.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    const invalid = validateMascotaRegistroForm(petForm);
    if (invalid) {
      setError(invalid);
      return;
    }
    const nombre = petForm.nombre_mascota.trim();
    const confirmLabel = clienteNombre
      ? `la mascota “${nombre}” para “${clienteNombre}”`
      : `la mascota “${nombre}”`;
    if (!(await confirmGuardar(confirmLabel))) return;

    setSaving(true);
    setError("");
    try {
      await crearPaciente(clinicaId, {
        cliente_id: clienteId,
        nombre,
        especie: especieParaGuardar(petForm),
        raza: petForm.raza,
        sexo: petForm.sexo,
        castrado: petForm.castrado,
        temperamento: petForm.temperamento,
        color: petForm.color,
        fecha_nacimiento: petForm.fecha_nacimiento,
        peso: petForm.peso,
        nro_chip: petForm.nro_chip,
        enfermedad: petForm.enfermedad,
        medicacion: petForm.medicacion,
        datos_adicionales: petForm.datos_adicionales,
        chapita_codigo: chapitaCodigo.trim() || null,
        clinica_cabecera_id: petForm.clinica_cabecera_id || null,
        clinica_ref_nombre: petForm.clinica_ref_nombre,
        clinica_ref_direccion: petForm.clinica_ref_direccion,
        clinica_ref_telefono: petForm.clinica_ref_telefono,
        foto,
      });
      await onCreated(nombre);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mascota.");
    } finally {
      setSaving(false);
    }
  }

  if (paso === "elegir") {
    return (
      <div className="space-y-4">
        <p className="text-sm font-medium text-aguara-ink">Agregar mascota</p>
        <p className="text-sm text-stone-600">
          ¿La mascota ya está registrada en el sistema Aguará?
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <button
            type="button"
            className="rounded-xl border border-aguara-orange/30 bg-[#fff4eb] p-4 text-left transition hover:bg-[#ffe8d6]"
            onClick={() => {
              setError("");
              setMessage("");
              setPaso("existente");
            }}
          >
            <p className="text-sm font-semibold text-aguara-ink">Sí, ya existe</p>
            <p className="mt-1 text-xs text-stone-600">
              Buscá por N° de sistema o QR: asociar o pedir acceso en Red Aguará.
            </p>
          </button>
          <button
            type="button"
            className="rounded-xl border border-stone-200 bg-white p-4 text-left transition hover:border-aguara-orange/30 hover:bg-aguara-cream/40"
            onClick={() => {
              setError("");
              setMessage("");
              setPaso("crear");
            }}
          >
            <p className="text-sm font-semibold text-aguara-ink">No, es nueva</p>
            <p className="mt-1 text-xs text-stone-600">
              Creá la ficha acá y asociála a este cliente.
            </p>
          </button>
        </div>
        {onCancel ? (
          <button type="button" className={secondaryBtnClass} onClick={onCancel}>
            Cancelar
          </button>
        ) : null}
      </div>
    );
  }

  if (paso === "existente") {
    return (
      <div className="space-y-4">
        <p className="text-sm font-medium text-aguara-ink">Mascota en Red Aguará</p>
        <p className="text-sm text-stone-500">
          Ingresá el N° de sistema (AG-…) o el código del identificador QR.
        </p>
        <form onSubmit={handleBuscarExistente} className="flex flex-col gap-3 sm:flex-row">
          <input
            className={`${fieldClass} flex-1`}
            placeholder="Ej: AG-000123 o T2-015"
            value={buscarCodigo}
            onChange={(e) => setBuscarCodigo(e.target.value)}
            disabled={buscando || saving}
          />
          <button type="submit" className={secondaryBtnClass} disabled={buscando || saving}>
            {buscando ? "Buscando…" : "Buscar"}
          </button>
        </form>
        {busquedaMsg ? <p className="text-sm text-amber-800">{busquedaMsg}</p> : null}
        {encontrada ? (
          <div className="rounded-xl border border-stone-200 bg-stone-50 p-3">
            <div className="flex items-center gap-3">
              {encontrada.foto_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={encontrada.foto_url}
                  alt=""
                  className="size-12 rounded-lg object-cover"
                />
              ) : (
                <span className="grid size-12 place-items-center rounded-lg bg-aguara-cream text-lg font-semibold text-aguara-orange">
                  {encontrada.nombre_mascota?.charAt(0)?.toUpperCase() || "·"}
                </span>
              )}
              <div className="min-w-0">
                <p className="font-medium text-aguara-ink">
                  {encontrada.nombre_mascota || "Mascota"}
                </p>
                <p className="truncate text-sm text-stone-600">
                  {encontrada.especie || "—"}
                  {encontrada.raza ? ` · ${encontrada.raza}` : ""}
                </p>
                <p className="truncate text-xs text-stone-500">
                  {encontrada.nro_sistema
                    ? encontrada.nro_sistema
                    : formatIdentificadorPublico(encontrada.id) || encontrada.id}
                </p>
              </div>
            </div>
            <p className="mt-2 text-sm text-stone-600">
              {encontrada.tutor_id
                ? "Está en Red Aguará. Podés asociarla a este cliente o pedir acceso al tutor."
                : "Está en Aguará. Podés asociarla a este cliente."}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryBtnClass}
                disabled={saving}
                onClick={() => void handleAsociarExistente()}
              >
                {saving ? "Guardando…" : "Asociar a este cliente"}
              </button>
              {encontrada.tutor_id ? (
                <button
                  type="button"
                  className={secondaryBtnClass}
                  disabled={saving}
                  onClick={() => void handlePedirAcceso()}
                >
                  Pedir acceso
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        {error ? (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}
        {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className={secondaryBtnClass}
            disabled={saving || buscando}
            onClick={() => {
              setPaso("elegir");
              setEncontrada(null);
              setBusquedaMsg("");
              setError("");
              setMessage("");
            }}
          >
            Volver
          </button>
          {onCancel ? (
            <button
              type="button"
              className={secondaryBtnClass}
              onClick={onCancel}
              disabled={saving}
            >
              Cancelar
            </button>
          ) : null}
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm font-medium text-aguara-ink">Nueva mascota</p>
      <MascotaRegistroFields
        form={petForm}
        onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
        fieldClass={fieldClass}
        fotoInputId="ficha-cli-foto"
        clinicas={clinicasCabecera}
        preview={preview}
        onPhoto={handlePhoto}
      />
      <Field label="Código identificador (opcional)" id="ficha-cli-chapita">
        <input
          id="ficha-cli-chapita"
          className={fieldClass}
          placeholder="Ej. T1-004 — dejar vacío si aún no tiene"
          value={chapitaCodigo}
          onChange={(e) => setChapitaCodigo(e.target.value)}
        />
      </Field>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtnClass}>
          {saving ? "Guardando…" : "Guardar mascota"}
        </button>
        <button
          type="button"
          className={secondaryBtnClass}
          disabled={saving}
          onClick={() => {
            setPaso("elegir");
            setError("");
          }}
        >
          Volver
        </button>
        {onCancel ? (
          <button type="button" className={secondaryBtnClass} onClick={onCancel} disabled={saving}>
            Cancelar
          </button>
        ) : null}
      </div>
    </form>
  );
}

/** Formulario de edición de cliente para modal (Gestión de Clientes). */
export function EditarClienteForm({
  clinicaId,
  clinicaNombre,
  clienteId,
  onSaved,
  onCancel,
}) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [cliente, setCliente] = useState(null);
  const [form, setForm] = useState({
    nombre_completo: "",
    email: "",
    telefono: "",
    telefono_secundario: "",
    direccion: "",
    dni: "",
  });

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      setMessage("");
      try {
        const c = await obtenerCliente(clienteId);
        if (cancelled) return;
        setCliente(c);
        setForm({
          nombre_completo: c.nombre_completo || "",
          email: c.email || "",
          telefono: c.telefono || "",
          telefono_secundario: c.telefono_secundario || "",
          direccion: c.direccion || "",
          dni: c.dni || "",
        });
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el cliente.");
          setCliente(null);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    if (clienteId) void load();
    return () => {
      cancelled = true;
    };
  }, [clienteId]);

  async function handleSubmit(event) {
    event.preventDefault();
    if (!(await confirmGuardar(`los datos de “${form.nombre_completo.trim()}”`))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const result = await proponerOActualizarDatosTutor({
        clinicaId,
        clinicaNombre,
        clienteId,
        payload: form,
      });
      if (result.modo === "pendiente_tutor") {
        setMessage(
          "Se envió la propuesta al tutor. Los datos se actualizarán cuando acepte la notificación.",
        );
      } else if (result.modo === "inmediato") {
        setMessage("Datos del cliente actualizados.");
      } else {
        setMessage("Sin cambios en el perfil.");
      }
      const updated = await obtenerCliente(clienteId).catch(() => ({
        ...cliente,
        ...form,
        id: clienteId,
      }));
      await onSaved?.(updated, result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-stone-500">Cargando datos…</p>;
  }
  if (!cliente) {
    return error ? (
      <p className="text-sm text-red-700" role="alert">
        {error}
      </p>
    ) : null;
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <p className="text-sm text-stone-500">
        {cliente.tutor_id
          ? "Si el tutor tiene cuenta Aguará, deberá aceptar el cambio antes de que se aplique a su perfil."
          : "Los cambios se aplican solo en esta clínica."}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Nombre y apellido" id="modal-edit-nom">
          <input
            id="modal-edit-nom"
            required
            className={fieldClass}
            value={form.nombre_completo}
            onChange={(e) => setForm((f) => ({ ...f, nombre_completo: e.target.value }))}
          />
        </Field>
        <Field label="Teléfono" id="modal-edit-tel">
          <input
            id="modal-edit-tel"
            required
            className={fieldClass}
            value={form.telefono}
            onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
          />
        </Field>
        <Field label="Email" id="modal-edit-email">
          <input
            id="modal-edit-email"
            type="email"
            className={`${fieldClass} bg-stone-50 text-stone-500`}
            value={form.email}
            disabled
            title="El email es el acceso del tutor y no se modifica desde acá"
          />
        </Field>
        <Field label="Tel. secundario" id="modal-edit-tel2">
          <input
            id="modal-edit-tel2"
            className={fieldClass}
            value={form.telefono_secundario}
            onChange={(e) => setForm((f) => ({ ...f, telefono_secundario: e.target.value }))}
          />
        </Field>
        <Field label="DNI" id="modal-edit-dni">
          <input
            id="modal-edit-dni"
            inputMode="numeric"
            autoComplete="off"
            className={fieldClass}
            value={form.dni}
            onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value }))}
          />
        </Field>
        <Field label="Dirección" id="modal-edit-dir" className="sm:col-span-2">
          <input
            id="modal-edit-dir"
            className={fieldClass}
            value={form.direccion}
            onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
          />
        </Field>
      </div>
      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}
      <div className="flex flex-wrap gap-2">
        <button type="submit" disabled={saving} className={primaryBtnClass}>
          {saving
            ? "Guardando…"
            : cliente.tutor_id
              ? "Enviar propuesta al tutor"
              : "Guardar datos"}
        </button>
        <button
          type="button"
          className={secondaryBtnClass}
          disabled={saving}
          onClick={() => onCancel?.()}
        >
          Cancelar
        </button>
      </div>
    </form>
  );
}

export function FichaCliente({
  clinicaId,
  clinicaNombre,
  clienteId,
  onBack,
  initialEditing = false,
  readOnly = false,
}) {
  const [cliente, setCliente] = useState(null);
  const [mascotas, setMascotas] = useState([]);
  const [pagos, setPagos] = useState([]);
  const [visitas, setVisitas] = useState([]);
  const [visitaArchivos, setVisitaArchivos] = useState([]);
  const [selectedConsultaId, setSelectedConsultaId] = useState(null);
  const [proximaCita, setProximaCita] = useState(null);
  const [pendientes, setPendientes] = useState([]);
  const [vets, setVets] = useState([]);
  const [servicios, setServicios] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [editing, setEditing] = useState(Boolean(initialEditing));
  const [showCitaForm, setShowCitaForm] = useState(false);
  const [showConsultaForm, setShowConsultaForm] = useState(false);
  const [showMascotaForm, setShowMascotaForm] = useState(false);
  const [showMenu, setShowMenu] = useState(false);
  const [perfilMascotaId, setPerfilMascotaId] = useState(null);
  const {
    descargarConsulta,
    hcExportHost,
    hcExportBusy,
  } = useHcJpegExport(clinicaId);
  const [form, setForm] = useState({
    nombre_completo: "",
    email: "",
    telefono: "",
    telefono_secundario: "",
    direccion: "",
    dni: "",
  });
  const [savingEdit, setSavingEdit] = useState(false);
  const [pagoForm, setPagoForm] = useState({
    monto: "",
    concepto: "Consulta",
    metodo: "efectivo",
    paciente_id: "",
  });
  const [savingPago, setSavingPago] = useState(false);

  async function loadCatalogos() {
    const [vetsRows, serviciosRows] = await Promise.all([
      loadCached(clinicaId, "vets", () => listarVeterinarios(clinicaId)),
      loadCached(clinicaId, "servicios", () => listarServiciosActivos(clinicaId)),
    ]);
    setVets((vetsRows || []).filter((vet) => vet.activo !== false));
    setServicios(serviciosRows || []);
  }

  /** Datos del cliente + mascotas/pagos/citas (sin re-pedir catálogos). */
  async function loadDatos({ withCatalogos = false } = {}) {
    const ahora = new Date();
    const hasta = new Date(ahora);
    hasta.setDate(hasta.getDate() + 90);
    const tasks = [
      obtenerCliente(clienteId),
      listarPacientesDeCliente(clienteId),
      listarPagos(clinicaId, { clienteId }),
      listarSolicitudesPerfilClinica(clinicaId, { soloPendientes: true }),
      listarCitasRango(clinicaId, ahora.toISOString(), hasta.toISOString()),
    ];
    if (withCatalogos) tasks.push(loadCatalogos());
    const [c, m, p, sols, citasRango] = await Promise.all(tasks);
    setCliente(c);
    setMascotas(m);
    setPagos(p);
    setPendientes((sols || []).filter((s) => s.cliente_id === clienteId));
    setForm({
      nombre_completo: c.nombre_completo || "",
      email: c.email || "",
      telefono: c.telefono || "",
      telefono_secundario: c.telefono_secundario || "",
      direccion: c.direccion || "",
      dni: c.dni || "",
    });
    const proxima = (citasRango || []).find(
      (cita) =>
        cita.cliente_id === clienteId &&
        !["cancelada", "lista_espera", "no_asistio"].includes(String(cita.estado || "")),
    );
    setProximaCita(proxima || null);
    const visitasRows =
      (await listarConsultasRecientesPorPacientes(
        clinicaId,
        (m || []).map((mascota) => mascota.id),
        { limit: 8 },
      )) || [];
    setVisitas(visitasRows);
    setVisitaArchivos(
      (await listarArchivosPorConsultaIds(visitasRows.map((row) => row.id))) || [],
    );
  }

  async function load() {
    setLoading(true);
    setError("");
    try {
      await loadDatos({ withCatalogos: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el cliente.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setEditing(Boolean(initialEditing));
  }, [clienteId, initialEditing]);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicaId, clienteId]);

  function cancelEditPerfil() {
    if (!cliente) return;
    setForm({
      nombre_completo: cliente.nombre_completo || "",
      email: cliente.email || "",
      telefono: cliente.telefono || "",
      telefono_secundario: cliente.telefono_secundario || "",
      direccion: cliente.direccion || "",
      dni: cliente.dni || "",
    });
    setEditing(false);
    setError("");
  }

  async function handleSavePerfil(event) {
    event.preventDefault();
    if (!(await confirmGuardar("los datos del cliente"))) return;
    setSavingEdit(true);
    setError("");
    setMessage("");
    try {
      const result = await proponerOActualizarDatosTutor({
        clinicaId,
        clinicaNombre,
        clienteId,
        payload: form,
      });
      if (result.modo === "pendiente_tutor") {
        setMessage(
          "Se envió la propuesta al tutor. Los datos se actualizarán cuando acepte la notificación.",
        );
      } else if (result.modo === "inmediato") {
        setMessage("Datos del cliente actualizados.");
      } else {
        setMessage("Sin cambios en el perfil.");
      }
      setEditing(false);
      void loadDatos();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar.");
    } finally {
      setSavingEdit(false);
    }
  }

  if (perfilMascotaId) {
    return (
      <FichaPaciente
        clinicaId={clinicaId}
        pacienteId={perfilMascotaId}
        readOnly={readOnly}
        onBack={() => {
          setPerfilMascotaId(null);
          load();
        }}
      />
    );
  }

  if (loading) return <p className="text-sm text-stone-500">Cargando cliente…</p>;
  if (!cliente) {
    return error ? <p className="text-sm text-red-700">{error}</p> : null;
  }

  const iniciales = String(cliente.nombre_completo || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p.charAt(0).toUpperCase())
    .join("") || "·";

  const mascotasActivas = mascotas.filter((m) => m.fallecido !== true && m.activo !== false);
  const ultimaVisita = visitas[0] || null;
  const timelineDots = ["bg-sky-500", "bg-violet-500", "bg-[#f37021]"];

  function etiquetaEspecie(especie) {
    const e = String(especie || "").toLowerCase();
    if (e.includes("canin") || e.includes("perro")) return "Perro";
    if (e.includes("felin") || e.includes("gato")) return "Gato";
    return especie || "Mascota";
  }

  function formatEdad(fechaNacimiento) {
    const edadRaw = calcEdad(fechaNacimiento);
    if (!edadRaw) return null;
    return edadRaw
      .replace(/(\d+)a/g, "$1 años")
      .replace(/(\d+)m/g, "$1 meses")
      .replace("<1 meses", "menos de 1 mes");
  }

  function formatFechaCorta(value) {
    if (!value) return "—";
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return formatDate(value) || "—";
    return d
      .toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" })
      .replace(/\./g, "");
  }

  function textoRelativoPasado(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    const days = Math.max(0, Math.round((Date.now() - d.getTime()) / 86400000));
    if (days === 0) return "hoy";
    if (days === 1) return "hace 1 día";
    if (days < 30) return `hace ${days} días`;
    const months = Math.round(days / 30);
    return months <= 1 ? "hace 1 mes" : `hace ${months} meses`;
  }

  function textoRelativoFuturo(value) {
    if (!value) return null;
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return null;
    const days = Math.max(0, Math.round((d.getTime() - Date.now()) / 86400000));
    if (days === 0) return "hoy";
    if (days === 1) return "en 1 día";
    return `en ${days} días`;
  }

  async function handleEliminarConsulta(c) {
    if (readOnly || !c?.id) return;
    if (c.clinica_id && c.clinica_id !== clinicaId) return;
    if (!(await confirmEliminar(detalleEliminarHistoria(c)))) return;
    setError("");
    try {
      await eliminarConsulta(c.id, { clinicaId });
      if (String(selectedConsultaId) === String(c.id)) setSelectedConsultaId(null);
      setVisitas((prev) => (prev || []).filter((row) => String(row.id) !== String(c.id)));
      setVisitaArchivos((prev) =>
        (prev || []).filter((row) => String(row.consulta_id) !== String(c.id)),
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo eliminar la historia clínica.",
      );
    }
  }

  return (
    <div className="space-y-2.5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1 text-sm font-medium text-[#f37021] transition hover:text-[#d95f16]"
      >
        <IconArrowLeft className="h-3.5 w-3.5" />
        Volver a tutores
      </button>

      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
        {editing ? (
          <form onSubmit={handleSavePerfil} className="space-y-3 border-b border-slate-100 p-3.5 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">Editar tutor</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {cliente.tutor_id
                    ? "Si el tutor tiene cuenta Aguará, deberá aceptar el cambio antes de que se aplique a su perfil."
                    : "Los cambios se aplican solo en esta clínica."}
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
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Field label="Nombre y apellido" id="edit-nom">
                <input
                  id="edit-nom"
                  required
                  className={fieldClass}
                  value={form.nombre_completo}
                  onChange={(e) => setForm((f) => ({ ...f, nombre_completo: e.target.value }))}
                />
              </Field>
              <Field label="Teléfono" id="edit-tel">
                <input
                  id="edit-tel"
                  required
                  className={fieldClass}
                  value={form.telefono}
                  onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
                />
              </Field>
              <Field label="Email" id="edit-email">
                <input
                  id="edit-email"
                  type="email"
                  className={`${fieldClass} bg-stone-50 text-stone-500`}
                  value={form.email}
                  disabled
                  title="El email es el acceso del tutor y no se modifica desde acá"
                />
              </Field>
              <Field label="Tel. secundario" id="edit-tel2">
                <input
                  id="edit-tel2"
                  className={fieldClass}
                  value={form.telefono_secundario}
                  onChange={(e) => setForm((f) => ({ ...f, telefono_secundario: e.target.value }))}
                />
              </Field>
              <Field label="DNI" id="edit-dni">
                <input
                  id="edit-dni"
                  inputMode="numeric"
                  autoComplete="off"
                  className={fieldClass}
                  value={form.dni}
                  onChange={(e) => setForm((f) => ({ ...f, dni: e.target.value }))}
                />
              </Field>
              <Field label="Dirección" id="edit-dir" className="sm:col-span-2">
                <input
                  id="edit-dir"
                  className={fieldClass}
                  value={form.direccion}
                  onChange={(e) => setForm((f) => ({ ...f, direccion: e.target.value }))}
                />
              </Field>
            </div>
            <button type="submit" disabled={savingEdit} className={primaryBtnClass}>
              {savingEdit
                ? "Guardando…"
                : cliente.tutor_id
                  ? "Enviar propuesta al tutor"
                  : "Guardar datos"}
            </button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-3.5 py-3 sm:px-4">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#f37021] text-sm font-semibold text-white">
                {iniciales}
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4eb] px-1.5 py-0.5 text-[10px] font-semibold text-[#f37021]">
                    <IconCheck className="h-3 w-3" />
                    Tutor
                  </span>
                  {cliente.tutor_id ? (
                    <span className="text-[10px] font-medium text-emerald-600">Cuenta Aguará</span>
                  ) : null}
                </div>
                <h2 className="truncate text-lg font-semibold tracking-tight text-slate-900 sm:text-xl">
                  {cliente.nombre_completo}
                </h2>
                <div className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-500">
                  {cliente.email ? (
                    <span className="inline-flex min-w-0 items-center gap-1">
                      <IconMail className="h-3 w-3 shrink-0 text-slate-400" />
                      <span className="truncate">{cliente.email}</span>
                    </span>
                  ) : null}
                  {cliente.telefono ? (
                    <span className="inline-flex items-center gap-1">
                      <IconPhone className="h-3 w-3 shrink-0 text-slate-400" />
                      {cliente.telefono}
                    </span>
                  ) : null}
                  <span className="inline-flex items-center gap-1">
                    <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      DNI
                    </span>
                    {cliente.dni || "—"}
                  </span>
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <IconMapPin className="h-3 w-3 shrink-0 text-slate-400" />
                    <span className="truncate">{cliente.direccion || "—"}</span>
                  </span>
                  {cliente.telefono_secundario ? (
                    <span className="inline-flex items-center gap-1 text-slate-400">
                      <IconPhone className="h-3 w-3 shrink-0" />
                      Alt. {cliente.telefono_secundario}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {cliente.email ? (
                <a
                  href={`mailto:${cliente.email}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                >
                  <IconMail className="h-3.5 w-3.5" />
                  Mensaje
                </a>
              ) : null}
              <button
                type="button"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#f37021] px-2.5 text-xs font-medium text-white transition hover:bg-[#d95f16]"
                onClick={() => {
                  setShowConsultaForm(false);
                  setShowMascotaForm(false);
                  setShowMenu(false);
                  setShowCitaForm((v) => !v);
                  setMessage("");
                  setError("");
                }}
              >
                {showCitaForm ? <IconX className="h-3.5 w-3.5" /> : <IconCalendarPlus className="h-3.5 w-3.5" />}
                {showCitaForm ? "Cerrar" : "Nueva cita"}
              </button>
              <div className="relative">
                <button
                  type="button"
                  className="grid h-8 w-8 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:bg-slate-50"
                  aria-label="Más acciones"
                  onClick={() => setShowMenu((v) => !v)}
                >
                  <IconMoreVertical className="h-4 w-4" />
                </button>
                {showMenu ? (
                  <div className="absolute right-0 z-10 mt-1 w-44 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-lg">
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                      onClick={() => {
                        setShowMenu(false);
                        setEditing(true);
                        setMessage("");
                        setError("");
                      }}
                    >
                      <IconEdit className="h-3.5 w-3.5 text-slate-400" />
                      Editar tutor
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                      onClick={() => {
                        setShowMenu(false);
                        setShowCitaForm(false);
                        setShowMascotaForm(false);
                        setShowConsultaForm((v) => !v);
                        setMessage("");
                        setError("");
                      }}
                    >
                      <IconFilePlus className="h-3.5 w-3.5 text-slate-400" />
                      Nueva consulta
                    </button>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50"
                      onClick={() => {
                        setShowMenu(false);
                        setShowCitaForm(false);
                        setShowConsultaForm(false);
                        setShowMascotaForm((v) => !v);
                        setMessage("");
                        setError("");
                      }}
                    >
                      <IconPlus className="h-3.5 w-3.5 text-slate-400" />
                      Agregar mascota
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}

        {(pendientes.length > 0 || error || message) && (
          <div className="space-y-1.5 border-b border-slate-100 px-3.5 py-2 sm:px-4">
            {pendientes.length > 0 ? (
              <p className="rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-950">
                Hay {pendientes.length} cambio{pendientes.length === 1 ? "" : "s"} esperando aceptación
                del tutor.
              </p>
            ) : null}
            {error ? (
              <p className="text-xs text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            {message ? <p className="text-xs text-emerald-700">{message}</p> : null}
          </div>
        )}

        {showCitaForm ? (
          <div className="border-b border-slate-100 p-3.5 sm:p-4">
            <CitaForm
              clinicaId={clinicaId}
              pacientes={mascotas}
              clientes={[cliente]}
              vets={vets}
              servicios={servicios}
              omitirPendiente
              initial={{
                cliente_id: clienteId,
                estado: "confirmada",
              }}
              defaultDay={new Date()}
              onCancel={() => setShowCitaForm(false)}
              onPacientesChange={setMascotas}
              onSaved={async () => {
                setShowCitaForm(false);
                setMessage("Turno creado y confirmado.");
                void loadDatos();
              }}
            />
          </div>
        ) : null}

        {showConsultaForm ? (
          <div className="border-b border-slate-100 p-3.5 sm:p-4">
            <ConsultaForm
              clinicaId={clinicaId}
              pacientes={mascotas}
              clientes={[cliente]}
              vets={vets}
              initial={{
                cliente_id: clienteId,
              }}
              onCancel={() => setShowConsultaForm(false)}
              onPacientesChange={setMascotas}
              onSaved={async () => {
                setShowConsultaForm(false);
                setMessage("Consulta / historia clínica creada.");
                void loadDatos();
              }}
            />
          </div>
        ) : null}

        <div className="space-y-3 p-3.5 sm:p-4">
          <section>
            <p className="mb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
              Datos clave
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-emerald-100 text-emerald-600">
                    <IconPaw className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500">Mascotas</p>
                    <p className="text-sm font-semibold text-slate-900">
                      {mascotasActivas.length}{" "}
                      <span className="text-xs font-medium text-slate-500">activas</span>
                    </p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-sky-100 text-sky-600">
                    <IconCalendar className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500">Última visita</p>
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {ultimaVisita ? formatFechaCorta(ultimaVisita.fecha) : "—"}
                    </p>
                    {ultimaVisita ? (
                      <p className="text-[10px] font-medium text-emerald-600">
                        {textoRelativoPasado(ultimaVisita.fecha)}
                      </p>
                    ) : null}
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-orange-100 text-[#f37021]">
                    <IconCalendarPlus className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500">Próxima cita</p>
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {proximaCita ? formatFechaCorta(proximaCita.inicio) : "—"}
                    </p>
                    <p className="text-[10px] text-slate-500">
                      {proximaCita ? textoRelativoFuturo(proximaCita.inicio) : "Sin agenda"}
                    </p>
                  </div>
                </div>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/80 p-2.5">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-violet-100 text-violet-600">
                    <IconCard className="h-3.5 w-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-medium text-slate-500">Saldo pendiente</p>
                    <p className="text-sm font-semibold text-slate-900">{money(0)}</p>
                    <p className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-600">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                      al día
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <div className="grid gap-3 md:grid-cols-3">
            <section className="rounded-xl border border-slate-200/80 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  <IconPaw className="h-3.5 w-3.5" />
                  Mascotas
                </p>
                <button
                  type="button"
                  className="grid h-7 w-7 place-items-center rounded-md text-slate-400 transition hover:bg-[#fff4eb] hover:text-[#f37021]"
                  aria-label="Agregar mascota"
                  onClick={() => {
                    setShowCitaForm(false);
                    setShowConsultaForm(false);
                    setShowMascotaForm(true);
                    setShowMenu(false);
                  }}
                >
                  <IconPlus className="h-4 w-4" />
                </button>
              </div>
              {mascotas.length === 0 ? (
                <p className="text-xs text-slate-400">Sin mascotas.</p>
              ) : (
                <ul className="space-y-2">
                  {mascotas.slice(0, 5).map((m) => {
                    const edad = formatEdad(m.fecha_nacimiento);
                    const sinPermiso = Boolean(m.sin_permiso);
                    const activa = m.fallecido !== true && m.activo !== false && !sinPermiso;
                    return (
                      <li key={m.id} className="flex items-center gap-2">
                        {m.foto_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={m.foto_url}
                            alt=""
                            className="size-8 shrink-0 rounded-full object-cover"
                          />
                        ) : (
                          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#fff4eb] text-[11px] font-semibold text-[#f37021]">
                            {m.nombre?.charAt(0)?.toUpperCase() || "·"}
                          </span>
                        )}
                        <button
                          type="button"
                          className="min-w-0 flex-1 text-left"
                          onClick={() => {
                            setShowMascotaForm(false);
                            setShowCitaForm(false);
                            setShowConsultaForm(false);
                            setPerfilMascotaId(m.id);
                          }}
                        >
                          <p className="truncate text-sm font-semibold text-slate-900">{m.nombre}</p>
                          <p className="truncate text-[11px] text-slate-500">
                            {[m.raza || etiquetaEspecie(m.especie), edad]
                              .filter(Boolean)
                              .join(" · ")}
                          </p>
                        </button>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                            activa
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              activa ? "bg-emerald-500" : "bg-slate-400"
                            }`}
                          />
                          {m.fallecido ? "Fallecido/a" : sinPermiso ? "Sin permiso" : activa ? "Activo" : "Inactivo"}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200/80 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  <IconClock className="h-3.5 w-3.5" />
                  Historial reciente
                </p>
              </div>
              {visitas.length === 0 ? (
                <p className="text-xs text-slate-400">Sin visitas.</p>
              ) : (
                <ul className="relative space-y-2.5 before:absolute before:bottom-1 before:left-[4px] before:top-1 before:w-px before:bg-slate-200">
                  {visitas.slice(0, 5).map((v, idx) => {
                    const vetNombre = v.clinica_veterinarios?.nombre || null;
                    const recetas = archivosConsultaPorTipo(visitaArchivos, v.id, ["receta"]);
                    const estudios = archivosConsultaPorTipo(visitaArchivos, v.id, [
                      "pedido_estudio",
                      "estudio",
                    ]);
                    return (
                      <li key={v.id} className="relative flex gap-2.5">
                        <span
                          className={`relative z-[1] mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ring-2 ring-white ${timelineDots[idx % timelineDots.length]}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-[10px] font-medium text-slate-400">
                            {formatFechaCorta(v.fecha)}
                          </p>
                          <p className="text-sm font-medium leading-snug text-slate-800">
                            {v.motivo || "Consulta"}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {[v.clinica_pacientes?.nombre, vetNombre].filter(Boolean).join(" · ")}
                          </p>
                        </div>
                        <div className="flex shrink-0 items-start gap-0.5">
                          {recetas.map((archivo, rIdx) => (
                            <ArchivoConsultaDownloadButton
                              key={archivo.id || `r-${rIdx}`}
                              archivo={archivo}
                              label={recetas.length > 1 ? `R${rIdx + 1}` : "R"}
                              title="Descargar receta"
                              className="grid size-7 place-items-center rounded-md text-[10px] font-medium text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]"
                            />
                          ))}
                          {estudios.map((archivo, eIdx) => (
                            <ArchivoConsultaDownloadButton
                              key={archivo.id || `e-${eIdx}`}
                              archivo={archivo}
                              label={estudios.length > 1 ? `E${eIdx + 1}` : "E"}
                              title="Descargar pedido de estudio"
                              className="grid size-7 place-items-center rounded-md text-[10px] font-medium text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]"
                            />
                          ))}
                          <button
                            type="button"
                            className="grid size-7 place-items-center rounded-md text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419] disabled:opacity-50"
                            aria-label="Descargar historia clínica"
                            title="Descargar"
                            disabled={hcExportBusy}
                            onClick={async () => {
                              setError("");
                              try {
                                await descargarConsulta(v);
                              } catch (err) {
                                setError(
                                  err instanceof Error
                                    ? err.message
                                    : "No se pudo descargar la historia clínica.",
                                );
                              }
                            }}
                          >
                            <IconDownload className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            className="grid size-7 place-items-center rounded-md text-slate-500 transition hover:bg-[#FFF1E8] hover:text-[#F26419]"
                            aria-label="Ver historia clínica"
                            title="Ver"
                            onClick={() => setSelectedConsultaId(v.id)}
                          >
                            <IconEye className="h-3.5 w-3.5" />
                          </button>
                          {!readOnly ? (
                            <button
                              type="button"
                              className="grid size-7 place-items-center rounded-md text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                              aria-label="Eliminar historia clínica"
                              title="Eliminar"
                              onClick={() => void handleEliminarConsulta(v)}
                            >
                              <IconTrash className="h-3.5 w-3.5" />
                            </button>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-slate-200/80 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-slate-400">
                  Notas del equipo
                </p>
                <button
                  type="button"
                  className="grid h-6 w-6 place-items-center rounded-md text-sky-600 transition hover:bg-sky-50"
                  aria-label="Editar notas"
                  onClick={() => {
                    setEditing(true);
                    setShowMenu(false);
                    setMessage("");
                    setError("");
                  }}
                >
                  <IconEdit className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2.5">
                {cliente.notas ? (
                  <p className="text-sm italic leading-snug text-slate-600">{cliente.notas}</p>
                ) : (
                  <p className="text-sm italic text-slate-400">Sin notas del equipo.</p>
                )}
              </div>
            </section>
          </div>
        </div>

        <PanelModal
          open={showMascotaForm}
          title="Agregar mascota"
          size="lg"
          onClose={() => setShowMascotaForm(false)}
        >
          <NuevaMascotaEnClienteForm
            clinicaId={clinicaId}
            clinicaNombre={clinicaNombre}
            clienteId={clienteId}
            clienteNombre={cliente.nombre_completo}
            onCancel={() => setShowMascotaForm(false)}
            onCreated={async (mascotaNombre) => {
              setShowMascotaForm(false);
              setMessage(
                mascotaNombre
                  ? `Mascota “${mascotaNombre}” agregada al cliente.`
                  : "Mascota agregada al cliente.",
              );
              void loadDatos();
            }}
          />
        </PanelModal>

        <PanelModal
          open={Boolean(selectedConsultaId)}
          size="xl"
          title="Historia clínica"
          onClose={() => setSelectedConsultaId(null)}
        >
          {selectedConsultaId ? (
            <DetalleConsulta
              key={selectedConsultaId}
              clinicaId={clinicaId}
              consultaId={selectedConsultaId}
              vets={vets}
              hideBack
              readOnly={readOnly}
              onBack={() => setSelectedConsultaId(null)}
              onDeleted={(deleted) => {
                const id = deleted?.id || selectedConsultaId;
                setVisitas((prev) =>
                  (prev || []).filter((row) => String(row.id) !== String(id)),
                );
                setVisitaArchivos((prev) =>
                  (prev || []).filter((row) => String(row.consulta_id) !== String(id)),
                );
                setSelectedConsultaId(null);
                void loadDatos();
              }}
              onChanged={async () => {
                void loadDatos();
              }}
            />
          ) : null}
        </PanelModal>

        {hcExportHost}

        <div className="border-t border-slate-100 p-3.5 sm:p-4">
          <h3 className="text-sm font-semibold text-slate-900">Pagos (vista rápida)</h3>
          <form
            className="mt-2 grid gap-2 sm:grid-cols-4"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!(await confirmGuardar("el pago"))) return;
              setSavingPago(true);
              try {
                const pago = await crearPago(clinicaId, {
                  cliente_id: clienteId,
                  paciente_id: pagoForm.paciente_id || null,
                  monto: pagoForm.monto,
                  concepto: pagoForm.concepto,
                  metodo: pagoForm.metodo,
                });
                if (pago) setPagos((prev) => [pago, ...(prev || [])]);
                setPagoForm({
                  monto: "",
                  concepto: "Consulta",
                  metodo: "efectivo",
                  paciente_id: "",
                });
                void loadDatos();
              } catch (err) {
                setError(err instanceof Error ? err.message : "No se pudo registrar el pago.");
              } finally {
                setSavingPago(false);
              }
            }}
          >
            <input
              required
              type="number"
              min="0"
              step="0.01"
              placeholder="Monto"
              className={fieldClass}
              value={pagoForm.monto}
              onChange={(e) => setPagoForm((f) => ({ ...f, monto: e.target.value }))}
            />
            <input
              placeholder="Concepto"
              className={fieldClass}
              value={pagoForm.concepto}
              onChange={(e) => setPagoForm((f) => ({ ...f, concepto: e.target.value }))}
            />
            <select
              className={fieldClass}
              value={pagoForm.metodo}
              onChange={(e) => setPagoForm((f) => ({ ...f, metodo: e.target.value }))}
            >
              <option value="efectivo">Efectivo</option>
              <option value="transferencia">Transferencia</option>
              <option value="tarjeta">Tarjeta</option>
              <option value="otro">Otro</option>
            </select>
            <button type="submit" disabled={savingPago} className={primaryBtnClass}>
              {savingPago ? "…" : "Cobrar"}
            </button>
            <select
              className={`${fieldClass} sm:col-span-4`}
              value={pagoForm.paciente_id}
              onChange={(e) => setPagoForm((f) => ({ ...f, paciente_id: e.target.value }))}
            >
              <option value="">Mascota (opcional)</option>
              {mascotas.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nombre}
                </option>
              ))}
            </select>
          </form>

          {pagos.length === 0 ? (
            <p className="mt-2 text-xs text-stone-500">Sin pagos.</p>
          ) : (
            <ul className="mt-2 divide-y divide-stone-100">
              {pagos.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-1.5 text-xs">
                  <span>
                    {formatDate(p.fecha)} · {p.concepto} · {p.metodo}
                  </span>
                  <strong>{money(p.monto)}</strong>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
