import { useId, type InputHTMLAttributes } from 'react';

export interface TextFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'onChange'> {
  label: string;
  hideLabel?: boolean;
  error?: string | null;
  hint?: string;
  required?: boolean;
  onChange: (value: string) => void;
}

export function TextField({
  label,
  hideLabel = false,
  error,
  hint,
  required,
  id,
  className = '',
  onChange,
  value,
  maxLength,
  ...props
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const hintId = `${inputId}-hint`;
  const strValue = String(value ?? '');
  const localError = required && strValue.trim().length === 0 ? `${label} is required.` : error;

  return (
    <div className={`ui-field ${className}`.trim()}>
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'ui-field-label'}>
        <span>{label}</span>
        {maxLength ? (
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
            {strValue.length}/{maxLength}
          </span>
        ) : null}
      </label>
      <input
        id={inputId}
        className={`ui-input ${localError ? 'ui-input-error' : ''}`.trim()}
        value={strValue}
        maxLength={maxLength}
        aria-invalid={Boolean(localError)}
        aria-describedby={localError ? errorId : hint ? hintId : undefined}
        onChange={(event) => onChange(event.target.value)}
        {...props}
      />
      {localError ? (
        <p id={errorId} className="ui-field-error" role="alert">
          {localError}
        </p>
      ) : hint ? (
        <p id={hintId} className="ui-field-hint">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
