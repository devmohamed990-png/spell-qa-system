import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy } from 'lucide-react';
import { useActivateLicense } from '@/data/hooks';
import { Button, Field, Textarea, useToast } from '@/components/ui';
import type { LicenseStatus } from './types';

/** Installation ID in a large mono box with a Copy button (toast on copy). */
export function InstallationId({ id }: { id: string }) {
  const { t } = useTranslation('license');
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-[13px] font-medium text-fg">{t('installationId')}</p>
      <div className="flex items-center gap-2">
        <code dir="ltr" data-testid="installation-id" className="min-w-0 flex-1 select-all break-all rounded-lg border border-line-strong bg-sunken px-3 py-2.5 text-start font-mono text-[15px] font-semibold tracking-wide text-fg">
          {id}
        </code>
        <Button type="button" variant="secondary" icon={<Copy className="size-4" aria-hidden />} onClick={() => void copy()} aria-label={t('copy')}>
          <span className="hidden sm:inline">{t('copy')}</span>
        </Button>
      </div>
    </div>
  );
}

/** Maps an activation error code to a translated message. */
export function activationMessage(t: (k: string) => string, error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  switch (code) {
    case 'LICENSE_INVALID':
    case 'LICENSE_OTHER_INSTALLATION':
    case 'LICENSE_EXPIRED':
    case 'FORBIDDEN':
      return t(`errors.${code}`);
    case 'NETWORK':
      return t('errors.NETWORK');
    default:
      return t('errors.OTHER');
  }
}

/** Key textarea + submit, used by the activation page and the Replace license dialog. */
export function LicenseKeyForm({ submitLabel, onActivated, footerLeft }: { submitLabel: string; onActivated?: (s: LicenseStatus) => void; footerLeft?: React.ReactNode }) {
  const { t } = useTranslation('license');
  const toast = useToast();
  const activate = useActivateLicense();
  const [key, setKey] = useState('');
  const [error, setError] = useState<string | null>(null);
  const trimmed = key.replace(/\s+/g, '');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (trimmed.length < 10 || activate.isPending) return;
    setError(null);
    try {
      const status = await activate.mutateAsync(trimmed);
      toast.success(t('activated'));
      setKey('');
      onActivated?.(status);
    } catch (err) {
      setError(activationMessage(t as (k: string) => string, err));
    }
  };
  return (
    <form className="space-y-4" noValidate onSubmit={(e) => void submit(e)} aria-busy={activate.isPending}>
      {error && <p role="alert" className="rounded-xl border border-danger-line bg-danger-soft p-3.5 text-[13px] text-danger-ink">{error}</p>}
      <Field label={t('key')} required>
        <Textarea dir="ltr" rows={4} spellCheck={false} autoComplete="off" placeholder={t('keyPlaceholder')} className="break-all font-mono text-xs text-start placeholder:font-sans placeholder:text-sm" value={key} onChange={(e) => setKey(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between gap-3">
        <span>{footerLeft}</span>
        <Button type="submit" variant="primary" loading={activate.isPending} disabled={trimmed.length < 10}>{submitLabel}</Button>
      </div>
    </form>
  );
}
