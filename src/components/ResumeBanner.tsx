import { ArrowRight, Layers, Sparkles, StickyNote } from 'lucide-react';
import type { WidgetState, WorkflowStage } from '../model/schema';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';

interface ResumeBannerProps {
  dashboardTitle: string;
  stage: WorkflowStage;
  selectedWidget: WidgetState | null;
  hasConflict: boolean;
  unsavedSummary: string;
  lastDeviceLabel: string;
  onContinue: () => void;
}

const STAGE_LABEL: Record<WorkflowStage, string> = {
  design: 'Designing',
  review: 'In review',
  complete: 'Complete',
};

export function ResumeBanner({
  dashboardTitle,
  stage,
  selectedWidget,
  hasConflict,
  unsavedSummary,
  lastDeviceLabel,
  onContinue,
}: ResumeBannerProps) {
  return (
    <section className="resume-banner" aria-label="Restored working state">
      <div className="resume-banner-left">
        <div className="resume-banner-icon" aria-hidden="true">
          <Sparkles size={20} />
        </div>
        <div>
          <div className="resume-kicker">Operational state restored</div>
          <h1 className="resume-title">
            Welcome back — you were editing <em>{dashboardTitle || 'Untitled dashboard'}</em>
          </h1>
          <p className="resume-subtitle">
            Stage <strong>{STAGE_LABEL[stage]}</strong> · {unsavedSummary} · Active on{' '}
            <strong>{lastDeviceLabel}</strong>
          </p>
          <div className="resume-chips">
            <Badge tone="neutral">
              <Layers size={12} />
              Stage: {STAGE_LABEL[stage]}
            </Badge>
            <Badge tone="neutral">
              Selected: {selectedWidget ? String(selectedWidget.config.label ?? selectedWidget.kind) : 'None'}
            </Badge>
            {hasConflict && (
              <Badge tone="warn">
                <StickyNote size={12} />
                Note conflict needs review
              </Badge>
            )}
          </div>
        </div>
      </div>

      <Button variant="primary" onClick={onContinue}>
        {hasConflict ? 'Review conflict · Continue working' : 'Continue working'}
        <ArrowRight size={15} />
      </Button>
    </section>
  );
}
