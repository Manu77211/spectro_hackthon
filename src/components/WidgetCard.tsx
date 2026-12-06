import type { ChartPoint, TableRow, WidgetState } from '../model/schema';

interface WidgetCardProps {
  widget: WidgetState;
  selected: boolean;
  onSelect: () => void;
  onRemove: () => void;
  onUpdateConfig: (key: string, value: string | number | boolean) => void;
  onUpdateChartPoint: (pointId: string, patch: Partial<Pick<ChartPoint, 'label' | 'value'>>) => void;
  onAddChartPoint: () => void;
  onRemoveChartPoint: (pointId: string) => void;
  onUpdateTableCell: (rowId: string, columnId: string, value: string) => void;
  onAddTableRow: () => void;
}

function ChartGraphic({ points }: { points: ChartPoint[] }) {
  const maximum = Math.max(1, ...points.map((point) => point.value));
  const coords = points.map((point, index) => {
    const x = points.length < 2 ? 0 : (index / (points.length - 1)) * 100;
    const y = 90 - (point.value / maximum) * 76;
    return { x, y };
  });
  const line = coords.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
  const area = `${line} L 100 100 L 0 100 Z`;

  return (
    <div className="chart-visual" role="img" aria-label="Editable chart showing workspace data">
      <div className="chart-y-labels"><span>{maximum.toLocaleString()}</span><span>{Math.round(maximum / 2).toLocaleString()}</span><span>0</span></div>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={`fill-${points[0]?.id ?? 'chart'}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#b6cba8" stopOpacity=".42" /><stop offset="100%" stopColor="#b6cba8" stopOpacity="0" /></linearGradient></defs>
        <path d={area} fill={`url(#fill-${points[0]?.id ?? 'chart'})`} />
        <path d={line} fill="none" stroke="#5d7659" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {coords.map((point, index) => <circle key={points[index].id} cx={point.x} cy={point.y} r="1.2" fill="#5d7659" />)}
      </svg>
      <div className="chart-x-labels">{points.map((point) => <span key={point.id}>{point.label}</span>)}</div>
    </div>
  );
}

export function WidgetCard({ widget, selected, onSelect, onRemove, onUpdateConfig, onUpdateChartPoint, onAddChartPoint, onRemoveChartPoint, onUpdateTableCell, onAddTableRow }: WidgetCardProps) {
  const label = String(widget.config.label ?? 'Untitled widget');
  const points = widget.data.chartPoints ?? [];
  const columns = widget.data.tableColumns ?? [];
  const rows = widget.data.tableRows ?? [];

  return (
    <article className={`widget-card widget-${widget.kind} ${selected ? 'selected' : ''}`} onClick={onSelect} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelect(); } }} tabIndex={0} aria-label={`${label} ${widget.kind}${selected ? ', selected' : ''}`} aria-pressed={selected}>
      <div className="widget-topline">
        <span className="widget-type"><span className="widget-icon">{widget.kind === 'metric' ? '↗' : widget.kind === 'chart' ? '⌁' : '▤'}</span>{widget.kind}</span>
        <button className="icon-button remove-widget" type="button" aria-label={`Remove ${label}`} onClick={(event) => { event.stopPropagation(); onRemove(); }}>×</button>
      </div>
      {widget.kind === 'metric' ? (
        <>
          <label className="widget-inline-label">Metric name<input aria-label={`${label} metric name`} value={label} maxLength={60} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('label', event.target.value)} /></label>
          <label className="metric-edit-label">Value<input aria-label={`${label} value`} value={String(widget.config.value ?? '')} maxLength={40} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('value', event.target.value)} /></label>
          <label className="metric-edit-label">Change<input aria-label={`${label} change`} value={String(widget.config.change ?? '')} maxLength={40} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('change', event.target.value)} /></label>
        </>
      ) : widget.kind === 'chart' ? (
        <>
          <div className="chart-heading"><div><label className="widget-inline-label">Chart title<input aria-label="Chart title" value={label} maxLength={60} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('label', event.target.value)} /></label><label className="chart-period-edit">Chart period<input aria-label="Chart period" value={String(widget.config.period ?? '')} maxLength={40} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('period', event.target.value)} /></label></div><span className="chart-total">{points.length} points</span></div>
          <ChartGraphic points={points} />
          <div className="chart-data-editor"><div className="chart-data-heading"><span>Chart data <small>Changes sync</small></span><button className="data-add-button" type="button" onClick={(event) => { event.stopPropagation(); onAddChartPoint(); }}>＋ Add point</button></div><div className="chart-point-list">{points.map((point) => <div className="chart-point-row" key={point.id}><label><span>Label</span><input aria-label={`${point.label} point label`} value={point.label} maxLength={20} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateChartPoint(point.id, { label: event.target.value })} /></label><label><span>Value</span><input aria-label={`${point.label} point value`} type="number" value={point.value} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateChartPoint(point.id, { value: Number(event.target.value) })} /></label><button className="data-remove-button" type="button" aria-label={`Remove ${point.label} point`} onClick={(event) => { event.stopPropagation(); onRemoveChartPoint(point.id); }}>×</button></div>)}</div></div>
        </>
      ) : (
        <>
          <label className="widget-inline-label">Table title<input aria-label="Table title" value={label} maxLength={60} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateConfig('label', event.target.value)} /></label>
          <div className="editable-table-wrap"><table className="editable-table"><thead><tr>{columns.map((column) => <th key={column.id}>{column.label}</th>)}</tr></thead><tbody>{rows.map((row: TableRow) => <tr key={row.id}>{columns.map((column) => <td key={column.id}><input aria-label={`${row.cells[columns[0]?.id] ?? 'Row'} ${column.label}`} value={row.cells[column.id] ?? ''} maxLength={120} onClick={(event) => event.stopPropagation()} onChange={(event) => onUpdateTableCell(row.id, column.id, event.target.value)} /></td>)}</tr>)}</tbody></table></div>
          <button className="data-add-button table-add-button" type="button" onClick={(event) => { event.stopPropagation(); onAddTableRow(); }}>＋ Add row</button>
        </>
      )}
      <span className="widget-sample-badge">Sample · editable</span>
    </article>
  );
}