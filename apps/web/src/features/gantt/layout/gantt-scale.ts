import { fitPxPerDay } from './bar-geometry';

import { MAX_PX_PER_DAY } from '@/features/tsld/render/geometry';
import type { ZoomLevel } from '@/features/tsld/render/render-model';
import { pxPerDayForPreset } from '@/features/tsld/render/time-scale';

/**
 * How the Gantt's scale is chosen: the whole plan, or the zoom preset shared with the diagram, times
 * how far the reader has stepped in from it.
 *
 * A base and a factor, rather than pixels per day, so a step needs no knowledge of the chart's width
 * and the view keeps its meaning when the window or the table is resized: fitted stays fitted.
 */
export interface GanttScale {
  base: 'fit' | 'preset';
  factor: number;
}

/** The Gantt opens showing the whole plan. */
export const FITTED_GANTT_SCALE: GanttScale = { base: 'fit', factor: 1 };
export const PRESET_GANTT_SCALE: GanttScale = { base: 'preset', factor: 1 };

/** Room kept to the right of the last bar when fitted, so its name has somewhere to go. */
export const FIT_LABEL_ROOM_PX = 150;

const MAX_FACTOR = 64;
const MIN_PRESET_FACTOR = 1 / 16;

/**
 * One step in or out. A fitted chart does not step out: the whole plan is already on screen, and a
 * press that only shrank it would be a press that showed nothing new.
 */
export function stepGanttScale(scale: GanttScale, step: number): GanttScale {
  const floor = scale.base === 'fit' ? 1 : MIN_PRESET_FACTOR;
  const factor = Math.min(MAX_FACTOR, Math.max(floor, scale.factor * step));
  return factor === scale.factor ? scale : { ...scale, factor };
}

/** Pixels per day for a scale, over a chart region `widthPx` wide. */
export function ganttPxPerDay(
  scale: GanttScale,
  input: { widthPx: number; preset: ZoomLevel; span: { start: string; finish: string } | null },
): number {
  const base =
    scale.base === 'fit' && input.span !== null
      ? // Never more than half given to names, or a narrow chart would be all margin.
        fitPxPerDay(input.span, Math.max(input.widthPx / 2, input.widthPx - FIT_LABEL_ROOM_PX))
      : pxPerDayForPreset(input.preset, input.widthPx);
  return Math.min(MAX_PX_PER_DAY, base * scale.factor);
}
