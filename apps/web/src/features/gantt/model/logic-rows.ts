import type { ActivitySummary, DependencySummary, DependencyType } from '@repo/types';

import { formatLinkGap, slackByDependencyId } from '@/features/tsld/render/link-gap';
import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { formatCalendarDate } from '@/lib/format-date';

/** One link as the pane lists it: the activity at its other end, and what the link does. */
export interface LogicRow {
  id: string;
  activityId: string;
  code: string | null;
  name: string;
  type: DependencyType;
  lag: string;
  driving: boolean;
  critical: boolean;
  /** How long the link waits, in the words the diagram uses. Null when it cannot be measured. */
  gap: string | null;
  start: string;
  finish: string;
}

const date = (iso: string | null): string => (iso === null ? '—' : formatCalendarDate(iso));

/**
 * The selected activity's links in both directions, driving links first and then by date, so the top
 * row answers "what is holding it" and "what does it hold".
 *
 * The gap is the diagram's own measure (`slackByDependencyId`), not a second one: a link that says 4d
 * there says 4d here.
 */
export function logicRows(input: {
  activityId: string;
  activities: readonly ActivitySummary[];
  dependencies: readonly DependencySummary[];
  source: BarDateSource | undefined;
  dataDate: string | null;
  isWorkingDay: ((dayOffset: number) => boolean) | null;
  lagText: (dependency: DependencySummary) => string;
}): { predecessors: LogicRow[]; successors: LogicRow[] } {
  const { activityId, activities, dependencies, source, dataDate, isWorkingDay, lagText } = input;
  const byId = new Map(activities.map((a) => [a.id, a]));
  const own = dependencies.filter(
    (d) => d.predecessor.id === activityId || d.successor.id === activityId,
  );
  const gaps =
    dataDate === null
      ? null
      : slackByDependencyId({
          dataDate,
          activities: [...new Set(own.flatMap((d) => [d.predecessor.id, d.successor.id]))].flatMap(
            (id) => {
              const a = byId.get(id);
              if (a === undefined) return [];
              const { start, finish } = barDatesFor(a, source);
              return [{ id, type: a.type, drawnStart: start, drawnFinish: finish }];
            },
          ),
          dependencies: own,
          isWorkingDay,
        });
  const rowsFor = (end: 'predecessor' | 'successor'): LogicRow[] =>
    own
      .filter((d) => d[end].id !== activityId)
      .map((d) => {
        const other = byId.get(d[end].id);
        const dates =
          other === undefined ? { start: null, finish: null } : barDatesFor(other, source);
        const gap = gaps?.get(d.id);
        return {
          sortKey: `${d.isDriving ? '0' : '1'}${dates.start ?? '9999'}`,
          row: {
            id: d.id,
            activityId: d[end].id,
            code: d[end].code,
            name: d[end].name,
            type: d.type,
            lag: lagText(d),
            driving: d.isDriving,
            critical: other?.isCritical ?? false,
            gap: gap === undefined ? null : formatLinkGap(gap),
            start: date(dates.start),
            finish: date(dates.finish),
          },
        };
      })
      .sort((a, b) => a.sortKey.localeCompare(b.sortKey))
      .map(({ row }) => row);
  return { predecessors: rowsFor('predecessor'), successors: rowsFor('successor') };
}
