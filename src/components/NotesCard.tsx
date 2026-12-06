import { Calculator, Check, StickyNote, WifiOff } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { MAX_CALCULATION_LENGTH, MAX_NOTE_LENGTH, type NoteState } from '../model/schema';
import { ConflictPanel } from './ConflictPanel';
import { Badge } from './ui/Badge';
import { Card } from './ui/Card';

interface NotesCardProps {
  note: NoteState;
  noteText: string;
  noteBranchId: string | null;
  mergeDraft: string;
  temporaryCalculation: string;
  synced: boolean;
  isOnline: boolean;
  onEditNote: (text: string) => void;
  onChangeMergeDraft: (text: string) => void;
  onChooseBranch: (branchId: string) => void;
  onKeepBranch: (branchId: string) => void;
  onResolveCombined: (text: string) => void;
  onChangeCalculation: (value: string) => void;
}

/**
 * Safely evaluates basic arithmetic expressions (+, -, *, ×, /, ÷, %, parentheses)
 * without using eval or Function.
 */
function evaluateCalculation(raw: string): number | null {
  const normalized = raw
    .replace(/,/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/\s+/g, '');
  if (!normalized || !/^[0-9+\-*/().]+$/.test(normalized)) return null;

  let pos = 0;

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (pos < normalized.length && (normalized[pos] === '+' || normalized[pos] === '-')) {
      const op = normalized[pos++];
      const right = parseTerm();
      if (right === null) return null;
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (pos < normalized.length && (normalized[pos] === '*' || normalized[pos] === '/')) {
      const op = normalized[pos++];
      const right = parseFactor();
      if (right === null) return null;
      if (op === '/' && right === 0) return null;
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseFactor(): number | null {
    if (normalized[pos] === '-') {
      pos++;
      const val = parseFactor();
      return val === null ? null : -val;
    }
    if (normalized[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (normalized[pos] === '(') {
      pos++;
      const val = parseExpression();
      if (val === null || normalized[pos] !== ')') return null;
      pos++;
      return val;
    }
    const start = pos;
    while (pos < normalized.length && /[0-9.]/.test(normalized[pos])) pos++;
    if (start === pos) return null;
    const num = Number(normalized.slice(start, pos));
    return Number.isFinite(num) ? num : null;
  }

  const result = parseExpression();
  if (result === null || pos !== normalized.length || !Number.isFinite(result)) return null;
  return result;
}

export function NotesCard({
  note,
  noteText,
  noteBranchId,
  mergeDraft,
  temporaryCalculation,
  synced,
  isOnline,
  onEditNote,
  onChangeMergeDraft,
  onChooseBranch,
  onKeepBranch,
  onResolveCombined,
  onChangeCalculation,
}: NotesCardProps) {
  const activeBranch = note.versions.find((v) => v.id === noteBranchId) ?? note.versions[0];
  const competingVersions = note.versions.filter((v) => note.currentVersionIds.includes(v.id));
  const [calcDraft, setCalcDraft] = useState(temporaryCalculation);
  const [calcError, setCalcError] = useState<string | null>(null);
  const [calcFocused, setCalcFocused] = useState(false);

  useEffect(() => {
    if (!calcFocused) {
      setCalcDraft(temporaryCalculation);
      setCalcError(null);
    }
  }, [temporaryCalculation, calcFocused]);

  const handleCalcChange = (next: string) => {
    setCalcDraft(next);
    if (next !== '' && !/^[0-9.,+\-*×/÷()\s%]+$/.test(next)) {
      setCalcError('Numbers and math operators (+ - * / ( ) %) only — letters are not allowed.');
      return;
    }
    setCalcError(null);
    onChangeCalculation(next);
  };

  const calcResult = useMemo(() => evaluateCalculation(calcDraft), [calcDraft]);

  return (
    <div id="working-notes" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <Card>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 14,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <StickyNote size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <h2 style={{ margin: 0, fontSize: 16 }}>Working notes</h2>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Each device keeps its own draft while offline. Competing drafts are never silently discarded.
              </p>
            </div>
          </div>

          <Badge tone={isOnline && synced ? 'ok' : 'neutral'}>
            {isOnline && synced ? <Check size={12} /> : <WifiOff size={12} />}
            {isOnline && synced ? 'Saved to this device ✓ · Synced ✓' : 'Saved to this device ✓'}
          </Badge>
        </div>

        {note.hasConflict ? (
          <ConflictPanel
            versions={competingVersions}
            currentBranchId={noteBranchId}
            mergeDraft={mergeDraft}
            onChangeMergeDraft={onChangeMergeDraft}
            onChooseBranch={onChooseBranch}
            onKeepBranch={onKeepBranch}
            onResolveCombined={onResolveCombined}
          />
        ) : (
          <div className="ui-field">
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                color: 'var(--text-muted)',
              }}
            >
              <span>
                Editing <strong>{activeBranch?.authorLabel ?? 'this device'}</strong>’s draft
              </span>
              <span>
                {noteText.length}/{MAX_NOTE_LENGTH}
              </span>
            </div>
            <textarea
              id="notes-input"
              className="ui-textarea"
              aria-label="Your note draft"
              rows={Math.min(10, Math.max(4, noteText.split('\n').length + 1))}
              maxLength={MAX_NOTE_LENGTH}
              value={noteText}
              onChange={(event) => onEditNote(event.target.value)}
              placeholder="Jot down an idea, a reminder, or the next thing you want to try…"
            />
          </div>
        )}
      </Card>

      <Card>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            marginBottom: 12,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Calculator size={18} style={{ color: 'var(--accent)' }} />
            <div>
              <h3 style={{ margin: 0, fontSize: 15 }}>Temporary calculation</h3>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Scratchpad math syncs across devices as you type.
              </p>
            </div>
          </div>

          {calcResult !== null && (
            <span className="calc-preview" aria-live="polite">
              = {calcResult.toLocaleString('en-US', { maximumFractionDigits: 4 })}
            </span>
          )}
        </div>

        <div className="ui-field">
          <label htmlFor="calculation-input" className="sr-only">
            Temporary calculation
          </label>
          <input
            id="calculation-input"
            type="text"
            inputMode="decimal"
            className={`ui-input ${calcError ? 'ui-input-error' : ''}`.trim()}
            maxLength={MAX_CALCULATION_LENGTH}
            value={calcDraft}
            aria-invalid={Boolean(calcError)}
            aria-describedby={calcError ? 'calculation-input-error' : undefined}
            onFocus={() => setCalcFocused(true)}
            onBlur={() => {
              setCalcFocused(false);
              if (calcError) {
                setCalcDraft(temporaryCalculation);
                setCalcError(null);
              }
            }}
            onChange={(event) => handleCalcChange(event.target.value)}
            placeholder="e.g. 25 * 1000 or (24,300 × 1.18)"
          />
          {calcError && (
            <p id="calculation-input-error" className="ui-field-error" role="alert">
              {calcError}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
