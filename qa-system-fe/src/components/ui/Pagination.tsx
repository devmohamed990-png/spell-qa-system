import { useTranslation } from 'react-i18next';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { IconButton } from './Button';
import { cn } from './cn';

export interface PaginationProps {
  /** 1-based */
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  className?: string;
}
export function Pagination({ page, pageSize, total, onPageChange, className }: PaginationProps) {
  const { t } = useTranslation();
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav aria-label={t('table.pagination')} className={cn('flex items-center justify-between gap-3', className)}>
      <p className="tabular text-xs text-fg-subtle">{t('table.range', { from, to, total })}</p>
      <div className="flex items-center gap-1">
        <IconButton label={t('actions.previous')} size="sm" variant="secondary" disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </IconButton>
        <span className="tabular px-2 text-xs text-fg-muted" aria-current="page">
          {t('table.pageOf', { page, pages: pageCount })}
        </span>
        <IconButton label={t('actions.next')} size="sm" variant="secondary" disabled={page >= pageCount} onClick={() => onPageChange(page + 1)}>
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </IconButton>
      </div>
    </nav>
  );
}
