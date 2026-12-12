import React from 'react';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  className,
}) => (
  <div
    className={cn(
      'flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-card)] px-6 py-12 text-center',
      className
    )}
  >
    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] mb-3">
      {icon}
    </div>
    <h4 className="text-sm font-semibold text-[var(--text-primary)]">{title}</h4>
    <p className="mt-1 max-w-sm text-xs leading-relaxed text-[var(--text-secondary)]">
      {description}
    </p>
    {action && <div className="mt-4">{action}</div>}
  </div>
);
