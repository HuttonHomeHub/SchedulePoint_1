import type { ActivitySummary, DependencySummary, DependencyType } from '@repo/types';

import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { formatConstraint } from '@/lib/constraint-format';
import { formatCalendarDate } from '@/lib/format-date';

/** A run of the sentence: plain words, or an activity the reader can go to. */
export type WhyPart = string | { activityId: string; name: string };

const TYPE_WORDS: Record<DependencyType, string> = {
  FS: 'finish to start',
  SS: 'start to start',
  FF: 'finish to finish',
  SF: 'start to finish',
};

/**
 * **Why an activity sits where it does**, in one sentence built from what the engine already stored.
 *
 * It states a reason only where a field says so, in the order that settles the question: work that has
 * started is where it happened; a span takes its dates from what it spans; a hand placement outranks
 * the logic it waits behind; then the links the engine marked as driving, another plan's link, and a
 * date constraint. Where none of those holds it says that nothing is, rather than guessing at one.
 */
export function whyItSitsHere(input: {
  activity: ActivitySummary;
  /** The links into this activity. */
  predecessors: readonly DependencySummary[];
  source: BarDateSource | undefined;
  lagText: (dependency: DependencySummary) => string;
}): WhyPart[] {
  const { activity, predecessors, source, lagText } = input;
  const { start } = barDatesFor(activity, source);
  if (activity.actualFinish !== null) {
    return [`It finished on ${formatCalendarDate(activity.actualFinish)}, so its dates are fixed.`];
  }
  if (activity.actualStart !== null) {
    return [`It started on ${formatCalendarDate(activity.actualStart)}, so its start is fixed.`];
  }
  if (start === null) return ['It has no dates yet. Recalculate the schedule to place it.'];
  if (activity.type === 'WBS_SUMMARY') return ['Its dates come from the activities inside it.'];
  if (activity.type === 'LEVEL_OF_EFFORT' || activity.type === 'HAMMOCK') {
    return ['Its dates come from the activities it spans.'];
  }
  if (
    activity.visualStart !== null &&
    activity.earlyStart !== null &&
    start > activity.earlyStart
  ) {
    return [
      `It was placed here by hand. Its logic would allow ${formatCalendarDate(activity.earlyStart)}.`,
    ];
  }
  if (
    activity.visualStart !== null &&
    activity.earlyStart !== null &&
    start < activity.earlyStart
  ) {
    return [
      `It was placed here by hand, before its logic allows. Its logic would allow ${formatCalendarDate(activity.earlyStart)}.`,
    ];
  }
  const driving = predecessors.filter((link) => link.isDriving);
  if (driving.length > 0) {
    const parts: WhyPart[] = [];
    driving.forEach((link, i) => {
      if (i > 0) parts.push(i === driving.length - 1 ? ' and ' : ', ');
      parts.push({ activityId: link.predecessor.id, name: link.predecessor.name });
      const lag = link.lagMinutes === 0 ? '' : `, ${lagText(link)}`;
      parts.push(` (${TYPE_WORDS[link.type]}${lag})`);
    });
    parts.push(driving.length === 1 ? ' is driving it.' : ' are driving it.');
    return parts;
  }
  if (activity.externalDriven) return ['A date from another plan is driving it.'];
  const constraint = formatConstraint(activity);
  // Only while it sits on the date: a constraint it has already cleared is not what holds it.
  if (constraint !== null && activity.constraintDate === start) {
    return [`A constraint is holding it: ${constraint.full}.`];
  }
  return [
    predecessors.length === 0
      ? 'It has no predecessor, so nothing has to happen before it.'
      : 'None of its predecessors is driving it. It starts as early as its calendar allows.',
  ];
}
