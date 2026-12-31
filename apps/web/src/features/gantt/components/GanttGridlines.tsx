import { useMemo } from 'react';

import { buildRulerTicks, buildWeekTicks } from '../layout/ruler-ticks';

import { cn } from '@/lib/utils';

/**
 * The lines behind the bars: one a month, one a week while weeks are far enough apart, and the data
 * date. Drawn once for the whole chart, beneath the rows, from the same tick builders the ruler uses,
 * so a line and the date above it cannot disagree.
 *
 * `aria-hidden`: every date here is already text in the row's own cells.
 */
export function GanttGridlines({
  anchorIso,
  widthPx,
  pxPerDay,
  left,
  dataDateX,
}: {
  anchorIso: string;
  widthPx: number;
  pxPerDay: number;
  /** Where the chart begins, so x is in the frame the bars are drawn in. */
  left: number;
  dataDateX: number | null;
}): React.ReactElement {
  const months = useMemo(
    () => buildRulerTicks(anchorIso, widthPx, pxPerDay).filter((tick) => tick.major),
    [anchorIso, widthPx, pxPerDay],
  );
  const weeks = useMemo(
    () => buildWeekTicks(anchorIso, widthPx, pxPerDay),
    [anchorIso, widthPx, pxPerDay],
  );
  return (
    <div
      aria-hidden="true"
      data-testid="gantt-gridlines"
      className="pointer-events-none absolute inset-y-0"
      style={{ left, width: widthPx }}
    >
      {weeks.map((week) => (
        <span
          key={`w-${String(week.x)}`}
          className="border-canvas-grid-day absolute inset-y-0 border-l"
          style={{ left: week.x }}
        />
      ))}
      {months.map((month) => (
        <span
          key={`m-${String(month.x)}`}
          className={cn(
            'absolute inset-y-0 border-l',
            // Months the ruler does not name stay as quiet as weeks, or a long plan is all lines.
            month.label === '' ? 'border-canvas-grid-day' : 'border-canvas-grid-month',
          )}
          style={{ left: month.x }}
        />
      ))}
      {dataDateX === null ? null : (
        <span
          data-gantt-data-date-line
          className="border-primary absolute inset-y-0 border-l-2"
          style={{ left: dataDateX - 1 }}
        />
      )}
    </div>
  );
}
