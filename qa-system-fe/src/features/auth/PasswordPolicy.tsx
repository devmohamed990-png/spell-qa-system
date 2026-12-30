import { useTranslation } from 'react-i18next';
import { Check, Circle } from 'lucide-react';
import { checkPassword, type PasswordCheck } from '@/domain/password';
import { cn } from '@/components/ui';

const CHECKS: PasswordCheck[] = ['length', 'upper', 'lower', 'digit', 'special', 'username'];

export type Strength = 'none' | 'weak' | 'fair' | 'good' | 'strong';

/** Strength from the QA-32 checks only: every check passed = good, 12+ characters on top = strong. */
export function strengthOf(password: string, username: string): Strength {
  if (!password) return 'none';
  const { failed } = checkPassword(password, username);
  if (failed.length === 0) return password.length >= 12 ? 'strong' : 'good';
  return failed.length <= 1 ? 'fair' : 'weak';
}
const LEVEL: Record<Strength, number> = { none: 0, weak: 1, fair: 2, good: 3, strong: 4 };
const COLOR: Record<Strength, string> = { none: 'bg-line', weak: 'bg-danger', fair: 'bg-warning', good: 'bg-success', strong: 'bg-success' };

/** Live QA-32 checklist and strength meter. */
export function PasswordPolicy({ password, username = '', className }: { password: string; username?: string; className?: string }) {
  const { t } = useTranslation('auth');
  const { failed } = checkPassword(password, username);
  const strength = strengthOf(password, username);
  const level = LEVEL[strength];
  return (
    <div className={cn('rounded-xl border border-line bg-surface-2 p-4', className)} data-testid="password-policy">
      <div className="flex items-center justify-between gap-3 text-xs">
        <p className="font-semibold text-fg">{t('change.policyTitle')}</p>
        <p className="text-fg-muted">
          {t('change.strength.label')}: <span className="font-semibold text-fg" data-testid="strength-label">{t(`change.strength.${strength}`)}</span>
        </p>
      </div>
      <div
        className="mt-2 flex gap-1.5"
        role="meter"
        aria-label={t('change.strength.label')}
        aria-valuemin={0}
        aria-valuemax={4}
        aria-valuenow={level}
        aria-valuetext={t(`change.strength.${strength}`)}
      >
        {[1, 2, 3, 4].map((i) => (
          <span key={i} aria-hidden className={cn('h-1.5 flex-1 rounded-full transition-colors', i <= level ? COLOR[strength] : 'bg-line')} />
        ))}
      </div>
      <ul className="mt-3 grid gap-1.5 sm:grid-cols-2">
        {CHECKS.map((c) => {
          const met = !failed.includes(c);
          // Before anything is typed nothing is "met" yet, except the username rule which only fails on a match.
          const shownMet = password ? met : false;
          return (
            <li key={c} data-check={c} data-met={shownMet} className={cn('flex items-center gap-2 text-[13px]', shownMet ? 'text-success-ink' : 'text-fg-muted')}>
              {shownMet ? <Check className="size-4 shrink-0" aria-hidden /> : <Circle className="size-4 shrink-0 opacity-50" aria-hidden />}
              <span>
                {t(`change.policy.${c}`)}
                <span className="sr-only"> ({shownMet ? t('change.met') : t('change.notMet')})</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
