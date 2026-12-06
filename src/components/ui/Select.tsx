import { useId, type SelectHTMLAttributes } from 'react';

export interface SelectOption {
  value: string;
  label: string;
}

export interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'onChange'> {
  label: string;
  options: Array<string | SelectOption>;
  onChange: (value: string) => void;
}

export function Select({ label, options, id, className = '', onChange, ...props }: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;

  return (
    <div className={`ui-field ${className}`.trim()}>
      <label htmlFor={selectId} className="ui-field-label">
        {label}
      </label>
      <select
        id={selectId}
        className="ui-select"
        onChange={(event) => onChange(event.target.value)}
        {...props}
      >
        {options.map((option) => {
          const item = typeof option === 'string' ? { value: option, label: option } : option;
          return (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          );
        })}
      </select>
    </div>
  );
}
