import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check } from 'lucide-react';
import { contrastWithWhite, DEFAULT_BRAND, isValidHex } from '@/domain/color';
import { cn } from './cn';

const PRESETS = [DEFAULT_BRAND, '#1D5FB5', '#5B3FD0', '#B4306A', '#B5541C', '#2E7D32', '#37474F', '#7A4B14'];

export interface ColorPickerProps {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
  className?: string;
}
/** Brand colour picker with presets, hex entry and the AA contrast check (QA-29). */
export function ColorPicker({ value, onChange, label, className }: ColorPickerProps) {
  const { t } = useTranslation();
  const id = useId();
  const [draft, setDraft] = useState(value);
  const valid = isValidHex(value);
  const ratio = valid ? contrastWithWhite(value) : 0;
  const ok = ratio >= 4.5;
  const commit = (v: string) => {
    setDraft(v);
    if (isValidHex(v)) onChange(v.toUpperCase());
  };
  return (
    <div className={cn('space-y-3', className)}>
      <div role="group" aria-label={label ?? t('form.chooseColor')} className="flex flex-wrap gap-2">
        {PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={c}
            aria-pressed={value.toUpperCase() === c}
            onClick={() => commit(c)}
            className="flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-surface transition-transform hover:scale-110 aria-pressed:ring-2 aria-pressed:ring-fg"
            style={{ background: c }}
          >
            {value.toUpperCase() === c && <Check className="size-4 text-white" strokeWidth={3} aria-hidden />}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <input type="color" aria-label={t('form.chooseColor')} value={valid ? value : DEFAULT_BRAND} onChange={(e) => commit(e.target.value)} className="size-9 cursor-pointer rounded-lg border border-line-strong bg-surface p-0.5" />
        <input
          id={id}
          aria-label={t('form.hex')}
          value={draft}
          onChange={(e) => commit(e.target.value)}
          spellCheck={false}
          aria-invalid={!isValidHex(draft) || undefined}
          className="tabular h-9 w-32 rounded-lg border border-line-strong bg-surface px-3 text-sm uppercase text-fg shadow-xs focus:border-brand focus:outline-none focus:ring-4 focus:ring-brand/15 aria-[invalid=true]:border-danger"
        />
      </div>
      {valid && (
        <p className={cn('text-xs font-medium', ok ? 'text-success-ink' : 'text-warning-ink')} role="status">
          {t(ok ? 'form.contrastOk' : 'form.contrastLow', { ratio: ratio.toFixed(1) })}
        </p>
      )}
    </div>
  );
}
