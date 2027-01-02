import type { Point } from '../geometry';

/**
 * **Where a wrapped name's first line may go** (NetPoint grammar M4-T2, spec §4.2 G7 and §4.13 A4).
 * The first line sits in the pad above the name row, and it is drawn only where its box meets no
 * routed link segment. The segments are bucketed by lane once per frame, lazily, on the first name
 * that would truncate, so a frame whose names all fit builds nothing and tests nothing (FC-G7's
 * wrap-candidate bound). Extracted from `paint.ts` at the M6 gate pass so that bound can be counted:
 * it was stated in a comment and asserted nowhere.
 *
 * The lane above is tested as well as the name's own, because the box is inflated by `padY` (half a
 * gap-label chip), and a gap label or lag plate on a gutter leg reaches that far either side of it.
 */
export interface WrapClearance {
  /** True where a first line of width `w`, centred at (`cx`, `y`) with line height `lineH`, meets no routed segment. */
  clear(lane: number, cx: number, w: number, y: number, lineH: number): boolean;
  /**
   * The centre nearest `cx`, within `[min, max]`, where the box is `gap` clear of every link crossing
   * its line, or `cx` itself where there is none (or nothing crosses it).
   */
  nudge(
    lane: number,
    cx: number,
    w: number,
    y: number,
    lineH: number,
    range: { min: number; max: number },
  ): number;
  /** True where a link passes through the box of a text of width `w` centred at (`cx`, `y`). */
  crossed(lane: number, cx: number, w: number, y: number, lineH: number): boolean;
  /** How many times the segment index was built (at most once) and how many segments were tested. */
  readonly stats: { builds: number; tests: number };
}

export function createWrapClearance(
  lines: () => Iterable<readonly Point[]>,
  laneOfY: (y: number) => number,
  padY: number,
): WrapClearance {
  const stats = { builds: 0, tests: 0 };
  let byLane: Map<number, [Point, Point][]> | null = null;
  const near = (lane: number): readonly [Point, Point][] => {
    if (byLane === null) {
      stats.builds += 1;
      byLane = new Map();
      for (const line of lines()) {
        for (let k = 1; k < line.length; k += 1) {
          const a = line[k - 1]!;
          const b = line[k]!;
          for (let l = laneOfY(Math.min(a.y, b.y)); l <= laneOfY(Math.max(a.y, b.y)); l += 1) {
            const bucket = byLane.get(l);
            if (bucket) bucket.push([a, b]);
            else byLane.set(l, [[a, b]]);
          }
        }
      }
    }
    return byLane.get(lane) ?? [];
  };
  const meets = (
    lane: number,
    cx: number,
    w: number,
    y: number,
    lineH: number,
    pad: number,
  ): boolean => {
    const x0 = cx - w / 2;
    const x1 = cx + w / 2;
    const y0 = y - lineH / 2 - pad;
    const y1 = y + lineH / 2 + pad;
    for (const l of [lane - 1, lane]) {
      for (const [a, b] of near(l)) {
        stats.tests += 1;
        if (Math.max(a.x, b.x) < x0 || Math.min(a.x, b.x) > x1) continue;
        if (Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
        return true;
      }
    }
    return false;
  };
  return {
    stats,
    nudge(lane, cx, w, y, lineH, { min, max }) {
      const GAP = 3;
      const y0 = y - lineH / 2;
      const y1 = y + lineH / 2;
      const reach = w / 2 + GAP;
      const blocked: [number, number][] = [];
      // The lane above too: a leg down to this row can end inside the name's own line.
      for (const l of [lane - 1, lane]) {
        for (const [a, b] of near(l)) {
          stats.tests += 1;
          if (Math.max(a.y, b.y) < y0 || Math.min(a.y, b.y) > y1) continue;
          const left = Math.min(a.x, b.x) - reach;
          const right = Math.max(a.x, b.x) + reach;
          if (right > min && left < max) blocked.push([left, right]);
        }
      }
      const free = (x: number): boolean => blocked.every(([l, r]) => x <= l || x >= r);
      if (free(cx)) return cx;
      let best = cx;
      let cost = Infinity;
      for (const x of blocked.flat()) {
        if (x < min || x > max || Math.abs(x - cx) >= cost || !free(x)) continue;
        best = x;
        cost = Math.abs(x - cx);
      }
      return best;
    },
    clear: (lane, cx, w, y, lineH) => !meets(lane, cx, w, y, lineH, padY),
    crossed: (lane, cx, w, y, lineH) => meets(lane, cx, w, y, lineH, 0),
  };
}
