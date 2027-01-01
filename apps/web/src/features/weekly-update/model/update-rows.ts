import type { ActivitySummary } from '@repo/types';

import {
  remainingWriteFields,
  seedRemainingText,
  REMAINING_NEEDS_WHOLE_DAYS,
  type RemainingWrite,
} from '@/features/activities/model/remaining-field';
import { barDatesFor } from '@/lib/bar-dates';
import { checkDurationText, DURATION_PARSE_MESSAGE } from '@/lib/duration-text';
import { formatCalendarDate } from '@/lib/format-date';

/** The rules of the weekly update sheet (`docs/specs/weekly-progress-sheet/`), with no screen in them. */

/** What a row's four fields hold, as typed. Dates are `YYYY-MM-DD` or empty. */
export interface RowValues {
  start: string;
  done: string;
  left: string;
  finish: string;
}
export type RowField = keyof RowValues;

/** A row somebody has touched. */
export interface RowDraft {
  /** The row's version when it was first touched: a report is never saved over a change nobody saw. */
  version: number;
  values: RowValues;
  /** The fields the sheet filled in, so it takes back only its own and never what a person typed. */
  auto: readonly RowField[];
}
export type Drafts = Readonly<Record<string, RowDraft>>;

export interface RowContext {
  /** The day being reported up to. */
  upTo: string;
  hoursPerDay: number | undefined;
}

export type UpdateFilter = 'due' | 'unfinished';
export interface UpdateGroup {
  key: 'underWay' | 'due' | 'later';
  rows: ActivitySummary[];
}

/** Their dates come from other work, so there is nothing to report on them. */
const DERIVED_TYPES = new Set(['WBS_SUMMARY', 'LEVEL_OF_EFFORT', 'HAMMOCK']);

export function isMilestone(activity: Pick<ActivitySummary, 'type'>): boolean {
  return activity.type === 'START_MILESTONE' || activity.type === 'FINISH_MILESTONE';
}

/** Where the plan has an activity now: the dates its bar is drawn at. */
function plannedDates(activity: ActivitySummary): { start: string | null; finish: string | null } {
  return barDatesFor(activity, 'visual');
}

const earlier = (a: string, b: string): string => (a < b ? a : b);

/** The sheet's rows in their groups, earliest first. Empty groups are left out. */
export function updateGroups(
  activities: readonly ActivitySummary[],
  options: { upTo: string; filter: UpdateFilter; search: string },
): UpdateGroup[] {
  const needle = options.search.trim().toLowerCase();
  const groups: Record<UpdateGroup['key'], ActivitySummary[]> = {
    underWay: [],
    due: [],
    later: [],
  };
  for (const activity of activities) {
    if (DERIVED_TYPES.has(activity.type) || activity.status === 'COMPLETE') continue;
    if (
      needle !== '' &&
      !activity.name.toLowerCase().includes(needle) &&
      !(activity.code ?? '').toLowerCase().includes(needle)
    ) {
      continue;
    }
    const { start } = plannedDates(activity);
    if (activity.status === 'IN_PROGRESS') groups.underWay.push(activity);
    else if (start !== null && start <= options.upTo) groups.due.push(activity);
    else if (options.filter === 'unfinished') groups.later.push(activity);
  }
  const order = (a: ActivitySummary, b: ActivitySummary): number =>
    (plannedDates(a).start ?? '9999').localeCompare(plannedDates(b).start ?? '9999') ||
    (a.code ?? '').localeCompare(b.code ?? '') ||
    a.name.localeCompare(b.name);
  return (['underWay', 'due', 'later'] as const)
    .map((key) => ({ key, rows: groups[key].sort(order) }))
    .filter((group) => group.rows.length > 0);
}

/** What the plan holds for a row, as its fields show it. */
export function storedValues(
  activity: ActivitySummary,
  hoursPerDay: number | undefined,
): RowValues {
  return {
    start: activity.actualStart ?? '',
    done: String(activity.percentComplete),
    left: seedRemainingText(activity, hoursPerDay),
    finish: activity.actualFinish ?? '',
  };
}

export function isChanged(
  activity: ActivitySummary,
  values: RowValues,
  hoursPerDay: number | undefined,
): boolean {
  const stored = storedValues(activity, hoursPerDay);
  return (Object.keys(stored) as RowField[]).some((key) => stored[key] !== values[key].trim());
}

/** One field typed, and what follows from it. */
export function editRow(
  activity: ActivitySummary,
  draft: RowDraft | undefined,
  field: RowField,
  text: string,
  context: RowContext,
): RowDraft {
  const stored = storedValues(activity, context.hoursPerDay);
  const planned = plannedDates(activity);
  const values = { ...(draft?.values ?? stored), [field]: text };
  const auto = new Set(draft?.auto ?? []);
  auto.delete(field);
  const fill = (key: RowField, value: string): void => {
    values[key] = value;
    auto.add(key);
  };
  const takeBack = (key: RowField, value: string): void => {
    if (!auto.has(key)) return;
    values[key] = value;
    auto.delete(key);
  };
  const startBy = (latest: string): string =>
    planned.start === null ? latest : earlier(planned.start, latest);

  if (field === 'finish') {
    if (text === '') {
      takeBack('done', stored.done);
      takeBack('start', stored.start);
      takeBack('left', stored.left);
    } else {
      if (values.start === '') fill('start', isMilestone(activity) ? text : startBy(text));
      else if (isMilestone(activity) && auto.has('start')) values.start = text;
      if (values.done !== '100') fill('done', '100');
      if (values.left !== '') fill('left', '');
    }
  }
  if (field === 'done') {
    const done = Number(text);
    // A remaining duration stated for the old percentage would quietly outrank the new one.
    if (values.left !== '') fill('left', '');
    if (done > 0 && values.start === '') fill('start', startBy(context.upTo));
    if (done === 0) takeBack('start', stored.start);
    if (done === 100 && values.finish === '') {
      const due = planned.finish === null ? context.upTo : earlier(planned.finish, context.upTo);
      fill('finish', due < values.start ? values.start : due);
    }
    if (done !== 100) takeBack('finish', stored.finish);
  }
  // "Left" counts only once work has started, so stating it says that it has.
  if (field === 'left' && text.trim() !== '' && values.start === '') {
    fill('start', startBy(context.upTo));
  }
  return { version: draft?.version ?? activity.version, values, auto: [...auto] };
}

/** Days from one calendar day to another. */
function dayCount(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}

/**
 * Report a row exactly as the plan has it: finished if it was due to finish by then, otherwise part
 * done by the share of its working days gone. `isWorking` takes a calendar day. Null when the plan has
 * no dates for it, or has it starting later.
 */
export function asPlanned(
  activity: ActivitySummary,
  context: RowContext,
  isWorking: (day: string) => boolean,
): RowDraft | null {
  const planned = plannedDates(activity);
  const start = activity.actualStart ?? planned.start;
  if (start === null || planned.finish === null || start > context.upTo) return null;
  const draft = { version: activity.version, auto: [] };
  if (planned.finish <= context.upTo) {
    const finish = planned.finish < start ? start : planned.finish;
    return { ...draft, values: { start, done: '100', left: '', finish } };
  }
  let gone = 0;
  let total = 0;
  for (let i = 0; i <= dayCount(start, planned.finish); i += 1) {
    const day = new Date(Date.parse(start) + i * 86_400_000).toISOString().slice(0, 10);
    if (!isWorking(day)) continue;
    total += 1;
    if (day < context.upTo) gone += 1;
  }
  const share = total === 0 || gone === 0 ? 0 : Math.min(99, Math.round((gone / total) * 100));
  const done = Math.max(share, activity.percentComplete);
  return { ...draft, values: { start, done: String(done), left: '', finish: '' } };
}

export interface RowProblem {
  /** The field to put right, or null when it is the whole row. */
  field: RowField | null;
  message: string;
}

/** What is wrong with a row, or null. */
export function rowProblem(
  activity: ActivitySummary,
  draft: RowDraft,
  context: RowContext,
): RowProblem | null {
  const at = (field: RowField | null, message: string): RowProblem => ({ field, message });
  const { start, done, left, finish } = draft.values;
  if (activity.version !== draft.version) {
    return at(null, 'Somebody else changed this activity. Undo to see it as it is now.');
  }
  const late = `is after ${formatCalendarDate(context.upTo)}, the day you are reporting up to.`;
  if (start > context.upTo) return at('start', `The start ${late}`);
  if (finish > context.upTo) return at('finish', `The finish ${late}`);
  if (finish !== '' && start === '') return at('start', 'Enter when it started.');
  if (finish !== '' && finish < start) return at('finish', 'The finish is before the start.');
  if (!/^\d{1,3}$/.test(done.trim()) || Number(done) > 100) {
    return at('done', 'Enter a whole percentage from 0 to 100.');
  }
  if (finish !== '' && Number(done) < 100) {
    return at('done', 'It has a finish, so it is 100% done. Clear the finish or enter 100.');
  }
  if (left.trim() !== '') {
    const reason = checkDurationText(left);
    if (reason !== null) return at('left', DURATION_PARSE_MESSAGE[reason]);
    if (remainingWriteFields(left, context.hoursPerDay) === null)
      return at('left', REMAINING_NEEDS_WHOLE_DAYS);
  }
  return null;
}

export type ProgressReport = {
  id: string;
  version: number;
  percentComplete: number;
  actualStart: string | null;
  actualFinish: string | null;
} & RemainingWrite;

/** A row as the server takes it. Call it only for a row {@link rowProblem} passes. */
export function toReport(
  activity: ActivitySummary,
  draft: RowDraft,
  hoursPerDay: number | undefined,
): ProgressReport {
  const { start, done, left, finish } = draft.values;
  return {
    id: activity.id,
    version: draft.version,
    percentComplete: Number(done),
    actualStart: start === '' ? null : start,
    actualFinish: finish === '' ? null : finish,
    ...(remainingWriteFields(left, hoursPerDay) ?? { remainingDurationMinutes: null }),
  };
}
