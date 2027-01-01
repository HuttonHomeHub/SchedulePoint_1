import type { ActivitySummary } from '@repo/types';
import { describe, expect, it } from 'vitest';

import { buildScheduleCsv, CSV_BOM, SCHEDULE_COLUMNS } from './export-csv';

/** A full `ActivitySummary` with sensible defaults; overrides narrow it per test. Only the CSV-read
 * fields matter, but the cast keeps the factory terse without listing the whole engine-output surface. */
function act(over: Partial<ActivitySummary> = {}): ActivitySummary {
  return {
    id: 'a1',
    code: 'A100',
    name: 'Excavate',
    type: 'TASK',
    durationDays: 5,
    status: 'NOT_STARTED',
    percentComplete: 0,
    earlyStart: '2026-01-01',
    earlyFinish: '2026-01-05',
    visualEffectiveStart: '2026-01-01',
    visualEffectiveFinish: '2026-01-05',
    lateStart: '2026-01-01',
    lateFinish: '2026-01-05',
    totalFloat: 0,
    freeFloat: 0,
    isCritical: true,
    constraintType: null,
    constraintDate: null,
    parentId: null,
    budgetedExpense: null,
    actualExpense: null,
    ...over,
  } as unknown as ActivitySummary;
}

const NO_PARENT = { scope: 'all' as const, resolveWbsParent: () => '' };

/** Split a CSV into its records (safe here because these fixtures use no embedded newlines). */
function lines(csv: string): string[] {
  return csv.replace(CSV_BOM, '').split('\r\n');
}

describe('buildScheduleCsv', () => {
  it('starts with a UTF-8 BOM so Excel reads it as UTF-8', () => {
    const csv = buildScheduleCsv([], NO_PARENT);
    expect(csv.startsWith(CSV_BOM)).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
  });

  it('lists each summary followed by what it holds, by date, whatever order they arrive in', () => {
    const csv = buildScheduleCsv(
      [
        act({ id: '4', code: 'B2', parentId: '1', visualEffectiveStart: '2026-03-01' }),
        act({ id: '5', code: 'Z9', visualEffectiveStart: null, visualEffectiveFinish: null }),
        act({ id: '3', code: 'B1', parentId: '1', visualEffectiveStart: '2026-02-01' }),
        act({ id: '2', code: 'C1', visualEffectiveStart: '2026-02-15' }),
        act({ id: '1', code: 'B', type: 'WBS_SUMMARY', visualEffectiveStart: '2026-02-01' }),
      ],
      NO_PARENT,
    );
    expect(
      lines(csv)
        .slice(1)
        .map((line) => line.split(',')[0]),
    ).toEqual(['B', 'B1', 'B2', 'C1', 'Z9']);
  });

  it('writes negative float as a number, and still disarms a formula in a name', () => {
    const row = lines(buildScheduleCsv([act({ name: '-1+1', totalFloat: -28 })], NO_PARENT))[1]!;
    expect(row.split(',')).toContain('-28');
    expect(row).toContain("'-1+1");
  });

  it('writes a header row in the declared column order', () => {
    const csv = buildScheduleCsv([], NO_PARENT);
    const [header] = lines(csv);
    expect(header).toBe(SCHEDULE_COLUMNS.map((c) => c.header).join(','));
    expect(header).toContain('Code,Name,Type,Duration (days),Status,% complete');
    expect(header).toContain('Total float,Free float,Critical');
  });

  it('writes a summary and a level-of-effort the derived duration, blank where there is none (ADR-0197)', () => {
    // Their stored duration is 0, which is not their length; a task keeps its stored figure.
    const durationIndex = SCHEDULE_COLUMNS.findIndex((c) => c.header === 'Duration (days)');
    const cell = (over: Partial<ActivitySummary>): string =>
      lines(buildScheduleCsv([act(over)], NO_PARENT))[1]!.split(',')[durationIndex]!;
    for (const type of ['WBS_SUMMARY', 'LEVEL_OF_EFFORT'] as const) {
      expect(
        cell({
          type,
          durationDays: 0,
          durationMinutes: 0,
          derivedDurationDays: 47,
          derivedDurationMinutes: 47 * 1440,
        }),
      ).toBe('47');
      expect(
        cell({ type, durationDays: 0, durationMinutes: 0, derivedDurationMinutes: null }),
      ).toBe('');
    }
    expect(cell({ type: 'TASK', durationDays: 5 })).toBe('5');
  });

  it('renders booleans as Yes/No', () => {
    const csvYes = buildScheduleCsv([act({ isCritical: true })], NO_PARENT);
    const csvNo = buildScheduleCsv([act({ isCritical: false })], NO_PARENT);
    const criticalIndex = SCHEDULE_COLUMNS.findIndex((c) => c.header === 'Critical');
    expect(lines(csvYes)[1]!.split(',')[criticalIndex]).toBe('Yes');
    expect(lines(csvNo)[1]!.split(',')[criticalIndex]).toBe('No');
  });

  it('renders null computed values (dates, floats, expenses) as blank cells', () => {
    const csv = buildScheduleCsv(
      [
        act({
          earlyStart: null,
          earlyFinish: null,
          visualEffectiveStart: null,
          visualEffectiveFinish: null,
          lateStart: null,
          lateFinish: null,
          totalFloat: null,
          freeFloat: null,
          constraintType: null,
          constraintDate: null,
          budgetedExpense: null,
          actualExpense: null,
        }),
      ],
      NO_PARENT,
    );
    const cells = lines(csv)[1]!.split(',');
    for (const header of [
      'Start',
      'Finish',
      'Early start',
      'Late finish',
      'Total float',
      'Free float',
      'Constraint type',
      'Constraint date',
      'Budgeted expense',
      'Actual expense',
    ]) {
      const index = SCHEDULE_COLUMNS.findIndex((c) => c.header === header);
      expect(cells[index]).toBe('');
    }
  });

  it('shows the placed date under Start/Finish and the network date under Early start/finish when they differ (#357)', () => {
    // A hand-placed activity: the planner moved it well past where the network would put it, so the
    // two bases must disagree for this case to prove anything about which column reads which.
    const csv = buildScheduleCsv(
      [
        act({
          earlyStart: '2026-01-01',
          earlyFinish: '2026-01-05',
          visualEffectiveStart: '2026-02-10',
          visualEffectiveFinish: '2026-02-14',
        }),
      ],
      NO_PARENT,
    );
    const cells = lines(csv)[1]!.split(',');
    const at = (header: string): string | undefined =>
      cells[SCHEDULE_COLUMNS.findIndex((c) => c.header === header)];

    expect(at('Start')).toBe('2026-02-10');
    expect(at('Finish')).toBe('2026-02-14');
    expect(at('Early start')).toBe('2026-01-01');
    expect(at('Early finish')).toBe('2026-01-05');
  });

  it('places Start/Finish before Early start/Early finish in the header row', () => {
    const header = SCHEDULE_COLUMNS.map((c) => c.header);
    const startIndex = header.indexOf('Start');
    const finishIndex = header.indexOf('Finish');
    const earlyStartIndex = header.indexOf('Early start');
    const earlyFinishIndex = header.indexOf('Early finish');
    expect(startIndex).toBeGreaterThanOrEqual(0);
    expect(startIndex).toBeLessThan(finishIndex);
    expect(finishIndex).toBeLessThan(earlyStartIndex);
    expect(earlyStartIndex).toBeLessThan(earlyFinishIndex);
  });

  it('resolves the WBS-parent column from the supplied resolver', () => {
    const csv = buildScheduleCsv([act({ parentId: 'p1' })], {
      scope: 'all',
      resolveWbsParent: (id) => (id === 'p1' ? 'WBS Site' : ''),
    });
    const index = SCHEDULE_COLUMNS.findIndex((c) => c.header === 'WBS parent');
    expect(lines(csv)[1]!.split(',')[index]).toBe('WBS Site');
  });

  it('serialises a full row exactly (snapshot of the projection + quoting)', () => {
    const csv = buildScheduleCsv(
      [
        act({
          code: 'A100',
          name: 'Excavate',
          type: 'TASK',
          durationDays: 5,
          status: 'IN_PROGRESS',
          percentComplete: 40,
          earlyStart: '2026-01-01',
          earlyFinish: '2026-01-05',
          // Distinct from earlyStart/earlyFinish so a row that read the wrong basis for either
          // column would produce a different string, not merely a passing-by-coincidence one.
          visualEffectiveStart: '2026-01-08',
          visualEffectiveFinish: '2026-01-12',
          lateStart: '2026-01-02',
          lateFinish: '2026-01-06',
          totalFloat: 1,
          freeFloat: 0,
          isCritical: false,
          constraintType: 'SNET',
          constraintDate: '2026-01-01',
          parentId: 'p1',
          budgetedExpense: 123456,
          actualExpense: null,
        }),
      ],
      { scope: 'all', resolveWbsParent: (id) => (id === 'p1' ? 'WBS Site' : '') },
    );
    expect(lines(csv)[1]).toBe(
      'A100,Excavate,Task,5,In progress,40,2026-01-08,2026-01-12,2026-01-01,2026-01-05,2026-01-02,2026-01-06,1,0,No,Start no earlier than,2026-01-01,WBS Site,"1,234.56",',
    );
  });

  it('quotes a name with a comma so the row still parses', () => {
    const csv = buildScheduleCsv([act({ name: 'Excavate, north bay' })], NO_PARENT);
    expect(lines(csv)[1]).toContain('"Excavate, north bay"');
  });

  it('neutralises a formula-injection name', () => {
    const csv = buildScheduleCsv([act({ code: null, name: '=HYPERLINK("evil")' })], NO_PARENT);
    // The Name cell begins with `=`, so it is prefixed and (containing a quote) RFC-4180-quoted.
    expect(lines(csv)[1]).toContain('"\'=HYPERLINK(""evil"")"');
  });

  it('exports every row for scope "all"', () => {
    const csv = buildScheduleCsv(
      [act({ id: 'a1' }), act({ id: 'a2' }), act({ id: 'a3' })],
      NO_PARENT,
    );
    expect(lines(csv)).toHaveLength(1 + 3); // header + 3 rows
  });

  it('exports only the matching subset for scope "matching"', () => {
    const csv = buildScheduleCsv(
      [
        act({ id: 'a1', isCritical: true }),
        act({ id: 'a2', isCritical: false }),
        act({ id: 'a3', isCritical: true }),
      ],
      {
        scope: 'matching',
        resolveWbsParent: () => '',
        isMatching: (a) => a.isCritical,
      },
    );
    expect(lines(csv)).toHaveLength(1 + 2); // header + the two critical rows
  });

  it('exports all rows for scope "matching" when no predicate is supplied (defensive)', () => {
    const csv = buildScheduleCsv([act({ id: 'a1' }), act({ id: 'a2' })], {
      scope: 'matching',
      resolveWbsParent: () => '',
    });
    expect(lines(csv)).toHaveLength(1 + 2);
  });
});
