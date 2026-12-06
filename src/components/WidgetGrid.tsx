import { AnimatePresence, motion } from 'framer-motion';
import { LayoutGrid, Plus } from 'lucide-react';
import type { ChartPoint, WidgetState } from '../model/schema';
import { Button } from './ui/Button';
import { WidgetCard } from './WidgetCard';

interface WidgetGridProps {
  widgets: WidgetState[];
  selectedWidgetId: string | null;
  pulsingWidgetId: string | null;
  onSelect: (widgetId: string) => void;
  onRemove: (widgetId: string) => void;
  onOpenChooser: () => void;
  onUpdateConfig: (widgetId: string, key: string, value: string | number | boolean) => void;
  onUpdateChartPoint: (
    widgetId: string,
    pointId: string,
    patch: Partial<Pick<ChartPoint, 'label' | 'value'>>,
  ) => void;
  onAddChartPoint: (widgetId: string) => void;
  onRemoveChartPoint: (widgetId: string, pointId: string) => void;
  onUpdateTableCell: (widgetId: string, rowId: string, columnId: string, value: string) => void;
  onAddTableRow: (widgetId: string) => void;
}

export function WidgetGrid({
  widgets,
  selectedWidgetId,
  pulsingWidgetId,
  onSelect,
  onRemove,
  onOpenChooser,
  onUpdateConfig,
  onUpdateChartPoint,
  onAddChartPoint,
  onRemoveChartPoint,
  onUpdateTableCell,
  onAddTableRow,
}: WidgetGridProps) {
  return (
    <section className="widget-grid" id="dashboard-editor" aria-label="Dashboard widgets" tabIndex={-1}>
      <AnimatePresence mode="popLayout">
        {widgets.map((widget) => (
          <motion.div
            key={widget.id}
            layout
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.95 }}
            transition={{ duration: 0.18 }}
            style={{ display: 'contents' }}
          >
            <WidgetCard
              widget={widget}
              selected={selectedWidgetId === widget.id}
              pulsing={pulsingWidgetId === widget.id}
              onSelect={() => onSelect(widget.id)}
              onRemove={() => onRemove(widget.id)}
              onUpdateConfig={(key, value) => onUpdateConfig(widget.id, key, value)}
              onUpdateChartPoint={(pointId, patch) => onUpdateChartPoint(widget.id, pointId, patch)}
              onAddChartPoint={() => onAddChartPoint(widget.id)}
              onRemoveChartPoint={(pointId) => onRemoveChartPoint(widget.id, pointId)}
              onUpdateTableCell={(rowId, columnId, value) =>
                onUpdateTableCell(widget.id, rowId, columnId, value)
              }
              onAddTableRow={() => onAddTableRow(widget.id)}
            />
          </motion.div>
        ))}
      </AnimatePresence>

      {widgets.length === 0 && (
        <div className="empty-widgets">
          <LayoutGrid size={28} style={{ color: 'var(--accent)' }} />
          <div>
            <h3 style={{ margin: 0, fontSize: 16 }}>Your dashboard is ready for ideas</h3>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              Add an editable metric, chart, or table to start this workspace.
            </p>
          </div>
          <Button variant="primary" onClick={onOpenChooser}>
            <Plus size={15} />
            Choose a widget
          </Button>
        </div>
      )}
    </section>
  );
}
