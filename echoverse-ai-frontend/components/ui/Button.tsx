import { clsx } from 'clsx';
import { ButtonHTMLAttributes } from 'react';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'ghost';
}

export function Button({ className, variant = 'primary', ...props }: ButtonProps) {
  return (
    <button
      className={clsx(
        'inline-flex items-center justify-center gap-2 rounded-xl px-6 py-3 font-display text-sm font-medium tracking-wide transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-40',
        variant === 'primary' &&
          'bg-gold text-void hover:shadow-glow hover:-translate-y-0.5 active:translate-y-0',
        variant === 'ghost' && 'glass text-ink hover:border-white/20',
        className,
      )}
      {...props}
    />
  );
}
