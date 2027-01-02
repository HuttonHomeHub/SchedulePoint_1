import type { DependencySummary, DependencyType } from '@repo/types';

/** What each type joins: the end of the later activity that waits, and the end of the earlier it waits for. */
const ENDS: Record<DependencyType, { waits: 'start' | 'finish'; on: 'starts' | 'finishes' }> = {
  FS: { waits: 'start', on: 'finishes' },
  SS: { waits: 'start', on: 'starts' },
  FF: { waits: 'finish', on: 'finishes' },
  SF: { waits: 'finish', on: 'starts' },
};

/**
 * A link in words: "“Pour” can start 2 days after “Dig” finishes." `lag` is its lag as the field writes it
 * ("2d 4h"), without a sign. A lag on the 24-hour calendar says so, because its days are not working ones.
 */
export function linkSentence(
  link: Pick<
    DependencySummary,
    'type' | 'lagMinutes' | 'lagCalendar' | 'predecessor' | 'successor'
  >,
  lag: string,
): string {
  const { waits, on } = ENDS[link.type];
  const elapsed = link.lagCalendar === 'TWENTY_FOUR_HOUR' ? ' elapsed' : '';
  const gap =
    link.lagMinutes === 0 ? 'once' : `${lag}${elapsed} ${link.lagMinutes > 0 ? 'after' : 'before'}`;
  return `“${link.successor.name}” can ${waits} ${gap} “${link.predecessor.name}” ${on}.`;
}
