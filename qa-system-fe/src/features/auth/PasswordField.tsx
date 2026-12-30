import { useState, type InputHTMLAttributes } from 'react';
import { useTranslation } from 'react-i18next';
import { Eye, EyeOff, TriangleAlert } from 'lucide-react';
import { Input, cn } from '@/components/ui';

export interface PasswordFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  invalid?: boolean;
  /** Warn when Caps Lock is on (login and change-password). */
  capsWarning?: boolean;
  /** Reveal the text from the start (generated temporary passwords). */
  revealed?: boolean;
  /** Controlled visibility (optional). */
  shown?: boolean;
  onShownChange?: (shown: boolean) => void;
}

/** Password input inside a <Field>: show/hide toggle and a Caps Lock hint. */
export function PasswordField({ capsWarning = true, revealed = false, shown: shownProp, onShownChange, className, onKeyDown, onKeyUp, onBlur, ...rest }: PasswordFieldProps) {
  const { t } = useTranslation('auth');
  const [shownState, setShownState] = useState(revealed);
  const shown = shownProp ?? shownState;
  const setShown = (v: boolean) => {
    setShownState(v);
    onShownChange?.(v);
  };
  const [caps, setCaps] = useState(false);
  const track = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') setCaps(e.getModifierState('CapsLock'));
  };
  return (
    <div>
      <div className="relative">
        <Input
          {...rest}
          type={shown ? 'text' : 'password'}
          className={cn('pe-11 text-start', className)}
          onKeyDown={(e) => {
            track(e);
            onKeyDown?.(e);
          }}
          onKeyUp={(e) => {
            track(e);
            onKeyUp?.(e);
          }}
          onBlur={(e) => {
            setCaps(false);
            onBlur?.(e);
          }}
        />
        <button
          type="button"
          onClick={() => setShown(!shown)}
          aria-pressed={shown}
          aria-label={shown ? t('login.hidePassword') : t('login.showPassword')}
          className="absolute inset-y-0 end-0 flex w-10 items-center justify-center rounded-e-lg text-fg-subtle hover:text-fg focus-visible:outline-offset-[-2px]"
        >
          {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
        </button>
      </div>
      {capsWarning && caps && (
        <p role="status" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-warning-ink">
          <TriangleAlert className="size-3.5" aria-hidden />
          {t('login.capsLock')}
        </p>
      )}
    </div>
  );
}
