import { ChevronDown } from 'lucide-react';

export interface FormSelectOption {
  readonly value: string;
  readonly label: string;
}

export interface FormSelectProps {
  readonly id: string;
  readonly label: string;
  readonly value: string;
  readonly options: readonly FormSelectOption[];
  readonly onChange: (value: string) => void;
  readonly size?: 'sm' | 'md';
  readonly disabled?: boolean;
}

export function FormSelect({
  id,
  label,
  value,
  options,
  onChange,
  size = 'md',
  disabled = false,
}: FormSelectProps) {
  const heightClass = size === 'sm' ? 'h-9 text-xs' : 'h-10 text-sm';

  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs font-medium text-slate-300">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className={`w-full appearance-none rounded-lg border border-slate-700 bg-slate-950 px-3 pr-9 text-slate-100 focus:border-sky-500 focus:outline-none disabled:opacity-50 ${heightClass}`}
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400"
          aria-hidden="true"
        />
      </div>
    </div>
  );
}
