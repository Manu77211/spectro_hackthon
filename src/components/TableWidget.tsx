import { Plus } from 'lucide-react';
import type { TableRow, WidgetState } from '../model/schema';
import { Button } from './ui/Button';
import { TextField } from './ui/TextField';

interface TableWidgetProps {
  widget: WidgetState;
  onUpdateConfig: (key: string, value: string | number | boolean) => void;
  onUpdateTableCell: (rowId: string, columnId: string, value: string) => void;
  onAddTableRow: () => void;
}

export function TableWidget({
  widget,
  onUpdateConfig,
  onUpdateTableCell,
  onAddTableRow,
}: TableWidgetProps) {
  const label = String(widget.config.label ?? 'Untitled table');
  const columns = widget.data.tableColumns ?? [];
  const rows = widget.data.tableRows ?? [];

  return (
    <>
      <div
        style={{
          display: 'flex',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ flex: 1, minWidth: 200, maxWidth: 320 }}>
          <TextField
            label="Table title"
            aria-label="Table title"
            value={label}
            maxLength={60}
            required
            onChange={(val) => onUpdateConfig('label', val)}
          />
        </div>
        <Button variant="secondary" size="sm" onClick={onAddTableRow} disabled={rows.length >= 50}>
          <Plus size={14} />
          Add row
        </Button>
      </div>

      <div className="data-table-scroll" onClick={(e) => e.stopPropagation()}>
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((column) => (
                <th key={column.id}>{column.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row: TableRow) => (
              <tr key={row.id}>
                {columns.map((column) => {
                  const rowName = row.cells[columns[0]?.id] ?? 'Row';
                  return (
                    <td key={column.id}>
                      <TextField
                        label={`${rowName} ${column.label}`}
                        hideLabel
                        value={row.cells[column.id] ?? ''}
                        maxLength={120}
                        onChange={(val) => onUpdateTableCell(row.id, column.id, val)}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
