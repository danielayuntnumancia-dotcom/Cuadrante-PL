import React from 'react';
import { History, Plus, Trash2 } from 'lucide-react';
import { Grupo } from '../../types';

export interface TabVigenciasConfigProps {
  grupos: Grupo[];
  vigenciaGrupoId: string;
  setVigenciaGrupoId: (v: string) => void;
  vigenciaFechaDesde: string;
  setVigenciaFechaDesde: (v: string) => void;
  vigenciaDescripcion: string;
  setVigenciaDescripcion: (v: string) => void;
  vigenciaInvertirCiclo: boolean;
  setVigenciaInvertirCiclo: (v: boolean) => void;
  vigenciaDivisionMT: boolean;
  setVigenciaDivisionMT: (v: boolean) => void;
  vigenciaRotacionInvertida: boolean;
  setVigenciaRotacionInvertida: (v: boolean) => void;
  onAddVigencia: (e: React.FormEvent) => void;
  onRemoveVigencia: (grupoId: string, vigenciaId: string) => void;
  formatFechaVisual: (fechaISO?: string) => string;
}

export default function TabVigenciasConfig({
  grupos,
  vigenciaGrupoId,
  setVigenciaGrupoId,
  vigenciaFechaDesde,
  setVigenciaFechaDesde,
  vigenciaDescripcion,
  setVigenciaDescripcion,
  vigenciaInvertirCiclo,
  setVigenciaInvertirCiclo,
  vigenciaDivisionMT,
  setVigenciaDivisionMT,
  vigenciaRotacionInvertida,
  setVigenciaRotacionInvertida,
  onAddVigencia,
  onRemoveVigencia,
  formatFechaVisual,
}: TabVigenciasConfigProps) {
  return (
    <div className="space-y-6">
      <div className="bg-slate-900/50 p-5 rounded border border-slate-800 space-y-4">
        <div className="border-b border-slate-800 pb-3">
          <h2 className="text-[11px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
            <History size={15} className="text-indigo-400" /> Programación de Vigencias Temporales de Cuadrante
          </h2>
          <p className="text-[10px] font-mono text-slate-500">
            Añade cambios de ciclo o rotaciones indicando la fecha exacta en la que entran en vigor. Las fechas anteriores mantendrán su histórico intacto.
          </p>
        </div>

        <form onSubmit={onAddVigencia} className="bg-slate-950/80 p-4 rounded border border-slate-800/80 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                Grupo Afectado
              </label>
              <select
                value={vigenciaGrupoId}
                onChange={(e) => setVigenciaGrupoId(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-300 outline-none focus:border-indigo-500"
              >
                {grupos.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nombre.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                Entrada en Vigor (Desde)
              </label>
              <input
                required
                type="date"
                value={vigenciaFechaDesde}
                onChange={(e) => setVigenciaFechaDesde(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-300 outline-none focus:border-indigo-500 [color-scheme:dark]"
              />
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-500 uppercase tracking-widest mb-1">
                Descripción / Motivo
              </label>
              <input
                type="text"
                placeholder="Ej. Reincorporación post-verano / Cambio ciclo"
                value={vigenciaDescripcion}
                onChange={(e) => setVigenciaDescripcion(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-300 outline-none focus:border-indigo-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-800">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={vigenciaInvertirCiclo}
                onChange={(e) => setVigenciaInvertirCiclo(e.target.checked)}
                className="rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-0"
              />
              <span className="text-[10px] font-mono text-slate-300">
                Invertir ciclo 7x7 (Pares / Impares)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={vigenciaDivisionMT}
                onChange={(e) => setVigenciaDivisionMT(e.target.checked)}
                className="rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-0"
              />
              <span className="text-[10px] font-mono text-slate-300">
                Dividir Mañanas/Tardes (≥4 agentes)
              </span>
            </label>

            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={vigenciaRotacionInvertida}
                onChange={(e) => setVigenciaRotacionInvertida(e.target.checked)}
                className="rounded bg-slate-900 border-slate-700 text-indigo-600 focus:ring-0"
              />
              <span className="text-[10px] font-mono text-slate-300">
                Invertir orden inicial M/T
              </span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              className="bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase py-1.5 px-4 rounded flex items-center gap-1.5 transition-colors"
            >
              <Plus size={14} /> Registrar Vigencia Temporal
            </button>
          </div>
        </form>

        <div className="space-y-4 mt-4">
          {grupos.map((grupo) => (
            <div key={grupo.id} className="bg-slate-950 p-4 rounded border border-slate-800">
              <div className="flex justify-between items-center mb-3">
                <span className="text-[11px] font-bold text-indigo-400 font-mono">
                  {grupo.nombre.toUpperCase()}
                </span>
                <span className="text-[9px] font-mono text-slate-500">
                  {(grupo.vigencias || []).length} vigencias programadas
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left font-mono text-[10px] border-collapse">
                  <thead className="bg-slate-900 border-b border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-3 py-2 font-normal tracking-widest w-36">
                        DESDE (DD/MM/AAAA)
                      </th>
                      <th className="px-3 py-2 font-normal tracking-widest">DESCRIPCIÓN</th>
                      <th className="px-3 py-2 font-normal tracking-widest">INVERSIÓN CICLO</th>
                      <th className="px-3 py-2 font-normal tracking-widest">DIVISIÓN M/T</th>
                      <th className="px-3 py-2 font-normal tracking-widest text-right w-16">
                        ELIMINAR
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...(grupo.vigencias || [])]
                      .sort((a, b) => a.fecha_desde.localeCompare(b.fecha_desde))
                      .map((vigencia) => (
                        <tr
                          key={vigencia.id}
                          className="border-b border-slate-800/50 hover:bg-indigo-500/5"
                        >
                          <td className="px-3 py-2 text-indigo-400 font-bold">
                            {formatFechaVisual(vigencia.fecha_desde)}
                          </td>
                          <td className="px-3 py-2 text-slate-300">{vigencia.descripcion}</td>
                          <td className="px-3 py-2">
                            {vigencia.invertir_ciclo ? (
                              <span className="text-amber-400 font-bold">✓ Sí (Invertido)</span>
                            ) : (
                              <span className="text-slate-500">✗ Normal</span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            {vigencia.division_mt ? (
                              <span className="text-emerald-400">✓ Activa</span>
                            ) : (
                              <span className="text-slate-500">✗ No</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right">
                            <button
                              type="button"
                              onClick={() => onRemoveVigencia(grupo.id!, vigencia.id!)}
                              className="text-slate-500 hover:text-rose-400 p-1 transition-colors"
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    {(!grupo.vigencias || grupo.vigencias.length === 0) && (
                      <tr>
                        <td colSpan={5} className="px-3 py-3 text-center text-slate-500 text-[10px]">
                          Sin vigencias programadas (sigue el patrón base{' '}
                          {formatFechaVisual(grupo.patron_inicio)}).
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
