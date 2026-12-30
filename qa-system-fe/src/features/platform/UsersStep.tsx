import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Plus, Trash2, UserPlus } from 'lucide-react';
import type { AppUser, Role } from '@/domain/schemas';
import { Badge, Button, Card, CardHeader, Field, IconButton, Input, Select } from '@/components/ui';
import { newUserId } from '@/features/settings/lib';
import { USERNAME_RE } from '@/domain/password';
import { suggestUsername } from './memberships';
import type { WizardMember } from './lib';

const ROLES: Role[] = ['QA_MANAGER', 'QA_OFFICER', 'VIEWER'];

export function UsersStep({ members, onChange, users }: { members: WizardMember[]; onChange: (m: WizardMember[]) => void; users: AppUser[] }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const [pick, setPick] = useState('');
  const [pickRole, setPickRole] = useState<Role>('QA_OFFICER');
  const [name, setName] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [username, setUsername] = useState('');
  const [userTouched, setUserTouched] = useState(false);
  const [newRole, setNewRole] = useState<Role>('QA_MANAGER');
  const taken = new Set(members.map((m) => m.userId));
  const available = users.filter((u) => !u.platformAdmin && !taken.has(u.id));
  const nameOf = (m: WizardMember) => m.newUser?.name ?? users.find((u) => u.id === m.userId)?.name ?? m.userId;

  const addExisting = () => {
    if (!pick) return;
    onChange([...members, { userId: pick, role: pickRole }]);
    setPick('');
  };
  const addNew = () => {
    if (!name.trim() || !usernameOk) return;
    const id = newUserId(name, [...users, ...members.map((m) => ({ id: m.userId }))]);
    const user: AppUser = { id, username, name: name.trim(), title: jobTitle.trim(), platformAdmin: false, active: true, memberships: [] };
    onChange([...members, { userId: id, role: newRole, newUser: user }]);
    setName('');
    setJobTitle('');
    setUsername('');
    setUserTouched(false);
  };
  const usernameTaken = users.some((u) => u.username === username) || members.some((m) => m.newUser?.username === username);
  const usernameBad = username.length > 0 && (!USERNAME_RE.test(username) || usernameTaken);
  const usernameOk = USERNAME_RE.test(username) && !usernameTaken;
  const noManager = !members.some((m) => m.role === 'QA_MANAGER');

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader title={t('users.members')} description={t('users.membersHint')} />
        {members.length === 0 ? (
          <p className="text-sm text-fg-subtle">{t('users.none')}</p>
        ) : (
          <ul className="divide-y divide-line" aria-label={t('users.members')}>
            {members.map((m) => (
              <li key={m.userId} className="flex flex-wrap items-center gap-3 py-2.5" data-testid={`wizard-member-${m.userId}`}>
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{nameOf(m)}</span>
                {m.newUser && <Badge tone="info" size="sm" dot={false}>{t('users.newBadge')}</Badge>}
                <Select aria-label={`${t('users.role')}: ${nameOf(m)}`} className="w-44" value={m.role} onChange={(e) => onChange(members.map((x) => (x.userId === m.userId ? { ...x, role: e.target.value as Role } : x)))}>
                  {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
                </Select>
                <IconButton size="sm" label={`${t('users.remove')}: ${nameOf(m)}`} onClick={() => onChange(members.filter((x) => x.userId !== m.userId))} className="hover:!text-danger"><Trash2 className="size-4" aria-hidden /></IconButton>
              </li>
            ))}
          </ul>
        )}
        {noManager && <p role="status" className="mt-3 rounded-lg border border-warning-line bg-warning-soft px-3 py-2 text-[13px] text-warning-ink">{t('users.noManager')}</p>}
      </Card>
      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('users.addExisting')} description={t('users.addExistingHint')} />
          <div className="space-y-3">
            <Field label={t('users.pickUser')}>
              <Select value={pick} onChange={(e) => setPick(e.target.value)}>
                <option value="">{t('users.pickPlaceholder')}</option>
                {available.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.title})</option>)}
              </Select>
            </Field>
            <Field label={t('users.role')}>
              <Select value={pickRole} onChange={(e) => setPickRole(e.target.value as Role)}>
                {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
              </Select>
            </Field>
            <Button icon={<Plus className="size-4" aria-hidden />} disabled={!pick} onClick={addExisting}>{t('users.addMember')}</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title={t('users.addNew')} description={t('users.addNewHint')} />
          <div className="space-y-3">
            <Field label={t('users.name')}><Input value={name} onChange={(e) => { setName(e.target.value); if (!userTouched) setUsername(suggestUsername(e.target.value)); }} autoComplete="off" /></Field>
            <Field label={t('users.username')} hint={t('users.usernameHint')} error={usernameBad ? t('users.usernameInvalid') : undefined}><Input value={username} onChange={(e) => { setUsername(e.target.value); setUserTouched(true); }} autoComplete="off" autoCapitalize="none" spellCheck={false} className="text-start" /></Field>
            <Field label={t('users.jobTitle')}><Input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} autoComplete="off" /></Field>
            <Field label={t('users.role')}>
              <Select value={newRole} onChange={(e) => setNewRole(e.target.value as Role)}>
                {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
              </Select>
            </Field>
            <Button icon={<UserPlus className="size-4" aria-hidden />} disabled={!name.trim() || !usernameOk} onClick={addNew}>{t('users.createUser')}</Button>
            <p className="text-xs text-fg-subtle">{t('users.syntheticNote')} {t('users.noPasswordNote')}</p>
          </div>
        </Card>
      </div>
    </div>
  );
}
