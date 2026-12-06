import { useEffect, useId, useState, type InputHTMLAttributes } from 'react';

export interface NumberFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> {
  label: string;
  hideLabel?: boolean;
  value: number | string;
  min?: number;
  max?: number;
  format?: 'number' | 'currency' | 'percent';
  allowSigned?: boolean;
  onCommitNumber?: (num: number) => void;
  onCommitFormatted?: (formatted: string) => void;
}

function parseNumericInput(raw: string): number | null {
  const cleaned = raw.replace(/[$,%\s,+]/g, '').trim();
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatNumeric(num: number, format: 'number' | 'currency' | 'percent', allowSigned?: boolean): string {
  if (format === 'currency') {
    const abs = Math.abs(num).toLocaleString('en-US', { maximumFractionDigits: 2 });
    return num < 0 ? `-$${abs}` : `$${abs}`;
  }
  if (format === 'percent') {
    const sign = allowSigned && num > 0 ? '+' : '';
    return `${sign}${num.toLocaleString('en-US', { maximumFractionDigits: 2 })}%`;
  }
  return num.toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function NumberField({
  label,
  hideLabel = false,
  value,
  min,
  max,
  format = 'number',
  allowSigned = false,
  id,
  className = '',
  onCommitNumber,
  onCommitFormatted,
  onClick,
  ...props
}: NumberFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errorId = `${inputId}-error`;
  const [draft, setDraft] = useState(() => String(value ?? ''));
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(String(value ?? ''));
      setError(null);
    }
  }, [value, focused]);

  const validateAndCommit = (nextRaw: string) => {
    const stripped = nextRaw.trim();
    if (!stripped) {
      setError('Enter a valid number.');
      return;
    }
    // Reject alphabetic characters (only digits, optional sign, decimal, $, %, comma, space)
    if (/[a-zA-Z]/.test(stripped)) {
      setError('Numbers only (no letters).');
      return;
    }
    const parsed = parseNumericInput(stripped);
    if (parsed === null) {
      setError('Enter a valid number.');
      return;
    }
    if (min !== undefined && parsed < min) {
      setError(`Must be at least ${min.toLocaleString()}.`);
      return;
    }
    if (max !== undefined && parsed > max) {
      setError(`Must be at most ${max.toLocaleString()}.`);
      return;
    }
    setError(null);
    onCommitNumber?.(parsed);
    onCommitFormatted?.(formatNumeric(parsed, format, allowSigned));
  };

  return (
    <div className={`ui-field ${className}`.trim()}>
      <label htmlFor={inputId} className={hideLabel ? 'sr-only' : 'ui-field-label'}>
        {label}
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="decimal"
        className={`ui-input ${error ? 'ui-input-error' : ''}`.trim()}
        value={draft}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
        onClick={onClick}
        onFocus={() => setFocused(true)}
        onChange={(event) => {
          const next = event.target.value;
          setDraft(next);
          validateAndCommit(next);
        }}
        onBlur={() => {
          setFocused(false);
          const parsed = parseNumericInput(draft);
          if (parsed !== null && !error) {
            const formatted = formatNumeric(parsed, format, allowSigned);
            setDraft(formatted);
            onCommitFormatted?.(formatted);
          }
        }}
        {...props}
      />
      {error && (
        <p id={errorId} className="ui-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
