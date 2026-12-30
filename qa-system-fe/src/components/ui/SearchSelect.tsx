import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Dialog, DialogBackdrop, DialogPanel, Popover, PopoverButton, PopoverPanel } from '@headlessui/react';
import { Check, ChevronDown, Lock, Minus, Search, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from './cn';

/* ---------------------------------------------------------------------------------------------
 * SearchSelect (single) and MultiSelect (checkboxes): searchable dropdowns with the same API and behaviour as the
 * Employee Portal and HR System ones: search box inside the panel, 5 visible rows (the rest scrolls), group headings,
 * hint text that is searched too, Arabic-variant insensitive matching, clear button, pill trigger with a prefix for
 * filter bars, read-only lock, keyboard navigation and a bottom sheet on phones.
 * ------------------------------------------------------------------------------------------- */

export interface SearchSelectOption {
  value: string;
  label: string;
  /** Optional group heading (options of one group should be adjacent). */
  group?: string;
  /** Secondary text, searched too. */
  hint?: string;
  disabled?: boolean;
}

interface BaseProps {
  options: SearchSelectOption[];
  /** Trigger text when nothing is selected (default "All"). */
  placeholder?: string;
  searchPlaceholder?: string;
  size?: 'sm' | 'md';
  disabled?: boolean;
  /** Value is shown but cannot be changed: focusable, lock icon, aria-readonly. */
  readOnly?: boolean;
  invalid?: boolean;
  /** Fully rounded trigger (filter bars). */
  pill?: boolean;
  /** Prefix shown in the trigger, e.g. "Status" -> "Status: Approved" (filter bars). */
  prefix?: string;
  id?: string;
  name?: string;
  'aria-label'?: string;
  className?: string;
}
export interface SearchSelectProps extends BaseProps {
  value: string | null;
  onChange: (value: string | null) => void;
  clearable?: boolean;
}
export interface MultiSelectProps extends BaseProps {
  value: string[];
  onChange: (values: string[]) => void;
}

/** Case, accent and Arabic-variant insensitive form used for matching. */
export const normalizeText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .trim();

function useMobile(): boolean {
  const q = '(max-width: 639px)';
  const get = () => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(q).matches : false);
  const [m, setM] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(q);
    const on = () => setM(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return m;
}

/** The list shows exactly this many rows (2.25rem each); everything else scrolls. */
const ROWS = 5;
const ROW_REM = 2.25;

interface PanelProps {
  multi: boolean;
  selected: string[];
  options: SearchSelectOption[];
  searchPlaceholder: string;
  label: string;
  onPick: (o: SearchSelectOption) => void;
  onSelectAll?: (all: SearchSelectOption[]) => void;
  onDeselect?: (all: SearchSelectOption[]) => void;
  onClose: () => void;
}

function Panel({ multi, selected, options, searchPlaceholder, label, onPick, onSelectAll, onDeselect, onClose }: PanelProps) {
  const { t } = useTranslation();
  const uid = useId();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [pinnedAtOpen] = useState(selected); // rows must not jump while toggling
  const listRef = useRef<HTMLUListElement>(null);

  const matches = useMemo(() => {
    const n = normalizeText(query);
    const hit = !n ? options : options.filter((o) => normalizeText(`${o.label} ${o.hint ?? ''}`).includes(n));
    if (multi && !n) return [...hit.filter((o) => pinnedAtOpen.includes(o.value)), ...hit.filter((o) => !pinnedAtOpen.includes(o.value))];
    return hit;
  }, [options, query, multi, pinnedAtOpen]);
  const scope = matches.filter((o) => !o.disabled);
  const hasAll = multi && scope.length >= 2;
  const off = hasAll ? 1 : 0;
  const inScope = scope.filter((o) => selected.includes(o.value)).length;
  const allOn = scope.length > 0 && inScope === scope.length;
  const someOn = inScope > 0 && !allOn;
  const rowCount = matches.length + off;
  const idx = Math.min(active, Math.max(rowCount - 1, 0));
  const toggleAll = () => (allOn ? onDeselect?.(scope) : onSelectAll?.(scope));
  const rowId = (r: number) => `${uid}-${r}`;

  useEffect(() => {
    listRef.current?.querySelector('[data-active="true"]')?.scrollIntoView?.({ block: 'nearest' });
  }, [idx, rowCount]);

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const n = rowCount;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (n) setActive((idx + 1) % n);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (n) setActive((idx - 1 + n) % n);
    } else if ((e.key === 'Home' || e.key === 'End') && (!query || e.ctrlKey)) {
      e.preventDefault();
      setActive(e.key === 'Home' ? 0 : Math.max(n - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (hasAll && idx === 0) toggleAll();
      else {
        const o = matches[idx - off];
        if (o && !o.disabled) onPick(o);
      }
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      onClose();
    }
  };

  const box = (state: 'on' | 'some' | 'off') => (
    <span className={cn('flex size-4 shrink-0 items-center justify-center rounded border transition-colors duration-100', state !== 'off' ? 'border-brand bg-brand text-brand-on' : 'border-line-strong bg-surface')} aria-hidden>
      {state === 'some' ? <Minus className="size-3" strokeWidth={3} /> : <Check className={cn('size-3 transition duration-100', state === 'on' ? 'scale-100 opacity-100' : 'scale-50 opacity-0')} strokeWidth={3} />}
    </span>
  );
  const rowCls = (r: number) => cn('flex min-h-9 cursor-pointer items-center gap-2.5 rounded-md px-3 py-1.5 text-[13px] transition-colors duration-75', r === idx && 'bg-brand-soft');

  let lastGroup: string | undefined;
  return (
    <div className="flex max-h-[80dvh] flex-col">
      <div className="relative border-b border-line p-2">
        <Search className="pointer-events-none absolute start-5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle" aria-hidden />
        <input
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls={`${uid}-list`}
          aria-activedescendant={rowCount ? rowId(idx) : undefined}
          aria-label={label}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={onKey}
          placeholder={searchPlaceholder}
          autoComplete="off"
          className="h-9 w-full rounded-lg border border-line-strong bg-surface ps-9 pe-3 text-[13px] text-fg placeholder:text-fg-subtle/80 focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15"
        />
      </div>
      <div className="min-h-0">
        <div data-testid="select-scroll" className="overflow-y-auto overscroll-contain p-1" style={{ maxHeight: `${ROWS * ROW_REM + 0.5}rem` }}>
          <ul ref={listRef} id={`${uid}-list`} role="listbox" aria-label={label} aria-multiselectable={multi || undefined}>
            {matches.length === 0 && <li role="presentation" className="px-3 py-2.5 text-center text-[13px] text-fg-subtle">{t('filters.pick.noResults')}</li>}
            {hasAll && (
              <li role="presentation" className="sticky top-0 z-10 -mx-1 -mt-1 mb-1 border-b border-line bg-surface px-1 pb-1 pt-1">
                <div
                  id={rowId(0)}
                  role="option"
                  aria-selected={allOn}
                  data-active={idx === 0}
                  onMouseDown={(e) => e.preventDefault()}
                  onMouseMove={() => setActive(0)}
                  onClick={toggleAll}
                  className={cn(rowCls(0), 'font-medium')}
                >
                  {box(allOn ? 'on' : someOn ? 'some' : 'off')}
                  <span className="min-w-0 flex-1 truncate">{query.trim() ? t('filters.pick.selectAllResults') : t('filters.pick.selectAll')}</span>
                </div>
              </li>
            )}
            {matches.map((o, i) => {
              const r = i + off;
              const on = selected.includes(o.value);
              const heading = o.group && o.group !== lastGroup ? o.group : null;
              lastGroup = o.group;
              return (
                <li key={o.value} role="presentation">
                  {heading && <div className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-fg-subtle">{heading}</div>}
                  <div
                    id={rowId(r)}
                    role="option"
                    aria-selected={on}
                    aria-disabled={o.disabled || undefined}
                    data-active={r === idx}
                    onMouseDown={(e) => e.preventDefault()}
                    onMouseMove={() => setActive(r)}
                    onClick={() => !o.disabled && onPick(o)}
                    className={cn(rowCls(r), on && !multi && 'font-semibold text-brand-ink', o.disabled && 'cursor-not-allowed opacity-50')}
                  >
                    {multi && box(on ? 'on' : 'off')}
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{o.label}</span>
                      {o.hint && <span className="block truncate text-xs font-normal text-fg-subtle">{o.hint}</span>}
                    </span>
                    {!multi && on && <Check className="size-4 shrink-0 text-brand-ink" aria-hidden />}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
      {(multi || matches.length > ROWS) && (
        <p className="flex items-center justify-between gap-2 border-t border-line bg-surface-2 px-3 py-1 text-xs text-fg-subtle">
          <span>{multi ? t('filters.pick.selected', { n: selected.length }) : ''}</span>
          {matches.length > ROWS && <span>{t('filters.pick.count', { n: matches.length })}</span>}
        </p>
      )}
    </div>
  );
}

interface ShellProps extends BaseProps {
  multi: boolean;
  selected: string[];
  onPick: (o: SearchSelectOption) => void;
  onSelectAll?: (all: SearchSelectOption[]) => void;
  onDeselect?: (all: SearchSelectOption[]) => void;
  onClearAll: () => void;
  clearable: boolean;
}

function Shell(p: ShellProps) {
  const { t } = useTranslation();
  const mobile = useMobile();
  const [sheet, setSheet] = useState(false);
  const labelOf = (v: string) => p.options.find((o) => o.value === v)?.label ?? v;
  const empty = p.selected.length === 0;
  const text = empty ? (p.placeholder ?? t('filters.pick.all')) : p.selected.length > 2 ? t('filters.pick.selected', { n: p.selected.length }) : p.selected.map(labelOf).join(', ');
  const aria = p['aria-label'] ?? p.prefix;
  const label = aria ?? p.placeholder ?? t('filters.pick.select');
  const ro = !!p.readOnly && !p.disabled;

  const h = p.size === 'sm' ? 'h-9 text-[13px]' : 'h-9 text-sm';
  const triggerCls = cn(
    'group relative flex w-full items-center gap-1.5 border bg-surface text-start text-fg shadow-xs transition-[border-color,box-shadow] duration-150 hover:border-fg-subtle/50 focus:outline-none focus-visible:ring-4 focus-visible:ring-brand/15 aria-expanded:border-brand aria-expanded:ring-4 aria-expanded:ring-brand/15 disabled:cursor-not-allowed disabled:bg-sunken disabled:text-fg-subtle',
    p.pill ? 'rounded-full ps-3.5' : 'rounded-lg ps-3',
    h,
    p.clearable && !empty && !ro ? 'pe-14' : 'pe-8',
    p.pill && !empty ? 'border-brand-soft-line bg-brand-soft text-brand-ink' : 'border-line-strong',
    p.invalid && 'border-danger',
    ro && 'bg-sunken',
  );
  const content: ReactNode = (
    <>
      <span className="min-w-0 flex-1 truncate">
        {p.prefix && <span className="text-fg-muted">{p.prefix}: </span>}
        <span className={cn(empty ? (p.prefix ? 'font-medium' : 'text-fg-subtle') : 'font-medium')}>{text}</span>
      </span>
      <ChevronDown className="pointer-events-none absolute end-2.5 top-1/2 size-4 -translate-y-1/2 text-fg-subtle transition-transform group-aria-expanded:rotate-180" aria-hidden />
    </>
  );
  const common = {
    id: p.id,
    disabled: p.disabled,
    'aria-label': aria ? `${aria}${empty ? '' : `: ${p.selected.map(labelOf).join(', ')}`}` : undefined,
    'aria-invalid': p.invalid ? (true as const) : undefined,
    'aria-haspopup': 'listbox' as const,
    className: triggerCls,
  };
  const clear = p.clearable && !empty && !p.disabled && (
    <button type="button" aria-label={t('filters.pick.clearValue')} onClick={p.onClearAll} className={cn('absolute end-7 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center text-fg-subtle hover:bg-sunken hover:text-fg focus-visible:ring-4 focus-visible:ring-brand/15 focus-visible:outline-none', p.pill ? 'rounded-full' : 'rounded-md')}>
      <X className="size-3.5" aria-hidden />
    </button>
  );
  const panelProps = (close: () => void): PanelProps => ({
    multi: p.multi,
    selected: p.selected,
    options: p.options,
    searchPlaceholder: p.searchPlaceholder ?? t('filters.pick.search'),
    label,
    onPick: (o) => {
      p.onPick(o);
      if (!p.multi) close();
    },
    onSelectAll: p.onSelectAll,
    onDeselect: p.onDeselect,
    onClose: close,
  });

  if (ro) {
    return (
      <div className={cn('relative', p.className)}>
        <input id={p.id} name={p.name} readOnly aria-readonly="true" aria-label={p['aria-label']} aria-invalid={p.invalid ? true : undefined} value={empty ? '-' : p.selected.map(labelOf).join(', ')} className={cn(triggerCls, 'truncate px-3')} />
        <Lock className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-fg-subtle" aria-hidden />
      </div>
    );
  }
  if (mobile) {
    return (
      <div className={cn('relative', p.className)}>
        <button type="button" {...common} onClick={() => setSheet(true)}>{content}</button>
        {clear}
        {p.name && <input type="hidden" name={p.name} value={p.selected.join(',')} />}
        <Dialog open={sheet} onClose={() => setSheet(false)} className="relative z-[80]">
          <DialogBackdrop transition className="fixed inset-0 bg-[var(--overlay)] transition duration-200 data-[closed]:opacity-0" />
          <div className="fixed inset-x-0 bottom-0">
            <DialogPanel transition className="w-full rounded-t-2xl border border-line bg-surface pb-[env(safe-area-inset-bottom)] shadow-modal transition duration-200 data-[closed]:translate-y-full">
              <Panel {...panelProps(() => setSheet(false))} />
              {p.multi && (
                <div className="border-t border-line p-2">
                  <button type="button" onClick={() => setSheet(false)} className="h-9 w-full rounded-lg bg-brand text-[13px] font-semibold text-brand-on">{t('filters.pick.done')}</button>
                </div>
              )}
            </DialogPanel>
          </div>
        </Dialog>
      </div>
    );
  }
  return (
    <Popover className={cn('relative', p.className)}>
      <PopoverButton {...common}>{content}</PopoverButton>
      {clear}
      {p.name && <input type="hidden" name={p.name} value={p.selected.join(',')} />}
      <PopoverPanel focus transition anchor="bottom start" className="z-[80] w-(--button-width) min-w-64 overflow-hidden rounded-xl border border-line bg-surface shadow-pop transition duration-100 data-[closed]:scale-95 data-[closed]:opacity-0 [--anchor-gap:6px] [--anchor-padding:8px]">
        {({ close }) => <Panel {...panelProps(close)} />}
      </PopoverPanel>
    </Popover>
  );
}

/** Searchable single select. `clearable` adds an (x) that resets to null. */
export function SearchSelect({ value, onChange, clearable = false, ...rest }: SearchSelectProps) {
  return <Shell {...rest} multi={false} selected={value ? [value] : []} clearable={clearable} onPick={(o) => onChange(o.value)} onClearAll={() => onChange(null)} />;
}

/** Searchable multi select with checkboxes and "Select all" for the current matches. */
export function MultiSelect({ value, onChange, ...rest }: MultiSelectProps) {
  return (
    <Shell
      {...rest}
      multi
      selected={value}
      clearable
      onPick={(o) => onChange(value.includes(o.value) ? value.filter((v) => v !== o.value) : [...value, o.value])}
      onSelectAll={(all) => onChange([...new Set([...value, ...all.map((o) => o.value)])])}
      onDeselect={(all) => onChange(value.filter((v) => !all.some((o) => o.value === v)))}
      onClearAll={() => onChange([])}
    />
  );
}
