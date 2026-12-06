import { Plus, Trash2 } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ChartPoint, WidgetState } from '../model/schema';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { NumberField } from './ui/NumberField';
import { TextField } from './ui/TextField';

interface ChartWidgetProps {
  widget: WidgetState;
  editing: boolean;
  onToggleEdit: () => void;
  onUpdateConfig: (key: string, value: string | number | boolean) => void;
  onUpdateChartPoint: (pointId: string, patch: Partial<Pick<ChartPoint, 'label' | 'value'>>) => void;
  onAddChartPoint: () => void;
  onRemoveChartPoint: (pointId: string) => void;
}

const PERIOD_PRESETS = ['7D', '30D', '90D', 'YTD'];

function FallbackSvgChart({ points }: { points: ChartPoint[] }) {
  const max = Math.max(1, ...points.map((p) => p.value));
  const coords = points.map((p, i) => ({
    x: points.length < 2 ? 0 : (i / (points.length - 1)) * 100,
    y: 90 - (p.value / max) * 76,
  }));
  const line = coords.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
  return (
    <svg viewBox="0 0 100 100" style={{ width: '100%', height: '100%' }} aria-hidden="true">
      <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ChartWidget({
  widget,
  editing,
  onToggleEdit,
  onUpdateConfig,
  onUpdateChartPoint,
  onAddChartPoint,
  onRemoveChartPoint,
}: ChartWidgetProps) {
  const label = String(widget.config.label ?? 'Untitled chart');
  const period = String(widget.config.period ?? '30D');
  const points = widget.data.chartPoints ?? [];
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const hasResizeObserver = typeof ResizeObserver !== 'undefined';

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <div>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>{label}</h3>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>{period}</p>
        </div>

        <div
          style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            role="group"
            aria-label="Chart period selector"
            style={{
              display: 'inline-flex',
              padding: 3,
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              gap: 2,
            }}
          >
            {PERIOD_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onUpdateConfig('period', preset)}
                style={{
                  border: 0,
                  padding: '4px 8px',
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 4,
                  background: period === preset ? 'var(--bg-surface)' : 'transparent',
                  color: period === preset ? 'var(--text-primary)' : 'var(--text-muted)',
                  boxShadow: period === preset ? 'var(--shadow-xs)' : 'none',
                }}
              >
                {preset}
              </button>
            ))}
          </div>
          <Badge tone="ok">{total.toLocaleString()}</Badge>
          <Button variant="secondary" size="sm" onClick={onToggleEdit}>
            {editing ? 'Hide data' : 'Edit data'}
          </Button>
        </div>
      </div>

      <div className="chart-container-wrap" role="img" aria-label={`${label} area chart`}>
        {hasResizeObserver ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={points} margin={{ top: 10, right: 12, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id={`grad-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.28} />
                  <stop offset="95%" stopColor="var(--accent)" stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                axisLine={false}
                tickLine={false}
                width={48}
                tickFormatter={(val: number) => val.toLocaleString()}
              />
              <Tooltip
                contentStyle={{
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-default)',
                  borderRadius: 8,
                  fontSize: 12,
                  color: 'var(--text-primary)',
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="var(--accent)"
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#grad-${widget.id})`}
              />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <FallbackSvgChart points={points} />
        )}
      </div>

      {editing && (
        <div
          style={{
            borderTop: '1px solid var(--border-subtle)',
            paddingTop: 14,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
          onClick={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <TextField
              label="Chart title"
              aria-label="Chart title"
              value={label}
              maxLength={60}
              required
              onChange={(val) => onUpdateConfig('label', val)}
            />
            <TextField
              label="Period label"
              aria-label="Chart period"
              value={period}
              maxLength={40}
              onChange={(val) => onUpdateConfig('period', val)}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)' }}>
              Data points ({points.length}/24)
            </span>
            <Button size="sm" variant="secondary" onClick={onAddChartPoint} disabled={points.length >= 24}>
              <Plus size={13} />
              Add point
            </Button>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="chart-points-table">
              <thead>
                <tr>
                  <th>Label</th>
                  <th>Value</th>
                  <th style={{ width: 44 }} aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {points.map((point) => (
                  <tr key={point.id}>
                    <td>
                      <TextField
                        label={`${point.label} point label`}
                        hideLabel
                        value={point.label}
                        maxLength={20}
                        required
                        onChange={(val) => onUpdateChartPoint(point.id, { label: val })}
                      />
                    </td>
                    <td>
                      <NumberField
                        label={`${point.label} point value`}
                        hideLabel
                        value={point.value}
                        min={0}
                        max={1_000_000_000}
                        onCommitNumber={(num) => onUpdateChartPoint(point.id, { value: num })}
                      />
                    </td>
                    <td>
                      <Button
                        variant="ghost"
                        size="sm"
                        disabled={points.length <= 2}
                        aria-label={`Remove ${point.label} point`}
                        onClick={() => onRemoveChartPoint(point.id)}
                      >
                        <Trash2 size={14} />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
