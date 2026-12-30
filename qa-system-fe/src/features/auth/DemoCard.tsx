import { useTranslation } from 'react-i18next';
import { Copy, FlaskConical, Wand2 } from 'lucide-react';
import { Button, useToast } from '@/components/ui';

function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation('auth');
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('demo.copied'));
    } catch {
      /* the value is visible; the user can select it */
    }
  };
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-xs text-fg-subtle">{label}</span>
      <code dir="ltr" className="min-w-0 flex-1 select-all truncate rounded-md border border-brand-soft-line bg-surface px-2 py-1 text-start font-mono text-[13px] font-semibold text-fg">{value}</code>
      <button type="button" onClick={() => void copy()} aria-label={`${t('demo.copy')}: ${label}`} className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line-strong bg-surface text-fg-subtle hover:text-fg">
        <Copy className="size-3.5" aria-hidden />
      </button>
    </div>
  );
}

/** Demo mode only (D-34): the public demo credentials with copy buttons and a "Fill in" shortcut. */
export function DemoCard({ username, password, onFill }: { username: string; password: string; onFill: () => void }) {
  const { t } = useTranslation('auth');
  return (
    <section data-testid="demo-card" aria-label={t('demo.title')} className="mt-6 rounded-xl border border-brand-soft-line bg-brand-soft p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand text-brand-on" aria-hidden><FlaskConical className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-brand-ink">{t('demo.title')}</h3>
          <p className="mt-0.5 text-[13px] text-fg-muted">{t('demo.body')}</p>
          <div className="mt-3 space-y-2">
            <CopyRow label={t('demo.username')} value={username} />
            <CopyRow label={t('demo.password')} value={password} />
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <p className="text-xs text-fg-subtle">{t('demo.note')}</p>
            <Button size="sm" variant="primary" icon={<Wand2 className="size-3.5" aria-hidden />} onClick={onFill}>{t('demo.fill')}</Button>
          </div>
        </div>
      </div>
    </section>
  );
}
