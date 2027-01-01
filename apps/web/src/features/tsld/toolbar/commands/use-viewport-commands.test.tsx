import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useViewportCommands } from './use-viewport-commands';

const announce = vi.fn();
vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => announce }));

function setup(ganttShown = false) {
  const canvasStep = vi.fn();
  const setGanttScale = vi.fn();
  const requestFit = vi.fn();
  const { result } = renderHook(() =>
    useViewportCommands({
      canvasControlRef: { current: { stepZoom: canvasStep, zoomToPreset: vi.fn() } as never },
      setCanvasZoomPreset: vi.fn(),
      setGanttScale,
      ganttShown,
      requestFit,
      selectedActivityId: null,
      selectedActivityName: null,
    }),
  );
  return { ...result.current, canvasStep, setGanttScale, requestFit };
}

describe('stepZoom', () => {
  it('steps the canvas and says which way, for the cluster and the View panel alike', () => {
    announce.mockClear();
    const { stepZoom, canvasStep } = setup();
    stepZoom(2);
    expect(canvasStep).toHaveBeenLastCalledWith(2);
    expect(announce).toHaveBeenLastCalledWith('Zoomed in.');
    stepZoom(0.5);
    expect(canvasStep).toHaveBeenLastCalledWith(0.5);
    expect(announce).toHaveBeenLastCalledWith('Zoomed out.');
  });
});

describe('while the Gantt is showing', () => {
  it('steps and fits the Gantt, and leaves the diagram where it was', () => {
    const { stepZoom, fit, canvasStep, setGanttScale, requestFit } = setup(true);
    stepZoom(2);
    const update = setGanttScale.mock.lastCall?.[0] as (scale: unknown) => unknown;
    expect(update({ base: 'fit', factor: 1 })).toEqual({ base: 'fit', factor: 2 });
    fit();
    expect(setGanttScale).toHaveBeenLastCalledWith({ base: 'fit', factor: 1 });
    expect(canvasStep).not.toHaveBeenCalled();
    expect(requestFit).not.toHaveBeenCalled();
  });

  it('puts the Gantt at a preset that is chosen, from either view', () => {
    for (const shown of [true, false]) {
      const { setZoomPreset, setGanttScale } = setup(shown);
      setZoomPreset('month');
      expect(setGanttScale).toHaveBeenLastCalledWith({ base: 'preset', factor: 1 });
    }
  });

  it('fits the diagram when the diagram is showing', () => {
    const { fit, setGanttScale, requestFit } = setup();
    fit();
    expect(requestFit).toHaveBeenCalledOnce();
    expect(setGanttScale).not.toHaveBeenCalled();
  });
});
