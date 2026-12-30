import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Ban, CircleCheck, Pencil, Trash2 } from 'lucide-react';
import { Button, ConfirmDialog } from '@/components/ui';
import { canDeleteSupplier } from '@/domain/consignmentRules';
import type { Supplier } from '@/domain/schemas';

export interface SupplierActionsProps {
  supplier: Supplier;
  /** consignments of this supplier (QA-18) */
  consignments: { supplierId: string }[];
  busy?: boolean;
  onEdit: () => void;
  onSetActive: (active: boolean) => void;
  onDelete: () => void;
}

/** Edit, deactivate / activate and delete. QA-18: a supplier with consignments can only be deactivated, never deleted. */
export function SupplierActions({ supplier, consignments, busy, onEdit, onSetActive, onDelete }: SupplierActionsProps) {
  const { t } = useTranslation('suppliers');
  const [confirm, setConfirm] = useState<'deactivate' | 'delete' | null>(null);
  const deletable = canDeleteSupplier(supplier.id, consignments);
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Button icon={<Pencil className="size-4" aria-hidden />} onClick={onEdit}>{t('actions.edit')}</Button>
        {supplier.active ? (
          <Button icon={<Ban className="size-4" aria-hidden />} onClick={() => setConfirm('deactivate')} disabled={busy}>{t('actions.deactivate')}</Button>
        ) : (
          <Button icon={<CircleCheck className="size-4" aria-hidden />} onClick={() => onSetActive(true)} loading={busy}>{t('actions.activate')}</Button>
        )}
        <Button
          variant="ghost"
          icon={<Trash2 className="size-4" aria-hidden />}
          disabled={!deletable || busy}
          onClick={() => setConfirm('delete')}
          title={deletable ? undefined : t('actions.deleteBlocked')}
          aria-describedby={deletable ? undefined : 'supplier-delete-blocked'}
        >
          {t('actions.delete')}
        </Button>
        {!deletable && <span id="supplier-delete-blocked" className="sr-only">{t('actions.deleteBlocked')}</span>}
      </div>
      <ConfirmDialog
        open={confirm === 'deactivate'}
        onClose={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); onSetActive(false); }}
        title={t('confirm.deactivateTitle', { name: supplier.name })}
        description={t('confirm.deactivateBody')}
        confirmLabel={t('actions.deactivate')}
      />
      <ConfirmDialog
        open={confirm === 'delete'}
        onClose={() => setConfirm(null)}
        onConfirm={() => { setConfirm(null); onDelete(); }}
        title={t('confirm.deleteTitle', { name: supplier.name })}
        description={t('confirm.deleteBody')}
        confirmLabel={t('actions.delete')}
        destructive
      />
    </>
  );
}
