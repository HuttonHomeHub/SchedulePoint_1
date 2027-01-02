import { createHash } from 'node:crypto';

import { scaleSpec } from '@repo/seed';
import { describe, expect, it } from 'vitest';

import { specToEngineInput } from '../../../../test/pairwise/spec-to-engine';

import { computeSchedule, levelSchedule, type EngineAssignment } from './index';

/**
 * **M2.5 differential: the contended-resource speed-up changed no output.**
 *
 * Logic-aware levelling M2.5 made the earliest-feasible search incremental ({@link ResourceProfile}),
 * made the calendar's instant conversions arithmetic, and deferred an overlay's display dates to the
 * merge. None of that may move a date. `level-profile.spec.ts` and the calendar fast-path spec hold the
 * two halves to their originals; this holds the whole pass, on the shape that motivated the change.
 *
 * The hashes are the SHA-256 of `JSON.stringify` of the full `levelSchedule` output (every field of
 * every result, and the summary), produced by the engine AS IT STOOD BEFORE M2.5 (commit 0b584a9) on
 * the catalogue's 2,000-activity scale plan: one resource carrying 1,910 of the activities at
 * capacities 8 and 3 (the hot-resource worst case), and the seeded scale plan's own assignments at
 * capacities 8 and 2 — each with Pass C off (no edges given) and on. A hash that stops matching means
 * levelling's OUTPUT moved. If `scaleSpec` itself is changed on purpose, regenerate them from a tree
 * that still has the old engine, never from the one under test.
 */
/*
 * **All eight were regenerated on purpose by #539 M2 (ADR-0207 D1)**, which stops snapping a zero-span
 * activity onto its own calendar. Each shape was diffed against the engine at the parent commit before
 * its hash was replaced (`docs/specs/milestone-cross-calendar/levelling-hash-evidence.md`). What differs is only in-memory instants on this plan's 14 milestones (11 start,
 * 3 finish): `passOnStartInstant` and `passOnFinishInstant` with Pass C off, and with it on also
 * `leveledStartInstant`. No date, offset, float, flag or summary moved in any of the eight.
 *
 * **Regenerated again on 2027-01-01, from the engine at the parent commit and never from the one under test.**
 * A level of effort is now drawn over what it spans, as drawn; on this plan, where nothing is placed, that
 * moved 12 of its 14 from two days off onto their own early dates. Its four drawn fields are left out of the
 * hash on those rows alone ({@link LOE_DRAWN}), and the parent's output hashed that way equals this one's in
 * all eight, so nothing else moved.
 */
const FROZEN: Record<string, string> = {
  'hot8 off': 'af9243e7edf0025f9e95ceacd86dba6eeeef38541e94a40777e4acb3dbc4ca22',
  'hot8 on': 'ec8d3df9b211c3535e1f9c38529d88d261880c9cd2e459cfd6145bbeaad73858',
  'hot3 off': '12d8f7f4aeaa8524a73f04022485eff0c871c01f2285e1b0ba8ee2ba63ac90cd',
  'hot3 on': 'e1b0ee23eaa76e5a07077e32e393b819f4ee785f99e8aaca07fe7973a0d4437f',
  'scale8 off': 'e9d466d40e821955329ed60fe182bef0321d2eda88f1bf337070a185f31e312d',
  'scale8 on': 'e93659e5a8657f07f0072586f7141926054998d0772bab1452aedd1bafcdd74a',
  'scale2 off': '1c1eef063b8e7fbe7f28a43f5d6084788fed0d96c228eb1bef2b4c2c03f6f114',
  'scale2 on': '6ece9613b69419b295f387200315d208bd870466eb8c97a2e1fc64e443fab00d',
};

/**
 * `derivedDurationMinutes` (ADR-0197) is an output the engine gained after these hashes were taken, on
 * the summary and level-of-effort rows only. It is dropped before hashing rather than the hashes being
 * regenerated: the claim under test is that LEVELLING moved no date, and a stripped match against the
 * ORIGINAL hashes proves that, which a regenerated set taken from the tree under test could not.
 */
/**
 * The same rule for the four instants `EngineResult` gained for ADR-0212 (`placedStartInstant` and its
 * three siblings): outputs the hashes pre-date, dropped before hashing and never regenerated.
 */
const withoutDerivedDuration = (key: string, value: unknown): unknown =>
  key === 'derivedDurationMinutes' ||
  key === 'placedStartInstant' ||
  key === 'placedFinishInstant' ||
  key === 'lateStartInstant' ||
  key === 'lateFinishInstant'
    ? undefined
    : value;

/**
 * Finished work stopped being critical on 2027-01-01 (the owner's choice), which these hashes pre-date.
 * The same rule again: the old mark is put back on completed activities, and the two counts it feeds,
 * before hashing. Matching the ORIGINAL hashes then proves that mark is all that changed.
 */
type Output = ReturnType<typeof levelSchedule>;
function withFinishedWorkCritical(output: Output, finished: ReadonlySet<string>): Output {
  let restored = 0;
  const results = output.results.map((result) => {
    if (!finished.has(result.activityId) || result.totalFloat > 0) return result;
    restored += 1;
    return { ...result, isCritical: true };
  });
  const { criticalCount } = output.summary;
  return {
    ...output,
    results,
    // Absent stays absent: a key the hashed output never had would change the hash by itself.
    summary:
      criticalCount === undefined
        ? output.summary
        : { ...output.summary, criticalCount: criticalCount + restored },
  };
}

/** Where a level of effort is drawn: presentation, and the one thing these hashes no longer hold. */
const LOE_DRAWN = [
  'placedStartOffset',
  'placedFinishOffset',
  'visualEffectiveStart',
  'visualEffectiveFinish',
];
function withoutLoeDrawn(output: Output, loes: ReadonlySet<string>): object {
  return {
    ...output,
    results: output.results.map((result) =>
      loes.has(result.activityId)
        ? Object.fromEntries(Object.entries(result).filter(([key]) => !LOE_DRAWN.includes(key)))
        : result,
    ),
  };
}

describe('levelSchedule — hot-resource and scale-plan output is byte-identical to before M2.5', () => {
  const spec = scaleSpec({ activities: 2000 });
  const { activities, edges, options } = specToEngineInput(spec);
  const levelOptions = {
    levelWithinFloatOnly: false,
    dataDate: options.dataDate,
    planCalendar: options.calendar,
    anchor: 'PLACED' as const,
  };
  const network = computeSchedule(activities, edges, options);
  const finished = new Set(activities.filter((a) => a.actualFinish != null).map((a) => a.id));

  const loes = new Set(activities.filter((a) => a.type === 'LEVEL_OF_EFFORT').map((a) => a.id));

  const hotAssignments: EngineAssignment[] = activities
    .filter(
      (a) => a.durationMinutes > 0 && a.type !== 'WBS_SUMMARY' && a.type !== 'LEVEL_OF_EFFORT',
    )
    .map((a) => ({ activityId: a.id, resourceId: 'HOT', unitsPerHour: 1 }));
  const seededAssignments: EngineAssignment[] = spec.assignments.map((a) => ({
    activityId: a.activityKey,
    resourceId: a.resourceKey,
    unitsPerHour: a.unitsPerHour ?? 0,
  }));

  const shapes: Array<[string, EngineAssignment[], Array<{ id: string; capacity: number }>]> = [
    ['hot8', hotAssignments, [{ id: 'HOT', capacity: 8 }]],
    ['hot3', hotAssignments, [{ id: 'HOT', capacity: 3 }]],
    ['scale8', seededAssignments, spec.resources.map((r) => ({ id: r.key, capacity: 8 }))],
    ['scale2', seededAssignments, spec.resources.map((r) => ({ id: r.key, capacity: 2 }))],
  ];

  for (const [name, assignments, resources] of shapes) {
    for (const passC of [false, true]) {
      const key = `${name} ${passC ? 'on' : 'off'}`;
      it(
        key,
        () => {
          const output = levelSchedule(
            activities,
            network,
            passC ? edges : [],
            assignments,
            resources,
            levelOptions,
          );
          expect(
            createHash('sha256')
              .update(
                JSON.stringify(
                  withoutLoeDrawn(withFinishedWorkCritical(output, finished), loes),
                  withoutDerivedDuration,
                ),
              )
              .digest('hex'),
          ).toBe(FROZEN[key]);
        },
        30_000,
      );
    }
  }
});
