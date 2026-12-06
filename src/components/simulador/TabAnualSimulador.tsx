import React from 'react';
import { Agente, ConfiguracionAnual, Grupo } from '../../types';
import { obtenerEtiquetaRegimen, ResumenContadoresAgente } from '../../lib/scheduleEngine';

export interface TabAnualSimuladorProps {
  agentesOrdenados: Agente[];
  contadoresAnualesSim: Record<string, ResumenContadoresAgente>;
  grupos: Grupo[];
  config: ConfiguracionAnual;
}

export default function TabAnualSimulador({
  agentesOrdenados,
  contadoresAnualesSim,
  grupos,
  config,
}: TabAnualSimuladorProps) {
  return (
    <div className="bg-slate-900/50 border border-slate-800 rounded overflow-auto">
      <table className="w-full text-left font-mono text-[11px] border-collapse">
        <thead className="bg-slate-900 border-b border-slate-800 text-slate-400 text-[10px]">
          <tr>
            <th className="px-3 py-2.5">EFECTIVO</th>
            <th className="px-3 py-2.5">CONFIGURACIÓN SIMULADA</th>
            <th className="px-3 py-2.5 text-center text-sky-300">MAÑANAS (M)</th>
            <th className="px-3 py-2.5 text-center text-amber-300">TARDES (T)</th>
            <th className="px-3 py-2.5 text-center text-purple-300">NOCHES (N)</th>
            <th className="px-3 py-2.5 text-center">TOTAL JORNADAS</th>
            <th className="px-3 py-2.5 text-center text-indigo-300">HORAS ORDINARIAS</th>
            <th className="px-3 py-2.5 text-center text-teal-300">VACACIONES (V)</th>
            <th className="px-3 py-2.5 text-center">AP USADOS</th>
          </tr>
        </thead>
        <tbody>
          {agentesOrdenados.map((ag) => {
            const c = ag.id ? contadoresAnualesSim[ag.id] : undefined;
            const { textoCorto } = obtenerEtiquetaRegimen(ag, grupos, config);
            return (
              <tr key={ag.id} className="border-b border-slate-800/50 hover:bg-fuchsia-500/5">
                <td className="px-3 py-2.5">
                  <span className="text-indigo-300 font-bold mr-1.5">#{ag.placa}</span>
                  <span className="text-slate-100 font-bold">{ag.nombre}</span>
                </td>
                <td className="px-3 py-2.5 text-[10px] text-slate-300">
                  {textoCorto}
                  {ag.turno_fijo_preferente && ag.turno_fijo_preferente !== 'AUTO'
                    ? ` · Solo ${ag.turno_fijo_preferente}`
                    : ''}
                  {ag.exento_cambio_ciclo ? ' · Semanas Fijas' : ''}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-sky-300">
                  {c?.diasM ?? 0}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-amber-300">
                  {c?.diasT ?? 0}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-purple-300">
                  {c?.diasN ?? 0}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-slate-100">
                  {c?.diasTrabajados ?? 0}
                </td>
                <td className="px-3 py-2.5 text-center font-bold text-indigo-300">
                  {(c?.horasOrdinarias ?? 0).toFixed(1)} h
                </td>
                <td className="px-3 py-2.5 text-center text-teal-300 font-bold">
                  {c?.vacacionesConsumidas ?? 0} d
                </td>
                <td className="px-3 py-2.5 text-center text-slate-300">
                  {c?.apConsumidos ?? 0} / {ag.asuntos_propios_total}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
