import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Inbox, Lock, RefreshCw, ShieldAlert, TriangleAlert } from 'lucide-react';
import { cn } from './cn';
import { Button } from './Button';
import { TONE_SOFT, type ToneName } from './tones';

function StateShell({
  icon,
  tone,
  title,
  description,
  actions,
  compact,
  className,
  role,
}: {
  icon: ReactNode;
  tone: ToneName;
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
  role?: 'alert' | 'status';
}) {
  return (
    <div
      role={role}
      className={cn(
        'animate-fade flex flex-col items-center justify-center text-center',
        compact ? 'px-6 py-10' : 'rounded-xl border border-dashed border-line-strong bg-surface px-6 py-16',
        className,
      )}
    >
      <span className={cn('mb-4 flex size-12 items-center justify-center rounded-2xl border [&_svg]:size-6', TONE_SOFT[tone])} aria-hidden>
        {icon}
      </span>
      <h3 className="text-base font-semibold tracking-tight text-fg">{title}</h3>
      {description && <p className="mt-1.5 max-w-md text-sm text-fg-subtle">{description}</p>}
      {actions && <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{actions}</div>}
    </div>
  );
}

export interface EmptyStateProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  actions?: ReactNode;
  compact?: boolean;
  className?: string;
}
export function EmptyState({ title, description, icon, actions, compact, className }: EmptyStateProps) {
  const { t } = useTranslation();
  return (
    <StateShell
      icon={icon ?? <Inbox />}
      tone="neutral"
      title={title ?? t('states.emptyTitle')}
      description={description ?? t('states.emptyBody')}
      actions={actions}
      compact={compact}
      className={className}
      role="status"
    />
  );
}

export interface ErrorStateProps {
  title?: ReactNode;
  description?: ReactNode;
  error?: unknown;
  onRetry?: () => void;
  compact?: boolean;
  className?: string;
}
/** Maps a `DomainError` code (problem+json) to its translated message, with STALE_REVISION handled. */
export function useErrorMessage(): (error: unknown) => string {
  const { t, i18n } = useTranslation();
  return (error) => {
    const code = (error as { code?: string } | null)?.code;
    if (code && i18n.exists(`errors.${code}`)) return t(`errors.${code}`);
    const message = (error as { message?: string } | null)?.message;
    return message || t('states.errorBody');
  };
}
export function ErrorState({ title, description, error, onRetry, compact, className }: ErrorStateProps) {
  const { t } = useTranslation();
  const map = useErrorMessage();
  const stale = (error as { code?: string } | null)?.code === 'STALE_REVISION';
  return (
    <StateShell
      icon={<TriangleAlert />}
      tone={stale ? 'warning' : 'danger'}
      title={title ?? (stale ? t('errors.STALE_REVISION_TITLE') : t('states.errorTitle'))}
      description={description ?? (error ? map(error) : t('states.errorBody'))}
      actions={
        onRetry && (
          <Button onClick={onRetry} icon={<RefreshCw className="size-4" aria-hidden />}>
            {stale ? t('errors.reload') : t('actions.retry')}
          </Button>
        )
      }
      compact={compact}
      className={className}
      role="alert"
    />
  );
}

export function ForbiddenState({ title, description, actions, className }: { title?: ReactNode; description?: ReactNode; actions?: ReactNode; className?: string }) {
  const { t } = useTranslation();
  return (
    <StateShell
      icon={<Lock />}
      tone="warning"
      title={title ?? t('states.forbiddenTitle')}
      description={description ?? t('states.forbiddenBody')}
      actions={actions}
      className={className}
      role="alert"
    />
  );
}

export function NotFoundState({ actions }: { actions?: ReactNode }) {
  const { t } = useTranslation();
  return <StateShell icon={<ShieldAlert />} tone="neutral" title={t('states.notFoundTitle')} description={t('states.notFoundBody')} actions={actions} role="status" />;
}

export function Skeleton({ className, ...rest }: { className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn('skeleton rounded-md', className)} {...rest} />;
}
