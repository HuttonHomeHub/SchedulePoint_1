import { describe, expect, it } from 'vitest';

import { chartWidth } from './bar-geometry';
import {
  FIT_LABEL_ROOM_PX,
  FITTED_GANTT_SCALE,
  ganttPxPerDay,
  PRESET_GANTT_SCALE,
  stepGanttScale,
} from './gantt-scale';

import { pxPerDayForPreset } from '@/features/tsld/render/time-scale';

const SPAN = { start: '2026-01-05', finish: '2027-03-12' };

describe('ganttPxPerDay', () => {
  it('fits the whole plan, with room for the last name', () => {
    const px = ganttPxPerDay(FITTED_GANTT_SCALE, { widthPx: 900, preset: 'week', span: SPAN });
    expect(chartWidth(SPAN, px)).toBeCloseTo(900 - FIT_LABEL_ROOM_PX);
  });

  it('gives names no more than half of a narrow chart', () => {
    const px = ganttPxPerDay(FITTED_GANTT_SCALE, { widthPx: 200, preset: 'week', span: SPAN });
    expect(chartWidth(SPAN, px)).toBeCloseTo(100);
  });

  it('is the shared preset exactly when a preset is chosen', () => {
    const px = ganttPxPerDay(PRESET_GANTT_SCALE, { widthPx: 900, preset: 'month', span: SPAN });
    expect(px).toBe(pxPerDayForPreset('month', 900));
  });

  it('falls back to the preset for a plan with no dates', () => {
    const px = ganttPxPerDay(FITTED_GANTT_SCALE, { widthPx: 900, preset: 'month', span: null });
    expect(px).toBe(pxPerDayForPreset('month', 900));
  });
});

describe('stepGanttScale', () => {
  it('steps in from the fitted plan and back to it, and no further out', () => {
    const inOnce = stepGanttScale(FITTED_GANTT_SCALE, 2);
    expect(inOnce.factor).toBe(2);
    expect(stepGanttScale(inOnce, 0.5)).toEqual(FITTED_GANTT_SCALE);
    expect(stepGanttScale(FITTED_GANTT_SCALE, 0.5)).toBe(FITTED_GANTT_SCALE);
  });

  it('steps out from a preset', () => {
    expect(stepGanttScale(PRESET_GANTT_SCALE, 0.5).factor).toBe(0.5);
  });
});
