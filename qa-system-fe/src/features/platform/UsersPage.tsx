import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyRound, LockOpen, Plus, ShieldCheck, UserCog, Users as UsersIcon, UserPen } from 'lucide-react';
import { useAdminUsers, usePlatform, useUnlockUser } from '@/data/hooks';
import type { AdminUser } from '@/domain/schemas';
import { formatDate } from '@/i18n';
import { PageContainer, useBreadcrumbs } from '@/app/layout';
import { Badge, Button, DataTable, EmptyState, ErrorState, FilterBar, IconButton, PageHeader, Skeleton, useErrorMessage, useToast, type Column, type ToneName } from '@/components/ui';
import { isDemoUser } from '@/app/demo';
import { statusesOf, type UserStatus } from './memberships';
import { EditUserDialog, NewUserDialog, RolesDialog, SetPasswordDialog } from './UserDialogs';

const TONE: Record<UserStatus, ToneName> = { active: 'success', disabled: 'neutral', locked: 'danger', mustChange: 'warning', noPassword: 'info' };
const STATUSES: UserStatus[] = ['active', 'disabled', 'locked', 'mustChange', 'noPassword'];

type Dialog = { kind: 'new' } | { kind: 'edit' | 'roles' | 'password'; user: AdminUser } | null;

function UnlockButton({ user }: { user: AdminUser }) {
  const { t } = useTranslation('platform');
  const unlock = useUnlockUser();
  const toast = useToast();
  const errMsg = useErrorMessage();
  const run = async () => {
    try {
      await unlock.mutateAsync({ id: user.id });
      toast.success(t('accounts.unlock.done', { name: user.name }));
    } catch (e) {
      toast.error(t('accounts.unlock.failed'), errMsg(e));
    }
  };
  return (
    <IconButton size="sm" label={`${t('accounts.action.unlock')}: ${user.name}`} loading={unlock.isPending} onClick={() => void run()}>
      <LockOpen className="size-4" aria-hidden />
    </IconButton>
  );
}

export function UsersPage() {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const users = useAdminUsers();
  const platform = usePlatform();
  const [dialog, setDialog] = useState<Dialog>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  useBreadcrumbs([{ label: t('accounts.title') }]);

  const companies = platform.data?.companies ?? [];
  const companyName = (id: string) => companies.find((c) => c.id === id)?.shortName ?? id;
  const [now] = useState(() => Date.now());

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return (users.data ?? []).filter((u) => {
      if (needle && !u.name.toLowerCase().includes(needle) && !u.username.toLowerCase().includes(needle)) return false;
      return !status || statusesOf(u, now).includes(status as UserStatus);
    });
  }, [users.data, q, status, now]);

  const columns: Column<AdminUser>[] = [
    {
      key: 'name',
      header: t('accounts.col.name'),
      sortValue: (u) => u.name,
      cell: (u) => (
        <span className="block min-w-0">
          <span className="flex items-center gap-1.5 font-medium text-fg">
            <span className="truncate">{u.name}</span>
            {isDemoUser(u) && <Badge tone="info" size="sm" dot={false}>{tc('demo.chip')}</Badge>}
          </span>
          <span className="block truncate text-xs text-fg-subtle">{u.title}</span>
        </span>
      ),
    },
    { key: 'username', header: t('accounts.col.username'), sortValue: (u) => u.username, cell: (u) => <code dir="ltr" className="text-[13px]">{u.username}</code> },
    {
      key: 'admin',
      header: t('accounts.col.admin'),
      hideBelow: 'md',
      sortValue: (u) => (u.platformAdmin ? 1 : 0),
      cell: (u) => (u.platformAdmin ? <Badge tone="brand" size="sm" dot={false}><ShieldCheck className="size-3" aria-hidden />{t('accounts.yes')}</Badge> : <span className="text-fg-subtle">{t('accounts.no')}</span>),
    },
    {
      key: 'access',
      header: t('accounts.col.access'),
      hideBelow: 'lg',
      cell: (u) =>
        u.memberships.length === 0 ? (
          <span className="text-fg-subtle">{t('accounts.noCompany')}</span>
        ) : (
          <span className="flex flex-wrap gap-1.5">
            {u.memberships.map((m) => (
              <span key={m.companyId} className="inline-flex items-center gap-1.5 rounded-md border border-line bg-surface-2 px-1.5 py-1 text-[11px] text-fg-muted">
                {companyName(m.companyId)}
                <span className="font-semibold text-fg">{tc(`roles.${m.role}`)}</span>
              </span>
            ))}
          </span>
        ),
    },
    {
      key: 'status',
      header: t('accounts.col.status'),
      cell: (u) => (
        <span className="flex flex-wrap gap-1">
          {statusesOf(u, now).map((s) => <Badge key={s} tone={TONE[s]} size="sm">{t(`accounts.status.${s}`)}</Badge>)}
        </span>
      ),
    },
    {
      key: 'changed',
      header: t('accounts.col.changed'),
      hideBelow: 'md',
      sortValue: (u) => u.passwordChangedAt,
      cell: (u) => <span className="tabular text-fg-muted">{u.passwordChangedAt ? formatDate(u.passwordChangedAt) : t('accounts.never')}</span>,
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('accounts.col.actions')}</span>,
      align: 'end',
      cell: (u) => (
        <span className="flex justify-end gap-0.5">
          <IconButton size="sm" label={`${t('accounts.action.edit')}: ${u.name}`} onClick={() => setDialog({ kind: 'edit', user: u })}><UserPen className="size-4" aria-hidden /></IconButton>
          <IconButton size="sm" label={`${t('accounts.action.roles')}: ${u.name}`} disabled={isDemoUser(u)} title={isDemoUser(u) ? tc('demo.locked') : undefined} onClick={() => setDialog({ kind: 'roles', user: u })}><UserCog className="size-4" aria-hidden /></IconButton>
          <IconButton size="sm" label={`${t('accounts.action.password')}: ${u.name}`} disabled={isDemoUser(u)} title={isDemoUser(u) ? tc('demo.locked') : undefined} onClick={() => setDialog({ kind: 'password', user: u })}><KeyRound className="size-4" aria-hidden /></IconButton>
          {u.lockedUntil && Date.parse(u.lockedUntil) > now && <UnlockButton user={u} />}
        </span>
      ),
    },
  ];

  const close = () => setDialog(null);
  return (
    <PageContainer>
      <PageHeader
        title={t('accounts.title')}
        description={t('accounts.subtitle')}
        actions={<Button variant="primary" icon={<Plus className="size-4" aria-hidden />} onClick={() => setDialog({ kind: 'new' })}>{t('accounts.new')}</Button>}
      />
      {users.isError ? (
        <ErrorState title={t('accounts.loadFailed')} error={users.error} onRetry={() => void users.refetch()} />
      ) : users.isPending ? (
        <div role="status" aria-busy className="space-y-3"><Skeleton className="h-10 w-full" /><Skeleton className="h-64 w-full" /></div>
      ) : users.data.length === 0 ? (
        <EmptyState icon={<UsersIcon />} title={t('accounts.noUsersTitle')} description={t('accounts.noUsersBody')} />
      ) : (
        <div className="space-y-4">
          <FilterBar
            search={{ value: q, onChange: setQ, placeholder: t('accounts.search') }}
            filters={[{ key: 'status', label: t('accounts.filterStatus'), value: status, allLabel: tc('filters.all'), options: STATUSES.map((s) => ({ value: s, label: t(`accounts.status.${s}`) })), onChange: setStatus }]}
            onClear={() => { setQ(''); setStatus(''); }}
            resultCount={rows.length}
          />
          <DataTable
            caption={t('accounts.table')}
            rows={rows}
            rowKey={(u) => u.id}
            columns={columns}
            pageSize={25}
            defaultSort={{ key: 'name', dir: 'asc' }}
            empty={<EmptyState compact title={t('accounts.emptyTitle')} description={t('accounts.emptyBody')} />}
          />
        </div>
      )}
      {dialog?.kind === 'new' && <NewUserDialog companies={companies} onClose={close} />}
      {dialog?.kind === 'edit' && <EditUserDialog user={dialog.user} onClose={close} />}
      {dialog?.kind === 'roles' && <RolesDialog user={dialog.user} companies={companies} onClose={close} />}
      {dialog?.kind === 'password' && <SetPasswordDialog user={dialog.user} onClose={close} />}
    </PageContainer>
  );
}
