import { supabase } from "@/lib/chapitas/supabaseClient";

const FALTA_ESQUEMA =
  "Falta la configuración de visibilidad. Ejecutá supabase/chapitas/97_visibilidad_ficha_publica.sql en Supabase.";

/** Los valores por defecto se repiten en 97_visibilidad_ficha_publica.sql. */
export const OPCIONES_VISIBILIDAD = [
  { key: "nombre_tutor", label: "Tu nombre", porDefecto: true, campos: ["nombre_dueno"] },
  {
    key: "telefono",
    label: "Teléfono principal y WhatsApp",
    porDefecto: true,
    campos: ["telefono_contacto"],
  },
  {
    key: "telefono_secundario",
    label: "Teléfono secundario",
    porDefecto: true,
    campos: ["telefono_secundario"],
  },
  { key: "email", label: "Email", porDefecto: false, campos: ["email_tutor"] },
  { key: "chip", label: "Número de chip", porDefecto: true, campos: ["nro_chip"] },
  { key: "enfermedad", label: "Enfermedades", porDefecto: false, campos: ["enfermedad"] },
  { key: "medicacion", label: "Medicación", porDefecto: false, campos: ["medicacion"] },
  {
    key: "otros_datos",
    label: "Otros datos y observaciones médicas",
    porDefecto: false,
    campos: ["datos_adicionales", "observaciones_medicas"],
  },
];

export function leerVisibilidad(valor) {
  return Object.fromEntries(
    OPCIONES_VISIBILIDAD.map(({ key, porDefecto }) => [
      key,
      typeof valor?.[key] === "boolean" ? valor[key] : porDefecto,
    ]),
  );
}

export function aplicarVisibilidadPublica(mascota) {
  if (!mascota) return mascota;
  const visible = leerVisibilidad(mascota.visibilidad_publica);
  const out = { ...mascota };
  for (const { key, campos } of OPCIONES_VISIBILIDAD) {
    if (!visible[key]) for (const campo of campos) out[campo] = null;
  }
  return out;
}

export async function obtenerFichaPublica(ids) {
  let { data, error } = await supabase.rpc("ficha_publica_mascota", { p_ids: ids });

  // Sin la migración 97 la ficha de rescate tiene que seguir abriendo, con los valores por defecto.
  if (error && /ficha_publica_mascota|schema cache|does not exist/i.test(error.message || "")) {
    const legacy = await supabase.from("mascotas").select("*").in("id", ids);
    data = legacy.data?.[0] ?? null;
    error = legacy.error;
  }

  return { data: aplicarVisibilidadPublica(data), error };
}

export async function cargarVisibilidad(mascotaId) {
  const { data, error } = await supabase
    .from("mascotas")
    .select("visibilidad_publica")
    .eq("id", mascotaId)
    .single();
  if (error) {
    if (/visibilidad_publica/i.test(error.message || "")) throw new Error(FALTA_ESQUEMA);
    throw new Error("No se pudo cargar la visibilidad de la ficha.");
  }
  return {
    visibilidad: leerVisibilidad(data.visibilidad_publica),
    /** false = el tutor todavía no guardó nada y rigen los valores por defecto. */
    configurada: data.visibilidad_publica != null,
  };
}

export async function guardarVisibilidad(mascotaId, visibilidad) {
  const { error } = await supabase
    .from("mascotas")
    .update({ visibilidad_publica: leerVisibilidad(visibilidad) })
    .eq("id", mascotaId)
    .select("id")
    .single();
  if (error) {
    if (/visibilidad_publica/i.test(error.message || "")) throw new Error(FALTA_ESQUEMA);
    throw new Error("No se pudo guardar. Intentá de nuevo.");
  }
}
