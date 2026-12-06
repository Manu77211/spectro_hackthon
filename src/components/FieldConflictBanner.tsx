import { AlertTriangle, Check, GitMerge } from 'lucide-react';
import { useState } from 'react';
import { getDeviceIdentity, type FieldConflict } from '../utils/fieldConflicts';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

interface FieldConflictBannerProps {
  conflicts: FieldConflict[];
  onResolve: (fieldKey: string, fieldLabel: string, chosenValue: string) => void;
}

export function FieldConflictBanner({ conflicts, onResolve }: FieldConflictBannerProps) {
  const [customValues, setCustomValues] = useState<Record<string, string>>({});
  const { deviceId } = getDeviceIdentity();

  if (conflicts.length === 0) return null;

  return (
    <section
      className="conflict-panel"
      id="field-conflicts"
      aria-label="Concurrent field edit conflicts"
    >
      <div className="conflict-header">
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 'var(--radius-md)',
            background: 'var(--status-warn-bg)',
            color: 'var(--status-warn)',
            display: 'grid',
            placeItems: 'center',
            flexShrink: 0,
          }}
        >
          <AlertTriangle size={18} />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>
              Offline edits collided on {conflicts.length}{' '}
              {conflicts.length === 1 ? 'field' : 'fields'}
            </h2>
            <Badge tone="warn">Action needed</Badge>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Multiple devices edited the same field while disconnected. Choose which value to keep or enter a combined value.
          </p>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {conflicts.map((conflict) => {
          const customVal = customValues[conflict.fieldKey] ?? '';
          return (
            <div
              key={conflict.fieldKey}
              style={{
                border: '1px solid var(--border-default)',
                borderRadius: 'var(--radius-md)',
                padding: 14,
                background: 'var(--bg-subtle)',
                display: 'flex',
                flexDirection: 'column',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <strong style={{ fontSize: 14 }}>{conflict.fieldLabel}</strong>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {conflict.versions.length} competing edits
                </span>
              </div>

              <div className="conflict-columns">
                {conflict.versions.map((version) => {
                  const isMine = version.deviceId === deviceId;
                  return (
                    <div key={version.id} className="conflict-branch-card" style={{ background: 'var(--bg-surface)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: 12 }}>
                        <strong>
                          {isMine ? 'This device' : 'Other device'} · {version.authorLabel}
                        </strong>
                        <span style={{ color: 'var(--text-muted)' }}>
                          {new Date(version.createdAt).toLocaleTimeString()}
                        </span>
                      </div>
                      <div
                        style={{
                          padding: '8px 10px',
                          borderRadius: 'var(--radius-sm)',
                          background: 'var(--bg-subtle)',
                          fontFamily: 'var(--font-mono)',
                          fontSize: 13,
                          wordBreak: 'break-word',
                        }}
                      >
                        {version.value || <em style={{ color: 'var(--text-muted)' }}>(empty)</em>}
                      </div>
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => onResolve(conflict.fieldKey, conflict.fieldLabel, version.value)}
                      >
                        <Check size={14} />
                        {isMine ? 'Keep mine' : 'Keep theirs'}
                      </Button>
                    </div>
                  );
                })}
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="text"
                  className="ui-input"
                  style={{ flex: 1, minWidth: 180 }}
                  placeholder={`Or type a custom value for ${conflict.fieldLabel}…`}
                  aria-label={`Custom merged value for ${conflict.fieldLabel}`}
                  value={customVal}
                  onChange={(e) =>
                    setCustomValues((prev) => ({ ...prev, [conflict.fieldKey]: e.target.value }))
                  }
                />
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!customVal.trim()}
                  onClick={() => onResolve(conflict.fieldKey, conflict.fieldLabel, customVal)}
                >
                  <GitMerge size={14} />
                  Apply custom
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
