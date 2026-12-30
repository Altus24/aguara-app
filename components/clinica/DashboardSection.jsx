"use client";

import { useEffect, useState } from "react";

import {
  PanelBadge,
  PanelCard,
  PanelEmpty,
  PanelKpiCard,
  PanelPageHeader,
} from "@/components/panel/ui";
import {
  IconCalendar,
  IconDollar,
  IconPaw,
  IconTrend,
  IconUsers,
} from "@/components/panel/icons";
import { formatTime } from "@/components/clinica/ui";
import {
  estadoConsultaClinica,
  etiquetaEstado,
  ingresosHoy,
  listarCitasHoy,
  listarConsultasSinTurnoHoy,
  listarEspera,
  listarPacientes,
  listarPagos,
  money,
  obtenerConsultaPorCitaId,
} from "@/lib/chapitas/clinicaOps";
import {
  diasHastaVencimiento,
  listarProductos,
  productoProximoVencer,
  productoStockBajo,
  stockMinimoDe,
} from "@/lib/chapitas/clinicas";

function badgeTone(estado) {
  if (estado === "finalizada") return "green";
  if (estado === "en_atencion" || estado === "en_espera") return "yellow";
  if (estado === "confirmada") return "blue";
  if (estado === "pendiente" || estado === "lista_espera") return "gray";
  if (estado === "cancelada" || estado === "no_asistio") return "red";
  return "gray";
}

function inicioMesISO() {
  const d = new Date();
  return new Date(d.getFullYear(), d.getMonth(), 1).toISOString().slice(0, 10);
}

function consultaComoAtencionHoy(consulta) {
  return {
    id: `hc-${consulta.id}`,
    consultaId: consulta.id,
    sinTurno: true,
    inicio: consulta.fecha,
    hora: consulta.fecha,
    estado: consulta.cerrada ? "finalizada" : "en_atencion",
    motivo: consulta.motivo,
    cerrada: Boolean(consulta.cerrada),
    clinica_id: consulta.clinica_id,
    clinica_pacientes: consulta.clinica_pacientes,
    clinica_clientes: {
      nombre_completo: String(consulta.motivo || "").trim() || "Sin motivo",
    },
    consulta,
  };
}

export default function DashboardSection({ clinicaId, onNavigate, isActive = true }) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [pacientesCount, setPacientesCount] = useState(0);
  const [citas, setCitas] = useState([]);
  const [espera, setEspera] = useState([]);
  const [ingresosMes, setIngresosMes] = useState(0);
  const [ingresosDia, setIngresosDia] = useState(0);
  const [stockBajo, setStockBajo] = useState([]);
  const [proximosVencer, setProximosVencer] = useState([]);
  const [abriendoId, setAbriendoId] = useState(null);
  const [avisoConsulta, setAvisoConsulta] = useState(null);

  useEffect(() => {
    if (!isActive) return undefined;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError("");
      setAvisoConsulta(null);
      try {
        const hoy = new Date().toISOString().slice(0, 10);
        const [
          pacientes,
          citasHoy,
          consultasSinTurno,
          esperaRows,
          pagosMes,
          ingresoDia,
          productos,
        ] = await Promise.all([
          listarPacientes(clinicaId),
          listarCitasHoy(clinicaId),
          listarConsultasSinTurnoHoy(clinicaId),
          listarEspera(clinicaId),
          listarPagos(clinicaId, { desde: inicioMesISO(), hasta: hoy }),
          ingresosHoy(clinicaId),
          listarProductos(clinicaId),
        ]);
        if (cancelled) return;
        setPacientesCount(pacientes.length);
        const atencionesHoy = [
          ...(citasHoy || []),
          ...(consultasSinTurno || []).map(consultaComoAtencionHoy),
        ];
        setCitas(
          atencionesHoy.sort((a, b) =>
            String(a.inicio || a.hora || "").localeCompare(String(b.inicio || b.hora || "")),
          ),
        );
        setEspera(
          (esperaRows || []).filter(
            (c) => c.estado === "en_espera" || c.estado === "lista_espera",
          ),
        );
        setIngresosMes(
          pagosMes
            .filter((p) => String(p.estado || "saldado") !== "pendiente")
            .reduce((acc, p) => acc + Number(p.monto || 0), 0),
        );
        setIngresosDia(ingresoDia);
        setStockBajo(productos.filter((p) => productoStockBajo(p)).slice(0, 5));
        setProximosVencer(
          productos
            .filter((p) => productoProximoVencer(p))
            .sort(
              (a, b) =>
                (diasHastaVencimiento(a) ?? 9999) - (diasHastaVencimiento(b) ?? 9999),
            )
            .slice(0, 5),
        );
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo cargar el dashboard.");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [clinicaId, isActive]);

  async function abrirHistoriaClinica(cita) {
    if (abriendoId) return;
    setAvisoConsulta(null);
    let consultaId = cita.consultaId || null;
    if (!consultaId) {
      setAbriendoId(cita.id);
      try {
        const consulta = await obtenerConsultaPorCitaId(cita.id);
        consultaId = consulta?.id || null;
      } catch (err) {
        setAvisoConsulta({
          id: cita.id,
          texto: err instanceof Error ? err.message : "No se pudo abrir la historia clínica.",
        });
        return;
      } finally {
        setAbriendoId(null);
      }
    }
    if (!consultaId) {
      setAvisoConsulta({
        id: cita.id,
        texto: "Esta consulta todavía no tiene una historia clínica vinculada.",
      });
      return;
    }
    onNavigate?.("historiales", { historialFocusId: consultaId, historialFocusModo: "ver" });
  }

  function irAListaEspera() {
    onNavigate?.("citas", { focusListaEspera: true });
  }

  if (loading) return <p className="text-sm text-slate-500">Cargando dashboard…</p>;
  if (error) {
    return (
      <p className="text-sm text-red-600" role="alert">
        {error}
      </p>
    );
  }

  const completadas = citas.filter((c) => c.estado === "finalizada").length;
  const enSala = espera.filter((c) => c.estado === "en_espera").length;
  const enLista = espera.filter((c) => c.estado === "lista_espera").length;

  return (
    <div className="space-y-6">
      <PanelPageHeader
        title="Dashboard"
        subtitle="Resumen general de la clínica veterinaria"
        actionInline
        action={
          <div className="flex items-center gap-2">
            <button
              type="button"
              title="Mascotas"
              aria-label="Ir a mascotas"
              onClick={() => onNavigate("mascotas")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#f37021] shadow-sm transition hover:border-[#f37021]/40 hover:bg-[#fff4eb]"
            >
              <IconPaw className="h-5 w-5" />
            </button>
            <button
              type="button"
              title="Tutores"
              aria-label="Ir a tutores"
              onClick={() => onNavigate("clientes")}
              className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 hover:text-[#f37021]"
            >
              <IconUsers className="h-5 w-5" />
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        <PanelKpiCard
          centeredUntilXl
          tone="blue"
          label="Mascotas registradas"
          value={String(pacientesCount)}
          help="Activas en la clínica"
          icon={<IconPaw className="h-5 w-5" />}
          onClick={() => onNavigate?.("mascotas")}
        />
        <PanelKpiCard
          centeredUntilXl
          tone="green"
          label="Consultas hoy"
          value={String(citas.length)}
          hint={`${completadas} completadas`}
          icon={<IconCalendar className="h-5 w-5" />}
          onClick={() => onNavigate?.("citas")}
        />
        <PanelKpiCard
          centeredUntilXl
          tone="yellow"
          label="Lista de espera"
          value={String(espera.length)}
          hint={
            <>
              <span className="block sm:inline">{enSala} en sala</span>
              <span className="hidden sm:inline"> · </span>
              <span className="block sm:inline">{enLista} en lista</span>
            </>
          }
          icon={<IconPaw className="h-5 w-5" />}
          onClick={irAListaEspera}
        />
        <PanelKpiCard
          centeredUntilXl
          tone="purple"
          label="Ingresos del mes"
          value={money(ingresosMes)}
          hint={`Hoy: ${money(ingresosDia)}`}
          icon={<IconDollar className="h-5 w-5" />}
          onClick={() => onNavigate?.("pagos")}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PanelCard
          title="Consultas de hoy"
          action={
            <button
              type="button"
              className="text-sm font-medium text-[#f37021] hover:underline"
              onClick={() => onNavigate("citas")}
            >
              Ver todas
            </button>
          }
        >
          {citas.length === 0 ? (
            <PanelEmpty message="No hay consultas para hoy." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {citas.slice(0, 6).map((cita) => {
                const mascota = cita.clinica_pacientes?.nombre || "Paciente";
                const dueño = cita.sinTurno
                  ? cita.motivo || "Sin motivo"
                  : cita.clinica_clientes?.nombre_completo || "—";
                const hora = formatTime(cita.hora || cita.inicio) || "—";
                const estadoUi = cita.sinTurno
                  ? estadoConsultaClinica(cita.consulta || cita, clinicaId)
                  : null;
                const abriendo = abriendoId === cita.id;
                return (
                  <li key={cita.id}>
                    <button
                      type="button"
                      onClick={() => abrirHistoriaClinica(cita)}
                      disabled={Boolean(abriendoId)}
                      aria-busy={abriendo}
                      title={`Ver historia clínica de ${mascota}`}
                      className={`-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#f37021] disabled:cursor-wait ${
                        abriendo ? "opacity-60" : ""
                      }`}
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#fff4eb] text-[#f37021]">
                        <IconPaw className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {mascota}
                        </span>
                        <span className="block truncate text-xs text-slate-500">{dueño}</span>
                      </span>
                      <span className="text-right">
                        <span className="block text-sm font-medium tabular-nums text-slate-700">
                          {hora}
                        </span>
                        <span className="mt-1 flex justify-end">
                          <PanelBadge tone={estadoUi?.tone || badgeTone(cita.estado)}>
                            {estadoUi?.label || etiquetaEstado(cita.estado)}
                          </PanelBadge>
                        </span>
                      </span>
                    </button>
                    {avisoConsulta?.id === cita.id ? (
                      <p className="pb-3 text-xs text-amber-700" role="status">
                        {avisoConsulta.texto}
                      </p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>

        <PanelCard
          title="Lista de espera"
          action={
            <button
              type="button"
              className="text-sm font-medium text-[#f37021] hover:underline"
              onClick={irAListaEspera}
            >
              Gestionar turnos
            </button>
          }
        >
          {espera.length === 0 ? (
            <PanelEmpty message="Nadie en espera ni en lista ahora." />
          ) : (
            <ul className="divide-y divide-slate-100">
              {espera.slice(0, 8).map((cita) => {
                const mascota = cita.clinica_pacientes?.nombre || "Sin paciente";
                const dueño = cita.clinica_clientes?.nombre_completo || "—";
                const hora = formatTime(cita.hora || cita.inicio);
                return (
                  <li key={cita.id}>
                    <button
                      type="button"
                      onClick={irAListaEspera}
                      title="Ver lista de espera del turnero"
                      className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left transition hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#f37021]"
                    >
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-amber-50 text-amber-700">
                        <IconPaw className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-900">
                          {mascota}
                        </span>
                        <span className="block truncate text-xs text-slate-500">
                          {dueño}
                          {hora ? ` · ${hora}` : ""}
                        </span>
                      </span>
                      <PanelBadge tone={badgeTone(cita.estado)}>
                        {etiquetaEstado(cita.estado)}
                      </PanelBadge>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </PanelCard>
      </div>

      <PanelCard
        title="Alertas de inventario"
        action={
          <button
            type="button"
            className="text-sm font-medium text-[#f37021] hover:underline"
            onClick={() => onNavigate("inventario")}
          >
            Ver inventario
          </button>
        }
      >
        {stockBajo.length === 0 && proximosVencer.length === 0 ? (
          <PanelEmpty message="Sin alertas de stock ni vencimientos." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {stockBajo.map((p) => {
              const stock = Number(p.stock) || 0;
              const min = stockMinimoDe(p);
              const pct = Math.min(100, Math.round((stock / Math.max(min, 1)) * 100));
              return (
                <li
                  key={`stock-${p.id}`}
                  className="rounded-xl border border-red-100 bg-red-50/70 px-4 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{p.nombre}</p>
                    <PanelBadge tone="red">Bajo stock</PanelBadge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Stock actual: {stock} {p.unidad || "u"} · Mínimo: {min}
                  </p>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-red-100">
                    <div
                      className="h-full rounded-full bg-red-500"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </li>
              );
            })}
            {proximosVencer.map((p) => {
              const dias = diasHastaVencimiento(p);
              const label =
                dias == null
                  ? "Vencimiento"
                  : dias < 0
                    ? `Vencido hace ${Math.abs(dias)} d`
                    : dias === 0
                      ? "Vence hoy"
                      : `Vence en ${dias} d`;
              return (
                <li
                  key={`venc-${p.id}`}
                  className="rounded-xl border border-amber-100 bg-amber-50/70 px-4 py-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{p.nombre}</p>
                    <PanelBadge tone={dias != null && dias < 0 ? "red" : "yellow"}>
                      {label}
                    </PanelBadge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Stock: {Number(p.stock) || 0} {p.unidad || "u"}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </PanelCard>

      <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-600 xl:justify-start">
        <IconTrend className="h-3.5 w-3.5" />
        Datos en vivo de tu clínica Aguará
      </p>
    </div>
  );
}
