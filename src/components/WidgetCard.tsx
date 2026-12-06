import { useState } from 'react';
import { BarChart3, Table2, Trash2, TrendingUp } from 'lucide-react';
import type { ChartPoint, WidgetState } from '../model/schema';
import { ChartWidget } from './ChartWidget';
import { MetricWidget } from './MetricWidget';
import { TableWidget } from './TableWidget';
import { Button } from './ui/Button';

export interface WidgetCardProps {
  widget: WidgetState;
  selected: boolean;
  pulsing?: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onUpdateConfig: (key: string, value: string | number | boolean) => void;
  onUpdateChartPoint: (pointId: string, patch: Partial<Pick<ChartPoint, 'label' | 'value'>>) => void;
  onAddChartPoint: () => void;
  onRemoveChartPoint: (pointId: string) => void;
  onUpdateTableCell: (rowId: string, columnId: string, value: string) => void;
  onAddTableRow: () => void;
}

export function WidgetCard({
  widget,
  selected,
  pulsing = false,
  onSelect,
  onRemove,
  onUpdateConfig,
  onUpdateChartPoint,
  onAddChartPoint,
  onRemoveChartPoint,
  onUpdateTableCell,
  onAddTableRow,
}: WidgetCardProps) {
  const [editing, setEditing] = useState(false);
  const label = String(widget.config.label ?? 'Untitled widget');
  const KindIcon = widget.kind === 'metric' ? TrendingUp : widget.kind === 'chart' ? BarChart3 : Table2;

  return (
    <article
      id={`widget-${widget.id}`}
      className={`widget-card widget-${widget.kind} ${selected ? 'selected' : ''} ${pulsing ? 'pulse-highlight' : ''}`.trim()}
      onClick={onSelect}
      onKeyDown={(event) => {
        if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onSelect();
        }
      }}
      tabIndex={0}
      aria-label={`${label} ${widget.kind}${selected ? ', selected' : ''}`}
      aria-pressed={selected}
    >
      <div className="widget-card-header">
        <span className="widget-kind-pill">
          <KindIcon size={14} style={{ color: 'var(--accent)' }} />
          {widget.kind}
        </span>

        <div className="widget-toolbar">
          {selected && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: 'var(--accent)',
                padding: '2px 8px',
                borderRadius: 'var(--radius-full)',
                background: 'var(--accent-soft)',
              }}
            >
              Selected
            </span>
          )}
          <Button
            variant="ghost"
            size="sm"
            aria-label={`Remove ${label}`}
            onClick={(event) => {
              event.stopPropagation();
              onRemove();
            }}
            title={`Remove ${label}`}
          >
            <Trash2 size={14} />
          </Button>
        </div>
      </div>

      {widget.kind === 'metric' ? (
        <MetricWidget
          widget={widget}
          selected={selected}
          editing={editing}
          onToggleEdit={() => {
            onSelect();
            setEditing((prev) => !prev);
          }}
          onUpdateConfig={onUpdateConfig}
        />
      ) : widget.kind === 'chart' ? (
        <ChartWidget
          widget={widget}
          editing={editing}
          onToggleEdit={() => {
            onSelect();
            setEditing((prev) => !prev);
          }}
          onUpdateConfig={onUpdateConfig}
          onUpdateChartPoint={onUpdateChartPoint}
          onAddChartPoint={onAddChartPoint}
          onRemoveChartPoint={onRemoveChartPoint}
        />
      ) : (
        <TableWidget
          widget={widget}
          onUpdateConfig={onUpdateConfig}
          onUpdateTableCell={onUpdateTableCell}
          onAddTableRow={onAddTableRow}
        />
      )}
    </article>
  );
}
