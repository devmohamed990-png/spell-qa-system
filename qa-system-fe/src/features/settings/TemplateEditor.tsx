import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, CircleCheck, Plus, Sparkles, Trash2, TriangleAlert } from 'lucide-react';
import type { EvaluationTemplate, I18nText, Tone } from '@/domain/schemas';
import { LIBRARY_IDS, libraryTemplate, type LibraryId } from '@/domain/templates/library';
import { Badge, Button, Card, CardHeader, ConfirmDialog, Input, IconButton, Select } from '@/components/ui';
import { useLocalText } from '@/i18n';
import { bandTable, moveItem, nextKey, templateMax, templateProblems, type TemplateProblem } from './lib';

const TONES: Tone[] = ['success', 'warning', 'danger', 'neutral'];

export interface TemplateEditorProps {
  value: EvaluationTemplate;
  onChange: (next: EvaluationTemplate) => void;
  disabled?: boolean;
  /** Hide the "Start from library" toolbar (the wizard shows its own picker). */
  hideLibrary?: boolean;
  /** Problems are computed by the parent when it needs them (to block saving); otherwise computed here. */
  problems?: TemplateProblem[];
}

function Pair({ label, value, onChange, disabled, testId }: { label: string; value: I18nText; onChange: (v: I18nText) => void; disabled?: boolean; testId?: string }) {
  const { t } = useTranslation('settings');
  return (
    <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2">
      <Input aria-label={`${label} (${t('template.english')})`} data-testid={testId ? `${testId}-en` : undefined} placeholder={t('template.english')} value={value.en} disabled={disabled} onChange={(e) => onChange({ ...value, en: e.target.value })} />
      <Input aria-label={`${label} (${t('template.arabic')})`} data-testid={testId ? `${testId}-ar` : undefined} dir="rtl" lang="ar" placeholder={t('template.arabic')} value={value.ar} disabled={disabled} onChange={(e) => onChange({ ...value, ar: e.target.value })} />
    </div>
  );
}

function Num({ label, value, onChange, disabled, min, max, step = 1, className, testId }: { label: string; value: number; onChange: (n: number) => void; disabled?: boolean; min?: number; max?: number; step?: number; className?: string; testId?: string }) {
  return (
    <Input
      type="number"
      inputMode="decimal"
      aria-label={label}
      data-testid={testId}
      min={min}
      max={max}
      step={step}
      value={Number.isFinite(value) ? value : ''}
      disabled={disabled}
      className={`tabular w-24 ${className ?? ''}`}
      onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
    />
  );
}

function Mover({ index, count, onMove, onRemove, disabled, label }: { index: number; count: number; onMove: (to: number) => void; onRemove: () => void; disabled?: boolean; label: string }) {
  const { t } = useTranslation('settings');
  return (
    <div className="flex shrink-0 items-center">
      <IconButton size="sm" label={`${t('template.moveUp')}: ${label}`} disabled={disabled || index === 0} onClick={() => onMove(index - 1)}>
        <ArrowUp className="size-4" aria-hidden />
      </IconButton>
      <IconButton size="sm" label={`${t('template.moveDown')}: ${label}`} disabled={disabled || index === count - 1} onClick={() => onMove(index + 1)}>
        <ArrowDown className="size-4" aria-hidden />
      </IconButton>
      <IconButton size="sm" label={`${t('template.remove')}: ${label}`} disabled={disabled} onClick={onRemove} className="hover:!text-danger">
        <Trash2 className="size-4" aria-hidden />
      </IconButton>
    </div>
  );
}

export function ProblemList({ problems }: { problems: TemplateProblem[] }) {
  const { t } = useTranslation('settings');
  if (problems.length === 0) {
    return (
      <p role="status" data-testid="template-valid" className="flex items-center gap-2 text-sm font-medium text-success-ink">
        <CircleCheck className="size-4" aria-hidden />
        {t('template.valid')}
      </p>
    );
  }
  return (
    <div role="alert" data-testid="template-problems">
      <p className="mb-2 flex items-center gap-2 text-sm font-semibold text-danger-ink">
        <TriangleAlert className="size-4" aria-hidden />
        {t('template.invalid', { count: problems.length })}
      </p>
      <ul className="list-disc space-y-1 ps-5 text-[13px] text-danger-ink">
        {problems.map((p, i) => (
          <li key={`${p.code}-${p.detail ?? ''}-${i}`} data-code={p.code}>
            {t(`template.issues.${p.code}`, { detail: p.detail ?? '' })}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Criteria, decisions and bands editor with live QA-27 validation and a score preview. */
export function TemplateEditor({ value, onChange, disabled, hideLibrary, problems }: TemplateEditorProps) {
  const { t } = useTranslation('settings');
  const lt = useLocalText();
  const [pendingLibrary, setPendingLibrary] = useState<LibraryId | null>(null);
  const list = problems ?? templateProblems(value);
  const set = (patch: Partial<EvaluationTemplate>) => onChange({ ...value, ...patch });

  const addCriterion = () => {
    const key = nextKey('criterion_', value.criteria.map((c) => c.key));
    set({ criteria: [...value.criteria, { key, label: { en: '', ar: '' }, weight: 10, options: [{ key: 'OPTION_1', label: { en: '', ar: '' }, points: 10 }, { key: 'OPTION_2', label: { en: '', ar: '' }, points: 0 }] }] });
  };
  const patchCriterion = (i: number, patch: Partial<EvaluationTemplate['criteria'][number]>) =>
    set({ criteria: value.criteria.map((c, k) => (k === i ? { ...c, ...patch } : c)) });
  const removeCriterion = (i: number) => {
    const gone = value.criteria[i]!.key;
    set({
      criteria: value.criteria.filter((_, k) => k !== i),
      decisions: value.decisions.map((d) => (d.linkedCriterion === gone ? { ...d, linkedCriterion: null, linkedOption: null } : d)),
    });
  };
  const removeOption = (ci: number, oi: number) => {
    const c = value.criteria[ci]!;
    const gone = c.options[oi]!.key;
    set({
      criteria: value.criteria.map((x, k) => (k === ci ? { ...x, options: x.options.filter((_, j) => j !== oi) } : x)),
      decisions: value.decisions.map((d) => (d.linkedCriterion === c.key && d.linkedOption === gone ? { ...d, linkedCriterion: null, linkedOption: null } : d)),
    });
  };
  const addDecision = () =>
    set({ decisions: [...value.decisions, { key: nextKey('DECISION_', value.decisions.map((d) => d.key)), label: { en: '', ar: '' }, tone: 'neutral', linkedCriterion: null, linkedOption: null }] });
  const patchDecision = (i: number, patch: Partial<EvaluationTemplate['decisions'][number]>) =>
    set({ decisions: value.decisions.map((d, k) => (k === i ? { ...d, ...patch } : d)) });
  const addBand = () =>
    set({ bands: [...value.bands, { key: nextKey('BAND_', value.bands.map((b) => b.key)), label: { en: '', ar: '' }, minPercent: 0, tone: 'neutral' }] });
  const patchBand = (i: number, patch: Partial<EvaluationTemplate['bands'][number]>) =>
    set({ bands: value.bands.map((b, k) => (k === i ? { ...b, ...patch } : b)) });

  const toneSelect = (label: string, tone: Tone, onTone: (t: Tone) => void) => (
    <Select aria-label={label} value={tone} disabled={disabled} onChange={(e) => onTone(e.target.value as Tone)} className="w-36">
      {TONES.map((x) => (
        <option key={x} value={x}>{t(`template.tones.${x}`)}</option>
      ))}
    </Select>
  );

  const section = (title: string, description: string, actions: ReactNode, body: ReactNode) => (
    <Card>
      <CardHeader title={title} description={description} actions={actions} />
      {body}
    </Card>
  );

  return (
    <div className="space-y-5">
      {!hideLibrary && (
        <Card className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-[15px] font-semibold text-fg"><Sparkles className="size-4 text-brand" aria-hidden />{t('template.libraryTitle')}</h3>
            <p className="text-[13px] text-fg-subtle">{t('template.libraryHint')}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {LIBRARY_IDS.map((id) => (
              <Button key={id} size="sm" disabled={disabled} onClick={() => setPendingLibrary(id)}>
                {t(`template.library.${id}`)}
              </Button>
            ))}
          </div>
        </Card>
      )}

      {section(
        t('template.criteria'),
        t('template.criteriaHint'),
        <Button size="sm" icon={<Plus className="size-4" aria-hidden />} disabled={disabled} onClick={addCriterion}>{t('template.addCriterion')}</Button>,
        <div className="space-y-4">
          {value.criteria.length === 0 && <p className="text-sm text-fg-subtle">{t('template.noCriteria')}</p>}
          {value.criteria.map((c, ci) => (
            <fieldset key={c.key} className="rounded-xl border border-line bg-surface-2 p-4" data-testid={`criterion-${c.key}`}>
              <legend className="sr-only">{lt(c.label) || c.key}</legend>
              <div className="flex flex-wrap items-start gap-2">
                <Pair label={t('template.criterionLabel')} value={c.label} disabled={disabled} testId={`criterion-${ci}-label`} onChange={(label) => patchCriterion(ci, { label })} />
                <label className="flex items-center gap-2 text-[13px] text-fg-muted">
                  {t('template.weight')}
                  <Num label={t('template.weight')} testId={`criterion-${ci}-weight`} value={c.weight} min={0} disabled={disabled} onChange={(weight) => patchCriterion(ci, { weight })} />
                </label>
                <Mover index={ci} count={value.criteria.length} disabled={disabled} label={lt(c.label) || c.key} onMove={(to) => set({ criteria: moveItem(value.criteria, ci, to) })} onRemove={() => removeCriterion(ci)} />
              </div>
              <p className="mt-1 text-[11px] text-fg-subtle">{t('template.key')}: <code dir="ltr">{c.key}</code></p>
              <div className="mt-3 space-y-2 border-s-2 border-line ps-3">
                {c.options.map((o, oi) => (
                  <div key={o.key} className="flex flex-wrap items-start gap-2" data-testid={`option-${c.key}-${o.key}`}>
                    <Pair label={t('template.optionLabel')} value={o.label} disabled={disabled} testId={`option-${ci}-${oi}-label`} onChange={(label) => patchCriterion(ci, { options: c.options.map((x, j) => (j === oi ? { ...x, label } : x)) })} />
                    <label className="flex items-center gap-2 text-[13px] text-fg-muted">
                      {t('template.points')}
                      <Num label={t('template.points')} testId={`option-${ci}-${oi}-points`} value={o.points} min={0} step={0.5} disabled={disabled} onChange={(points) => patchCriterion(ci, { options: c.options.map((x, j) => (j === oi ? { ...x, points } : x)) })} />
                    </label>
                    <Mover index={oi} count={c.options.length} disabled={disabled} label={lt(o.label) || o.key} onMove={(to) => patchCriterion(ci, { options: moveItem(c.options, oi, to) })} onRemove={() => removeOption(ci, oi)} />
                  </div>
                ))}
                <Button size="sm" variant="ghost" icon={<Plus className="size-4" aria-hidden />} disabled={disabled} onClick={() => patchCriterion(ci, { options: [...c.options, { key: nextKey('OPTION_', c.options.map((x) => x.key)), label: { en: '', ar: '' }, points: 0 }] })}>
                  {t('template.addOption')}
                </Button>
              </div>
            </fieldset>
          ))}
        </div>,
      )}

      {section(
        t('template.decisions'),
        t('template.decisionsHint'),
        <Button size="sm" icon={<Plus className="size-4" aria-hidden />} disabled={disabled} onClick={addDecision}>{t('template.addDecision')}</Button>,
        <div className="space-y-3">
          {value.decisions.map((d, di) => {
            const crit = value.criteria.find((c) => c.key === d.linkedCriterion);
            return (
              <div key={d.key} className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-surface-2 p-3" data-testid={`decision-${d.key}`}>
                <Pair label={t('template.decisionLabel')} value={d.label} disabled={disabled} testId={`decision-${di}-label`} onChange={(label) => patchDecision(di, { label })} />
                {toneSelect(t('template.tone'), d.tone, (tone) => patchDecision(di, { tone }))}
                <Select aria-label={t('template.linkedCriterion')} value={d.linkedCriterion ?? ''} disabled={disabled} className="w-44" onChange={(e) => patchDecision(di, { linkedCriterion: e.target.value || null, linkedOption: null })}>
                  <option value="">{t('template.noLink')}</option>
                  {value.criteria.map((c) => (
                    <option key={c.key} value={c.key}>{lt(c.label) || c.key}</option>
                  ))}
                </Select>
                {crit && (
                  <Select aria-label={t('template.linkedOption')} value={d.linkedOption ?? ''} disabled={disabled} className="w-44" onChange={(e) => patchDecision(di, { linkedOption: e.target.value || null })}>
                    <option value="">{t('template.unscored')}</option>
                    {crit.options.map((o) => (
                      <option key={o.key} value={o.key}>{lt(o.label) || o.key}</option>
                    ))}
                  </Select>
                )}
                <Mover index={di} count={value.decisions.length} disabled={disabled} label={lt(d.label) || d.key} onMove={(to) => set({ decisions: moveItem(value.decisions, di, to) })} onRemove={() => set({ decisions: value.decisions.filter((_, k) => k !== di) })} />
              </div>
            );
          })}
        </div>,
      )}

      {section(
        t('template.bands'),
        t('template.bandsHint'),
        <Button size="sm" icon={<Plus className="size-4" aria-hidden />} disabled={disabled} onClick={addBand}>{t('template.addBand')}</Button>,
        <div className="space-y-3">
          {value.bands.map((b, bi) => (
            <div key={b.key} className="flex flex-wrap items-start gap-2 rounded-xl border border-line bg-surface-2 p-3" data-testid={`band-${b.key}`}>
              <Pair label={t('template.bandLabel')} value={b.label} disabled={disabled} testId={`band-${bi}-label`} onChange={(label) => patchBand(bi, { label })} />
              <label className="flex items-center gap-2 text-[13px] text-fg-muted">
                {t('template.minPercent')}
                <Num label={t('template.minPercent')} testId={`band-${bi}-min`} value={b.minPercent} min={0} max={100} disabled={disabled} onChange={(minPercent) => patchBand(bi, { minPercent })} />
              </label>
              {toneSelect(t('template.tone'), b.tone, (tone) => patchBand(bi, { tone }))}
              <IconButton size="sm" label={`${t('template.remove')}: ${lt(b.label) || b.key}`} disabled={disabled} onClick={() => set({ bands: value.bands.filter((_, k) => k !== bi) })} className="hover:!text-danger">
                <Trash2 className="size-4" aria-hidden />
              </IconButton>
            </div>
          ))}
        </div>,
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('template.validation')} />
          <ProblemList problems={list} />
        </Card>
        <Card>
          <CardHeader title={t('template.preview')} description={t('template.previewHint')} />
          <p className="text-sm text-fg-muted">
            {t('template.maxPoints')}: <strong data-testid="max-points" className="tabular text-fg">{templateMax(value)}</strong>
          </p>
          <table className="mt-3 w-full text-sm">
            <caption className="sr-only">{t('template.bandTable')}</caption>
            <thead>
              <tr className="border-b border-line text-start text-xs text-fg-subtle">
                <th scope="col" className="py-1.5 text-start font-medium">{t('template.bandLabel')}</th>
                <th scope="col" className="py-1.5 text-start font-medium">{t('template.range')}</th>
                <th scope="col" className="py-1.5 text-end font-medium">{t('template.pointsRange')}</th>
              </tr>
            </thead>
            <tbody>
              {bandTable(value).map((r) => (
                <tr key={r.key} className="border-b border-line last:border-0">
                  <td className="py-2"><Badge tone={r.tone} size="sm">{lt(r.label) || r.key}</Badge></td>
                  <td className="tabular py-2 text-fg-muted">{r.to === null ? `>= ${r.from}%` : `${r.from}% - < ${r.to}%`}</td>
                  <td className="tabular py-2 text-end text-fg-muted">{r.to === null ? `${(templateMax(value) * r.from) / 100}+` : `${(templateMax(value) * r.from) / 100} - ${(templateMax(value) * r.to) / 100}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </div>

      <ConfirmDialog
        open={pendingLibrary !== null}
        onClose={() => setPendingLibrary(null)}
        title={t('template.libraryConfirmTitle')}
        description={t('template.libraryConfirmBody')}
        confirmLabel={t('template.libraryApply')}
        destructive
        onConfirm={() => {
          if (pendingLibrary) {
            const lib = libraryTemplate(pendingLibrary);
            onChange({ ...lib, version: value.version });
          }
          setPendingLibrary(null);
        }}
      />
    </div>
  );
}
