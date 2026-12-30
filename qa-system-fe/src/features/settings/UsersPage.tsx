import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Info, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { useAdminUsers, useUpdateMemberships, useUserDirectory } from '@/data/hooks';
import type { AdminUser, Role } from '@/domain/schemas';
import { useAuth } from '@/app/auth';
import { Badge, Button, ButtonLink, Card, CardHeader, ConfirmDialog, Dialog, EmptyState, ErrorState, Field, Select, Skeleton, useErrorMessage, useToast } from '@/components/ui';
import { withMembership } from '@/features/platform/memberships';
import { leavesNoManager } from './lib';
import { useSettings } from './context';

interface Candidate { id: string; name: string; username: string; memberships: AdminUser['memberships'] }
const ROLES: Role[] = ['QA_MANAGER', 'QA_OFFICER', 'VIEWER'];

/** QA-38: a QA Manager manages the members of their own company; accounts and passwords belong to platform admins. */
export function UsersPage() {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation();
  const { companyId, canManage } = useSettings();
  const { user: me } = useAuth();
  const users = useAdminUsers();
  const directory = useUserDirectory();
  const update = useUpdateMemberships();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<AdminUser | null>(null);

  if (users.isPending) return <div role="status" aria-busy className="space-y-3"><Skeleton className="h-10 w-48" /><Skeleton className="h-48 w-full" /></div>;
  if (users.isError || !users.data) return <ErrorState title={t('users.loadFailed')} error={users.error} onRetry={() => void users.refetch()} />;
  const all = users.data;
  const members = all
    .map((user) => ({ user, role: user.memberships.find((m) => m.companyId === companyId)?.role }))
    .filter((x): x is { user: AdminUser; role: Role } => !!x.role);
  const admins = all.filter((u) => u.platformAdmin);
  const lastManager = (user: AdminUser, role: Role | null) => leavesNoManager(all, companyId, { userId: user.id, role });

  const known = new Map(all.map((u) => [u.id, u]));
  const candidates: Candidate[] = (directory.data ?? [])
    .filter((d) => !known.get(d.id)?.platformAdmin && !known.get(d.id)?.memberships.some((m) => m.companyId === companyId))
    .map((d) => ({ id: d.id, name: d.name, username: d.username, memberships: known.get(d.id)?.memberships ?? [] }));

  const commit = async (user: Candidate, role: Role | null, okMessage: string) => {
    try {
      await update.mutateAsync({ id: user.id, memberships: withMembership(user.memberships, companyId, role) });
      toast.success(okMessage);
      return true;
    } catch (e) {
      const code = (e as { code?: string }).code;
      toast.error(code === 'LAST_MANAGER' ? t('users.lastManagerTitle') : code === 'STALE_REVISION' ? t('staleTitle') : t('users.failed'), errMsg(e));
      return false;
    }
  };
  const changeRole = (user: AdminUser, role: Role) => {
    if (lastManager(user, role)) return void toast.error(t('users.lastManagerTitle'), t('users.lastManagerBody'));
    void commit(user, role, t('users.roleChanged', { name: user.name }));
  };
  const remove = async () => {
    if (!removing) return;
    if (lastManager(removing, null)) {
      toast.error(t('users.lastManagerTitle'), t('users.lastManagerBody'));
      return setRemoving(null);
    }
    if (await commit(removing, null, t('users.removed', { name: removing.name }))) setRemoving(null);
  };

  return (
    <div className="space-y-5">
      <Card>
        <CardHeader
          title={t('users.title')}
          description={t('users.subtitle')}
          actions={canManage && <Button size="sm" variant="primary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setAdding(true)}>{t('users.add')}</Button>}
        />
        {members.length === 0 ? (
          <EmptyState compact title={t('users.emptyTitle')} description={t('users.emptyBody')} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">{t('users.title')}</caption>
              <thead>
                <tr className="border-b border-line text-xs text-fg-subtle">
                  <th scope="col" className="py-2 text-start font-medium">{t('users.name')}</th>
                  <th scope="col" className="hidden py-2 text-start font-medium sm:table-cell">{t('users.username')}</th>
                  <th scope="col" className="hidden py-2 text-start font-medium md:table-cell">{t('users.jobTitle')}</th>
                  <th scope="col" className="py-2 text-start font-medium">{t('users.role')}</th>
                  <th scope="col" className="py-2"><span className="sr-only">{t('users.actions')}</span></th>
                </tr>
              </thead>
              <tbody>
                {members.map(({ user, role }) => (
                  <tr key={user.id} className="border-b border-line last:border-0" data-testid={`member-${user.id}`}>
                    <td className="py-3 pe-3 font-medium text-fg">
                      {user.name}
                      {!user.active && <Badge tone="neutral" size="sm" className="ms-2">{tc('auth.disabledBadge')}</Badge>}
                    </td>
                    <td className="hidden py-3 pe-3 sm:table-cell"><code dir="ltr" className="text-[13px] text-fg-muted">{user.username}</code></td>
                    <td className="hidden py-3 pe-3 text-fg-muted md:table-cell">{user.title}</td>
                    <td className="py-3 pe-3">
                      {canManage ? (
                        <Select aria-label={`${t('users.role')}: ${user.name}`} className="w-44" value={role} onChange={(e) => changeRole(user, e.target.value as Role)} disabled={update.isPending}>
                          {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
                        </Select>
                      ) : (
                        <Badge tone="brand" dot={false}>{tc(`roles.${role}`)}</Badge>
                      )}
                    </td>
                    <td className="py-3 text-end">
                      {canManage && (
                        <Button size="sm" variant="ghost" icon={<Trash2 className="size-4" aria-hidden />} aria-label={`${t('users.remove')}: ${user.name}`} onClick={() => setRemoving(user)} className="hover:!text-danger">
                          {t('users.remove')}
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {canManage && (
        <div role="note" className="flex items-start gap-3 rounded-xl border border-line bg-surface-2 p-4 text-[13px] text-fg-muted">
          <Info className="mt-0.5 size-4 shrink-0 text-fg-subtle" aria-hidden />
          <div className="space-y-2">
            <p className="font-medium text-fg">{t('users.adminNoteTitle')}</p>
            <p>{t('users.adminNoteBody')}</p>
            {me?.platformAdmin ? (
              <ButtonLink to="/platform/users" size="sm" variant="secondary">{t('users.adminNoteLink')}</ButtonLink>
            ) : (
              <p className="font-medium text-fg">{t('users.adminNoteOthers')}</p>
            )}
          </div>
        </div>
      )}

      {admins.length > 0 && (
        <Card>
          <CardHeader title={t('users.admins')} description={t('users.adminsHint')} />
          <ul className="flex flex-wrap gap-2">
            {admins.map((u) => <li key={u.id}><Badge tone="info" dot={false}><ShieldCheck className="size-3.5" aria-hidden />{u.name}</Badge></li>)}
          </ul>
        </Card>
      )}

      {adding && (
        <AddMemberDialog
          candidates={candidates}
          saving={update.isPending}
          onClose={() => setAdding(false)}
          onAdd={async (user, role) => { if (await commit(user, role, t('users.added'))) setAdding(false); }}
        />
      )}
      <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} onConfirm={() => void remove()} destructive loading={update.isPending} title={t('users.removeTitle', { name: removing?.name ?? '' })} description={t('users.removeBody')} confirmLabel={t('users.remove')} />
    </div>
  );
}

function AddMemberDialog({ candidates, saving, onClose, onAdd }: { candidates: Candidate[]; saving: boolean; onClose: () => void; onAdd: (user: Candidate, role: Role) => void }) {
  const { t } = useTranslation('settings');
  const { t: tc } = useTranslation();
  const [userId, setUserId] = useState('');
  const [role, setRole] = useState<Role>('QA_OFFICER');
  const picked = candidates.find((u) => u.id === userId);
  return (
    <Dialog
      open
      onClose={onClose}
      title={t('users.addTitle')}
      description={t('users.addBody')}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>{tc('actions.cancel')}</Button>
          <Button variant="primary" onClick={() => picked && onAdd(picked, role)} loading={saving} disabled={!picked}>{t('users.add')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {candidates.length === 0 ? (
          <p role="status" className="text-sm text-fg-muted">{t('users.noCandidates')}</p>
        ) : (
          <>
            <Field label={t('users.pickUser')} required>
              <Select value={userId} onChange={(e) => setUserId(e.target.value)}>
                <option value="">{t('users.pickPlaceholder')}</option>
                {candidates.map((u) => <option key={u.id} value={u.id}>{u.name} ({u.username})</option>)}
              </Select>
            </Field>
            <Field label={t('users.role')} required>
              <Select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
              </Select>
            </Field>
          </>
        )}
      </div>
    </Dialog>
  );
}
