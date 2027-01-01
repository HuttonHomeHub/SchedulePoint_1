import type { DependencyType } from '@repo/types';

import { hitTest } from '../render/hit-test';
import type { LinkLine } from '../render/paint';
import {
  activityRect,
  type Point,
  type Rect,
  type RenderActivity,
  type Viewport,
} from '../render/render-model';

import type { GestureState } from './gesture-machine';

/**
 * The line from a picked predecessor to where the link would go: the bar under the pointer, at the end
 * this type of link joins, or the pointer itself over empty ground. Null outside a link pick.
 */
export function linkLineOf(
  state: GestureState,
  point: Point | null,
  view: Viewport,
  activities: readonly RenderActivity[],
  dataDate: string,
  type: DependencyType,
): LinkLine | null {
  if (state.kind !== 'linkPicking' || point === null) return null;
  const rectOf = (id: string): Rect | null => {
    const found = activities.find((a) => a.id === id);
    return found ? activityRect(found, view, dataDate) : null;
  };
  const source = rectOf(state.predecessorId);
  if (source === null) return null;
  const end = (rect: Rect, finish: boolean): Point => ({
    x: finish ? rect.x + rect.w : rect.x,
    y: rect.y + rect.h / 2,
  });
  const overId = hitTest(activities, point, view, dataDate);
  const over = overId !== null && overId !== state.predecessorId ? rectOf(overId) : null;
  return {
    from: end(source, type === 'FS' || type === 'FF'),
    to: over ? end(over, type === 'FF' || type === 'SF') : point,
    target: over,
  };
}

/** How near an edge a drag starts to scroll, and how fast it may go, in px a frame. */
const EDGE_SCROLL_ZONE_PX = 32;
const EDGE_SCROLL_MAX_PX = 12;

/** How far to pan this frame for a pointer at `at` along an axis `length` long: 0 away from its ends. */
export function edgeScrollSpeed(at: number, length: number): number {
  if (length <= EDGE_SCROLL_ZONE_PX * 4) return 0;
  const depth = (into: number): number =>
    Math.min(1, Math.max(0, into) / EDGE_SCROLL_ZONE_PX) * EDGE_SCROLL_MAX_PX;
  if (at < EDGE_SCROLL_ZONE_PX) return depth(EDGE_SCROLL_ZONE_PX - at);
  if (at > length - EDGE_SCROLL_ZONE_PX) return -depth(at - (length - EDGE_SCROLL_ZONE_PX));
  return 0;
}

/** How near a click must come to a link's line to be on it. */
const LINK_HIT_PX = 6;

/** The link whose drawn line is nearest `point`, within reach of a click, or null. */
export function hitTestLink(
  lines: ReadonlyMap<{ id?: string | undefined }, readonly Point[]>,
  point: Point,
): string | null {
  let best: string | null = null;
  let nearest = LINK_HIT_PX;
  for (const [edge, line] of lines) {
    if (edge.id === undefined) continue;
    for (let i = 1; i < line.length; i += 1) {
      const a = line[i - 1]!;
      const b = line[i]!;
      const lengthSquared = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
      const along =
        lengthSquared === 0
          ? 0
          : Math.max(
              0,
              Math.min(
                1,
                ((point.x - a.x) * (b.x - a.x) + (point.y - a.y) * (b.y - a.y)) / lengthSquared,
              ),
            );
      const distance = Math.hypot(
        point.x - (a.x + along * (b.x - a.x)),
        point.y - (a.y + along * (b.y - a.y)),
      );
      if (distance <= nearest) {
        nearest = distance;
        best = edge.id;
      }
    }
  }
  return best;
}
