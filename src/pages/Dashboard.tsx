import React, { useEffect, useMemo, useState } from 'react';
import { collection, doc, getDoc, getDocs } from 'firebase/firestore';
import { cargarConfiguracionAnio, db } from '../lib/firebase';
import { Calendar, CalendarCheck2, ChevronLeft, ChevronRight, Download, FileSpreadsheet } from 'lucide-react';
import {
  exportarResumenAnualExcel,
  exportarResumenAnualPDF,
  FilaResumenAnualExport,
} from '../lib/cuadranteExports';
import {
  Agente,
  AusenciaJustificada,
  ConfiguracionAnual,
  Grupo,
  ServicioExtraordinario,
  TurnoImportado,
} from '../types';
import {
  calcularContadoresPeriodo,
  obtenerEtiquetaRegimen,
  ordenarAgentesPorGrupoYTIP,
} from '../lib/scheduleEngine';
import { formatFechaVisual } from './Configuracion';
import { endOfYear, format, parseISO, startOfYear } from 'date-fns';
import * as xlsx from 'xlsx';

export default function Dashboard() {
  const [agentes, setAgentes] = useState<Agente[]>([]);
  const [grupos, setGrupos] = useState<Grupo[]>([]);
  const [config, setConfig] = useState<ConfiguracionAnual | null>(null);
  const [extras, setExtras] = useState<ServicioExtraordinario[]>([]);
  const [ausencias, setAusencias] = useState<AusenciaJustificada[]>([]);
  const [turnosImportados, setTurnosImportados] = useState<TurnoImportado[]>([]);
  const [anioFiltro, setAnioFiltro] = useState<number>(new Date().getFullYear());
  const [agenteFestivosId, setAgenteFestivosId] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    cargarConfiguracionAnio(anioFiltro).then((cfg) => {
      if (cfg) setConfig(cfg);
    });
  }, [anioFiltro]);

  useEffect(() => {
    async function load() {
      try {
        const [agSnap, grSnap, cfgSnap, exSnap, ausSnap, tiSnap] = await Promise.all([
          getDocs(collection(db, 'agentes')),
          getDocs(collection(db, 'grupos')),
          getDoc(doc(db, 'configuracion', 'anual')),
          getDocs(collection(db, 'servicios_extraordinarios')),
          getDocs(collection(db, 'ausencias_justificadas')),
          getDocs(collection(db, 'turnos_importados')),
        ]);

        setAgentes(agSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Agente)));
        setGrupos(grSnap.docs.map((d) => ({ ...d.data(), id: d.id } as Grupo)));
        if (cfgSnap.exists()) {
          const cfg = cfgSnap.data() as ConfiguracionAnual;
          setConfig(cfg);
          if (cfg.año && !isNaN(Number(cfg.año))) {
            setAnioFiltro(Number(cfg.año));
          }
        }
        setExtras(
          exSnap.docs.map((d) => ({ ...d.data(), id: d.id } as ServicioExtraordinario))
        );
        setAusencias(
          ausSnap.docs.map((d) => ({ ...d.data(), id: d.id } as AusenciaJustificada))
        );
        setTurnosImportados(
          tiSnap.docs.map((d) => ({ ...d.data(), id: d.id } as TurnoImportado))
        );
      } catch (error) {
        console.error('Error cargando resumen:', error);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  const contadoresAnio = useMemo(() => {
    const fBase = new Date(anioFiltro, 0, 1);
    return calcularContadoresPeriodo(startOfYear(fBase), endOfYear(fBase), {
      agentes,
      grupos,
      config,
      ausencias,
      turnosImportados,
      extras,
    });
  }, [anioFiltro, agentes, grupos, config, ausencias, turnosImportados, extras]);

  const exportarInformeExtrasExcel = () => {
    const prefijo = `${anioFiltro}-`;
    const extrasAnio = extras
      .filter((e) => e.fecha_inicio.startsWith(prefijo))
      .sort((a, b) => a.fecha_inicio.localeCompare(b.fecha_inicio));

    const mapaAgentes = new Map<string, Agente>(
      agentes.map((a): [string, Agente] => [a.id || '', a])
    );

    const filas: any[][] = [
      [`INFORME DE SERVICIOS EXTRAORDINARIOS - AÑO ${anioFiltro}`],
      ['FECHA', 'TIP', 'AGENTE', 'CATEGORÍA', 'INICIO', 'FIN', 'HORAS', 'IMPORTE (€)', 'MOTIVO'],
    ];

    extrasAnio.forEach((ex) => {
      const ag = mapaAgentes.get(ex.id_agente);
      filas.push([
        format(parseISO(ex.fecha_inicio), 'dd/MM/yyyy'),
        ag?.placa || '—',
        ag?.nombre || 'Desconocido',
        ag?.categoria || '—',
        format(parseISO(ex.fecha_inicio), 'HH:mm'),
        format(parseISO(ex.fecha_fin), 'HH:mm'),
        Number(ex.horas_totales.toFixed(2)),
        Number(ex.coste_calculado.toFixed(2)),
        ex.motivo,
      ]);
    });

    const ws = xlsx.utils.aoa_to_sheet(filas);
    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, `Extras_${anioFiltro}`);
    xlsx.writeFile(wb, `informe_horas_extras_${anioFiltro}.xlsx`);
  };

  const agentesOrdenados = useMemo(
    () => ordenarAgentesPorGrupoYTIP(agentes, grupos),
    [agentes, grupos]
  );

  if (loading) {
    return (
      <div className="text-[10px] font-mono text-slate-500 uppercase tracking-widest p-4">
        Calculando saldos y control de festivos...
      </div>
    );
  }

  const agentesFestivosFiltrados =
    agenteFestivosId === 'ALL'
      ? agentesOrdenados
      : agentesOrdenados.filter((a) => a.id === agenteFestivosId);

  return (
    <div className="space-y-5 pb-8">
      {/* Cabecera limpia */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 shrink-0">
        <div>
          <h1 className="text-sm font-bold text-slate-100 uppercase tracking-widest">
            Control Anual de Saldos, Extras y Festivos
          </h1>
          <p className="text-[10px] font-mono text-slate-400 mt-0.5">
            Resumen por efectivo de horas ordinarias, horas extras ganadas, AP, vacaciones y festivos trabajados o en libranza.
          </p>
        </div>

        <div className="flex items-center gap-2 font-mono text-[11px]">
          <div className="flex items-center bg-slate-900/90 border border-slate-800 rounded overflow-hidden">
            <button
              type="button"
              disabled={anioFiltro <= 2024}
              onClick={() => setAnioFiltro((y) => Math.max(2024, y - 1))}
              className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 disabled:opacity-30 transition-colors border-r border-slate-800"
              title="Año anterior"
              aria-label="Año anterior"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="flex items-center gap-1.5 px-2.5 py-1">
              <Calendar size={13} className="text-indigo-400 shrink-0" />
              <select
                aria-label="Seleccionar año"
                value={anioFiltro}
                onChange={(e) => setAnioFiltro(Number(e.target.value))}
                className="bg-transparent text-slate-100 font-bold text-[11px] uppercase tracking-widest outline-none cursor-pointer"
              >
                {Array.from({ length: 12 }, (_, idx) => 2024 + idx).map((y) => (
                  <option key={y} value={y} className="bg-slate-950 text-slate-100">
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              disabled={anioFiltro >= 2035}
              onClick={() => setAnioFiltro((y) => Math.min(2035, y + 1))}
              className="p-1.5 text-slate-400 hover:text-indigo-400 hover:bg-slate-800 disabled:opacity-30 transition-colors border-l border-slate-800"
              title="Año siguiente"
              aria-label="Año siguiente"
            >
              <ChevronRight size={14} />
            </button>
          </div>
          <button
            type="button"
            onClick={exportarInformeExtrasExcel}
            className="bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5 transition-colors"
          >
            <FileSpreadsheet size={13} /> Exportar Extras (Intervención)
          </button>
        </div>
      </div>

      {/* Tabla principal: Desglose Individual por Efectivo */}
      <div className="bg-slate-900/50 border border-slate-800 rounded overflow-hidden shrink-0">
        <div className="px-4 py-2 bg-slate-900 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[11px] font-bold text-slate-200 uppercase tracking-widest">
            Desglose Individual por Efectivo ({anioFiltro})
          </h2>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                const filas: FilaResumenAnualExport[] = agentesOrdenados.map((ag) => {
                  const r = ag.id ? contadoresAnio[ag.id] : undefined;
                  const { textoCorto } = obtenerEtiquetaRegimen(ag, grupos, config);
                  const otrasAus =
                    (r?.bajasIT ?? 0) +
                    (r?.comisionesCS ?? 0) +
                    (r?.excedenciasEX ?? 0) +
                    (r?.juiciosJ ?? 0);
                  return {
                    placa: ag.placa,
                    nombre: ag.nombre,
                    regimen: textoCorto,
                    diasM: r?.diasM ?? 0,
                    diasT: r?.diasT ?? 0,
                    horasOrdinarias: r?.horasOrdinarias ?? 0,
                    apDisp: r?.apRestantes ?? ag.asuntos_propios_total,
                    apTotal: ag.asuntos_propios_total,
                    vacConsumidas: r?.vacacionesConsumidas ?? 0,
                    vacTotal: ag.dias_vacaciones_total ?? 22,
                    otrasAus,
                    festivosTrabajados: r?.festivosTrabajados.length ?? 0,
                    festivosEnLibranza: r?.festivosEnLibranza.length ?? 0,
                    horasExtras: r?.horasExtras ?? 0,
                    costeExtras: r?.costeExtras ?? 0,
                  };
                });
                exportarResumenAnualExcel(anioFiltro, filas);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
              title="Descargar resumen anual en Excel"
            >
              <FileSpreadsheet size={12} className="text-emerald-400" /> Excel
            </button>
            <button
              type="button"
              onClick={() => {
                const filas: FilaResumenAnualExport[] = agentesOrdenados.map((ag) => {
                  const r = ag.id ? contadoresAnio[ag.id] : undefined;
                  const { textoCorto } = obtenerEtiquetaRegimen(ag, grupos, config);
                  const otrasAus =
                    (r?.bajasIT ?? 0) +
                    (r?.comisionesCS ?? 0) +
                    (r?.excedenciasEX ?? 0) +
                    (r?.juiciosJ ?? 0);
                  return {
                    placa: ag.placa,
                    nombre: ag.nombre,
                    regimen: textoCorto,
                    diasM: r?.diasM ?? 0,
                    diasT: r?.diasT ?? 0,
                    horasOrdinarias: r?.horasOrdinarias ?? 0,
                    apDisp: r?.apRestantes ?? ag.asuntos_propios_total,
                    apTotal: ag.asuntos_propios_total,
                    vacConsumidas: r?.vacacionesConsumidas ?? 0,
                    vacTotal: ag.dias_vacaciones_total ?? 22,
                    otrasAus,
                    festivosTrabajados: r?.festivosTrabajados.length ?? 0,
                    festivosEnLibranza: r?.festivosEnLibranza.length ?? 0,
                    horasExtras: r?.horasExtras ?? 0,
                    costeExtras: r?.costeExtras ?? 0,
                  };
                });
                exportarResumenAnualPDF(anioFiltro, filas);
              }}
              className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-2.5 py-1 rounded flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest transition-colors"
              title="Descargar resumen anual en PDF"
            >
              <Download size={12} className="text-indigo-400" /> PDF
            </button>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left font-mono text-[11px] border-collapse">
            <thead className="bg-slate-950/60 border-b border-slate-800 text-slate-400 text-[10px]">
              <tr>
                <th className="px-3 py-2">TIP / EFECTIVO</th>
                <th className="px-3 py-2">GRUPO / RÉGIMEN</th>
                <th className="px-3 py-2 text-center">TURNOS (M / T)</th>
                <th className="px-3 py-2 text-center">H. ORD. ANUALES</th>
                <th className="px-3 py-2 text-center">ASUNTOS PROPIOS</th>
                <th className="px-3 py-2 text-center">VACACIONES</th>
                <th className="px-3 py-2 text-center">BAJAS / AUS.</th>
                <th className="px-3 py-2 text-center text-sky-300">FEST. TRAB.</th>
                <th className="px-3 py-2 text-center text-amber-300">FEST. LIBRANZA</th>
                <th className="px-3 py-2 text-right text-emerald-300">HORAS EXTRAS (h / €)</th>
              </tr>
            </thead>
            <tbody>
              {agentesOrdenados.map((ag) => {
                const r = ag.id ? contadoresAnio[ag.id] : undefined;
                const { textoCorto } = obtenerEtiquetaRegimen(ag, grupos, config);
                const otrasAus =
                  (r?.bajasIT ?? 0) +
                  (r?.comisionesCS ?? 0) +
                  (r?.excedenciasEX ?? 0) +
                  (r?.juiciosJ ?? 0);

                return (
                  <tr
                    key={ag.id}
                    className="border-b border-slate-800/50 hover:bg-indigo-500/5"
                  >
                    <td className="px-3 py-2">
                      <span className="text-indigo-300 font-bold mr-1.5">#{ag.placa}</span>
                      <span className="font-bold text-slate-100">{ag.nombre}</span>
                    </td>
                    <td className="px-3 py-2 text-[10px] text-slate-300">
                      {textoCorto}
                      {ag.turno_fijo_preferente && ag.turno_fijo_preferente !== 'AUTO'
                        ? ` · Solo ${ag.turno_fijo_preferente}`
                        : ''}
                      {ag.exento_cambio_ciclo ? ' · Sem. Fijas' : ''}
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span className="text-sky-300 font-bold">{r?.diasM ?? 0}M</span>
                      <span className="text-slate-600 mx-1">/</span>
                      <span className="text-amber-300 font-bold">{r?.diasT ?? 0}T</span>
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-slate-100">
                      {(r?.horasOrdinarias ?? 0).toFixed(0)} h
                    </td>
                    <td className="px-3 py-2 text-center">
                      <span
                        className={`font-bold ${
                          (r?.apRestantes ?? 0) <= 0 ? 'text-rose-400' : 'text-indigo-300'
                        }`}
                      >
                        {r?.apRestantes ?? ag.asuntos_propios_total} disp.
                      </span>{' '}
                      <span className="text-slate-500">
                        ({r?.apConsumidos ?? 0}/{ag.asuntos_propios_total})
                      </span>
                    </td>
                    <td className="px-3 py-2 text-center text-teal-300 font-bold">
                      {r?.vacacionesConsumidas ?? 0} / {ag.dias_vacaciones_total ?? 22}d
                    </td>
                    <td className="px-3 py-2 text-center text-rose-300">
                      {otrasAus > 0 ? `${otrasAus} d` : '—'}
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-sky-300">
                      {r?.festivosTrabajados.length ?? 0}
                    </td>
                    <td className="px-3 py-2 text-center font-bold text-amber-300">
                      {r?.festivosEnLibranza.length ?? 0}
                    </td>
                    <td className="px-3 py-2 text-right whitespace-nowrap">
                      <span
                        className={`font-bold ${
                          (r?.horasExtras ?? 0) > 0 ? 'text-emerald-300' : 'text-slate-500'
                        }`}
                      >
                        {(r?.horasExtras ?? 0).toFixed(1)}h · €{(r?.costeExtras ?? 0).toFixed(2)}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Nuevo Apartado: Control de Días Festivos (Trabajados vs Coincidencia con Libranza) */}
      <div className="bg-slate-900/50 border border-slate-800 rounded">
        <div className="px-4 py-2.5 bg-slate-900 border-b border-slate-800 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
          <div className="flex items-center gap-2">
            <CalendarCheck2 size={15} className="text-rose-400" />
            <h2 className="text-[11px] font-bold text-slate-200 uppercase tracking-widest">
              Control de Festivos Oficiales ({anioFiltro}) — Trabajados vs. Coincidencia con Libranza
            </h2>
          </div>

          <select
            aria-label="Filtrar festivos por agente"
            value={agenteFestivosId}
            onChange={(e) => setAgenteFestivosId(e.target.value)}
            className="bg-slate-950 border border-slate-700 rounded px-2.5 py-1 text-[10px] font-mono text-slate-200 outline-none"
          >
            <option value="ALL">TODOS LOS EFECTIVOS</option>
            {agentesOrdenados.map((a) => (
              <option key={a.id} value={a.id}>
                #{a.placa} · {a.nombre}
              </option>
            ))}
          </select>
        </div>

        <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-3 font-mono text-[10px]">
          {agentesFestivosFiltrados.map((ag) => {
            const r = ag.id ? contadoresAnio[ag.id] : undefined;
            const trabajados = r?.festivosTrabajados || [];
            const libranza = r?.festivosEnLibranza || [];

            return (
              <div
                key={ag.id}
                className="bg-slate-950/70 border border-slate-800 rounded p-3 space-y-2.5"
              >
                <div className="flex justify-between items-center border-b border-slate-800 pb-1.5">
                  <div>
                    <span className="text-indigo-300 font-bold mr-1.5">#{ag.placa}</span>
                    <span className="font-bold text-slate-100 text-xs">{ag.nombre}</span>
                  </div>
                  <div className="flex gap-2 text-[9px]">
                    <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30 font-bold">
                      {trabajados.length} trabajados
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-bold">
                      {libranza.length} en libranza
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <div className="text-[9px] font-bold text-sky-400 uppercase mb-1">
                      Días Festivos Trabajados
                    </div>
                    {trabajados.length > 0 ? (
                      <ul className="space-y-1">
                        {trabajados.map((f) => (
                          <li
                            key={f.fecha}
                            className="flex justify-between items-center bg-sky-500/10 border border-sky-500/20 rounded px-2 py-1"
                          >
                            <span className="text-slate-200 truncate mr-1">
                              <strong>{formatFechaVisual(f.fecha)}</strong> · {f.nombre}
                            </span>
                            <span className="text-sky-300 font-bold shrink-0">{f.turno}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-slate-500 italic">Ningún festivo trabajado</div>
                    )}
                  </div>

                  <div>
                    <div className="text-[9px] font-bold text-amber-400 uppercase mb-1">
                      Festivos en Libranza Semanal
                    </div>
                    {libranza.length > 0 ? (
                      <ul className="space-y-1">
                        {libranza.map((f) => (
                          <li
                            key={f.fecha}
                            className="flex justify-between items-center bg-amber-500/10 border border-amber-500/20 rounded px-2 py-1"
                          >
                            <span className="text-slate-200 truncate mr-1">
                              <strong>{formatFechaVisual(f.fecha)}</strong> · {f.nombre}
                            </span>
                            <span className="text-amber-300 font-bold shrink-0">L</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div className="text-slate-500 italic">Ningún festivo en libranza</div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
