import { describe, expect, it } from 'vitest';

import { barTipFor } from './bar-tip';

import { anActivity } from '@/test/activity-fixture';

const base = {
  name: 'Concrete foundations, Block A Level 0',
  code: 'A00-0020',
  durationDays: 8,
  durationMinutes: 8 * 1440,
  visualEffectiveStart: '2026-11-12',
  visualEffectiveFinish: '2026-11-23',
  isCritical: false,
  isNearCritical: false,
  remainingFloat: 3,
  percentComplete: 0,
} as const;

describe('barTipFor', () => {
  it('says what the bar is, when it is drawn and how it stands', () => {
    expect(barTipFor(anActivity({ ...base, percentComplete: 40 }), 'visual')).toEqual({
      name: 'Concrete foundations, Block A Level 0',
      lines: [
        'A00-0020 · 8 working days',
        '12 Nov 2026 to 23 Nov 2026',
        '3 days float left · 40% done',
      ],
    });
  });

  it('says finished work is finished, and nothing of its float', () => {
    const { lines } = barTipFor(
      anActivity({ ...base, percentComplete: 100, isCritical: true }),
      'visual',
    );
    expect(lines.at(-1)).toBe('Finished');
  });

  it('gives a summary no float, which is 0 by convention', () => {
    const { lines } = barTipFor(anActivity({ ...base, type: 'WBS_SUMMARY' }), 'visual');
    expect(lines.join(' ')).not.toContain('float');
    expect(lines[0]).toContain('WBS summary');
  });

  it('gives a milestone one date, and an uncalculated activity none', () => {
    const milestone = barTipFor(
      anActivity({
        ...base,
        type: 'FINISH_MILESTONE',
        durationDays: 0,
        durationMinutes: 0,
        visualEffectiveFinish: '2026-11-12',
      }),
      'visual',
    );
    expect(milestone.lines).toContain('12 Nov 2026');
    const undated = barTipFor(
      anActivity({ ...base, visualEffectiveStart: null, visualEffectiveFinish: null }),
      'visual',
    );
    expect(undated.lines).toContain('Not yet scheduled');
  });
});
