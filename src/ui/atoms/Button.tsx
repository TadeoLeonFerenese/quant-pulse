import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'primary' | 'secondary' | 'success' | 'danger' | 'ghost';
export type ButtonSize = 'sm' | 'md' | 'icon';

export interface ButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'className'> {
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly fullWidth?: boolean;
  readonly children: ReactNode;
}

const VARIANT_CLASSES: Readonly<Record<ButtonVariant, string>> = {
  primary: 'border-sky-500/60 bg-sky-600 text-white hover:bg-sky-500',
  secondary: 'border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700',
  success: 'border-emerald-500/60 bg-emerald-600 text-white hover:bg-emerald-500',
  danger: 'border-rose-500/60 bg-rose-600 text-white hover:bg-rose-500',
  ghost: 'border-transparent bg-transparent text-slate-300 hover:bg-slate-800/80',
};

const SIZE_CLASSES: Readonly<Record<ButtonSize, string>> = {
  sm: 'h-9 px-3 text-xs',
  md: 'h-10 px-3 text-sm',
  icon: 'h-9 w-9 p-0',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  type = 'button',
  children,
  ...rest
}: ButtonProps) {
  const widthClass = fullWidth ? 'w-full' : '';
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${widthClass}`.trim()}
      {...rest}
    >
      {children}
    </button>
  );
}
