import type { InputHTMLAttributes } from 'react';

export interface FormInputProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'size' | 'className'
> {
  readonly id: string;
  readonly label: string;
  readonly suffix?: string;
  readonly size?: 'sm' | 'md';
}

export function FormInput({ id, label, suffix, size = 'md', ...rest }: FormInputProps) {
  const heightClass = size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm';
  const suffixPadding = suffix !== undefined ? 'pr-12' : '';

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-slate-300">
        {label}
      </label>
      <div className="relative flex items-center">
        <input
          id={id}
          className={`w-full rounded-lg border border-slate-700 bg-slate-950 px-3 font-mono text-slate-100 tabular-nums placeholder:text-slate-500 focus:border-sky-500 focus:outline-none disabled:opacity-50 ${heightClass} ${suffixPadding}`.trim()}
          {...rest}
        />
        {suffix !== undefined ? (
          <span className="pointer-events-none absolute right-3 text-xs font-medium text-slate-400">
            {suffix}
          </span>
        ) : null}
      </div>
    </div>
  );
}
