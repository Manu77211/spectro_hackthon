import type { ReactNode } from 'react';

export interface BadgeProps {
  tone?: 'neutral' | 'ok' | 'warn' | 'err' | 'info';
  className?: string;
  children: ReactNode;
}

export function Badge({ tone = 'neutral', className = '', children }: BadgeProps) {
  return <span className={`ui-badge ui-badge-${tone} ${className}`.trim()}>{children}</span>;
}
