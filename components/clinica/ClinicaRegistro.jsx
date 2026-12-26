"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import AceptacionLegal from "@/components/auth/AceptacionLegal";
import HelpHint from "@/components/shared/HelpHint";
import MapLocationPicker from "@/components/shared/MapLocationPicker";
import PasswordRulesHint from "@/components/auth/PasswordRulesHint";
import PasswordInput from "@/components/shared/PasswordInput";
import { MENSAJE_ACEPTACION_REQUERIDA } from "@/lib/legal";
import { getAuthSession, sessionEmail } from "@/lib/chapitas/authAguara";
import { validarPasswordNueva } from "@/lib/chapitas/authPassword";
import { confirmGuardar } from "@/lib/confirmAction";
import {
  IncompleteDot,
  incompleteGroupBoxClass,
  isBlankValue,
  withIncompleteFieldClass,
} from "@/components/clinica/ui";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import {
  coordsDesdeMapsUrl,
  reverseGeocodeCoords,
  searchDirecciones,
} from "@/lib/chapitas/clinicaCercania";
import { PLAZO_APROBACION_DIAS } from "@/lib/chapitas/clinicaRegistro";
import { nombresCatalogoServicios } from "@/lib/chapitas/clinicas";
import {
  ciudadesDeProvincia,
  provinciaPorDefecto,
  provinciasDisponibles,
} from "@/lib/chapitas/ubicacionesAr";

const fieldClass =
  "w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm placeholder:text-slate-400 outline-none transition focus:border-[#f37021] focus:ring-2 focus:ring-[#f37021]/20";

const emptyForm = {
  nombre: "",
  email: "",
  password: "",
  passwordConfirm: "",
  telefono: "",
  direccion: "",
  sin_local_comercial: false,
  zonas_cobertura: [],
  ciudad: "",
  provincia: provinciaPorDefecto(),
  maps_url: "",
  descripcion: "",
  servicios: [],
  servicio_otro: "",
  mostrar_otro_servicio: false,
  director_nombre: "",
  director_matricula: "",
  director_email: "",
};

export default function ClinicaRegistro({ embedded = false, google = false }) {
  const { register, isAuthenticated, authLoading, hydrateFromAuth } = useClinicAuth();
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [aceptaTerminos, setAceptaTerminos] = useState(false);
  const [aceptaPrivacidad, setAceptaPrivacidad] = useState(false);
  const registradoRef = useRef(false);

  const provincias = useMemo(() => provinciasDisponibles(), []);
  const ciudades = useMemo(() => ciudadesDeProvincia(form.provincia), [form.provincia]);
  const serviciosOpts = useMemo(() => nombresCatalogoServicios(), []);
  const [serviciosAbiertos, setServiciosAbiertos] = useState(false);

  // Next oculta la página al navegar en vez de desmontarla: las contraseñas se
  // vacían siempre; el resto del formulario, solo si el registro ya se envió.
  useLayoutEffect(() => {
    return () => {
      setForm((prev) => ({ ...prev, password: "", passwordConfirm: "" }));
      if (!registradoRef.current) return;
      registradoRef.current = false;
      setForm(emptyForm);
      setServiciosAbiertos(false);
      setAceptaTerminos(false);
      setAceptaPrivacidad(false);
      setError("");
    };
  }, []);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.replace("/clinica");
    }
  }, [authLoading, isAuthenticated, router]);

  // Si el mail ya se confirmó y la ficha existe, no volver a pedir el alta.
  useEffect(() => {
    if (authLoading || isAuthenticated) return;
    let cancelled = false;
    hydrateFromAuth()
      .then((row) => {
        if (!cancelled && row?.id) router.replace("/clinica");
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [authLoading, hydrateFromAuth, isAuthenticated, router]);

  useEffect(() => {
    if (!google) return;
    getAuthSession().then((session) => {
      const email = sessionEmail(session);
      setForm((prev) => ({ ...prev, email: email || prev.email }));
    });
  }, [google]);

  function updateField(key) {
    return (event) => {
      const value = event.target.value;
      setForm((prev) => {
        if (key === "provincia") {
          const nextCiudades = ciudadesDeProvincia(value);
          return {
            ...prev,
            provincia: value,
            ciudad: nextCiudades.includes(prev.ciudad) ? prev.ciudad : "",
            zonas_cobertura: (prev.zonas_cobertura || []).filter((z) =>
              nextCiudades.includes(z),
            ),
          };
        }
        return { ...prev, [key]: value };
      });
    };
  }

  function toggleZona(departamento) {
    setForm((prev) => {
      const current = prev.zonas_cobertura || [];
      const exists = current.includes(departamento);
      return {
        ...prev,
        zonas_cobertura: exists
          ? current.filter((z) => z !== departamento)
          : [...current, departamento],
      };
    });
  }

  function toggleServicio(nombre) {
    setForm((prev) => {
      const current = prev.servicios || [];
      const exists = current.includes(nombre);
      return {
        ...prev,
        servicios: exists
          ? current.filter((e) => e !== nombre)
          : [...current, nombre],
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    if (!google) {
      try {
        validarPasswordNueva(form.password, form.passwordConfirm, form.email);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Revisá la contraseña.");
        return;
      }
    }
    if (!aceptaTerminos || !aceptaPrivacidad) {
      setError(MENSAJE_ACEPTACION_REQUERIDA);
      return;
    }
    if (!(await confirmGuardar("el registro de la clínica"))) return;
    setSubmitting(true);
    registradoRef.current = true;
    try {
      const seleccion = [...(form.servicios || [])];
      const otra = String(form.servicio_otro || "").trim();
      if (form.mostrar_otro_servicio && otra) seleccion.push(otra);

      let payload = {
        nombre: form.nombre,
        email: form.email,
        password: form.password,
        passwordConfirm: form.passwordConfirm,
        google,
        telefono: form.telefono,
        direccion: form.direccion,
        sin_local_comercial: form.sin_local_comercial,
        zonas_cobertura: form.zonas_cobertura,
        ciudad: form.ciudad,
        provincia: form.provincia,
        maps_url: form.maps_url,
        descripcion: form.descripcion,
        especialidades: seleccion,
        director_nombre: form.director_nombre,
        director_matricula: form.director_matricula,
        director_email: form.director_email,
        aceptaLegal: aceptaTerminos && aceptaPrivacidad,
      };
      if (!payload.sin_local_comercial && !String(payload.ciudad || "").trim()) {
        const coords = coordsDesdeMapsUrl(payload.maps_url);
        if (coords) {
          const rev = await reverseGeocodeCoords(coords.lat, coords.lon);
          if (rev) {
            payload = {
              ...payload,
              direccion: payload.direccion || rev.direccion || rev.label,
              ciudad: rev.ciudad || payload.ciudad,
              provincia: rev.provincia || payload.provincia,
            };
          }
        } else if (String(payload.direccion || "").trim()) {
          const hits = await searchDirecciones(payload.direccion, {
            limit: 1,
            provincia: payload.provincia,
          });
          const hit = hits[0];
          if (hit) {
            payload = {
              ...payload,
              direccion: hit.direccion || payload.direccion,
              ciudad: hit.ciudad || payload.ciudad,
              provincia: hit.provincia || payload.provincia,
              maps_url: payload.maps_url || hit.maps_url || "",
            };
          }
        }
      }

      const result = await register(payload);
      if (result?.needsEmailConfirm) {
        router.replace("/login?rol=clinica&registered=1");
        return;
      }
      router.replace("/clinica");
    } catch (err) {
      registradoRef.current = false;
      setError(err instanceof Error ? err.message : "No se pudo registrar la clínica.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!authLoading && isAuthenticated) {
    return (
      <section className="mx-auto max-w-md px-4 py-16 text-center text-sm text-stone-500">
        Redirigiendo al panel…
      </section>
    );
  }

  const formBody = (
    <>
      <div
        className={`rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 ${
          embedded ? "mb-5" : "mt-5"
        }`}
      >
        <p className="font-semibold">Aprobación de Aguará</p>
        <p className="mt-1 leading-6">
          Después de registrarte, el perfil deberá ser aprobado por Aguará App en los siguientes{" "}
          {PLAZO_APROBACION_DIAS} días. Mientras tanto solo vas a poder completar la configuración
          de la clínica; con el alta tendrás acceso al panel completo.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className={
          embedded
            ? "space-y-4"
            : "mt-8 space-y-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
        }
      >
        <div>
          <label
            htmlFor="reg-nombre"
            className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
          >
            <IncompleteDot show={isBlankValue(form.nombre)} />
            Nombre de la clínica
          </label>
          <input
            id="reg-nombre"
            required
            minLength={2}
            value={form.nombre}
            onChange={updateField("nombre")}
            className={withIncompleteFieldClass(fieldClass, isBlankValue(form.nombre))}
          />
        </div>
        <div>
          <label
            htmlFor="reg-email"
            className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
          >
            <IncompleteDot show={isBlankValue(form.email)} />
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            readOnly={google}
            value={form.email}
            onChange={updateField("email")}
            className={withIncompleteFieldClass(fieldClass, isBlankValue(form.email))}
          />
        </div>
        {!google ? (
          <>
            <div>
              <label
                htmlFor="reg-password"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(form.password)} />
                Contraseña
                <HelpHint text="Después de confirmar el email, vas a entrar con esta contraseña." />
              </label>
              <PasswordInput
                id="reg-password"
                required
                autoComplete="new-password"
                value={form.password}
                onChange={updateField("password")}
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.password))}
              />
              <PasswordRulesHint password={form.password} email={form.email} />
            </div>
            <div>
              <label
                htmlFor="reg-password2"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(form.passwordConfirm)} />
                Repetí la contraseña
              </label>
              <PasswordInput
                id="reg-password2"
                required
                autoComplete="new-password"
                value={form.passwordConfirm}
                onChange={updateField("passwordConfirm")}
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.passwordConfirm))}
              />
            </div>
          </>
        ) : null}
        <div>
          <label
            htmlFor="reg-telefono"
            className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
          >
            <IncompleteDot show={isBlankValue(form.telefono)} />
            Teléfono
          </label>
          <input
            id="reg-telefono"
            required
            minLength={6}
            value={form.telefono}
            onChange={updateField("telefono")}
            className={withIncompleteFieldClass(fieldClass, isBlankValue(form.telefono))}
          />
        </div>
        <div>
          <label className="flex items-start gap-2 text-sm text-stone-800">
            <input
              type="checkbox"
              className="mt-1"
              checked={form.sin_local_comercial}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  sin_local_comercial: e.target.checked,
                  direccion: e.target.checked ? "" : prev.direccion,
                  zonas_cobertura: e.target.checked
                    ? prev.ciudad
                      ? [prev.ciudad]
                      : prev.zonas_cobertura || []
                    : [],
                  ciudad: e.target.checked ? "" : prev.ciudad,
                }))
              }
            />
            <span className="inline-flex items-center gap-1.5">
              <span className="font-medium">Sin local comercial</span>
              <HelpHint text="Para servicio a domicilio. No se pide dirección; los departamentos son las zonas de cobertura." />
            </span>
          </label>
        </div>
        {form.sin_local_comercial ? (
          <>
            <div>
              <label
                htmlFor="reg-provincia"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(form.provincia)} />
                Provincia
              </label>
              <OptionCombobox
                id="reg-provincia"
                required
                value={form.provincia}
                onChange={updateField("provincia")}
                className={withIncompleteFieldClass(fieldClass, isBlankValue(form.provincia))}
              >
                {provincias.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </OptionCombobox>
            </div>
            <div>
              <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800">
                <IncompleteDot show={isBlankValue(form.zonas_cobertura)} />
                Zonas de cobertura
                <HelpHint text="Marcá los departamentos donde ofrecés atención a domicilio." />
              </p>
              <div
                className={`grid max-h-56 gap-2 overflow-y-auto p-3 sm:grid-cols-2 ${
                  isBlankValue(form.zonas_cobertura)
                    ? incompleteGroupBoxClass
                    : "rounded-xl border border-stone-200 bg-stone-50"
                }`}
              >
                {ciudades.map((departamento) => {
                  const checked = (form.zonas_cobertura || []).includes(departamento);
                  return (
                    <label
                      key={departamento}
                      className="flex items-center gap-2 text-sm text-stone-800"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleZona(departamento)}
                      />
                      {departamento}
                    </label>
                  );
                })}
              </div>
              {!form.zonas_cobertura?.length ? (
                <p className="mt-1.5 text-xs text-amber-800">Elegí al menos un departamento.</p>
              ) : null}
            </div>
          </>
        ) : (
          <MapLocationPicker
            id="reg-maps"
            required
            address={form.direccion}
            mapsUrl={form.maps_url}
            provinciaHint={form.provincia}
            fieldClass={fieldClass}
            onMapsUrlChange={(maps_url) => setForm((prev) => ({ ...prev, maps_url }))}
            onAddressChange={(patch) => {
              setForm((prev) => {
                const next = { ...prev };
                if (patch.address != null) next.direccion = patch.address;
                else if (patch.direccion != null) next.direccion = patch.direccion;
                if (patch.maps_url != null) next.maps_url = patch.maps_url;
                if (patch.provincia && provincias.includes(patch.provincia)) {
                  next.provincia = patch.provincia;
                }
                if (patch.ciudad) next.ciudad = patch.ciudad;
                return next;
              });
            }}
          />
        )}
        <div>
          <label
            htmlFor="reg-descripcion"
            className="mb-1 block text-sm font-medium text-stone-800"
          >
            Descripción (opcional)
          </label>
          <textarea
            id="reg-descripcion"
            rows={3}
            value={form.descripcion}
            onChange={updateField("descripcion")}
            className={fieldClass}
          />
        </div>

        <div className="relative">
          <p className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800">
            Servicios que ofrecen (opcional)
            <HelpHint text="Se activan en la agenda. Si no marcás ninguno, quedan los servicios básicos por defecto (consulta, vacunación, urgencias)." />
          </p>
          <button
            type="button"
            id="reg-servicios"
            aria-expanded={serviciosAbiertos}
            onClick={() => setServiciosAbiertos((v) => !v)}
            className={`${fieldClass} flex items-center justify-between text-left`}
          >
            <span className="truncate text-slate-700">
              {(() => {
                const parts = [...(form.servicios || [])];
                const otra = String(form.servicio_otro || "").trim();
                if (form.mostrar_otro_servicio && otra) parts.push(otra);
                return parts.length ? parts.join(", ") : "Seleccioná servicios…";
              })()}
            </span>
            <span className="ml-2 shrink-0 text-stone-400" aria-hidden>
              {serviciosAbiertos ? "▴" : "▾"}
            </span>
          </button>
          {serviciosAbiertos ? (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              {serviciosOpts.map((nombre) => {
                const checked = (form.servicios || []).includes(nombre);
                return (
                  <label
                    key={nombre}
                    className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-stone-800 hover:bg-stone-50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleServicio(nombre)}
                    />
                    {nombre}
                  </label>
                );
              })}
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border-t border-stone-100 px-2 py-1.5 text-sm text-stone-800 hover:bg-stone-50">
                <input
                  type="checkbox"
                  checked={form.mostrar_otro_servicio}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      mostrar_otro_servicio: on,
                      servicio_otro: on ? prev.servicio_otro : "",
                    }));
                  }}
                />
                Otro (agregar)…
              </label>
            </div>
          ) : null}
          {form.mostrar_otro_servicio ? (
            <input
              className={`${fieldClass} mt-2`}
              value={form.servicio_otro}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  servicio_otro: e.target.value,
                }))
              }
              placeholder="Escribí el servicio"
              aria-label="Nuevo servicio"
            />
          ) : null}
        </div>

        <div className="border-t border-stone-100 pt-4">
          <div className="flex items-center gap-1.5">
            <h2 className="text-sm font-semibold text-aguara-ink">Director técnico</h2>
            <HelpHint text="Obligatorio. Debe ser un veterinario matriculado; queda asociado al perfil de la clínica." />
          </div>
          <div className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="reg-dir-nombre"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(form.director_nombre)} />
                Nombre y apellido
              </label>
              <input
                id="reg-dir-nombre"
                required
                minLength={2}
                value={form.director_nombre}
                onChange={updateField("director_nombre")}
                className={withIncompleteFieldClass(
                  fieldClass,
                  isBlankValue(form.director_nombre),
                )}
                placeholder="Ej.: Dra. María López"
              />
            </div>
            <div>
              <label
                htmlFor="reg-dir-matricula"
                className="mb-1 flex items-center gap-1.5 text-sm font-medium text-stone-800"
              >
                <IncompleteDot show={isBlankValue(form.director_matricula)} />
                Matrícula profesional
              </label>
              <input
                id="reg-dir-matricula"
                required
                minLength={2}
                value={form.director_matricula}
                onChange={updateField("director_matricula")}
                className={withIncompleteFieldClass(
                  fieldClass,
                  isBlankValue(form.director_matricula),
                )}
                placeholder="Ej.: MP 12345"
              />
            </div>
            <div>
              <label
                htmlFor="reg-dir-email"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Email del director (opcional)
              </label>
              <input
                id="reg-dir-email"
                type="email"
                value={form.director_email}
                onChange={updateField("director_email")}
                className={fieldClass}
                placeholder="Si queda vacío, se usa el email de la clínica"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-stone-100 pt-4">
          <AceptacionLegal
            idPrefix="reg-clinica"
            audience="clinica"
            terminos={aceptaTerminos}
            privacidad={aceptaPrivacidad}
            onTerminosChange={setAceptaTerminos}
            onPrivacidadChange={setAceptaPrivacidad}
          />
        </div>

        {error ? (
          <p className="text-sm text-red-700" role="alert">
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={submitting}
          className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#f37021] px-4 text-sm font-medium text-white shadow-sm transition hover:bg-[#d85a12] disabled:opacity-50"
        >
          {submitting ? "Registrando…" : "Solicitar alta"}
        </button>
      </form>
    </>
  );

  if (embedded) return formBody;

  return (
    <section className="mx-auto w-full max-w-lg px-4 py-12">
      <p className="text-center text-sm font-medium text-aguara-orange">Clínicas</p>
      <div className="mt-2 flex items-center justify-center gap-1.5">
        <h1 className="text-center text-2xl font-semibold tracking-tight text-aguara-ink">
          Registrar clínica
        </h1>
        <HelpHint text="Solo veterinarios matriculados pueden crear una cuenta. Debés designar un director técnico al crear el perfil." />
      </div>

      {formBody}

      <p className="mt-6 text-center text-sm text-stone-500">
        ¿Ya tenés cuenta?{" "}
        <Link
          href="/login?rol=clinica"
          className="font-medium text-aguara-orange hover:text-aguara-orange-deep"
        >
          Iniciar sesión
        </Link>
      </p>
      <p className="mt-3 text-center">
        <Link href="/" className="text-sm text-stone-500 underline hover:text-aguara-ink">
          Volver al inicio
        </Link>
      </p>
    </section>
  );
}
