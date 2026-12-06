import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { AlertTriangle, CheckCircle2, Info, RotateCcw, X, XCircle } from 'lucide-react';
import { cn } from '../../lib/utils';

type ToastVariant = 'success' | 'error' | 'info';

export interface ToastUndoAction {
  label?: string;
  onUndo: () => Promise<void> | void;
}

interface ToastItem {
  id: string;
  message: string;
  variant: ToastVariant;
  undo?: ToastUndoAction;
}

export interface ConfirmOptions {
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'default';
}

interface FeedbackContextValue {
  toast: {
    success: (message: string, undo?: ToastUndoAction) => void;
    error: (message: string) => void;
    info: (message: string) => void;
  };
  confirm: (options: ConfirmOptions) => Promise<boolean>;
}

const FeedbackContext = createContext<FeedbackContextValue | null>(null);

export function useFeedback(): FeedbackContextValue {
  const ctx = useContext(FeedbackContext);
  if (!ctx) {
    throw new Error('useFeedback debe usarse dentro de <FeedbackProvider>');
  }
  return ctx;
}

export function FeedbackProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [undoBusyId, setUndoBusyId] = useState<string | null>(null);
  const timersRef = useRef<Map<string, number>>(new Map());

  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    options: ConfirmOptions;
    resolve: ((value: boolean) => void) | null;
  }>({
    open: false,
    options: { title: '' },
    resolve: null,
  });

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (variant: ToastVariant, message: string, undo?: ToastUndoAction) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setToasts((prev) => [...prev.slice(-3), { id, message, variant, undo }]);
      const duration = undo ? 8000 : variant === 'error' ? 6000 : 4000;
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, duration);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  useEffect(() => {
    return () => {
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
    };
  }, []);

  const toast = {
    success: (message: string, undo?: ToastUndoAction) => pushToast('success', message, undo),
    error: (message: string) => pushToast('error', message),
    info: (message: string) => pushToast('info', message),
  };

  const confirm = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({
        open: true,
        options,
        resolve,
      });
    });
  }, []);

  const handleConfirmClose = (result: boolean) => {
    if (confirmState.resolve) {
      confirmState.resolve(result);
    }
    setConfirmState((prev) => ({ ...prev, open: false, resolve: null }));
  };

  const handleUndoClick = async (item: ToastItem) => {
    if (!item.undo) return;
    setUndoBusyId(item.id);
    try {
      await item.undo.onUndo();
      dismissToast(item.id);
      pushToast('info', 'Acción deshecha correctamente.');
    } catch (err) {
      pushToast('error', 'No se pudo deshacer: ' + (err instanceof Error ? err.message : 'Error'));
    } finally {
      setUndoBusyId(null);
    }
  };

  return (
    <FeedbackContext.Provider value={{ toast, confirm }}>
      {children}

      {/* Stack de Toasts */}
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-md w-[calc(100vw-2rem)] sm:w-auto pointer-events-none"
      >
        {toasts.map((item) => {
          const isError = item.variant === 'error';
          const isSuccess = item.variant === 'success';
          return (
            <div
              key={item.id}
              className={cn(
                'pointer-events-auto flex items-center gap-3 rounded-xl border px-4 py-3 shadow-2xl backdrop-blur-md transition-all',
                isError
                  ? 'bg-red-950/95 border-red-800/80 text-red-100'
                  : isSuccess
                  ? 'bg-slate-900/95 border-emerald-700/70 text-slate-100'
                  : 'bg-slate-900/95 border-slate-700 text-slate-100'
              )}
            >
              {isError ? (
                <XCircle className="w-5 h-5 text-red-400 shrink-0" />
              ) : isSuccess ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              ) : (
                <Info className="w-5 h-5 text-blue-400 shrink-0" />
              )}

              <p className="text-sm font-medium leading-snug flex-1">{item.message}</p>

              {item.undo && (
                <button
                  type="button"
                  disabled={undoBusyId === item.id}
                  onClick={() => handleUndoClick(item)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 px-2.5 py-1 text-xs font-semibold text-amber-300 transition-colors shrink-0 disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {undoBusyId === item.id ? 'Deshaciendo...' : item.undo.label || 'Deshacer'}
                </button>
              )}

              <button
                type="button"
                aria-label="Cerrar notificación"
                onClick={() => dismissToast(item.id)}
                className="text-slate-400 hover:text-white p-0.5 rounded transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Diálogo de Confirmación */}
      <Dialog.Root
        open={confirmState.open}
        onOpenChange={(open) => {
          if (!open) handleConfirmClose(false);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-xs" />
          <Dialog.Content className="fixed left-1/2 top-1/2 z-[111] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-slate-700 bg-slate-900 p-6 shadow-2xl focus:outline-none">
            <div className="flex items-start gap-3">
              <div
                className={cn(
                  'p-2.5 rounded-xl shrink-0',
                  confirmState.options.variant === 'danger'
                    ? 'bg-red-500/15 text-red-400 border border-red-500/30'
                    : 'bg-blue-500/15 text-blue-400 border border-blue-500/30'
                )}
              >
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <Dialog.Title className="text-base font-bold text-white leading-snug">
                  {confirmState.options.title}
                </Dialog.Title>
                {confirmState.options.description && (
                  <Dialog.Description className="mt-2 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
                    {confirmState.options.description}
                  </Dialog.Description>
                )}
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => handleConfirmClose(false)}
                className="px-4 py-2 rounded-lg text-sm font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors"
              >
                {confirmState.options.cancelLabel || 'Cancelar'}
              </button>
              <button
                type="button"
                onClick={() => handleConfirmClose(true)}
                className={cn(
                  'px-4 py-2 rounded-lg text-sm font-semibold text-white transition-colors',
                  confirmState.options.variant === 'danger'
                    ? 'bg-red-600 hover:bg-red-500'
                    : 'bg-blue-600 hover:bg-blue-500'
                )}
              >
                {confirmState.options.confirmLabel || 'Confirmar'}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </FeedbackContext.Provider>
  );
}
