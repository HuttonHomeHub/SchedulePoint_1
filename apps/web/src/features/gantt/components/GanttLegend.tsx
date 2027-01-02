import type { ActivitySummary } from '@repo/types';
import { TriangleAlert } from 'lucide-react';

import { constraintBadge } from '../layout/bar-annotations';

import { matchingConflictFlags } from '@/features/tsld/render/conflicts';
import { barDatesFor } from '@/lib/bar-dates';
import { cn } from '@/lib/utils';

/**
 * The key to the Gantt's own marks, which are not the diagram's: bars and diamonds where that has lines and
 * triangles, and blue for done. Only what this chart is drawing is listed.
 */
export function GanttLegend({
  activities,
  baseline,
  today,
  dataDate,
  daysOff,
  links,
}: {
  activities: readonly ActivitySummary[];
  baseline: boolean;
  /** Today, when its line is switched on. It is listed only where the chart reaches it. */
  today: string | null;
  dataDate: boolean;
  daysOff: boolean;
  links: boolean;
}): React.ReactElement {
  const some = (test: (a: ActivitySummary) => boolean): boolean => activities.some(test);
  const isStage = (a: ActivitySummary): boolean => a.type === 'WBS_SUMMARY';
  const isMilestone = (a: ActivitySummary): boolean => a.type.endsWith('MILESTONE');
  const isWork = (a: ActivitySummary): boolean => !isStage(a) && !isMilestone(a);
  const rows: { label: string; shown: boolean; mark: React.ReactElement }[] = [
    {
      label: 'To do',
      shown: some((a) => isWork(a) && !a.isCritical && a.percentComplete < 100),
      mark: <Bar className="bg-canvas-bar" />,
    },
    {
      label: 'To do, critical',
      shown: some((a) => isWork(a) && a.isCritical),
      mark: <Bar className="bg-destructive ring-foreground/60 ring-1 ring-inset" />,
    },
    {
      label: 'Done',
      shown: some((a) => isWork(a) && a.percentComplete > 0),
      mark: <Bar className="bg-canvas-bar-done" />,
    },
    { label: 'Stage', shown: some(isStage), mark: <Bar className="bg-secondary h-1.5" /> },
    {
      label: 'Milestone',
      shown: some((a) => isMilestone(a) && !a.isCritical),
      mark: <Diamond className="bg-foreground" />,
    },
    {
      label: 'Milestone, critical',
      shown: some((a) => isMilestone(a) && a.isCritical),
      mark: <Diamond className="bg-destructive" />,
    },
    {
      label: 'Float: how far it can slip',
      shown: some((a) => isWork(a) && (a.totalFloat ?? 0) > 0),
      mark: <span className="border-muted-foreground/60 h-1 w-5 border-t border-r border-dashed" />,
    },
    {
      label: 'Baseline',
      shown: baseline,
      mark: <span className="border-muted-foreground/60 bg-muted-foreground/40 h-1 w-5 border" />,
    },
    {
      label: 'Link, pointing at what follows',
      shown: links,
      mark: <span className="text-muted-foreground w-5 text-center leading-none">→</span>,
    },
    {
      label: 'Constrained',
      shown: some((a) => constraintBadge(a) !== null),
      mark: <span className="text-warning-text w-5 text-center leading-none">◆</span>,
    },
    {
      label: 'Conflict',
      shown: some((a) => matchingConflictFlags(a).length > 0),
      mark: <TriangleAlert className="text-warning-text size-3" />,
    },
    {
      label: 'Data date',
      shown: dataDate,
      mark: <span className="border-primary h-3 border-l-2" />,
    },
    {
      label: 'Today',
      shown:
        today !== null &&
        some((a) => (barDatesFor(a).start ?? today) <= today && a.earlyStart !== null) &&
        some((a) => (barDatesFor(a).finish ?? '') >= today),
      mark: <span className="border-destructive h-3 border-l border-dashed" />,
    },
    { label: 'Nobody works', shown: daysOff, mark: <span className="bg-muted h-3 w-5" /> },
  ];
  return (
    // Tailwind's reset removes the list's marker, and with it the role in Safari.
    // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above
    <ul
      role="list"
      aria-label="Legend"
      data-chrome="legend"
      className="text-muted-foreground flex flex-col items-start gap-1.5 text-xs"
    >
      {rows
        .filter((row) => row.shown)
        .map((row) => (
          <li key={row.label} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="inline-flex h-3 w-5 items-center justify-center">
              {row.mark}
            </span>
            {row.label}
          </li>
        ))}
    </ul>
  );
}

function Bar({ className }: { className: string }): React.ReactElement {
  return <span className={cn('h-3 w-5 rounded-xs', className)} />;
}

function Diamond({ className }: { className: string }): React.ReactElement {
  return <span className={cn('size-2.5 rotate-45', className)} />;
}
