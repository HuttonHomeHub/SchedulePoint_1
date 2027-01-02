import { describe, expect, it } from 'vitest';

import { daysBetween, screenXOfDay, type Size, type Viewport } from './render-model';
import {
  packBandRows,
  WBS_BAND_MAX_DEPTH,
  WBS_BAND_MAX_ROWS,
  WBS_BAND_PAD_Y,
  WBS_BAND_ROW_GAP,
  WBS_BAND_ROW_HEIGHT,
  wbsBandBars,
  wbsBandHeight,
  wbsBandHitTest,
  type WbsBandGroup,
} from './wbs-band';

const DATA_DATE = '2026-03-02';
const view: Viewport = { pxPerDay: 10, originX: 0, originY: 0 };
const size: Size = { width: 800, height: 400 };

const group = (over: Partial<WbsBandGroup> & { label: string }): WbsBandGroup => ({
  id: over.label,
  depth: 0,
  start: '2026-03-02',
  finish: '2026-03-06',
  ...over,
});

describe('wbsBandHeight', () => {
  it('is zero for no rendered depths — the canvas reserves nothing', () => {
    expect(wbsBandHeight(0)).toBe(0);
  });

  it('grows one sub-row at a time', () => {
    expect(wbsBandHeight(1)).toBe(WBS_BAND_PAD_Y * 2 + WBS_BAND_ROW_HEIGHT);
    expect(wbsBandHeight(2)).toBe(wbsBandHeight(1) + WBS_BAND_ROW_HEIGHT + WBS_BAND_ROW_GAP);
  });

  it('treats a negative count as none', () => {
    expect(wbsBandHeight(-3)).toBe(0);
  });
});

describe('packBandRows', () => {
  const at = (label: string, depth: number, start: string, finish: string): WbsBandGroup =>
    group({ label, depth, start, finish });
  const rowsOf = (groups: WbsBandGroup[]): (number | undefined)[] => {
    const { rowOf } = packBandRows(groups);
    return groups.map((g) => rowOf.get(g));
  };

  it('puts groups that follow one another in one row', () => {
    const groups = [at('a', 0, '2026-03-02', '2026-03-06'), at('b', 0, '2026-03-07', '2026-03-10')];
    expect(rowsOf(groups)).toEqual([0, 0]);
  });

  // Drawn in one row they covered each other and their names ran together (app review area 4).
  it('gives groups that overlap in time a row each', () => {
    const groups = [
      at('a', 0, '2026-03-02', '2026-03-20'),
      at('b', 0, '2026-03-10', '2026-03-30'),
      at('c', 0, '2026-03-25', '2026-04-10'),
    ];
    expect(rowsOf(groups)).toEqual([0, 1, 0]);
  });

  it('starts each level under the whole of the one above it', () => {
    const groups = [
      at('a', 0, '2026-03-02', '2026-03-20'),
      at('b', 0, '2026-03-10', '2026-03-30'),
      at('inside', 1, '2026-03-02', '2026-03-06'),
    ];
    expect(rowsOf(groups)).toEqual([0, 1, 2]);
  });

  it('leaves a level that would not fit to the diagram, and everything below it', () => {
    const blocks = Array.from({ length: WBS_BAND_MAX_ROWS }, (_, i) =>
      at(`block ${String(i)}`, 1, '2026-03-02', '2026-06-30'),
    );
    const groups = [
      at('plan', 0, '2026-03-02', '2026-06-30'),
      ...blocks,
      at('level', 2, '2026-03-02', '2026-03-06'),
    ];
    const packed = packBandRows(groups);
    expect(packed.deepest).toBe(0);
    expect(packed.rows).toBe(1);
    expect(wbsBandBars(groups, DATA_DATE, view, size).map((b) => b.label)).toEqual(['plan']);
  });

  it('never draws past the depth cap, and always draws the outermost level', () => {
    const many = Array.from({ length: 9 }, (_, i) =>
      at(`top ${String(i)}`, 0, '2026-03-02', '2026-06-30'),
    );
    expect(packBandRows(many).deepest).toBe(0);
    expect(packBandRows([group({ label: 'deep', depth: WBS_BAND_MAX_DEPTH + 1 })]).deepest).toBe(
      -1,
    );
  });
});

describe('wbsBandBars', () => {
  /**
   * The module's central promise (ADR-0063 §1, the ADR-0049 co-alignment property restated): a
   * band bar's left edge is the *same expression* the scene uses for the same date and viewport.
   * If this ever fails, the band and the diagram beneath it disagree about where a day is — a
   * drift visible to nobody until a planner reads a date off the band.
   */
  it('places a bar’s left edge exactly where the scene would', () => {
    const [bar] = wbsBandBars([group({ label: 'Substructure' })], DATA_DATE, view, size);
    expect(bar?.x).toBe(screenXOfDay(daysBetween(DATA_DATE, '2026-03-02'), view));
  });

  it('holds co-alignment under a panned, zoomed viewport', () => {
    // Panned far enough to be a real test of the affine, but not so far the bar is culled —
    // the cull is a separate property with its own tests below.
    const panned: Viewport = { pxPerDay: 3.7, originX: -100.5, originY: 0 };
    const [bar] = wbsBandBars(
      [group({ label: 'x', start: '2026-04-13', finish: '2026-04-17' })],
      DATA_DATE,
      panned,
      size,
    );
    expect(bar?.x).toBe(screenXOfDay(daysBetween(DATA_DATE, '2026-04-13'), panned));
  });

  // Inclusive finish (ADR-0023) — the same convention the scene's bars use, so a five-day group
  // covers five day-columns rather than four.
  it('spans the finish day inclusively', () => {
    const [bar] = wbsBandBars(
      [group({ label: 'x', start: '2026-03-02', finish: '2026-03-06' })],
      DATA_DATE,
      view,
      size,
    );
    expect(bar?.w).toBe(5 * view.pxPerDay);
  });

  it('gives a one-day group a visible width at a coarse zoom', () => {
    const coarse: Viewport = { pxPerDay: 0.4, originX: 0, originY: 0 };
    const [bar] = wbsBandBars(
      [group({ label: 'x', start: '2026-03-02', finish: '2026-03-02' })],
      DATA_DATE,
      coarse,
      size,
    );
    expect(bar?.w).toBeGreaterThanOrEqual(2);
  });

  it('stacks depths into sub-rows, deepest lowest', () => {
    const bars = wbsBandBars(
      [group({ label: 'outer', depth: 0 }), group({ label: 'inner', depth: 1 })],
      DATA_DATE,
      view,
      size,
    );
    const byLabel = new Map(bars.map((b) => [b.label, b.y]));
    expect(byLabel.get('outer')).toBe(WBS_BAND_PAD_Y);
    expect(byLabel.get('inner')).toBe(WBS_BAND_PAD_Y + WBS_BAND_ROW_HEIGHT + WBS_BAND_ROW_GAP);
  });

  // The sub-row is the depth's POSITION among those present, not the depth number — so a band
  // showing only depth-2 groups does not leave two empty rows above them.
  it('packs the rendered depths from the top, whatever their numbers', () => {
    const bars = wbsBandBars([group({ label: 'deep', depth: 2 })], DATA_DATE, view, size);
    expect(bars[0]?.y).toBe(WBS_BAND_PAD_Y);
  });

  it('draws nothing for a group with no computed span', () => {
    const bars = wbsBandBars(
      [group({ label: 'x', start: null, finish: null })],
      DATA_DATE,
      view,
      size,
    );
    expect(bars).toEqual([]);
  });

  it('culls a group entirely off the surface, either side', () => {
    const far = group({ label: 'far', start: '2029-01-01', finish: '2029-01-05' });
    const behind = group({ label: 'behind', start: '2020-01-01', finish: '2020-01-05' });
    expect(wbsBandBars([far, behind], DATA_DATE, view, size)).toEqual([]);
  });

  it('keeps a group that straddles the left edge', () => {
    const straddling = group({ label: 'x', start: '2026-02-01', finish: '2026-03-10' });
    const bars = wbsBandBars([straddling], DATA_DATE, view, size);
    expect(bars).toHaveLength(1);
    expect(bars[0]!.x).toBeLessThan(0);
  });

  it('carries a null id through for the derived bucket', () => {
    const bars = wbsBandBars([group({ label: 'Unassigned', id: null })], DATA_DATE, view, size);
    expect(bars[0]?.id).toBeNull();
  });
});

describe('wbsBandHitTest', () => {
  const bars = wbsBandBars(
    [group({ label: 'outer', depth: 0 }), group({ label: 'inner', depth: 1 })],
    DATA_DATE,
    view,
    size,
  );

  it('finds the bar under a point', () => {
    expect(wbsBandHitTest(bars, 5, WBS_BAND_PAD_Y + 2)?.label).toBe('outer');
  });

  it('returns null in the gap between sub-rows', () => {
    expect(wbsBandHitTest(bars, 5, WBS_BAND_PAD_Y + WBS_BAND_ROW_HEIGHT + 1)).toBeNull();
  });

  it('returns null past a bar’s right edge', () => {
    const right = bars[0]!.x + bars[0]!.w;
    expect(wbsBandHitTest(bars, right + 1, WBS_BAND_PAD_Y + 2)).toBeNull();
  });

  // The hit-test stays a purely geometric question; refusing to SELECT a bucket is the caller's
  // job, because the caller is the one that knows selection means handing over an activity id.
  it('still returns the derived bucket — refusing it is the caller’s job', () => {
    const bucket = wbsBandBars([group({ label: 'Unassigned', id: null })], DATA_DATE, view, size);
    expect(wbsBandHitTest(bucket, 5, WBS_BAND_PAD_Y + 2)?.id).toBeNull();
  });
});

/**
 * The **M6 review's blocking finding**, reduced to arithmetic.
 *
 * A summary leaves the SCENE when the band is on (ADR-0063 §4), so the floating selection bar's
 * anchor — which looks the selection up among the painted activities — found nothing for it, went
 * `null`, and the bar hid itself with `visibility: hidden`. That took Dissolve, Edit and Delete out
 * of both the picture and the tab order for exactly the objects the band exists to show: turning
 * the band on silently disabled the canvas's own actions on every phase.
 *
 * The sign is the part worth pinning. The band canvas is pinned at the ruler and the scene starts a
 * band's height BELOW it, so a band bar sits ABOVE the scene box's own top — a minus, not a plus.
 * Get it wrong and the bar lands a band's height out of place, which reads as a styling wobble.
 */
