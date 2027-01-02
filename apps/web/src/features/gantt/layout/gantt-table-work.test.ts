import type { ActivitySummary } from '@repo/types';
import { describe, expect, it } from 'vitest';

import {
  MAX_COLLAPSED_IN_URL,
  parseCollapsed,
  serialiseCollapsed,
} from '../model/gantt-view-state';

import { daysOffRuns } from './bar-geometry';
import { NAME_COLUMN_MIN_WIDTH, openingNameWidth, WIDE_NAME_WIDTH } from './column-widths';
import { landedSpan } from './drag-day';
import { GANTT_COLUMNS } from './grid-columns';
import { linkRoute } from './link-paths';
import { buildRows, DEFAULT_GANTT_SORT, rowId } from './row-model';

/** The pure rules behind app review area 5. 4 January 2027 is a Monday. */
const weekdays = (day: number): boolean => ((day % 7) + 7) % 7 < 5;

describe('where a dragged bar lands', () => {
  const land = (startIso: string, durationDays: number) =>
    landedSpan({
      plannedStartIso: '2027-01-04',
      startIso,
      durationDays,
      isWorkingDay: weekdays,
    });

  it('starts on the first working day and covers its working days', () => {
    expect(land('2027-01-09', 3)).toEqual({ startIso: '2027-01-11', finishIso: '2027-01-13' });
    expect(land('2027-01-07', 3)).toEqual({ startIso: '2027-01-07', finishIso: '2027-01-11' });
  });

  it('puts a milestone on one day, and counts every day with no calendar', () => {
    expect(land('2027-01-09', 0).startIso).toBe('2027-01-11');
    expect(
      landedSpan({
        plannedStartIso: '2027-01-04',
        startIso: '2027-01-09',
        durationDays: 3,
        isWorkingDay: null,
      }),
    ).toEqual({ startIso: '2027-01-09', finishIso: '2027-01-11' });
  });

  it('gives an answer on a calendar that works no day', () => {
    expect(
      landedSpan({
        plannedStartIso: '2027-01-04',
        startIso: '2027-01-09',
        durationDays: 2,
        isWorkingDay: () => false,
      }),
    ).toEqual({ startIso: '2027-01-09', finishIso: '2027-01-10' });
  });
});

describe('the line for a link', () => {
  const from = { left: 0, right: 50, y: 14 };
  const to = { left: 100, right: 150, y: 42 };

  it('leaves and arrives at the ends its type names', () => {
    expect(linkRoute('FS', from, to)).toBe('M 50 14 H 93 V 42 H 100');
    expect(linkRoute('SS', from, to)).toBe('M 0 14 H -7 V 42 H 100');
    expect(linkRoute('FF', from, to)).toBe('M 50 14 H 157 V 42 H 150');
    expect(linkRoute('SF', from, to)).toMatch(/^M 0 14 H -7 .* H 150$/);
  });

  it('drops onto work that follows straight on, from above or below', () => {
    expect(linkRoute('FS', from, { left: 52, right: 90, y: 42 })).toBe('M 50 14 H 57 V 35');
    expect(linkRoute('FS', { ...from, y: 42 }, { left: 52, right: 90, y: 14 })).toBe(
      'M 50 42 H 57 V 21',
    );
  });

  it('goes round between the rows when the next bar starts earlier', () => {
    expect(linkRoute('FS', from, { left: 10, right: 40, y: 42 })).toBe(
      'M 50 14 H 57 V 28 H 3 V 42 H 10',
    );
  });
});

describe('a row added from another', () => {
  const task = (id: string, earlyStart: string, parentId: string | null = null): ActivitySummary =>
    ({
      id,
      name: id,
      type: 'TASK',
      parentId,
      earlyStart,
      earlyFinish: earlyStart,
      visualEffectiveStart: earlyStart,
      visualEffectiveFinish: earlyStart,
    }) as ActivitySummary;
  const plan = [
    task('a', '2027-01-04'),
    task('b', '2027-01-11'),
    task('c', '2027-01-18'),
    task('new', '2027-01-04'),
  ];
  const order = (addedBelow?: ReadonlyMap<string, string>): string[] =>
    buildRows(plan, DEFAULT_GANTT_SORT, new Set(), { addedBelow }).map(rowId);

  it('sits under it, where the order alone would send it to the top', () => {
    expect(order()).toEqual(['a', 'new', 'b', 'c']);
    expect(order(new Map([['new', 'b']]))).toEqual(['a', 'b', 'new', 'c']);
  });

  it('is left to the order when the other row has gone', () => {
    expect(order(new Map([['new', 'gone']]))).toEqual(order());
  });
});

describe('closing every stage', () => {
  const stages = Array.from({ length: 120 }, (_, i) => `s${String(i)}`);

  it('fits in an address whatever the number of stages', () => {
    const { value, withheld } = serialiseCollapsed(new Set(stages), stages);
    expect({ value, withheld }).toEqual({ value: 'all', withheld: 0 });
    expect(parseCollapsed(value, stages)).toEqual(new Set(stages));
  });

  it('remembers the ones opened again', () => {
    const closed = new Set(stages.filter((id) => id !== 's7'));
    const { value } = serialiseCollapsed(closed, stages);
    expect(value).toBe('all,s7');
    expect(parseCollapsed(value, stages)).toEqual(closed);
  });

  it('lists a few as it always did, and says what it cannot carry', () => {
    expect(serialiseCollapsed(new Set(['s1', 's2']), stages).value).toBe('s1,s2');
    const half = new Set(stages.slice(0, 60));
    expect(serialiseCollapsed(half, stages).withheld).toBe(60 - MAX_COLLAPSED_IN_URL);
  });
});

describe('the shading of days nobody works', () => {
  const runs = (pxPerDay: number, isWorkingDay: ((d: number) => boolean) | null = weekdays) =>
    daysOffRuns({
      anchorIso: '2027-01-03',
      plannedStartIso: '2027-01-04',
      widthPx: 14 * pxPerDay,
      pxPerDay,
      isWorkingDay,
    });

  it('covers each run once', () => {
    expect(runs(10)).toEqual([
      { x: 0, width: 10 },
      { x: 60, width: 20 },
      { x: 130, width: 10 },
    ]);
  });

  it('is left out where a day is too thin to see, and without a calendar', () => {
    expect(runs(2)).toEqual([]);
    expect(runs(10, null)).toEqual([]);
  });
});

describe('the width the Activity column opens at', () => {
  const columns = GANTT_COLUMNS.filter((c) =>
    ['name', 'duration', 'earlyStart', 'totalFloat'].includes(c.key),
  );

  it('takes the room a laptop has, up to what is useful', () => {
    expect(openingNameWidth(1123, columns, 48, 0)).toBe(WIDE_NAME_WIDTH);
    expect(openingNameWidth(800, columns, 48, 0)).toBe(480 - 234 - 48);
  });

  it('never goes under its floor', () => {
    expect(openingNameWidth(500, columns, 48, 0)).toBe(NAME_COLUMN_MIN_WIDTH);
  });
});
