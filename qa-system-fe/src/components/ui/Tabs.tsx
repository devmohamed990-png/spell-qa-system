import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { cn } from './cn';

export interface TabItem {
  key: string;
  label: ReactNode;
  count?: number;
  icon?: ReactNode;
  disabled?: boolean;
}
export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (key: string) => void;
  /** used to link each tab to `${idPrefix}-panel-${key}` */
  idPrefix?: string;
  'aria-label'?: string;
  className?: string;
}
export function Tabs({ tabs, value, onChange, idPrefix = 'tabs', className, ...aria }: TabsProps) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const enabled = tabs.filter((t) => !t.disabled);
  const onKey = (e: KeyboardEvent) => {
    const i = enabled.findIndex((t) => t.key === value);
    const rtl = document.documentElement.dir === 'rtl';
    let next = -1;
    if (e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')) next = (i + 1) % enabled.length;
    else if (e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) next = (i - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    if (next < 0) return;
    e.preventDefault();
    const k = enabled[next]!.key;
    onChange(k);
    refs.current[k]?.focus();
  };
  return (
    <div role="tablist" aria-label={aria['aria-label']} onKeyDown={onKey} className={cn('flex gap-1 overflow-x-auto border-b border-line', className)}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            ref={(el) => {
              refs.current[t.key] = el;
            }}
            id={`${idPrefix}-tab-${t.key}`}
            role="tab"
            type="button"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel-${t.key}`}
            tabIndex={active ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.key)}
            className={cn(
              'relative -mb-px inline-flex items-center gap-2 whitespace-nowrap border-b-2 px-3.5 py-2.5 text-sm font-medium transition-colors disabled:opacity-40',
              active ? 'border-brand text-fg' : 'border-transparent text-fg-subtle hover:text-fg',
            )}
          >
            {t.icon}
            {t.label}
            {t.count !== undefined && (
              <span className={cn('tabular rounded-full px-1.5 py-0.5 text-[11px] leading-none', active ? 'bg-brand-soft text-brand-ink' : 'bg-sunken text-fg-subtle')}>{t.count}</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({ idPrefix = 'tabs', tabKey, active, children }: { idPrefix?: string; tabKey: string; active: boolean; children: ReactNode }) {
  return (
    <div role="tabpanel" id={`${idPrefix}-panel-${tabKey}`} aria-labelledby={`${idPrefix}-tab-${tabKey}`} hidden={!active} tabIndex={0}>
      {active ? children : null}
    </div>
  );
}
