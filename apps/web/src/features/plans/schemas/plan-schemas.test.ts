import { describe, expect, it } from 'vitest';

import { defaultPlanStart, planFormSchema } from './plan-schemas';

/**
 * `planFormSchema.plannedStart` is required (ADR-0033 M1): the CPM data date
 * that anchors the schedule, so a plan can never be authored without one.
 */
describe('planFormSchema', () => {
  const base = { name: 'Baseline', status: 'DRAFT' as const };

  it('rejects an empty plannedStart with a friendly message', () => {
    const result = planFormSchema.safeParse({ ...base, plannedStart: '' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.flatten().fieldErrors.plannedStart).toContain('A date is required.');
    }
  });

  it('rejects a missing plannedStart field entirely', () => {
    const result = planFormSchema.safeParse({ ...base });
    expect(result.success).toBe(false);
  });

  it('accepts a valid plannedStart', () => {
    const result = planFormSchema.safeParse({ ...base, plannedStart: '2026-05-01' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.plannedStart).toBe('2026-05-01');
    }
  });
});

describe('defaultPlanStart', () => {
  it.each([
    ['a weekday', new Date(2026, 11, 30, 23, 59), '2026-12-30'],
    ['a Friday', new Date(2027, 0, 1), '2027-01-01'],
    ['a Saturday', new Date(2027, 0, 2), '2027-01-04'],
    ['a Sunday', new Date(2027, 0, 3), '2027-01-04'],
    ['a Saturday at the end of a month', new Date(2027, 0, 30), '2027-02-01'],
  ])('offers a working day from %s', (_when, now, expected) => {
    expect(defaultPlanStart(now)).toBe(expected);
  });
});
