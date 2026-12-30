import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Copy, KeyRound, TriangleAlert, Wand2 } from 'lucide-react';
import { useCreateUser, useSetUserPassword, useUpdateMemberships, useUpdateUser } from '@/data/hooks';
import { checkPassword, generatePassword, USERNAME_RE } from '@/domain/password';
import type { AdminUser, CompanySummary } from '@/domain/schemas';
import { Button, Checkbox, ConfirmDialog, Dialog, Field, Input, useErrorMessage, useToast } from '@/components/ui';
import { isDemoUser } from '@/app/demo';
import { PasswordField } from '@/features/auth/PasswordField';
import { PasswordPolicy } from '@/features/auth/PasswordPolicy';
import { MembershipsEditor } from './MembershipsEditor';
import type { Membership } from './memberships';

function AlertText({ children }: { children: string | null }) {
  if (!children) return null;
  return <p role="alert" className="rounded-xl border border-danger-line bg-danger-soft p-3 text-[13px] text-danger-ink">{children}</p>;
}

/** QA-35 / QA-36: temporary password with Generate (shown), show/hide and Copy. */
function TemporaryPassword({ value, onChange, label, error, name }: { value: string; onChange: (v: string) => void; label: string; error?: string; name: string }) {
  const { t } = useTranslation('platform');
  const toast = useToast();
  const [shown, setShown] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      toast.success(t('accounts.pw.copied'));
    } catch {
      toast.error(t('accounts.pw.copyFailed'));
    }
  };
  return (
    <Field label={label} required error={error}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <div className="min-w-0 flex-1">
          <PasswordField name={name} autoComplete="new-password" capsWarning={false} value={value} shown={shown} onShownChange={setShown} onChange={(e) => onChange(e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button size="md" variant="secondary" icon={<Wand2 className="size-4" aria-hidden />} onClick={() => { onChange(generatePassword()); setShown(true); }}>
            {t('accounts.pw.generate')}
          </Button>
          <Button size="md" variant="secondary" icon={<Copy className="size-4" aria-hidden />} disabled={!value} onClick={() => void copy()} aria-label={t('accounts.pw.copy')}>
            {t('accounts.pw.copy')}
          </Button>
        </div>
      </div>
    </Field>
  );
}

/* ------------------------------------------------------------------ new user (QA-35) */
export function NewUserDialog({ companies, onClose }: { companies: CompanySummary[]; onClose: () => void }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const create = useCreateUser();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [platformAdmin, setPlatformAdmin] = useState(false);
  const [memberships, setMemberships] = useState<Membership[]>([]);
  const [serverCode, setServerCode] = useState<string | null>(null);
  const [serverMsg, setServerMsg] = useState<string | null>(null);

  const usernameBad = username.length > 0 && !USERNAME_RE.test(username);
  const taken = serverCode === 'USERNAME_TAKEN';
  const pwOk = checkPassword(password, username).ok;
  const valid = name.trim().length > 0 && USERNAME_RE.test(username) && pwOk;

  const submit = async () => {
    if (!valid || create.isPending) return;
    setServerCode(null);
    setServerMsg(null);
    try {
      await create.mutateAsync({ name: name.trim(), title: jobTitle.trim(), username, password, platformAdmin, memberships });
      toast.success(t('accounts.new_.created', { name: name.trim() }));
      onClose();
    } catch (e) {
      setServerCode((e as { code?: string }).code ?? null);
      setServerMsg(errMsg(e));
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t('accounts.new_.title')}
      description={t('accounts.new_.body')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>{tc('actions.cancel')}</Button>
          <Button variant="primary" onClick={() => void submit()} loading={create.isPending} disabled={!valid}>{t('accounts.new_.create')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <AlertText>{serverMsg && !taken ? serverMsg : null}</AlertText>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('accounts.new_.name')} required><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
          <Field label={t('accounts.new_.jobTitle')}><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} autoComplete="off" /></Field>
        </div>
        <Field
          label={t('accounts.new_.username')}
          required
          hint={t('accounts.new_.usernameHint')}
          error={usernameBad ? t('accounts.new_.usernameInvalid') : taken ? serverMsg ?? undefined : undefined}
        >
          <Input value={username} onChange={(e) => { setUsername(e.target.value); setServerCode(null); }} autoComplete="off" autoCapitalize="none" spellCheck={false} className="text-start" />
        </Field>
        <TemporaryPassword name="temporaryPassword" label={t('accounts.new_.temp')} value={password} onChange={setPassword} />
        <PasswordPolicy password={password} username={username} />
        <p className="flex items-start gap-2 text-[13px] text-fg-muted"><KeyRound className="mt-0.5 size-4 shrink-0" aria-hidden />{t('accounts.new_.mustChangeNote')}</p>
        <div>
          <p className="mb-2 text-[13px] font-medium text-fg">{t('accounts.new_.memberships')}</p>
          <MembershipsEditor value={memberships} onChange={setMemberships} companies={companies} />
        </div>
        <Checkbox checked={platformAdmin} onChange={(e) => setPlatformAdmin(e.target.checked)} label={t('accounts.new_.platformAdmin')} description={t('accounts.new_.platformAdminHint')} />
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ edit */
type Risk = 'deactivate' | 'demote' | 'promote';

export function EditUserDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const update = useUpdateUser();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [name, setName] = useState(user.name);
  const [jobTitle, setJobTitle] = useState(user.title);
  const [platformAdmin, setPlatformAdmin] = useState(user.platformAdmin);
  const [active, setActive] = useState(user.active);
  const [risks, setRisks] = useState<Risk[]>([]);
  const [error, setError] = useState<string | null>(null);

  const pending: Risk[] = [];
  if (user.active && !active) pending.push('deactivate');
  if (user.platformAdmin && !platformAdmin) pending.push('demote');
  if (!user.platformAdmin && platformAdmin) pending.push('promote');

  const save = async () => {
    setError(null);
    setRisks([]);
    try {
      await update.mutateAsync({ id: user.id, name: name.trim(), title: jobTitle.trim(), platformAdmin, active });
      toast.success(t('accounts.edit.saved', { name: name.trim() }));
      onClose();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  const onSave = () => (pending.length ? setRisks(pending) : void save());

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={t('accounts.edit.title')}
        description={t('accounts.edit.body')}
        footer={
          <>
            <Button variant="secondary" onClick={onClose} disabled={update.isPending}>{tc('actions.cancel')}</Button>
            <Button variant="primary" onClick={onSave} loading={update.isPending} disabled={!name.trim()}>{t('accounts.edit.save')}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <AlertText>{error}</AlertText>
          <Field label={t('accounts.col.username')}><Input value={user.username} readOnly disabled dir="ltr" className="text-start" /></Field>
          <Field label={t('accounts.new_.name')} required><Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" /></Field>
          <Field label={t('accounts.new_.jobTitle')}><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} autoComplete="off" /></Field>
          <Checkbox checked={platformAdmin} onChange={(e) => setPlatformAdmin(e.target.checked)} label={t('accounts.new_.platformAdmin')} description={t('accounts.new_.platformAdminHint')} />
          <Checkbox checked={active} disabled={isDemoUser(user)} onChange={(e) => setActive(e.target.checked)} label={t('accounts.edit.active')} description={isDemoUser(user) ? tc('demo.locked') : t('accounts.edit.activeHint')} />
        </div>
      </Dialog>
      <ConfirmDialog
        open={risks.length > 0}
        onClose={() => setRisks([])}
        onConfirm={() => void save()}
        destructive={risks.includes('deactivate') || risks.includes('demote')}
        loading={update.isPending}
        title={risks[0] ? t(`accounts.confirm.${risks[0]}Title`, { name: user.name }) : ''}
        confirmLabel={risks[0] ? t(`accounts.confirm.${risks[0]}`) : undefined}
      >
        <ul className="space-y-2 text-sm text-fg-muted">
          {risks.map((r) => (
            <li key={r} className="flex items-start gap-2"><TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning-ink" aria-hidden />{t(`accounts.confirm.${r}Body`)}</li>
          ))}
        </ul>
      </ConfirmDialog>
    </>
  );
}

/* ------------------------------------------------------------------ roles (QA-38 for admins: all companies) */
export function RolesDialog({ user, companies, onClose }: { user: AdminUser; companies: CompanySummary[]; onClose: () => void }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const save = useUpdateMemberships();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [memberships, setMemberships] = useState<Membership[]>(user.memberships);
  const [error, setError] = useState<string | null>(null);
  const submit = async () => {
    setError(null);
    try {
      await save.mutateAsync({ id: user.id, memberships });
      toast.success(t('accounts.roles.saved', { name: user.name }));
      onClose();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t('accounts.roles.title')}
      description={t('accounts.roles.body', { name: user.name })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={save.isPending}>{tc('actions.cancel')}</Button>
          <Button variant="primary" onClick={() => void submit()} loading={save.isPending}>{t('accounts.roles.save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <AlertText>{error}</AlertText>
        <MembershipsEditor value={memberships} onChange={setMemberships} companies={companies} />
      </div>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ set password (QA-36) */
export function SetPasswordDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const setPw = useSetUserPassword();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const ok = checkPassword(password, user.username).ok;
  const submit = async () => {
    if (!ok) return;
    setError(null);
    try {
      await setPw.mutateAsync({ id: user.id, password });
      toast.success(t('accounts.pass.done', { name: user.name }));
      onClose();
    } catch (e) {
      setError(errMsg(e));
    }
  };
  return (
    <Dialog
      open
      onClose={onClose}
      size="lg"
      title={t('accounts.pass.title')}
      description={t('accounts.pass.body', { name: user.name })}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={setPw.isPending}>{tc('actions.cancel')}</Button>
          <Button variant="primary" onClick={() => void submit()} loading={setPw.isPending} disabled={!ok}>{t('accounts.pass.submit')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <AlertText>{error}</AlertText>
        <p role="note" className="flex items-start gap-2.5 rounded-xl border border-warning-line bg-warning-soft p-3.5 text-[13px] text-warning-ink">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t('accounts.pass.warning')}
        </p>
        <TemporaryPassword name="newTemporaryPassword" label={t('accounts.new_.temp')} value={password} onChange={setPassword} />
        <p className="text-xs text-fg-subtle">{t('accounts.pass.generatedHint')}</p>
        <PasswordPolicy password={password} username={user.username} />
      </div>
    </Dialog>
  );
}
