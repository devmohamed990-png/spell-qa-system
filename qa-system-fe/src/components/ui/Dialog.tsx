import type { ReactNode } from 'react';
import { Dialog as HDialog, DialogBackdrop, DialogPanel, DialogTitle, Description } from '@headlessui/react';
import { useTranslation } from 'react-i18next';
import { X } from 'lucide-react';
import { cn } from './cn';
import { Button, IconButton } from './Button';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}
const widths = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' };

export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
  const { t } = useTranslation();
  return (
    <HDialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-[var(--overlay)] backdrop-blur-[2px] transition duration-200 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex items-end justify-center overflow-y-auto p-4 sm:items-center">
        <DialogPanel
          transition
          className={cn(
            'flex max-h-[calc(100dvh-2rem)] w-full flex-col rounded-2xl border border-line bg-surface shadow-modal transition duration-200 ease-out data-[closed]:translate-y-2 data-[closed]:scale-[0.98] data-[closed]:opacity-0',
            widths[size],
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold tracking-tight text-fg">{title}</DialogTitle>
              {description && <Description className="mt-0.5 text-sm text-fg-subtle">{description}</Description>}
            </div>
            <IconButton label={t('actions.close')} size="sm" onClick={onClose}>
              <X className="size-4" aria-hidden />
            </IconButton>
          </div>
          {children && <div className="overflow-y-auto px-6 py-5">{children}</div>}
          {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface-2 px-6 py-3 rounded-b-2xl">{footer}</div>}
        </DialogPanel>
      </div>
    </HDialog>
  );
}

export interface ConfirmDialogProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel?: ReactNode;
  cancelLabel?: ReactNode;
  destructive?: boolean;
  loading?: boolean;
  children?: ReactNode;
}
export function ConfirmDialog({ open, onClose, onConfirm, title, description, confirmLabel, cancelLabel, destructive, loading, children }: ConfirmDialogProps) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={loading}>
            {cancelLabel ?? t('actions.cancel')}
          </Button>
          <Button variant={destructive ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel ?? t('actions.confirm')}
          </Button>
        </>
      }
    >
      {children}
    </Dialog>
  );
}

export interface DrawerProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  /** Edge the drawer slides from (logical: start/end follow `dir`). */
  side?: 'start' | 'end';
  width?: string;
}
export function Drawer({ open, onClose, title, description, children, footer, side = 'end', width = 'max-w-md' }: DrawerProps) {
  const { t } = useTranslation();
  const from = side === 'end' ? 'ms-auto data-[closed]:ltr:translate-x-full data-[closed]:rtl:-translate-x-full' : 'me-auto data-[closed]:ltr:-translate-x-full data-[closed]:rtl:translate-x-full';
  return (
    <HDialog open={open} onClose={onClose} className="relative z-50">
      <DialogBackdrop transition className="fixed inset-0 bg-[var(--overlay)] transition duration-200 data-[closed]:opacity-0" />
      <div className="fixed inset-0 flex">
        <DialogPanel
          transition
          className={cn('flex h-full w-full flex-col border-line bg-surface shadow-modal transition duration-250 ease-out data-[closed]:opacity-0', width, from, side === 'end' ? 'border-s' : 'border-e')}
        >
          <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
            <div className="min-w-0">
              <DialogTitle className="text-base font-semibold tracking-tight text-fg">{title}</DialogTitle>
              {description && <Description className="mt-0.5 text-sm text-fg-subtle">{description}</Description>}
            </div>
            <IconButton label={t('actions.close')} size="sm" onClick={onClose}>
              <X className="size-4" aria-hidden />
            </IconButton>
          </div>
          <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
          {footer && <div className="flex items-center justify-end gap-2 border-t border-line bg-surface-2 px-6 py-3">{footer}</div>}
        </DialogPanel>
      </div>
    </HDialog>
  );
}
