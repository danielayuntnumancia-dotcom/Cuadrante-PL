import React, { useEffect, useMemo, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { format, parseISO } from 'date-fns';
import { Edit3, Eraser, Loader2, Pencil, Trash2, X } from 'lucide-react';
import {
  Agente,
  AusenciaJustificada,
  ConfiguracionAnual,
  ServicioExtraordinario,
  TipoAusencia,
} from '../../types';
import { calcularCosteExtra, CeldaResuelta, toFechaISO } from '../../lib/scheduleEngine';

export const CODIGOS_RAPIDOS_CELDA: { codigo: string; label: string; color: string }[] = [
  { codigo: 'M', label: 'Mañana', color: 'border-sky-500/40 bg-sky-500/15 text-sky-300 hover:bg-sky-500/25' },
  { codigo: 'T', label: 'Tarde', color: 'border-amber-500/40 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25' },
  { codigo: 'N', label: 'Noche', color: 'border-purple-500/40 bg-purple-500/15 text-purple-300 hover:bg-purple-500/25' },
  { codigo: 'L', label: 'Libre', color: 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700' },
  { codigo: 'AP', label: 'Asunto Propio', color: 'border-indigo-500/40 bg-indigo-500/15 text-indigo-300 hover:bg-indigo-500/25' },
  { codigo: 'V', label: 'Vacaciones', color: 'border-teal-500/40 bg-teal-500/15 text-teal-300 hover:bg-teal-500/25' },
  { codigo: 'IT', label: 'Baja (IT)', color: 'border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25' },
  { codigo: 'CS', label: 'Comisión (CS)', color: 'border-purple-500/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25' },
  { codigo: 'J', label: 'Juicio (J)', color: 'border-orange-500/40 bg-orange-500/15 text-orange-300 hover:bg-orange-500/25' },
  { codigo: 'SS', label: 'Sin Servicio', color: 'border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20' },
];

export interface CeldaObjetivo {
  agente: Agente;
  fecha: Date;
}

export interface EditorCeldasProps {
  open: boolean;
  onClose: () => void;
  cells: CeldaObjetivo[];
  titlePrefix?: string;
  celdaActual?: CeldaResuelta;
  enableAusenciasExtras?: boolean;
  config?: ConfiguracionAnual | null;
  ausenciasEnCelda?: AusenciaJustificada[];
  extrasEnCelda?: ServicioExtraordinario[];
  /** Aplica un código (o '' para restaurar automático) a las casillas seleccionadas o al rango fechaInicio..fechaFin */
  onAplicarCodigo: (codigo: string, fechaFinRango?: string) => Promise<void> | void;
  onGuardarAusencia?: (payload: {
    id?: string;
    tipo: TipoAusencia;
    fecha_inicio: string;
    fecha_fin: string;
  }) => Promise<void>;
  onEliminarAusencia?: (id: string) => Promise<void>;
  onGuardarExtra?: (payload: {
    id?: string;
    horaInicio: string;
    horaFin: string;
    motivo: string;
  }) => Promise<void>;
  onEliminarExtra?: (id: string) => Promise<void>;
}

export default function EditorCeldas({
  open,
  onClose,
  cells,
  titlePrefix = 'Control de Casilla',
  celdaActual,
  enableAusenciasExtras = false,
  config = null,
  ausenciasEnCelda = [],
  extrasEnCelda = [],
  onAplicarCodigo,
  onGuardarAusencia,
  onEliminarAusencia,
  onGuardarExtra,
  onEliminarExtra,
}: EditorCeldasProps) {
  const isMulti = cells.length > 1;
  const primaryCell = cells[0] || null;
  const fechaCeldaStr = primaryCell ? toFechaISO(primaryCell.fecha) : '';

  const [activeTab, setActiveTab] = useState<'manual' | 'ausencia' | 'extra'>('manual');
  const [fechaFinManual, setFechaFinManual] = useState('');
  const [nuevoTurnoManual, setNuevoTurnoManual] = useState('');
  const [guardandoManual, setGuardandoManual] = useState(false);

  // Estado Ausencias
  const [editingAusenciaId, setEditingAusenciaId] = useState<string | null>(null);
  const [tipoAusencia, setTipoAusencia] = useState<TipoAusencia>('AP');
  const [fechaInicioAusencia, setFechaInicioAusencia] = useState('');
  const [fechaFinAusencia, setFechaFinAusencia] = useState('');
  const [guardandoAusencia, setGuardandoAusencia] = useState(false);

  // Estado Horas Extras
  const [editingExtraId, setEditingExtraId] = useState<string | null>(null);
  const [horaInicio, setHoraInicio] = useState('08:00');
  const [horaFin, setHoraFin] = useState('14:00');
  const [motivo, setMotivo] = useState('');
  const [guardandoExtra, setGuardandoExtra] = useState(false);

  useEffect(() => {
    if (!open || !primaryCell) return;
    const fISO = toFechaISO(primaryCell.fecha);
    setActiveTab('manual');
    setFechaFinManual(fISO);
    setNuevoTurnoManual('');
    setEditingAusenciaId(null);
    setTipoAusencia('AP');
    setFechaInicioAusencia(fISO);
    setFechaFinAusencia(fISO);
    setEditingExtraId(null);
    setHoraInicio('08:00');
    setHoraFin('14:00');
    setMotivo('');
  }, [open, primaryCell, cells.length]);

  const previewExtra = useMemo(() => {
    if (!primaryCell || !horaInicio || !horaFin) return null;
    const [hI, mI] = horaInicio.split(':').map(Number);
    const [hF, mF] = horaFin.split(':').map(Number);
    const dI = new Date(primaryCell.fecha);
    dI.setHours(hI, mI, 0, 0);
    const dF = new Date(primaryCell.fecha);
    dF.setHours(hF, mF, 0, 0);
    if (dF <= dI) dF.setDate(dF.getDate() + 1);
    const horas = (dF.getTime() - dI.getTime()) / (1000 * 60 * 60);
    return {
      horas,
      coste: calcularCosteExtra(primaryCell.agente, dI, dF, config),
    };
  }, [primaryCell, horaInicio, horaFin, config]);

  const multiSummary = useMemo(() => {
    if (!isMulti) return '';
    const uniqueAgents = new Set(cells.map((c) => c.agente.id || c.agente.placa)).size;
    const dates = cells.map((c) => toFechaISO(c.fecha)).sort();
    const first = dates[0] ? format(parseISO(dates[0]), 'dd/MM') : '';
    const last = dates[dates.length - 1] ? format(parseISO(dates[dates.length - 1]), 'dd/MM') : '';
    const dateRange = first === last ? first : `${first} → ${last}`;
    return `${uniqueAgents} agente${uniqueAgents > 1 ? 's' : ''} · ${dateRange}`;
  }, [cells, isMulti]);

  if (!open || !primaryCell) return null;

  const handleApply = async (codigo: string) => {
    setGuardandoManual(true);
    try {
      await onAplicarCodigo(codigo, isMulti ? undefined : fechaFinManual);
    } finally {
      setGuardandoManual(false);
    }
  };

  const handleSubmitAusencia = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onGuardarAusencia || !fechaInicioAusencia || !fechaFinAusencia) return;
    setGuardandoAusencia(true);
    try {
      await onGuardarAusencia({
        id: editingAusenciaId || undefined,
        tipo: tipoAusencia,
        fecha_inicio: fechaInicioAusencia,
        fecha_fin: fechaFinAusencia,
      });
      setEditingAusenciaId(null);
      setFechaInicioAusencia(fechaCeldaStr);
      setFechaFinAusencia(fechaCeldaStr);
    } finally {
      setGuardandoAusencia(false);
    }
  };

  const handleStartEditAusencia = (aus: AusenciaJustificada) => {
    if (!aus.id) return;
    setEditingAusenciaId(aus.id);
    setTipoAusencia(aus.tipo);
    setFechaInicioAusencia(aus.fecha_inicio);
    setFechaFinAusencia(aus.fecha_fin);
  };

  const handleSubmitExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onGuardarExtra || !horaInicio || !horaFin || !motivo.trim()) return;
    setGuardandoExtra(true);
    try {
      await onGuardarExtra({
        id: editingExtraId || undefined,
        horaInicio,
        horaFin,
        motivo: motivo.trim(),
      });
      setEditingExtraId(null);
      setHoraInicio('08:00');
      setHoraFin('14:00');
      setMotivo('');
    } finally {
      setGuardandoExtra(false);
    }
  };

  const handleStartEditExtra = (ex: ServicioExtraordinario) => {
    if (!ex.id) return;
    setEditingExtraId(ex.id);
    setHoraInicio(format(parseISO(ex.fecha_inicio), 'HH:mm'));
    setHoraFin(format(parseISO(ex.fecha_fin), 'HH:mm'));
    setMotivo(ex.motivo);
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(v) => {
        if (!v) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl flex flex-col max-h-[92vh] focus:outline-none">
          {/* Header */}
          <div className="p-4 border-b border-slate-800 flex justify-between items-start gap-2 bg-slate-950/60 rounded-t-xl">
            <div>
              <Dialog.Title className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                <Edit3 size={14} className="text-indigo-400" />
                {isMulti
                  ? `Edición Múltiple — ${cells.length} casillas`
                  : `${titlePrefix} — ${format(primaryCell.fecha, 'dd/MM/yyyy')}`}
              </Dialog.Title>
              <Dialog.Description className="text-[11px] font-mono text-indigo-300 font-bold mt-0.5">
                {isMulti
                  ? multiSummary
                  : `#${primaryCell.agente.placa} · ${primaryCell.agente.nombre} (${primaryCell.agente.categoria})`}
              </Dialog.Description>
              {!isMulti && celdaActual && (
                <p className="text-[10px] font-mono text-slate-400 mt-1">
                  Actual: <strong className="text-slate-200">{celdaActual.valor}</strong> — {celdaActual.detalle}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-200 p-1 rounded transition-colors"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>

          {/* Pestañas (sólo cuando es 1 celda y enableAusenciasExtras está activo) */}
          {enableAusenciasExtras && !isMulti && (
            <div className="flex border-b border-slate-800 bg-slate-950/30">
              <button
                type="button"
                onClick={() => setActiveTab('manual')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${
                  activeTab === 'manual'
                    ? 'border-fuchsia-500 text-fuchsia-300 bg-fuchsia-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                1. Turno Manual
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ausencia')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${
                  activeTab === 'ausencia'
                    ? 'border-indigo-500 text-indigo-300 bg-indigo-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                2. Ausencia / AP ({ausenciasEnCelda.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('extra')}
                className={`flex-1 py-2.5 text-[10px] font-bold uppercase tracking-widest border-b-2 transition-colors ${
                  activeTab === 'extra'
                    ? 'border-emerald-500 text-emerald-300 bg-emerald-500/10'
                    : 'border-transparent text-slate-400 hover:text-slate-200'
                }`}
              >
                3. Horas Extras ({extrasEnCelda.length})
              </button>
            </div>
          )}

          {/* Cuerpo */}
          <div className="p-5 overflow-y-auto space-y-4">
            {/* PESTAÑA 1: TURNO MANUAL */}
            {(activeTab === 'manual' || isMulti || !enableAusenciasExtras) && (
              <div className="space-y-4">
                <p className="text-[10px] font-mono text-slate-400 leading-relaxed">
                  {isMulti
                    ? `Se aplicará el código elegido a las ${cells.length} casillas seleccionadas (máxima prioridad). El resto del grupo reajustará su división M/T automáticamente.`
                    : 'Fuerza cualquier código sobre esta casilla o un rango de días (máxima prioridad). El resto del grupo reajustará automáticamente su división M/T si cambia el número de efectivos operativos.'}
                </p>

                {!isMulti && (
                  <div>
                    <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                      Aplicar hasta fecha (deja igual para un solo día)
                    </label>
                    <input
                      type="date"
                      min={fechaCeldaStr}
                      value={fechaFinManual}
                      onChange={(e) => setFechaFinManual(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-fuchsia-500 [color-scheme:dark]"
                    />
                  </div>
                )}

                <div>
                  <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                    Selección Rápida (1 Clic)
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                    {CODIGOS_RAPIDOS_CELDA.map((item) => (
                      <button
                        key={item.codigo}
                        type="button"
                        disabled={guardandoManual}
                        onClick={() => handleApply(item.codigo)}
                        className={`px-2 py-2 rounded border font-mono text-[10px] font-bold transition-colors flex flex-col items-center justify-center disabled:opacity-50 ${item.color}`}
                      >
                        <span>{item.codigo}</span>
                        <span className="text-[8px] font-normal opacity-80">{item.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (nuevoTurnoManual.trim()) handleApply(nuevoTurnoManual.trim().toUpperCase());
                  }}
                  className="flex gap-2 pt-2 border-t border-slate-800"
                >
                  <input
                    type="text"
                    maxLength={4}
                    placeholder="Otro código (ej. F, C...)"
                    value={nuevoTurnoManual}
                    onChange={(e) => setNuevoTurnoManual(e.target.value.toUpperCase())}
                    className="flex-1 bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 uppercase outline-none focus:border-fuchsia-500"
                  />
                  <button
                    type="submit"
                    disabled={guardandoManual || !nuevoTurnoManual.trim()}
                    className="px-3 py-1.5 bg-fuchsia-600 hover:bg-fuchsia-500 disabled:opacity-50 text-white text-[10px] font-bold uppercase tracking-widest rounded transition-colors inline-flex items-center gap-1.5"
                  >
                    {guardandoManual && <Loader2 size={12} className="animate-spin" />}
                    Fijar Código
                  </button>
                </form>

                <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                  <button
                    type="button"
                    disabled={guardandoManual}
                    onClick={() => handleApply('')}
                    className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-amber-300 border border-amber-500/30 text-[10px] font-bold uppercase tracking-widest rounded flex items-center gap-1.5 transition-colors"
                  >
                    <Eraser size={13} /> Restaurar a Automático
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            )}

            {/* PESTAÑA 2: AUSENCIAS / PERMISOS */}
            {enableAusenciasExtras && !isMulti && activeTab === 'ausencia' && (
              <div className="space-y-4">
                {ausenciasEnCelda.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[9px] font-bold text-rose-300 uppercase tracking-widest">
                      Ausencias Activas en esta Fecha
                    </span>
                    {ausenciasEnCelda.map((aus) => (
                      <div
                        key={aus.id}
                        className={`flex items-center justify-between border rounded px-3 py-2 font-mono text-[10px] ${
                          editingAusenciaId === aus.id
                            ? 'bg-indigo-500/15 border-indigo-400'
                            : 'bg-rose-500/10 border-rose-500/30'
                        }`}
                      >
                        <div>
                          <strong className="text-rose-300">{aus.tipo}</strong>
                          <span className="text-slate-300 ml-2">
                            {aus.fecha_inicio} → {aus.fecha_fin}
                          </span>
                        </div>
                        {aus.id && (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleStartEditAusencia(aus)}
                              className="text-indigo-300 hover:text-indigo-100 p-1 flex items-center gap-1 font-bold"
                              title="Editar ausencia"
                            >
                              <Pencil size={12} /> Editar
                            </button>
                            {onEliminarAusencia && (
                              <button
                                type="button"
                                onClick={() => onEliminarAusencia(aus.id!)}
                                className="text-rose-400 hover:text-rose-200 p-1 flex items-center gap-1 font-bold"
                                title="Eliminar ausencia"
                              >
                                <Trash2 size={12} /> Quitar
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {celdaActual?.origen === 'estado_plantilla' && (
                  <div className="bg-amber-500/10 border border-amber-500/30 rounded p-2.5 text-[10px] font-mono text-amber-200">
                    Este efectivo tiene un período activo en <strong>Plantilla</strong> ({celdaActual.detalle}). Puedes gestionarlo o darle el alta desde la sección Plantilla.
                  </div>
                )}

                <form onSubmit={handleSubmitAusencia} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      {editingAusenciaId ? 'Editando Ausencia Existente' : 'Registrar Nueva Ausencia / Permiso'}
                    </label>
                    {editingAusenciaId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingAusenciaId(null);
                          setTipoAusencia('AP');
                          setFechaInicioAusencia(fechaCeldaStr);
                          setFechaFinAusencia(fechaCeldaStr);
                        }}
                        className="text-[10px] font-mono text-amber-300 hover:text-amber-200 underline"
                      >
                        Cancelar edición
                      </button>
                    )}
                  </div>
                  <select
                    required
                    value={tipoAusencia}
                    onChange={(e) => setTipoAusencia(e.target.value as TipoAusencia)}
                    className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500"
                  >
                    <option value="AP">ASUNTOS PROPIOS (AP)</option>
                    <option value="V">VACACIONES INDIVIDUALES (V)</option>
                    <option value="IT">BAJA MÉDICA (IT)</option>
                    <option value="CS">COMISIÓN DE SERVICIO (CS)</option>
                    <option value="EX">EXCEDENCIA (EX)</option>
                    <option value="J">CITACIÓN JUDICIAL / JUICIO (J)</option>
                  </select>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Fecha Inicio
                      </label>
                      <input
                        required
                        type="date"
                        value={fechaInicioAusencia}
                        onChange={(e) => {
                          setFechaInicioAusencia(e.target.value);
                          if (fechaFinAusencia < e.target.value) setFechaFinAusencia(e.target.value);
                        }}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500 [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Fecha Fin (Inclusive)
                      </label>
                      <input
                        required
                        type="date"
                        min={fechaInicioAusencia}
                        value={fechaFinAusencia}
                        onChange={(e) => setFechaFinAusencia(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-indigo-500 [color-scheme:dark]"
                      />
                    </div>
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
                      disabled={guardandoAusencia}
                      className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[10px] font-bold uppercase tracking-widest rounded transition-colors inline-flex items-center gap-1.5"
                    >
                      {guardandoAusencia && <Loader2 size={12} className="animate-spin" />}
                      {editingAusenciaId ? 'Actualizar Ausencia' : 'Guardar Ausencia'}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {/* PESTAÑA 3: HORAS EXTRAORDINARIAS */}
            {enableAusenciasExtras && !isMulti && activeTab === 'extra' && (
              <div className="space-y-4">
                {extrasEnCelda.length > 0 && (
                  <div className="space-y-1.5">
                    <span className="block text-[9px] font-bold text-emerald-300 uppercase tracking-widest">
                      Servicios Extraordinarios en esta Fecha
                    </span>
                    {extrasEnCelda.map((ex) => (
                      <div
                        key={ex.id}
                        className={`flex items-center justify-between border rounded px-3 py-2 font-mono text-[10px] ${
                          editingExtraId === ex.id
                            ? 'bg-emerald-500/20 border-emerald-400'
                            : 'bg-emerald-500/10 border-emerald-500/30'
                        }`}
                      >
                        <div className="min-w-0 pr-2">
                          <div className="text-emerald-300 font-bold">
                            {format(parseISO(ex.fecha_inicio), 'HH:mm')} -{' '}
                            {format(parseISO(ex.fecha_fin), 'HH:mm')} ({ex.horas_totales.toFixed(1)}h · €
                            {ex.coste_calculado.toFixed(2)})
                          </div>
                          <div className="text-slate-300 truncate">{ex.motivo}</div>
                        </div>
                        {ex.id && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleStartEditExtra(ex)}
                              className="text-indigo-300 hover:text-indigo-100 p-1 flex items-center gap-1 font-bold"
                              title="Editar servicio extraordinario"
                            >
                              <Pencil size={12} /> Editar
                            </button>
                            {onEliminarExtra && (
                              <button
                                type="button"
                                onClick={() => onEliminarExtra(ex.id!)}
                                className="text-rose-400 hover:text-rose-200 p-1 flex items-center gap-1 font-bold"
                                title="Eliminar servicio extraordinario"
                              >
                                <Trash2 size={12} /> Quitar
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                <form onSubmit={handleSubmitExtra} className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">
                      {editingExtraId ? 'Editando Servicio Extraordinario' : 'Nuevo Servicio Extraordinario'}
                    </span>
                    {editingExtraId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingExtraId(null);
                          setHoraInicio('08:00');
                          setHoraFin('14:00');
                          setMotivo('');
                        }}
                        className="text-[10px] font-mono text-amber-300 hover:text-amber-200 underline"
                      >
                        Cancelar edición
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Hora Inicio
                      </label>
                      <input
                        required
                        type="time"
                        value={horaInicio}
                        onChange={(e) => setHoraInicio(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500 [color-scheme:dark]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                        Hora Fin
                      </label>
                      <input
                        required
                        type="time"
                        value={horaFin}
                        onChange={(e) => setHoraFin(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500 [color-scheme:dark]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-1">
                      Motivo (Informe para Intervención)
                    </label>
                    <input
                      required
                      type="text"
                      value={motivo}
                      onChange={(e) => setMotivo(e.target.value)}
                      placeholder="Ej. Refuerzo fiestas patronales / Turno noche"
                      className="w-full bg-slate-950 border border-slate-800 rounded px-3 py-1.5 text-[11px] font-mono text-slate-200 outline-none focus:border-emerald-500"
                    />
                  </div>

                  {previewExtra && (
                    <div className="bg-slate-950 p-2.5 rounded border border-slate-800 border-l-2 border-l-emerald-500 text-[10px] font-mono text-slate-300 flex justify-between items-center">
                      <span>
                        Duración: <strong>{previewExtra.horas.toFixed(2)} h</strong>
                      </span>
                      <span className="text-emerald-400 font-bold">
                        Importe estimado: €{previewExtra.coste.toFixed(2)}
                      </span>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-3 border-t border-slate-800">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
                    >
                      Cerrar
                    </button>
                    <button
                      type="submit"
                      disabled={guardandoExtra}
                      className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-slate-950 text-[10px] font-bold uppercase tracking-widest rounded transition-colors inline-flex items-center gap-1.5"
                    >
                      {guardandoExtra && <Loader2 size={12} className="animate-spin" />}
                      {editingExtraId ? 'Actualizar Extra' : 'Añadir Extra'}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
