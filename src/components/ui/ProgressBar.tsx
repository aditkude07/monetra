import React from 'react';
import { cn } from '@/lib/utils';

interface ProgressBarProps {
  percentage: number;
  status?: 'healthy' | 'warning' | 'exceeded' | 'accent' | 'info';
  className?: string;
  height?: 'sm' | 'md';
}

const barColors = {
  healthy: 'bg-[var(--positive)]',
  accent: 'bg-[var(--accent-primary)]',
  warning: 'bg-[var(--warning)]',
  exceeded: 'bg-[var(--negative)]',
  info: 'bg-[var(--info)]',
};

export const ProgressBar: React.FC<ProgressBarProps> = ({
  percentage,
  status = 'accent',
  className,
  height = 'md',
}) => {
  const clamped = Math.max(0, Math.min(100, percentage));

  return (
    <div
      className={cn(
        'w-full overflow-hidden rounded-full bg-[var(--bg-elevated)]',
        height === 'sm' ? 'h-1.5' : 'h-2',
        className
      )}
      role="progressbar"
      aria-valuenow={Math.round(percentage)}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div
        className={cn('h-full rounded-full transition-all duration-300', barColors[status])}
        style={{ width: `${clamped}%` }}
      />
    </div>
  );
};
