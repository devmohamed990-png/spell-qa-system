import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { usePlatform } from '@/data/hooks';
import type { Company, Consignment, EvaluationTemplate, MaterialType, Supplier, TemplateBand, TemplateDecision } from '@/domain/schemas';
import { summarize, decisionOf, type ScoreSummary } from '@/domain/scoring';
import { bandFor } from '@/domain/classification';
import { expiryStatus, toIso, type ExpiryStatus } from '@/domain/expiry';
import { materialTypeFor } from '@/domain/materialType';
import { Badge, cn, TONE_SOFT } from '@/components/ui';
import type { ToneName } from '@/components/ui';

export interface TemplateResolver {
  active: EvaluationTemplate;
  templateFor: (version: number) => EvaluationTemplate;
}

/** The company's active template and a lookup by version (falls back to the active one). */
export function makeResolver(company: Company): TemplateResolver {
  const active = company.templates.find((t) => t.version === company.activeTemplateVersion) ?? company.templates[0]!;
  return { active, templateFor: (v) => company.templates.find((t) => t.version === v) ?? active };
}

export interface ConsignmentRow {
  c: Consignment;
  template: EvaluationTemplate;
  summary: ScoreSummary;
  decision: TemplateDecision | undefined;
  supplier: Supplier | undefined;
  expiry: ExpiryStatus;
  type: MaterialType;
  band: TemplateBand | null;
}

export function buildRows(consignments: Consignment[], suppliers: Supplier[], company: Company, today: string): ConsignmentRow[] {
  const { templateFor } = makeResolver(company);
  const byId = new Map(suppliers.map((s) => [s.id, s]));
  return consignments.map((c) => {
    const template = templateFor(c.templateVersion);
    const summary = summarize(template, c.scores, c.decision);
    return {
      c,
      template,
      summary,
      decision: decisionOf(template, c.decision),
      supplier: byId.get(c.supplierId),
      expiry: expiryStatus(c.expDate, today, company.expiryWarningDays),
      type: materialTypeFor(c.rmCode, company.materialTypes),
      band: bandFor(template, summary.percent),
    };
  });
}

export const today = (): string => toIso(new Date());

/** Resolves user ids to display names (ids that are not known users, such as `seed`, give an empty name). */
export function useUserName(): (id: string | null | undefined) => string {
  const platform = usePlatform();
  const users = platform.data?.users ?? [];
  return (id) => (id ? (users.find((u) => u.id === id)?.name ?? (id === 'seed' ? '' : id)) : '');
}

export function ExpiryBadge({ status }: { status: ExpiryStatus }): ReactNode {
  const { t } = useTranslation('consignments');
  if (status === 'EXPIRED') return <Badge tone="danger" size="sm">{t('expiry.EXPIRED')}</Badge>;
  if (status === 'EXPIRING') return <Badge tone="warning" size="sm">{t('expiry.EXPIRING')}</Badge>;
  return null;
}

const TYPE_TONE: Record<MaterialType, ToneName> = { API: 'brand', EXCIPIENT: 'info', OTHER: 'neutral' };
export function TypeBadge({ type }: { type: MaterialType }) {
  const { t } = useTranslation('consignments');
  return <Badge tone={TYPE_TONE[type]} size="sm" dot={false}>{t(`type.${type}`)}</Badge>;
}

export const norm = (s: string | null | undefined): string => (s ?? '').toLowerCase();

/** A tone-aware tile used for filter shortcuts on list pages. */
export function scoreTone(band: TemplateBand | null): ToneName {
  return band?.tone ?? 'neutral';
}

/** Inline notice (warning / info / danger) with an icon slot. */
export function Callout({ tone = 'warning', icon, title, children }: { tone?: ToneName; icon?: ReactNode; title?: ReactNode; children?: ReactNode }) {
  return (
    <div role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'} className={cn('flex items-start gap-3 rounded-xl border p-4 text-sm', TONE_SOFT[tone])}>
      {icon && <span className="mt-0.5 shrink-0 [&_svg]:size-4" aria-hidden>{icon}</span>}
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'text-[13px]')}>{children}</div>}
      </div>
    </div>
  );
}
