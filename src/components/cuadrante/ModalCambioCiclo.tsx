import React from 'react';
import { ArrowLeftRight, Repeat } from 'lucide-react';
import { DefinicionCiclo, Grupo } from '../../types';

export interface ModalCambioCicloProps {
  open: boolean;
  onClose: () => void;
  grupos: Grupo[];
  catalogoCiclos: DefinicionCiclo[];
  anioActual: number;
  selectedGrupoCicloId: string;
  onSelectGrupoCiclo: (grupoId: string) => void;
  selectedCicloId: string;
  onCicloChange: (cicloId: string) => void;
  alcanceCiclo: 'anual' | 'permanente';
  onAlcanceChange: (alcance: 'anual' | 'permanente') => void;
  fechaCambioCiclo: string;
  onFechaChange: (v: string) => void;
  cambioCicloActivo: boolean;
  onActivoChange: (v: boolean) => void;
  guardandoCiclo: boolean;
  onSubmit: (e: React.FormEvent) => void;
}

export default function ModalCambioCiclo({
  open,
  onClose,
  grupos,
  catalogoCiclos,
  anioActual,
  selectedGrupoCicloId,
  onSelectGrupoCiclo,
  selectedCicloId,
  onCicloChange,
  alcanceCiclo,
  onAlcanceChange,
  fechaCambioCiclo,
  onFechaChange,
  cambioCicloActivo,
  onActivoChange,
  guardandoCiclo,
  onSubmit,
}: ModalCambioCicloProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-lg flex flex-col max-h-[92vh] overflow-y-auto">
        <div className="p-4 border-b border-slate-800 bg-slate-950/60">
          <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
            <Repeat size={16} className="text-indigo-400" /> Ciclo de Trabajo y Cambio de Ciclo
          </h2>
          <p className="text-[10px] font-mono text-slate-400 mt-0.5">
            Elige el ciclo de trabajo activo para los grupos (p. ej. 7x7 o un ciclo nuevo de {anioActual}) y la inversión post-vacacional.
          </p>
        </div>

        <form onSubmit={onSubmit} className="p-5 space-y-4">
          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
              Grupo Afectado
            </label>
            <select
              value={selectedGrupoCicloId}
              onChange={(e) => onSelectGrupoCiclo(e.target.value)}
              className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500"
            >
              {grupos.length > 1 && <option value="ALL">TODOS LOS GRUPOS</option>}
              {grupos.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          {/* Bloque 1: Tipo de Ciclo de Trabajo */}
          <div className="bg-slate-950 p-3.5 rounded border border-indigo-500/30 space-y-3">
            <label className="block text-[10px] font-bold text-indigo-300 uppercase tracking-widest">
              1. Ciclo de Trabajo del Catálogo
            </label>
            <select
              value={selectedCicloId}
              onChange={(e) => onCicloChange(e.target.value)}
              className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-2 text-[11px] font-mono font-bold text-slate-100 outline-none focus:border-indigo-500"
            >
              {catalogoCiclos.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => onAlcanceChange('anual')}
                className={`px-3 py-2 rounded border text-left font-mono text-[10px] transition-colors ${
                  alcanceCiclo === 'anual'
                    ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div>Desde 01/01/{anioActual}</div>
                <div className="text-[9px] font-normal opacity-80">
                  No altera años anteriores
                </div>
              </button>
              <button
                type="button"
                onClick={() => onAlcanceChange('permanente')}
                className={`px-3 py-2 rounded border text-left font-mono text-[10px] transition-colors ${
                  alcanceCiclo === 'permanente'
                    ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-bold'
                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <div>Ciclo base del grupo</div>
                <div className="text-[9px] font-normal opacity-80">
                  Predeterminado global
                </div>
              </button>
            </div>
          </div>

          {/* Bloque 2: Inversión de ciclo post-vacacional */}
          <div className="bg-slate-950 p-3.5 rounded border border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-amber-300 uppercase tracking-widest flex items-center gap-1.5">
                <ArrowLeftRight size={13} /> 2. Inversión de Ciclo Post-Vacacional
              </span>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={cambioCicloActivo}
                  onChange={(e) => onActivoChange(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-800 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-600" />
              </label>
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                Fecha de Entrada en Vigor
              </label>
              <input
                required
                type="date"
                value={fechaCambioCiclo}
                onChange={(e) => onFechaChange(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-amber-500 [color-scheme:dark]"
              />
            </div>

            <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
              {cambioCicloActivo
                ? '✓ Activado: Desde la fecha indicada se invierten las semanas de trabajo/descanso del grupo (respetando agentes exentos).'
                : '✗ Desactivado: El grupo mantiene su patrón continuo sin saltos.'}
            </p>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={guardandoCiclo}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-[10px] uppercase tracking-widest rounded transition-colors disabled:opacity-50"
            >
              {guardandoCiclo ? 'Guardando...' : 'Aplicar Cambios'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
