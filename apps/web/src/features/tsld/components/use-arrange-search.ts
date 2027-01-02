import { rowOccupancy, type PackItem } from '@repo/layout';
import { useEffect, useState } from 'react';

import type { LayoutObjective } from '../render/layout-objective';
import { displayRowsOf, type LayoutPartition } from '../render/layout-partition';
import { OPTIMISE_MAX_ACTIVITIES } from '../render/optimise-layout';
import { workingDaySpanOf, type OptimiseRequest } from '../render/optimise-layout-protocol';
import {
  partitionedPackStart,
  relayoutSeeds,
  relayoutStartIds,
  pickBestStart,
  type StartSeed,
} from '../render/relayout-starts';
import { axisDayOf, type RenderActivity, type RenderEdge } from '../render/render-model';
import { runOptimiseLayout, runOptimiseLayoutPool } from '../render/run-optimise-layout';
import { textWidthTable } from '../render/text-width-table';
import type { TsldViewToggles } from '../render/view-toggles';

/**
 * **What each Arrange option would do, worked out while the dialog is open** (NetPoint-layout M5).
 *
 * Tidy seeds from the rows the planner has; Re-layout seeds from `packLanes` over the drawn spans,
 * which is what `Arrange` did before this epic. Both run in a module worker, one after the other,
 * because a whole Tidy is measured at 4.2 s on a 144-activity plan (M4, FC-N2 (b)). Closing the dialog
 * aborts the run, so nothing keeps computing behind a dismissed dialog.
 *
 * **Re-layout may use as many rows as the diagram has now** ({@link relayoutBudget}, CQ-1 of
 * `docs/specs/relayout-quality`, answered 2026-10-17). It starts from the fewest rows time allows, so a
 * budget of its seed's rows held it below the height of a layout a planner had already drawn and
 * accepted, and it could never spend a row on readability (`docs/TECH_DEBT.md` #382). Tidy keeps the
 * budget it has always had: its seed IS the diagram.
 *
 * **Re-layout searches from up to four starts and keeps the best** ({@link relayoutRuns},
 * `render/relayout-starts.ts`): today's pack is start 0 and always runs, the others are different
 * places for the same strict-improvement search to begin. They run at once in a small worker pool; the
 * pick is by `compareObjectives` over the results in start order, so it does not depend on which
 * search finishes first or how many cores there are. The dialog shows nothing until all have finished.
 *
 * **While swimlanes are shown** (swimlanes M2-T6, feature-spec §4.5) the input carries a
 * {@link ArrangeSearchInput.swimlanes partition}, and everything above happens inside each swimlane:
 * the activities' lanes are lanes within their swimlane, the starts are built one swimlane at a time,
 * the row budget counts the diagram's height, and what comes back is written as in-swimlane lanes. The
 * partition is absent otherwise, and then none of this exists.
 *
 * **Above {@link OPTIMISE_MAX_ACTIVITIES} drawn activities the search is not offered**, because a
 * whole Tidy there is measured past 10 s. Re-layout is then evaluated but not searched, so its
 * figures describe the plain pack, and Tidy is reported as bounded for the dialog to explain.
 */
export type ArrangeChoice = 'overlaps' | 'tidy' | 'relayout';

export interface ArrangeOutcome {
  /** The moves the confirm writes: only activities whose lane changes. */
  changes: { id: string; laneIndex: number }[];
  before: LayoutObjective;
  after: LayoutObjective;
}

export type ArrangeSearchState =
  | {
      kind: 'computing';
      evaluations: number;
      /** How many starting layouts Re-layout searches from; above one, the wait is long enough to say so. */
      starts: number;
    }
  | {
      kind: 'ready';
      /** Moves only what overlaps, whatever the plan's size. */
      overlaps: ArrangeOutcome;
      tidy: ArrangeOutcome | null;
      relayout: ArrangeOutcome;
      /** Set when Tidy was not run because the plan is over the size limit. */
      bounded: { drawn: number; limit: number } | null;
    }
  | { kind: 'error'; message: string };

export interface ArrangeSearchInput {
  /** What the canvas draws: `RenderActivity` carries the DRAWN dates (ADR-0148). */
  activities: readonly RenderActivity[];
  edges: readonly RenderEdge[];
  dataDate: string;
  isWorkingDay: ((dayOffset: number) => boolean) | null | undefined;
  /**
   * Today's pack (`arrangeSummary.changes`), the seed Re-layout starts from. Ignored while
   * {@link swimlanes} is set: the pack is then partitioned and worked out from `activities`.
   */
  packChanges: readonly { id: string; laneIndex: number }[];
  /**
   * Present only while swimlanes are shown. `activities`' `laneIndex` is then the lane **inside the
   * activity's swimlane**, and Tidy and Re-layout keep every activity in its own swimlane.
   */
  swimlanes?: LayoutPartition | undefined;
  /**
   * The text toggles the canvas is drawing with (links-and-labels M2, spec D-7): the search routes
   * around the names and dates the planner can see.
   */
  textToggles: TsldViewToggles;
}

/**
 * The inputs a worker needs, with the working-day predicate sampled over the drawn span and the
 * text widths measured on this thread (`textWidths`, built once per search by the caller).
 */
export function arrangeRequest(
  input: ArrangeSearchInput,
  seed: ReadonlyMap<string, number>,
  options: OptimiseRequest['options'],
  textWidths: [string, number][],
): OptimiseRequest {
  let from = 0;
  let to = 0;
  for (const a of input.activities) {
    if (a.drawnStart === null) continue;
    from = Math.min(from, axisDayOf(a.type, input.dataDate, a.drawnStart));
    to = Math.max(to, axisDayOf(a.type, input.dataDate, a.drawnFinish ?? a.drawnStart));
  }
  return {
    activities: input.activities.map((a) => ({ ...a, laneIndex: seed.get(a.id) ?? a.laneIndex })),
    edges: [...input.edges],
    dataDate: input.dataDate,
    // A month either side covers the lag walks that start inside the plan.
    workingDays: input.isWorkingDay
      ? workingDaySpanOf(input.isWorkingDay, from - 31, to + 31)
      : null,
    textWidths,
    textToggles: input.textToggles,
    options: input.swimlanes ? { ...options, partition: input.swimlanes } : options,
  };
}

/**
 * The activities as the search reads them while swimlanes are shown: each drawn one carries its lane
 * **inside its swimlane**. An activity with no lane there (not drawn, so on no row) gets 0 and never
 * its stored or display lane — handing the search a lane in the wrong coordinate system would move a
 * bar by the difference.
 */
export function inSwimlaneLanes(
  activities: readonly RenderActivity[],
  lanes: ReadonlyMap<string, number>,
): RenderActivity[] {
  return activities.map((a) => ({ ...a, laneIndex: lanes.get(a.id) ?? 0 }));
}

/** The moves from `current` to `lanes`, in a fixed order. */
export function changesBetween(
  activities: readonly RenderActivity[],
  lanes: ReadonlyMap<string, number>,
): { id: string; laneIndex: number }[] {
  return activities
    .filter((a) => (lanes.get(a.id) ?? a.laneIndex) !== a.laneIndex)
    .map((a) => ({ id: a.id, laneIndex: lanes.get(a.id)! }))
    .sort((x, y) => (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

/**
 * **Fix overlaps**: of each pair that overlaps in a row, the later bar steps to the nearest row with room,
 * inside its own swimlane, and nothing else moves. The same walk an edit's own tidying makes
 * (`resolveNewOverlaps`), over the overlaps that are already there. On a plan past Tidy's limit the only
 * way to clear a handful was to pack some two thousand activities again (app review area 4, finding 5).
 */
export function overlapFixLanes(input: ArrangeSearchInput): Map<string, number> {
  const lanes = new Map(input.activities.map((a) => [a.id, a.laneIndex]));
  const items = new Map<string, PackItem>();
  for (const a of input.activities) {
    if (a.drawnStart === null) continue;
    items.set(a.id, {
      id: a.id,
      laneIndex: a.laneIndex,
      startDay: axisDayOf(a.type, input.dataDate, a.drawnStart),
      endDay: axisDayOf(a.type, input.dataDate, a.drawnFinish ?? a.drawnStart),
    });
  }
  const partition = input.swimlanes?.swimlaneOf;
  const rows = new Map<string, PackItem[]>();
  for (const item of items.values()) {
    const key = `${partition?.get(item.id) ?? ''}|${String(item.laneIndex)}`;
    const row = rows.get(key);
    if (row) row.push(item);
    else rows.set(key, [item]);
  }
  const later = (a: PackItem, b: PackItem): number =>
    a.startDay - b.startDay || (a.id < b.id ? -1 : 1);
  const movers: PackItem[] = [];
  for (const row of rows.values()) {
    // Kept in drawn order: a bar that starts before the last kept one ends is the one that steps aside.
    let end = -Infinity;
    for (const item of [...row].sort(later)) {
      if (item.startDay <= end) movers.push(item);
      else end = item.endDay;
    }
  }
  const occupancy = rowOccupancy([...items.values()], partition);
  for (const item of movers.sort(later)) {
    const to = occupancy.nearestFree(item);
    if (to === item.laneIndex) continue;
    occupancy.move(item.id, to);
    item.laneIndex = to;
    lanes.set(item.id, to);
  }
  return lanes;
}

/**
 * Re-layout's row cap: the taller of the diagram as it stands and the pack it starts from. Never a
 * formula over the pack — the 2026-09-23 decision refused one after seeing links climb about 25 rows
 * at +50 % — but a height the planner is already looking at. Rows stay the last tie-break
 * (`compareObjectives`), so a row is added only when it buys a better term ranked above it.
 */
export function relayoutBudget(
  current: ReadonlyMap<string, number>,
  packed: ReadonlyMap<string, number>,
  heightOf: (lanes: ReadonlyMap<string, number>) => number = rowsOfLanes,
): number {
  return Math.max(heightOf(current), heightOf(packed));
}

function rowsOfLanes(lanes: ReadonlyMap<string, number>): number {
  let rows = 0;
  for (const lane of lanes.values()) rows = Math.max(rows, lane + 1);
  return rows;
}

/** The rows a layout occupies: the highest lane, or while swimlanes are shown the swimlanes' heights added. */
function heightFn(input: ArrangeSearchInput): (lanes: ReadonlyMap<string, number>) => number {
  const { swimlanes } = input;
  if (!swimlanes) return rowsOfLanes;
  const drawn = input.activities.filter((a) => a.drawnStart !== null).map((a) => a.id);
  return (lanes) => displayRowsOf(swimlanes, lanes, drawn);
}

/**
 * Re-layout's searches: one request per start, each with the budget of the taller of the diagram and
 * that start's own rows. A plan over the search limit gets start 0 alone, scored and not searched.
 */
export function relayoutRuns(
  input: ArrangeSearchInput,
  current: ReadonlyMap<string, number>,
  packed: ReadonlyMap<string, number>,
  textWidths: [string, number][],
): { starts: StartSeed[]; requests: OptimiseRequest[] } {
  const drawn = drawnCount(input.activities);
  if (drawn > OPTIMISE_MAX_ACTIVITIES) {
    const starts: StartSeed[] = [{ id: 0, lanes: new Map(packed) }];
    return { starts, requests: [arrangeRequest(input, packed, { passes: 0 }, textWidths)] };
  }
  const starts = relayoutSeeds(
    {
      activities: input.activities,
      edges: input.edges,
      dataDate: input.dataDate,
      packed,
      ...(input.swimlanes ? { partition: input.swimlanes.swimlaneOf } : {}),
    },
    relayoutStartIds(drawn),
  );
  const heightOf = heightFn(input);
  return {
    starts,
    requests: starts.map((start) =>
      arrangeRequest(
        input,
        start.lanes,
        { budget: relayoutBudget(current, start.lanes, heightOf) },
        textWidths,
      ),
    ),
  };
}

export function drawnCount(activities: readonly RenderActivity[]): number {
  return activities.filter((a) => a.drawnStart !== null).length;
}

export function useArrangeSearch(
  open: boolean,
  input: ArrangeSearchInput | null,
): ArrangeSearchState {
  // Each result is tagged with the input it answers, so a new input reads as "computing" without an
  // effect having to reset anything: a stale answer is never shown for a different plan.
  const [result, setResult] = useState<{
    input: ArrangeSearchInput;
    state: ArrangeSearchState;
  } | null>(null);

  useEffect(() => {
    if (!open || input === null) return;
    const controller = new AbortController();
    const signal = controller.signal;
    const setState = (state: ArrangeSearchState): void => setResult({ input, state });

    const current = new Map(input.activities.map((a) => [a.id, a.laneIndex]));
    const packed = input.swimlanes
      ? partitionedPackStart(
          input.activities,
          input.edges,
          input.dataDate,
          input.swimlanes.swimlaneOf,
        )
      : new Map(current);
    if (!input.swimlanes) for (const c of input.packChanges) packed.set(c.id, c.laneIndex);
    const drawn = drawnCount(input.activities);
    const bounded = drawn > OPTIMISE_MAX_ACTIVITIES;

    const starts = searchStartsOf(input);
    let tidyEvaluations = 0;
    const progress = (base: number) => (n: number) => {
      if (!signal.aborted) setState({ kind: 'computing', evaluations: base + n, starts });
    };

    void (async () => {
      try {
        // One table for both runs: the lanes change between them, never the text.
        const widths = textWidthTable(input.activities, input.textToggles);
        let tidy: ArrangeOutcome | null = null;
        // The diagram as it stands, scored. Tidy's seed is exactly that, so it comes for free when
        // Tidy runs; when it is bounded, one evaluation with no search supplies it.
        let before: LayoutObjective;
        if (bounded) {
          const r = await runOptimiseLayout(arrangeRequest(input, current, { passes: 0 }, widths), {
            signal,
          });
          before = r.seed;
        } else {
          const r = await runOptimiseLayout(arrangeRequest(input, current, {}, widths), {
            signal,
            onProgress: progress(0),
          });
          tidyEvaluations = r.evaluations;
          before = r.seed;
          tidy = { changes: changesBetween(input.activities, r.lanes), before, after: r.final };
        }
        const fixed = overlapFixLanes(input);
        const fixedChanges = changesBetween(input.activities, fixed);
        const overlaps: ArrangeOutcome = {
          changes: fixedChanges,
          before,
          after:
            fixedChanges.length === 0
              ? before
              : (
                  await runOptimiseLayout(arrangeRequest(input, fixed, { passes: 0 }, widths), {
                    signal,
                  })
                ).seed,
        };
        const { requests } = relayoutRuns(input, current, packed, widths);
        const results = await runOptimiseLayoutPool(requests, {
          signal,
          onProgress: progress(tidyEvaluations),
        });
        const r = results[pickBestStart(results)]!;
        // Re-layout's own seed is the pack, so its "before" is the diagram's, never the pack's.
        const relayout: ArrangeOutcome = {
          changes: changesBetween(input.activities, r.lanes),
          before,
          after: r.final,
        };
        if (!signal.aborted) {
          setState({
            kind: 'ready',
            overlaps,
            tidy,
            relayout,
            bounded: bounded ? { drawn, limit: OPTIMISE_MAX_ACTIVITIES } : null,
          });
        }
      } catch (error) {
        if (signal.aborted) return;
        setState({
          kind: 'error',
          message: error instanceof Error ? error.message : 'The layout could not be worked out.',
        });
      }
    })();

    return () => controller.abort();
  }, [open, input]);

  return result !== null && result.input === input
    ? result.state
    : { kind: 'computing', evaluations: 0, starts: input === null ? 1 : searchStartsOf(input) };
}

/** The starts Re-layout will run for this plan: one outside the search limit, else the multi-start set. */
function searchStartsOf(input: ArrangeSearchInput): number {
  const drawn = drawnCount(input.activities);
  return drawn > OPTIMISE_MAX_ACTIVITIES ? 1 : relayoutStartIds(drawn).length;
}
