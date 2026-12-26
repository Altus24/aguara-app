'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import AceptacionLegal from '@/components/auth/AceptacionLegal';
import HelpHint from '@/components/shared/HelpHint';
import { registrarAceptacionLegal } from '@/lib/chapitas/aceptacionLegal';
import { MENSAJE_ACEPTACION_REQUERIDA, TERMS_VERSION } from '@/lib/legal';
import MascotaRegistroFields, {
  EMPTY_PET_FORM,
  especieParaGuardar,
  validateMascotaRegistroForm,
} from '@/components/mascotas/MascotaRegistroFields';
import { confirmGuardar } from '@/lib/confirmAction';
import { supabase, getCanonicalInsertChapitaId } from '@/lib/chapitas/supabaseClient';
import { generateChapitaQrSvg } from '@/lib/chapitas/chapitaQr';
import { listarClinicas } from '@/lib/chapitas/tutorPortal';
import { verificarTutorAntesDeCrear } from '@/lib/chapitas/verificarTutorAlta';
import {
  MASCOTA_PHOTO_TYPES,
  prepareMascotaPhotoFile,
} from '@/lib/chapitas/mascotasTutor';
import {
  buscarTutorPorContacto,
  crearTutor,
  normalizePhoneDigits,
} from '@/lib/chapitas/tutores';
import { sincronizarMascotaPorClinicaCabecera } from '@/lib/chapitas/tutorPortal';

const PHOTO_TYPES = MASCOTA_PHOTO_TYPES;

const initialTutorForm = {
  nombre_dueno: '',
  email_tutor: '',
  telefono_contacto: '',
  telefono_secundario: '',
  direccion: '',
};

const fieldClass =
  'w-full rounded-md border border-gray-300 px-3 py-2 focus:border-orange-500 focus:outline-none focus:ring-1 focus:ring-orange-500';

function ActivarChapitaForm({ chapitaId, onActivated }) {
  const [step, setStep] = useState(1);
  const [tutorMode, setTutorMode] = useState('nuevo');
  const [tutorForm, setTutorForm] = useState(initialTutorForm);
  const [petForm, setPetForm] = useState(EMPTY_PET_FORM);
  const [tutorSeleccionado, setTutorSeleccionado] = useState(null);
  const [mascotasTutor, setMascotasTutor] = useState([]);
  const [lookupEmail, setLookupEmail] = useState('');
  const [lookupTelefono, setLookupTelefono] = useState('');
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  /** Evita re-verificar el mismo tutor al pasar de paso 1 → submit. */
  const tutorVerifRef = useRef(null);
  /** Evita doble submit en móvil (doble tap / confirmación + Enter). */
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const [lookingUp, setLookingUp] = useState(false);
  const [error, setError] = useState('');
  const [clinicas, setClinicas] = useState([]);
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    listarClinicas()
      .then((rows) => {
        if (!cancelled) setClinicas(rows || []);
      })
      .catch(() => {
        if (!cancelled) setClinicas([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleTutorChange = (event) => {
    const { name, value } = event.target;
    setTutorForm((prev) => ({ ...prev, [name]: value }));
  };

  const handlePetField = (name, value) => {
    setPetForm((prev) => ({ ...prev, [name]: value }));
  };

  const handlePhoto = async (event) => {
    const file = event.target.files?.[0] ?? null;
    if (!file) {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      previewRef.current = null;
      setFoto(null);
      setPreview(null);
      return;
    }
    if (!PHOTO_TYPES.has(file.type)) {
      setError('La foto tiene que ser JPG, PNG o WebP.');
      event.target.value = '';
      return;
    }
    setError('');
    try {
      const prepared = await prepareMascotaPhotoFile(file);
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
      const url = URL.createObjectURL(prepared);
      previewRef.current = url;
      setFoto(prepared);
      setPreview(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
      event.target.value = '';
    }
  };

  const uploadFoto = async (insertId) => {
    if (!foto) return null;
    const uploadFile = await prepareMascotaPhotoFile(foto);
    const extension =
      uploadFile.type === 'image/png'
        ? 'png'
        : uploadFile.type === 'image/webp'
          ? 'webp'
          : 'jpg';
    const path = `${insertId}/${crypto.randomUUID()}.${extension}`;
    const { error: uploadError } = await supabase.storage
      .from('mascotas-fotos')
      .upload(path, uploadFile, { contentType: uploadFile.type, upsert: false });
    if (uploadError) {
      throw new Error(
        /bucket not found/i.test(uploadError.message)
          ? 'Falta el bucket mascotas-fotos. Ejecutá supabase/chapitas/07_mascotas_ficha_extendida.sql.'
          : 'No se pudo subir la foto. Intentá nuevamente.',
      );
    }
    const { data } = supabase.storage.from('mascotas-fotos').getPublicUrl(path);
    return data.publicUrl;
  };

  const validateTutorNuevo = () => {
    if (
      !tutorForm.nombre_dueno.trim() ||
      !tutorForm.email_tutor.trim() ||
      !tutorForm.telefono_contacto.trim()
    ) {
      setError('Completá los datos obligatorios del tutor.');
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(tutorForm.email_tutor.trim())) {
      setError('Ingresá un email válido del tutor.');
      return false;
    }
    if (normalizePhoneDigits(tutorForm.telefono_contacto).length < 8) {
      setError('Ingresá un número de contacto válido.');
      return false;
    }
    if (
      tutorForm.telefono_secundario.trim() &&
      normalizePhoneDigits(tutorForm.telefono_secundario).length < 8
    ) {
      setError('El número de contacto secundario no es válido.');
      return false;
    }
    return true;
  };

  const validatePet = () => {
    const msg = validateMascotaRegistroForm(petForm);
    if (msg) {
      setError(msg);
      return false;
    }
    return true;
  };

  const handleBuscarTutor = async (event) => {
    event.preventDefault();
    setError('');
    if (!lookupEmail.trim() && normalizePhoneDigits(lookupTelefono).length < 8) {
      setError('Ingresá el email o el teléfono del tutor para buscarlo.');
      return;
    }

    setLookingUp(true);
    try {
      const result = await buscarTutorPorContacto({
        email: lookupEmail,
        telefono: lookupTelefono,
      });
      if (!result.tutor) {
        setTutorSeleccionado(null);
        setMascotasTutor([]);
        setError('No encontramos ese tutor. Creá uno nuevo o revisá los datos.');
        return;
      }
      setTutorSeleccionado(result.tutor);
      setMascotasTutor(result.mascotas);
      setTutorForm({
        nombre_dueno: result.tutor.nombre_completo || '',
        email_tutor: result.tutor.email || '',
        telefono_contacto: result.tutor.telefono || '',
        telefono_secundario: result.tutor.telefono_secundario || '',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo buscar el tutor.');
    } finally {
      setLookingUp(false);
    }
  };

  const goToPetStep = async () => {
    setError('');
    if (tutorMode === 'existente') {
      if (!tutorSeleccionado) {
        setError('Buscá y seleccioná un tutor existente antes de continuar.');
        return;
      }
      setStep(2);
      return;
    }
    if (!validateTutorNuevo()) return;
    const verif = await verificarTutorAntesDeCrear(null, {
      email: tutorForm.email_tutor,
      telefono: tutorForm.telefono_contacto,
      telefono_secundario: tutorForm.telefono_secundario,
    });
    if (!verif) return;
    tutorVerifRef.current = {
      email: String(tutorForm.email_tutor || '').trim().toLowerCase(),
      telefono: String(tutorForm.telefono_contacto || '').trim(),
      verif,
    };
    setStep(2);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submittingRef.current) return;
    if (!aceptaTerminos || !aceptaPrivacidad) {
      setError(MENSAJE_ACEPTACION_REQUERIDA);
      return;
    }
    if (!(await confirmGuardar('la activación del identificador'))) return;
    setError('');
    if (!validatePet()) return;

    const insertId = getCanonicalInsertChapitaId(chapitaId);
    if (!insertId) {
      setError('Identificador no válido.');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);

    try {
      let tutor = tutorSeleccionado;
      if (tutorMode === 'nuevo' || !tutor) {
        if (!validateTutorNuevo()) {
          submittingRef.current = false;
          setSubmitting(false);
          setStep(1);
          return;
        }
        const emailNorm = String(tutorForm.email_tutor || '').trim().toLowerCase();
        const telNorm = String(tutorForm.telefono_contacto || '').trim();
        const cached = tutorVerifRef.current;
        const sameAsCached =
          cached &&
          cached.email === emailNorm &&
          cached.telefono === telNorm &&
          cached.verif;
        if (!sameAsCached) {
          const verif = await verificarTutorAntesDeCrear(null, {
            email: tutorForm.email_tutor,
            telefono: tutorForm.telefono_contacto,
            telefono_secundario: tutorForm.telefono_secundario,
          });
          if (!verif) {
            submittingRef.current = false;
            setSubmitting(false);
            setStep(1);
            return;
          }
          tutorVerifRef.current = { email: emailNorm, telefono: telNorm, verif };
        }
        const knownTutor =
          tutorVerifRef.current?.verif?.coincidencia?.tutor ||
          (tutorVerifRef.current?.verif?.coincidencia?.tipo === 'tutor'
            ? tutorVerifRef.current.verif.coincidencia.registro
            : null);
        if (knownTutor?.id) {
          tutor = knownTutor;
        } else {
          tutor = await crearTutor({
            nombreCompleto: tutorForm.nombre_dueno,
            email: tutorForm.email_tutor,
            telefono: tutorForm.telefono_contacto,
            telefonoSecundario: tutorForm.telefono_secundario,
            direccion: tutorForm.direccion,
            termsVersion: TERMS_VERSION,
          });
        }
      }
      await registrarAceptacionLegal(tutor.id);

      let qrSvg;
      try {
        qrSvg = await generateChapitaQrSvg(insertId);
      } catch {
        setError('No se pudo generar el código QR. Intentá nuevamente.');
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      const fotoUrl = await uploadFoto(insertId);
      const tutorNombre = tutor.nombre_completo || tutorForm.nombre_dueno.trim();
      const tutorEmail = (tutor.email || tutorForm.email_tutor).trim().toLowerCase();
      const tutorTelefono = tutor.telefono || tutorForm.telefono_contacto.trim();
      const tutorTelefonoSec =
        tutor.telefono_secundario || tutorForm.telefono_secundario.trim() || null;

      const mascotaPayload = {
        id: insertId,
        tutor_id: tutor.id,
        nombre_mascota: petForm.nombre_mascota.trim(),
        especie: especieParaGuardar(petForm),
        raza: petForm.raza.trim() || null,
        sexo: petForm.sexo,
        castrado:
          petForm.castrado === 'si' ? true : petForm.castrado === 'no' ? false : null,
        temperamento: petForm.temperamento || null,
        fecha_nacimiento: petForm.fecha_nacimiento || null,
        peso: petForm.peso === '' ? null : Number(petForm.peso),
        nro_chip: petForm.nro_chip.trim() || null,
        enfermedad: petForm.enfermedad.trim() || null,
        medicacion: petForm.medicacion.trim() || null,
        datos_adicionales: petForm.datos_adicionales.trim() || null,
        clinica_cabecera_id: petForm.clinica_cabecera_id || null,
        clinica_ref_nombre: petForm.clinica_ref_nombre?.trim() || null,
        clinica_ref_direccion: petForm.clinica_ref_direccion?.trim() || null,
        clinica_ref_telefono: petForm.clinica_ref_telefono?.trim() || null,
        foto_url: fotoUrl,
        nombre_dueno: tutorNombre,
        email_tutor: tutorEmail,
        telefono_contacto: tutorTelefono,
        telefono_secundario: tutorTelefonoSec,
        qr_svg: qrSvg,
      };

      let { data, error: insertError } = await supabase
        .from('mascotas')
        .insert(mascotaPayload)
        .select()
        .single();

      const hasClinicaRef = Boolean(
        mascotaPayload.clinica_ref_nombre ||
          mascotaPayload.clinica_ref_direccion ||
          mascotaPayload.clinica_ref_telefono,
      );

      if (insertError && /temperamento/i.test(insertError.message || '')) {
        delete mascotaPayload.temperamento;
        ({ data, error: insertError } = await supabase
          .from('mascotas')
          .insert(mascotaPayload)
          .select()
          .single());
      }

      if (insertError && /clinica_ref_/i.test(insertError.message || '')) {
        if (hasClinicaRef) {
          throw new Error(
            'Faltan las columnas de clínica de referencia. Ejecutá supabase/chapitas/38_mascota_clinica_referencia.sql en Supabase y recargá el schema.',
          );
        }
        delete mascotaPayload.clinica_ref_nombre;
        delete mascotaPayload.clinica_ref_direccion;
        delete mascotaPayload.clinica_ref_telefono;
        ({ data, error: insertError } = await supabase
          .from('mascotas')
          .insert(mascotaPayload)
          .select()
          .single());
      }

      if (insertError && /clinica_cabecera/i.test(insertError.message || '')) {
        delete mascotaPayload.clinica_cabecera_id;
        ({ data, error: insertError } = await supabase
          .from('mascotas')
          .insert(mascotaPayload)
          .select()
          .single());
      }

      if (insertError && /fecha_nacimiento|peso/i.test(insertError.message || '')) {
        delete mascotaPayload.fecha_nacimiento;
        delete mascotaPayload.peso;
        ({ data, error: insertError } = await supabase
          .from('mascotas')
          .insert(mascotaPayload)
          .select()
          .single());
      }

      if (insertError) {
        const msg = insertError.message || '';
        if (insertError.code === '23505') {
          setError('Este identificador ya fue activado.');
        } else if (
          insertError.code === '42501' ||
          /row-level security|violates row-level security/i.test(msg)
        ) {
          setError(
            'Este identificador no se puede activar todavía (política de tiradas T2+). Ejecutá supabase/chapitas/86_mascotas_insert_politica_tn.sql en Supabase y reintentá.',
          );
        } else if (/nro_sistema|mascota_nro_sistema/i.test(msg)) {
          setError(
            'Falta el número de sistema. Ejecutá supabase/chapitas/66_mascota_nro_sistema.sql en Supabase.',
          );
        } else if (/mascotas_especie|especie_perro_gato/i.test(msg)) {
          setError(
            'Falta actualizar el catálogo de especies. Ejecutá supabase/chapitas/74_mascotas_especie_catalogo.sql en Supabase.',
          );
        } else if (/temperamento/i.test(msg)) {
          setError('Elegí al menos un temperamento válido (Agresivo, Tranquilo, Amigable, etc.).');
        } else if (/column|tutor_id|schema cache|does not exist/i.test(msg)) {
          setError(
            'Faltan columnas de tutores. Ejecutá supabase/chapitas/09_tutores.sql en Supabase.',
          );
        } else {
          setError(msg || 'No se pudo activar el identificador. Intentá nuevamente.');
        }
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      if (data?.clinica_cabecera_id || mascotaPayload.clinica_cabecera_id) {
        try {
          await sincronizarMascotaPorClinicaCabecera(data.id);
        } catch (syncErr) {
          console.error(
            'No se pudo sincronizar la mascota en la clínica de cabecera:',
            syncErr,
          );
        }
      }

      onActivated(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo completar el registro.');
      submittingRef.current = false;
      setSubmitting(false);
      return;
    }

    submittingRef.current = false;
    setSubmitting(false);
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto mt-8 max-w-xl space-y-6 rounded-lg bg-white p-6 shadow-md">
      <div className="text-center">
        <div className="mb-2 flex items-center justify-center gap-1.5">
          <h2 className="text-xl font-semibold text-orange-700">Activar identificador {chapitaId}</h2>
          <HelpHint text="Un mismo tutor puede vincular varias mascotas. Primero el tutor, después el animal." />
        </div>
        <div className="mt-4 flex justify-center gap-2 text-sm">
          <span className={step === 1 ? 'font-semibold text-orange-700' : 'text-stone-400'}>
            1. Tutor
          </span>
          <span className="text-stone-300">→</span>
          <span className={step === 2 ? 'font-semibold text-orange-700' : 'text-stone-400'}>
            2. Mascota
          </span>
        </div>
      </div>

      {step === 1 ? (
        <section className="space-y-4">
          <div className="flex items-center gap-1.5 border-b border-stone-200 pb-2">
            <h3 className="text-base font-semibold text-stone-900">Datos del tutor</h3>
            {tutorMode === 'existente' ? (
              <HelpHint text="Buscá por email o teléfono para vincular otra mascota al mismo tutor." />
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-stone-100 p-1">
            <button
              type="button"
              className={`h-9 rounded-lg text-sm font-medium ${
                tutorMode === 'nuevo' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
              }`}
              onClick={() => {
                setTutorMode('nuevo');
                setTutorSeleccionado(null);
                setMascotasTutor([]);
                setError('');
              }}
            >
              Tutor nuevo
            </button>
            <button
              type="button"
              className={`h-9 rounded-lg text-sm font-medium ${
                tutorMode === 'existente' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500'
              }`}
              onClick={() => {
                setTutorMode('existente');
                setError('');
              }}
            >
              Tutor existente
            </button>
          </div>

          {tutorMode === 'existente' ? (
            <div className="space-y-3 rounded-xl border border-stone-200 bg-stone-50 p-4">
              <div>
                <label htmlFor="lookup_email" className="block text-sm font-medium text-gray-700 mb-1">
                  Email del tutor
                </label>
                <input
                  id="lookup_email"
                  type="email"
                  value={lookupEmail}
                  onChange={(e) => setLookupEmail(e.target.value)}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="lookup_telefono" className="block text-sm font-medium text-gray-700 mb-1">
                  Teléfono del tutor
                </label>
                <input
                  id="lookup_telefono"
                  type="tel"
                  value={lookupTelefono}
                  onChange={(e) => setLookupTelefono(e.target.value)}
                  className={fieldClass}
                />
              </div>
              <button
                type="button"
                onClick={handleBuscarTutor}
                disabled={lookingUp}
                className="w-full rounded-md border border-orange-300 bg-white px-4 py-2 text-sm font-medium text-orange-700 hover:bg-orange-50 disabled:opacity-60"
              >
                {lookingUp ? 'Buscando…' : 'Buscar tutor'}
              </button>

              {tutorSeleccionado ? (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">
                  <p className="font-semibold">{tutorSeleccionado.nombre_completo}</p>
                  <p className="mt-1">{tutorSeleccionado.email}</p>
                  <p>{tutorSeleccionado.telefono}</p>
                  {mascotasTutor.length > 0 ? (
                    <div className="mt-3">
                      <p className="font-medium">Mascotas ya vinculadas</p>
                      <ul className="mt-1 list-disc space-y-1 pl-5">
                        {mascotasTutor.map((m) => (
                          <li key={m.id}>
                            <Link href={`/mascota/${m.id}`} className="underline">
                              {m.nombre_mascota}
                            </Link>
                            {m.especie ? ` · ${m.especie}` : ''}
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-2">Todavía no tiene otras mascotas registradas.</p>
                  )}
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label htmlFor="nombre_dueno" className="block text-sm font-medium text-gray-700 mb-1">
                  Nombre y apellido *
                </label>
                <input
                  id="nombre_dueno"
                  name="nombre_dueno"
                  type="text"
                  required
                  value={tutorForm.nombre_dueno}
                  onChange={handleTutorChange}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="email_tutor" className="mb-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
                  Email *
                  <HelpHint text="El primer ingreso al portal es con este email y el mismo email como contraseña. Después te pedimos crear una propia." label="Ayuda: Email" />
                </label>
                <input
                  id="email_tutor"
                  name="email_tutor"
                  type="email"
                  required
                  value={tutorForm.email_tutor}
                  onChange={handleTutorChange}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="telefono_contacto" className="block text-sm font-medium text-gray-700 mb-1">
                  Número de contacto *
                </label>
                <input
                  id="telefono_contacto"
                  name="telefono_contacto"
                  type="tel"
                  required
                  value={tutorForm.telefono_contacto}
                  onChange={handleTutorChange}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="telefono_secundario" className="block text-sm font-medium text-gray-700 mb-1">
                  Número de contacto secundario
                  <span className="ml-1 font-normal text-gray-500">(opcional)</span>
                </label>
                <input
                  id="telefono_secundario"
                  name="telefono_secundario"
                  type="tel"
                  value={tutorForm.telefono_secundario}
                  onChange={handleTutorChange}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="direccion" className="block text-sm font-medium text-gray-700 mb-1">
                  Dirección
                  <span className="ml-1 font-normal text-gray-500">(opcional)</span>
                </label>
                <input
                  id="direccion"
                  name="direccion"
                  type="text"
                  value={tutorForm.direccion}
                  onChange={handleTutorChange}
                  className={fieldClass}
                />
              </div>
            </div>
          )}

          {error ? (
            <p className="text-red-600 text-sm text-center" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="button"
            onClick={goToPetStep}
            className="w-full rounded-md bg-orange-600 px-4 py-3 font-semibold text-white hover:bg-orange-700"
          >
            Continuar con la mascota
          </button>
        </section>
      ) : (
        <section className="space-y-4">
          <div className="rounded-xl border border-orange-100 bg-orange-50 px-4 py-3 text-sm text-orange-950">
            <p className="font-medium">Tutor</p>
            <p className="mt-1">
              {tutorSeleccionado?.nombre_completo || tutorForm.nombre_dueno} ·{' '}
              {tutorSeleccionado?.email || tutorForm.email_tutor}
            </p>
            <button
              type="button"
              className="mt-2 text-sm font-medium text-orange-700 underline"
              onClick={() => {
                setError('');
                setStep(1);
              }}
            >
              Cambiar tutor
            </button>
          </div>

          <MascotaRegistroFields
            form={petForm}
            onChange={handlePetField}
            preview={preview}
            onPhoto={handlePhoto}
            fieldClass={fieldClass}
            fotoInputId="activar-foto"
            clinicas={clinicas}
          />

          <AceptacionLegal
            idPrefix="activar"
            terminos={aceptaTerminos}
            privacidad={aceptaPrivacidad}
            onTerminosChange={setAceptaTerminos}
            onPrivacidadChange={setAceptaPrivacidad}
          />

          {error ? (
            <p className="text-red-600 text-sm text-center" role="alert">
              {error}
            </p>
          ) : null}

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-md bg-orange-600 px-4 py-3 font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
          >
            {submitting ? 'Activando…' : 'Activar identificador'}
          </button>
        </section>
      )}
    </form>
  );
}

export default ActivarChapitaForm;
