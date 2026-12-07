"use client";

import { useEffect, useMemo, useState } from "react";

import {
  ConsultaHcLecturaModal,
  ConsultaHistorialList,
  IconDescargar,
} from "@/components/hc/ConsultaHistorialUi";
import {
  cardClass,
  fieldClass,
  formatDate,
  formatDateTime,
  primaryBtnClass,
  secondaryBtnClass,
} from "@/components/tutor/ui";
import {
  buildConsultaText,
  buildHistorialText,
  downloadTextFile,
  historialClinicoTutor,
} from "@/lib/chapitas/tutorPortal";
import { esVacunaVencida } from "@/lib/chapitas/vacunas";

const HIST_TABS = [
  { id: "consultas", label: "Consultas" },
  { id: "vacunas", label: "Vacunas" },
  { id: "desparasitaciones", label: "Desparas." },
  { id: "archivos", label: "Archivos" },
];

/** Altura aprox. de 3 filas de consulta (scroll vertical para el resto). */
const CONSULTAS_SCROLL_CLASS = "max-h-[22rem] overflow-y-auto overscroll-contain pr-1";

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

function slugNombre(nombre) {
  return String(nombre || "mascota")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9áéíóúñ_-]/gi, "")
    .slice(0, 40);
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

  const consultas = useMemo(
    () => sortConsultasRecientes(filterByMascota(data.consultas, mascotaFiltro)),
    [data.consultas, mascotaFiltro],
  );
  const vacunas = filterByMascota(data.vacunas, mascotaFiltro);
  const desparasitaciones = filterByMascota(data.desparasitaciones, mascotaFiltro);
  const archivos = filterByMascota(data.archivos, mascotaFiltro);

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

  function descargarHistorialDe(mascotaKey) {
    const key = mascotaKey || "";
    const c = filterByMascota(data.consultas, key);
    const v = filterByMascota(data.vacunas, key);
    const d = filterByMascota(data.desparasitaciones, key);
    const a = filterByMascota(data.archivos, key);
    const pet = opcionesMascota.find((m) => m.key === key);
    const suffix = pet ? `-${slugNombre(pet.nombre)}` : key ? `-${slugNombre(key)}` : "";
    downloadTextFile(
      `historial-clinico${suffix}-${tutor.email}.txt`,
      buildHistorialText({
        tutor,
        consultas: c,
        vacunas: v,
        desparasitaciones: d,
        archivos: a,
      }),
    );
  }

  function pedirDescargaCompleta() {
    if (loading) return;
    if (mascotaFiltro) {
      descargarHistorialDe(mascotaFiltro);
      return;
    }
    if (opcionesMascota.length === 1) {
      descargarHistorialDe(opcionesMascota[0].key);
      return;
    }
    if (opcionesMascota.length === 0) {
      descargarHistorialDe("");
      return;
    }
    setDownloadMascotaKey(opcionesMascota[0]?.key || "");
    setShowDownloadModal(true);
  }

  function confirmarDescargaCompleta() {
    if (!downloadMascotaKey) return;
    descargarHistorialDe(downloadMascotaKey);
    setShowDownloadModal(false);
  }

  function descargarConsulta(c) {
    const nombre =
      c.mascota_nombre || c.clinica_pacientes?.nombre || "mascota";
    downloadTextFile(
      `consulta-${slugNombre(nombre)}-${String(c.fecha || "").slice(0, 10)}.txt`,
      buildConsultaText({
        ...c,
        clinica_pacientes: {
          ...(c.clinica_pacientes || {}),
          nombre,
        },
      }),
    );
  }

  const consultasListProps = {
    archivos,
    onOpen: setConsultaAbierta,
    onDownload: descargarConsulta,
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-semibold text-aguara-ink">Historial clínico</h2>
          <p className="text-sm text-stone-500">
            Consultas, vacunas, desparasitaciones y archivos
          </p>
        </div>
        <button
          type="button"
          disabled={loading}
          onClick={pedirDescargaCompleta}
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-stone-200 bg-white text-[#F26419] shadow-sm transition hover:border-[#F26419]/40 hover:bg-[#FFF1E8] disabled:opacity-50"
          aria-label="Descargar historial completo"
          title="Descargar historial completo"
        >
          <IconDescargar className="h-5 w-5" />
        </button>
      </div>

      {error ? (
        <p className="text-sm text-red-700" role="alert">
          {error}
        </p>
      ) : null}

      <div className={cardClass}>
        {variasMascotas ? (
          <label className="mb-3 block text-sm" htmlFor="hist-filtro-mascota">
            <span className="mb-1 block font-medium text-stone-700">Mascota</span>
            <select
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
            </select>
          </label>
        ) : null}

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
              {showGroups ? (
                <div className={`space-y-4 ${CONSULTAS_SCROLL_CLASS}`}>
                  {groupByMascota(consultas).map((g) => (
                    <div key={g.key}>
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-aguara-orange">
                        {g.nombre}
                      </p>
                      <ConsultaHistorialList
                        {...consultasListProps}
                        consultas={g.items}
                        emptyText="Sin consultas."
                      />
                    </div>
                  ))}
                  {consultas.length === 0 ? (
                    <p className="text-sm text-stone-500">
                      Todavía no hay consultas compartidas por tu clínica.
                    </p>
                  ) : null}
                </div>
              ) : (
                <div className={CONSULTAS_SCROLL_CLASS}>
                  <ConsultaHistorialList
                    {...consultasListProps}
                    consultas={consultas}
                    emptyText="Todavía no hay consultas compartidas por tu clínica."
                    titlePrefixFor={
                      variasMascotas
                        ? (c) =>
                            `${c.mascota_nombre || c.clinica_pacientes?.nombre || "Mascota"} · `
                        : undefined
                    }
                  />
                </div>
              )}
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
            <div>
              <h3
                id="hist-download-title"
                className="text-lg font-semibold text-aguara-ink"
              >
                Descargar historial
              </h3>
              <p className="mt-1 text-sm text-stone-500">
                ¿De qué mascota querés descargar el historial completo?
              </p>
            </div>
            <label className="block text-sm" htmlFor="hist-download-mascota">
              <span className="mb-1 block font-medium text-stone-700">Mascota</span>
              <select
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
              </select>
            </label>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className={primaryBtnClass}
                onClick={confirmarDescargaCompleta}
                disabled={!downloadMascotaKey}
              >
                Descargar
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
