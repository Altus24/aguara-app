"use client";

import OptionCombobox from "@/components/ui/OptionCombobox";

import { useEffect, useMemo, useState } from "react";

import {
  IconCalendar,
  IconFilter,
  IconList,
  IconSearch,
} from "@/components/panel/icons";
import {
  ConsultaHcLecturaModal,
  IconDescargar,
} from "@/components/hc/ConsultaHistorialUi";
import { ConsultaHistorialTable } from "@/components/hc/ConsultaHistorialTable";
import { usePanelNestedView } from "@/components/shared/PanelNavContext";
import { PanelPageHeader } from "@/components/panel/ui";
import {
  cardClass,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import { addDaysISO } from "@/lib/chapitas/clinicaOps";
import {
  descargarConsultaHcPdf,
  descargarHistorialConsultasPdf,
} from "@/lib/chapitas/hcHistorialPdf";
import { slugNombreArchivo } from "@/lib/chapitas/downloadFile";
import { historialClinicoTutor } from "@/lib/chapitas/tutorPortal";
import { parseAppDate } from "@/lib/dateFormat";
import { esVacunaVencida } from "@/lib/chapitas/vacunas";

const HIST_TABS = [
  { id: "consultas", label: "Consultas" },
  { id: "vacunas", label: "Vacunas" },
  { id: "desparasitaciones", label: "Desparas." },
  { id: "archivos", label: "Archivos" },
];

const FECHA_TABS = [
  { id: "todos", label: "Todos", Icon: IconList },
  { id: "hoy", label: "Hoy", Icon: IconCalendar },
  { id: "semana", label: "Esta semana", Icon: IconCalendar },
];

const CONSULTAS_SCROLL_CLASS = "max-h-[42rem] overflow-y-auto overscroll-contain pr-1";

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDateKey(date) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

function startOfWeekMonday(date = new Date()) {
  const d = new Date(date);
  d.setHours(12, 0, 0, 0);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function consultaDateKey(consulta) {
  const d = parseAppDate(consulta?.fecha);
  return d ? toDateKey(d) : "";
}

function mascotaKeyOf(row) {
  return row.mascota_key || row.clinica_pacientes?.nombre || "mascota";
}

function groupByMascota(rows) {
  const map = new Map();
  for (const row of rows || []) {
    const key = mascotaKeyOf(row);
    const nombre = row.mascota_nombre || row.clinica_pacientes?.nombre || "Mascota";
    if (!map.has(key)) map.set(key, { key, nombre, items: [] });
    map.get(key).items.push(row);
  }
  return [...map.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
}

function filterByMascota(rows, mascotaKey) {
  if (!mascotaKey) return rows || [];
  return (rows || []).filter((r) => mascotaKeyOf(r) === mascotaKey);
}

function sortConsultasRecientes(rows) {
  return [...(rows || [])].sort((a, b) => {
    const da = a.fecha ? new Date(a.fecha).getTime() : 0;
    const db = b.fecha ? new Date(b.fecha).getTime() : 0;
    return db - da;
  });
}

function SimpleGroupedList({ rows, emptyText, showGroups, renderItem }) {
  if (!rows.length) {
    return <p className="mt-3 text-sm text-stone-500">{emptyText}</p>;
  }

  if (!showGroups) {
    return <ul className="mt-3 space-y-2 text-sm">{rows.map(renderItem)}</ul>;
  }

  const groups = groupByMascota(rows);
  return (
    <div className="mt-3 space-y-4">
      {groups.map((g) => (
        <div key={g.key}>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-aguara-orange">
            {g.nombre}
          </p>
          <ul className="space-y-2 text-sm">{g.items.map(renderItem)}</ul>
        </div>
      ))}
    </div>
  );
}

export default function HistorialSection({ tutor }) {
  const [data, setData] = useState({
    mascotas: [],
    consultas: [],
    vacunas: [],
    desparasitaciones: [],
    archivos: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mascotaFiltro, setMascotaFiltro] = useState("");
  const [consultaAbierta, setConsultaAbierta] = useState(null);
  const [tab, setTab] = useState("consultas");
  const [showDownloadModal, setShowDownloadModal] = useState(false);
  const [downloadMascotaKey, setDownloadMascotaKey] = useState("");
  const [downloading, setDownloading] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  // "todos": el historial clínico debe mostrar el pasado completo, no solo el día.
  const [vistaFecha, setVistaFecha] = useState("todos");
  const [diaActivo, setDiaActivo] = useState(() => {
    const d = new Date();
    d.setHours(12, 0, 0, 0);
    return d;
  });

  usePanelNestedView(Boolean(consultaAbierta || showDownloadModal), () => {
    if (consultaAbierta) {
      setConsultaAbierta(null);
      return true;
    }
    if (showDownloadModal) {
      setShowDownloadModal(false);
      return true;
    }
    return false;
  });

  const opcionesMascota = useMemo(() => {
    const fromPets = (data.mascotas || [])
      .filter((m) => m.chapita_id || m.paciente_clinico_id)
      .map((m) => ({
        key: m.chapita_id || m.paciente_clinico_id,
        nombre: m.nombre,
      }));
    const seen = new Set(fromPets.map((p) => p.key));
    for (const row of [
      ...(data.consultas || []),
      ...(data.vacunas || []),
      ...(data.desparasitaciones || []),
      ...(data.archivos || []),
    ]) {
      const key = row.mascota_key || row.clinica_pacientes?.nombre;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      fromPets.push({
        key,
        nombre: row.mascota_nombre || row.clinica_pacientes?.nombre || "Mascota",
      });
    }
    return fromPets.sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  }, [data]);

  const variasMascotas = opcionesMascota.length > 1;
  const showGroups = variasMascotas && !mascotaFiltro;

  const weekStart = useMemo(() => startOfWeekMonday(diaActivo), [diaActivo]);
  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDaysISO(weekStart, i)),
    [weekStart],
  );
  const fechaLabel = useMemo(() => {
    if (vistaFecha === "todos") return "Todas";
    if (vistaFecha === "hoy") return formatDate(diaActivo).slice(0, 5);
    const from = weekDays[0];
    const to = weekDays[6];
    return `${formatDate(from).slice(0, 5)} – ${formatDate(to).slice(0, 5)}`;
  }, [vistaFecha, diaActivo, weekDays]);

  const consultasBase = useMemo(
    () => sortConsultasRecientes(filterByMascota(data.consultas, mascotaFiltro)),
    [data.consultas, mascotaFiltro],
  );

  const consultas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return consultasBase.filter((c) => {
      if (vistaFecha === "hoy") {
        if (consultaDateKey(c) !== toDateKey(diaActivo)) return false;
      } else if (vistaFecha === "semana") {
        const keys = new Set(weekDays.map((d) => toDateKey(d)));
        if (!keys.has(consultaDateKey(c))) return false;
      }
      if (!q) return true;
      const haystack = [
        c.mascota_nombre,
        c.clinica_pacientes?.nombre,
        c.motivo,
        c.diagnostico,
        c.firmado_por,
        c.clinica_veterinarios?.nombre,
        c.clinicas?.nombre,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [consultasBase, busqueda, vistaFecha, diaActivo, weekDays]);

  const vacunas = filterByMascota(data.vacunas, mascotaFiltro);
  const desparasitaciones = filterByMascota(data.desparasitaciones, mascotaFiltro);
  const archivos = filterByMascota(data.archivos, mascotaFiltro);

  function shiftFecha(dir) {
    const step = vistaFecha === "semana" ? 7 : 1;
    setDiaActivo((prev) => addDaysISO(prev, dir * step));
    if (vistaFecha === "todos") setVistaFecha("hoy");
  }

  function setVistaFechaTab(id) {
    setVistaFecha(id);
    if (id === "hoy" || id === "semana") {
      const hoy = new Date();
      hoy.setHours(12, 0, 0, 0);
      setDiaActivo(hoy);
    }
  }

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      try {
        const hist = await historialClinicoTutor(tutor.id, tutor.email);
        if (!cancelled) setData(hist);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el historial.");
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

  async function descargarHistorialDe(mascotaKey) {
    if (downloading) return;
    const key = mascotaKey || "";
    const c = filterByMascota(data.consultas, key);
    const v = filterByMascota(data.vacunas, key);
    const d = filterByMascota(data.desparasitaciones, key);
    const a = filterByMascota(data.archivos, key);
    const pet = opcionesMascota.find((m) => m.key === key);
    const mascotaNombre = pet?.nombre || "Mascota";
    setError("");
    setDownloading(true);
    try {
      await descargarHistorialConsultasPdf({
        mascotaNombre,
        tutorNombre: tutor?.nombre_completo || tutor?.nombre || "",
        consultas: c,
        vacunas: v,
        desparasitaciones: d,
        archivos: a,
        filename: `historial-clinico-${slugNombreArchivo(mascotaNombre)}-${formatDate(new Date()).replace(/\//g, "-")}.pdf`,
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo generar el PDF del historial.",
      );
    } finally {
      setDownloading(false);
    }
  }

  function pedirDescargaCompleta() {
    if (loading || downloading) return;
    if (mascotaFiltro) {
      void descargarHistorialDe(mascotaFiltro);
      return;
    }
    if (opcionesMascota.length === 1) {
      void descargarHistorialDe(opcionesMascota[0].key);
      return;
    }
    if (opcionesMascota.length === 0) {
      void descargarHistorialDe("");
      return;
    }
    setDownloadMascotaKey(opcionesMascota[0]?.key || "");
    setShowDownloadModal(true);
  }

  async function confirmarDescargaCompleta() {
    if (!downloadMascotaKey || downloading) return;
    setShowDownloadModal(false);
    await descargarHistorialDe(downloadMascotaKey);
  }

  async function descargarConsulta(c) {
    if (downloading) return;
    const nombre =
      c.mascota_nombre || c.clinica_pacientes?.nombre || "Mascota";
    setError("");
    setDownloading(true);
    try {
      await descargarConsultaHcPdf({
        consulta: {
          ...c,
          clinica_pacientes: {
            ...(c.clinica_pacientes || {}),
            nombre,
          },
        },
        mascotaNombre: nombre,
        tutorNombre: tutor?.nombre_completo || tutor?.nombre || "",
      });
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo generar el PDF de la historia clínica.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-4">
      <PanelPageHeader
        title="Historial clínico"
        subtitle="Consultas, vacunas, desparasitaciones y archivos"
        actionInline
        action={
          <button
            type="button"
            disabled={loading || downloading}
            onClick={pedirDescargaCompleta}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-stone-200 bg-white text-[#F26419] shadow-sm transition hover:border-[#F26419]/40 hover:bg-[#FFF1E8] disabled:opacity-50"
            aria-label="Descargar historial clínico en PDF"
            title="Descargar historial clínico en PDF"
          >
            <IconDescargar />
          </button>
        }
      />

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      {variasMascotas ? (
        <label className="block text-sm" htmlFor="hist-filtro-mascota">
          <span className="mb-1 block font-medium text-stone-700">Mascota</span>
          <OptionCombobox
            id="hist-filtro-mascota"
            className={fieldClass}
            value={mascotaFiltro}
            onChange={(e) => setMascotaFiltro(e.target.value)}
          >
            <option value="">Todas</option>
            {opcionesMascota.map((m) => (
              <option key={m.key} value={m.key}>
                {m.nombre}
              </option>
            ))}
          </OptionCombobox>
        </label>
      ) : null}

      {tab === "consultas" ? (
        <div className="flex flex-nowrap items-center gap-2 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-2.5 shadow-sm sm:gap-3 sm:p-3">
          <div className="flex shrink-0 items-center gap-1">
            {FECHA_TABS.map(({ id, label, Icon }) => {
              const active = vistaFecha === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setVistaFechaTab(id)}
                  className={`inline-flex items-center gap-2 rounded-xl px-2.5 py-2 text-sm font-medium transition sm:px-3 ${
                    active
                      ? "bg-slate-100 text-slate-900"
                      : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              );
            })}
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              aria-label={vistaFecha === "semana" ? "Semana anterior" : "Día anterior"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={() => shiftFecha(-1)}
            >
              ←
            </button>
            <p className="min-w-[4.5rem] text-center text-sm font-medium tabular-nums text-slate-700 sm:min-w-[9rem]">
              {fechaLabel}
            </p>
            <button
              type="button"
              aria-label={vistaFecha === "semana" ? "Semana siguiente" : "Día siguiente"}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={() => shiftFecha(1)}
            >
              →
            </button>
          </div>
          <label className="relative w-36 shrink-0 sm:w-44">
            <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-slate-400">
              <IconSearch className="h-4 w-4" />
            </span>
            <input
              type="search"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar…"
              className="h-9 w-full rounded-lg border border-slate-200 bg-white py-2 pl-8 pr-2 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-[#f37021]/50 focus:ring-4 focus:ring-[#f37021]/10"
            />
          </label>
          <button
            type="button"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50"
            aria-label="Filtros"
            title="Filtros"
          >
            <IconFilter className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      <div className={cardClass}>
        <div
          className="-mx-1 flex gap-0.5 overflow-x-auto border-b border-stone-100 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Secciones del historial"
        >
          {HIST_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(item.id)}
                className={`min-h-[44px] shrink-0 px-3 py-2.5 text-sm font-medium transition sm:px-4 ${
                  active
                    ? "border-b-2 border-[#F26419] text-[#F26419]"
                    : "border-b-2 border-transparent text-stone-500 hover:text-stone-800"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div className="pt-4">
          {loading ? <p className="text-sm text-stone-500">Cargando…</p> : null}

          {!loading && tab === "consultas" ? (
            <div>
              <h3 className="sr-only">Historial de consultas</h3>
              <ConsultaHistorialTable
                consultas={consultas}
                archivos={archivos}
                emptyText={
                  vistaFecha === "hoy"
                    ? "No hay consultas en este día."
                    : vistaFecha === "semana"
                      ? "No hay consultas en esta semana."
                      : "Todavía no hay consultas compartidas por tu clínica."
                }
                scrollClassName={CONSULTAS_SCROLL_CLASS}
                onOpen={setConsultaAbierta}
                onDownload={descargarConsulta}
              />
            </div>
          ) : null}

          {!loading && tab === "vacunas" ? (
            <SimpleGroupedList
              rows={vacunas}
              emptyText="Sin vacunas registradas."
              showGroups={showGroups}
              renderItem={(v) => (
                <li key={`${v.origen || "clinica"}-${v.id}`}>
                  {!showGroups ? (
                    <strong>
                      {v.mascota_nombre || v.clinica_pacientes?.nombre || "Mascota"}
                    </strong>
                  ) : null}
                  {!showGroups ? " · " : null}
                  {v.nombre} · {formatDate(v.fecha)}
                  {esVacunaVencida(v) ? (
                    <span className="ml-2 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-800">
                      Vencida
                    </span>
                  ) : null}
                  {v.proxima_fecha ? ` · próxima ${formatDate(v.proxima_fecha)}` : ""}
                  {v.origen === "tutor" ? " · cargada por vos" : ""}
                </li>
              )}
            />
          ) : null}

          {!loading && tab === "desparasitaciones" ? (
            <SimpleGroupedList
              rows={desparasitaciones}
              emptyText="Sin registros."
              showGroups={showGroups}
              renderItem={(d) => (
                <li key={d.id}>
                  {!showGroups ? (
                    <strong>
                      {d.mascota_nombre || d.clinica_pacientes?.nombre || "Mascota"}
                    </strong>
                  ) : null}
                  {!showGroups ? " · " : null}
                  {d.producto} · {formatDate(d.fecha)}
                  {d.proxima_fecha ? ` · próxima ${formatDate(d.proxima_fecha)}` : ""}
                </li>
              )}
            />
          ) : null}

          {!loading && tab === "archivos" ? (
            <SimpleGroupedList
              rows={archivos}
              emptyText="Sin archivos compartidos."
              showGroups={showGroups}
              renderItem={(a) => (
                <li key={a.id}>
                  <a
                    href={a.url}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-aguara-orange hover:underline"
                  >
                    {a.nombre}
                  </a>{" "}
                  <span className="text-stone-500">
                    ({a.tipo})
                    {!showGroups
                      ? ` · ${a.mascota_nombre || a.clinica_pacientes?.nombre || "Mascota"}`
                      : ""}{" "}
                    · {formatDateTime(a.creado_en)}
                  </span>
                </li>
              )}
            />
          ) : null}
        </div>
      </div>

      {consultaAbierta ? (
        <ConsultaHcLecturaModal
          consulta={consultaAbierta}
          perfilNombre={
            consultaAbierta.mascota_nombre ||
            consultaAbierta.clinica_pacientes?.nombre ||
            "Mascota"
          }
          archivos={(archivos || []).filter((a) => a.consulta_id === consultaAbierta.id)}
          onClose={() => setConsultaAbierta(null)}
        />
      ) : null}

      {showDownloadModal ? (
        <div
          className="fixed inset-0 z-[10000] flex items-end justify-center bg-black/45 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="hist-download-title"
          onClick={() => setShowDownloadModal(false)}
        >
          <div
            className="w-full max-w-md space-y-4 rounded-2xl bg-white p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-1.5">
              <h3
                id="hist-download-title"
                className="text-lg font-semibold text-aguara-ink"
              >
                Descargar historial
              </h3>
            </div>
            <p className="text-sm text-stone-500">
              ¿De qué mascota querés descargar el historial clínico en PDF?
            </p>
            <label className="block text-sm" htmlFor="hist-download-mascota">
              <span className="mb-1 block font-medium text-stone-700">Mascota</span>
              <OptionCombobox
                id="hist-download-mascota"
                className={fieldClass}
                value={downloadMascotaKey}
                onChange={(e) => setDownloadMascotaKey(e.target.value)}
              >
                {opcionesMascota.map((m) => (
                  <option key={m.key} value={m.key}>
                    {m.nombre}
                  </option>
                ))}
              </OptionCombobox>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryBtnClass}
                onClick={() => void confirmarDescargaCompleta()}
                disabled={!downloadMascotaKey || downloading}
              >
                {downloading ? "Generando PDF…" : "Descargar PDF"}
              </button>
              <button
                type="button"
                className={secondaryBtnClass}
                onClick={() => setShowDownloadModal(false)}
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
