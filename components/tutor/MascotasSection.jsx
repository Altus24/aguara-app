"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";

import { IconTrash } from "@/components/panel/icons";
import { PanelModal, PanelPageHeader } from "@/components/panel/ui";
import MascotaRegistroFields, {
  EMPTY_PET_FORM,
  validateMascotaRegistroForm,
} from "@/components/mascotas/MascotaRegistroFields";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import {
  cardClass,
  fieldClass,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import { confirmEliminar, confirmGuardar } from "@/lib/confirmAction";
import {
  MASCOTA_PHOTO_TYPES,
  chapitaDisponibleParaActivar,
  crearMascotaSinChapita,
  eliminarMascotaTutor,
  prepareMascotaPhotoFile,
  vincularChapitaAMascotaDigital,
} from "@/lib/chapitas/mascotasTutor";
import { listarClinicas, listarMascotasTutorCompletas } from "@/lib/chapitas/tutorPortal";

const TutorMascotaPerfil = dynamic(() => import("@/components/tutor/TutorMascotaPerfil"), {
  loading: () => <p className="text-sm text-stone-500">Cargando ficha…</p>,
});

const PHOTO_TYPES = MASCOTA_PHOTO_TYPES;

export default function MascotasSection({
  tutor,
  initialPerfilId = null,
  onInitialPerfilConsumed,
  listResetTick = 0,
}) {
  const [mascotas, setMascotas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mode, setMode] = useState(null); // 'crear' | 'vincular' | null
  const [perfilId, setPerfilId] = useState(null);
  const [petForm, setPetForm] = useState(EMPTY_PET_FORM);
  const [foto, setFoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const previewRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [chapitaCodigo, setChapitaCodigo] = useState("");
  const [mascotaDigitalId, setMascotaDigitalId] = useState("");
  const [message, setMessage] = useState("");
  const [clinicas, setClinicas] = useState([]);
  const [deletingId, setDeletingId] = useState("");

  usePanelNestedView(
    Boolean(mode || perfilId),
    () => {
      if (perfilId) {
        setPerfilId(null);
        return true;
      }
      if (!mode) return false;
      setMode(null);
      return true;
    },
    { chromeBack: false },
  );

  // Solo responde a cambios de tick (entrada al tab / atrás). No incluir perfilId/mode
  // en deps: si no, al abrir una ficha el efecto la cierra de inmediato.
  useEffect(() => {
    if (!listResetTick) return;
    setPerfilId(null);
    setMode(null);
  }, [listResetTick]);

  // Va después del reset: al entrar con foco ("Ver ficha"), la ficha pedida gana.
  useEffect(() => {
    if (!initialPerfilId) return;
    setPerfilId(initialPerfilId);
    onInitialPerfilConsumed?.();
  }, [initialPerfilId, onInitialPerfilConsumed]);

  const digitales = mascotas.filter((m) => m.sin_chapita);

  async function reload() {
    setLoading(true);
    setError("");
    try {
      const data = await listarMascotasTutorCompletas(tutor.id, tutor.email, {
        includeClinicos: false,
      });
      setMascotas(data.mascotas);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const [data, clinicasRows] = await Promise.all([
          listarMascotasTutorCompletas(tutor.id, tutor.email, {
            includeClinicos: false,
          }),
          listarClinicas().catch(() => []),
        ]);
        if (!cancelled) {
          setMascotas(data.mascotas);
          setClinicas(clinicasRows || []);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudieron cargar las mascotas.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [tutor.id, tutor.email]);

  useEffect(() => {
    return () => {
      if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    };
  }, []);

  function resetForms() {
    setPetForm(EMPTY_PET_FORM);
    setFoto(null);
    if (previewRef.current) URL.revokeObjectURL(previewRef.current);
    previewRef.current = null;
    setPreview(null);
    setChapitaCodigo("");
    setMascotaDigitalId("");
    setMessage("");
    setError("");
  }

  async function handlePhoto(event) {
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

  async function handleCrear(event) {
    event.preventDefault();
    event.stopPropagation();
    const invalid = validateMascotaRegistroForm(petForm);
    if (invalid) {
      setError(invalid);
      return;
    }
    if (!(await confirmGuardar(`la mascota “${petForm.nombre_mascota.trim()}”`))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      await crearMascotaSinChapita(tutor, petForm, { foto });
      setMessage("Mascota creada. Cuando tengas el identificador, podés vincularlo.");
      resetForms();
      setMode(null);
      // Lista en segundo plano: no alargar el spinner de guardado.
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo crear la mascota.");
    } finally {
      setSaving(false);
    }
  }

  async function handleVincular(event) {
    event.preventDefault();
    event.stopPropagation();
    if (!mascotaDigitalId) {
      setError("Elegí la mascota a la que querés vincular el identificador.");
      return;
    }
    if (!(await confirmGuardar("el vínculo del identificador a la mascota"))) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const check = await chapitaDisponibleParaActivar(chapitaCodigo);
      if (!check.ok) throw new Error(check.message);
      const result = await vincularChapitaAMascotaDigital({
        tutorId: tutor.id,
        mascotaDigitalId,
        chapitaCodigo: check.id,
      });
      setMessage(`Identificador ${result.chapita_id || check.id} vinculado.`);
      resetForms();
      setMode(null);
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo vincular el identificador.");
    } finally {
      setSaving(false);
    }
  }

  async function handleEliminar(mascota) {
    if (!mascota?.chapita_id || mascota.acceso_compartido) return;
    const nombre = mascota.nombre || "esta mascota";
    if (
      !(await confirmEliminar(
        `la mascota “${nombre}” y actualizar las clínicas donde está cargada`,
      ))
    ) {
      return;
    }
    setDeletingId(mascota.chapita_id);
    setError("");
    setMessage("");
    try {
      await eliminarMascotaTutor(tutor, mascota.chapita_id);
      setMascotas((prev) => prev.filter((item) => item.chapita_id !== mascota.chapita_id));
      if (perfilId === mascota.chapita_id) setPerfilId(null);
      setMessage(`Mascota “${nombre}” eliminada.`);
      void reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la mascota.");
    } finally {
      setDeletingId("");
    }
  }

  if (perfilId) {
    return (
      <TutorMascotaPerfil
        chapitaId={perfilId}
        embedded
        onBack={() => {
          setPerfilId(null);
          void reload();
        }}
        onDeleted={() => {
          setPerfilId(null);
          setMessage("Mascota eliminada.");
          void reload();
        }}
        onChapitaIdChange={(id) => setPerfilId(id)}
      />
    );
  }

  return (
    <div className="space-y-5">
      <PanelPageHeader
        title="Mis mascotas"
        subtitle="Creá el perfil sin identificador y vinculalo después con el código del QR"
        action={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap">
            <button
              type="button"
              className={`${primaryBtnClass} w-full sm:w-auto`}
              onClick={() => {
                resetForms();
                setMode("crear");
              }}
            >
              Agregar mascota
            </button>
            <button
              type="button"
              className={`${secondaryBtnClass} w-full sm:w-auto`}
              onClick={() => {
                resetForms();
                setMode("vincular");
                const first = digitales[0]?.chapita_id || "";
                setMascotaDigitalId(first);
              }}
            >
              Vincular identificador
            </button>
          </div>
        }
      />

      {error && mode !== "crear" && mode !== "vincular" ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}
      {message ? <p className="text-sm text-emerald-700">{message}</p> : null}

      <PanelModal
        open={mode === "crear"}
        size="lg"
        title="Nueva mascota"
        onClose={() => {
          if (!saving) setMode(null);
        }}
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={saving}
              onClick={() => setMode(null)}
            >
              Cancelar
            </button>
            <button type="submit" form="tutor-crear-mascota" disabled={saving} className={primaryBtnClass}>
              {saving ? "Guardando…" : "Crear mascota"}
            </button>
          </>
        }
      >
        <form id="tutor-crear-mascota" onSubmit={handleCrear} className="space-y-4">
          <p className="text-sm text-stone-500">
            Creá el perfil sin identificador. Después podés vincular el QR.
          </p>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          <MascotaRegistroFields
            form={petForm}
            onChange={(name, value) => setPetForm((f) => ({ ...f, [name]: value }))}
            preview={preview}
            onPhoto={handlePhoto}
            fieldClass={fieldClass}
            fotoInputId="tutor-foto"
            showTitle={false}
            clinicas={clinicas}
          />
        </form>
      </PanelModal>

      <PanelModal
        open={mode === "vincular"}
        size="md"
        title="Vincular identificador QR"
        onClose={() => {
          if (!saving) setMode(null);
        }}
        footer={
          <>
            <button
              type="button"
              className={secondaryBtnClass}
              disabled={saving}
              onClick={() => setMode(null)}
            >
              Cancelar
            </button>
            {digitales.length > 0 ? (
              <button
                type="submit"
                form="tutor-vincular-chapita"
                disabled={saving}
                className={primaryBtnClass}
              >
                {saving ? "Vinculando…" : "Vincular identificador"}
              </button>
            ) : null}
          </>
        }
      >
        <form id="tutor-vincular-chapita" onSubmit={handleVincular} className="space-y-4">
          <p className="text-sm text-stone-500">
            Ingresá el código impreso en el identificador (ej. T2-015 o el de 8 caracteres).
          </p>
          {error ? (
            <p className="text-sm text-red-700" role="alert">
              {error}
            </p>
          ) : null}
          {digitales.length === 0 ? (
            <p className="text-sm text-amber-800">
              No tenés mascotas sin identificador. Primero creá una con “Agregar mascota”.
            </p>
          ) : (
            <>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-stone-700">
                  Mascota sin identificador
                </span>
                <OptionCombobox
                  required
                  className={fieldClass}
                  value={mascotaDigitalId}
                  onChange={(e) => setMascotaDigitalId(e.target.value)}
                >
                  <option value="">Seleccionar…</option>
                  {digitales.map((m) => (
                    <option key={m.chapita_id} value={m.chapita_id}>
                      {m.nombre} · {m.especie}
                    </option>
                  ))}
                </OptionCombobox>
              </label>
              <label className="block text-sm">
                <span className="mb-1 block font-medium text-stone-700">
                  Código del identificador
                </span>
                <input
                  required
                  placeholder="Ej: T2-015"
                  className={fieldClass}
                  value={chapitaCodigo}
                  onChange={(e) => setChapitaCodigo(e.target.value)}
                />
              </label>
            </>
          )}
        </form>
      </PanelModal>

      {loading ? (
        <p className="text-sm text-stone-500">Cargando…</p>
      ) : mascotas.length === 0 ? (
        <p className="text-sm text-stone-600">
          Todavía no tenés mascotas. Creá una sin identificador o activá un QR.
        </p>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
          {mascotas.map((m) => {
            const canOpen = Boolean(m.chapita_id);
            const canDelete = Boolean(m.chapita_id) && !m.acceso_compartido;
            const content = (
              <>
                {m.foto_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={m.foto_url}
                    alt=""
                    className="size-14 shrink-0 rounded-xl object-cover sm:size-16 sm:rounded-2xl"
                  />
                ) : (
                  <span className="grid size-14 shrink-0 place-items-center rounded-xl bg-aguara-cream text-xl font-semibold text-aguara-orange sm:size-16 sm:rounded-2xl">
                    {m.nombre?.charAt(0)?.toUpperCase() || "·"}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-semibold text-aguara-ink">
                    <span className="truncate">{m.nombre}</span>
                    {m.fallecido ? (
                      <span className="rounded-full bg-stone-200 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                        fallecido/a
                      </span>
                    ) : null}
                    {m.perdida ? (
                      <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800">
                        perdida
                      </span>
                    ) : null}
                    {m.sin_chapita ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-900">
                        sin identificador
                      </span>
                    ) : m.chapita_id ? (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
                        identificador
                      </span>
                    ) : m.origen === "clinico" ? (
                      <span className="rounded-full bg-stone-100 px-2 py-0.5 text-[11px] font-medium text-stone-700">
                        clínica
                      </span>
                    ) : null}
                  </span>
                  <span className="mt-1 block truncate text-sm text-stone-600">
                    {m.especie}
                    {m.raza ? ` · ${m.raza}` : ""}
                  </span>
                  <span className="mt-1 block truncate text-sm text-stone-500">
                    {m.nro_sistema ? `${m.nro_sistema} · ` : ""}
                    {m.edad || "Edad sin cargar"}
                    {m.sin_chapita
                      ? " · Sin QR todavía"
                      : m.chapita_id
                        ? ` · Identificador ${m.chapita_id}`
                        : ""}
                  </span>
                </span>
              </>
            );

            return (
              <li key={m.key} className="relative min-w-0">
                {canOpen ? (
                  <button
                    type="button"
                    onClick={() => setPerfilId(m.chapita_id)}
                    className={`flex h-full w-full items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 text-left transition hover:border-aguara-orange/40 hover:bg-aguara-cream/30 sm:gap-4 ${
                      canDelete ? "pr-12" : ""
                    }`}
                  >
                    {content}
                  </button>
                ) : (
                  <div className="flex h-full items-center gap-3 rounded-xl border border-stone-200 bg-white p-3 sm:gap-4">
                    {content}
                  </div>
                )}
                {canDelete ? (
                  <button
                    type="button"
                    className="absolute right-2 top-2 inline-flex size-8 items-center justify-center rounded-lg text-stone-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-60"
                    title="Eliminar mascota"
                    aria-label={`Eliminar ${m.nombre || "mascota"}`}
                    disabled={Boolean(deletingId)}
                    onClick={() => void handleEliminar(m)}
                  >
                    <IconTrash className="h-4 w-4" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
