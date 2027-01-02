import type { Ctx2D } from './ctx-2d';
import {
  activityRect,
  dayAtScreenX,
  isMilestone,
  LANE_HEIGHT,
  type Point,
  type RenderActivity,
  screenXOfDay,
  type Size,
  type Viewport,
  worldExtent,
} from './geometry';
import type { TsldPalette, TsldScene } from './paint';
import { calendarBoundaries } from './time-scale';
import { fitToContent } from './viewport';

/**
 * **The whole plan at once** (app review area 4, finding 3; the owner's choice of two drawings). Fit only
 * ever fitted the dates, so a plan of 127 rows opened on thirteen. Here every row is on screen as a thin
 * bar in the colours the diagram is using, with no names or links, which nothing could read at five pixels
 * a row. The time axis is the scene's own, so the ruler above stays true; only the rows are squeezed.
 */
export const OVERVIEW_PAD_PX = 10;
const MIN_BAR_PX = 2;
const FADED = 0.15;

export interface OverviewRows {
  rows: number;
  rowPx: number;
}

export function overviewRows(activities: readonly RenderActivity[], height: number): OverviewRows {
  let last = 0;
  for (const a of activities) if (a.drawnStart !== null) last = Math.max(last, a.laneIndex);
  const rows = last + 1;
  return { rows, rowPx: Math.max(1, height - OVERVIEW_PAD_PX * 2) / rows };
}

const rowTop = (lane: number, { rowPx }: OverviewRows): number => OVERVIEW_PAD_PX + lane * rowPx;

export function paintOverview(
  ctx: Ctx2D,
  scene: TsldScene,
  view: Viewport,
  size: Size,
  palette: TsldPalette,
  dpr: number,
): void {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size.width, size.height);
  const map = overviewRows(scene.activities, size.height);
  const first = Math.floor(dayAtScreenX(0, view));
  const lastDay = Math.ceil(dayAtScreenX(size.width, view));
  const rule = (days: Iterable<number>, ink: string, dash: number[]): void => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 1;
    ctx.setLineDash(dash);
    ctx.beginPath();
    for (const day of days) {
      const x = Math.round(screenXOfDay(day, view)) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, size.height);
    }
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const bounds = calendarBoundaries(first, lastDay, scene.dataDate);
  // Dashed months and solid years, as the scene draws them.
  rule(bounds.months, palette.gridLineMonth, [3, 3]);
  rule(bounds.years, palette.gridLineYear, []);
  for (const swimlane of scene.swimlaneMarks?.extents.slice(1) ?? []) {
    const y = Math.round(rowTop(swimlane.firstLane, map)) + 0.5;
    ctx.strokeStyle = palette.swimlaneRule;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(size.width, y);
    ctx.stroke();
  }

  const thick = Math.max(MIN_BAR_PX, Math.min(8, map.rowPx * 0.62));
  const paint = (a: RenderActivity): void => {
    // The scene's own rectangle for x, so a bar here is under the same dates as the bar it stands for.
    const rect = activityRect(a, view, scene.dataDate);
    if (!rect || rect.x > size.width || rect.x + rect.w < 0) return;
    const middle = rowTop(a.laneIndex, map) + map.rowPx / 2;
    const summary = a.type === 'WBS_SUMMARY';
    ctx.globalAlpha = scene.dimmedIds?.has(a.id) ? FADED : summary ? 0.5 : 1;
    ctx.fillStyle =
      scene.barFill?.get(a.id) ??
      (a.isCritical ? palette.critical : a.isNearCritical ? palette.nearCritical : palette.bar);
    if (isMilestone(a.type)) {
      const half = Math.max(2, thick * 0.7);
      ctx.fillRect(rect.x + rect.w / 2 - half, middle - half, half * 2, half * 2);
      return;
    }
    const h = summary ? 1 : thick;
    const w = Math.max(1.5, rect.w - 1);
    ctx.fillRect(rect.x, middle - h / 2, w, h);
    const done = (a.percentComplete ?? 0) / 100;
    if (done > 0 && !summary) {
      ctx.fillStyle = palette.labelInside;
      ctx.fillRect(rect.x, middle - h / 2, w * done, h);
    }
  };
  // Summaries beneath the work they hold, and critical work last, so neither hides what matters.
  const rank = (a: RenderActivity): number => (a.type === 'WBS_SUMMARY' ? 0 : a.isCritical ? 2 : 1);
  for (const a of [...scene.activities].sort((x, y) => rank(x) - rank(y))) paint(a);
  ctx.globalAlpha = 1;

  const line = (day: number, ink: string, dash: number[]): void => {
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(screenXOfDay(day, view), 0);
    ctx.lineTo(screenXOfDay(day, view), size.height);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  if (scene.dataDateLine) line(0, palette.dataDate, []);
  if ((scene.view?.today ?? true) && scene.todayOffset != null)
    line(scene.todayOffset + (scene.todayFraction ?? 0), palette.today, [4, 3]);
  ctx.lineWidth = 1;
}

/** The row and day at a point, and the activity there. */
export function overviewAt(
  activities: readonly RenderActivity[],
  point: Point,
  view: Viewport,
  height: number,
  dataDate: string,
): { lane: number; day: number; id: string | null } {
  const map = overviewRows(activities, height);
  const lane = Math.min(
    map.rows - 1,
    Math.max(0, Math.floor((point.y - OVERVIEW_PAD_PX) / map.rowPx)),
  );
  let id: string | null = null;
  for (const a of activities) {
    if (a.laneIndex !== lane) continue;
    const rect = activityRect(a, view, dataDate);
    // Two pixels either side, or a one-day bar at a year's zoom could not be pointed at.
    if (rect && point.x >= rect.x - 2 && point.x <= rect.x + rect.w + 2) id = a.id;
  }
  return { lane, day: dayAtScreenX(point.x, view), id };
}

/**
 * What a press of Fit shows. What matches, where a filter, a search, critical only or isolate is on, and
 * else the plan: with all its rows when they fit, as the squeezed overview when they do not, and from the
 * overview the dates alone at reading size.
 */
export function planFit(args: {
  activities: readonly RenderActivity[];
  dimmedIds: ReadonlySet<string> | undefined;
  size: Size;
  dataDate: string;
  maxPxPerDay: number;
  fromOverview: boolean;
}): { view: Viewport; overview: boolean } {
  const { activities, dimmedIds, size, dataDate, maxPxPerDay, fromOverview } = args;
  const matching = dimmedIds
    ? activities.filter((a) => a.drawnStart !== null && !dimmedIds.has(a.id))
    : [];
  const targets = matching.length > 0 ? matching : activities;
  const view = fitToContent(targets, size, dataDate, maxPxPerDay);
  const extent = worldExtent(targets, dataDate);
  if (extent === null) return { view, overview: false };
  const top = Math.min(...targets.filter((a) => a.drawnStart !== null).map((a) => a.laneIndex));
  const from = matching.length > 0 ? top : 0;
  const framed = { ...view, originY: view.originY - from * LANE_HEIGHT };
  const fits = (extent.maxLane - from + 1) * LANE_HEIGHT + view.originY <= size.height;
  return { view: framed, overview: !fits && !fromOverview };
}

/** True when nothing of the plan is in the window, so there is no telling which way it lies. */
export function isOffPlan(
  extent: { minDay: number; maxDay: number; maxLane: number } | null,
  view: Viewport,
  size: Size,
): boolean {
  if (extent === null || size.width <= 1) return false;
  const bottom = view.originY + (extent.maxLane + 1) * LANE_HEIGHT;
  return (
    screenXOfDay(extent.maxDay, view) < 0 ||
    screenXOfDay(extent.minDay, view) > size.width ||
    bottom < 0 ||
    view.originY > size.height
  );
}

/** The nearest view of the plan from one that has left it, at the same scale. */
export function backToPlan(
  extent: { minDay: number; maxDay: number; maxLane: number },
  view: Viewport,
  size: Size,
): Viewport {
  const clamp = (v: number, low: number, high: number): number =>
    low > high ? (low + high) / 2 : Math.min(high, Math.max(low, v));
  const edge = 32;
  // Each origin is held where the plan's far edge is just inside the window.
  return {
    ...view,
    originX: clamp(
      view.originX,
      Math.min(edge, size.width - edge) - extent.maxDay * view.pxPerDay + size.width / 3,
      size.width - edge - extent.minDay * view.pxPerDay - size.width / 3,
    ),
    originY: clamp(
      view.originY,
      size.height / 2 - (extent.maxLane + 1) * LANE_HEIGHT,
      Math.min(edge, size.height / 2),
    ),
  };
}
