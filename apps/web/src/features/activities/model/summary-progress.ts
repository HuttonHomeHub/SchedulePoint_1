import type { ActivityStatus, ActivitySummary } from '@repo/types';

/** The types whose work a summary adds up. A milestone has no length and a level of effort no work. */
const MEASURED: ReadonlySet<ActivitySummary['type']> = new Set(['TASK', 'RESOURCE_DEPENDENT']);

interface Tally {
  work: number;
  done: number;
  total: number;
  started: number;
  finished: number;
}

/**
 * Give every WBS summary the progress of what is inside it.
 *
 * Nobody reports progress on a summary, so its own fields always read "Not started", even over finished
 * work. Its percentage is its tasks' percentages weighted by their durations; its status is Complete when
 * everything in it is, and In progress once anything has started. Worked out here from the whole plan,
 * which every screen already loads, so nothing is stored and it can never be out of date.
 *
 * Returns the same array when the plan has no summaries, and the same row objects for everything else.
 */
export function withSummaryProgress(activities: ActivitySummary[]): ActivitySummary[] {
  const childrenOf = new Map<string, ActivitySummary[]>();
  for (const activity of activities) {
    if (activity.parentId === null) continue;
    const list = childrenOf.get(activity.parentId);
    if (list === undefined) childrenOf.set(activity.parentId, [activity]);
    else list.push(activity);
  }
  if (!activities.some((a) => a.type === 'WBS_SUMMARY')) return activities;

  const tallies = new Map<string, Tally>();
  const tallyOf = (summaryId: string, path: ReadonlySet<string>): Tally => {
    const known = tallies.get(summaryId);
    if (known !== undefined) return known;
    const tally: Tally = { work: 0, done: 0, total: 0, started: 0, finished: 0 };
    for (const child of childrenOf.get(summaryId) ?? []) {
      if (child.type === 'WBS_SUMMARY') {
        // The server refuses a parent loop; a half-loaded list must still not hang the page.
        if (path.has(child.id)) continue;
        const inner = tallyOf(child.id, new Set([...path, child.id]));
        for (const key of Object.keys(tally) as (keyof Tally)[]) tally[key] += inner[key];
        continue;
      }
      tally.total += 1;
      if (child.status !== 'NOT_STARTED') tally.started += 1;
      if (child.status === 'COMPLETE') tally.finished += 1;
      if (!MEASURED.has(child.type)) continue;
      tally.work += child.durationMinutes;
      // A finish completes an activity whatever its percentage was left at.
      tally.done +=
        child.durationMinutes * (child.status === 'COMPLETE' ? 1 : child.percentComplete / 100);
    }
    tallies.set(summaryId, tally);
    return tally;
  };

  return activities.map((activity) => {
    if (activity.type !== 'WBS_SUMMARY') return activity;
    const { work, done, total, started, finished } = tallyOf(activity.id, new Set([activity.id]));
    const status: ActivityStatus =
      total > 0 && finished === total ? 'COMPLETE' : started > 0 ? 'IN_PROGRESS' : 'NOT_STARTED';
    // Rounding must not claim 100% while something is still to do.
    const percentComplete =
      status === 'COMPLETE' ? 100 : work === 0 ? 0 : Math.min(99, Math.round((done / work) * 100));
    return activity.percentComplete === percentComplete && activity.status === status
      ? activity
      : { ...activity, percentComplete, status };
  });
}
