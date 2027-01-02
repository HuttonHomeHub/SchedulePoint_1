import { daysBetween, screenXOfDay, type Size, type Viewport } from './render-model';

/**
 * The pure, renderer-agnostic **WBS band geometry** (ADR-0063). It projects the plan's WBS groups —
 * real `WBS_SUMMARY` rollups and the one derived "Unassigned" bucket — onto the **same time axis**
 * the scene and the ruler use, so the band's bars can never drift from the diagram columns beneath
 * them.
 *
 * No canvas, no DOM, no React, and **no schedule arithmetic**: a real summary's dates arrive
 * already computed by the engine, and the derived bucket's span was already reduced by
 * `features/wbs/model/wbs-groups.ts`. This module only decides where a span lands in pixels.
 *
 * The load-bearing property is the ADR-0049 one, restated: a bar's left edge is
 * `screenXOfDay(daysBetween(dataDate, start), view)` — **the very expression the scene uses**,
 * imported verbatim rather than re-derived. Alignment is definitional, not approximated. A test
 * asserts a band bar's left edge equals the scene's for the same viewport and the same date.
 */

/** How many nesting levels the band renders, stacked (ADR-0063 §3). Depth 0 is the outermost. */
export const WBS_BAND_MAX_DEPTH = 2;

/**
 * Whether a group at this depth is one the band draws — the **one** expression of the ADR-0063 §3 cap.
 *
 * It is a named export rather than an inline comparison because it has a THIRD caller outside this
 * module: the host's scene filter. The cap only holds together if "the band draws it" and "the scene
 * stops drawing it" are the same predicate; when they were two, a summary past the cap was dropped by
 * the scene and skipped by the band, so it rendered nowhere at all — while this file's own docblock
 * said it stayed in the diagram.
 */
export function isWithinBandDepth(depth: number, deepest = WBS_BAND_MAX_DEPTH): boolean {
  return depth >= 0 && depth <= deepest;
}

/**
 * The most sub-rows the band takes, about a fifth of a laptop's diagram. Groups of one level that overlap
 * in time take a row each, because drawn in one they covered each other and their names ran together (app
 * review area 4, finding 8). A level that would go past this stays in the diagram as ordinary bars, and so
 * does everything below it: a level half in the band and half out would say neither.
 */
export const WBS_BAND_MAX_ROWS = 6;

export interface WbsBandRows {
  /** The deepest level the band draws; -1 when it draws none. */
  deepest: number;
  /** Each drawn group's sub-row. */
  rowOf: ReadonlyMap<WbsBandGroup, number>;
  rows: number;
}

/** Which levels the band draws and the row of each group, from the plan's dates and never the viewport. */
export function packBandRows(groups: readonly WbsBandGroup[]): WbsBandRows {
  const rowOf = new Map<WbsBandGroup, number>();
  let rows = 0;
  let deepest = -1;
  const depths = [...new Set(groups.map((g) => g.depth))]
    .filter((depth) => isWithinBandDepth(depth))
    .sort((a, b) => a - b);
  for (const depth of depths) {
    const level = groups.filter((g) => g.depth === depth);
    /** The last day taken in each of this level's rows. */
    const ends: string[] = [];
    const local = new Map<WbsBandGroup, number>();
    const dated = level
      .filter((g) => g.start !== null && g.finish !== null)
      .sort((a, b) => (a.start! < b.start! ? -1 : a.start! > b.start! ? 1 : 0));
    for (const group of dated) {
      let row = ends.findIndex((end) => end < group.start!);
      if (row === -1) row = ends.length;
      ends[row] = group.finish!;
      local.set(group, row);
    }
    const height = Math.max(1, ends.length);
    // The outermost level is always drawn: a band with nothing in it is a switch that does nothing.
    if (rows > 0 && rows + height > WBS_BAND_MAX_ROWS) break;
    for (const [group, row] of local) rowOf.set(group, rows + row);
    rows += height;
    deepest = depth;
  }
  return { deepest, rowOf, rows };
}

/** One stacked sub-row's height, in CSS px. */
export const WBS_BAND_ROW_HEIGHT = 16;

/** Vertical gap between stacked sub-rows, in CSS px. */
export const WBS_BAND_ROW_GAP = 2;

/** Padding above the first sub-row and below the last, in CSS px. */
export const WBS_BAND_PAD_Y = 4;

/** Minimum bar width so a one-day group is still visible at a coarse zoom. */
const MIN_BAR_WIDTH_PX = 2;

/** A group to place on the band. `depth` 0 is outermost; `id` is `null` for the derived bucket. */
export interface WbsBandGroup {
  /** The summary's activity id, or `null` for the derived "Unassigned" bucket — which has none,
   * because it is not in the database. Callers use `null` to refuse selection (ADR-0063 §7). */
  id: string | null;
  label: string;
  depth: number;
  start: string | null;
  finish: string | null;
}

/** A placed band bar in band-canvas-local coordinates. */
export interface WbsBandBar {
  id: string | null;
  label: string;
  depth: number;
  x: number;
  w: number;
  y: number;
  h: number;
}

/** The height `rows` sub-rows take: `0` for none, so the canvas reserves nothing (the band-off parity path). */
export function wbsBandHeight(rows: number): number {
  if (rows <= 0) return 0;
  return WBS_BAND_PAD_Y * 2 + rows * WBS_BAND_ROW_HEIGHT + (rows - 1) * WBS_BAND_ROW_GAP;
}

/**
 * Place the band's bars for the current viewport.
 *
 * Three things are excluded, each for its own reason:
 *
 * - **Deeper than the band goes** ({@link packBandRows}) — it keeps today's treatment in the scene (ADR-0063 §3), so it is not
 *   lost: a depth-3 summary is still an ordinary bar in the diagram and still an option in the
 *   parallel listbox. (An earlier draft of this comment claimed the band carried an accessible
 *   description saying the cap exists; it never did, and asserting a UX property that has not
 *   shipped is the drift ADR-0058 exists to stop. If that description is wanted, build it — do not
 *   describe it here.)
 * - **No span** — a group whose members are all uncalculated has no dates. Drawing a bar at an
 *   invented position would state a schedule the engine has not produced.
 * - **Entirely off-surface** — the viewport cull, mirroring the scene's.
 *
 * `y` comes from {@link packBandRows}, which the band's height is read from too, so the two cannot disagree.
 */
export function wbsBandBars(
  groups: readonly WbsBandGroup[],
  dataDate: string,
  view: Viewport,
  size: Size,
): WbsBandBar[] {
  const { rowOf } = packBandRows(groups);

  const bars: WbsBandBar[] = [];
  for (const group of groups) {
    const row = rowOf.get(group);
    if (row === undefined || group.start === null || group.finish === null) continue;
    const x1 = screenXOfDay(daysBetween(dataDate, group.start), view);
    // Inclusive finish (ADR-0023): the bar covers the finish day, so it ends at the START of the
    // following day — the same convention the scene's bars use.
    const x2 = screenXOfDay(daysBetween(dataDate, group.finish) + 1, view);
    if (x2 <= 0 || x1 >= size.width) continue;
    bars.push({
      id: group.id,
      label: group.label,
      depth: group.depth,
      x: x1,
      w: Math.max(MIN_BAR_WIDTH_PX, x2 - x1),
      y: WBS_BAND_PAD_Y + row * (WBS_BAND_ROW_HEIGHT + WBS_BAND_ROW_GAP),
      h: WBS_BAND_ROW_HEIGHT,
    });
  }
  return bars;
}

/**
 * The band bar at a band-local point, or `null`. Later bars win, matching the paint order, so a
 * deeper bar drawn over a shallower one is the one you hit.
 *
 * A bar with a `null` id is still returned; **refusing to select it is the caller's job**, because
 * the caller is the one that knows selection means "hand this activity id to the host". Returning
 * it lets the hit-test stay a pure geometric question, and lets a future affordance (a tooltip,
 * say) act on the bucket without re-deriving the geometry.
 */
export function wbsBandHitTest(
  bars: readonly WbsBandBar[],
  x: number,
  y: number,
): WbsBandBar | null {
  for (let i = bars.length - 1; i >= 0; i -= 1) {
    const bar = bars[i]!;
    if (x >= bar.x && x < bar.x + bar.w && y >= bar.y && y < bar.y + bar.h) return bar;
  }
  return null;
}

/*
 * `wbsBandBarAnchor` lived here until 2026-08-13. It existed for one reason: the selection-actions
 * bar floated, anchored to the selected activity's rect, and a summary is not in the scene when the
 * band is on (ADR-0063 §4) — so the anchor went null and the bar hid itself, taking Dissolve/Edit/
 * Delete out of the tab order for exactly the objects the band exists to show. The bar no longer
 * floats (workspace-chrome M3), so there is no anchor, no per-frame geometry, and nothing for this
 * to compute. Deleted with its caller rather than left behind: a function whose only remaining
 * caller is its own test is the shape ADR-0081 records W5 shipping.
 */
