import React, { useEffect, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Calendar, Check, Download, FileSpreadsheet, Loader2, X } from 'lucide-react';
import { ColumnasResumenExport } from '../../lib/cuadranteExports';

const MESES_CORTO = [
  'Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun',
  'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic',
];

export interface ModalExportarProps {
  open: boolean;
  onClose: () => void;
  formatoInicial: 'excel' | 'pdf';
  anio: number;
  mesActualIdx: number; // 0..11
  mostrarColumnaExtras?: boolean;
  onConfirmar: (params: {
    formato: 'excel' | 'pdf';
    mesesSeleccionados: number[]; // indices 0..11 ordenados
    columnasResumen: ColumnasResumenExport;
  }) => Promise<void> | void;
}

export default function ModalExportar({
  open,
  onClose,
  formatoInicial,
  anio,
  mesActualIdx,
  mostrarColumnaExtras = true,
  onConfirmar,
}: ModalExportarProps) {
  const [formato, setFormato] = useState<'excel' | 'pdf'>(formatoInicial);
  const [mesesSel, setMesesSel] = useState<number[]>([mesActualIdx]);
  const [columnas, setColumnas] = useState<ColumnasResumenExport>({
    mesMT: false,
    horasOrd: false,
    apDisp: false,
    vac: false,
    extrasMes: false,
  });
  const [exportando, setExportando] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFormato(formatoInicial);
    setMesesSel([mesActualIdx]);
  }, [open, formatoInicial, mesActualIdx]);

  if (!open) return null;

  const toggleMes = (idx: number) => {
    setMesesSel((prev) =>
      prev.includes(idx) ? prev.filter((m) => m !== idx) : [...prev, idx].sort((a, b) => a - b)
    );
  };

  const todasColumnasActivas =
    columnas.mesMT &&
    columnas.horasOrd &&
    columnas.apDisp &&
    columnas.vac &&
    (!mostrarColumnaExtras || columnas.extrasMes);

  const toggleTodasColumnas = () => {
    const next = !todasColumnasActivas;
    setColumnas({
      mesMT: next,
      horasOrd: next,
      apDisp: next,
      vac: next,
      extrasMes: mostrarColumnaExtras ? next : false,
    });
  };

  const handleSubmit = async () => {
    if (mesesSel.length === 0) return;
    setExportando(true);
    try {
      await onConfirmar({
        formato,
        mesesSeleccionados: mesesSel,
        columnasResumen: columnas,
      });
      onClose();
    } finally {
      setExportando(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 bg-slate-900 border border-slate-800 rounded-xl shadow-2xl flex flex-col max-h-[90vh] focus:outline-none">
          <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/60 rounded-t-xl">
            <div>
              <Dialog.Title className="text-xs font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
                {formato === 'excel' ? (
                  <FileSpreadsheet size={15} className="text-emerald-400" />
                ) : (
                  <Download size={15} className="text-indigo-400" />
                )}
                Opciones de Exportación — {anio}
              </Dialog.Title>
              <Dialog.Description className="text-[10px] font-mono text-slate-400 mt-0.5">
                {formato === 'excel'
                  ? 'Cada mes seleccionado se generará en una hoja/pestaña independiente.'
                  : 'Cada mes seleccionado se generará en una página apaisada independiente.'}
              </Dialog.Description>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-slate-500 hover:text-slate-200 p-1"
              aria-label="Cerrar"
            >
              <X size={16} />
            </button>
          </div>

          <div className="p-5 overflow-y-auto space-y-5 font-mono text-[11px]">
            {/* Formato */}
            <div>
              <span className="block text-[9px] font-bold text-slate-400 uppercase tracking-widest mb-1.5">
                Formato de Descarga
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFormato('excel')}
                  className={`py-2 px-3 rounded border font-bold text-[10px] uppercase flex items-center justify-center gap-1.5 transition-colors ${
                    formato === 'excel'
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <FileSpreadsheet size={13} /> Excel (.xlsx)
                </button>
                <button
                  type="button"
                  onClick={() => setFormato('pdf')}
                  className={`py-2 px-3 rounded border font-bold text-[10px] uppercase flex items-center justify-center gap-1.5 transition-colors ${
                    formato === 'pdf'
                      ? 'bg-indigo-500/20 border-indigo-400 text-indigo-200'
                      : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Download size={13} /> PDF (.pdf)
                </button>
              </div>
            </div>

            {/* Selección de Meses */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                  <Calendar size={11} className="text-indigo-400" /> Meses a descargar ({mesesSel.length})
                </span>
                <div className="flex flex-wrap gap-1.5 text-[9px]">
                  <button
                    type="button"
                    onClick={() => setMesesSel([mesActualIdx])}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    Solo actual
                  </button>
                  <button
                    type="button"
                    onClick={() => setMesesSel([0, 1, 2, 3, 4, 5])}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    1er Sem.
                  </button>
                  <button
                    type="button"
                    onClick={() => setMesesSel([6, 7, 8, 9, 10, 11])}
                    className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    2º Sem.
                  </button>
                  <button
                    type="button"
                    onClick={() => setMesesSel([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])}
                    className="px-2 py-0.5 rounded bg-indigo-600/30 hover:bg-indigo-600/45 border border-indigo-500/40 text-indigo-200 font-bold"
                  >
                    Todo {anio}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {MESES_CORTO.map((m, idx) => {
                  const sel = mesesSel.includes(idx);
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => toggleMes(idx)}
                      className={`py-1.5 px-2 rounded border text-[10px] font-bold uppercase transition-colors flex items-center justify-center gap-1 ${
                        sel
                          ? 'bg-indigo-600/25 border-indigo-400 text-indigo-100'
                          : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-300'
                      }`}
                    >
                      {sel && <Check size={10} className="text-indigo-300" />}
                      {m}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Columnas de Resumen */}
            <div className="bg-slate-950/70 p-3.5 rounded border border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[9px] font-bold text-slate-300 uppercase tracking-widest">
                  Columnas de Resumen al final
                </span>
                <button
                  type="button"
                  onClick={toggleTodasColumnas}
                  className="text-[9px] text-indigo-300 hover:text-indigo-200 underline"
                >
                  {todasColumnasActivas ? 'Desmarcar todas' : 'Marcar todas'}
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px]">
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={columnas.mesMT}
                    onChange={(e) => setColumnas((p) => ({ ...p, mesMT: e.target.checked }))}
                  />
                  <span>Mes M/T</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={columnas.horasOrd}
                    onChange={(e) => setColumnas((p) => ({ ...p, horasOrd: e.target.checked }))}
                  />
                  <span>H. Ord.</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={columnas.apDisp}
                    onChange={(e) => setColumnas((p) => ({ ...p, apDisp: e.target.checked }))}
                  />
                  <span>AP Disp.</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                  <input
                    type="checkbox"
                    checked={columnas.vac}
                    onChange={(e) => setColumnas((p) => ({ ...p, vac: e.target.checked }))}
                  />
                  <span>Vac.</span>
                </label>
                {mostrarColumnaExtras && (
                  <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                    <input
                      type="checkbox"
                      checked={columnas.extrasMes}
                      onChange={(e) => setColumnas((p) => ({ ...p, extrasMes: e.target.checked }))}
                    />
                    <span>Extras Mes</span>
                  </label>
                )}
              </div>
            </div>
          </div>

          <div className="p-4 border-t border-slate-800 flex justify-end gap-2 bg-slate-950/60 rounded-b-xl">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400 hover:text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={mesesSel.length === 0 || exportando}
              onClick={handleSubmit}
              className="px-4 py-1.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white text-[10px] font-bold uppercase tracking-widest rounded transition-colors inline-flex items-center gap-1.5"
            >
              {exportando && <Loader2 size={12} className="animate-spin" />}
              Descargar ({mesesSel.length} {mesesSel.length === 1 ? 'mes' : 'meses'})
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
