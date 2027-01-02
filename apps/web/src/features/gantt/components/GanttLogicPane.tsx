import type { ActivitySummary, DependencySummary } from '@repo/types';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { useId, useMemo } from 'react';

import { logicRows, type LogicRow } from '../model/logic-rows';
import { whyItSitsHere } from '../model/why-here';

import { layoutSize, pointInLayout } from '@/components/layout/workspace/workspace-scale';
import { Button } from '@/components/ui/button';
import { PanelResizer } from '@/components/ui/panel-resizer';
import { Surface } from '@/components/ui/surface';
import { useResizablePanelPrefs } from '@/components/ui/use-resizable-panel-prefs';
import type { BarDateSource } from '@/lib/bar-dates';
import { cn } from '@/lib/utils';

export const GANTT_LOGIC_PANE_STORAGE_KEY = 'schedulepoint:gantt-logic-pane';
const MIN_HEIGHT = 120;
const MAX_HEIGHT = 480;
const DEFAULT_HEIGHT = 210;
/** What the chart keeps whatever the pane asks for: its 350 px floor (ADR-0092) and the gap between them. */
const CHART_KEEPS = 358;

const CELL = 'px-2 py-1 whitespace-nowrap';
const HEADING = 'text-muted-foreground px-2 py-1 text-left whitespace-nowrap';
/** What the eye should find first: the question, the two headings, and the links that drive. */
const STRONG = 'font-semibold';

export interface GanttLogicPaneProps {
  activity: ActivitySummary | undefined;
  activities: readonly ActivitySummary[];
  dependencies: readonly DependencySummary[];
  source: BarDateSource | undefined;
  dataDate: string | null;
  isWorkingDay: ((dayOffset: number) => boolean) | null;
  lagText: (dependency: DependencySummary) => string;
  /** Select an activity and bring its row into view. */
  onGoTo: (activityId: string) => void;
  /** Open the activity's editor on its links. */
  onOpenEditor: (activity: ActivitySummary) => void;
  canEdit: boolean;
}

/**
 * **The logic of the selected activity, docked under the chart**: why it sits where it does, what it
 * waits for and what waits for it, without covering the plan it is about.
 *
 * It reads and navigates. Changing a link stays in the one editor that already does it, a press away.
 */
export function GanttLogicPane({
  activity,
  activities,
  dependencies,
  source,
  dataDate,
  isWorkingDay,
  lagText,
  onGoTo,
  onOpenEditor,
  canEdit,
}: GanttLogicPaneProps): React.ReactElement {
  const prefs = useResizablePanelPrefs({
    storageKey: GANTT_LOGIC_PANE_STORAGE_KEY,
    min: MIN_HEIGHT,
    max: MAX_HEIGHT,
    defaultSize: DEFAULT_HEIGHT,
    persist: 'on-change',
  });
  const bodyId = useId();
  // With nothing selected there is one sentence to say, and it does not need a third of a laptop's chart.
  const open = !prefs.collapsed && activity !== undefined;
  const facts = useMemo(() => {
    if (activity === undefined || !open) return null;
    return {
      rows: logicRows({
        activityId: activity.id,
        activities,
        dependencies,
        source,
        dataDate,
        isWorkingDay,
        lagText,
      }),
      why: whyItSitsHere({
        activity,
        predecessors: dependencies.filter((d) => d.successor.id === activity.id),
        source,
        lagText,
      }),
    };
  }, [activity, open, activities, dependencies, source, dataDate, isWorkingDay, lagText]);

  return (
    <Surface
      tone="panel"
      as="section"
      aria-label="Logic of the selected activity"
      data-gantt-logic-pane
      // On a short window the chart needs all the room, so the pane steps aside. `Logic` on the bar at
      // the foot still opens the same links.
      className="border-border ws-short:hidden flex min-h-9 shrink-0 flex-col overflow-hidden border-t"
      style={
        open
          ? { height: prefs.size, maxHeight: `calc(100% - ${String(CHART_KEEPS)}px)` }
          : undefined
      }
    >
      {open ? (
        <PanelResizer
          orientation="horizontal"
          size={prefs.size}
          min={MIN_HEIGHT}
          max={MAX_HEIGHT}
          label="Logic pane height"
          sizeLabel="Logic pane height"
          onReset={prefs.resetSize}
          onResize={prefs.setSize}
          pointerToSize={(event) => {
            const pane = event.currentTarget.closest<HTMLElement>('[data-gantt-logic-pane]');
            return pane === null
              ? prefs.size
              : layoutSize(pane).height - pointInLayout(event, pane).y;
          }}
          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
        />
      ) : null}
      <div className="bg-muted border-border flex min-h-9 shrink-0 items-center gap-2 border-b px-2">
        {activity === undefined ? (
          <span className="px-2 text-sm">Logic</span>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-controls={open ? bodyId : undefined}
            // Not "Logic" alone: the bar at the foot of the plan has a button of that name.
            aria-label="Logic pane"
            onClick={open ? prefs.collapse : prefs.expand}
          >
            {open ? (
              <ChevronDown aria-hidden="true" className="size-4" />
            ) : (
              <ChevronUp aria-hidden="true" className="size-4" />
            )}
            Logic
          </Button>
        )}
        {activity === undefined ? (
          <p className="text-muted-foreground min-w-0 flex-1 truncate text-sm">
            Select an activity to see what drives it and what it drives.
          </p>
        ) : (
          <>
            <p className="min-w-0 flex-1 truncate text-sm">
              {activity.code === null ? null : (
                <span className="text-muted-foreground">{activity.code} </span>
              )}
              {activity.name}
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => onOpenEditor(activity)}
            >
              {canEdit ? 'Edit links…' : 'Open details…'}
            </Button>
          </>
        )}
      </div>
      {open ? (
        <div id={bodyId} className="min-h-0 flex-1 overflow-auto">
          {facts === null ? null : (
            <>
              <p className="border-border border-b px-3 py-2 text-sm" data-why-here>
                <span className={STRONG}>Why it sits here </span>
                {facts.why.map((part, i) =>
                  typeof part === 'string' ? (
                    <span key={i}>{part}</span>
                  ) : (
                    <GoTo key={i} id={part.activityId} name={part.name} onGoTo={onGoTo} />
                  ),
                )}
              </p>
              <div className="grid grid-cols-2">
                <LinkTable
                  title="Predecessors"
                  empty="Nothing comes before this activity."
                  dateHeading="Finish"
                  rows={facts.rows.predecessors}
                  onGoTo={onGoTo}
                />
                <LinkTable
                  title="Successors"
                  empty="Nothing follows this activity."
                  dateHeading="Start"
                  rows={facts.rows.successors}
                  onGoTo={onGoTo}
                  className="border-border border-l"
                />
              </div>
            </>
          )}
        </div>
      ) : null}
    </Surface>
  );
}

function GoTo({
  id,
  name,
  onGoTo,
}: {
  id: string;
  name: string;
  onGoTo: (activityId: string) => void;
}): React.ReactElement {
  return (
    <button
      type="button"
      aria-label={`Go to ${name}`}
      onClick={() => onGoTo(id)}
      className="text-info-text focus-visible:ring-ring min-h-6 rounded-sm text-left underline underline-offset-2 focus-visible:ring-2 focus-visible:outline-none pointer-coarse:min-h-(--control-h)"
    >
      {name}
    </button>
  );
}

function LinkTable({
  title,
  empty,
  dateHeading,
  rows,
  onGoTo,
  className,
}: {
  title: string;
  empty: string;
  /** The end of the other activity that meets this one. */
  dateHeading: 'Start' | 'Finish';
  rows: readonly LogicRow[];
  onGoTo: (activityId: string) => void;
  className?: string;
}): React.ReactElement {
  const headingId = useId();
  return (
    <div className={cn('min-w-0 overflow-x-auto', className)}>
      <h3 id={headingId} className={cn('px-3 pt-2 pb-1 text-sm', STRONG)}>
        {title} <span className="text-muted-foreground tabular-nums">{rows.length}</span>
      </h3>
      {rows.length === 0 ? (
        <p className="text-muted-foreground px-3 pb-2 text-sm">{empty}</p>
      ) : (
        <table aria-labelledby={headingId} className="w-full text-xs">
          <thead className="border-border border-y">
            <tr>
              {['Code', 'Activity', 'Type', 'Lag', 'Driving', 'Gap', dateHeading].map((heading) => (
                <th key={heading} scope="col" className={HEADING}>
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-border border-b">
                <td className={cn(CELL, 'text-muted-foreground')}>{row.code ?? '—'}</td>
                <td className="w-full max-w-0 min-w-32 truncate px-2 py-1">
                  <GoTo id={row.activityId} name={row.name} onGoTo={onGoTo} />
                </td>
                <td className={CELL}>{row.type}</td>
                <td className={cn(CELL, 'tabular-nums')}>{row.lag}</td>
                <td
                  className={cn(
                    CELL,
                    row.driving
                      ? [STRONG, row.critical && 'text-destructive-text']
                      : 'text-muted-foreground',
                  )}
                >
                  {row.driving ? 'Yes' : 'No'}
                </td>
                <td className={cn(CELL, 'tabular-nums')}>{row.gap ?? '—'}</td>
                <td className={cn(CELL, 'tabular-nums')}>
                  {dateHeading === 'Start' ? row.start : row.finish}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
