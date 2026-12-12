import React from 'react';
import { cn } from '@/lib/utils';

type BadgeVariant = 'neutral' | 'positive' | 'negative' | 'warning' | 'info' | 'accent';

const badgeStyles: Record<BadgeVariant, string> = {
  neutral:
    'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-[var(--border-subtle)]',
  positive:
    'bg-[var(--positive-soft)] text-[var(--positive)] border-transparent',
  negative:
    'bg-[var(--negative-soft)] text-[var(--negative)] border-transparent',
  warning:
    'bg-[var(--warning-soft)] text-[var(--warning)] border-transparent',
  info:
    'bg-[var(--info-soft)] text-[var(--info)] border-transparent',
  accent:
    'bg-[var(--accent-soft)] text-[var(--accent-primary)] border-transparent',
};

interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

export const Badge: React.FC<BadgeProps> = ({
  className,
  variant = 'neutral',
  children,
  ...props
}) => (
  <span
    className={cn(
      'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium leading-4 whitespace-nowrap',
      badgeStyles[variant],
      className
    )}
    {...props}
  >
    {children}
  </span>
);
