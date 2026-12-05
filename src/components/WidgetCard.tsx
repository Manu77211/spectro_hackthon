import type { WidgetState } from '../model/schema';

interface WidgetCardProps { widget: WidgetState; selected: boolean; onSelect: () => void; onRemove: () => void }

export function WidgetCard({ widget, selected, onSelect, onRemove }: WidgetCardProps) {
  const label = String(widget.config.label ?? 'Untitled widget');
  return (
    <article className={`widget-card widget-${widget.kind} ${selected ? 'selected' : ''}`} onClick={onSelect} onKeyDown={(event) => { if (event.target === event.currentTarget && (event.key === 'Enter' || event.key === ' ')) { event.preventDefault(); onSelect(); } }} tabIndex={0} aria-label={`${label} ${widget.kind}${selected ? ', selected' : ''}`} aria-pressed={selected}>
      <div className="widget-topline">
        <span className="widget-type"><span className="widget-icon">{widget.kind === 'metric' ? '↗' : widget.kind === 'chart' ? '⌁' : '▤'}</span>{widget.kind}</span>
        <button className="icon-button remove-widget" type="button" aria-label={`Remove ${label}`} onClick={(event) => { event.stopPropagation(); onRemove(); }}>×</button>
      </div>
      {widget.kind === 'metric' ? (
        <>
          <p className="widget-label">{label}</p>
          <strong className="metric-value">{String(widget.config.value ?? '—')}</strong>
          <span className="metric-change">↗ &nbsp;{String(widget.config.change ?? 'No change')}</span>
        </>
      ) : widget.kind === 'chart' ? (
        <>
          <div className="chart-heading"><div><p className="widget-label">{label}</p><p className="chart-period">{String(widget.config.period ?? 'Recent activity')}</p></div><span className="chart-total">+18.6%</span></div>
          <div className="chart-visual" aria-label="Illustrative upward trend chart">
            <div className="chart-y-labels"><span>$15k</span><span>$10k</span><span>$5k</span><span>$0</span></div>
            <svg viewBox="0 0 640 160" preserveAspectRatio="none" role="img" aria-label="Revenue increased over six months">
              <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#b6cba8" stopOpacity=".38" /><stop offset="100%" stopColor="#b6cba8" stopOpacity="0" /></linearGradient></defs>
              <path d="M0 130 C45 124 50 98 105 106 S165 118 210 83 S270 91 318 70 S374 85 425 50 S480 67 525 38 S590 47 640 17 L640 160 L0 160Z" fill="url(#chartFill)" />
              <path d="M0 130 C45 124 50 98 105 106 S165 118 210 83 S270 91 318 70 S374 85 425 50 S480 67 525 38 S590 47 640 17" fill="none" stroke="#5d7659" strokeWidth="3" strokeLinecap="round" />
              <circle cx="640" cy="17" r="5" fill="#5d7659" />
            </svg>
            <div className="chart-x-labels"><span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span></div>
          </div>
        </>
      ) : (
        <>
          <p className="widget-label">{label}</p>
          <div className="channel-row"><span className="channel-mark mark-one">S</span><span>Search</span><strong>42.8%</strong></div>
          <div className="channel-row"><span className="channel-mark mark-two">D</span><span>Direct</span><strong>28.4%</strong></div>
          <div className="channel-row"><span className="channel-mark mark-three">R</span><span>Referral</span><strong>18.2%</strong></div>
          <div className="channel-row"><span className="channel-mark mark-four">S</span><span>Social</span><strong>10.6%</strong></div>
        </>
      )}
    </article>
  );
}