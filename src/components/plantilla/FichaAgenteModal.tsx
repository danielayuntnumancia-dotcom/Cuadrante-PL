import React, { useMemo } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { endOfYear, format, parseISO, startOfYear } from 'date-fns';
import {
  Calendar,
  Clock,
  Euro,
  FileText,
  Shield,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react';
import {
  Agente,
  AusenciaJustificada,
  ConfiguracionAnual,
  Grupo,
  ServicioExtraordinario,
  TurnoImportado,
} from '../../types';
import {
  calcularContadoresPeriodo,
  obtenerEtiquetaRegimen,
} from '../../lib/scheduleEngine';

export interface FichaAgenteModalProps {
  open: boolean;
  onClose: () => void;
  agente: Agente | null;
  anio: number;
  grupos: Grupo[];
  config: ConfiguracionAnual | null;
  ausencias: AusenciaJustificada[];
  extras: ServicioExtraordinario[];
  turnosImportados: TurnoImportado[];
  onOpenEspeciales?: (agente: Agente) => void;
}

export default function FichaAgenteModal({
  open,
  onClose,
  agente,
  anio,
  grupos,
  config,
  ausencias,
  extras,
  turnosImportados,
  onOpenEspeciales,
}: FichaAgenteModalProps) {
  const anioStr = String(anio);

  const resumen = useMemo(() => {
    if (!agente?.id) return null;
    const ref = new Date(anio, 0, 1);
    const mapa = calcularContadoresPeriodo(startOfYear(ref), endOfYear(ref), {
      agentes: [agente],
      grupos,
      config,
      ausencias,
      extras,
      turnosImportados,
    });
    return mapa[agente.id] || null;
  }, [agente, anio, grupos, config, ausencias, extras, turnosImportados]);

  const ausenciasAgente = useMemo(() => {
    if (!agente?.id) return [];
    return ausencias
      .filter(
        (a) =>
          a.id_agente === agente.id &&
          (a.fecha_inicio.startsWith(anioStr) || a.fecha_fin.startsWith(anioStr))
      )
      .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio));
  }, [agente, anioStr, ausencias]);

  const extrasAgente = useMemo(() => {
    if (!agente?.id) return [];
    return extras
      .filter((e) => e.id_agente === agente.id && e.fecha_inicio.startsWith(anioStr))
      .sort((a, b) => b.fecha_inicio.localeCompare(a.fecha_inicio));
  }, [agente, anioStr, extras]);

  if (!open || !agente) return null;

  const { textoCorto } = obtenerEtiquetaRegimen(agente, grupos, config);
  const apTotal = agente.asuntos_propios_total ?? 6;
  const apUsados = resumen?.apConsumidos ?? 0;
  const apDisp = resumen?.apRestantes ?? Math.max(0, apTotal - apUsados);

  const vacTotal = agente.dias_vacaciones_total ?? 22;
  const vacUsadas = resumen?.vacacionesConsumidas ?? 0;
  const vacDisp = resumen?.vacacionesRestantes ?? Math.max(0, vacTotal - vacUsadas);

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-3xl -translate-x-1/2 -translate-y-1/2 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl flex flex-col max-h-[90vh] focus:outline-none">
          {/* Cabecera */}
          <div className="p-4 border-b border-slate-800 bg-slate-950/70 flex items-start justify-between gap-3 rounded-t-xl">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-lg bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 shrink-0">
                <User size={20} />
              </div>
              <div>
                <Dialog.Title className="text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-2 flex-wrap">
                  <span>{agente.nombre}</span>
                  <span className="text-[11px] font-mono bg-slate-800 text-indigo-300 px-2 py-0.5 rounded border border-slate-700">
                    #{agente.placa}
                  </span>
                </Dialog.Title>
                <Dialog.Description className="text-[11px] font-mono text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                  <span className="text-slate-200 font-bold">{agente.categoria}</span>
                  <span>·</span>
                  <span className="px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-sky-300">
                    {textoCorto.toUpperCase()}
                  </span>
                  {agente.turno_fijo_preferente && agente.turno_fijo_preferente !== 'AUTO' && (
                    <span className="px-1.5 py-0.5 rounded bg-fuchsia-500/15 border border-fuchsia-500/30 text-fuchsia-300">
                      SOLO {agente.turno_fijo_preferente}
                    </span>
                  )}
                  {agente.exento_cambio_ciclo && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300">
                      EXENTO CAMBIO CICLO
                    </span>
                  )}
                </Dialog.Description>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {onOpenEspeciales && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenEspeciales(agente);
                  }}
                  className="px-2.5 py-1.5 rounded bg-slate-800 hover:bg-slate-700 border border-slate-700 text-[10px] font-mono font-bold text-slate-200 inline-flex items-center gap-1.5 transition-colors"
                >
                  <SlidersHorizontal size={12} /> Condiciones
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="text-slate-500 hover:text-slate-200 p-1 rounded"
                aria-label="Cerrar ficha"
              >
                <X size={18} />
              </button>
            </div>
          </div>

          {/* Contenido */}
          <div className="p-5 overflow-y-auto space-y-5">
            {/* Resumen Anual */}
            <div>
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
                <Shield size={13} className="text-indigo-400" />
                Balance Anual {anioStr}
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 font-mono">
                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                    <Clock size={11} className="text-sky-400" /> Horas Ordinarias
                  </div>
                  <div className="text-lg font-bold text-slate-100 mt-1">
                    {(resumen?.horasOrdinarias ?? 0).toFixed(0)}h
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {resumen?.diasM ?? 0}M · {resumen?.diasT ?? 0}T · {resumen?.diasN ?? 0}N
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                    <Calendar size={11} className="text-indigo-400" /> Asuntos Propios
                  </div>
                  <div className="text-lg font-bold text-indigo-300 mt-1">
                    {apDisp} <span className="text-xs text-slate-500 font-normal">/ {apTotal} disp.</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{apUsados} disfrutados</div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                    <Calendar size={11} className="text-teal-400" /> Vacaciones
                  </div>
                  <div className="text-lg font-bold text-teal-300 mt-1">
                    {vacDisp} <span className="text-xs text-slate-500 font-normal">/ {vacTotal} disp.</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{vacUsadas} computados</div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase">Bajas / Permisos</div>
                  <div className="text-sm font-bold text-rose-300 mt-1.5">
                    IT: {resumen?.bajasIT ?? 0} · CS: {resumen?.comisionesCS ?? 0}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    EX: {resumen?.excedenciasEX ?? 0} · J: {resumen?.juiciosJ ?? 0}
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase">Festivos {anioStr}</div>
                  <div className="text-lg font-bold text-amber-300 mt-1">
                    {resumen?.festivosTrabajados.length ?? 0}{' '}
                    <span className="text-xs text-slate-500 font-normal">trabajados</span>
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {resumen?.festivosEnLibranza.length ?? 0} en libranza
                  </div>
                </div>

                <div className="bg-slate-950 border border-slate-800 rounded-lg p-3">
                  <div className="text-[10px] text-slate-400 uppercase flex items-center gap-1">
                    <Euro size={11} className="text-emerald-400" /> Horas Extras {anioStr}
                  </div>
                  <div className="text-lg font-bold text-emerald-400 mt-1">
                    €{(resumen?.costeExtras ?? 0).toFixed(2)}
                  </div>
                  <div className="text-[10px] text-slate-400 mt-0.5">
                    {(resumen?.horasExtras ?? 0).toFixed(1)} horas realizadas
                  </div>
                </div>
              </div>
            </div>

            {/* Historial de Horas Extras y Ausencias */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
                <h4 className="text-[10px] font-bold text-emerald-300 uppercase tracking-widest mb-2.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Euro size={12} /> Servicios Extraordinarios ({extrasAgente.length})
                  </span>
                </h4>
                {extrasAgente.length === 0 ? (
                  <p className="text-[11px] font-mono text-slate-500 italic">
                    Sin servicios extraordinarios registrados en {anioStr}.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {extrasAgente.map((ex) => (
                      <div
                        key={ex.id || ex.fecha_inicio}
                        className="bg-slate-900 border border-slate-800 rounded px-2.5 py-2 text-[10px] font-mono"
                      >
                        <div className="flex justify-between text-emerald-300 font-bold">
                          <span>
                            {format(parseISO(ex.fecha_inicio), 'dd/MM/yyyy HH:mm')} -{' '}
                            {format(parseISO(ex.fecha_fin), 'HH:mm')}
                          </span>
                          <span>
                            {ex.horas_totales.toFixed(1)}h · €{ex.coste_calculado.toFixed(2)}
                          </span>
                        </div>
                        <div className="text-slate-300 mt-0.5 truncate" title={ex.motivo}>
                          {ex.motivo}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5">
                <h4 className="text-[10px] font-bold text-rose-300 uppercase tracking-widest mb-2.5 flex items-center gap-1.5">
                  <FileText size={12} /> Ausencias y Permisos ({ausenciasAgente.length})
                </h4>
                {ausenciasAgente.length === 0 ? (
                  <p className="text-[11px] font-mono text-slate-500 italic">
                    Sin ausencias justificadas registradas en {anioStr}.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                    {ausenciasAgente.map((aus) => (
                      <div
                        key={aus.id || `${aus.tipo}-${aus.fecha_inicio}`}
                        className="bg-slate-900 border border-slate-800 rounded px-2.5 py-2 text-[10px] font-mono flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30 font-bold mr-2">
                            {aus.tipo}
                          </span>
                          <span className="text-slate-200">
                            {aus.fecha_inicio} → {aus.fecha_fin}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Historial de Estados / Asignaciones Temporales */}
            {((agente.periodos_estado?.length ?? 0) > 0 ||
              (agente.asignaciones_temporales?.length ?? 0) > 0) && (
              <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 space-y-2">
                <h4 className="text-[10px] font-bold text-amber-300 uppercase tracking-widest">
                  Situaciones Administrativas y Cambios de Régimen
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px] font-mono">
                  {(agente.periodos_estado || []).map((p, idx) => (
                    <div
                      key={p.id || idx}
                      className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300"
                    >
                      <strong className="text-amber-300">{p.tipo}</strong> · {p.fecha_desde} →{' '}
                      {p.fecha_hasta || 'Actualidad'}
                      {p.motivo && <div className="text-slate-400 truncate">{p.motivo}</div>}
                    </div>
                  ))}
                  {(agente.asignaciones_temporales || []).map((asig, idx) => (
                    <div
                      key={asig.id || idx}
                      className="bg-slate-900 border border-slate-800 rounded px-2.5 py-1.5 text-slate-300"
                    >
                      <strong className="text-sky-300">{asig.regimen_turno || 'Grupo'}</strong> ·{' '}
                      {asig.fecha_desde} → {asig.fecha_hasta || 'Indefinido'}
                      {asig.motivo && <div className="text-slate-400 truncate">{asig.motivo}</div>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="p-3.5 border-t border-slate-800 bg-slate-950/60 flex justify-end rounded-b-xl">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-mono font-bold uppercase tracking-wider transition-colors"
            >
              Cerrar Ficha
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
