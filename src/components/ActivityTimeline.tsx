import { Activity } from 'lucide-react';
import { Card } from './ui/Card';

export interface ActivityEvent {
  id: string;
  label: string;
  detail?: string;
  timestamp: number;
}

interface ActivityTimelineProps {
  events: ActivityEvent[];
}

export function ActivityTimeline({ events }: ActivityTimelineProps) {
  return (
    <Card>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Activity size={16} style={{ color: 'var(--accent)' }} />
        <h3 style={{ margin: 0, fontSize: 15 }}>Activity timeline</h3>
      </div>

      {events.length === 0 ? (
        <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
          Edits, reconnects, and merges on this session will appear here.
        </p>
      ) : (
        <ul className="timeline-list">
          {events.slice(0, 8).map((event) => (
            <li key={event.id} className="timeline-item">
              <span className="timeline-dot" aria-hidden="true" />
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{event.label}</div>
                {event.detail && (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{event.detail}</div>
                )}
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
                {new Date(event.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
