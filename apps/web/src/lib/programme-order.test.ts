import { describe, expect, it } from 'vitest';

import { inProgrammeOrder } from './programme-order';

import { anActivity } from '@/test/activity-fixture';

const at = (id: string, start: string | null, over = {}) =>
  anActivity({
    id,
    code: id,
    visualEffectiveStart: start,
    visualEffectiveFinish: start,
    earlyStart: start,
    earlyFinish: start,
    ...over,
  });

describe('inProgrammeOrder', () => {
  it('puts each level before what it holds, and siblings by date, undated last', () => {
    const rows = [
      at('b2', '2026-03-01', { parentId: 'b' }),
      at('new', null),
      at('b1', '2026-02-01', { parentId: 'b' }),
      at('c', '2026-02-15'),
      at('b', '2026-02-01', { type: 'WBS_SUMMARY' }),
    ];
    expect(inProgrammeOrder(rows).map((a) => a.id)).toEqual(['b', 'b1', 'b2', 'c', 'new']);
  });

  it('keeps an activity whose parent is not in the list', () => {
    expect(inProgrammeOrder([at('o', '2026-01-01', { parentId: 'gone' })])).toHaveLength(1);
  });
});
