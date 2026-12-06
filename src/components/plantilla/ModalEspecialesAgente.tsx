import React from 'react';
import { Plus, Sliders, Trash2, X } from 'lucide-react';
import { Agente, DefinicionCiclo, Grupo, TurnoCicloTrabajo } from '../../types';

export type OverrideTriState = 'ciclo' | 'si' | 'no';

export interface ModalEspecialesAgenteProps {
  open: boolean;
  onClose: () => void;
  agente: Agente | null;
  grupos: Grupo[];
  catalogoCiclos: DefinicionCiclo[];
  espFestivos: OverrideTriState;
  setEspFestivos: (v: OverrideTriState) => void;
  espSabados: OverrideTriState;
  setEspSabados: (v: OverrideTriState) => void;
  espDomingos: OverrideTriState;
  setEspDomingos: (v: OverrideTriState) => void;
  espPatronIndividual: string;
  setEspPatronIndividual: (v: string) => void;
  onGuardarOverrides: () => void;
  tempDesde: string;
  setTempDesde: (v: string) => void;
  tempHasta: string;
  setTempHasta: (v: string) => void;
  tempMotivo: string;
  setTempMotivo: (v: string) => void;
  tempGrupoId: string;
  setTempGrupoId: (v: string) => void;
  tempRegimen: string;
  setTempRegimen: (v: string) => void;
  tempTurnoPref: TurnoCicloTrabajo;
  setTempTurnoPref: (v: TurnoCicloTrabajo) => void;
  tempExento: boolean;
  setTempExento: (v: boolean) => void;
  onAddAsignacion: (e: React.FormEvent) => void;
  onDeleteAsignacion: (id: string) => void;
  formatFechaVisual: (fechaISO?: string) => string;
}

export default function ModalEspecialesAgente({
  open,
  onClose,
  agente,
  grupos,
  catalogoCiclos,
  espFestivos,
  setEspFestivos,
  espSabados,
  setEspSabados,
  espDomingos,
  setEspDomingos,
  espPatronIndividual,
  setEspPatronIndividual,
  onGuardarOverrides,
  tempDesde,
  setTempDesde,
  tempHasta,
  setTempHasta,
  tempMotivo,
  setTempMotivo,
  tempGrupoId,
  setTempGrupoId,
  tempRegimen,
  setTempRegimen,
  tempTurnoPref,
  setTempTurnoPref,
  tempExento,
  setTempExento,
  onAddAsignacion,
  onDeleteAsignacion,
  formatFechaVisual,
}: ModalEspecialesAgenteProps) {
  if (!open || !agente) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-3xl p-5 flex flex-col gap-5 max-h-[92vh] overflow-y-auto font-mono text-[11px]">
        <div className="flex justify-between items-start border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
              <Sliders size={15} className="text-fuchsia-400" />
              Situaciones Especiales y Cambios por Fechas
            </h2>
            <p className="text-indigo-300 font-bold mt-0.5">
              #{agente.placa} · {agente.nombre}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-200"
            aria-label="Cerrar"
          >
            <X size={16} />
          </button>
        </div>

        {/* Bloque A: Exenciones individuales */}
        <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
          <h3 className="text-[10px] font-bold text-fuchsia-300 uppercase tracking-widest">
            1. Reglas Individuales de Festivos, Fines de Semana e Inicio de Ciclo
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[9px] text-slate-400 uppercase mb-1">
                Festivos Oficiales
              </label>
              <select
                value={espFestivos}
                onChange={(e) => setEspFestivos(e.target.value as OverrideTriState)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
              >
                <option value="ciclo">Según su ciclo</option>
                <option value="si">Forzar: SÍ trabaja</option>
                <option value="no">Forzar: LIBRA festivos</option>
              </select>
            </div>

            <div>
              <label className="block text-[9px] text-slate-400 uppercase mb-1">
                Sábados
              </label>
              <select
                value={espSabados}
                onChange={(e) => setEspSabados(e.target.value as OverrideTriState)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
              >
                <option value="ciclo">Según su ciclo</option>
                <option value="si">Forzar: SÍ trabaja</option>
                <option value="no">Forzar: LIBRA sábados</option>
              </select>
            </div>

            <div>
              <label className="block text-[9px] text-slate-400 uppercase mb-1">
                Domingos
              </label>
              <select
                value={espDomingos}
                onChange={(e) => setEspDomingos(e.target.value as OverrideTriState)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
              >
                <option value="ciclo">Según su ciclo</option>
                <option value="si">Forzar: SÍ trabaja</option>
                <option value="no">Forzar: LIBRA domingos</option>
              </select>
            </div>

            <div>
              <label className="block text-[9px] text-slate-400 uppercase mb-1">
                Inicio Ciclo Propio (Opc.)
              </label>
              <input
                type="date"
                value={espPatronIndividual}
                onChange={(e) => setEspPatronIndividual(e.target.value)}
                className="w-full bg-slate-900 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
              />
            </div>
          </div>
          <div className="flex justify-between items-center pt-1">
            <span className="text-[9px] text-slate-500">
              Deja &quot;Según su ciclo&quot; y la fecha vacía para que herede las reglas generales de su grupo/ciclo.
            </span>
            <button
              type="button"
              onClick={onGuardarOverrides}
              className="bg-fuchsia-600 hover:bg-fuchsia-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase"
            >
              Guardar Condiciones
            </button>
          </div>
        </div>

        {/* Bloque B: Asignaciones Temporales por Fechas */}
        <div className="bg-slate-950 p-4 rounded border border-slate-800 space-y-3">
          <div>
            <h3 className="text-[10px] font-bold text-indigo-300 uppercase tracking-widest">
              2. Cambios de Grupo o Ciclo Acotados por Fechas (Sin alterar meses anteriores)
            </h3>
            <p className="text-[9px] text-slate-400 mt-0.5">
              Ideal para permutas de grupo temporales, adaptaciones por curso escolar o cambios a mitad de año conservando intacto el histórico pasado.
            </p>
          </div>

          <form onSubmit={onAddAsignacion} className="space-y-3 bg-slate-900/70 p-3 rounded border border-slate-800">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Desde Fecha
                </label>
                <input
                  required
                  type="date"
                  value={tempDesde}
                  onChange={(e) => setTempDesde(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Hasta Fecha (Vacío = en adelante)
                </label>
                <input
                  type="date"
                  min={tempDesde}
                  value={tempHasta}
                  onChange={(e) => setTempHasta(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200 [color-scheme:dark]"
                />
              </div>
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Motivo / Referencia
                </label>
                <input
                  type="text"
                  placeholder="Ej. Permuta Octubre / Curso"
                  value={tempMotivo}
                  onChange={(e) => setTempMotivo(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Grupo en ese Período
                </label>
                <select
                  value={tempGrupoId}
                  onChange={(e) => setTempGrupoId(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                >
                  <option value="">SIN GRUPO</option>
                  {grupos.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nombre.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Ciclo en ese Período
                </label>
                <select
                  value={tempRegimen}
                  onChange={(e) => setTempRegimen(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                >
                  <option value="7x7_grupo">SEGUIR CICLO DEL GRUPO</option>
                  {catalogoCiclos
                    .filter((c) => c.id !== '7x7_grupo')
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.nombre.toUpperCase()}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="block text-[9px] text-slate-400 uppercase mb-1">
                  Turno Preferente
                </label>
                <select
                  value={tempTurnoPref}
                  onChange={(e) => setTempTurnoPref(e.target.value as TurnoCicloTrabajo)}
                  className="w-full bg-slate-950 border border-slate-800 rounded px-2 py-1.5 text-[10px] text-slate-200"
                >
                  <option value="AUTO">SEGÚN CICLO (NORMAL)</option>
                  <option value="M">SIEMPRE MAÑANA (M)</option>
                  <option value="T">SIEMPRE TARDE (T)</option>
                  <option value="N">SIEMPRE NOCHE (N)</option>
                </select>
              </div>
            </div>

            <div className="flex justify-between items-center pt-1">
              <label className="flex items-center gap-1.5 text-[10px] text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tempExento}
                  onChange={(e) => setTempExento(e.target.checked)}
                />
                <span>Exento de cambio de ciclo (Semanas Fijas) en este período</span>
              </label>
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded text-[10px] font-bold uppercase flex items-center gap-1"
              >
                <Plus size={13} /> Añadir Período Temporal
              </button>
            </div>
          </form>

          <div className="overflow-x-auto border border-slate-800 rounded">
            <table className="w-full text-left text-[10px] border-collapse">
              <thead className="bg-slate-900 border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-3 py-2">FECHAS</th>
                  <th className="px-3 py-2">CONFIGURACIÓN APLICADA</th>
                  <th className="px-3 py-2">MOTIVO</th>
                  <th className="px-3 py-2 text-right">ACCIÓN</th>
                </tr>
              </thead>
              <tbody>
                {(agente.asignaciones_temporales || []).map((a) => {
                  const grp = grupos.find((g) => g.id === a.id_grupo);
                  const cic = catalogoCiclos.find((c) => c.id === a.regimen_turno);
                  return (
                    <tr key={a.id} className="border-b border-slate-800/50">
                      <td className="px-3 py-2 text-indigo-300 font-bold">
                        {formatFechaVisual(a.fecha_desde)} →{' '}
                        {a.fecha_hasta ? formatFechaVisual(a.fecha_hasta) : 'En adelante'}
                      </td>
                      <td className="px-3 py-2 text-slate-200">
                        {a.regimen_turno === '7x7_grupo'
                          ? `Grupo: ${grp?.nombre || 'Sin grupo'}`
                          : cic?.nombre || a.regimen_turno}
                        {a.turno_fijo_preferente && a.turno_fijo_preferente !== 'AUTO'
                          ? ` · Fijo ${a.turno_fijo_preferente}`
                          : ''}
                        {a.exento_cambio_ciclo ? ' · Sem. Fijas' : ''}
                      </td>
                      <td className="px-3 py-2 text-slate-400">{a.motivo || '—'}</td>
                      <td className="px-3 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteAsignacion(a.id)}
                          className="text-rose-400 hover:text-rose-200 p-1"
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {(agente.asignaciones_temporales || []).length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-3 py-3 text-center text-slate-500">
                      Sin cambios temporales por fechas registrados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[10px] font-bold uppercase rounded"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
