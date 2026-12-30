import { Copyright } from '@/components/brand/Copyright';
import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Info, KeyRound, LogOut, ShieldAlert } from 'lucide-react';
import { useChangePassword } from '@/data/hooks';
import { checkPassword } from '@/domain/password';
import { isDemoUser } from '@/app/demo';
import { accountPasswordPath, AuthLoading, safeNext, useAuth } from '@/app/auth';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Button, Card, Field, PageHeader, useErrorMessage, useToast } from '@/components/ui';
import { BrandMark, LanguageSwitch } from './AuthBrand';
import { PasswordField } from './PasswordField';
import { PasswordPolicy } from './PasswordPolicy';

/** QA-34: current + new + confirm, live QA-32 checklist, server errors mapped to fields. */
export function ChangePasswordForm({ username, next, required }: { username: string; next: string | null; required: boolean }) {
  const { t } = useTranslation('auth');
  const nav = useNavigate();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const change = useChangePassword();
  const [current, setCurrent] = useState('');
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [serverError, setServerError] = useState<string | null>(null);
  const [serverCode, setServerCode] = useState<string | null>(null);

  const policyOk = checkPassword(pw, username).ok;
  const mismatch = confirm.length > 0 && confirm !== pw;
  const valid = current.length > 0 && policyOk && confirm === pw;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid || change.isPending) return;
    setServerError(null);
    setServerCode(null);
    try {
      await change.mutateAsync({ currentPassword: current, newPassword: pw });
      toast.success(t('change.success'), t('change.successBody'));
      nav(next ?? '/', { replace: true });
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? null;
      setServerCode(code);
      setServerError(code && ['WRONG_PASSWORD', 'SAME_PASSWORD', 'WEAK_PASSWORD'].includes(code) ? t(`change.errors.${code}`) : errMsg(err));
    }
  };

  const wrong = serverCode === 'WRONG_PASSWORD';
  const same = serverCode === 'SAME_PASSWORD';
  const weak = serverCode === 'WEAK_PASSWORD';
  const other = serverError && !wrong && !same && !weak ? serverError : null;

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4" noValidate aria-busy={change.isPending}>
      {other && <p role="alert" className="rounded-xl border border-danger-line bg-danger-soft p-3.5 text-[13px] text-danger-ink">{other}</p>}
      {/* hidden username helps password managers; not a visible field */}
      <input type="text" name="username" value={username} autoComplete="username" readOnly hidden />
      <Field label={t('change.current')} required error={wrong ? serverError : undefined}>
        <PasswordField name="currentPassword" autoComplete="current-password" value={current} onChange={(e) => { setCurrent(e.target.value); if (wrong) setServerError(null); }} autoFocus />
      </Field>
      <Field label={t('change.new')} required error={same || weak ? serverError : undefined}>
        <PasswordField name="newPassword" autoComplete="new-password" value={pw} onChange={(e) => { setPw(e.target.value); if (same || weak) setServerError(null); }} />
      </Field>
      <PasswordPolicy password={pw} username={username} />
      <Field label={t('change.confirm')} required error={mismatch ? t('change.mismatch') : undefined}>
        <PasswordField name="confirmPassword" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
      </Field>
      <div className="flex justify-end pt-1">
        <Button type="submit" variant="primary" size={required ? 'lg' : 'md'} className={required ? 'w-full' : undefined} disabled={!valid} loading={change.isPending} icon={<KeyRound className="size-4" aria-hidden />}>
          {change.isPending ? t('change.submitting') : t('change.submit')}
        </Button>
      </div>
    </form>
  );
}

/** `/change-password`: required mode (QA-33) standalone; otherwise sends the user to the in-shell page. */
export function ChangePasswordRoute() {
  const { t } = useTranslation('auth');
  const { t: tc } = useTranslation();
  const { user, loading, mustChangePassword, signOut } = useAuth();
  const [params] = useSearchParams();
  const next = safeNext(params.get('next'));
  if (loading) return <AuthLoading />;
  if (!user) return <Navigate to={`/login${next ? `?next=${encodeURIComponent(next)}` : ''}`} replace />;
  if (!mustChangePassword) return <Navigate to={accountPasswordPath(user)} replace />;
  return (
    <div className="min-h-dvh bg-bg">
      <header className="flex h-14 items-center justify-between border-b border-line bg-surface px-4 sm:px-8">
        <BrandMark />
        <div className="flex items-center gap-2">
          <LanguageSwitch />
          <Button size="sm" variant="secondary" icon={<LogOut className="size-4" aria-hidden />} onClick={() => void signOut()}>
            {tc('auth.signOut')}
          </Button>
        </div>
      </header>
      <main className="mx-auto w-full max-w-xl px-4 py-10 sm:py-14">
        <div className="mb-6 flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-ink"><ShieldAlert className="size-5" aria-hidden /></span>
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-fg">{t('change.requiredTitle')}</h1>
            <p className="mt-1 text-sm text-fg-subtle">{t('change.requiredBody')}</p>
          </div>
        </div>
        <Card>
          <ChangePasswordForm username={user.username} next={next} required />
        </Card>
        <Copyright className="mt-8 text-center" />
      </main>
    </div>
  );
}

/** Voluntary mode, rendered inside a shell (user menu -> Change password). */
export function ChangePasswordPage() {
  const { t } = useTranslation('auth');
  const { user } = useAuth();
  const [params] = useSearchParams();
  useBreadcrumbs([{ label: t('change.voluntaryTitle') }]);
  if (!user) return null;
  return (
    <PageContainer narrow>
      <PageHeader title={t('change.voluntaryTitle')} description={t('change.voluntaryBody')} />
      <Card>
        {isDemoUser(user) ? (
          <p role="status" data-testid="demo-no-change" className="flex items-start gap-2.5 text-sm text-fg-muted">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {t('change.demoLocked')}
          </p>
        ) : (
          <ChangePasswordForm username={user.username} next={safeNext(params.get('next'))} required={false} />
        )}
      </Card>
    </PageContainer>
  );
}
