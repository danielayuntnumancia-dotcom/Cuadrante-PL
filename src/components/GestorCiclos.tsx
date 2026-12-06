import React, { useState } from 'react';
import {
  DefinicionCiclo,
  DiaSemana,
  ModoCadenciaCiclo,
  PasoSecuenciaCiclo,
  TurnoCicloTrabajo,
} from '../types';
import { catalogoCiclosPorDefecto } from '../lib/scheduleEngine';
import EditorCicloCompuesto, { PRESETS_COMPUESTOS } from './ciclos/EditorCicloCompuesto';
import {
  Repeat,
  Plus,
  Trash2,
  RotateCcw,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';

interface GestorCiclosProps {
  ciclos: DefinicionCiclo[];
  onChange: (nuevos: DefinicionCiclo[]) => void;
  anioLabel?: string;
  cicloActivoAnioId?: string;
  onActivarParaAnio?: (ciclo: DefinicionCiclo) => Promise<void> | void;
}

const DIAS_LISTA: { key: DiaSemana; abrev: string; label: string }[] = [
  { key: 'lunes', abrev: 'L', label: 'Lunes' },
  { key: 'martes', abrev: 'M', label: 'Martes' },
  { key: 'miercoles', abrev: 'X', label: 'Miércoles' },
  { key: 'jueves', abrev: 'J', label: 'Jueves' },
  { key: 'viernes', abrev: 'V', label: 'Viernes' },
  { key: 'sabado', abrev: 'S', label: 'Sábado' },
  { key: 'domingo', abrev: 'D', label: 'Domingo' },
];

const ORDEN_PASOS: PasoSecuenciaCiclo[] = ['AUTO', 'M', 'T', 'N', 'L'];

const PRESETS_RAPIDOS: Omit<DefinicionCiclo, 'id'>[] = [
  {
    nombre: 'Ciclo 6x6 Policial',
    modo: 'bloques',
    dias_trabajo: 6,
    dias_descanso: 6,
    turno_trabajo: 'AUTO',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
  {
    nombre: 'Ciclo 5x5 Policial',
    modo: 'bloques',
    dias_trabajo: 5,
    dias_descanso: 5,
    turno_trabajo: 'AUTO',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
  {
    nombre: 'Ciclo 4x4 Policial',
    modo: 'bloques',
    dias_trabajo: 4,
    dias_descanso: 4,
    turno_trabajo: 'AUTO',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
  {
    nombre: 'Ciclo 6x4 Policial',
    modo: 'bloques',
    dias_trabajo: 6,
    dias_descanso: 4,
    turno_trabajo: 'AUTO',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
  {
    nombre: 'Q5 con Noches (2M-2T-2N-4L)',
    modo: 'secuencia',
    secuencia: ['M', 'M', 'T', 'T', 'N', 'N', 'L', 'L', 'L', 'L'],
    turno_trabajo: 'AUTO',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
  {
    nombre: 'Fijo Fines de Semana (S-D)',
    modo: 'semanal',
    dias_semana_activos: ['sabado', 'domingo'],
    turno_trabajo: 'M',
    trabaja_festivos: true,
    trabaja_sabados: true,
    trabaja_domingos: true,
    suma_operativo_grupo: true,
  },
];

export default function GestorCiclos({
  ciclos,
  onChange,
  anioLabel,
  cicloActivoAnioId,
  onActivarParaAnio,
}: GestorCiclosProps) {
  const [selectedId, setSelectedId] = useState<string>(ciclos[0]?.id || '7x7_grupo');

  const cicloActivo =
    ciclos.find((c) => c.id === selectedId) || ciclos[0] || catalogoCiclosPorDefecto()[0];

  const actualizarCiclo = (patch: Partial<DefinicionCiclo>) => {
    const nuevos = ciclos.map((c) =>
      c.id === cicloActivo.id ? { ...c, ...patch } : c
    );
    onChange(nuevos);
  };

  const handleCrearDesdePreset = (preset?: Omit<DefinicionCiclo, 'id'>) => {
    const idNuevo = `ciclo_${Date.now()}`;
    const nuevo: DefinicionCiclo = preset
      ? { ...JSON.parse(JSON.stringify(preset)), id: idNuevo }
      : {
          id: idNuevo,
          nombre: `Nuevo Ciclo ${ciclos.length + 1}`,
          modo: 'bloques',
          dias_trabajo: 6,
          dias_descanso: 6,
          turno_trabajo: 'AUTO',
          trabaja_festivos: true,
          trabaja_sabados: true,
          trabaja_domingos: true,
          suma_operativo_grupo: true,
        };
    onChange([...ciclos, nuevo]);
    setSelectedId(idNuevo);
  };

  const handleRestaurarBase = (id: string) => {
    const original = catalogoCiclosPorDefecto().find((b) => b.id === id);
    if (!original) return;
    if (!confirm(`¿Restaurar "${original.nombre}" a sus parámetros iniciales?`)) return;
    onChange(ciclos.map((c) => (c.id === id ? { ...original } : c)));
  };

  const handleEliminar = (id: string) => {
    const target = ciclos.find((c) => c.id === id);
    if (!target || target.es_sistema) return;
    if (!confirm(`¿Eliminar el ciclo "${target.nombre}"?`)) return;
    const restantes = ciclos.filter((c) => c.id !== id);
    onChange(restantes);
    setSelectedId(restantes[0]?.id || '7x7_grupo');
  };

  const toggleDiaSemanal = (dia: DiaSemana) => {
    const actuales = new Set(
      cicloActivo.dias_semana_activos || [
        'lunes',
        'martes',
        'miercoles',
        'jueves',
        'viernes',
      ]
    );
    if (actuales.has(dia)) actuales.delete(dia);
    else actuales.add(dia);

    const lista = DIAS_LISTA.map((d) => d.key).filter((k) => actuales.has(k));
    actualizarCiclo({
      dias_semana_activos: lista,
      ...(dia === 'sabado' ? { trabaja_sabados: lista.includes('sabado') } : {}),
      ...(dia === 'domingo' ? { trabaja_domingos: lista.includes('domingo') } : {}),
    });
  };

  const secuenciaActual: PasoSecuenciaCiclo[] =
    cicloActivo.secuencia && cicloActivo.secuencia.length > 0
      ? cicloActivo.secuencia
      : ['AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO', 'AUTO', 'L', 'L', 'L', 'L', 'L', 'L', 'L'];

  return (
    <div className="space-y-4 font-mono text-[11px]">
      {/* Barra de plantillas rápidas */}
      <div className="bg-slate-950/70 border border-slate-800 rounded p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-bold text-indigo-300 uppercase flex items-center gap-1 mr-1">
            <Sparkles size={13} /> Plantillas 1-Clic:
          </span>
          {PRESETS_RAPIDOS.map((p) => (
            <button
              key={p.nombre}
              type="button"
              onClick={() => handleCrearDesdePreset(p)}
              className="px-2 py-1 rounded bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-indigo-300 border border-slate-700/80 text-[10px] transition-colors"
            >
              + {p.nombre}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => handleCrearDesdePreset()}
          className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase tracking-widest flex items-center gap-1.5"
        >
          <Plus size={13} /> Crear Ciclo en Blanco
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Lista lateral de todos los ciclos (existentes + creados) */}
        <div className="lg:col-span-4 space-y-2">
          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest px-1">
            Ciclos Disponibles ({ciclos.length}) — Selecciona para editar
          </div>
          {ciclos.map((c) => {
            const isSel = c.id === cicloActivo.id;
            const descModo =
              c.type === 'compound' && c.pattern?.length
                ? `Compuesto ${c.pattern.length} días (${c.pattern.filter((d) => d === 1).length}T / ${c.pattern.filter((d) => d === 0).length}L)`
                : c.modo === 'bloques'
                ? `${c.dias_trabajo || 7}×${c.dias_descanso || 7} bloques (${c.turno_trabajo})`
                : c.modo === 'semanal'
                ? `Semanal ${(c.dias_semana_activos || []).length}d/sem (${c.turno_trabajo})`
                : `Secuencia ${(c.secuencia || []).length} días`;

            return (
              <div
                key={c.id}
                onClick={() => setSelectedId(c.id)}
                className={`p-3 rounded border cursor-pointer transition-all flex justify-between items-start gap-2 ${
                  isSel
                    ? 'bg-indigo-500/15 border-indigo-500 text-slate-100'
                    : 'bg-slate-950/70 border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="font-bold text-xs flex items-center gap-1.5">
                    <Repeat size={12} className="text-indigo-400 shrink-0" />
                    <span>{c.nombre}</span>
                    {c.es_sistema && (
                      <span className="text-[8px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-slate-700 uppercase">
                        Base Editable
                      </span>
                    )}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-1">{descModo}</div>
                  <div className="flex flex-wrap gap-1 mt-1.5 text-[8px]">
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        c.trabaja_festivos
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                      }`}
                    >
                      Festivos: {c.trabaja_festivos ? 'SÍ' : 'LIBRA'}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border ${
                        c.trabaja_sabados && c.trabaja_domingos
                          ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
                          : !c.trabaja_sabados && !c.trabaja_domingos
                          ? 'bg-rose-500/10 text-rose-300 border-rose-500/30'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      Finde: S({c.trabaja_sabados ? 'Sí' : 'No'}) · D(
                      {c.trabaja_domingos ? 'Sí' : 'No'})
                    </span>
                  </div>
                </div>

                {!c.es_sistema && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleEliminar(c.id);
                    }}
                    className="p-1 text-slate-500 hover:text-rose-400"
                    title="Eliminar ciclo personalizado"
                  >
                    <Trash2 size={13} />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Panel derecho de Edición Completa del Ciclo Seleccionado */}
        <div className="lg:col-span-8 bg-slate-900/60 border border-slate-800 rounded p-5 space-y-5">
          <div className="flex flex-wrap justify-between items-center gap-2 border-b border-slate-800 pb-3">
            <div>
              <h3 className="text-xs font-bold text-slate-100 uppercase tracking-widest">
                Editando: {cicloActivo.nombre}
              </h3>
              <p className="text-[10px] text-slate-400">
                Cualquier ajuste aquí se aplica automáticamente a los grupos y efectivos que tengan asignado este ciclo.
              </p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {onActivarParaAnio && (
                <button
                  type="button"
                  onClick={() => onActivarParaAnio(cicloActivo)}
                  className={`px-3 py-1 rounded text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5 border transition-colors ${
                    cicloActivoAnioId === cicloActivo.id
                      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-500'
                  }`}
                >
                  <CheckCircle2 size={12} />
                  {cicloActivoAnioId === cicloActivo.id
                    ? `Activo en ${anioLabel || 'grupos'}`
                    : `Establecer activo para ${anioLabel || 'grupos'}`}
                </button>
              )}
              {cicloActivo.es_sistema && (
                <button
                  type="button"
                  onClick={() => handleRestaurarBase(cicloActivo.id)}
                  className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700 text-[10px] flex items-center gap-1"
                >
                  <RotateCcw size={12} /> Restaurar Original
                </button>
              )}
            </div>
          </div>

          {/* Nombre y Modo */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                Nombre del Ciclo
              </label>
              <input
                type="text"
                value={cicloActivo.nombre}
                onChange={(e) => actualizarCiclo({ nombre: e.target.value })}
                className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
              />
            </div>

            <div>
              <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                Tipo de Ciclo
              </label>
              <div className="grid grid-cols-2 gap-1.5 mb-2">
                <button
                  type="button"
                  onClick={() =>
                    actualizarCiclo({
                      type: 'simple',
                      modo: cicloActivo.modo || 'bloques',
                    })
                  }
                  className={`px-2.5 py-1.5 rounded border text-[10px] font-bold uppercase transition-colors ${
                    cicloActivo.type !== 'compound'
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Ciclo Simple
                </button>
                <button
                  type="button"
                  onClick={() =>
                    actualizarCiclo({
                      type: 'compound',
                      pattern:
                        cicloActivo.pattern && cicloActivo.pattern.length > 0
                          ? cicloActivo.pattern
                          : [...PRESETS_COMPUESTOS[0].pattern],
                    })
                  }
                  className={`px-2.5 py-1.5 rounded border text-[10px] font-bold uppercase transition-colors ${
                    cicloActivo.type === 'compound'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Ciclo Compuesto
                </button>
              </div>
              {cicloActivo.type !== 'compound' && (
                <select
                  value={cicloActivo.modo}
                  onChange={(e) => {
                    const modo = e.target.value as ModoCadenciaCiclo;
                    actualizarCiclo({
                      type: 'simple',
                      modo,
                      ...(modo === 'bloques' && !cicloActivo.dias_trabajo
                        ? { dias_trabajo: 7, dias_descanso: 7 }
                        : {}),
                      ...(modo === 'semanal' && !cicloActivo.dias_semana_activos
                        ? {
                            dias_semana_activos: [
                              'lunes',
                              'martes',
                              'miercoles',
                              'jueves',
                              'viernes',
                            ],
                          }
                        : {}),
                      ...(modo === 'secuencia' && !cicloActivo.secuencia
                        ? { secuencia: secuenciaActual }
                        : {}),
                    });
                  }}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-slate-200 outline-none focus:border-indigo-500"
                >
                  <option value="bloques">
                    BLOQUES TRABAJO × DESCANSO (Ej. 7x7, 6x6, 5x5)
                  </option>
                  <option value="semanal">
                    DÍAS DE LA SEMANA FIJOS (Ej. L-V, L-S, S-D)
                  </option>
                  <option value="secuencia">
                    SECUENCIA DÍA A DÍA PERSONALIZADA (Ej. MMTTNNLLLL)
                  </option>
                </select>
              )}
            </div>
          </div>

          {/* Configuración específica según modo */}
          {cicloActivo.type === 'compound' && (
            <EditorCicloCompuesto
              pattern={
                cicloActivo.pattern && cicloActivo.pattern.length > 0
                  ? cicloActivo.pattern
                  : [...PRESETS_COMPUESTOS[0].pattern]
              }
              turnoTrabajo={cicloActivo.turno_trabajo || 'AUTO'}
              onChangePattern={(nuevo) => actualizarCiclo({ pattern: nuevo, type: 'compound' })}
              onChangeTurno={(turno) => actualizarCiclo({ turno_trabajo: turno })}
            />
          )}

          {cicloActivo.type !== 'compound' && cicloActivo.modo === 'bloques' && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/70 p-4 rounded border border-slate-800">
              <div>
                <label className="block text-[9px] font-bold text-emerald-400 uppercase mb-1">
                  Días Seguidos de Trabajo
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={cicloActivo.dias_trabajo ?? 7}
                  onChange={(e) =>
                    actualizarCiclo({
                      dias_trabajo: Math.max(1, parseInt(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-slate-100 font-bold"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-amber-400 uppercase mb-1">
                  Días Seguidos de Descanso
                </label>
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={cicloActivo.dias_descanso ?? 7}
                  onChange={(e) =>
                    actualizarCiclo({
                      dias_descanso: Math.max(1, parseInt(e.target.value) || 1),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-3 py-1.5 text-slate-100 font-bold"
                />
              </div>
              <div>
                <label className="block text-[9px] font-bold text-sky-400 uppercase mb-1">
                  Turno en Días de Trabajo
                </label>
                <select
                  value={cicloActivo.turno_trabajo || 'AUTO'}
                  onChange={(e) =>
                    actualizarCiclo({
                      turno_trabajo: e.target.value as TurnoCicloTrabajo,
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded px-2 py-1.5 text-slate-200"
                >
                  <option value="AUTO">DINÁMICO M/T (SEGÚN GRUPO)</option>
                  <option value="M">SIEMPRE MAÑANA (M)</option>
                  <option value="T">SIEMPRE TARDE (T)</option>
                  <option value="N">SIEMPRE NOCHE (N)</option>
                </select>
              </div>
            </div>
          )}

          {cicloActivo.type !== 'compound' && cicloActivo.modo === 'semanal' && (
            <div className="space-y-3 bg-slate-950/70 p-4 rounded border border-slate-800">
              <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2">
                <span className="text-[10px] font-bold text-slate-300 uppercase">
                  Marca qué días de la semana trabaja este ciclo:
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[9px] text-slate-400 uppercase">Turno:</span>
                  <select
                    value={cicloActivo.turno_trabajo || 'M'}
                    onChange={(e) =>
                      actualizarCiclo({
                        turno_trabajo: e.target.value as TurnoCicloTrabajo,
                      })
                    }
                    className="bg-slate-900 border border-slate-700 rounded px-2.5 py-1 text-[10px] font-bold text-sky-300"
                  >
                    <option value="M">FIJO MAÑANA (M)</option>
                    <option value="T">FIJO TARDE (T)</option>
                    <option value="N">FIJO NOCHE (N)</option>
                    <option value="AUTO">DINÁMICO M/T</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-7 gap-2">
                {DIAS_LISTA.map((d) => {
                  const activo = (
                    cicloActivo.dias_semana_activos || [
                      'lunes',
                      'martes',
                      'miercoles',
                      'jueves',
                      'viernes',
                    ]
                  ).includes(d.key);
                  return (
                    <button
                      key={d.key}
                      type="button"
                      onClick={() => toggleDiaSemanal(d.key)}
                      className={`py-2.5 px-1 rounded border text-center transition-all ${
                        activo
                          ? 'bg-indigo-600/25 border-indigo-400 text-white font-bold'
                          : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      <div className="text-xs">{d.abrev}</div>
                      <div className="text-[8px] mt-0.5">{activo ? 'TRABAJA' : 'LIBRA'}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {cicloActivo.type !== 'compound' && cicloActivo.modo === 'secuencia' && (
            <div className="space-y-3 bg-slate-950/70 p-4 rounded border border-slate-800">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <span className="text-[10px] font-bold text-slate-300 uppercase">
                  Secuencia ({secuenciaActual.length} días) — Pulsa cada día para cambiar turno:
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      if (secuenciaActual.length > 2) {
                        actualizarCiclo({ secuencia: secuenciaActual.slice(0, -1) });
                      }
                    }}
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-slate-300 text-[10px]"
                  >
                    - Quitar Día
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      actualizarCiclo({ secuencia: [...secuenciaActual, 'L'] })
                    }
                    className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-indigo-300 text-[10px]"
                  >
                    + Añadir Día
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-5 sm:grid-cols-7 md:grid-cols-10 gap-1.5">
                {secuenciaActual.map((paso, idx) => {
                  const color =
                    paso === 'M'
                      ? 'bg-sky-500/20 border-sky-500/50 text-sky-300'
                      : paso === 'T'
                      ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                      : paso === 'N'
                      ? 'bg-purple-500/20 border-purple-500/50 text-purple-300'
                      : paso === 'AUTO'
                      ? 'bg-indigo-500/20 border-indigo-500/50 text-indigo-300'
                      : 'bg-slate-900 border-slate-800 text-slate-500';
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        const next =
                          ORDEN_PASOS[
                            (ORDEN_PASOS.indexOf(paso) + 1) % ORDEN_PASOS.length
                          ];
                        const copia = [...secuenciaActual];
                        copia[idx] = next;
                        actualizarCiclo({ secuencia: copia });
                      }}
                      className={`p-2 rounded border text-center font-bold transition-colors ${color}`}
                    >
                      <div className="text-[8px] opacity-70">D{idx + 1}</div>
                      <div className="text-[10px]">{paso === 'AUTO' ? 'M/T' : paso}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reglas de Festivos, Sábados, Domingos y Cómputo M/T */}
          <div className="space-y-2.5">
            <h4 className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
              Comportamiento en Festivos, Fines de Semana y Patrullas
            </h4>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded border border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-200 block text-[10px] uppercase">
                    ¿Trabaja en Festivos Oficiales?
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {cicloActivo.trabaja_festivos
                      ? 'Trabaja normal aunque sea festivo'
                      : 'Pasa automáticamente a Libre (L) en los 14 festivos'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cicloActivo.trabaja_festivos}
                  onChange={(e) =>
                    actualizarCiclo({ trabaja_festivos: e.target.checked })
                  }
                  className="w-4 h-4 accent-indigo-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded border border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-200 block text-[10px] uppercase">
                    ¿Suma efectivo al reparto M/T (`≥ 4`)?
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {cicloActivo.suma_operativo_grupo
                      ? 'Sí cuenta para completar binomios 2M / 2T'
                      : 'No cuenta en patrulla (puesto independiente)'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cicloActivo.suma_operativo_grupo}
                  onChange={(e) =>
                    actualizarCiclo({ suma_operativo_grupo: e.target.checked })
                  }
                  className="w-4 h-4 accent-indigo-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded border border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-200 block text-[10px] uppercase">
                    ¿Trabaja los Sábados?
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {cicloActivo.trabaja_sabados
                      ? 'Sí trabaja si su ciclo cae en sábado'
                      : 'Siempre libra los sábados'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cicloActivo.trabaja_sabados}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const semActivos = new Set(cicloActivo.dias_semana_activos || []);
                    if (checked) semActivos.add('sabado');
                    else semActivos.delete('sabado');
                    actualizarCiclo({
                      trabaja_sabados: checked,
                      ...(cicloActivo.modo === 'semanal'
                        ? {
                            dias_semana_activos: DIAS_LISTA.map((d) => d.key).filter((k) =>
                              semActivos.has(k)
                            ),
                          }
                        : {}),
                    });
                  }}
                  className="w-4 h-4 accent-indigo-500"
                />
              </label>

              <label className="flex items-center justify-between gap-3 bg-slate-950 p-3 rounded border border-slate-800 cursor-pointer">
                <div>
                  <span className="font-bold text-slate-200 block text-[10px] uppercase">
                    ¿Trabaja los Domingos?
                  </span>
                  <span className="text-[9px] text-slate-400">
                    {cicloActivo.trabaja_domingos
                      ? 'Sí trabaja si su ciclo cae en domingo'
                      : 'Siempre libra los domingos'}
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={cicloActivo.trabaja_domingos}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    const semActivos = new Set(cicloActivo.dias_semana_activos || []);
                    if (checked) semActivos.add('domingo');
                    else semActivos.delete('domingo');
                    actualizarCiclo({
                      trabaja_domingos: checked,
                      ...(cicloActivo.modo === 'semanal'
                        ? {
                            dias_semana_activos: DIAS_LISTA.map((d) => d.key).filter((k) =>
                              semActivos.has(k)
                            ),
                          }
                        : {}),
                    });
                  }}
                  className="w-4 h-4 accent-indigo-500"
                />
              </label>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
