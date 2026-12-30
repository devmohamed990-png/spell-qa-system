import { useTranslation } from 'react-i18next';
import { Check, Lock } from 'lucide-react';
import type { EvaluationTemplate } from '@/domain/schemas';
import { criterionPoints, lockedCriterion, resolveScores, type Scores } from '@/domain/scoring';
import { cn } from '@/components/ui';
import { useLocalText } from '@/i18n';

/** Every criterion with all its options; the chosen option is highlighted with its points (the decision link is applied). */
export function CriteriaBreakdown({ template, scores, decision }: { template: EvaluationTemplate; scores: Scores; decision: string }) {
  const { t } = useTranslation('consignments');
  const lt = useLocalText();
  const resolved = resolveScores(template, decision, scores);
  const locked = lockedCriterion(template, decision);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {template.criteria.map((c) => {
        const chosen = resolved[c.key];
        const pts = criterionPoints(c, chosen);
        return (
          <section key={c.key} aria-label={lt(c.label)} className="rounded-xl border border-line bg-surface-2 p-4">
            <header className="mb-3 flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-semibold text-fg">
                  {lt(c.label)}
                  {locked === c.key && <Lock className="size-3.5 text-fg-subtle" aria-label={t('detail.lockedByDecision')} />}
                </h3>
                <p className="text-xs text-fg-subtle">{t('detail.weight', { weight: c.weight })}</p>
              </div>
              <p className="tabular text-sm font-semibold text-fg">
                {pts === null ? <span className="text-fg-subtle">{t('detail.notScored')}</span> : `${pts} / ${c.weight}`}
              </p>
            </header>
            <ul className="space-y-1.5">
              {c.options.map((o) => {
                const on = o.key === chosen;
                return (
                  <li
                    key={o.key}
                    data-chosen={on || undefined}
                    className={cn(
                      'flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-sm',
                      on ? 'border-brand bg-brand-soft font-medium text-brand-ink' : 'border-transparent text-fg-muted',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('flex size-4 items-center justify-center rounded-full border', on ? 'border-brand bg-brand text-brand-on' : 'border-line-strong')} aria-hidden>
                        {on && <Check className="size-3" strokeWidth={3} />}
                      </span>
                      {lt(o.label)}
                      {on && <span className="sr-only">{t('detail.chosen')}</span>}
                    </span>
                    <span className="tabular">{o.points}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
