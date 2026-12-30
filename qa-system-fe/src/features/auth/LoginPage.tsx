import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, Info, LogIn, ScanSearch, Sparkles } from 'lucide-react';
import { SpellLogo, SpellMark } from '@/components/brand/SpellLogo';
import { clearSignOutFlag, safeNext, useAuth } from '@/app/auth';
import { useDemo } from '@/app/demo';
import { Button, Checkbox, Field, Input } from '@/components/ui';
import { HeroLockup, LanguageSwitch } from './AuthBrand';
import { PasswordField } from './PasswordField';
import { DemoCard } from './DemoCard';

export const LAST_USERNAME_KEY = 'qa.lastUsername'; // UI preference only, never the password
function readLast(): string {
  try {
    return localStorage.getItem(LAST_USERNAME_KEY) ?? '';
  } catch {
    return '';
  }
}
function storeLast(name: string | null) {
  try {
    if (name) localStorage.setItem(LAST_USERNAME_KEY, name);
    else localStorage.removeItem(LAST_USERNAME_KEY);
  } catch {
    /* preference not persisted */
  }
}

const FEATURES = [
  { icon: ScanSearch, key: 'f1' },
  { icon: BadgeCheck, key: 'f2' },
  { icon: Sparkles, key: 'f3' },
] as const;

/** Minutes left on a lock, from `details.minutesLeft` / `minutes` / `lockedUntil` when the server sends them. */
export function lockMinutes(error: unknown): number | null {
  const d = (error as { details?: Record<string, unknown> } | null)?.details;
  if (!d || typeof d !== 'object') return null;
  const direct = d.minutesLeft ?? d.minutes ?? d.retryAfterMinutes;
  if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(1, Math.ceil(direct));
  if (typeof d.lockedUntil === 'string') {
    const ms = Date.parse(d.lockedUntil) - Date.now();
    if (Number.isFinite(ms)) return Math.max(1, Math.ceil(ms / 60000));
  }
  return null;
}

type Translate = (key: string, opts?: Record<string, unknown>) => string;
/** QA-30 / QA-31: one translated message per failure kind; wrong user and wrong password read the same. */
export function loginErrorMessage(t: Translate, error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  switch (code) {
    case 'INVALID_CREDENTIALS':
    case 'ACCOUNT_DISABLED':
      return t(`login.errors.${code}`);
    case 'ACCOUNT_LOCKED': {
      const minutes = lockMinutes(error);
      return minutes ? t('login.errors.ACCOUNT_LOCKED', { minutes }) : t('login.errors.ACCOUNT_LOCKED_NOMIN');
    }
    case 'NETWORK':
      return t('login.errors.NETWORK');
    default:
      return t('login.errors.OTHER');
  }
}

export function LoginPage() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation();
  const [params] = useSearchParams();
  const { user, mustChangePassword, signIn, loading } = useAuth();
  const demo = useDemo();
  const next = safeNext(params.get('next'));
  const [username, setUsername] = useState(readLast);
  const [remember, setRemember] = useState(() => readLast() !== '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => clearSignOutFlag(), []);

  if (user && !loading) {
    if (mustChangePassword) return <Navigate to={`/change-password${next ? `?next=${encodeURIComponent(next)}` : ''}`} replace />;
    return <Navigate to={next ?? '/'} replace />;
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      await signIn(username.trim(), password, remember);
      storeLast(remember ? username.trim() : null);
      setError(null);
    } catch (err) {
      setError(err);
      setFailed(true);
      setPassword('');
    } finally {
      setBusy(false);
    }
  };
  const accent = tc('auth.heroAccent');
  const title = tc('auth.heroTitle');
  const at = title.indexOf(accent);
  const headline = at < 0 ? title : (
    <>
      {title.slice(0, at)}
      <span className="logo-gradient-text-light">{accent}</span>
      {title.slice(at + accent.length)}
    </>
  );
  const canSubmit = username.trim().length > 0 && password.length > 0 && !busy;

  return (
    <div className="grid min-h-dvh grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <section className="brand-panel relative isolate hidden overflow-hidden p-14 text-white lg:flex lg:flex-col lg:justify-between xl:p-16">
        <div aria-hidden className="bg-grid absolute inset-0 -z-10" />
        <HeroLockup />
        <div>
          <h1 className="max-w-md text-[40px] font-semibold leading-[1.05] tracking-tight">{headline}</h1>
          <p className="mt-4 max-w-md text-base text-[#9db0d8]">{tc('auth.heroBody')}</p>
          <ul className="mt-10 space-y-4">
            {FEATURES.map(({ icon: Icon, key }) => (
              <li key={key} className="flex items-start gap-3.5">
                <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg border border-white/10 bg-white/5 text-[#6C8BFF]">
                  <Icon className="size-4" aria-hidden />
                </span>
                <span>
                  <span className="block text-sm font-medium">{tc(`auth.${key}Title`)}</span>
                  <span className="block text-[13px] text-[#9db0d8]">{tc(`auth.${key}Body`)}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-[#9db0d8]">{tc('auth.footer')}</p>
      </section>

      <main className="flex min-w-0 flex-col bg-bg px-5 py-8 sm:px-10">
        <div className="flex items-center justify-end">
          <LanguageSwitch />
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-10">
          <div className="mb-8 flex flex-col items-center gap-4 lg:hidden" data-testid="mobile-logo">
            <SpellMark size={56} glow title={tc('brand.full')} />
            <SpellLogo size="sm" hideMark />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-fg max-lg:text-center">{t('login.title')}</h2>
          <p className="mt-1.5 text-sm text-fg-subtle max-lg:text-center">{t('login.body')}</p>

          {demo.demo && demo.username && demo.password && (
            <DemoCard username={demo.username} password={demo.password} onFill={() => { setUsername(demo.username!); setPassword(demo.password!); setRemember(false); }} />
          )}

          <form onSubmit={(e) => void submit(e)} className="mt-7 space-y-4" noValidate aria-busy={busy}>
            {failed && error != null && (
              <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger-line bg-danger-soft p-3.5 text-[13px] text-danger-ink">
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
                <p>{loginErrorMessage(t as unknown as Translate, error)}</p>
              </div>
            )}
            <Field label={t('login.username')} required>
              <Input
                name="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                autoFocus={!username}
               
                className="text-start"
              />
            </Field>
            <Field label={t('login.password')} required>
              <PasswordField name="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
            </Field>
            <Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} label={tc('auth.remember')} description={tc('auth.rememberHint')} />
            <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!canSubmit} loading={busy} icon={<LogIn className="size-4 rtl:-scale-x-100" aria-hidden />}>
              {busy ? t('login.submitting') : t('login.submit')}
            </Button>
            <p className="text-xs text-fg-subtle">{t('login.help')}</p>
          </form>

          <div className="mt-8 flex items-start gap-3 rounded-xl border border-warning-line bg-warning-soft p-4 text-[13px] text-warning-ink" role="note">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            <p>
              <span className="font-semibold">{tc('auth.mvpTitle')}. </span>
              {tc('auth.mvpBody')}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
