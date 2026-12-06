import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import type { WorkflowStage } from '../model/schema';
import { Button } from './ui/Button';
import { Card } from './ui/Card';

interface WorkflowStepperProps {
  stage: WorkflowStage;
  onChangeStage: (stage: WorkflowStage) => void;
}

const STAGES: Array<{ id: WorkflowStage; label: string; desc: string }> = [
  { id: 'design', label: 'Design', desc: 'Edit widgets & layout' },
  { id: 'review', label: 'Review', desc: 'Verify metrics & notes' },
  { id: 'complete', label: 'Complete', desc: 'Ready to share' },
];

export function WorkflowStepper({ stage, onChangeStage }: WorkflowStepperProps) {
  const currentIndex = STAGES.findIndex((item) => item.id === stage);

  return (
    <Card className="stepper-card">
      <div className="stepper-header">
        <div>
          <h2 className="stepper-title">Workflow stage</h2>
          <p className="stepper-subtitle">Your current stage syncs live across every connected device.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button
            variant="secondary"
            size="sm"
            disabled={currentIndex <= 0}
            onClick={() => onChangeStage(STAGES[currentIndex - 1].id)}
          >
            <ChevronLeft size={14} />
            Back
          </Button>
          <Button
            variant="primary"
            size="sm"
            disabled={currentIndex >= STAGES.length - 1}
            onClick={() => onChangeStage(STAGES[currentIndex + 1].id)}
          >
            Next
            <ChevronRight size={14} />
          </Button>
        </div>
      </div>

      <div className="stepper-track" role="group" aria-label="Workflow stages">
        {STAGES.map((item, index) => {
          const isDone = currentIndex === STAGES.length - 1 || index < currentIndex;
          const isCurrent = index === currentIndex && currentIndex !== STAGES.length - 1;

          return (
            <button
              key={item.id}
              type="button"
              aria-current={stage === item.id ? 'step' : undefined}
              aria-label={`Set workflow stage to ${item.id}`}
              className={`stepper-step ${isCurrent ? 'current' : isDone ? 'done' : ''}`.trim()}
              onClick={() => onChangeStage(item.id)}
            >
              <span className="stepper-marker">{isDone ? <Check size={14} /> : index + 1}</span>
              <span>
                <span className="stepper-step-name">{item.label}</span>
                <span className="stepper-step-desc">{item.desc}</span>
              </span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}
