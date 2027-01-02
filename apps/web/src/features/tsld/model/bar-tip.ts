import { ACTIVITY_TYPE_LABELS, type ActivitySummary } from '@repo/types';

import type { BarTipContent } from '../components/BarTip';

import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { formatCalendarDate } from '@/lib/format-date';
import { spokenWorkingTime, statedDuration } from '@/lib/stated-duration';

const days = (n: number): string => `${String(n)} ${Math.abs(n) === 1 ? 'day' : 'days'}`;

/** What the label beside a bar says: its code, kind and length, its dates as drawn, and how it stands. */
export function barTipFor(activity: ActivitySummary, source: BarDateSource): BarTipContent {
  const stated = statedDuration(activity);
  const { start, finish } = barDatesFor(activity, source);
  const what = [
    activity.code,
    activity.type === 'TASK' ? null : ACTIVITY_TYPE_LABELS[activity.type],
    stated === null ? null : spokenWorkingTime(stated),
  ].filter((part) => part !== null && part !== '');
  const standing: string[] = [];
  if (activity.percentComplete === 100) standing.push('Finished');
  else {
    if (activity.isCritical) standing.push('Critical');
    else if (activity.isNearCritical) standing.push('Near-critical');
    // A summary's float is 0 by convention (ADR-0197), and a guest is never sent the figure.
    if (activity.remainingFloat !== null && activity.type !== 'WBS_SUMMARY')
      standing.push(`${days(activity.remainingFloat)} float left`);
    if (activity.percentComplete > 0) standing.push(`${String(activity.percentComplete)}% done`);
  }
  return {
    name: activity.name,
    lines: [
      what.join(' · '),
      start === null
        ? 'Not yet scheduled'
        : finish === null || finish === start
          ? formatCalendarDate(start)
          : `${formatCalendarDate(start)} to ${formatCalendarDate(finish)}`,
      standing.join(' · '),
    ].filter((line) => line !== ''),
  };
}
