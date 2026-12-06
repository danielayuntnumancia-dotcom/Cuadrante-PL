import React from 'react';
import { Upload, X } from 'lucide-react';
import { ImportResult } from '../../lib/excelParser';

export interface ModalImportarExcelProps {
  open: boolean;
  onClose: () => void;
  importando: boolean;
  importResult: ImportResult | null;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onGuardarImportacion: () => void;
}

export default function ModalImportarExcel({
  open,
  onClose,
  importando,
  importResult,
  onFileChange,
  onGuardarImportacion,
}: ModalImportarExcelProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 bg-slate-950/80 flex items-center justify-center z-50 p-4 backdrop-blur-sm">
      <div className="bg-slate-900 border border-slate-800 rounded shadow-2xl w-full max-w-2xl flex flex-col">
        <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-950">
          <h2 className="text-[12px] font-bold text-slate-100 uppercase tracking-widest flex items-center gap-2">
            <Upload size={16} className="text-fuchsia-400" /> Importar Cuadrante desde Excel
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-200"
            aria-label="Cerrar modal"
          >
            <X size={16} />
          </button>
        </div>
        <div className="p-6 flex flex-col gap-4">
          <div className="bg-amber-500/10 border border-amber-500/20 p-4 rounded text-xs text-amber-200 font-mono">
            <strong className="block mb-1.5 text-amber-400 font-bold uppercase tracking-widest text-[10px]">
              Formato Compatible (Ida y Vuelta)
            </strong>
            Puedes descargar primero el botón <strong>Excel</strong> de cualquier mes, editar las casillas que necesites y volver a subirlo aquí. Requiere cabecera con el mes (ej. &quot;SEPTIEMBRE - 2026&quot;) y fila con &quot;TIP&quot;, &quot;AGENTE&quot; y los días 1..31.
          </div>

          <div>
            <label className="block text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-2">
              Archivo Excel (.xlsx, .xls, .csv)
            </label>
            <input
              type="file"
              accept=".xlsx, .xls, .csv"
              onChange={onFileChange}
              className="block w-full text-sm text-slate-400 file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:text-xs file:font-semibold file:bg-slate-800 file:text-indigo-300 hover:file:bg-slate-700 cursor-pointer"
            />
          </div>

          {importando && (
            <div className="text-center text-slate-400 font-mono text-xs py-3">
              Procesando archivo...
            </div>
          )}

          {importResult && !importando && (
            <div className="mt-2 border border-slate-700 rounded overflow-hidden font-mono text-xs">
              <div className="bg-slate-800 p-3 flex justify-between items-center">
                <span className="text-slate-200 font-bold">
                  Mes Detectado: {importResult.mes_anio}
                </span>
                <span className="text-emerald-400 font-bold">
                  {importResult.turnosImportados.length} agentes reconocidos
                </span>
              </div>
              {importResult.errores.length > 0 && (
                <div className="bg-rose-500/10 p-3 max-h-40 overflow-y-auto">
                  <h4 className="text-rose-400 font-bold text-[10px] uppercase mb-1.5">
                    Advertencias:
                  </h4>
                  <ul className="list-disc list-inside text-rose-300 text-[11px] space-y-1">
                    {importResult.errores.map((e, idx) => (
                      <li key={idx}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="p-4 border-t border-slate-800 flex gap-2 justify-end bg-slate-950">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-[10px] font-bold text-slate-400 uppercase tracking-widest hover:text-slate-200"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onGuardarImportacion}
            disabled={!importResult || importResult.turnosImportados.length === 0 || importando}
            className="bg-fuchsia-600 disabled:opacity-50 disabled:cursor-not-allowed hover:bg-fuchsia-500 text-white px-5 py-2 rounded text-[10px] font-bold uppercase tracking-widest transition-colors"
          >
            {importando ? 'Guardando...' : 'Confirmar y Aplicar'}
          </button>
        </div>
      </div>
    </div>
  );
}
