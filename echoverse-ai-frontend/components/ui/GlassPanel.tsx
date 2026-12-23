import { clsx } from 'clsx';
import { HTMLAttributes } from 'react';

export function GlassPanel({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx('glass rounded-2xl shadow-glass', className)} {...props} />;
}
