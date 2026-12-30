import { useTranslation } from 'react-i18next';
import { Plus, Trash2 } from 'lucide-react';
import type { CompanySummary, Role } from '@/domain/schemas';
import { Button, IconButton, Select } from '@/components/ui';
import type { Membership } from './memberships';

export const ROLES: Role[] = ['QA_MANAGER', 'QA_OFFICER', 'VIEWER'];

/** Company + role rows (QA-35 / QA-38). Controlled. */
export function MembershipsEditor({ value, onChange, companies, disabled }: { value: Membership[]; onChange: (v: Membership[]) => void; companies: CompanySummary[]; disabled?: boolean }) {
  const { t } = useTranslation('platform');
  const { t: tc } = useTranslation();
  const used = new Set(value.map((m) => m.companyId));
  const free = companies.filter((c) => !used.has(c.id));
  const nameOf = (id: string) => companies.find((c) => c.id === id)?.name ?? id;
  return (
    <div className="space-y-2">
      {value.length === 0 && <p className="text-[13px] text-fg-subtle">{t('accounts.mem.none')}</p>}
      {value.map((m, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2 sm:flex-nowrap" data-testid={`membership-${m.companyId}`}>
          <Select
            aria-label={`${t('accounts.mem.company')} ${i + 1}`}
            className="min-w-0"
            value={m.companyId}
            disabled={disabled}
            onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, companyId: e.target.value } : x)))}
          >
            {[m.companyId, ...free.map((c) => c.id)].map((id) => <option key={id} value={id}>{nameOf(id)}</option>)}
          </Select>
          <Select
            aria-label={`${t('accounts.mem.role')}: ${nameOf(m.companyId)}`}
            className="w-40"
            value={m.role}
            disabled={disabled}
            onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, role: e.target.value as Role } : x)))}
          >
            {ROLES.map((r) => <option key={r} value={r}>{tc(`roles.${r}`)}</option>)}
          </Select>
          <IconButton size="sm" label={`${t('accounts.mem.remove')}: ${nameOf(m.companyId)}`} disabled={disabled} onClick={() => onChange(value.filter((_, j) => j !== i))} className="hover:!text-danger">
            <Trash2 className="size-4" aria-hidden />
          </IconButton>
        </div>
      ))}
      <Button size="sm" variant="secondary" disabled={disabled || free.length === 0} icon={<Plus className="size-4" aria-hidden />} onClick={() => onChange([...value, { companyId: free[0]!.id, role: 'QA_OFFICER' }])}>
        {t('accounts.mem.add')}
      </Button>
      {free.length === 0 && companies.length > 0 && value.length > 0 && <p className="text-xs text-fg-subtle">{t('accounts.mem.allAdded')}</p>}
    </div>
  );
}
