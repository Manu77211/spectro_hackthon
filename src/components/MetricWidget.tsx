import { Pencil, TrendingDown, TrendingUp } from 'lucide-react';
import type { WidgetState } from '../model/schema';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { NumberField } from './ui/NumberField';
import { TextField } from './ui/TextField';

interface MetricWidgetProps {
  widget: WidgetState;
  selected: boolean;
  editing: boolean;
  onToggleEdit: () => void;
  onUpdateConfig: (key: string, value: string | number | boolean) => void;
}

export function MetricWidget({
  widget,
  selected,
  editing,
  onToggleEdit,
  onUpdateConfig,
}: MetricWidgetProps) {
  const label = String(widget.config.label ?? 'Untitled metric');
  const rawValue = String(widget.config.value ?? '0');
  const rawChange = String(widget.config.change ?? '0%');
  const isNegative = rawChange.trim().startsWith('-');
  const isCurrency = rawValue.trim().startsWith('$');
  const showEditor = selected || editing;

  return (
    <>
      <div className="metric-display">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
          <span className="metric-label-text">{label}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={(event) => {
              event.stopPropagation();
              onToggleEdit();
            }}
            aria-label={`Edit ${label}`}
          >
            <Pencil size={13} />
            {showEditor ? 'Done' : 'Edit'}
          </Button>
        </div>
        <div className="metric-value-large">{rawValue}</div>
        <div>
          <Badge tone={isNegative ? 'err' : 'ok'}>
            {isNegative ? <TrendingDown size={13} /> : <TrendingUp size={13} />}
            {rawChange}
          </Badge>
        </div>
      </div>

      {showEditor && (
        <div className="metric-editor-panel" onClick={(event) => event.stopPropagation()}>
          <TextField
            label="Metric name"
            aria-label={`${label} metric name`}
            value={label}
            maxLength={60}
            required
            onChange={(next) => {
              if (next.trim().length > 0 || next === '') {
                onUpdateConfig('label', next);
              }
            }}
          />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <NumberField
              label="Value"
              aria-label={`${label} value`}
              value={rawValue}
              format={isCurrency ? 'currency' : 'number'}
              min={-1_000_000_000}
              max={1_000_000_000}
              onCommitFormatted={(formatted) => onUpdateConfig('value', formatted)}
            />
            <NumberField
              label="Change %"
              aria-label={`${label} change`}
              value={rawChange}
              format="percent"
              allowSigned
              min={-1000}
              max={10000}
              onCommitFormatted={(formatted) => onUpdateConfig('change', formatted)}
            />
          </div>
        </div>
      )}
    </>
  );
}
