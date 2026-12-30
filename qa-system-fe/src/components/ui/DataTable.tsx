import { useMemo, useState, type KeyboardEvent, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { cn } from './cn';
import { EmptyState } from './States';
import { Pagination } from './Pagination';
import { Skeleton } from './States';

export type SortValue = string | number | null | undefined;
export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Provide to make the column sortable. */
  sortValue?: (row: T) => SortValue;
  /** numbers: right-aligned (logical end) with tabular figures */
  numeric?: boolean;
  align?: 'start' | 'center' | 'end';
  width?: string;
  /** hide below a breakpoint */
  hideBelow?: 'sm' | 'md' | 'lg' | 'xl' | 'xl+' | '2xl';
  className?: string;
}
export type SortState = { key: string; dir: 'asc' | 'desc' } | null;
export type Density = 'compact' | 'comfortable';

export interface DataTableProps<T> {
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  onRowClick?: (row: T) => void;
  /** accessible table name */
  caption: string;
  loading?: boolean;
  empty?: ReactNode;
  density?: Density;
  /** 0 disables pagination; default 25 */
  pageSize?: number;
  defaultSort?: SortState;
  stickyHeader?: boolean;
  /** max height of the scroll area (enables the sticky header) */
  maxHeight?: string;
  rowClassName?: (row: T) => string | undefined;
  className?: string;
  /**
   * Relaxed row design: fixed row height (64px comfortable / 48px compact), no wrapping, hairline dividers, start-edge
   * accent on hover, sticky first column, trailing chevron on clickable rows, page-size choices.
   */
  relaxed?: boolean;
  /** localStorage key that remembers the density (UI preference). */
  densityKey?: string;
  /** Page-size choices shown in the footer, e.g. [25, 50, 100]. */
  pageSizeOptions?: number[];
}

const HIDE = { sm: 'hidden sm:table-cell', md: 'hidden md:table-cell', lg: 'hidden lg:table-cell', xl: 'hidden xl:table-cell', 'xl+': 'hidden min-[1400px]:table-cell', '2xl': 'hidden 2xl:table-cell' } as const;

export function compareValues(a: SortValue, b: SortValue): number {
  const an = a === null || a === undefined || a === '';
  const bn = b === null || b === undefined || b === '';
  if (an && bn) return 0;
  if (an) return 1; // empty values always last
  if (bn) return -1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  onRowClick,
  caption,
  loading,
  empty,
  density: densityProp = 'comfortable',
  pageSize = 25,
  defaultSort = null,
  stickyHeader = true,
  maxHeight = '70vh',
  rowClassName,
  className,
  relaxed = false,
  densityKey,
  pageSizeOptions,
}: DataTableProps<T>) {
  const { t } = useTranslation();
  const [sort, setSort] = useState<SortState>(defaultSort);
  const [page, setPage] = useState(1);
  const [density, setDensityState] = useState<Density>(() => {
    if (densityKey) {
      try {
        const v = localStorage.getItem(densityKey);
        if (v === 'comfortable' || v === 'compact') return v;
      } catch {
        /* preference only */
      }
    }
    return densityProp;
  });
  const setDensity = (d: Density) => {
    setDensityState(d);
    if (densityKey) {
      try {
        localStorage.setItem(densityKey, d);
      } catch {
        /* preference only */
      }
    }
  };
  const [size, setSize] = useState(pageSize);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const sv = col.sortValue;
    const m = sort.dir === 'asc' ? 1 : -1;
    return rows
      .map((r, i) => ({ r, i }))
      .sort((x, y) => {
        const a = sv(x.r);
        const b = sv(y.r);
        const aEmpty = a === null || a === undefined || a === '';
        const bEmpty = b === null || b === undefined || b === '';
        if (aEmpty || bEmpty) return compareValues(a, b) || x.i - y.i;
        return m * compareValues(a, b) || x.i - y.i;
      })
      .map((x) => x.r);
  }, [rows, columns, sort]);

  const paged = size > 0;
  const pages = paged ? Math.max(1, Math.ceil(sorted.length / size)) : 1;
  const current = Math.min(page, pages);
  const visible = paged ? sorted.slice((current - 1) * size, current * size) : sorted;

  const toggle = (c: Column<T>) => {
    if (!c.sortValue) return;
    setSort((s) => (s?.key !== c.key ? { key: c.key, dir: 'asc' } : s.dir === 'asc' ? { key: c.key, dir: 'desc' } : null));
    setPage(1);
  };
  const alignClass = (c: Column<T>) => {
    const a = c.align ?? (c.numeric ? 'end' : 'start');
    return a === 'end' ? 'text-end' : a === 'center' ? 'text-center' : 'text-start';
  };
  const cellPad = relaxed ? cn('px-4 py-2', density === 'compact' ? 'h-12' : 'h-16') : density === 'compact' ? 'px-3.5 py-1.5' : 'px-3.5 py-3';
  const chevron = relaxed && !!onRowClick;
  const onKey = (e: KeyboardEvent, row: T) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onRowClick?.(row);
    }
  };

  return (
    <div className={cn('overflow-hidden rounded-xl border border-line bg-surface shadow-card', className)}>
      <div className="overflow-auto overscroll-x-contain" style={stickyHeader ? { maxHeight } : undefined}>
        <table className={cn('w-full border-separate border-spacing-0 text-sm', relaxed && 'min-w-[34rem] table-fixed')}>
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const ariaSort = !c.sortValue ? undefined : active ? (sort!.dir === 'asc' ? 'ascending' : 'descending') : 'none';
                return (
                  <th
                    key={c.key}
                    scope="col"
                    aria-sort={ariaSort}
                    style={c.width ? { width: c.width } : undefined}
                    className={cn(
                      'border-b border-line bg-surface-2 px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle',
                      relaxed && 'px-4 py-3 text-[12px] tracking-[0.06em]',
                      stickyHeader && 'sticky top-0 z-10',
                      relaxed && c === columns[0] && 'start-0 z-20',
                      alignClass(c),
                      c.hideBelow && HIDE[c.hideBelow],
                    )}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggle(c)}
                        className={cn(
                          '-mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 uppercase tracking-wide transition-colors hover:bg-sunken hover:text-fg',
                          c.numeric && 'flex-row-reverse',
                          active && 'text-fg',
                        )}
                      >
                        {c.header}
                        {active ? (
                          sort!.dir === 'asc' ? <ArrowUp className="size-3" aria-hidden /> : <ArrowDown className="size-3" aria-hidden />
                        ) : (
                          <ArrowUpDown className="size-3 opacity-40" aria-hidden />
                        )}
                      </button>
                    ) : (
                      c.header
                    )}
                  </th>
                );
              })}
              {chevron && <th scope="col" className={cn('w-10 border-b border-line bg-surface-2', stickyHeader && 'sticky top-0 z-10')}><span className="sr-only">{t('actions.view')}</span></th>}
            </tr>
          </thead>
          <tbody>
            {loading &&
              Array.from({ length: 6 }).map((_, i) => (
                <tr key={`sk${i}`}>
                  {columns.map((c) => (
                    <td key={c.key} className={cn('border-b border-line', cellPad, c.hideBelow && HIDE[c.hideBelow])}>
                      <Skeleton className="h-4 w-full max-w-[9rem]" />
                    </td>
                  ))}
                </tr>
              ))}
            {!loading &&
              visible.map((row) => (
                <tr
                  key={rowKey(row)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  onKeyDown={onRowClick ? (e) => onKey(e, row) : undefined}
                  tabIndex={onRowClick ? 0 : undefined}
                  className={cn(
                    'group transition-colors',
                    onRowClick && 'cursor-pointer hover:bg-brand-soft/60 focus-visible:bg-brand-soft/60',
                    relaxed && 'focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand',
                    rowClassName?.(row),
                  )}
                >
                  {columns.map((c) => (
                    <td
                      key={c.key}
                      className={cn(
                        'border-b border-line text-fg group-last:[&]:border-b-0',
                        cellPad,
                        alignClass(c),
                        c.numeric && 'tabular',
                        c.hideBelow && HIDE[c.hideBelow],
                        relaxed && 'overflow-hidden',
                        relaxed && c === columns[0] && 'sticky start-0 z-[1] bg-surface group-hover:bg-brand-soft group-hover:shadow-[inset_2px_0_0_var(--brand)] rtl:group-hover:shadow-[inset_-2px_0_0_var(--brand)]',
                        c.className,
                      )}
                    >
                      {c.cell(row)}
                    </td>
                  ))}
                  {chevron && (
                    <td className={cn('border-b border-line text-fg-subtle group-last:[&]:border-b-0', cellPad, 'px-2')}>
                      <ChevronRight className="size-4 transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden />
                    </td>
                  )}
                </tr>
              ))}
          </tbody>
        </table>
        {!loading && sorted.length === 0 && (empty ?? <EmptyState compact title={t('table.emptyTitle')} description={t('table.emptyBody')} />)}
      </div>
      {!loading && sorted.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-surface-2 px-3.5 py-2">
          <div className="flex items-center gap-1 text-xs text-fg-subtle" role="group" aria-label={t('table.density')}>
            {(['comfortable', 'compact'] as const).map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={density === d}
                onClick={() => setDensity(d)}
                className={cn('rounded-md px-2 py-1 font-medium transition-colors', density === d ? 'bg-surface text-fg shadow-xs ring-1 ring-line' : 'hover:text-fg')}
              >
                {t(`table.${d}`)}
              </button>
            ))}
          </div>
          {paged ? (
            <div className="flex flex-wrap items-center gap-3">
              {pageSizeOptions && (
                <label className="flex items-center gap-1.5 text-xs text-fg-subtle">
                  {t('table.rowsPerPage')}
                  <select
                    value={size}
                    onChange={(e) => {
                      setSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-7 rounded-md border border-line-strong bg-surface px-1.5 text-xs text-fg"
                  >
                    {pageSizeOptions.map((n) => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
              )}
              <Pagination page={current} pageSize={size} total={sorted.length} onPageChange={setPage} />
            </div>
          ) : (
            <p className="tabular text-xs text-fg-subtle">{t('filters.results', { count: sorted.length })}</p>
          )}
        </div>
      )}
    </div>
  );
}
