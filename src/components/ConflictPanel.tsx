import { AlertTriangle, Check, GitMerge } from 'lucide-react';
import { MAX_NOTE_LENGTH, type NoteVersion } from '../model/schema';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

interface ConflictPanelProps {
  versions: NoteVersion[];
  currentBranchId: string | null;
  mergeDraft: string;
  onChangeMergeDraft: (text: string) => void;
  onChooseBranch: (branchId: string) => void;
  onKeepBranch: (branchId: string) => void;
  onResolveCombined: (text: string) => void;
}

interface DiffToken {
  text: string;
  kind: 'same' | 'added' | 'removed';
}

function diffWords(base: string, other: string): DiffToken[] {
  const a = base.split(/(\s+)/);
  const b = other.split(/(\s+)/);
  const m = a.length;
  const n = b.length;

  // Guard against huge inputs
  if (m * n > 25000) {
    return [{ text: base, kind: 'same' }];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i -= 1) {
    for (let j = n - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const tokens: DiffToken[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      tokens.push({ text: a[i], kind: 'same' });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      tokens.push({ text: a[i], kind: 'removed' });
      i += 1;
    } else {
      tokens.push({ text: b[j], kind: 'added' });
      j += 1;
    }
  }
  while (i < m) {
    tokens.push({ text: a[i], kind: 'removed' });
    i += 1;
  }
  while (j < n) {
    tokens.push({ text: b[j], kind: 'added' });
    j += 1;
  }
  return tokens;
}

export function ConflictPanel({
  versions,
  currentBranchId,
  mergeDraft,
  onChangeMergeDraft,
  onChooseBranch,
  onKeepBranch,
  onResolveCombined,
}: ConflictPanelProps) {
  const left = versions[0];
  const right = versions[1];

  const renderDiff = (source: NoteVersion, compareTo?: NoteVersion) => {
    if (!source.text) return <span style={{ color: 'var(--text-muted)' }}>This draft is empty.</span>;
    if (!compareTo) return source.text;
    const tokens = diffWords(source.text, compareTo.text);
    return tokens.map((token, idx) => {
      if (token.kind === 'same') return <span key={idx}>{token.text}</span>;
      if (token.kind === 'removed') {
        return (
          <span key={idx} className="diff-added" title="Unique to this draft">
            {token.text}
          </span>
        );
      }
      return null;
    });
  };

  return (
    <section className="conflict-panel" id="note-conflict" tabIndex={-1} aria-labelledby="note-conflict-title">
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
            <h3 id="note-conflict-title" style={{ margin: 0, fontSize: 16 }}>
              Two offline drafts need your decision
            </h3>
            <Badge tone="warn">{versions.length} competing drafts</Badge>
          </div>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-secondary)' }}>
            Both versions were preserved. Differences are highlighted below—keep one or merge both.
          </p>
        </div>
      </div>

      <div className="conflict-columns">
        {versions.map((version, index) => {
          const isThisDevice = version.id === currentBranchId || index === 0;
          const peer = index === 0 ? right : left;
          return (
            <article className="conflict-branch-card" key={version.id}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <strong style={{ fontSize: 13 }}>
                  {isThisDevice ? 'This device' : 'Other device'} · {version.authorLabel}
                </strong>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  {version.createdAt ? new Date(version.createdAt).toLocaleTimeString() : 'Just now'}
                </span>
              </div>

              <div className="conflict-diff-box">{renderDiff(version, peer)}</div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Button variant="secondary" size="sm" onClick={() => onChooseBranch(version.id)}>
                  Preview / edit
                </Button>
                <Button variant="primary" size="sm" onClick={() => onKeepBranch(version.id)}>
                  <Check size={14} />
                  {isThisDevice ? 'Keep mine' : 'Keep theirs'}
                </Button>
              </div>
            </article>
          );
        })}
      </div>

      <div className="ui-field">
        <label htmlFor="combined-note" className="ui-field-label">
          <span>Combined resolution</span>
          <span style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 400 }}>
            {mergeDraft.length}/{MAX_NOTE_LENGTH}
          </span>
        </label>
        <textarea
          id="combined-note"
          className="ui-textarea"
          rows={4}
          maxLength={MAX_NOTE_LENGTH}
          value={mergeDraft}
          onChange={(event) => onChangeMergeDraft(event.target.value)}
        />
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
        <Button variant="primary" onClick={() => onResolveCombined(mergeDraft)}>
          <GitMerge size={15} />
          Save combined note
        </Button>
      </div>
    </section>
  );
}
