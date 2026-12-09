"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

import MapLocationPicker from "@/components/shared/MapLocationPicker";
import { useClinicAuth } from "@/context/ClinicAuthContext";
import {
  coordsDesdeMapsUrl,
  reverseGeocodeCoords,
  searchDirecciones,
} from "@/lib/chapitas/clinicaCercania";
import { PLAZO_APROBACION_DIAS } from "@/lib/chapitas/clinicaRegistro";
import {
  ESPECIALIDADES_VET,
  opcionesEspecialidad,
} from "@/lib/chapitas/especialidadesVet";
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
  telefono: "",
  direccion: "",
  sin_local_comercial: false,
  zonas_cobertura: [],
  ciudad: "",
  provincia: provinciaPorDefecto(),
  maps_url: "",
  descripcion: "",
  especialidades: [],
  especialidad_otra: "",
  mostrar_otra_especialidad: false,
  director_nombre: "",
  director_matricula: "",
  director_email: "",
};

export default function ClinicaRegistro({ embedded = false }) {
  const { register, isAuthenticated, authLoading } = useClinicAuth();
  const router = useRouter();
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const provincias = useMemo(() => provinciasDisponibles(), []);
  const ciudades = useMemo(() => ciudadesDeProvincia(form.provincia), [form.provincia]);
  const especialidadesOpts = useMemo(() => opcionesEspecialidad(), []);
  const [espAbiertas, setEspAbiertas] = useState(false);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      router.replace("/clinica");
    }
  }, [authLoading, isAuthenticated, router]);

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

  function toggleEspecialidad(esp) {
    setForm((prev) => {
      const current = prev.especialidades || [];
      const exists = current.includes(esp);
      return {
        ...prev,
        especialidades: exists
          ? current.filter((e) => e !== esp)
          : [...current, esp],
      };
    });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const seleccion = [...(form.especialidades || [])];
      const otra = String(form.especialidad_otra || "").trim();
      if (form.mostrar_otra_especialidad && otra) seleccion.push(otra);

      let payload = { ...form, especialidades: seleccion };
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

      await register(payload);
      router.replace("/clinica");
    } catch (err) {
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
          <label htmlFor="reg-nombre" className="mb-1 block text-sm font-medium text-stone-800">
            Nombre de la clínica
          </label>
          <input
            id="reg-nombre"
            required
            minLength={2}
            value={form.nombre}
            onChange={updateField("nombre")}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="reg-email" className="mb-1 block text-sm font-medium text-stone-800">
            Email
          </label>
          <input
            id="reg-email"
            type="email"
            required
            autoComplete="email"
            value={form.email}
            onChange={updateField("email")}
            className={fieldClass}
          />
        </div>
        <div>
          <label htmlFor="reg-password" className="mb-1 block text-sm font-medium text-stone-800">
            Contraseña
          </label>
          <input
            id="reg-password"
            type="password"
            required
            autoComplete="new-password"
            value={form.password}
            onChange={updateField("password")}
            className={fieldClass}
          />
          <p className="mt-1.5 text-xs text-stone-500">Temporal: repetí el email como contraseña.</p>
        </div>
        <div>
          <label htmlFor="reg-telefono" className="mb-1 block text-sm font-medium text-stone-800">
            Teléfono
          </label>
          <input
            id="reg-telefono"
            required
            minLength={6}
            value={form.telefono}
            onChange={updateField("telefono")}
            className={fieldClass}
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
            <span>
              <span className="font-medium">Sin local comercial</span>
              <span className="mt-0.5 block text-xs text-stone-500">
                Para servicio a domicilio. No se pide dirección; los departamentos son las zonas
                de cobertura.
              </span>
            </span>
          </label>
        </div>
        {form.sin_local_comercial ? (
          <>
            <div>
              <label
                htmlFor="reg-provincia"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Provincia
              </label>
              <select
                id="reg-provincia"
                required
                value={form.provincia}
                onChange={updateField("provincia")}
                className={fieldClass}
              >
                {provincias.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-stone-800">Zonas de cobertura</p>
              <p className="mb-2 text-xs text-stone-500">
                Marcá los departamentos donde ofrecés atención a domicilio.
              </p>
              <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-stone-200 bg-stone-50 p-3 sm:grid-cols-2">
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
          <p className="mb-1 text-sm font-medium text-stone-800">
            Especialidades (opcional)
          </p>
          <p className="mb-2 text-xs text-stone-500">
            Qué ofrece la clínica. Podés marcar más de una.
          </p>
          <button
            type="button"
            id="reg-especialidades"
            aria-expanded={espAbiertas}
            onClick={() => setEspAbiertas((v) => !v)}
            className={`${fieldClass} flex items-center justify-between text-left`}
          >
            <span className="truncate text-slate-700">
              {(() => {
                const parts = [...(form.especialidades || [])];
                const otra = String(form.especialidad_otra || "").trim();
                if (form.mostrar_otra_especialidad && otra) parts.push(otra);
                return parts.length ? parts.join(", ") : "Seleccioná especialidades…";
              })()}
            </span>
            <span className="ml-2 shrink-0 text-stone-400" aria-hidden>
              {espAbiertas ? "▴" : "▾"}
            </span>
          </button>
          {espAbiertas ? (
            <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-xl border border-stone-200 bg-white p-2 shadow-lg">
              {(especialidadesOpts.length ? especialidadesOpts : ESPECIALIDADES_VET).map(
                (esp) => {
                  const checked = (form.especialidades || []).includes(esp);
                  return (
                    <label
                      key={esp}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-stone-800 hover:bg-stone-50"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleEspecialidad(esp)}
                      />
                      {esp}
                    </label>
                  );
                },
              )}
              <label className="mt-1 flex cursor-pointer items-center gap-2 rounded-lg border-t border-stone-100 px-2 py-1.5 text-sm text-stone-800 hover:bg-stone-50">
                <input
                  type="checkbox"
                  checked={form.mostrar_otra_especialidad}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setForm((prev) => ({
                      ...prev,
                      mostrar_otra_especialidad: on,
                      especialidad_otra: on ? prev.especialidad_otra : "",
                    }));
                  }}
                />
                Otra (agregar)…
              </label>
            </div>
          ) : null}
          {form.mostrar_otra_especialidad ? (
            <input
              className={`${fieldClass} mt-2`}
              value={form.especialidad_otra}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  especialidad_otra: e.target.value,
                }))
              }
              placeholder="Escribí la especialidad"
              aria-label="Nueva especialidad"
            />
          ) : null}
        </div>

        <div className="border-t border-stone-100 pt-4">
          <h2 className="text-sm font-semibold text-aguara-ink">Director técnico</h2>
          <p className="mt-1 text-xs leading-5 text-stone-500">
            Obligatorio. Debe ser un veterinario matriculado; queda asociado al perfil de la
            clínica.
          </p>
          <div className="mt-3 space-y-4">
            <div>
              <label
                htmlFor="reg-dir-nombre"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Nombre y apellido
              </label>
              <input
                id="reg-dir-nombre"
                required
                minLength={2}
                value={form.director_nombre}
                onChange={updateField("director_nombre")}
                className={fieldClass}
                placeholder="Ej.: Dra. María López"
              />
            </div>
            <div>
              <label
                htmlFor="reg-dir-matricula"
                className="mb-1 block text-sm font-medium text-stone-800"
              >
                Matrícula profesional
              </label>
              <input
                id="reg-dir-matricula"
                required
                minLength={2}
                value={form.director_matricula}
                onChange={updateField("director_matricula")}
                className={fieldClass}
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
      <h1 className="mt-2 text-center text-2xl font-semibold tracking-tight text-aguara-ink">
        Registrar clínica
      </h1>
      <p className="mt-2 text-center text-sm leading-6 text-stone-600">
        Solo veterinarios matriculados pueden crear una cuenta. Debés designar un director
        técnico al crear el perfil.
      </p>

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
