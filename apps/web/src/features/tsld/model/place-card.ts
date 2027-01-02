import { rectsIntersect, type Point, type Rect } from '../render/render-model';

/** Kept clear around what a card must not cover: a bar's name and dates sit above and below it. */
const CLEAR_PX = 26;
const EDGE_PX = 8;

/**
 * Where to put a card about two bars so that it covers neither, if the diagram has room: under them,
 * then over, then to either side. With no such place, as near under them as it fits. Canvas pixels.
 */
export function placeCardClearOf(
  bars: readonly Rect[],
  card: { w: number; h: number },
  area: { w: number; h: number },
): Point {
  const clamp = (value: number, size: number, within: number): number =>
    Math.max(EDGE_PX, Math.min(value, within - size - EDGE_PX));
  const inside = (at: Point): Point => ({
    x: clamp(at.x, card.w, area.w),
    y: clamp(at.y, card.h, area.h),
  });
  const shown = bars.filter(
    (bar) => bar.x < area.w && bar.x + bar.w > 0 && bar.y < area.h && bar.y + bar.h > 0,
  );
  if (shown.length === 0) return inside({ x: (area.w - card.w) / 2, y: (area.h - card.h) / 2 });
  const left = Math.min(...shown.map((bar) => Math.max(bar.x, 0)));
  const right = Math.max(...shown.map((bar) => Math.min(bar.x + bar.w, area.w)));
  const top = Math.min(...shown.map((bar) => bar.y));
  const bottom = Math.max(...shown.map((bar) => bar.y + bar.h));
  const middle = (left + right - card.w) / 2;
  const places = [
    { x: middle, y: bottom + CLEAR_PX },
    { x: middle, y: top - card.h - CLEAR_PX },
    { x: right + CLEAR_PX, y: top },
    { x: left - card.w - CLEAR_PX, y: top },
  ].map(inside);
  const covers = (at: Point): boolean =>
    shown.some((bar) => rectsIntersect({ ...at, ...card }, bar));
  return places.find((at) => !covers(at)) ?? places[0]!;
}
