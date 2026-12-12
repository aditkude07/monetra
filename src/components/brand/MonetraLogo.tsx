import React from 'react';
import { cn } from '@/lib/utils';

interface MonetraLogoProps {
  className?: string;
  showWordmark?: boolean;
  showTagline?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

export const MonetraLogo: React.FC<MonetraLogoProps> = ({
  className,
  showWordmark = true,
  showTagline = false,
  size = 'md',
}) => {
  const iconSizes = {
    sm: 'h-7 w-7',
    md: 'h-8 w-8',
    lg: 'h-10 w-10',
  };

  const textSizes = {
    sm: 'text-base',
    md: 'text-lg',
    lg: 'text-xl',
  };

  return (
    <div className={cn('inline-flex items-center gap-2.5 select-none', className)}>
      <svg
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={cn(iconSizes[size], 'shrink-0')}
        aria-hidden="true"
      >
        <rect
          width="40"
          height="40"
          rx="10"
          fill="var(--bg-card)"
          stroke="var(--border-subtle)"
          strokeWidth="1.5"
        />
        <path
          d="M8.5 29V12.5L16.5 22.5L23.5 14L31.5 29"
          stroke="var(--accent-primary)"
          strokeWidth="2.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M15 29L23.5 19.5L31.5 11"
          stroke="var(--accent-secondary)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="31.5" cy="11" r="2.25" fill="var(--accent-secondary)" />
      </svg>

      {showWordmark && (
        <div className="flex flex-col leading-none">
          <span
            className={cn(
              'font-semibold tracking-tight text-[var(--text-primary)]',
              textSizes[size]
            )}
          >
            Monetra
          </span>
          {showTagline && (
            <span className="mt-1 text-[11px] font-medium text-[var(--text-secondary)]">
              Financial Clarity. Smarter Decisions.
            </span>
          )}
        </div>
      )}
    </div>
  );
};
