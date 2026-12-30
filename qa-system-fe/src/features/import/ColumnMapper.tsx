import { useTranslation } from 'react-i18next';
import { Select, cn } from '@/components/ui';
import type { Grid } from './parse';

export interface MapperItem {
  key: string;
  label: string;
  required?: boolean;
  hint?: string;
}
export interface ColumnMapperProps {
  items: MapperItem[];
  headers: string[];
  /** a few data rows shown as samples */
  sample: Grid;
  mapping: Record<string, number | null>;
  onChange: (key: string, col: number | null) => void;
  caption: string;
  disabled?: boolean;
}

/** One row per target field: choose the source column (auto-matched by header), see sample values. */
export function ColumnMapper({ items, headers, sample, mapping, onChange, caption, disabled }: ColumnMapperProps) {
  const { t } = useTranslation('import');
  return (
    <div className="overflow-x-auto rounded-xl border border-line">
      <table className="w-full text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="border-b border-line bg-surface-2 text-xs text-fg-subtle">
            <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('mapper.field')}</th>
            <th scope="col" className="px-4 py-2.5 text-start font-medium">{t('mapper.column')}</th>
            <th scope="col" className="hidden px-4 py-2.5 text-start font-medium md:table-cell">{t('mapper.samples')}</th>
          </tr>
        </thead>
        <tbody>
          {items.map((it) => {
            const col = mapping[it.key] ?? null;
            const missing = it.required && col === null;
            const samples = col === null ? [] : sample.map((r) => r[col] ?? '').filter(Boolean).slice(0, 3);
            return (
              <tr key={it.key} className="border-b border-line last:border-0" data-testid={`map-${it.key}`}>
                <th scope="row" className="px-4 py-2.5 text-start font-medium text-fg">
                  {it.label}
                  {it.required && <span className="ms-0.5 text-danger" aria-hidden>*</span>}
                  {it.required && <span className="sr-only"> ({t('mapper.required')})</span>}
                  {it.hint && <span className="block text-xs font-normal text-fg-subtle">{it.hint}</span>}
                </th>
                <td className="px-4 py-2.5">
                  <Select
                    aria-label={`${it.label}: ${t('mapper.column')}`}
                    aria-invalid={missing || undefined}
                    className={cn('min-w-48', missing && 'border-danger')}
                    value={col === null ? '' : String(col)}
                    disabled={disabled}
                    onChange={(e) => onChange(it.key, e.target.value === '' ? null : Number(e.target.value))}
                  >
                    <option value="">{t('mapper.notMapped')}</option>
                    {headers.map((h, i) => (
                      <option key={i} value={i}>{h || t('mapper.unnamed', { n: i + 1 })}</option>
                    ))}
                  </Select>
                </td>
                <td className="hidden px-4 py-2.5 text-xs text-fg-subtle md:table-cell">
                  <span className="line-clamp-1" dir="auto">{samples.join('  |  ') || '-'}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
