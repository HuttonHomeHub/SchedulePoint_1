import type { ActivitySummary } from '@repo/types';

import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';

/**
 * Siblings in a programme: by start, then finish, then code. The list arrives in the order its rows were
 * created, which after an import is no order at all. An activity with no dates yet goes last.
 */
export function compareInProgramme(
  a: ActivitySummary,
  b: ActivitySummary,
  source: BarDateSource = 'visual',
): number {
  const [x, y] = [barDatesFor(a, source), barDatesFor(b, source)];
  return (
    compareText(x.start ?? '9999', y.start ?? '9999') ||
    compareText(x.finish ?? '9999', y.finish ?? '9999') ||
    compareText(a.code ?? '', b.code ?? '') ||
    compareText(a.id, b.id)
  );
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Programme order: each WBS summary followed by what it holds, siblings by {@link compareInProgramme}. */
export function inProgrammeOrder(
  activities: readonly ActivitySummary[],
  source: BarDateSource = 'visual',
): ActivitySummary[] {
  const ids = new Set(activities.map((a) => a.id));
  const childrenOf = new Map<string | null, ActivitySummary[]>();
  for (const activity of activities) {
    const parent =
      activity.parentId !== null && ids.has(activity.parentId) ? activity.parentId : null;
    const list = childrenOf.get(parent);
    if (list === undefined) childrenOf.set(parent, [activity]);
    else list.push(activity);
  }
  const ordered: ActivitySummary[] = [];
  const visit = (parent: string | null): void => {
    const siblings = childrenOf.get(parent);
    if (siblings === undefined) return;
    for (const activity of [...siblings].sort((a, b) => compareInProgramme(a, b, source))) {
      ordered.push(activity);
      visit(activity.id);
    }
  };
  visit(null);
  return ordered;
}
