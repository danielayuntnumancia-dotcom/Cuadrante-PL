import React, { useMemo, useState } from 'react';
import { Calendar, Plus, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { TurnoCicloTrabajo } from '../../types';

export interface PresetCompuesto {
  id: string;
  label: string;
  sublabel: string;
  pattern: (0 | 1)[];
}

export const PRESETS_COMPUESTOS: PresetCompuesto[] = [
  {
    id: 'q3',
    label: 'Q3 (21 días / 3 sem)',
    sublabel: '12 servicios · ~208,5 turnos/año',
    pattern: [1, 1, 0, 0, 1, 1, 1, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 0, 0],
  },
  {
    id: 'q5',
    label: 'Q5 (35 días / 5 sem)',
    sublabel: '20 servicios · ~208,5 turnos/año',
    pattern: [
      1, 1, 1, 0, 0, 1, 1,
      0, 0, 0, 0, 0, 1, 1,
      1, 1, 1, 1, 1, 0, 0,
      1, 1, 1, 1, 0, 0, 0,
      0, 1, 1, 1, 1, 0, 0,
    ],
  },
  {
    id: '323222',
    label: '3-2 / 3-2 / 2-2 (14 días)',
    sublabel: '8 servicios · ~208,5 turnos/año',
    pattern: [1, 1, 1, 0, 0, 1, 1, 1, 0, 0, 1, 1, 0, 0],
  },
  {
    id: '4243',
    label: '4-2 / 4-3 (13 días)',
    sublabel: '8 servicios · ~224,6 turnos/año',
    pattern: [1, 1, 1, 1, 0, 0, 1, 1, 1, 1, 0, 0, 0],
  },
];

function calcularMaxRachaTrabajo(pattern: (0 | 1)[]): number {
  if (pattern.length === 0) return 0;
  if (pattern.every((d) => d === 1)) return pattern.length;
  // Duplicamos el patrón para capturar rachas que cruzan el final e inicio del ciclo
  const doble = [...pattern, ...pattern];
  let max = 0;
  let actual = 0;
  for (const d of doble) {
    if (d === 1) {
      actual += 1;
      if (actual > max) max = actual;
    } else {
      actual = 0;
    }
  }
  return Math.min(max, pattern.length);
}

export interface EditorCicloCompuestoProps {
  pattern: (0 | 1)[];
  turnoTrabajo: TurnoCicloTrabajo;
  onChangePattern: (nuevo: (0 | 1)[]) => void;
  onChangeTurno: (turno: TurnoCicloTrabajo) => void;
}

export default function EditorCicloCompuesto({
  pattern,
  turnoTrabajo,
  onChangePattern,
  onChangeTurno,
}: EditorCicloCompuestoProps) {
  const [diasTramo, setDiasTramo] = useState<number>(3);
  const [tramoStack, setTramoStack] = useState<number[]>([]);

  const stats = useMemo(() => {
    const n = pattern.length;
    const diasTrabajo = pattern.filter((d) => d === 1).length;
    const semanas = (n / 7).toFixed(1).replace(/\.0$/, '');
    const serviciosAnuales = n > 0 ? (diasTrabajo / n) * 365 : 0;
    const horasBrutasAnuales = serviciosAnuales * 8;
    const maxRacha = calcularMaxRachaTrabajo(pattern);
    return { n, diasTrabajo, semanas, serviciosAnuales, horasBrutasAnuales, maxRacha };
  }, [pattern]);

  const semanasAgrupadas = useMemo(() => {
    const rows: { weekIdx: number; items: { idx: number; val: 0 | 1 }[] }[] = [];
    for (let i = 0; i < pattern.length; i += 7) {
      rows.push({
        weekIdx: Math.floor(i / 7) + 1,
        items: pattern.slice(i, i + 7).map((val, offset) => ({ idx: i + offset, val })),
      });
    }
    return rows;
  }, [pattern]);

  const handleAddTramo = (valor: 0 | 1) => {
    const count = Math.max(1, Math.min(31, diasTramo || 1));
    const bloque = Array.from({ length: count }, () => valor);
    setTramoStack((prev) => [...prev, count]);
    onChangePattern([...pattern, ...bloque]);
  };

  const handleUndoTramo = () => {
    if (tramoStack.length === 0) return;
    const lastLen = tramoStack[tramoStack.length - 1];
    if (pattern.length - lastLen < 1) return;
    setTramoStack((prev) => prev.slice(0, -1));
    onChangePattern(pattern.slice(0, pattern.length - lastLen));
  };

  const handleAplicarPreset = (presetPattern: (0 | 1)[]) => {
    setTramoStack([]);
    onChangePattern([...presetPattern]);
  };

  const handleAddSemana = () => {
    setTramoStack([]);
    onChangePattern([...pattern, 0, 0, 0, 0, 0, 0, 0]);
  };

  const handleRemoveUltimaSemana = () => {
    if (pattern.length <= 7) return;
    const resto = pattern.length % 7 === 0 ? 7 : pattern.length % 7;
    setTramoStack([]);
    onChangePattern(pattern.slice(0, pattern.length - resto));
  };

  const handleInvertirDias = () => {
    onChangePattern(pattern.map((d) => (d === 1 ? 0 : 1)));
  };

  return (
    <div className="space-y-4 bg-slate-950/70 p-4 rounded border border-indigo-500/30">
      {/* Fila 1: Presets + Turno base */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex-1 space-y-1.5">
          <span className="text-[9px] font-bold text-indigo-300 uppercase tracking-widest flex items-center gap-1.5">
            <Sparkles size={11} /> Cargar Plantilla Base (Presets)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS_COMPUESTOS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => handleAplicarPreset(p.pattern)}
                title={p.sublabel}
                className="px-2.5 py-1.5 rounded bg-slate-900 hover:bg-indigo-500/20 border border-slate-700 hover:border-indigo-400 text-[10px] font-mono text-slate-200 transition-colors text-left"
              >
                <div className="font-bold text-indigo-300">{p.label}</div>
                <div className="text-[8px] text-slate-400">{p.sublabel}</div>
              </button>
            ))}
          </div>
        </div>

        <div className="w-full lg:w-56 shrink-0">
          <label className="block text-[9px] font-bold text-sky-400 uppercase mb-1">
            Turno en Días de Trabajo
          </label>
          <select
            value={turnoTrabajo}
            onChange={(e) => onChangeTurno(e.target.value as TurnoCicloTrabajo)}
            className="w-full bg-slate-900 border border-slate-700 rounded px-2.5 py-1.5 text-[10px] text-slate-200 font-bold"
          >
            <option value="AUTO">DINÁMICO M/T (SEGÚN GRUPO)</option>
            <option value="M">SIEMPRE MAÑANA (M)</option>
            <option value="T">SIEMPRE TARDE (T)</option>
            <option value="N">SIEMPRE NOCHE (N)</option>
          </select>
        </div>
      </div>

      {/* Fila 2: Constructor por tramos + Controles de semana */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/70 p-2.5 rounded border border-slate-800">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[9px] font-bold text-slate-400 uppercase mr-1">
            Constructor por tramos:
          </span>
          <input
            type="number"
            min={1}
            max={21}
            value={diasTramo}
            onChange={(e) => setDiasTramo(Math.max(1, parseInt(e.target.value, 10) || 1))}
            className="w-12 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-center text-[11px] font-bold text-slate-100"
            aria-label="Número de días del tramo"
          />
          <button
            type="button"
            onClick={() => handleAddTramo(1)}
            className="px-2.5 py-1 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[10px] font-bold inline-flex items-center gap-1"
          >
            <Plus size={11} /> Trabajo ({diasTramo}d)
          </button>
          <button
            type="button"
            onClick={() => handleAddTramo(0)}
            className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-300 text-[10px] font-bold inline-flex items-center gap-1"
          >
            <Plus size={11} /> Libre ({diasTramo}d)
          </button>
          {tramoStack.length > 0 && (
            <button
              type="button"
              onClick={handleUndoTramo}
              className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-[10px] font-bold inline-flex items-center gap-1"
            >
              <RotateCcw size={11} /> Deshacer tramo
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddSemana}
            className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-indigo-300 text-[10px] font-bold"
          >
            + Añadir semana (7d)
          </button>
          <button
            type="button"
            disabled={pattern.length <= 7}
            onClick={handleRemoveUltimaSemana}
            className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 disabled:opacity-40 border border-slate-700 text-rose-300 text-[10px] font-bold inline-flex items-center gap-1"
          >
            <Trash2 size={10} /> Quitar última
          </button>
          <button
            type="button"
            onClick={handleInvertirDias}
            className="px-2 py-1 rounded bg-slate-950 hover:bg-slate-800 border border-slate-700 text-amber-300 text-[10px] font-bold"
          >
            Invertir días
          </button>
        </div>
      </div>

      {/* Fila 3: Cuadrícula visual semanal editable (D1..DN en 7 columnas) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
          <span className="flex items-center gap-1 font-bold uppercase">
            <Calendar size={11} className="text-indigo-400" /> Cuadrícula Semanal Editable (clic para alternar Trabajo / Libre)
          </span>
          <span>Verde = Trabajo (1) · Gris = Libre (0)</span>
        </div>

        <div className="space-y-1.5 overflow-x-auto">
          {semanasAgrupadas.map((sem) => (
            <div key={sem.weekIdx} className="flex items-center gap-2 min-w-[440px]">
              <span className="w-12 text-[9px] font-mono font-bold text-slate-500 uppercase shrink-0">
                Sem {sem.weekIdx}
              </span>
              <div className="grid grid-cols-7 gap-1.5 flex-1">
                {sem.items.map(({ idx, val }) => {
                  const colPos = idx % 7;
                  const esFindeRel = colPos === 5 || colPos === 6;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const copia = [...pattern];
                        copia[idx] = val === 1 ? 0 : 1;
                        onChangePattern(copia);
                      }}
                      className={`py-1.5 px-1 rounded border text-center font-mono transition-all ${
                        val === 1
                          ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-200 hover:bg-emerald-500/30 font-bold'
                          : esFindeRel
                          ? 'bg-slate-900/90 border-amber-500/20 text-slate-500 hover:text-slate-300'
                          : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <div className="text-[8px] opacity-75">D{idx + 1}</div>
                      <div className="text-[11px]">{val === 1 ? 'T' : 'L'}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Fila 4: Resumen automático en vivo */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-2 border-t border-slate-800 font-mono">
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-[8px] text-slate-400 uppercase">Duración Total</div>
          <div className="text-xs font-bold text-slate-100 mt-0.5">
            {stats.n} días / {stats.semanas} sem
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-[8px] text-slate-400 uppercase">Días Trabajo / Ciclo</div>
          <div className="text-xs font-bold text-emerald-300 mt-0.5">
            {stats.diasTrabajo} de {stats.n}
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-[8px] text-slate-400 uppercase">Servicios / Año (Est.)</div>
          <div className="text-xs font-bold text-indigo-300 mt-0.5">
            {stats.serviciosAnuales.toFixed(1)} turnos
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-[8px] text-slate-400 uppercase">Horas Brutas / Año</div>
          <div className="text-xs font-bold text-sky-300 mt-0.5">
            {stats.horasBrutasAnuales.toFixed(0)} h
          </div>
        </div>
        <div className="bg-slate-900 border border-slate-800 rounded p-2">
          <div className="text-[8px] text-slate-400 uppercase">Racha Máx. Trabajo</div>
          <div
            className={`text-xs font-bold mt-0.5 ${
              stats.maxRacha > 7 ? 'text-amber-300' : 'text-slate-100'
            }`}
          >
            {stats.maxRacha} días seguidos
          </div>
        </div>
      </div>
    </div>
  );
}
