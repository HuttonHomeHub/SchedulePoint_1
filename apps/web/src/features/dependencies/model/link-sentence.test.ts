import { describe, expect, it } from 'vitest';

import { linkSentence } from './link-sentence';

import { aDependency } from '@/test/fake-plan-server';

const link = (over = {}) =>
  aDependency({
    predecessor: { id: 'a', code: null, name: 'Dig' },
    successor: { id: 'b', code: null, name: 'Pour' },
    ...over,
  });

describe('linkSentence', () => {
  it.each([
    [{ type: 'FS', lagMinutes: 0 }, '', '“Pour” can start once “Dig” finishes.'],
    [{ type: 'SS', lagMinutes: 960 }, '2d', '“Pour” can start 2d after “Dig” starts.'],
    [{ type: 'FF', lagMinutes: -480 }, '1d', '“Pour” can finish 1d before “Dig” finishes.'],
    [{ type: 'SF', lagMinutes: 0 }, '', '“Pour” can finish once “Dig” starts.'],
    [
      { type: 'FS', lagMinutes: 10080, lagCalendar: 'TWENTY_FOUR_HOUR' },
      '7d',
      '“Pour” can start 7d elapsed after “Dig” finishes.',
    ],
  ])('%j', (over, lag, sentence) => {
    expect(linkSentence(link(over), lag)).toBe(sentence);
  });
});
