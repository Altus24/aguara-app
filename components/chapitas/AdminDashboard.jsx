'use client';

import HelpHint from "@/components/shared/HelpHint";
import OptionCombobox from "@/components/ui/OptionCombobox";

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/chapitas/supabaseClient';
import {
  getChapitaAppPath,
  isDynamicChapitaId,
  parseChapitaTirada,
  CHAPITAS_PER_TIRADA,
  countActivatedInTirada,
  countAvailableInTirada,
  countAvailableAllTiradas,
  countActivatedAllTiradas,
  formatChapitaIdLabel,
  formatTiradaChapitaId,
  getTiradaIdRange,
  normalizeChapitaId,
  MAX_TIRADAS,
} from '@/lib/chapitas/chapitaId';
import {
  downloadChapitaQrSvg,
  downloadTiradaQrPack,
  downloadTiradaQrPdf,
  downloadTiradaQrZip,
  generateChapitaQrSvg,
  getA4QrGrid,
} from '@/lib/chapitas/chapitaQr';
import {
  hydrateAdminQrConfig,
  persistAdminQrConfig,
} from '@/lib/chapitas/adminQrConfig';
import { loadQrEstilo, loadQrPlantillas, normalizeQrEstilo } from '@/lib/chapitas/qrEstilo';
import { formatDateTime } from '@/lib/dateFormat';
import {
  CANTIDAD_SIN_CONFIG,
  DEFAULT_TIRADA_CANTIDAD,
  TIRADA_CANTIDAD_OPTIONS,
  clearAllTiradaConfigs,
  deleteTiradaConfig,
  getTiradaConfig,
  loadAllTiradaConfigs,
  plantillaLabel,
  resolveTiradaEstilo,
  setTiradaConfig,
} from '@/lib/chapitas/tiradaConfig';
import {
  confirmAccion,
  confirmAprobarClinica,
  confirmEliminar,
  confirmGuardar,
  confirmRechazarClinica,
} from '@/lib/confirmAction';
import { useAuth } from '@/context/AuthContext';
import {
  actualizarClinica,
  aprobarClinica,
  buscarClinicasAdmin,
  crearClinica,
  eliminarClinica,
  rechazarClinica,
} from '@/lib/chapitas/clinicas';
import {
  CLINICA_ESTADO_PENDIENTE,
  etiquetaEstadoRegistro,
} from '@/lib/chapitas/clinicaRegistro';
import {
  actualizarTutor,
  buscarTutoresAdmin,
  crearTutor,
  eliminarTutor,
} from '@/lib/chapitas/tutores';
import { verificarTutorAntesDeCrear } from '@/lib/chapitas/verificarTutorAlta';
import {
  ciudadesDeProvincia,
  provinciaPorDefecto,
  provinciasDisponibles,
} from '@/lib/chapitas/ubicacionesAr';
import AdminClinicaDetalleModal from './AdminClinicaDetalleModal';
import AdminClinicaPagosSection from './AdminClinicaPagosSection';
import AdminEcommerceSection from './AdminEcommerceSection';
import AdminEditMascotaModal from './AdminEditMascotaModal';
import QrEstiloSection from './QrEstiloSection';

function isOrphanWebChapita(chapitaId) {
  return isDynamicChapitaId(String(chapitaId).trim().toLowerCase());
}

const EMPTY_CLINICA_FORM = {
  nombre: '',
  email: '',
  telefono: '',
  direccion: '',
  ciudad: '',
  provincia: provinciaPorDefecto(),
  descripcion: '',
};

const EMPTY_TUTOR_FORM = {
  nombre_completo: '',
  email: '',
  telefono: '',
  telefono_secundario: '',
  direccion: '',
  dni: '',
};

export default function AdminDashboard() {
  const { signOut } = useAuth();
  const [mascotas, setMascotas] = useState([]);
  const [clinicas, setClinicas] = useState([]);
  const [tutores, setTutores] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [editingMascota, setEditingMascota] = useState(null);
  const [verClinicaId, setVerClinicaId] = useState(null);
  const [tiradaActual, setTiradaActual] = useState(1);
  const [creatingBatch, setCreatingBatch] = useState(false);
  const [zipProgress, setZipProgress] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [tab, setTab] = useState('chapitas');
  const [registryQuery, setRegistryQuery] = useState('');
  const [registrySearched, setRegistrySearched] = useState(false);
  const [registrySearching, setRegistrySearching] = useState(false);
  const [registryPendientes, setRegistryPendientes] = useState(false);

  function selectAdminTab(next) {
    setTab(next);
    setRegistryQuery('');
    setRegistrySearched(false);
    setRegistryPendientes(false);
    setClinicas([]);
    setTutores([]);
    setShowClinicaForm(false);
    setEditingClinicaId(null);
    setShowTutorForm(false);
    setEditingTutorId(null);
    setEditingMascota(null);
    if (next === 'clinicas') void loadUltimasClinicas();
    if (next === 'tutores') void loadUltimosTutores();
  }
  const [clinicaForm, setClinicaForm] = useState(EMPTY_CLINICA_FORM);
  const [editingClinicaId, setEditingClinicaId] = useState(null);
  const [showClinicaForm, setShowClinicaForm] = useState(false);
  const [savingClinica, setSavingClinica] = useState(false);
  const [tutorForm, setTutorForm] = useState(EMPTY_TUTOR_FORM);
  const [editingTutorId, setEditingTutorId] = useState(null);
  const [showTutorForm, setShowTutorForm] = useState(false);
  const [savingTutor, setSavingTutor] = useState(false);
  const [qrEstilo, setQrEstilo] = useState(() => loadQrEstilo());
  const [qrPlantillas, setQrPlantillas] = useState([]);
  const [tiradaConfigs, setTiradaConfigs] = useState({});
  const [nuevaTiradaCantidad, setNuevaTiradaCantidad] = useState(DEFAULT_TIRADA_CANTIDAD);
  const [nuevaTiradaPlantillaId, setNuevaTiradaPlantillaId] = useState('');

  const refreshLocalQrState = useCallback(() => {
    setQrEstilo(loadQrEstilo());
    setQrPlantillas(loadQrPlantillas());
    setTiradaConfigs(loadAllTiradaConfigs());
  }, []);

  useEffect(() => {
    refreshLocalQrState();
  }, [tab, refreshLocalQrState]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const result = await hydrateAdminQrConfig();
        if (cancelled) return;
        refreshLocalQrState();
        if (result?.missingTable) {
          setMessage(
            'Falta sincronizar la config del admin entre PCs. Ejecutá supabase/chapitas/83_admin_qr_config.sql en Supabase.',
          );
        } else if (result?.source === 'migrated') {
          setSuccessMessage(
            'Config local (QR / tiradas) migrada a la nube: ya se comparte entre computadoras.',
          );
        }
      } catch (err) {
        if (!cancelled) {
          console.error('[admin] hydrate qr config', err);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshLocalQrState]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setMessage('');
    try {
      // Sin qr_svg: algunos registros tienen SVG enormes y select('*') cuelga la carga.
      const MASCOTA_ADMIN_SELECT = [
        'id',
        'nombre_mascota',
        'especie',
        'raza',
        'nombre_dueno',
        'telefono_contacto',
        'observaciones_medicas',
        'creado_en',
        'email_tutor',
        'telefono_secundario',
        'foto_url',
        'sexo',
        'castrado',
        'nro_chip',
        'enfermedad',
        'medicacion',
        'datos_adicionales',
        'tutor_id',
        'fecha_nacimiento',
        'peso',
        'temperamento',
        'clinica_cabecera_id',
        'clinica_ref_nombre',
        'clinica_ref_direccion',
        'clinica_ref_telefono',
        'perdida',
        'perdida_desde',
        'fallecido',
        'fallecido_desde',
        'nro_sistema',
      ].join(', ');

      const [mascotasRes, chapitasRes, inventarioRes] = await Promise.all([
        supabase
          .from('mascotas')
          .select(MASCOTA_ADMIN_SELECT)
          .order('creado_en', { ascending: false }),
        supabase.from('chapitas').select('id'),
        supabase
          .from('chapita_inventario')
          .select('tirada_actual, max_id_numerico')
          .eq('id', 1)
          .maybeSingle(),
      ]);

      if (mascotasRes.error || chapitasRes.error) {
        setMessage(
          mascotasRes.error?.message ||
            chapitasRes.error?.message ||
            'Error al cargar datos.',
        );
      } else {
        const mascotasData = mascotasRes.data || [];
        const activatedIds = new Set(mascotasData.map((m) => m.id));
        const orphanWebIds = (chapitasRes.data || [])
          .filter((c) => isOrphanWebChapita(c.id) && !activatedIds.has(c.id))
          .map((c) => c.id);

        if (orphanWebIds.length > 0) {
          await supabase.from('chapitas').delete().in('id', orphanWebIds);
        }

        setMascotas(mascotasData);
        if (inventarioRes.data && inventarioRes.data.tirada_actual != null) {
          setTiradaActual(Number(inventarioRes.data.tirada_actual) || 0);
        } else if (inventarioRes.data?.max_id_numerico) {
          setTiradaActual(
            Math.max(0, Math.floor(inventarioRes.data.max_id_numerico / CHAPITAS_PER_TIRADA)),
          );
        } else {
          setTiradaActual(0);
        }
      }
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Error al cargar datos.');
    } finally {
      setLoading(false);
    }
  }, []);

  const handleMascotaSaved = (updatedMascota) => {
    setMascotas((prev) =>
      prev.map((item) => (item.id === updatedMascota.id ? updatedMascota : item))
    );
    setSuccessMessage(`Ficha ${formatChapitaIdLabel(updatedMascota.id)} actualizada correctamente.`);
  };

  useEffect(() => {
    loadData();
  }, [loadData]);

  const tiradaConfigsResolved = useMemo(() => {
    const map = {};
    for (let t = 1; t <= tiradaActual; t += 1) {
      map[t] = tiradaConfigs[String(t)] || getTiradaConfig(t);
    }
    return map;
  }, [tiradaActual, tiradaConfigs]);

  const cantidadesByTirada = useMemo(() => {
    const map = {};
    for (let t = 1; t <= tiradaActual; t += 1) {
      const cfg = tiradaConfigsResolved[t];
      map[t] = cfg?.cantidad ?? CANTIDAD_SIN_CONFIG;
    }
    return map;
  }, [tiradaActual, tiradaConfigsResolved]);

  const sinActivarTotal = countAvailableAllTiradas(mascotas, tiradaActual, cantidadesByTirada);
  const activadasTotal = countActivatedAllTiradas(mascotas, tiradaActual, cantidadesByTirada);
  const stockTotal = Object.values(cantidadesByTirada).reduce(
    (sum, n) => sum + (Number(n) || CANTIDAD_SIN_CONFIG),
    0
  );

  const mascotasActivadas = useMemo(() => {
    return mascotas
      .filter((m) => {
        const parsed = parseChapitaTirada(m.id);
        return parsed && !parsed.web;
      })
      .slice()
      .sort((a, b) => String(b.creado_en || '').localeCompare(String(a.creado_en || '')));
  }, [mascotas]);

  const mascotasActivadasVista = useMemo(
    () => mascotasActivadas.slice(0, 5),
    [mascotasActivadas],
  );

  const tiradaStats = useMemo(() => {
    return Array.from({ length: tiradaActual }, (_, index) => {
      const tirada = index + 1;
      const cfg = tiradaConfigsResolved[tirada] || getTiradaConfig(tirada);
      const cantidad = cfg.cantidad;
      const activadas = countActivatedInTirada(mascotas, tirada, cantidad);
      const disponibles = countAvailableInTirada(mascotas, tirada, cantidad);
      const range = getTiradaIdRange(tirada);
      return {
        tirada,
        cantidad,
        definida: Boolean(cfg.definida),
        plantilla_id: cfg.plantilla_id,
        activadas,
        disponibles,
        desde: formatTiradaChapitaId(tirada, 1),
        hasta: formatTiradaChapitaId(tirada, cantidad),
        bloqueHasta: range.hasta,
      };
    });
  }, [mascotas, tiradaActual, tiradaConfigsResolved]);

  const nextTirada = tiradaActual + 1;
  const canCreateBatch = tiradaActual < MAX_TIRADAS;

  const mascotasPorTutor = useMemo(() => {
    const counts = new Map();
    for (const m of mascotas) {
      if (!m.tutor_id) continue;
      counts.set(m.tutor_id, (counts.get(m.tutor_id) || 0) + 1);
    }
    return counts;
  }, [mascotas]);

  const clinicasFiltradas = useMemo(() => {
    return [...clinicas].sort((a, b) => {
      const ap = (a.estado_registro || '') === CLINICA_ESTADO_PENDIENTE ? 0 : 1;
      const bp = (b.estado_registro || '') === CLINICA_ESTADO_PENDIENTE ? 0 : 1;
      if (ap !== bp) return ap - bp;
      return String(b.creado_en || '').localeCompare(String(a.creado_en || ''));
    });
  }, [clinicas]);

  const tutoresFiltrados = tutores;

  const TABS = [
    { id: 'chapitas', label: 'Identificadores' },
    { id: 'qr', label: 'Personalizar QR' },
    { id: 'compra', label: 'Compra online' },
    { id: 'clinicas', label: 'Clínicas' },
    { id: 'pagos', label: 'Pagos clínicas' },
    { id: 'tutores', label: 'Tutores' },
  ];

  async function loadUltimasClinicas() {
    setRegistrySearching(true);
    setMessage('');
    try {
      const rows = await buscarClinicasAdmin('', { recientesOnly: true, limit: 5 });
      setClinicas(rows);
      setRegistrySearched(false);
      setRegistryPendientes(false);
    } catch (err) {
      setClinicas([]);
      setMessage(err instanceof Error ? err.message : 'No se pudieron cargar clínicas.');
    } finally {
      setRegistrySearching(false);
    }
  }

  async function loadUltimosTutores() {
    setRegistrySearching(true);
    setMessage('');
    try {
      const rows = await buscarTutoresAdmin('', { recientesOnly: true, limit: 5 });
      setTutores(rows);
      setRegistrySearched(false);
    } catch (err) {
      setTutores([]);
      setMessage(err instanceof Error ? err.message : 'No se pudieron cargar tutores.');
    } finally {
      setRegistrySearching(false);
    }
  }

  async function runBuscarClinicas({ pendientesOnly = false } = {}) {
    const q = registryQuery.trim();
    if (!pendientesOnly && q.length < 2) {
      await loadUltimasClinicas();
      return;
    }
    setRegistrySearching(true);
    setMessage('');
    setSuccessMessage('');
    try {
      const rows = await buscarClinicasAdmin(q, { pendientesOnly, limit: 5 });
      setClinicas(rows);
      setRegistrySearched(true);
      setRegistryPendientes(pendientesOnly);
      if (rows.length === 0) {
        setMessage(
          pendientesOnly
            ? 'No hay clínicas pendientes de aprobación.'
            : `Ninguna clínica coincide con “${q}”.`,
        );
      }
    } catch (err) {
      setClinicas([]);
      setRegistrySearched(true);
      setMessage(err instanceof Error ? err.message : 'No se pudieron buscar clínicas.');
    } finally {
      setRegistrySearching(false);
    }
  }

  async function runBuscarTutores() {
    const q = registryQuery.trim();
    if (q.length < 2) {
      await loadUltimosTutores();
      return;
    }
    setRegistrySearching(true);
    setMessage('');
    setSuccessMessage('');
    try {
      const rows = await buscarTutoresAdmin(q, { limit: 5 });
      setTutores(rows);
      setRegistrySearched(true);
      if (rows.length === 0) {
        setMessage(`Ningún tutor coincide con “${q}”.`);
      }
    } catch (err) {
      setTutores([]);
      setRegistrySearched(true);
      setMessage(err instanceof Error ? err.message : 'No se pudieron buscar tutores.');
    } finally {
      setRegistrySearching(false);
    }
  }

  function openNuevaClinica() {
    setEditingClinicaId(null);
    setClinicaForm(EMPTY_CLINICA_FORM);
    setShowClinicaForm(true);
    setMessage('');
    setSuccessMessage('');
  }

  function openEditarClinica(clinica) {
    setEditingClinicaId(clinica.id);
    setClinicaForm({
      nombre: clinica.nombre || '',
      email: clinica.email || '',
      telefono: clinica.telefono || '',
      direccion: clinica.direccion || '',
      ciudad: clinica.ciudad || '',
      provincia: clinica.provincia || provinciaPorDefecto(),
      descripcion: clinica.descripcion || '',
    });
    setShowClinicaForm(true);
    setMessage('');
    setSuccessMessage('');
  }

  function openNuevoTutor() {
    setEditingTutorId(null);
    setTutorForm(EMPTY_TUTOR_FORM);
    setShowTutorForm(true);
    setMessage('');
    setSuccessMessage('');
  }

  function openEditarTutor(tutor) {
    setEditingTutorId(tutor.id);
    setTutorForm({
      nombre_completo: tutor.nombre_completo || '',
      email: tutor.email || '',
      telefono: tutor.telefono || '',
      telefono_secundario: tutor.telefono_secundario || '',
      direccion: tutor.direccion || '',
      dni: tutor.dni || '',
    });
    setShowTutorForm(true);
    setMessage('');
    setSuccessMessage('');
  }

  async function handleSaveTutor(event) {
    event.preventDefault();
    const detalle = editingTutorId
      ? `los cambios del tutor “${tutorForm.nombre_completo.trim()}”`
      : `el tutor “${tutorForm.nombre_completo.trim()}”`;
    if (!(await confirmGuardar(detalle))) return;

    if (!editingTutorId) {
      if (
        !(await verificarTutorAntesDeCrear(null, {
          email: tutorForm.email,
          telefono: tutorForm.telefono,
          telefono_secundario: tutorForm.telefono_secundario,
          dni: tutorForm.dni,
        }))
      ) {
        return;
      }
    }

    setSavingTutor(true);
    setMessage('');
    setSuccessMessage('');
    try {
      if (editingTutorId) {
        const updated = await actualizarTutor(editingTutorId, {
          nombre_completo: tutorForm.nombre_completo,
          email: tutorForm.email,
          telefono: tutorForm.telefono,
          telefono_secundario: tutorForm.telefono_secundario,
          direccion: tutorForm.direccion,
          dni: tutorForm.dni,
        });
        setTutores((prev) =>
          prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
        );
        setSuccessMessage(`Tutor “${updated.nombre_completo}” actualizado.`);
      } else {
        const created = await crearTutor({
          nombreCompleto: tutorForm.nombre_completo,
          email: tutorForm.email,
          telefono: tutorForm.telefono,
          telefonoSecundario: tutorForm.telefono_secundario,
          direccion: tutorForm.direccion,
          dni: tutorForm.dni,
        });
        setTutores((prev) => [created, ...prev]);
        setRegistrySearched(true);
        setSuccessMessage(`Tutor “${created.nombre_completo}” creado.`);
      }
      setShowTutorForm(false);
      setEditingTutorId(null);
      setTutorForm(EMPTY_TUTOR_FORM);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo guardar el tutor.');
    } finally {
      setSavingTutor(false);
    }
  }

  async function handleDeleteTutor(tutor) {
    if (
      !(await confirmEliminar(
        `el tutor “${tutor.nombre_completo}” (también se borran sus clientes en clínicas, mascotas Aguará, datos del portal y su cuenta de acceso)`,
      ))
    ) {
      return;
    }
    setMessage('');
    setSuccessMessage('');
    try {
      const { aviso } = await eliminarTutor(tutor.id, { email: tutor.email });
      setTutores((prev) => prev.filter((item) => item.id !== tutor.id));
      if (editingTutorId === tutor.id) {
        setShowTutorForm(false);
        setEditingTutorId(null);
      }
      setSuccessMessage(
        `Tutor “${tutor.nombre_completo}” eliminado también de las clínicas.`,
      );
      if (aviso) setMessage(aviso);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo eliminar el tutor.');
    }
  }

  async function handleSaveClinica(event) {
    event.preventDefault();
    const detalle = editingClinicaId ? 'los cambios de la clínica' : 'la nueva clínica';
    if (!(await confirmGuardar(detalle))) return;
    setSavingClinica(true);
    setMessage('');
    setSuccessMessage('');
    try {
      if (editingClinicaId) {
        const updated = await actualizarClinica(editingClinicaId, {
          nombre: clinicaForm.nombre,
          email: clinicaForm.email,
          telefono: clinicaForm.telefono,
          direccion: clinicaForm.direccion,
          ciudad: clinicaForm.ciudad,
          provincia: clinicaForm.provincia,
          descripcion: clinicaForm.descripcion || null,
        });
        setClinicas((prev) =>
          prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
        );
        setSuccessMessage(`Clínica “${updated.nombre}” actualizada.`);
      } else {
        const created = await crearClinica(clinicaForm);
        setClinicas((prev) => [created, ...prev]);
        setRegistrySearched(true);
        setSuccessMessage(`Clínica “${created.nombre}” creada.`);
      }
      setShowClinicaForm(false);
      setEditingClinicaId(null);
      setClinicaForm(EMPTY_CLINICA_FORM);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo guardar la clínica.');
    } finally {
      setSavingClinica(false);
    }
  }

  async function handleAprobarClinica(clinica) {
    if (!(await confirmAprobarClinica(clinica.nombre))) return;
    setMessage('');
    setSuccessMessage('');
    try {
      const updated = await aprobarClinica(clinica.id);
      setClinicas((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      setSuccessMessage(`Clínica “${updated.nombre}” aprobada.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo aprobar la clínica.');
    }
  }

  async function handleRechazarClinica(clinica) {
    if (!(await confirmRechazarClinica(clinica.nombre))) return;
    setMessage('');
    setSuccessMessage('');
    try {
      const updated = await rechazarClinica(clinica.id);
      setClinicas((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      setSuccessMessage(`Clínica “${updated.nombre}” rechazada.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo rechazar la clínica.');
    }
  }

  async function handleDeleteClinica(clinica) {
    if (
      !(await confirmEliminar(
        `la clínica “${clinica.nombre}” (y sus datos operativos vinculados)`,
      ))
    ) {
      return;
    }
    setMessage('');
    setSuccessMessage('');
    try {
      await eliminarClinica(clinica.id);
      setClinicas((prev) => prev.filter((item) => item.id !== clinica.id));
      if (editingClinicaId === clinica.id) {
        setShowClinicaForm(false);
        setEditingClinicaId(null);
      }
      setSuccessMessage(`Clínica “${clinica.nombre}” eliminada.`);
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'No se pudo eliminar la clínica.');
    }
  }


  const handleDeleteMascota = async (id) => {
    if (!(await confirmEliminar(`la ficha del identificador ${formatChapitaIdLabel(id)}`))) return;
    const { error } = await supabase.from('mascotas').delete().eq('id', id);
    if (error) {
      setMessage('No se pudo eliminar la mascota.');
      return;
    }
    await loadData();
  };

  const handleDownloadQr = async (mascota) => {
    try {
      const svg = await generateChapitaQrSvg(mascota.id, qrEstilo);
      downloadChapitaQrSvg(mascota.id, svg);
    } catch {
      setMessage('No se pudo descargar el QR.');
    }
  };

  function refreshPlantillas() {
    setQrPlantillas(loadQrPlantillas());
  }

  function updateTiradaConfigLocal(tirada, patch) {
    const next = setTiradaConfig(tirada, patch);
    setTiradaConfigs((prev) => ({ ...prev, [String(tirada)]: next }));
    void persistAdminQrConfig().catch((err) => {
      console.error('[admin] persist tirada config', err);
    });
    return next;
  }

  function estiloForTirada(tirada) {
    return resolveTiradaEstilo(tirada, qrEstilo);
  }

  const handleDownloadTiradaZipOnly = async (tirada) => {
    const config = getTiradaConfig(tirada);
    const estilo = estiloForTirada(tirada);
    const cantidad = config.cantidad || CHAPITAS_PER_TIRADA;
    setMessage('');
    setSuccessMessage('');
    setZipProgress({ done: 0, total: cantidad, tirada, phase: 'zip' });
    try {
      await downloadTiradaQrZip(
        tirada,
        (done, total) => {
          setZipProgress({ done, total, tirada, phase: 'zip' });
        },
        estilo,
        { cantidad },
      );
      const desde = formatTiradaChapitaId(tirada, 1);
      const hasta = formatTiradaChapitaId(tirada, cantidad);
      setSuccessMessage(`ZIP listo: ${desde}–${hasta} (${cantidad} QR).`);
    } catch {
      setMessage('No se pudo crear el ZIP de QR. Intentá nuevamente.');
    } finally {
      setZipProgress(null);
    }
  };

  const handleDownloadTiradaPdfOnly = async (tirada) => {
    const config = getTiradaConfig(tirada);
    const estilo = estiloForTirada(tirada);
    const cantidad = config.cantidad || CHAPITAS_PER_TIRADA;
    const grid = getA4QrGrid({
      anchoCm: estilo.tamano_ancho_cm,
      altoCm: estilo.tamano_alto_cm,
    });
    setMessage('');
    setSuccessMessage('');
    setZipProgress({ done: 0, total: cantidad, tirada, phase: 'pdf' });
    try {
      const result = await downloadTiradaQrPdf(
        tirada,
        (done, total, phase) => {
          setZipProgress({ done, total, tirada, phase: phase || 'pdf' });
        },
        estilo,
        { cantidad },
      );
      const desde = formatTiradaChapitaId(tirada, 1);
      const hasta = formatTiradaChapitaId(tirada, cantidad);
      setSuccessMessage(
        `PDF A4 listo: ${desde}–${hasta} (${cantidad} QR, ${result.pages} hoja${
          result.pages === 1 ? '' : 's'
        }, ${result.perPage || grid.perPage} QR/hoja).`,
      );
    } catch {
      setMessage('No se pudo crear el PDF de QR. Intentá nuevamente.');
    } finally {
      setZipProgress(null);
    }
  };

  const handleDownloadTiradaZip = async (tirada) => {
    const config = getTiradaConfig(tirada);
    const estilo = estiloForTirada(tirada);
    const cantidad = config.cantidad || CHAPITAS_PER_TIRADA;
    const grid = getA4QrGrid({
      anchoCm: estilo.tamano_ancho_cm,
      altoCm: estilo.tamano_alto_cm,
    });
    const hojasEstimadas = Math.max(1, Math.ceil(cantidad / grid.perPage));
    setMessage('');
    setSuccessMessage('');
    setZipProgress({ done: 0, total: cantidad, tirada, phase: 'generar' });
    try {
      const result = await downloadTiradaQrPack(
        tirada,
        (done, total, phase) => {
          setZipProgress({ done, total, tirada, phase: phase || 'generar' });
        },
        estilo,
        { cantidad }
      );
      const desde = formatTiradaChapitaId(tirada, 1);
      const hasta = formatTiradaChapitaId(tirada, cantidad);
      const plantilla = qrPlantillas.find((p) => p.id === config.plantilla_id);
      setSuccessMessage(
        `Descarga lista: ZIP + PDF A4 (${result.pages || hojasEstimadas} hoja${
          (result.pages || hojasEstimadas) === 1 ? '' : 's'
        }, ${result.perPage || grid.perPage} QR/hoja) · ${desde}–${hasta} (${cantidad} QR)` +
          `${plantilla ? ` · plantilla “${plantilla.nombre}”` : ' · estilo activo'}.`
      );
    } catch {
      setMessage('No se pudo crear el ZIP/PDF de QR. Intentá nuevamente.');
    } finally {
      setZipProgress(null);
    }
  };

  const handleEliminarTirada = async (tirada) => {
    if (tirada !== tiradaActual) {
      setMessage('Solo se puede eliminar la última tirada (la más reciente).');
      return;
    }
    if (
      !(await confirmEliminar(
        tirada === 1
          ? 'la tirada T1 y dejar el inventario vacío para empezar de nuevo'
          : `la tirada T${tirada} y todas sus fichas activadas en ese lote`,
      ))
    ) {
      return;
    }
    setMessage('');
    setSuccessMessage('');
    const { data, error } = await supabase.rpc('eliminar_ultima_tirada');
    if (error) {
      setMessage(
        error.message?.includes('not authorized')
          ? 'Sin permisos para eliminar tiradas.'
          : error.message?.includes('eliminar_ultima_tirada') ||
              error.message?.includes('Could not find')
            ? 'No se pudo eliminar. Ejecutá supabase/chapitas/25_eliminar_tirada_vacia.sql en Supabase.'
            : 'No se pudo eliminar la tirada.',
      );
      return;
    }
    if (data?.reinicio || Number(data?.tirada_actual) === 0) {
      clearAllTiradaConfigs();
      setTiradaConfigs({});
    } else {
      deleteTiradaConfig(tirada);
      setTiradaConfigs(loadAllTiradaConfigs());
    }
    try {
      await persistAdminQrConfig();
    } catch (err) {
      console.error('[admin] persist after delete tirada', err);
    }
    setSuccessMessage(
      data?.reinicio || Number(data?.tirada_actual) === 0
        ? 'Inventario vacío. Ya podés crear T1 con la config nueva.'
        : `Tirada T${data?.tirada_eliminada || tirada} eliminada.`,
    );
    await loadData();
  };

  const handleReiniciarInventario = async () => {
    if (
      !(await confirmAccion(
        '¿Vaciar TODO el inventario de identificadores (todas las tiradas y fichas activadas)? Vas a poder crear T1 de nuevo desde cero.',
      ))
    ) {
      return;
    }
    setMessage('');
    setSuccessMessage('');
    const { error } = await supabase.rpc('reset_todas_las_tiradas');
    if (error) {
      setMessage(
        error.message?.includes('not authorized')
          ? 'Sin permisos para reiniciar el inventario.'
          : 'No se pudo reiniciar. Ejecutá supabase/chapitas/25_eliminar_tirada_vacia.sql en Supabase.',
      );
      return;
    }
    clearAllTiradaConfigs();
    setTiradaConfigs({});
    try {
      await persistAdminQrConfig();
    } catch (err) {
      console.error('[admin] persist after reset inventario', err);
    }
    setSuccessMessage('Inventario reiniciado. Creá una tirada nueva cuando quieras.');
    await loadData();
  };

  const handleCreateBatch = async () => {
    if (!canCreateBatch) return;
    const cantidad = Number(nuevaTiradaCantidad) || CHAPITAS_PER_TIRADA;
    const plantilla = qrPlantillas.find((p) => p.id === nuevaTiradaPlantillaId);
    if (
      !(await confirmAccion(
        `¿Crear tirada ${nextTirada} y descargar ${cantidad} QR (${formatTiradaChapitaId(nextTirada, 1)}–${formatTiradaChapitaId(nextTirada, cantidad)})` +
          `${plantilla ? ` con plantilla “${plantilla.nombre}”` : ' con el estilo activo'}?\n\n` +
          `Nota: el inventario reserva el bloque completo de ${CHAPITAS_PER_TIRADA} IDs; el ZIP incluye solo la cantidad elegida.`,
      ))
    ) {
      return;
    }

    setCreatingBatch(true);
    setMessage('');
    setSuccessMessage('');
    const { data, error } = await supabase.rpc('crear_lote_100_chapitas');
    setCreatingBatch(false);

    if (error) {
      setMessage(
        error.message?.includes('not authorized')
          ? 'Sin permisos para crear lotes.'
          : 'No se pudo crear la tirada. Ejecutá supabase/migration_chapita_numeros.sql en Supabase.'
      );
      return;
    }

    const tirada = data.tirada;
    updateTiradaConfigLocal(tirada, {
      cantidad,
      plantilla_id: nuevaTiradaPlantillaId || null,
    });
    setSuccessMessage(
      `Tirada ${tirada} creada. Generando ZIP + PDF A4 de ${cantidad} QR…`
    );
    await loadData();
    await handleDownloadTiradaZip(tirada);
  };

  return (
    <section
      className={`mx-auto px-4 py-10 ${tab === 'qr' ? 'max-w-[95vw]' : 'max-w-5xl'}`}
    >
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold text-blue-800">Panel superadmin</h1>
        <button type="button" onClick={signOut} className="text-gray-600 underline">
          Salir
        </button>
      </div>

      {message && <p className="mb-4 text-red-600">{message}</p>}
      {successMessage && <p className="mb-4 text-green-700">{successMessage}</p>}
      {loading && <p className="text-gray-600">Cargando...</p>}

      <AdminEditMascotaModal
        mascota={editingMascota}
        onClose={() => setEditingMascota(null)}
        onSaved={handleMascotaSaved}
      />

      {verClinicaId ? (
        <AdminClinicaDetalleModal
          clinicaId={verClinicaId}
          onClose={() => setVerClinicaId(null)}
          onUpdated={(updated) => {
            setClinicas((prev) =>
              prev.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
            );
            setSuccessMessage(
              updated.estado_registro === CLINICA_ESTADO_PENDIENTE
                ? `Clínica “${updated.nombre}” actualizada.`
                : updated.estado_registro === 'rechazada'
                  ? `Clínica “${updated.nombre}” rechazada.`
                  : `Clínica “${updated.nombre}” aprobada.`,
            );
          }}
        />
      ) : null}

      {!loading && (
        <>
          <div className="mb-6 flex flex-wrap gap-2">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => selectAdminTab(item.id)}
                className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                  tab === item.id
                    ? 'bg-blue-700 text-white'
                    : 'bg-blue-50 text-blue-800 hover:bg-blue-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'qr' ? (
            <QrEstiloSection
              onSaved={(estilo) => {
                setQrEstilo(normalizeQrEstilo(estilo));
                refreshLocalQrState();
              }}
            />
          ) : null}

          {tab === 'compra' ? <AdminEcommerceSection /> : null}

          {tab === 'pagos' ? (
            <AdminClinicaPagosSection
              onClinicaUpdated={(updated) => {
                if (!updated?.id) return;
                setClinicas((prev) =>
                  prev.map((c) => (c.id === updated.id ? { ...c, ...updated } : c)),
                );
              }}
            />
          ) : null}

          {tab === 'clinicas' ? (
            <div className="mb-10 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xl font-semibold text-blue-700">Clínicas</h2>
                  <HelpHint text="Últimas 5 creadas. Buscá por nombre, email, teléfono o ciudad para encontrar otras." />
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <form
                    className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runBuscarClinicas();
                    }}
                  >
                    <input
                      type="search"
                      value={registryQuery}
                      onChange={(e) => setRegistryQuery(e.target.value)}
                      placeholder="Nombre, email, teléfono o ciudad…"
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={registrySearching}
                      className="rounded-md border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60"
                    >
                      {registrySearching ? 'Buscando…' : 'Buscar'}
                    </button>
                  </form>
                  <button
                    type="button"
                    disabled={registrySearching}
                    onClick={() => void runBuscarClinicas({ pendientesOnly: true })}
                    className="rounded-md border border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-60"
                  >
                    Pendientes
                  </button>
                  <button
                    type="button"
                    onClick={openNuevaClinica}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Nueva clínica
                  </button>
                </div>
              </div>

              {showClinicaForm ? (
                <form
                  onSubmit={handleSaveClinica}
                  className="space-y-3 rounded-lg bg-white p-5 shadow-md"
                >
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-blue-800">
                      {editingClinicaId ? 'Editar clínica' : 'Agregar clínica'}
                    </h3>
                    <HelpHint text="La clínica ingresa con su email y la contraseña que haya creado, o con Google." />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Nombre</span>
                      <input
                        required
                        minLength={2}
                        value={clinicaForm.nombre}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, nombre: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Email</span>
                      <input
                        required
                        type="email"
                        value={clinicaForm.email}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, email: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Teléfono</span>
                      <input
                        required
                        minLength={6}
                        value={clinicaForm.telefono}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, telefono: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Dirección</span>
                      <input
                        required
                        value={clinicaForm.direccion}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, direccion: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Provincia</span>
                      <OptionCombobox
                        required
                        value={clinicaForm.provincia}
                        onChange={(e) => {
                          const provincia = e.target.value;
                          const nextCiudades = ciudadesDeProvincia(provincia);
                          setClinicaForm((f) => ({
                            ...f,
                            provincia,
                            ciudad: nextCiudades.includes(f.ciudad) ? f.ciudad : '',
                          }));
                        }}
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      >
                        {provinciasDisponibles().map((p) => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </OptionCombobox>
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">
                        Ciudad / departamento
                      </span>
                      <OptionCombobox
                        required
                        value={clinicaForm.ciudad}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, ciudad: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      >
                        <option value="">Seleccioná…</option>
                        {ciudadesDeProvincia(clinicaForm.provincia).map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                        {clinicaForm.ciudad &&
                        !ciudadesDeProvincia(clinicaForm.provincia).includes(
                          clinicaForm.ciudad,
                        ) ? (
                          <option value={clinicaForm.ciudad}>
                            {clinicaForm.ciudad} (actual)
                          </option>
                        ) : null}
                      </OptionCombobox>
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block font-medium text-gray-700">
                        Descripción (opcional)
                      </span>
                      <textarea
                        rows={2}
                        value={clinicaForm.descripcion}
                        onChange={(e) =>
                          setClinicaForm((f) => ({ ...f, descripcion: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={savingClinica}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {savingClinica
                        ? 'Guardando…'
                        : editingClinicaId
                          ? 'Guardar cambios'
                          : 'Crear clínica'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowClinicaForm(false);
                        setEditingClinicaId(null);
                      }}
                      className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : null}

              <div className="overflow-x-auto rounded-lg bg-white shadow-md">
                <table className="min-w-full text-sm">
                  <thead className="bg-blue-50 text-left">
                    <tr>
                      <th className="p-3">Nombre</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Teléfono</th>
                      <th className="p-3">Ubicación</th>
                      <th className="p-3">Estado</th>
                      <th className="p-3">Alta</th>
                      <th className="p-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {clinicasFiltradas.map((c) => {
                      const estado = c.estado_registro || 'aprobada';
                      const pendiente = estado === CLINICA_ESTADO_PENDIENTE;
                      return (
                      <tr key={c.id} className="border-t">
                        <td className="p-3 font-medium">{c.nombre}</td>
                        <td className="p-3">{c.email}</td>
                        <td className="p-3">{c.telefono}</td>
                        <td className="p-3">
                          {[c.ciudad, c.provincia].filter(Boolean).join(', ') || '—'}
                          {c.direccion ? (
                            <span className="block text-xs text-gray-500">{c.direccion}</span>
                          ) : null}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                              pendiente
                                ? 'bg-amber-100 text-amber-900'
                                : estado === 'rechazada'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {etiquetaEstadoRegistro(estado)}
                          </span>
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          {c.creado_en
                            ? formatDateTime(c.creado_en)
                            : '—'}
                        </td>
                        <td className="p-3 space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setVerClinicaId(c.id)}
                            className="text-blue-800 underline"
                          >
                            Ver
                          </button>
                          {pendiente ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleAprobarClinica(c)}
                                className="text-emerald-700 underline"
                              >
                                Aprobar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRechazarClinica(c)}
                                className="text-red-700 underline"
                              >
                                Rechazar
                              </button>
                            </>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => openEditarClinica(c)}
                            className="text-blue-600 underline"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteClinica(c)}
                            className="text-red-600 underline"
                          >
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    );
                    })}
                    {clinicasFiltradas.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-4 text-center text-gray-500">
                          {registrySearching
                            ? 'Cargando…'
                            : !registrySearched
                              ? 'Todavía no hay clínicas recientes.'
                              : registryPendientes
                                ? 'No hay clínicas pendientes.'
                                : 'Ninguna clínica coincide con la búsqueda.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'tutores' ? (
            <div className="mb-10 space-y-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div className="flex items-center gap-1.5">
                  <h2 className="text-xl font-semibold text-blue-700">Tutores</h2>
                  <HelpHint text="Últimos 5 creados. Buscá por nombre, email, teléfono o DNI para encontrar otros." />
                </div>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                  <form
                    className="flex w-full max-w-xl flex-col gap-2 sm:flex-row sm:items-center"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void runBuscarTutores();
                    }}
                  >
                    <input
                      type="search"
                      value={registryQuery}
                      onChange={(e) => setRegistryQuery(e.target.value)}
                      placeholder="Nombre, email, teléfono o DNI…"
                      className="w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                    />
                    <button
                      type="submit"
                      disabled={registrySearching}
                      className="rounded-md border border-blue-200 bg-white px-4 py-2 text-sm font-semibold text-blue-800 hover:bg-blue-50 disabled:opacity-60"
                    >
                      {registrySearching ? 'Buscando…' : 'Buscar'}
                    </button>
                  </form>
                  <button
                    type="button"
                    onClick={openNuevoTutor}
                    className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
                  >
                    Nuevo tutor
                  </button>
                </div>
              </div>

              {showTutorForm ? (
                <form
                  onSubmit={handleSaveTutor}
                  className="space-y-3 rounded-lg bg-white p-5 shadow-md"
                >
                  <div className="flex items-center gap-1.5">
                    <h3 className="font-semibold text-blue-800">
                      {editingTutorId ? 'Editar tutor' : 'Agregar tutor'}
                    </h3>
                    <HelpHint text="El primer ingreso al portal es con el email y el mismo email como contraseña. Después se le pide crear una propia." />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Nombre y apellido</span>
                      <input
                        required
                        minLength={2}
                        value={tutorForm.nombre_completo}
                        onChange={(e) =>
                          setTutorForm((f) => ({ ...f, nombre_completo: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Email</span>
                      <input
                        required
                        type="email"
                        value={tutorForm.email}
                        onChange={(e) => setTutorForm((f) => ({ ...f, email: e.target.value }))}
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Teléfono</span>
                      <input
                        required
                        minLength={6}
                        value={tutorForm.telefono}
                        onChange={(e) => setTutorForm((f) => ({ ...f, telefono: e.target.value }))}
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">Tel. secundario</span>
                      <input
                        value={tutorForm.telefono_secundario}
                        onChange={(e) =>
                          setTutorForm((f) => ({ ...f, telefono_secundario: e.target.value }))
                        }
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm">
                      <span className="mb-1 block font-medium text-gray-700">DNI</span>
                      <input
                        value={tutorForm.dni}
                        onChange={(e) => setTutorForm((f) => ({ ...f, dni: e.target.value }))}
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                    <label className="block text-sm sm:col-span-2">
                      <span className="mb-1 block font-medium text-gray-700">Dirección</span>
                      <input
                        value={tutorForm.direccion}
                        onChange={(e) => setTutorForm((f) => ({ ...f, direccion: e.target.value }))}
                        className="w-full rounded-md border border-gray-300 px-3 py-2"
                      />
                    </label>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={savingTutor}
                      className="rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                    >
                      {savingTutor
                        ? 'Guardando…'
                        : editingTutorId
                          ? 'Guardar cambios'
                          : 'Crear tutor'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setShowTutorForm(false);
                        setEditingTutorId(null);
                      }}
                      className="rounded-md border border-gray-300 bg-white px-4 py-2 text-sm text-gray-700"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : null}

              <div className="overflow-x-auto rounded-lg bg-white shadow-md">
                <table className="min-w-full text-sm">
                  <thead className="bg-blue-50 text-left">
                    <tr>
                      <th className="p-3">Nombre</th>
                      <th className="p-3">Email</th>
                      <th className="p-3">Teléfono</th>
                      <th className="p-3">DNI</th>
                      <th className="p-3">Mascotas</th>
                      <th className="p-3">Alta</th>
                      <th className="p-3">Acciones</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tutoresFiltrados.map((t) => (
                      <tr key={t.id} className="border-t">
                        <td className="p-3 font-medium">{t.nombre_completo}</td>
                        <td className="p-3">{t.email}</td>
                        <td className="p-3">
                          {t.telefono}
                          {t.telefono_secundario ? (
                            <span className="block text-xs text-gray-500">
                              {t.telefono_secundario}
                            </span>
                          ) : null}
                        </td>
                        <td className="p-3">{t.dni || '—'}</td>
                        <td className="p-3">{mascotasPorTutor.get(t.id) || 0}</td>
                        <td className="p-3 whitespace-nowrap">
                          {t.creado_en ? formatDateTime(t.creado_en) : '—'}
                        </td>
                        <td className="p-3 space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditarTutor(t)}
                            className="text-blue-600 underline"
                          >
                            Editar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteTutor(t)}
                            className="text-red-600 underline"
                          >
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    ))}
                    {tutoresFiltrados.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-4 text-center text-gray-500">
                          {registrySearching
                            ? 'Cargando…'
                            : !registrySearched
                              ? 'Todavía no hay tutores recientes.'
                              : 'Ningún tutor coincide con la búsqueda.'}
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          {tab === 'chapitas' ? (
            <>
          <div className="mb-8 rounded-lg bg-white p-6 shadow-md">
            <h2 className="text-xl font-semibold text-blue-700 mb-3">Inventario de identificadores</h2>
            
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 text-sm mb-4">
              <div className="rounded-md bg-blue-50 p-4">
                <p className="text-gray-600">Sin activar</p>
                <p className="text-3xl font-bold text-blue-800">{sinActivarTotal}</p>
                <p className="text-xs text-gray-500 mt-1">
                  de {stockTotal} (
                  {tiradaActual === 0
                    ? 'sin tiradas'
                    : `${tiradaActual} tirada${tiradaActual === 1 ? '' : 's'}`}
                  )
                </p>
              </div>
              <div className="rounded-md bg-green-50 p-4">
                <p className="text-gray-600">Activadas</p>
                <p className="text-3xl font-bold text-green-800">{activadasTotal}</p>
                {tiradaActual > 0 ? (
                  <button
                    type="button"
                    onClick={handleReiniciarInventario}
                    className="mt-3 text-xs text-red-700 underline"
                  >
                    Reiniciar inventario
                  </button>
                ) : null}
              </div>
              <div className="rounded-md border border-blue-100 bg-blue-50/70 p-4 space-y-3 sm:col-span-2 lg:col-span-1">
                <p className="text-sm font-medium text-blue-900">
                  Nueva tirada T{nextTirada}
                </p>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-gray-700">
                    Cantidad de QR a generar
                  </span>
                  <OptionCombobox
                    value={nuevaTiradaCantidad}
                    onChange={(e) => setNuevaTiradaCantidad(Number(e.target.value))}
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
                  >
                    {TIRADA_CANTIDAD_OPTIONS.map((n) => (
                      <option key={n} value={n}>
                        {n} identificadores ({formatTiradaChapitaId(nextTirada, 1)}–
                        {formatTiradaChapitaId(nextTirada, n)})
                      </option>
                    ))}
                  </OptionCombobox>
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-gray-700">
                    Plantilla de QR
                  </span>
                  <OptionCombobox
                    value={nuevaTiradaPlantillaId}
                    onChange={(e) => setNuevaTiradaPlantillaId(e.target.value)}
                    className="w-full rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm"
                  >
                    <option value="">Estilo activo (Personalizar QR)</option>
                    {qrPlantillas.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nombre} · {p.estilo.tamano_ancho_cm ?? p.estilo.tamano_cm}×
                        {p.estilo.tamano_alto_cm ?? p.estilo.tamano_cm} cm
                        {p.estilo.logo_vertical ? ' · vertical' : ''} · ECC{' '}
                        {p.estilo.complejidad}
                      </option>
                    ))}
                  </OptionCombobox>
                  {qrPlantillas.length === 0 ? (
                    <span className="mt-1 block text-xs text-amber-700">
                      No hay plantillas. Creá una en la pestaña Personalizar QR.
                    </span>
                  ) : null}
                </label>
                <button
                  type="button"
                  disabled={!canCreateBatch || creatingBatch || Boolean(zipProgress)}
                  onClick={handleCreateBatch}
                  className="w-full rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {creatingBatch || zipProgress
                    ? zipProgress
                      ? `Generando ${zipProgress.phase === 'pdf' ? 'PDF' : 'QR'}… ${zipProgress.done}/${zipProgress.total}`
                      : 'Creando tirada...'
                    : `Crear tirada ${nextTirada} (${nuevaTiradaCantidad} QR)`}
                </button>
                
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="bg-blue-50 text-left">
                  <tr>
                    <th className="p-2">Tirada</th>
                    <th className="p-2">Sin activar</th>
                    <th className="p-2">Activadas</th>
                    <th className="p-2">Cantidad</th>
                    <th className="p-2">Plantilla</th>
                    <th className="p-2">Rango ID</th>
                    <th className="p-2">Archivos</th>
                    <th className="p-2">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {tiradaStats.map((row) => {
                    const isUltima = row.tirada === tiradaActual;
                    const busy = zipProgress?.tirada === row.tirada;
                    return (
                    <tr key={row.tirada} className="border-t">
                      <td className="p-2 font-semibold">T{row.tirada}</td>
                      <td className="p-2">
                          {row.disponibles} / {row.cantidad}
                      </td>
                        <td className="p-2">
                          {row.activadas} / {row.cantidad}
                        </td>
                        <td className="p-2">
                          {row.cantidad}
                          {!row.definida ? (
                            <span className="ml-1 text-[10px] text-gray-400">(legado)</span>
                          ) : null}
                        </td>
                        <td className="p-2 min-w-[10rem]">
                          <span className="text-sm text-gray-800">
                            {plantillaLabel(row.plantilla_id, row.definida)}
                          </span>
                        </td>
                      <td className="p-2 font-mono text-xs">
                        {row.desde}–{row.hasta}
                      </td>
                      <td className="p-2">
                          <div className="flex flex-col gap-1 items-start">
                        <button
                          type="button"
                          disabled={Boolean(zipProgress)}
                              onClick={() => handleDownloadTiradaZipOnly(row.tirada)}
                          className="text-blue-600 underline disabled:opacity-50"
                        >
                              {busy && zipProgress.phase === 'zip'
                                ? `ZIP ${zipProgress.done}/${zipProgress.total}`
                                : 'ZIP'}
                            </button>
                            <button
                              type="button"
                              disabled={Boolean(zipProgress)}
                              onClick={() => handleDownloadTiradaPdfOnly(row.tirada)}
                              className="text-blue-600 underline disabled:opacity-50"
                            >
                              {busy && (zipProgress.phase === 'pdf' || zipProgress.phase === 'generar')
                                ? `PDF ${zipProgress.done}/${zipProgress.total}`
                                : 'PDF'}
                            </button>
                          </div>
                        </td>
                        <td className="p-2">
                          <button
                            type="button"
                            disabled={!isUltima || Boolean(zipProgress) || creatingBatch}
                            onClick={() => handleEliminarTirada(row.tirada)}
                            className="text-red-600 underline disabled:cursor-not-allowed disabled:opacity-40"
                            title={
                              isUltima
                                ? 'Eliminar esta tirada'
                                : 'Solo se puede eliminar la última tirada'
                            }
                          >
                            Eliminar
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 rounded-md border border-blue-100 bg-blue-50/60 p-4">
              <label htmlFor="buscar-chapita" className="block text-sm font-medium text-gray-700 mb-2">
                Buscar identificador
              </label>
              <input
                id="buscar-chapita"
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="N° sistema (AG-…), ID (T1-001…), mascota o responsable"
                className="w-full max-w-md rounded-md border border-gray-300 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              {searchQuery.trim() && (
                <div className="mt-3 space-y-2 text-sm">
                  {(() => {
                    const q = searchQuery.trim().toLowerCase();
                    const normalized = normalizeChapitaId(searchQuery.trim());
                    const matches = mascotasActivadas.filter((m) => {
                      const idLabel = formatChapitaIdLabel(m.id).toLowerCase();
                      const nro = String(m.nro_sistema || "").toLowerCase();
                      return (
                        m.id.toLowerCase().includes(q) ||
                        idLabel.includes(q) ||
                        nro.includes(q) ||
                        (normalized && m.id === normalized) ||
                        m.nombre_mascota?.toLowerCase().includes(q) ||
                        m.nombre_dueno?.toLowerCase().includes(q) ||
                        m.email_tutor?.toLowerCase().includes(q) ||
                        m.telefono_contacto?.includes(searchQuery.trim()) ||
                        m.telefono_secundario?.includes(searchQuery.trim())
                      );
                    });

                    if (matches.length > 0) {
                      return matches.slice(0, 8).map((m) => {
                        const parsed = parseChapitaTirada(m.id);
                        return (
                          <div
                            key={m.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-white px-3 py-2 shadow-sm"
                          >
                            <div>
                              <p className="font-mono font-semibold text-blue-800">
                                {m.nro_sistema ? `${m.nro_sistema} · ` : ''}
                                {formatChapitaIdLabel(m.id)}
                                <span className="ml-2 text-xs font-normal text-green-700">
                                  Activada
                                </span>
                              </p>
                              <p className="text-gray-600">
                                {m.nombre_mascota} · {m.nombre_dueno}
                                {parsed && !parsed.web ? ` · T${parsed.tirada}` : ''}
                              </p>
                            </div>
                            <div className="flex gap-3">
                              <Link
                                href={getChapitaAppPath(m.id)}
                                className="text-blue-600 underline"
                                target="_blank"
                                rel="noopener noreferrer"
                              >
                                Ver
                              </Link>
                              <button
                                type="button"
                                onClick={() => {
                                  setSuccessMessage('');
                                  setEditingMascota(m);
                                }}
                                className="text-blue-600 underline"
                              >
                                Editar
                              </button>
                            </div>
                          </div>
                        );
                      });
                    }

                    if (normalized) {
                      const parsed = parseChapitaTirada(normalized);
                      if (parsed && !parsed.web && parsed.tirada <= tiradaActual) {
                        return (
                          <div className="rounded-md bg-white px-3 py-2 shadow-sm">
                            <p className="font-mono font-semibold text-blue-800">
                              {formatChapitaIdLabel(normalized)}
                              <span className="ml-2 text-xs font-normal text-amber-700">
                                Sin activar
                              </span>
                            </p>
                            <p className="text-gray-600">
                              Tirada T{parsed.tirada}. Todavía no completaron el formulario.
                            </p>
                            <Link
                              href={getChapitaAppPath(normalized)}
                              className="mt-1 inline-block text-blue-600 underline"
                              target="_blank"
                              rel="noopener noreferrer"
                            >
                              Abrir formulario
                            </Link>
                          </div>
                        );
                      }
                    }

                    return (
                      <p className="text-gray-500">
                        No se encontró ningún identificador con “{searchQuery.trim()}”.
                      </p>
                    );
                  })()}
                </div>
              )}
            </div>
          </div>

          <div className="mb-10">
            <div className="mb-4 flex items-center gap-1.5">
              <h2 className="text-xl font-semibold text-blue-700">
                Últimos identificadores activados
              </h2>
              <HelpHint text="Usá la búsqueda de arriba para encontrar otros." />
            </div>
            <p className="mb-4 text-sm text-gray-600">
              Mostrando los 5 más recientes
              {mascotasActivadas.length > 5 ? ` de ${mascotasActivadas.length} activados` : ''}.
            </p>
            <div className="overflow-x-auto rounded-lg bg-white shadow-md">
              <table className="min-w-full text-sm">
                <thead className="bg-blue-50 text-left">
                  <tr>
                    <th className="p-3">N° sistema</th>
                    <th className="p-3">ID chapita</th>
                    <th className="p-3">Tirada</th>
                    <th className="p-3">Mascota</th>
                    <th className="p-3">Responsable</th>
                    <th className="p-3">Teléfono</th>
                    <th className="p-3">Activada</th>
                    <th className="p-3">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {mascotasActivadasVista.map((m) => {
                    const parsed = parseChapitaTirada(m.id);
                    const tiradaLabel = parsed && !parsed.web ? `T${parsed.tirada}` : 'Web';
                    return (
                      <tr key={m.id} className="border-t">
                        <td className="p-3 font-mono">{m.nro_sistema || '—'}</td>
                        <td className="p-3 font-mono">{formatChapitaIdLabel(m.id)}</td>
                        <td className="p-3">{tiradaLabel}</td>
                        <td className="p-3">{m.nombre_mascota}</td>
                        <td className="p-3">{m.nombre_dueno}</td>
                        <td className="p-3">{m.telefono_contacto}</td>
                        <td className="p-3 whitespace-nowrap">
                          {m.creado_en
                            ? formatDateTime(m.creado_en)
                            : '—'}
                        </td>
                        <td className="p-3 space-x-2 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleDownloadQr(m)}
                            className="text-blue-600 underline"
                          >
                            QR SVG
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSuccessMessage('');
                              setEditingMascota(m);
                            }}
                            className="text-blue-600 underline"
                          >
                            Editar
                          </button>
                          <Link
                            href={getChapitaAppPath(m.id)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-blue-600 underline"
                          >
                            Ver
                          </Link>
                          <button
                            type="button"
                            onClick={() => handleDeleteMascota(m.id)}
                            className="text-red-600 underline"
                          >
                            Eliminar
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {mascotasActivadasVista.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-gray-500">
                        Todavía no se activó ningún identificador.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
            </>
          ) : null}
        </>
      )}
    </section>
  );
}
