import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { CircleCheck, CircleX, Info, TriangleAlert, X } from 'lucide-react';
import { cn } from './cn';
import { TONE_SOFT, type ToneName } from './tones';

type ToastKind = 'success' | 'error' | 'info' | 'warning';
export interface ToastItem {
  id: number;
  kind: ToastKind;
  title: ReactNode;
  description?: ReactNode;
}
export interface ToastApi {
  show: (kind: ToastKind, title: ReactNode, description?: ReactNode) => void;
  success: (title: ReactNode, description?: ReactNode) => void;
  error: (title: ReactNode, description?: ReactNode) => void;
  info: (title: ReactNode, description?: ReactNode) => void;
  warning: (title: ReactNode, description?: ReactNode) => void;
}
const ToastContext = createContext<ToastApi | null>(null);

const ICON: Record<ToastKind, ReactNode> = {
  success: <CircleCheck className="size-5" />,
  error: <CircleX className="size-5" />,
  info: <Info className="size-5" />,
  warning: <TriangleAlert className="size-5" />,
};
const TONE: Record<ToastKind, ToneName> = { success: 'success', error: 'danger', info: 'info', warning: 'warning' };

/** A single toast card (also usable on its own). */
export function Toast({ item, onDismiss }: { item: ToastItem; onDismiss?: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      role={item.kind === 'error' ? 'alert' : 'status'}
      className="animate-slide pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-line bg-surface p-3.5 shadow-pop"
    >
      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-lg border', TONE_SOFT[TONE[item.kind]])} aria-hidden>
        {ICON[item.kind]}
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-sm font-medium text-fg">{item.title}</p>
        {item.description && <p className="mt-0.5 text-[13px] text-fg-subtle">{item.description}</p>}
      </div>
      {onDismiss && (
        <button type="button" aria-label={t('actions.close')} onClick={onDismiss} className="rounded p-1 text-fg-subtle hover:bg-sunken hover:text-fg">
          <X className="size-4" aria-hidden />
        </button>
      )}
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const seq = useRef(0);
  const dismiss = useCallback((id: number) => setItems((l) => l.filter((x) => x.id !== id)), []);
  const show = useCallback(
    (kind: ToastKind, title: ReactNode, description?: ReactNode) => {
      const id = ++seq.current;
      setItems((l) => [...l.slice(-3), { id, kind, title, description }]);
      window.setTimeout(() => dismiss(id), kind === 'error' ? 8000 : 4500);
    },
    [dismiss],
  );
  const api = useMemo<ToastApi>(
    () => ({
      show,
      success: (t, d) => show('success', t, d),
      error: (t, d) => show('error', t, d),
      info: (t, d) => show('info', t, d),
      warning: (t, d) => show('warning', t, d),
    }),
    [show],
  );
  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="no-print pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-end gap-2 p-4 sm:p-6" aria-live="polite">
        {items.map((i) => (
          <Toast key={i.id} item={i} onDismiss={() => dismiss(i.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside <ToastProvider>');
  return ctx;
}
