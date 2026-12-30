import { useTranslation } from 'react-i18next';
import { GitBranch, History, Info } from 'lucide-react';
import { useConsignments } from '@/data/hooks';
import { activeTemplate, applyTemplateEdit, sortBands, templateChanged } from '@/domain/templateValidation';
import { maxPoints } from '@/domain/scoring';
import { Badge, Card, CardHeader, Field, Input, Skeleton } from '@/components/ui';
import { TemplateEditor } from './TemplateEditor';
import { SaveBar } from './SaveBar';
import { templateProblems } from './lib';
import { useDraft, useSettings } from './context';

export function TemplatePage() {
  const { t } = useTranslation('settings');
  const { company, companyId, canManage, saving, save } = useSettings();
  const consignments = useConsignments(companyId);
  const active = activeTemplate(company);
  const [draft, setDraft, dirty] = useDraft(active);
  const problems = templateProblems(draft);
  const loaded = consignments.data !== undefined;
  const usingActive = consignments.data?.filter((c) => c.templateVersion === active.version).length ?? 0;
  /** QA-22: a changed template with scored consignments becomes a new version. */
  const willBump = loaded && usingActive > 0 && templateChanged(active, sortBands(draft));
  const nextVersion = Math.max(...company.templates.map((x) => x.version)) + 1;

  const onSave = () => {
    if (!consignments.data) return;
    void save(applyTemplateEdit(company, draft, consignments.data));
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={t('template.title')}
          description={t('template.subtitle')}
          actions={<Badge tone="brand" dot={false}>{t('template.activeVersion', { version: company.activeTemplateVersion })}</Badge>}
        />
        <Field label={t('template.name')} required>
          <Input value={draft.name} disabled={!canManage} onChange={(e) => setDraft({ ...draft, name: e.target.value })} className="max-w-md" />
        </Field>
        <p className="mt-3 text-xs text-fg-subtle">{t('template.scoresNote', { max: maxPoints(draft) })}</p>
      </Card>

      {!loaded && consignments.isPending && <Skeleton className="h-10 w-full" />}
      {willBump && (
        <p role="status" data-testid="version-bump" className="flex items-start gap-2.5 rounded-xl border border-info-line bg-info-soft px-4 py-3 text-[13px] text-info-ink">
          <GitBranch className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('template.willBump', { count: usingActive, current: active.version, next: nextVersion })}
        </p>
      )}
      {loaded && usingActive === 0 && dirty && (
        <p role="status" className="flex items-start gap-2.5 rounded-xl border border-line bg-surface-2 px-4 py-3 text-[13px] text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('template.inPlace', { version: active.version })}
        </p>
      )}

      <TemplateEditor value={draft} onChange={setDraft} disabled={!canManage} problems={problems} />

      <SaveBar canManage={canManage} dirty={dirty} valid={problems.length === 0 && loaded} saving={saving} onSave={onSave} onDiscard={() => setDraft(active)} />

      <Card>
        <CardHeader title={t('template.history')} description={t('template.historyHint')} />
        <ul className="divide-y divide-line" aria-label={t('template.history')}>
          {[...company.templates].sort((a, b) => b.version - a.version).map((v) => {
            const used = consignments.data?.filter((c) => c.templateVersion === v.version).length;
            return (
              <li key={v.version} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3" data-testid={`version-${v.version}`}>
                <History className="size-4 text-fg-subtle" aria-hidden />
                <span className="tabular text-sm font-semibold text-fg">{t('template.versionN', { version: v.version })}</span>
                {v.version === company.activeTemplateVersion && <Badge tone="success" size="sm">{t('template.active')}</Badge>}
                <span className="text-[13px] text-fg-muted">{v.name}</span>
                <span className="tabular ms-auto text-xs text-fg-subtle">
                  {t('template.versionMeta', { criteria: v.criteria.length, max: maxPoints(v), used: used ?? '-' })}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}
