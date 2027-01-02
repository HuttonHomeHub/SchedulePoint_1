import type { ActivitySummary, DependencySummary } from '@repo/types';
import { describe, expect, it } from 'vitest';

import { whyItSitsHere } from './why-here';

import { anActivity } from '@/test/activity-fixture';

const say = (
  more: Partial<ActivitySummary>,
  predecessors: DependencySummary[] = [],
  source: 'early' | 'visual' = 'early',
): string =>
  whyItSitsHere({
    activity: anActivity({ earlyStart: '2026-02-09', earlyFinish: '2026-02-13', ...more }),
    predecessors,
    source,
    lagText: (d) => `+${String(d.lagDays)}d`,
  })
    .map((part) => (typeof part === 'string' ? part : part.name))
    .join('');

const into = (name: string, more: Partial<DependencySummary> = {}): DependencySummary =>
  ({
    id: name,
    type: 'FS',
    lagDays: 0,
    lagMinutes: 0,
    isDriving: true,
    predecessor: { id: name, code: null, name },
    ...more,
  }) as DependencySummary;

describe('whyItSitsHere', () => {
  it('puts what has happened before everything else', () => {
    expect(say({ actualStart: '2026-02-09' }, [into('Piling')])).toMatch(
      /^It started on .*fixed\.$/,
    );
    expect(say({ actualStart: '2026-02-09', actualFinish: '2026-02-13' })).toMatch(
      /^It finished on/,
    );
  });

  it('says a span takes its dates from what it spans', () => {
    expect(say({ type: 'WBS_SUMMARY' })).toBe('Its dates come from the activities inside it.');
    expect(say({ type: 'LEVEL_OF_EFFORT' })).toBe('Its dates come from the activities it spans.');
  });

  it('says it was placed by hand only when that is later than its logic needs', () => {
    const placed = {
      visualStart: '2026-02-16',
      visualEffectiveStart: '2026-02-16',
      visualEffectiveFinish: '2026-02-20',
    };
    expect(say(placed, [into('Piling')], 'visual')).toMatch(/^It was placed here by hand\./);
    expect(
      say({ ...placed, visualEffectiveStart: '2026-02-09' }, [into('Piling')], 'visual'),
    ).toMatch(/Piling/);
  });

  it('names every driving link, its type and its lag', () => {
    expect(say({}, [into('Piling')])).toBe('Piling (finish to start) is driving it.');
    expect(
      say({}, [into('Piling'), into('Dig', { type: 'SS', lagDays: 2, lagMinutes: 960 })]),
    ).toBe('Piling (finish to start) and Dig (start to start, +2d) are driving it.');
  });

  it('blames a constraint only while the activity sits on its date', () => {
    const held = { constraintType: 'SNET' as const, constraintDate: '2026-02-09' };
    expect(say(held)).toMatch(/^A constraint is holding it: Start no earlier than/i);
    expect(say({ ...held, constraintDate: '2026-02-02' })).not.toMatch(/constraint/);
  });

  it('says that nothing is driving it, rather than guessing', () => {
    expect(say({})).toMatch(/no predecessor/);
    expect(say({}, [into('Piling', { isDriving: false })])).toMatch(/None of its predecessors/);
    expect(say({ earlyStart: null, earlyFinish: null })).toMatch(/Recalculate/);
  });
});

describe('a bar placed before its logic allows', () => {
  it('says so, and not that the link it has broken is driving it', () => {
    expect(
      say(
        {
          visualStart: '2026-02-02',
          visualEffectiveStart: '2026-02-02',
          visualEffectiveFinish: '2026-02-06',
        },
        [into('Piling')],
        'visual',
      ),
    ).toBe(
      'It was placed here by hand, before its logic allows. Its logic would allow 09 Feb 2026.',
    );
  });
});
