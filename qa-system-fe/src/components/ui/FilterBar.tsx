import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Search, X } from 'lucide-react';
import { cn } from './cn';
import { Button } from './Button';
import { SearchSelect } from './SearchSelect';

export interface FilterDef {
  key: string;
  label: string;
  value: string;
  /** "all" option label; value '' means no filter */
  allLabel?: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}
export interface FilterBarProps {
  search?: { value: string; onChange: (v: string) => void; placeholder?: string };
  filters?: FilterDef[];
  onClear?: () => void;
  /** shown as "N results" */
  resultCount?: number;
  actions?: ReactNode;
  className?: string;
}
export function FilterBar({ search, filters = [], onClear, resultCount, actions, className }: FilterBarProps) {
  const { t } = useTranslation();
  const active = (search?.value ? 1 : 0) + filters.filter((f) => f.value !== '').length;
  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)} role="search">
      {search && (
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute inset-y-0 start-3 my-auto size-4 text-fg-subtle" aria-hidden />
          <input
            type="search"
            value={search.value}
            onChange={(e) => search.onChange(e.target.value)}
            placeholder={search.placeholder ?? t('actions.search')}
            aria-label={search.placeholder ?? t('actions.search')}
            className="h-9 w-full rounded-lg border border-line-strong bg-surface ps-9 pe-3 text-sm text-fg shadow-xs placeholder:text-fg-subtle/80 hover:border-fg-subtle/50 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15"
          />
        </div>
      )}
      {filters.map((f) => (
        <SearchSelect
          key={f.key}
          pill
          size="sm"
          prefix={f.label}
          placeholder={f.allLabel ?? t('filters.all')}
          options={f.options}
          value={f.value || null}
          onChange={(v) => f.onChange(v ?? '')}
          clearable
          className="w-auto min-w-40 max-w-[16rem]"
        />
      ))}
      {active > 0 && onClear && (
        <Button variant="ghost" size="sm" onClick={onClear} icon={<X className="size-3.5" aria-hidden />}>
          {t('filters.clear')}
        </Button>
      )}
      <div className="ms-auto flex items-center gap-3">
        {resultCount !== undefined && (
          <p className="tabular text-[13px] text-fg-subtle" aria-live="polite">
            {t('filters.results', { count: resultCount })}
          </p>
        )}
        {actions}
      </div>
    </div>
  );
}
