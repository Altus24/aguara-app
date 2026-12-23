"use client";

/**
 * Ficha del tutor compartida entre el panel de clínica (FichaCliente) y el
 * portal del tutor (PerfilSection). Cada lado aporta sus datos, acciones y la
 * tercera columna; lo interno de la clínica no se define acá.
 */

import ArchivoConsultaDownloadButton from "@/components/hc/ArchivoConsultaDownloadButton";
import { archivosConsultaPorTipo } from "@/components/hc/ConsultaHistorialUi";
import {
  IconCalendar,
  IconCard,
  IconCheck,
  IconChevronRight,
  IconClock,
  IconDownload,
  IconEye,
  IconMail,
  IconMapPin,
  IconPaw,
  IconPhone,
  IconPlus,
  IconTrash,
} from "@/components/panel/icons";
import { formatDate } from "@/components/clinica/ui";
import { calcEdad } from "@/lib/chapitas/tutorPortal";

export const fichaBtnPrimario =
  "inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#f37021] px-3 text-xs font-semibold text-white transition hover:bg-[#d95f16]";

export const fichaBtnSecundario =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50";

const TONOS = {
  verde: {
    card: "border-emerald-200 bg-emerald-50",
    columna: "border-emerald-200 bg-emerald-50/70",
    texto: "text-emerald-800",
    icono: "text-emerald-600",
    pill: "bg-emerald-100 text-emerald-700",
  },
  azul: {
    card: "border-sky-200 bg-sky-50",
    columna: "border-sky-200 bg-sky-50/70",
    texto: "text-sky-800",
    icono: "text-sky-600",
    pill: "bg-sky-100 text-sky-700",
  },
  naranja: {
    card: "border-orange-200 bg-orange-50",
    columna: "border-orange-200 bg-orange-50/60",
    texto: "text-orange-800",
    icono: "text-orange-600",
    pill: "bg-orange-100 text-orange-700",
  },
  violeta: {
    card: "border-violet-200 bg-violet-50",
    columna: "border-violet-200 bg-violet-50/70",
    texto: "text-violet-800",
    icono: "text-violet-600",
    pill: "bg-violet-100 text-violet-700",
  },
};

const chipContacto =
  "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium";

const accionHistorialBtn =
  "grid size-7 place-items-center rounded-md text-slate-500 transition hover:bg-white hover:text-[#f37021] disabled:opacity-50";

const PUNTOS_HISTORIAL = ["bg-sky-500", "bg-violet-500", "bg-[#f37021]"];

function capitalizar(texto) {
  return texto ? texto.charAt(0).toUpperCase() + texto.slice(1) : texto;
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

function estadoMascota(m) {
  if (m.fallecido) return { label: "Fallecido/a", activa: false };
  if (m.sin_permiso) return { label: "Sin permiso", activa: false };
  if (m.activo === false) return { label: "Inactivo", activa: false };
  if (m.perdida) return { label: "Perdida", activa: false };
  return { label: "Activo", activa: true };
}

function DatoClave({ tono, titulo, valor, icon: Icon, children }) {
  const t = TONOS[tono];
  return (
    <div className={`rounded-xl border p-3 ${t.card}`}>
      <div className="flex items-start justify-between gap-2">
        <p className={`text-xs font-medium ${t.texto}`}>{titulo}</p>
        <Icon className={`h-4 w-4 shrink-0 ${t.icono}`} />
      </div>
      <p className="mt-0.5 truncate text-lg font-semibold text-slate-900">{valor}</p>
      <div className="mt-1.5 min-h-5">{children}</div>
    </div>
  );
}

function DatoPill({ tono, punto = false, children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${TONOS[tono].pill}`}
    >
      {punto ? <span className="h-1.5 w-1.5 rounded-full bg-current" /> : null}
      {children}
    </span>
  );
}

export function FichaColumna({ tono, titulo, icon: Icon, accion = null, children }) {
  const t = TONOS[tono];
  return (
    <section className={`rounded-2xl border p-3.5 ${t.columna}`}>
      <div className="mb-3 flex min-h-7 items-center justify-between gap-2">
        <p
          className={`inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] ${t.texto}`}
        >
          <Icon className="h-3.5 w-3.5" />
          {titulo}
        </p>
        {accion}
      </div>
      {children}
    </section>
  );
}

function ColumnaMascotas({ mascotas, cargando, onAgregar, onVerFicha, anchoCompleto = false }) {
  return (
    <FichaColumna
      tono="verde"
      titulo="Mascotas"
      icon={IconPaw}
      accion={
        onAgregar ? (
          <button
            type="button"
            className="grid h-7 w-7 place-items-center rounded-md border border-emerald-200 bg-white text-emerald-800 transition hover:border-[#f37021] hover:text-[#f37021]"
            aria-label="Agregar mascota"
            title="Agregar mascota"
            onClick={onAgregar}
          >
            <IconPlus className="h-4 w-4" />
          </button>
        ) : null
      }
    >
      {cargando ? (
        <p className="text-xs text-slate-500">Cargando…</p>
      ) : mascotas.length === 0 ? (
        <p className="text-xs text-slate-500">Sin mascotas.</p>
      ) : (
        <ul className={anchoCompleto ? "grid gap-2 sm:grid-cols-2 lg:grid-cols-3" : "space-y-2"}>
          {mascotas.map((m) => {
            const estado = estadoMascota(m);
            return (
              <li key={m.id} className="rounded-xl border border-emerald-100 bg-white p-3 shadow-sm">
                <div className="flex items-center gap-3">
                  {m.foto_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={m.foto_url} alt="" className="size-10 shrink-0 rounded-full object-cover" />
                  ) : (
                    <span className="grid size-10 shrink-0 place-items-center rounded-full bg-[#fff4eb] text-sm font-semibold text-[#f37021]">
                      {m.nombre?.charAt(0)?.toUpperCase() || "·"}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-slate-900">{m.nombre}</p>
                    <p className="truncate text-xs text-slate-500">
                      {[m.raza || etiquetaEspecie(m.especie), formatEdad(m.fecha_nacimiento)]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                    <span
                      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        estado.activa
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          estado.activa ? "bg-emerald-500" : "bg-slate-400"
                        }`}
                      />
                      {estado.label}
                    </span>
                  </div>
                </div>
                {onVerFicha && !m.sinFicha ? (
                  <button
                    type="button"
                    className="mt-2.5 inline-flex h-8 w-full items-center justify-center gap-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 transition hover:border-[#f37021] hover:text-[#f37021]"
                    aria-label={`Ver ficha de ${m.nombre}`}
                    onClick={() => onVerFicha(m)}
                  >
                    Ver ficha
                    <IconChevronRight className="h-3.5 w-3.5" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </FichaColumna>
  );
}

function ColumnaHistorial({
  visitas,
  archivos,
  cargando,
  descargando,
  onDescargar,
  onVer,
  onEliminar,
}) {
  return (
    <FichaColumna tono="azul" titulo="Historial reciente" icon={IconClock}>
      {cargando ? (
        <p className="text-xs text-slate-500">Cargando…</p>
      ) : visitas.length === 0 ? (
        <p className="text-xs text-slate-500">Sin visitas.</p>
      ) : (
        <ul className="divide-y divide-sky-100">
          {visitas.map((v, idx) => {
            const vetNombre = v.clinica_veterinarios?.nombre || null;
            const recetas = archivosConsultaPorTipo(archivos, v.id, ["receta"]);
            const estudios = archivosConsultaPorTipo(archivos, v.id, ["pedido_estudio", "estudio"]);
            return (
              <li key={v.id} className="flex gap-2.5 py-3 first:pt-0 last:pb-0">
                <span
                  className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${PUNTOS_HISTORIAL[idx % PUNTOS_HISTORIAL.length]}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-medium text-slate-500">{formatFechaCorta(v.fecha)}</p>
                  <p className="text-sm font-medium leading-snug text-slate-900">
                    {v.motivo || "Consulta"}
                  </p>
                  <p className="truncate text-xs text-slate-500">
                    {[v.clinica_pacientes?.nombre, vetNombre].filter(Boolean).join(" · ")}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-0.5 self-center">
                  {recetas.map((archivo, rIdx) => (
                    <ArchivoConsultaDownloadButton
                      key={archivo.id || `r-${rIdx}`}
                      archivo={archivo}
                      label={recetas.length > 1 ? `R${rIdx + 1}` : "R"}
                      title="Descargar receta"
                      className={`${accionHistorialBtn} text-[10px] font-semibold`}
                    />
                  ))}
                  {estudios.map((archivo, eIdx) => (
                    <ArchivoConsultaDownloadButton
                      key={archivo.id || `e-${eIdx}`}
                      archivo={archivo}
                      label={estudios.length > 1 ? `E${eIdx + 1}` : "E"}
                      title="Descargar pedido de estudio"
                      className={`${accionHistorialBtn} text-[10px] font-semibold`}
                    />
                  ))}
                  <button
                    type="button"
                    className={accionHistorialBtn}
                    aria-label="Descargar historia clínica"
                    title="Descargar"
                    disabled={descargando}
                    onClick={() => void onDescargar(v)}
                  >
                    <IconDownload className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className={accionHistorialBtn}
                    aria-label="Ver historia clínica"
                    title="Ver"
                    onClick={() => onVer(v)}
                  >
                    <IconEye className="h-3.5 w-3.5" />
                  </button>
                  {onEliminar ? (
                    <button
                      type="button"
                      className="grid size-7 place-items-center rounded-md text-slate-500 transition hover:bg-red-50 hover:text-red-600"
                      aria-label="Eliminar historia clínica"
                      title="Eliminar"
                      onClick={() => void onEliminar(v)}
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
    </FichaColumna>
  );
}

/**
 * @param {object} props
 * @param {React.ReactNode} [props.editor] Si viene, reemplaza los datos de la cabecera.
 * @param {React.ReactNode} [props.avisos] Entre la cabecera y "Datos clave".
 * @param {string} [props.saldo] Solo clínica: sin este valor no se muestra la tarjeta.
 * @param {string} [props.saldoDetalle] Estado del saldo (al día, debe, falta precio…).
 * @param {boolean} [props.cargando] Mascotas, historial y datos clave todavía sin datos.
 * @param {boolean} [props.cuentaAguara] Solo clínica: el cliente local está vinculado a un tutor Aguará.
 * @param {boolean} [props.ordenTutor] Portal del tutor: mascotas, próximo turno, última
 *   visita, mascotas activas, historial y preferencias. La ficha de clínica no lo usa.
 *   En el portal se omiten las etiquetas de rol; en clínica siguen visibles.
 */
export default function FichaTutorVista({
  nombre,
  cuentaAguara = false,
  email,
  telefono,
  telefonoSecundario,
  dni,
  direccion,
  acciones = null,
  editor = null,
  avisos = null,
  cargando = false,
  mascotas = [],
  mascotasActivas = 0,
  onAgregarMascota,
  onVerFicha,
  visitas = [],
  archivos = [],
  descargando = false,
  onDescargarVisita,
  onVerVisita,
  onEliminarVisita,
  tituloProxima = "Próxima cita",
  proximaFecha = null,
  saldo,
  saldoDetalle = null,
  terceraColumna = null,
  children = null,
  ordenTutor = false,
}) {
  const ultimaFecha = visitas[0]?.fecha || null;
  const haceCuanto = textoRelativoPasado(ultimaFecha);
  const conSaldo = saldo !== undefined;

  const columnaMascotas = (
    <ColumnaMascotas
      mascotas={mascotas}
      cargando={cargando}
      onAgregar={onAgregarMascota}
      onVerFicha={onVerFicha}
      anchoCompleto={ordenTutor}
    />
  );

  const datoMascotasActivas = (
    <DatoClave
      tono="verde"
      titulo="Mascotas activas"
      valor={cargando ? "—" : mascotasActivas}
      icon={IconPaw}
    >
      {cargando ? null : (
        <DatoPill tono="verde">
          <IconCheck className="h-3 w-3" />
          {mascotasActivas} activa{mascotasActivas === 1 ? "" : "s"}
        </DatoPill>
      )}
    </DatoClave>
  );

  const datoUltimaVisita = (
    <DatoClave
      tono="azul"
      titulo="Última visita"
      valor={ultimaFecha ? formatFechaCorta(ultimaFecha) : "—"}
      icon={IconCalendar}
    >
      {haceCuanto ? (
        <DatoPill tono="azul" punto>
          {capitalizar(haceCuanto)}
        </DatoPill>
      ) : null}
    </DatoClave>
  );

  const datoProxima = (
    <DatoClave
      tono="naranja"
      titulo={tituloProxima}
      valor={proximaFecha ? formatFechaCorta(proximaFecha) : "—"}
      icon={IconClock}
    >
      {cargando ? null : (
        <p className="text-[11px] font-medium text-orange-800">
          {proximaFecha ? capitalizar(textoRelativoFuturo(proximaFecha)) : "Sin agenda"}
        </p>
      )}
    </DatoClave>
  );

  return (
    <div className="space-y-4">
      {/* Sin overflow-hidden: el menú "Más acciones" sobresale de la tarjeta. */}
      <div className="rounded-2xl border border-orange-200/70 bg-white shadow-sm">
        <div className="h-3 rounded-t-2xl bg-[#fdeee2]" />
        {editor || (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
            <div className="min-w-0 flex-1 basis-64">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                  {nombre}
                </h2>
                {!ordenTutor ? (
                  <>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#fff4eb] px-2 py-0.5 text-[11px] font-semibold text-[#f37021]">
                      <IconCheck className="h-3 w-3" />
                      Tutor
                    </span>
                    {cuentaAguara ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700">
                        Cuenta Aguará
                      </span>
                    ) : null}
                  </>
                ) : null}
                {email ? (
                  <span className={`${chipContacto} bg-slate-100 text-slate-700`}>
                    <IconMail className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{email}</span>
                  </span>
                ) : null}
                {telefono ? (
                  <span className={`${chipContacto} bg-[#fff4eb] text-[#d95f16]`}>
                    <IconPhone className="h-3.5 w-3.5 shrink-0" />
                    {telefono}
                  </span>
                ) : null}
                <span className={`${chipContacto} bg-slate-100 text-slate-500`}>
                  DNI: {dni || "—"}
                </span>
                {telefonoSecundario ? (
                  <span className={`${chipContacto} bg-slate-100 text-slate-500`}>
                    <IconPhone className="h-3.5 w-3.5 shrink-0" />
                    Alt. {telefonoSecundario}
                  </span>
                ) : null}
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                <span className={`${chipContacto} bg-teal-50 text-teal-800`}>
                  <IconMapPin className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{direccion || "—"}</span>
                </span>
              </div>
            </div>
            {acciones ? <div className="flex flex-wrap items-center gap-2">{acciones}</div> : null}
          </div>
        )}
      </div>

      {avisos}

      {ordenTutor ? columnaMascotas : null}

      <section>
        <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
          Datos clave
        </p>
        <div
          className={`grid gap-3 ${conSaldo ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-3"}`}
        >
          {ordenTutor ? (
            <>
              {datoProxima}
              {datoUltimaVisita}
              {datoMascotasActivas}
            </>
          ) : (
            <>
              {datoMascotasActivas}
              {datoUltimaVisita}
              {datoProxima}
            </>
          )}
          {conSaldo ? (
            <DatoClave tono="violeta" titulo="Saldo pendiente" valor={saldo} icon={IconCard}>
              {saldoDetalle ? (
                <DatoPill tono="violeta" punto>
                  {saldoDetalle}
                </DatoPill>
              ) : null}
            </DatoClave>
          ) : null}
        </div>
      </section>

      <div className={`grid gap-3 ${ordenTutor ? "lg:grid-cols-2" : "lg:grid-cols-3"}`}>
        {ordenTutor ? null : columnaMascotas}
        <ColumnaHistorial
          visitas={visitas}
          archivos={archivos}
          cargando={cargando}
          descargando={descargando}
          onDescargar={onDescargarVisita}
          onVer={onVerVisita}
          onEliminar={onEliminarVisita}
        />
        {terceraColumna}
      </div>

      {children}
    </div>
  );
}
