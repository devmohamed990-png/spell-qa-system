import type { ReactNode } from 'react';
import { Card, CardHeader } from '../ui/Card';
import { EmptyState, Skeleton } from '../ui/States';
import { cn } from '../ui/cn';

export interface ChartCardProps {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  loading?: boolean;
  empty?: boolean;
  height?: number;
  className?: string;
  children: ReactNode;
}
export function ChartCard({ title, description, actions, loading, empty, height = 260, className, children }: ChartCardProps) {
  return (
    <Card className={cn('flex flex-col', className)}>
      <CardHeader title={title} description={description} actions={actions} />
      <div style={{ height }} className="min-h-0 w-full">
        {loading ? <Skeleton className="size-full" /> : empty ? <EmptyState compact /> : children}
      </div>
    </Card>
  );
}
