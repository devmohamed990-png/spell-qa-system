import { useContext, useEffect, useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Save, Undo2 } from 'lucide-react';
import { Button } from '@/components/ui';
import { SettingsContext } from './context';

/** Sticky-ish footer with Save / Discard for a settings page. */
export function SaveBar({ dirty, valid = true, saving, canManage, onSave, onDiscard }: { dirty: boolean; valid?: boolean; saving: boolean; canManage: boolean; onSave: () => void; onDiscard: () => void }) {
  const { t } = useTranslation('settings');
  const ctx = useContext(SettingsContext);
  const id = useId();
  const report = ctx?.reportDirty;
  useEffect(() => {
    report?.(id, dirty);
    return () => report?.(id, false);
  }, [report, id, dirty]);
  if (!canManage) return null;
  return (
    <div className="mt-5 flex flex-wrap items-center justify-end gap-2 rounded-xl border border-line bg-surface-2 px-4 py-3">
      {dirty && <span className="me-auto text-[13px] text-fg-subtle" role="status">{t('unsaved')}</span>}
      <Button variant="ghost" icon={<Undo2 className="size-4" aria-hidden />} disabled={!dirty || saving} onClick={onDiscard}>{t('discard')}</Button>
      <Button variant="primary" icon={<Save className="size-4" aria-hidden />} loading={saving} disabled={!dirty || !valid} onClick={onSave}>{t('save')}</Button>
    </div>
  );
}
