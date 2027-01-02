import { describe, expect, it } from 'vitest';

import { LANE_HEIGHT, type RenderActivity, type Viewport } from './geometry';
import {
  backToPlan,
  isOffPlan,
  overviewAt,
  OVERVIEW_PAD_PX,
  overviewRows,
  paintOverview,
  planFit,
} from './overview';
import type { TsldPalette } from './paint';
import { mockCtx } from './test-support/recording-ctx';

/** Every ink the same: these cases ask what is drawn and how strongly, never in which colour. */
const PALETTE = new Proxy({}, { get: () => '#123456' }) as TsldPalette;

const DATA_DATE = '2026-01-01';
const SIZE = { width: 1000, height: 600 };
const VIEW: Viewport = { pxPerDay: 10, originX: 0, originY: 0 };

const bar = (
  id: string,
  laneIndex: number,
  over: Partial<RenderActivity> = {},
): RenderActivity => ({
  id,
  type: 'TASK',
  laneIndex,
  label: id,
  drawnStart: '2026-01-05',
  drawnFinish: '2026-01-14',
  isCritical: false,
  isNearCritical: false,
  ...over,
});
const rows = (n: number): RenderActivity[] =>
  Array.from({ length: n }, (_, i) => bar(`r${String(i)}`, i));

const fit = (over: Partial<Parameters<typeof planFit>[0]>) =>
  planFit({
    activities: rows(127),
    dimmedIds: undefined,
    size: SIZE,
    dataDate: DATA_DATE,
    maxPxPerDay: 200,
    fromOverview: false,
    ...over,
  });

describe('planFit', () => {
  it('squeezes the rows of a plan that does not fit, and goes back to the dates on the next press', () => {
    expect(fit({}).overview).toBe(true);
    expect(fit({ fromOverview: true }).overview).toBe(false);
  });

  it('leaves a plan whose rows fit as it was', () => {
    expect(fit({ activities: rows(5) }).overview).toBe(false);
  });

  it('frames what matches, from its own first row, when that fits', () => {
    const activities = rows(127);
    const keep = new Set(['r60', 'r61']);
    const dimmedIds = new Set(activities.map((a) => a.id).filter((id) => !keep.has(id)));
    const { view, overview } = fit({ activities, dimmedIds });
    expect(overview).toBe(false);
    expect(view.originY + 60 * LANE_HEIGHT).toBeGreaterThanOrEqual(0);
    expect(view.originY + 62 * LANE_HEIGHT).toBeLessThanOrEqual(SIZE.height);
  });

  it('fits the plan when nothing matches, rather than an empty window', () => {
    const activities = rows(3);
    const dimmedIds = new Set(activities.map((a) => a.id));
    expect(fit({ activities, dimmedIds }).view).toEqual(fit({ activities }).view);
  });
});

describe('the squeezed rows', () => {
  it('holds every row inside the height', () => {
    const map = overviewRows(rows(127), 600);
    expect(map.rows).toBe(127);
    expect(OVERVIEW_PAD_PX + map.rowPx * 127).toBeLessThanOrEqual(600);
  });

  it('finds the row, the day and the bar under the pointer', () => {
    const activities = rows(10);
    const { rowPx } = overviewRows(activities, 600);
    const y = OVERVIEW_PAD_PX + rowPx * 4.5;
    expect(overviewAt(activities, { x: 60, y }, VIEW, 600, DATA_DATE)).toEqual({
      lane: 4,
      day: 6,
      id: 'r4',
    });
    expect(overviewAt(activities, { x: 600, y }, VIEW, 600, DATA_DATE).id).toBeNull();
  });

  it('draws one bar a row with no words or links, fading what does not match', () => {
    const ctx = mockCtx();
    const alphas: number[] = [];
    ctx.fillRect.mockImplementation(() => alphas.push(ctx.globalAlpha));
    paintOverview(
      ctx,
      { activities: rows(3), edges: [], dataDate: DATA_DATE, dimmedIds: new Set(['r1', 'r2']) },
      VIEW,
      SIZE,
      PALETTE,
      1,
    );
    expect(alphas.filter((a) => a === 1)).toHaveLength(1);
    expect(alphas.filter((a) => a < 1)).toHaveLength(2);
    expect(ctx.fillText).not.toHaveBeenCalled();
  });
});

describe('finding the way back to the plan', () => {
  const extent = { minDay: 4, maxDay: 14, maxLane: 2 };
  const away: Viewport[] = [
    { ...VIEW, originX: -5000 },
    { ...VIEW, originX: 5000 },
    { ...VIEW, originY: -5000 },
    { ...VIEW, originY: 5000 },
  ];

  it('knows when none of the plan is in the window', () => {
    expect(isOffPlan(extent, VIEW, SIZE)).toBe(false);
    for (const view of away) expect(isOffPlan(extent, view, SIZE)).toBe(true);
    expect(isOffPlan(null, VIEW, SIZE)).toBe(false);
  });

  it('comes back from any side without changing the scale', () => {
    for (const view of away) {
      const back = backToPlan(extent, view, SIZE);
      expect(isOffPlan(extent, back, SIZE)).toBe(false);
      expect(back.pxPerDay).toBe(view.pxPerDay);
    }
  });
});
