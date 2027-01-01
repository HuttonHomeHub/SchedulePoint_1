import { describe, expect, it } from 'vitest';

import {
  asPlanned,
  editRow,
  isChanged,
  rowProblem,
  storedValues,
  toReport,
  updateGroups,
  type RowDraft,
} from './update-rows';

import { anActivity } from '@/test/activity-fixture';

const at = (id: string, start: string | null, finish: string | null, over = {}) =>
  anActivity({
    id,
    name: id,
    code: id,
    type: 'TASK',
    status: 'NOT_STARTED',
    percentComplete: 0,
    actualStart: null,
    actualFinish: null,
    remainingDurationMinutes: null,
    remainingDurationDays: null,
    visualEffectiveStart: start,
    visualEffectiveFinish: finish,
    ...over,
  });
const context = { upTo: '2026-12-21', hoursPerDay: 8 };
const task = at('a', '2026-12-15', '2026-12-30');
const type = (
  activity: typeof task,
  steps: [Parameters<typeof editRow>[2], string][],
): RowDraft => {
  let draft: RowDraft | undefined;
  for (const [field, text] of steps) draft = editRow(activity, draft, field, text, context);
  return draft!;
};
// Monday to Friday.
const weekday = (day: string) => ![0, 6].includes(new Date(day).getUTCDay());

describe('updateGroups', () => {
  const rows = [
    at('later', '2027-01-10', '2027-01-20'),
    at('due', '2026-12-21', '2026-12-30'),
    at('doing', '2026-12-01', '2026-12-30', { status: 'IN_PROGRESS' }),
    at('done', '2026-12-01', '2026-12-05', { status: 'COMPLETE' }),
    at('summary', '2026-12-01', '2026-12-30', { type: 'WBS_SUMMARY' }),
    at('effort', '2026-12-01', '2026-12-30', { type: 'LEVEL_OF_EFFORT' }),
    at('undated', null, null),
  ];
  const ids = (filter: 'due' | 'unfinished', search = '') =>
    updateGroups(rows, { upTo: '2026-12-21', filter, search }).map((g) => [
      g.key,
      g.rows.map((r) => r.id),
    ]);

  it('lists work under way and work due by the day, and nothing whose dates are derived', () => {
    expect(ids('due')).toEqual([
      ['underWay', ['doing']],
      ['due', ['due']],
    ]);
  });
  it('adds the rest of the unfinished work on request, undated last', () => {
    expect(ids('unfinished').at(-1)).toEqual(['later', ['later', 'undated']]);
  });
  it('narrows by code or name, whatever its case', () => {
    expect(ids('due', ' DOI ')).toEqual([['underWay', ['doing']]]);
  });
});

describe('editRow', () => {
  it('fills in the start with a percentage, and takes it back at 0', () => {
    expect(type(task, [['done', '40']]).values.start).toBe('2026-12-15');
    expect(
      type(task, [
        ['done', '40'],
        ['done', '0'],
      ]).values.start,
    ).toBe('');
  });
  it('never touches a start somebody typed', () => {
    const draft = type(task, [
      ['start', '2026-12-16'],
      ['done', '40'],
      ['done', '0'],
    ]);
    expect(draft.values.start).toBe('2026-12-16');
  });
  it('fills in the finish at 100%, no later than the day reported to', () => {
    const draft = type(task, [['done', '100']]);
    expect(draft.values).toMatchObject({ start: '2026-12-15', finish: '2026-12-21' });
    expect(editRow(task, draft, 'done', '90', context).values.finish).toBe('');
  });
  it('makes a finish 100%, and undoes that when it is cleared', () => {
    const draft = type(task, [['finish', '2026-12-18']]);
    expect(draft.values).toMatchObject({ start: '2026-12-15', done: '100', left: '' });
    expect(isChanged(task, editRow(task, draft, 'finish', '', context).values, 8)).toBe(false);
  });
  it('drops a stated remainder when the percentage changes', () => {
    const row = at('a', '2026-12-01', '2026-12-30', {
      status: 'IN_PROGRESS',
      percentComplete: 10,
      actualStart: '2026-12-01',
      remainingDurationMinutes: 9600,
      remainingDurationDays: 20,
    });
    expect(storedValues(row, 8).left).toBe('20d');
    expect(type(row, [['done', '60']]).values.left).toBe('');
  });
  it('starts work that is given a remainder, which would otherwise move nothing', () => {
    expect(type(task, [['left', '3d']]).values.start).toBe('2026-12-15');
  });
  it('gives a milestone one date for its start and finish', () => {
    const milestone = at('m', '2026-12-20', '2026-12-20', { type: 'FINISH_MILESTONE' });
    const draft = type(milestone, [
      ['finish', '2026-12-18'],
      ['finish', '2026-12-19'],
    ]);
    expect(draft.values).toMatchObject({ start: '2026-12-19', finish: '2026-12-19', done: '100' });
  });
});

describe('asPlanned', () => {
  it('finishes what was due to finish', () => {
    expect(asPlanned(at('a', '2026-12-15', '2026-12-18'), context, weekday)?.values).toEqual({
      start: '2026-12-15',
      done: '100',
      left: '',
      finish: '2026-12-18',
    });
  });
  it('part-does the rest by the working days gone', () => {
    // 14 to 25 December is ten working days; five are gone before the 21st.
    expect(asPlanned(at('a', '2026-12-14', '2026-12-25'), context, weekday)?.values).toMatchObject({
      done: '50',
      finish: '',
    });
  });
  it('never reports less than is already done, and nothing for work not due', () => {
    const ahead = at('a', '2026-12-14', '2026-12-25', { percentComplete: 80 });
    expect(asPlanned(ahead, context, weekday)?.values.done).toBe('80');
    expect(asPlanned(at('a', '2027-01-04', '2027-01-08'), context, weekday)).toBeNull();
  });
});

describe('rowProblem', () => {
  const found = (values: Partial<RowDraft['values']>, version = task.version) =>
    rowProblem(
      task,
      { version, auto: [], values: { start: '', done: '0', left: '', finish: '', ...values } },
      context,
    );
  const problem = (...args: Parameters<typeof found>) => found(...args)?.message ?? null;
  it('names the field to put right', () => {
    expect(found({ start: '2026-12-15', done: '150' })?.field).toBe('done');
  });
  it('passes a good row', () => {
    expect(problem({ start: '2026-12-15', done: '40', left: '2d 4h' })).toBeNull();
  });
  it.each([
    [{ start: '2026-12-22' }, /start is after/],
    [{ start: '2026-12-15', done: '100', finish: '2026-12-22' }, /finish is after/],
    [{ done: '100', finish: '2026-12-18' }, /when it started/],
    [{ start: '2026-12-15', done: '100', finish: '2026-12-14' }, /before the start/],
    [{ done: '' }, /whole percentage/],
    [{ done: '33.5' }, /whole percentage/],
    [{ done: '150' }, /whole percentage/],
    [{ start: '2026-12-15', done: '90', finish: '2026-12-18' }, /100% done/],
  ])('refuses %j', (values, message) => {
    expect(problem(values)).toMatch(message);
  });
  it('refuses nonsense in what is left', () => {
    expect(problem({ start: '2026-12-15', left: 'about a week' })).not.toBeNull();
  });
  it('says when somebody else changed the row', () => {
    expect(problem({ done: '40' }, task.version + 1)).toMatch(/Somebody else/);
  });
});

describe('toReport', () => {
  it('sends blank dates as null and the remainder to the minute', () => {
    const draft = type(task, [
      ['done', '40'],
      ['left', '1d 4h'],
    ]);
    expect(toReport(task, draft, 8)).toEqual({
      id: 'a',
      version: task.version,
      percentComplete: 40,
      actualStart: '2026-12-15',
      actualFinish: null,
      remainingDurationMinutes: 720,
    });
  });
});
