import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, RefreshCw } from 'lucide-react';
import { Badge, Button, Card, CardHeader, Dialog, type ToneName } from '@/components/ui';
import { formatDate } from '@/i18n';
import { InstallationId, LicenseKeyForm } from './LicenseParts';
import { badgeOf, LICENSE_CRITICAL_DAYS, type LicenseBadge, type LicenseStatus } from './types';

const TONE: Record<LicenseBadge, ToneName> = { active: 'success', soon: 'warning', expired: 'danger', invalid: 'danger' };

/** Share of the license term that is left (issued -> expires), 0..100. Perpetual licenses have no meter. */
function remainingShare(s: LicenseStatus): number | null {
  if (!s.expires || !s.issued || s.daysLeft === null) return null;
  const total = (Date.parse(s.expires) - Date.parse(s.issued)) / 86_400_000;
  if (!(total > 0)) return null;
  return Math.max(0, Math.min(100, (s.daysLeft / total) * 100));
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0">
      <dt className="text-fg-subtle">{label}</dt>
      <dd className="min-w-0 truncate text-end font-medium text-fg">{children}</dd>
    </div>
  );
}

/** Status, licensee, dates, days left and installation ID; admins can replace the license. */
export function LicenseCard({ status, canReplace }: { status: LicenseStatus; canReplace: boolean }) {
  const { t } = useTranslation('license');
  const [open, setOpen] = useState(false);
  const badge = badgeOf(status);
  const share = remainingShare(status);
  const critical = status.daysLeft !== null && status.daysLeft <= LICENSE_CRITICAL_DAYS;
  return (
    <>
      <Card>
        <CardHeader
          title={t('card.title')}
          description={t('card.subtitle')}
          actions={<span data-testid="license-badge"><Badge tone={TONE[badge]}>{t(`badge.${badge}`)}</Badge></span>}
        />
        <dl>
          <Row label={t('card.licensee')}>{status.licensee ?? '-'}</Row>
          <Row label={t('card.issued')}>{status.issued ? formatDate(status.issued) : '-'}</Row>
          <Row label={t('card.expires')}>{status.expires ? formatDate(status.expires) : t('card.perpetual')}</Row>
          <Row label={t('card.daysLeft')}>
            {status.expires ? (
              <span className="tabular" data-testid="days-left">{status.daysLeft ?? '-'}</span>
            ) : (
              t('card.noExpiry')
            )}
          </Row>
        </dl>
        {share !== null && (
          <div className="mt-3 h-2 overflow-hidden rounded-full bg-sunken" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share)} aria-label={t('card.daysLeft')}>
            <div className={critical ? 'h-full rounded-full bg-danger' : status.daysLeft !== null && status.daysLeft <= 30 ? 'h-full rounded-full bg-warning' : 'h-full rounded-full bg-success'} style={{ width: `${share}%` }} />
          </div>
        )}
        <div className="mt-5">
          <InstallationId id={status.installationId} />
        </div>
        {canReplace && (
          <div className="mt-5 flex justify-end">
            <Button variant="secondary" icon={<RefreshCw className="size-4" aria-hidden />} onClick={() => setOpen(true)}>{t('card.replace')}</Button>
          </div>
        )}
      </Card>
      {open && (
        <Dialog open onClose={() => setOpen(false)} title={t('replace.title')} description={t('replace.body')} size="md">
          <div className="space-y-4">
            <p className="flex items-center gap-2 text-[13px] text-fg-subtle"><KeyRound className="size-4" aria-hidden />{t('replace.hint')}</p>
            <LicenseKeyForm submitLabel={t('replace.submit')} onActivated={() => setOpen(false)} />
          </div>
        </Dialog>
      )}
    </>
  );
}
