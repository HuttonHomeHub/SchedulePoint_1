import type { ActivityType, DependencyType, SwimlaneSource } from '@repo/types';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { TsldCanvasHandle } from '../components/TsldCanvas';
import type { EditMode } from '../interaction/gesture-machine';
import type { ColourMode, FilterAttr } from '../render/lenses';
import type { LogicPathMode } from '../render/logic-path';
import { DEFAULT_VIEW_TOGGLES, type TsldViewToggles } from '../render/paint';
import type { Viewport, ZoomLevel } from '../render/render-model';

import { readPlanView, writePlanView } from './plan-view-memory';

import type { GanttPanelHandle } from '@/features/gantt/components/GanttPanel';
import { FITTED_GANTT_SCALE, type GanttScale } from '@/features/gantt/layout/gantt-scale';

/**
 * The TSLD canvas's **view/interaction UI state** (ADR-0031) — the cluster {@link TsldPanel} used to
 * own privately: the edit mode, the layer toggles, the active zoom preset (reflected from the
 * canvas), the imperative canvas control handle, plus one-shot "signals" for Fit and Auto-arrange
 * and the keyboard-shortcuts dialog. Lifting it into a hook lets a **chromeless** `TsldPanel` and an
 * external `<Toolbar>` share one source of truth: the canvas-first workspace holds this once, feeds
 * it to a bare canvas, and builds the toolbar context from the same object. When `TsldPanel` runs
 * uncontrolled (flag-off / legacy) it calls this itself, so behaviour is byte-for-byte unchanged.
 */
export interface TsldCanvasUiState {
  mode: EditMode;
  setMode: React.Dispatch<React.SetStateAction<EditMode>>;
  viewToggles: TsldViewToggles;
  toggleView: (key: keyof TsldViewToggles) => void;
  zoomPreset: ZoomLevel;
  setZoomPreset: React.Dispatch<React.SetStateAction<ZoomLevel>>;
  /** The Gantt's own scale: the whole plan until a reader zooms or chooses a preset. */
  ganttScale: GanttScale;
  setGanttScale: React.Dispatch<React.SetStateAction<GanttScale>>;
  /** Bumped to ask the canvas to re-fit; `TsldPanel` re-fits when it changes. */
  fitSignal: number;
  requestFit: () => void;
  /** Bumped to ask `TsldPanel` to open the auto-arrange confirm flow. */
  autoArrangeSignal: number;
  requestAutoArrange: () => void;
  showHelp: boolean;
  setShowHelp: React.Dispatch<React.SetStateAction<boolean>>;
  canvasControlRef: React.RefObject<TsldCanvasHandle | null>;
  ganttControlRef?: React.RefObject<GanttPanelHandle | null>;
  /**
   * The activity kind the next canvas draw creates (canvas-first authoring, ADR-0032). Driven by the
   * toolbar's Add split-button; the canvas reads it to collapse milestone draws to a zero-duration
   * point. Defaults to `'TASK'` so flag-off behaviour is unchanged.
   */
  createType: ActivityType;
  setCreateType: React.Dispatch<React.SetStateAction<ActivityType>>;
  /**
   * The dependency kind the two-click Link tool creates (canvas-first authoring, ADR-0032 M5).
   * Driven by the toolbar's link-type control; the canvas reads it when a link is committed.
   * Defaults to `'FS'`.
   */
  linkType: DependencyType;
  setLinkType: React.Dispatch<React.SetStateAction<DependencyType>>;
  /**
   * The **Level of Effort (hammock)** endpoint-pick tool's picked **start driver** id (Stage D,
   * `docs/specs/canvas-activity-types/`) — the SINGLE source of
   * truth for "the picked start", shared by the pointer pick (canvas → `onLoeSpanStep`), the keyboard
   * pick (`TsldPanel`'s listbox Enter), and the toolbar's Add-trigger label. Null when no start is
   * picked; cleared when the tool disarms (`mode` leaves `'loe'`). Inert while the flag/tool is off
   * (`mode` is never `'loe'` then), so it stays null and nothing reads it.
   */
  loeStartId: string | null;
  setLoeStartId: React.Dispatch<React.SetStateAction<string | null>>;
  /**
   * The **insight-lens** view state (spec `docs/specs/canvas-lenses/`) —
   * the client filter query + attribute toggles, the Colour-by mode, and the Baseline-overlay switch.
   * Pure CLIENT VIEW STATE, exactly like {@link viewToggles}: never server state. The colour mode and the
   * overlays are kept per plan on this device (`plan-view-memory.ts`); the query never is. It
   * re-derives the scene's dimmed-id / colour / ghost maps whenever it or the queries change. Defaults
   * (empty query, no attrs, Criticality, overlay off) produce no dim/fill/ghost ⇒ byte-for-byte parity.
   */
  lensState: LensState;
  setFilterQuery: (query: string) => void;
  toggleFilterAttr: (attr: FilterAttr) => void;
  /** Record the match the planner just jumped to. */
  setSearchCursorId: (id: string) => void;
  setColourMode: (mode: ColourMode) => void;
  toggleBaselineOverlay: () => void;
  /** Toggle the revision-comparison change picture (ADR-0127). */
  toggleCompareOverlay: () => void;
  /** Toggle the levelled-placement ghosts (one-planning-surface M-E). */
  toggleLevelledOverlay: () => void;
  /**
   * Set the planner's choice about showing swimlanes, or `null` to follow the plan's data
   * ({@link swimlanesShown}). Written by the Swimlanes lens toggle; reset on a plan switch.
   */
  setSwimlanesOverride: (override: boolean | null) => void;
  /**
   * The **canvas navigation & authoring** view state (spec `docs/specs/canvas-nav/`) — the *Isolate logic path* toggle + chain mode, the *Next conflict* cursor,
   * and a one-shot **select signal** the toolbar uses to drive the canvas selection (for
   * Next-conflict). Pure CLIENT VIEW STATE, exactly like {@link lensState}: never server state, never
   * persisted. Defaults (isolate off, no cursor, no signal) produce no dim and no selection command ⇒
   * byte-for-byte parity.
   */
  navState: NavState;
  /** Toggle the Isolate-logic-path emphasis on/off (session-local). */
  toggleIsolate: () => void;
  /** Set the isolate chain mode AND arm isolate on (a picked mode always means "isolate now"), mirroring
   * the Add split-button's `setCreateType`. */
  setIsolateMode: (mode: LogicPathMode) => void;
  /** Remember the last-visited conflict id (the *Next conflict* cursor). */
  setConflictCursorId: (id: string | null) => void;
  /** Ask the canvas (via `TsldPanel`) to select an activity — the *Next conflict* selection lift. A
   * monotonic `nonce` makes each request distinct so repeated jumps to the same id still fire. */
  /**
   * Ask the canvas to select an activity.
   *
   * `focusListbox` decides whether DOM focus moves into the parallel listbox with the selection.
   * The Next-conflict cycle sets it **true**, because the planner pressed a toolbar button and has
   * to land somewhere; the search cycle sets it **false**, because the planner is still typing and
   * moving focus out of the field would end the search after one match. Defaults to true, which is
   * the behaviour every pre-existing caller already had.
   */
  requestSelectActivity: (id: string, opts?: { focusListbox?: boolean }) => void;
  /**
   * Move DOM focus into the canvas's parallel listbox **without changing the selection**
   * (`docs/specs/canvas-search-navigation/` §4.5, M1-T4).
   *
   * The second Escape in the search field leaves the field for the diagram — which is the only way a
   * keyboard planner reaches Escape's *other* meaning now that an Escape typed into a text field
   * belongs to the field. With a match under the cursor `requestSelectActivity` already does this
   * job; with no match there is nothing to select and this is what is left.
   */
  requestFocusDiagram: () => void;
  /** Where this plan's diagram was left, on this device. Absent where there is no plan to keep it for. */
  viewMemory?: {
    planId: string;
    restore: (dataDate: string) => Viewport | null;
    remember: (view: Viewport, dataDate: string) => void;
  };
}

/** The canvas nav/authoring view-state shape (see {@link TsldCanvasUiState.navState}). */
export interface NavState {
  isolateActive: boolean;
  isolateMode: LogicPathMode;
  conflictCursorId: string | null;
  /** The pending selection command from the toolbar (Next-conflict), or null. `TsldPanel` applies it and
   * de-dupes by `nonce`. */
  /** `id: null` is the FOCUS-ONLY form (`requestFocusDiagram`) — no selection change, just move
   *  DOM focus into the listbox. It exists because the search field's second Escape has to hand the
   *  planner to the diagram whether or not they have jumped to a match yet. */
  selectSignal: { id: string | null; nonce: number; focusListbox: boolean } | null;
}

/** The lens view-state shape (see {@link TsldCanvasUiState.lensState}). */
export interface LensState {
  filterQuery: string;
  filterAttrs: ReadonlySet<FilterAttr>;
  colourMode: ColourMode;
  baselineOverlay: boolean;
  /**
   * The revision-comparison change picture (ADR-0127). Session-local like its siblings — an
   * overlay describing a pair the planner chose in this tab is not a preference to persist.
   *
   * **Defaults ON since 2026-09-08** (ADR-0127 D8b). It draws nothing until a revision pair is
   * chosen, so the default decides only one thing: whether choosing a pair shows the difference, or
   * shows the plan and waits to be asked again.
   */
  compareOverlay: boolean;
  /**
   * The levelled-placement overlay (one-planning-surface M-E) — a ghost where the levelling pass
   * moved an activity to, drawn for the activities it MOVED and for nothing else.
   *
   * Session-local and **default off**, unlike its `compareOverlay` sibling. The two are not the same
   * shape of decision: the comparison overlay draws nothing until a pair is chosen, so its default
   * decides only whether choosing a pair shows the difference. This one draws the moment it is
   * switched on for any plan whose levelling ran, on top of a diagram already carrying the feasible
   * window — so its default is a real choice about the resting picture, and the resting picture
   * stays what it is today.
   */
  levelledOverlay: boolean;
  /**
   * The planner's explicit choice to show or hide swimlanes, or `null` for "follow the plan"
   * (swimlanes ui-architecture C11). What is SHOWN is `override ?? (source !== 'NONE')` — see
   * {@link swimlanesShown} — so a plan that has been set up opens divided, and a planner who turns
   * that off keeps it off until they leave the plan. Per plan, so it resets on a plan switch.
   */
  swimlanesOverride: boolean | null;
  /**
   * The last search match the planner jumped to, or null before the first
   * Enter. It lives here rather than beside `conflictCursorId` in `NavState` because it is **reset by
   * the two filter setters below** — a cursor into a match set the planner has just changed is not a
   * position, and keeping it would land the next Enter somewhere neither of them chose.
   */
  searchCursorId: string | null;
}

/**
 * The lens defaults — dims nothing, today's fills, no baseline.
 *
 * This was "the no lens active identity" until `compareOverlay` went default-on, and the phrase is
 * dropped rather than left to read as still true. The overlay is the one member that is not inert
 * at its default — though it is inert in effect until a revision pair exists, which is what makes
 * the exception affordable.
 */
const DEFAULT_LENS_STATE: LensState = {
  filterQuery: '',
  filterAttrs: new Set<FilterAttr>(),
  colourMode: 'criticality',
  baselineOverlay: false,
  compareOverlay: true,
  levelledOverlay: false,
  swimlanesOverride: null,
  searchCursorId: null,
};

/** The nav defaults — the "no nav active" identity (isolate off, no cursor, snap off, no signal). */
const DEFAULT_NAV_STATE: NavState = {
  isolateActive: false,
  isolateMode: 'full',
  conflictCursorId: null,
  selectSignal: null,
};

/**
 * Whether swimlanes are shown: the planner's choice when they have made one, else whether the plan
 * has been set up for them (swimlanes ui-architecture C11). A `WBS` source counts as set up (M3): its
 * input is derived from the activities already loaded, so showing it never waits on anything. So does
 * an `ACTIVITY_CODE` source (M4): the plan only ever holds it with a type, and its bands are read, not
 * entered.
 */
export function swimlanesShown(override: boolean | null, source: SwimlaneSource): boolean {
  return override ?? source !== 'NONE';
}

const togglesFor = (planId: string | undefined): TsldViewToggles => ({
  ...DEFAULT_VIEW_TOGGLES,
  ...readPlanView(planId).toggles,
});

/** The remembered lenses of a plan, each at its default, or for the colours as they stand, where unset. */
function lensesFor(
  planId: string | undefined,
  colourMode: ColourMode,
): Pick<LensState, 'colourMode' | 'baselineOverlay' | 'swimlanesOverride'> {
  const kept = readPlanView(planId);
  return {
    colourMode: kept.colourMode ?? colourMode,
    baselineOverlay: kept.baselineOverlay ?? DEFAULT_LENS_STATE.baselineOverlay,
    swimlanesOverride: kept.swimlanesOverride ?? DEFAULT_LENS_STATE.swimlanesOverride,
  };
}

/**
 * @param planId the plan the canvas is showing. Plan-specific state is **per plan**
 * (`docs/TECH_DEBT.md` #422 and #424): switching to a plan already opened in this session keeps the
 * workspace mounted, so without a reset a Late overlay or an armed tool from one plan would silently
 * still be live in the next. Omitted by the
 * uncontrolled `TsldPanel`, which has no plan switch to react to.
 */
export function useTsldCanvasUiState(planId?: string): TsldCanvasUiState {
  const [mode, setMode] = useState<EditMode>('select');
  const [viewToggles, setViewToggles] = useState<TsldViewToggles>(() => togglesFor(planId));
  const [loeStartId, setLoeStartId] = useState<string | null>(null);
  const [lensState, setLensState] = useState<LensState>(() => ({
    ...DEFAULT_LENS_STATE,
    ...lensesFor(planId, DEFAULT_LENS_STATE.colourMode),
  }));
  const [navState, setNavState] = useState<NavState>(DEFAULT_NAV_STATE);
  // React's "adjust state while rendering" pattern: a reset on a prop change needs no effect, and
  // so never paints one frame of the previous plan's state.
  const [statePlanId, setStatePlanId] = useState(planId);
  if (statePlanId !== planId) {
    setStatePlanId(planId);
    // PLAN-SPECIFIC state resets (product owner, 2026-09-30): the view toggles, the overlays, the
    // find/conflict cursors, isolate, the pending select signal, the LOE pick and the armed tool.
    // `mode` goes back to 'select' through an ordinary state change, so `TsldPanel`'s mode effects
    // (disarm announcements, releasing the pick's recalculation hold, dropping the LOE start) run
    // exactly as they do for any other disarm.
    setViewToggles(togglesFor(planId));
    setMode('select');
    setLoeStartId(null);
    // PERSONAL PREFERENCES are kept: the filter query and attributes, the colour mode and the
    // revision-comparison overlay describe how this planner likes to look at a plan, not the plan.
    setLensState((s) => ({
      ...s,
      // As this plan was left, where it has been open before (app review area 4, finding 2).
      ...lensesFor(planId, s.colourMode),
      levelledOverlay: DEFAULT_LENS_STATE.levelledOverlay,
      searchCursorId: DEFAULT_LENS_STATE.searchCursorId,
    }));
    setNavState((s) => ({
      ...s,
      isolateActive: DEFAULT_NAV_STATE.isolateActive,
      conflictCursorId: DEFAULT_NAV_STATE.conflictCursorId,
      selectSignal: DEFAULT_NAV_STATE.selectSignal,
    }));
  }
  const [zoomPreset, setZoomPreset] = useState<ZoomLevel>('week');
  const [ganttScale, setGanttScale] = useState<GanttScale>(FITTED_GANTT_SCALE);
  const [fitSignal, setFitSignal] = useState(0);
  const [autoArrangeSignal, setAutoArrangeSignal] = useState(0);
  const [showHelp, setShowHelp] = useState(false);
  const [createType, setCreateType] = useState<ActivityType>('TASK');
  const [linkType, setLinkType] = useState<DependencyType>('FS');
  const canvasControlRef = useRef<TsldCanvasHandle>(null);
  const ganttControlRef = useRef<GanttPanelHandle>(null);

  const { colourMode, baselineOverlay, swimlanesOverride } = lensState;
  useEffect(() => {
    if (planId === undefined) return;
    writePlanView(planId, {
      toggles: viewToggles,
      colourMode,
      baselineOverlay,
      swimlanesOverride,
    });
  }, [planId, viewToggles, colourMode, baselineOverlay, swimlanesOverride]);
  const viewMemory = useMemo<TsldCanvasUiState['viewMemory']>(
    () =>
      planId === undefined
        ? undefined
        : {
            planId,
            restore: (dataDate) => {
              const { viewport } = readPlanView(planId);
              return viewport?.dataDate === dataDate ? viewport : null;
            },
            remember: (view, dataDate) =>
              writePlanView(planId, {
                viewport: {
                  pxPerDay: view.pxPerDay,
                  originX: view.originX,
                  originY: view.originY,
                  dataDate,
                },
              }),
          },
    [planId],
  );

  const toggleView = useCallback(
    (key: keyof TsldViewToggles): void => setViewToggles((v) => ({ ...v, [key]: !v[key] })),
    [],
  );
  const requestFit = useCallback((): void => setFitSignal((n) => n + 1), []);
  const requestAutoArrange = useCallback((): void => setAutoArrangeSignal((n) => n + 1), []);
  // Editing the query resets the find cursor: the match set is about to be a different set, so the
  // position in the old one means nothing. Unconditional — flag-off nothing reads `searchCursorId`,
  // so writing null costs a field on an object that is rebuilt on this keystroke anyway.
  const setFilterQuery = useCallback(
    (filterQuery: string): void =>
      setLensState((s) => ({ ...s, filterQuery, searchCursorId: null })),
    [],
  );
  const toggleFilterAttr = useCallback(
    (attr: FilterAttr): void =>
      setLensState((s) => {
        const filterAttrs = new Set(s.filterAttrs);
        if (filterAttrs.has(attr)) filterAttrs.delete(attr);
        else filterAttrs.add(attr);
        // Same reason as `setFilterQuery`: an attribute toggle changes the match set.
        return { ...s, filterAttrs, searchCursorId: null };
      }),
    [],
  );
  const setColourMode = useCallback(
    (colourMode: ColourMode): void => setLensState((s) => ({ ...s, colourMode })),
    [],
  );
  const setSearchCursorId = useCallback(
    (searchCursorId: string): void => setLensState((s) => ({ ...s, searchCursorId })),
    [],
  );
  const toggleBaselineOverlay = useCallback(
    (): void => setLensState((s) => ({ ...s, baselineOverlay: !s.baselineOverlay })),
    [],
  );
  const toggleCompareOverlay = useCallback(
    (): void => setLensState((s) => ({ ...s, compareOverlay: !s.compareOverlay })),
    [],
  );
  const toggleLevelledOverlay = useCallback(
    (): void => setLensState((s) => ({ ...s, levelledOverlay: !s.levelledOverlay })),
    [],
  );
  const setSwimlanesOverride = useCallback(
    (swimlanesOverride: boolean | null): void => setLensState((s) => ({ ...s, swimlanesOverride })),
    [],
  );
  const toggleIsolate = useCallback(
    (): void => setNavState((s) => ({ ...s, isolateActive: !s.isolateActive })),
    [],
  );
  const setIsolateMode = useCallback(
    // Picking a mode arms isolate on (a pick always means "isolate now"), mirroring `setCreateType`.
    (isolateMode: LogicPathMode): void =>
      setNavState((s) => ({ ...s, isolateMode, isolateActive: true })),
    [],
  );
  const setConflictCursorId = useCallback(
    (conflictCursorId: string | null): void => setNavState((s) => ({ ...s, conflictCursorId })),
    [],
  );
  const requestSelectActivity = useCallback(
    (id: string, opts?: { focusListbox?: boolean }): void =>
      setNavState((s) => ({
        ...s,
        selectSignal: {
          id,
          nonce: (s.selectSignal?.nonce ?? 0) + 1,
          focusListbox: opts?.focusListbox ?? true,
        },
      })),
    [],
  );
  const requestFocusDiagram = useCallback(
    (): void =>
      setNavState((s) => ({
        ...s,
        // `id: null` — focus only. Deliberately the same one-shot signal rather than a second
        // channel: two signals into the same effect would need their own de-dupe nonce and could
        // arrive in either order, and there is only ever one thing to do with focus.
        selectSignal: { id: null, nonce: (s.selectSignal?.nonce ?? 0) + 1, focusListbox: true },
      })),
    [],
  );

  // Memoised on its own values (setters/ref are stable), so the object's identity only changes when
  // the canvas view-state actually changes — an unrelated parent re-render (e.g. an activity-panel
  // drag) never churns the downstream toolbar context / `<Toolbar>` remeasure (perf, ADR-0031).
  return useMemo(
    () => ({
      mode,
      setMode,
      viewToggles,
      toggleView,
      zoomPreset,
      setZoomPreset,
      ganttScale,
      setGanttScale,
      fitSignal,
      requestFit,
      autoArrangeSignal,
      requestAutoArrange,
      showHelp,
      setShowHelp,
      canvasControlRef,
      ganttControlRef,
      createType,
      setCreateType,
      linkType,
      setLinkType,
      loeStartId,
      setLoeStartId,
      lensState,
      setFilterQuery,
      toggleFilterAttr,
      setSearchCursorId,
      setColourMode,
      toggleBaselineOverlay,
      toggleCompareOverlay,
      toggleLevelledOverlay,
      setSwimlanesOverride,
      navState,
      toggleIsolate,
      setIsolateMode,
      setConflictCursorId,
      requestSelectActivity,
      requestFocusDiagram,
      ...(viewMemory ? { viewMemory } : {}),
    }),
    [
      viewMemory,
      mode,
      viewToggles,
      toggleView,
      zoomPreset,
      ganttScale,
      fitSignal,
      requestFit,
      autoArrangeSignal,
      requestAutoArrange,
      showHelp,
      createType,
      linkType,
      loeStartId,
      lensState,
      setFilterQuery,
      toggleFilterAttr,
      setSearchCursorId,
      setColourMode,
      toggleBaselineOverlay,
      toggleCompareOverlay,
      toggleLevelledOverlay,
      setSwimlanesOverride,
      navState,
      toggleIsolate,
      setIsolateMode,
      setConflictCursorId,
      requestSelectActivity,
      requestFocusDiagram,
    ],
  );
}
