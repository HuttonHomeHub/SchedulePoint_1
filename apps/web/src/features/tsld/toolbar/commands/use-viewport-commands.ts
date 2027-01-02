import { useCallback } from 'react';

import type { TsldToolbarContext } from '../tsld-toolbar-context';

import { useAnnounce } from '@/components/ui/announcer';
import type { GanttPanelHandle } from '@/features/gantt/components/GanttPanel';
import {
  FITTED_GANTT_SCALE,
  PRESET_GANTT_SCALE,
  stepGanttScale,
  type GanttScale,
} from '@/features/gantt/layout/gantt-scale';
import type { TsldCanvasHandle } from '@/features/tsld/components/TsldCanvas';
import { formatCalendarDate } from '@/lib/format-date';

/**
 * The three imperative canvas VIEWPORT commands (ADR-0078 S11).
 *
 * Extracted from `use-tsld-toolbar-context.tsx` verbatim, and the reason is worth recording because
 * it is evidence for `docs/TECH_DEBT.md` #85's own diagnosis rather than a tidy-up. #85 said the two
 * `react-hooks/refs` suppressions existed because the rule's analysis is **budget-bounded** and the
 * context memo had outgrown it. Lifting the conflict navigation and the export image builder out —
 * about 100 lines between them — freed enough budget that the rule immediately reached **a third**
 * `canvasControlRef` read it had never flagged, here, in code nobody had touched.
 *
 * That is the prediction landing: the suppressions were never about these call sites being wrong,
 * and adding a third would have been the wrong response. All three reads are inside **callbacks** —
 * they run on a toolbar click, never during render — which is what the rule protects. So the fix
 * stays the one #85 named: split the memo until the compiler can see that for itself.
 */
export function useViewportCommands(args: {
  canvasControlRef: React.RefObject<TsldCanvasHandle | null>;
  setCanvasZoomPreset: (level: TsldToolbarContext['zoomPreset']) => void;
  /** The Gantt's scale, commanded instead of the canvas while the Gantt is the view. */
  setGanttScale: React.Dispatch<React.SetStateAction<GanttScale>>;
  ganttShown: boolean;
  /** The Gantt's own way to a date. */
  ganttControlRef?: React.RefObject<GanttPanelHandle | null> | undefined;
  requestFit: () => void;
  /** The current selection, for `zoomToSelection`. Null when nothing is selected. */
  selectedActivityId: string | null;
  selectedActivityName: string | null;
}): Pick<
  TsldToolbarContext,
  'setZoomPreset' | 'stepZoom' | 'fit' | 'goToDate' | 'zoomToSelection'
> {
  const {
    canvasControlRef,
    setCanvasZoomPreset,
    setGanttScale,
    ganttShown,
    ganttControlRef,
    requestFit,
    selectedActivityId,
    selectedActivityName,
  } = args;
  const announce = useAnnounce();

  // The zoom PRESET is shared state, not a canvas property: the Gantt derives its scale from it
  // directly (ADR-0059 §2). So it is set here first and the canvas is commanded second —
  // delegating only to the handle would leave the control enabled and silently inert whenever
  // the canvas is unmounted, which is every moment the Gantt is showing.
  const setZoomPreset = useCallback<TsldToolbarContext['setZoomPreset']>(
    (level) => {
      setCanvasZoomPreset(level);
      // Choosing a preset is choosing it for the Gantt too, whichever view it is chosen in.
      setGanttScale(PRESET_GANTT_SCALE);
      canvasControlRef.current?.zoomToPreset(level);
    },
    [setCanvasZoomPreset, setGanttScale, canvasControlRef],
  );

  // Stepping and fitting act on whichever view is showing. Go-to-date is a canvas VIEWPORT command with
  // no Gantt equivalent; `canvasActive` shades it with a reason there rather than leaving a dead button.
  // Announces the direction only (WCAG 4.1.3): the repaint is invisible to AT and both the corner
  // cluster and the `View ▾` panel route here. Only these toolbar presses reach it — the canvas's own
  // wheel and key zoom call the handle directly — so nothing speaks on load or on a programmatic fit.
  const stepZoom = useCallback<TsldToolbarContext['stepZoom']>(
    (factor) => {
      if (ganttShown) setGanttScale((scale) => stepGanttScale(scale, factor));
      else canvasControlRef.current?.stepZoom(factor);
      announce(factor > 1 ? 'Zoomed in.' : 'Zoomed out.');
    },
    [canvasControlRef, ganttShown, setGanttScale, announce],
  );

  const fit = useCallback<TsldToolbarContext['fit']>(() => {
    if (ganttShown) {
      setGanttScale(FITTED_GANTT_SCALE);
      announce('Showing the whole plan.');
    } else requestFit();
  }, [ganttShown, setGanttScale, requestFit, announce]);

  // Go to date (ADR-0033 M2): a pure view pan via the canvas control handle — no fetch, no write,
  // no persisted state (CQ-1). Available to every role; navigating never mutates the plan. It
  // announces the jump (WCAG 4.1.3) since the canvas repaint is otherwise invisible to AT.
  const goToDate = useCallback<TsldToolbarContext['goToDate']>(
    (iso: string) => {
      const shown = formatCalendarDate(iso);
      if (ganttShown) {
        // The chart is as long as the plan, so there are dates it cannot go to. It said it had gone.
        const there = ganttControlRef?.current?.goToDate(iso) ?? false;
        announce(there ? `Jumped to ${shown}.` : `${shown} is outside the plan’s dates.`);
        return;
      }
      canvasControlRef.current?.goToDate(iso);
      announce(`Jumped to ${shown}.`);
    },
    [canvasControlRef, ganttShown, ganttControlRef, announce],
  );

  // Zoom to selection (`docs/specs/canvas-search-navigation/` M3): the fourth viewport command, and
  // it lives here for the ADR-0078 §3b reason rather than beside the selection it reads. Composed in
  // the context memo first, it tripped `react-hooks/refs` immediately — the rule's report is a signal
  // to split, not to silence, so the command moved to the module that already owns the handle and the
  // selection comes in as two plain values.
  const zoomToSelection = useCallback<TsldToolbarContext['zoomToSelection']>(() => {
    if (selectedActivityId === null) return;
    const framed = canvasControlRef.current?.zoomToActivity(selectedActivityId) ?? false;
    // Announce only what happened. A bar with no computed dates cannot be framed, and claiming it was
    // would be the lit-but-inert defect moved into the spoken channel.
    announce(
      framed
        ? `Zoomed to ${selectedActivityName ?? 'the selected activity'}.`
        : 'Nothing to zoom to — this activity has no calculated dates.',
    );
  }, [selectedActivityId, selectedActivityName, canvasControlRef, announce]);

  return { setZoomPreset, stepZoom, fit, goToDate, zoomToSelection };
}
