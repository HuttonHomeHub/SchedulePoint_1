import { describe, expect, it } from 'vitest';

import { withSummaryProgress } from './summary-progress';

import { anActivity } from '@/test/activity-fixture';

const day = 480;
const task = (id: string, parentId: string | null, over = {}) =>
  anActivity({ id, parentId, type: 'TASK', durationMinutes: day, ...over });
const summary = (id: string, parentId: string | null = null) =>
  anActivity({ id, parentId, type: 'WBS_SUMMARY', durationMinutes: 0 });
const of = (rows: ReturnType<typeof withSummaryProgress>, id: string) => {
  const row = rows.find((r) => r.id === id);
  return [row?.percentComplete, row?.status];
};
const DONE = { status: 'COMPLETE', percentComplete: 100 } as const;

describe('withSummaryProgress', () => {
  it('weights by duration, at every level', () => {
    const rows = withSummaryProgress([
      summary('block'),
      summary('level', 'block'),
      task('long', 'level', { durationMinutes: 3 * day, ...DONE }),
      task('short', 'level'),
      task('other', 'block', { durationMinutes: 4 * day }),
    ]);
    expect(of(rows, 'level')).toEqual([75, 'IN_PROGRESS']);
    expect(of(rows, 'block')).toEqual([38, 'IN_PROGRESS']);
  });

  it('is complete only when everything in it is, milestones included', () => {
    const open = [
      summary('s'),
      task('a', 's', DONE),
      anActivity({ id: 'm', parentId: 's', type: 'FINISH_MILESTONE', durationMinutes: 0 }),
    ];
    expect(of(withSummaryProgress(open), 's')).toEqual([99, 'IN_PROGRESS']);
    expect(
      of(withSummaryProgress(open.map((a) => (a.id === 'm' ? { ...a, ...DONE } : a))), 's'),
    ).toEqual([100, 'COMPLETE']);
  });

  it('counts finished work in full, whatever its percentage was left at', () => {
    const rows = withSummaryProgress([
      summary('s'),
      task('a', 's', { status: 'COMPLETE', percentComplete: 30 }),
    ]);
    expect(of(rows, 's')).toEqual([100, 'COMPLETE']);
  });

  it('reads not started when empty or untouched, and leaves other rows alone', () => {
    const plain = [task('a', null)];
    expect(withSummaryProgress(plain)).toBe(plain);
    const rows = [summary('empty'), summary('s'), task('a', 's')];
    const result = withSummaryProgress(rows);
    expect(of(result, 'empty')).toEqual([0, 'NOT_STARTED']);
    expect(result[2]).toBe(rows[2]);
  });

  it('does not hang on a parent loop', () => {
    expect(withSummaryProgress([summary('x', 'y'), summary('y', 'x')])).toHaveLength(2);
  });
});
