import type { ActivityType, DependencyType } from '@repo/types';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';

import { edgeScrollSpeed, hitTestLink, linkLineOf } from '../interaction/drag-aids';
import {
  IDLE,
  reduce,
  type BodyGrab,
  type EditIntent,
  type EditMode,
  type GestureState,
  type LagGrab,
  type LoeSpanStep,
  type Modifiers,
} from '../interaction/gesture-machine';
import { clampLaneDelta } from '../model/bulk-move';
import { axisMarkers, clampMarkLeft } from '../render/axis-markers';
import { useCanvasSurface } from '../render/canvas-surface';
import { cursorReadout } from '../render/cursor-readout';
import type { GhostBar, LevelledGhost } from '../render/lenses';
import { buildMinimapBitmap, sceneWindowRect, type MinimapMapping } from '../render/minimap';
import {
  backToPlan,
  isOffPlan,
  overviewAt,
  OVERVIEW_PAD_PX,
  overviewRows,
  paintOverview,
  planFit,
} from '../render/overview';
import {
  paintInteractionLayer,
  paintResourceStrip,
  paintScene,
  paintWbsBand,
  type CompareGhost,
  type CompareLink,
  type GhostDetail,
  type InteractionOverlay,
  type LagOverlay,
  type ResizeOverlay,
  type ResourceStripPalette,
  type SwimlaneMarks,
  type TsldPalette,
  type WbsBandPalette,
  type TsldScene,
  type TsldViewToggles,
} from '../render/paint';
import {
  resolveResourceStripPalette,
  resolveTsldPalette,
  resolveWbsBandPalette,
} from '../render/palette';
import {
  activityRect,
  addCalendarDays,
  classifyHit,
  dayCellRect,
  axisDayOf,
  DEFAULT_VIEWPORT,
  fitToContent,
  hitTest,
  idsIntersecting,
  rectFromCorners,
  revealOffset,
  MIN_CONTEXT_DAYS,
  withMinimumSpan,
  lagAnchorDay,
  makeWorkingDayWalk,
  centerOnWorld,
  worldExtent,
  pan,
  isMilestone,
  panToDate,
  screenXOfDay,
  zoomAt,
  ELAPSED_DAY_WALK,
  LANE_HEIGHT,
  MAX_PX_PER_DAY,
  type ClassifyHitOptions,
  type DayWalk,
  type HitZone,
  type Point,
  type Rect,
  type RenderActivity,
  type RenderEdge,
  type Size,
  type Viewport,
  type ZoomLevel,
} from '../render/render-model';
import type { ResourceStripSnapshot } from '../render/resource-strip';
import { sceneLayers } from '../render/scene-layers';
import { drawnSpanPlacement } from '../render/snap';
import {
  gutterHasRoom,
  laneToReveal,
  swimlaneGutterGeometry,
  type GutterSwimlane,
} from '../render/swimlane-gutter';
import {
  DAY_LABEL_DEFAULT_WIDTH_PX,
  presetOf,
  pxPerDayForPreset,
  rulerLabelBox,
  rulerMonthBands,
  rulerTicks,
  stepZoom,
  zoomToPreset,
} from '../render/time-scale';
import { useThemeVersion } from '../render/use-theme-version';
import { DEFAULT_VIEW_TOGGLES } from '../render/view-toggles';
import {
  wbsBandBars,
  wbsBandHitTest,
  type WbsBandBar,
  type WbsBandGroup,
} from '../render/wbs-band';

import { BarTip, type BarTipContent } from './BarTip';
import { SwimlaneGutter, type SwimlaneGutterProps } from './SwimlaneGutter';
import { MINIMAP_BOX, TsldMinimap, type MinimapWindow } from './TsldMinimap';
import { useWithdrawnColumnHandoff } from './use-withdrawn-column-handoff';
import {
  clearOfObstacle,
  clusterHasRoom,
  COLUMN_INSET_PX,
  minimapHasRoom,
} from './viewport-column';

import {
  deltaInLayout,
  layoutRect,
  pointInLayout,
  workspaceScaleOf,
} from '@/components/layout/workspace/workspace-scale';
import { Button } from '@/components/ui/button';
import { useCoarsePointer } from '@/components/ui/use-coarse-pointer';
import { aNativeModalIsOpen } from '@/lib/escape-rungs';
import { formatCalendarDate } from '@/lib/format-date';
import { cn } from '@/lib/utils';

/** How long a still pointer waits for a bar's name; the next bar's comes at once. */
const BAR_TIP_DELAY_MS = 350;
/** How long the view is still before it is remembered. */
const VIEW_SETTLED_MS = 400;

/** Imperative commands the toolbar issues to the canvas (kept ref-authoritative — ADR-0026 D3). */
export interface TsldCanvasHandle {
  /** Reframe to a zoom preset's scale, centre-anchored. */
  zoomToPreset: (level: ZoomLevel) => void;
  /** Zoom in/out by a factor about the centre (the button equivalent of wheel zoom). */
  stepZoom: (factor: number) => void;
  /** Pan (no zoom) so the given calendar day (`YYYY-MM-DD`) sits at the left edge of the surface —
   * a pure **view** jump (ADR-0033 "Go to date"): no fetch, no persisted state, no schedule change. */
  goToDate: (iso: string) => void;
  /** Pan (no zoom) so the given calendar day sits at the **horizontal centre** of the surface — the
   * centred sibling of {@link goToDate}, used by *Next conflict* to bring a flagged bar to the middle
   * (canvas nav, `docs/specs/canvas-nav/`). Same pure view transform; no fetch/persisted state. */
  centerOnDate: (iso: string) => void;
  /**
   * Bring one drawn activity into view on **both** axes without changing the scale: its bar is centred
   * horizontally and the lane axis moves the minimum distance to show it (undo-redo M4). Unlike
   * {@link centerOnDate}, a bar in a lane below the fold ends up visible. Returns false when the
   * activity has no drawn position or the canvas is unmeasured.
   */
  centerOnActivity: (id: string, options?: { ifOutOfSight?: boolean }) => boolean;
  /**
   * Frame a single activity at a readable scale (`docs/specs/canvas-search-navigation/` M3).
   *
   * A **command, not a mode** (ADR-0056): it sets the scale once, and a later resize preserves what
   * it set rather than re-deriving it — the same contract the zoom presets have.
   *
   * Returns whether it framed anything, so the caller can announce honestly. False when the activity
   * has no computed dates (nothing to frame) or the canvas has not been measured yet.
   */
  zoomToActivity: (id: string) => boolean;
  /**
   * Centre the view on a world point — day number (about the data date) and lane row — or on
   * one axis alone (`null` leaves the other untouched). The minimap's one navigation primitive
   * (ADR-0100 M3): its drag, its click-to-jump and its keyboard all commit through this.
   * Returns the committed visible window (for the announcement), or null when unmeasured.
   */
  centerOnWorld: (day: number | null, lane: number | null) => MinimapWindow | null;
  /** Pan by whole pages of the current viewport (±1 per axis) — the minimap group's arrow
   * keys. Same pure `pan()` the pointer path uses; same return contract as centerOnWorld. */
  panPages: (dx: number, dy: number) => MinimapWindow | null;
  /** Read (never mutate) the current viewport transform + measured surface size — used by the
   * **Diagram — current view (PNG)** export (spec `docs/specs/export-print/`) to crop the off-screen
   * image to the live bounds. A pure read off the rAF-owned refs; it never repaints the live canvas. */
  getViewport: () => { view: Viewport; size: Size };
  /**
   * Read (never mutate) the resource strip the canvas is painting, or `null` when the strip is not
   * open. The export composes the strip iff it is open and **as configured** (ADR-0200 D1) — the
   * stack-by mode, bucket size, isolated resource and scale the planner is looking at — so it reads
   * the snapshot the band paints from rather than re-deriving anything. Optional-called by the
   * composer, as {@link getSceneLenses} is.
   */
  getResourceStrip: () => ResourceStripSnapshot | null;
  /**
   * Read (never mutate) the five LENS keys off the live scene — the Colour-by fill/ink maps, the
   * over-allocation highlight, the baseline ghosts, and the filter ∪ isolate ∪ float-path dimming
   * (`docs/TECH_DEBT.md` #167). The export composes THESE rather than re-deriving them, so the
   * deliverable is the planner's picture by construction — a second derivation is the ADR-0065
   * two-implementations drift, and here the drift would surface only in the file a planner hands
   * to someone who was not in the room. Interaction state (selection, hover, drags) is
   * deliberately NOT here: a delivered picture has no cursor.
   */
  getSceneLenses: () => Pick<
    TsldScene,
    | 'barFill'
    | 'barInk'
    | 'flaggedIds'
    | 'baselineGhosts'
    | 'levelledGhosts'
    | 'compareGhosts'
    | 'compareLinks'
    | 'dimmedIds'
  >;
}

/** Left inset (px) the "Go to date" jump leaves before the target day, so it isn't flush to the edge. */
const GOTO_LEFT_INSET = 12;

/** Height (px) of the sticky date-ruler band across the top of the canvas. The drawing canvas sits
 * below it, so a canvas-relative y maps to a container y by adding this (used to place the create
 * popover, which is positioned against the outer container). */
export const RULER_HEIGHT = 40;

/** Height (px) of the resource-strip band pinned to the **bottom** of the canvas container (Stage E,
 * ADR-0049). Mirrors {@link RULER_HEIGHT}'s top reservation: when the strip is active, `measure()`
 * subtracts this from the scene canvas's drawable height, exactly as `RULER_HEIGHT` is subtracted from
 * the top; when inactive it reserves nothing, so the scene is byte-for-byte today's (the parity gate). */
export const RESOURCE_STRIP_HEIGHT = 72;

/** Where focus goes when the stage is squeezed inert and the list cannot take it: the View control. */
const CLUSTER_WITHDRAWN_FALLBACK = '[data-toolbar-item="view"]';

/** Said when the stage is too short for the viewport cluster and focus was on it. */
const CLUSTER_WITHDRAWN_MESSAGE =
  'Diagram viewport controls hidden: not enough room. Use View, Zoom.';

/**
 * Where the scene canvas starts inside the container — **the one definition** (ADR-0063 §5, and
 * `docs/specs/swimlanes/ui-architecture.md` C3). `top` is the ruler plus the WBS band; `left` is the
 * swimlane gutter's reservation.
 *
 * It used to be `RULER_HEIGHT` written out at each call site, which was correct only while the
 * ruler was the sole thing above the scene. The WBS band breaks that assumption, and it breaks it
 * quietly: the band renders, the canvas looks right, and the create popover opens forty pixels
 * above where the user clicked. The gutter is the same failure in x. So every conversion between a
 * canvas-relative point and a container point goes through here, and both inputs are `0` whenever
 * their layer is off — which makes the layers-off origin `{ left: 0, top: RULER_HEIGHT }`, the
 * parity gate.
 */
export function sceneOrigin(
  wbsBandHeightPx: number,
  gutterWidthPx: number,
): { left: number; top: number } {
  return { left: gutterWidthPx, top: RULER_HEIGHT + wbsBandHeightPx };
}

/**
 * The inline position of a layer that starts at the scene's origin. `left` is written only when a
 * gutter exists, so the layers-off DOM is attribute-for-attribute today's.
 */
function originStyle(wbsBandHeightPx: number, gutterWidthPx: number): React.CSSProperties {
  const { left, top } = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
  return left > 0 ? { top, left } : { top };
}

const CLICK_MOVE_THRESHOLD_PX = 4;

/** The pending create ghost (day/lane geometry) held open under the name popover. */
export interface PendingGhost {
  startDay: number;
  endDay: number;
  laneIndex: number;
}

/**
 * How a click should fold into the selection (`docs/specs/canvas-multi-select/` M2).
 *
 * Absent means **replace** — the plain click every version of this canvas has had. Naming only the
 * two plural cases keeps the flag-off path literally unrepresentable rather than merely unused.
 */
export type SelectModifier = 'toggle' | 'span';

export interface TsldCanvasProps {
  activities: readonly RenderActivity[];
  edges: readonly RenderEdge[];
  dataDate: string;
  selectedId: string | null;
  /**
   * Report a click's selection target.
   *
   * `modifier` is **optional and additive** (`docs/specs/canvas-multi-select/` M2-T2): flag-off the
   * canvas never passes one, so every existing host reads exactly the signature it always did and
   * behaves byte-for-byte. A host that does not understand it simply ignores a second argument,
   * which is why this is a widened parameter rather than a second callback — one selection channel
   * cannot drift from another.
   */
  /**
   * The whole selection when it is plural (`docs/specs/canvas-multi-select/` M2-T5). Secondary
   * members get a thinner ring; {@link selectedId} stays the primary and keeps the edge handles.
   * Absent ⇒ the scene carries no plural field and paints byte-for-byte as today.
   */
  selectedIds?: readonly string[] | undefined;
  onSelect: (id: string | null, modifier?: SelectModifier) => void;
  /** A link was clicked, away from any bar. Absent, a link is not a thing to click. */
  onSelectLink?: ((id: string) => void) | undefined;
  /** The link whose card is open. */
  selectedLinkId?: string | null | undefined;
  /** A bar was right-clicked, or its menu asked for with the pen's button, at this viewport point. */
  onBarMenu?: ((id: string, at: { x: number; y: number }) => void) | undefined;
  /**
   * A committed marquee sweep, already resolved to ids (`docs/specs/canvas-multi-select/` M2-T3).
   *
   * The **canvas** resolves the rectangle rather than the host, because resolving needs the live
   * viewport and `activityRect`, which the canvas owns and the host would have to reach across a
   * boundary for. The gesture machine stays blind to the scene and reports the rectangle only.
   *
   * `additive` came from the modifier held at **press**. Absent, no marquee is ever committed.
   */
  onSelectRegion?: (ids: readonly string[], additive: boolean) => void;
  /**
   * A press on the scene has finished (released, or its `click` arrived), whatever it did — select,
   * move, pan, marquee, link pick. The host uses it to give the diagram's list the keyboard
   * (ADR-0218 D1). Not called in the Add tool or while a create popover is open, where the popover's
   * own field must keep focus. May be called twice for one press.
   */
  onPressComplete?: () => void;
  /**
   * A double-click on a bar or milestone in the Select tool (ADR-0218 D4): the host opens the editor
   * the reader can use. Fired only when BOTH presses of the double-click were plain selects of the
   * same bar, so a drag, a resize, a Ctrl/Shift-click, a click in another tool, a click on a link or on
   * empty ground never reaches it. The first click's selection has already been made.
   */
  onActivateBar?: (id: string) => void;
  /** Bump to re-fit the viewport to the content (the toolbar's "Fit" button). */
  fitSignal: number;
  /** Which plan this is: a change restores that plan's own view, or fits it. */
  viewKey?: string | undefined;
  /** The view this plan was last left at, if there is one. */
  restoreView?: (() => Viewport | null) | undefined;
  /** Told where the view came to rest, to remember it. */
  onViewSettled?: ((view: Viewport) => void) | undefined;
  /** Fit has squeezed every row on screen (the row count), or the rows are back at reading size (null). */
  onOverviewChange?: ((rows: number | null) => void) | undefined;
  /** What pointing at a bar says. Absent, nothing. */
  describeBar?: ((id: string) => BarTipContent | null) | undefined;
  /** M2: enable on-canvas editing. Absent/false → the M1 read-only surface, unchanged. */
  editing?: boolean;
  /** The active editing tool (only meaningful when `editing`). */
  mode?: EditMode;
  /** The activity type the add-activity tool draws (ADR-0032 M4); absent ⇒ TASK. Milestones place
   * as a point on a single click. */
  createType?: ActivityType;
  /** The dependency type the two-click `link` tool creates (ADR-0032 M5); absent ⇒ FS. */
  linkType?: DependencyType;
  /**
   * The display lanes a dragged bar may occupy, or `null` for no limit (swimlanes ui-architecture
   * C6). It clamps a drag **while it is in progress**, so the ghost stops at a swimlane's edge
   * instead of crossing it and being refused on release. Absent is unconstrained.
   */
  laneRange?: ((activityId: string) => { min: number; max: number } | null) | undefined;
  /** Whether a body-grab in select mode may start a reposition (i.e. a handler is wired). When
   * false, a body press falls through to M1 select — no dangling ghost that no-ops on release. */
  canReposition?: boolean;
  /** Whether a bar-end grab in select mode may start a duration resize (i.e. a resize handler is
   * wired — ADR-0052 M2 finish edge, M3 start edge). When false the bar ends
   * are not resize handles. */
  canResize?: boolean;
  /** Whether a drawn lag anchor may be dragged to change its link's lag (i.e. a lag handler is
   * wired — ADR-0052 M3). When false no lag-anchor zones exist. */
  canLag?: boolean;
  /** Called with a committed edit + the (container-clamped) anchor point for its popover. */
  onIntent?: (intent: EditIntent, anchor: Point) => void;
  /** LOE endpoint-pick step feedback (Stage D) — the parallel-DOM a11y channel `TsldPanel` announces +
   * syncs: the first pick (`start`), a rejected same-activity re-pick (`reprompt`), or a cancelling
   * empty click (`cancel`). The committed span arrives via {@link onIntent} as a `loeSpan` intent. */
  onLoeSpanStep?: (step: LoeSpanStep) => void;
  /**
   * The two-click **Link** tool's open pick (ADR-0064 T4): the picked predecessor's id, or null
   * when no pick is open. Mirrors {@link onLoeSpanStep}'s shape — the shell needs it to state
   * *which* endpoint is picked, and the gesture machine is the only thing that knows.
   *
   * Emitted on every transition of the picking state, including the Escape that drops a pick, so
   * the shell never has to infer "still picking?" from a stale render.
   */
  onLinkPickStep?: (predecessorId: string | null) => void;
  /**
   * Bumped by the shell to **drop an open link pick** without disarming the tool (ADR-0064 T7). The
   * one caller is the recalculation hold hitting its cap: the bars are about to move, so a pick
   * taken against the old positions is no longer the pick the planner made. Signal-shaped like
   * `fitSignal` because the shell is asking for an action, not describing a state.
   */
  dropLinkPickSignal?: number;
  /**
   * The shell's picked link predecessor, seeded INTO the internal gesture (ADR-0064 T6) — the exact
   * mirror of {@link loePickStartId}. Without it the keyboard pick and the pointer pick would be
   * two separate notions of "which endpoint is chosen", and picking by keyboard then clicking the
   * successor would start a second pick instead of committing the first.
   */
  linkPickPredecessorId?: string | null;
  /** The LOE tool's picked **start driver** id, controlled by `TsldPanel` (Stage D) — the single source
   * of truth for the pick, mirroring the inbound {@link selectedId} pattern. A keyboard-side pick (the
   * listbox Enter) sets this; the canvas seeds its internal gesture from it so the NEXT pointer click
   * resolves as the SECOND pick against the keyboard-picked start (not a restarted first pick). Null ⇒
   * no start picked; the canvas keeps its gesture idle. Only meaningful in `loe` mode. */
  loePickStartId?: string | null;
  /** Called when Esc is pressed while idle in add-activity mode (revert to Select). */
  onExitAddMode?: () => void;
  /** The dropped-create ghost held open under the name popover. While set, the canvas is TOTALLY
   * inert (no pan, no gesture): an in-progress name must never be lost to a stray drag. A
   * reposition/resize write in flight is deliberately NOT this prop — that state keeps the surface
   * live and rides {@link writeGhost} + {@link writeBusy} instead (canvas status & feedback M2). */
  pending?: PendingGhost | null;
  /** The optimistic ghost of a reposition/resize write in flight — painted in the same overlay
   * slot as {@link pending} (at most one of the two is ever set: `onIntent` refuses a new gesture
   * while either is pending), but it does NOT own the canvas. */
  writeGhost?: PendingGhost | null;
  /** True while a reposition/resize write is in flight. Refuses only NEW edit grabs
   * (body-reposition, bar-end resize, lag-anchor — and an add-mode draw, whose intent the panel
   * would drop anyway); empty-ground pan, wheel zoom, hover and the plain click-select stay live.
   * Split from {@link pending} rather than deleting the gate: `onIntent` already refuses a second
   * intent mid-write, so an un-gated drag would run, ghost and then apply nothing — the "lit but
   * inert" defect shape (ADR-0059 M6 / ADR-0062 M6). The refusal is visible instead (busy cursor,
   * `aria-busy`). */
  writeBusy?: boolean;
  /** Which optional view layers to draw (grid variants / today / non-working). Defaults to all on. */
  view?: TsldViewToggles;
  /** Predicate built from the plan calendar (mask + holiday exceptions): is this day offset worked?
   * Null/absent → no non-working shading. Must be referentially stable (memoised) to avoid repaints. */
  isWorkingDay?: ((dayOffset: number) => boolean) | null;
  /** Day offset (from `dataDate`) of "today", or null when it isn't placeable. */
  todayOffset?: number | null;
  /** The viewer-local time-of-day fraction (0…1) added to `todayOffset` for a fractional (not
   * midnight-boundary) Today line + pill. Absent/null ⇒ the
   * plain integer offset ⇒ byte-for-byte today's paint (the flag-off parity claim). */
  todayFraction?: number | null;
  // ── Insight lenses (spec `docs/specs/canvas-lenses/`) ──────────
  // All default-absent ⇒ byte-for-byte today's paint. `TsldPanel` derives these (memoised).
  /** Ids of activities the active filter dimmed (non-matches); they paint muted, keeping the outline. */
  dimmedIds?: ReadonlySet<string> | undefined;
  /** Per-activity Colour-by fill override (id → CSS colour); absent ⇒ today's criticality fills. */
  barFill?: ReadonlyMap<string, string> | undefined;
  /** Per-activity Colour-by inside-label ink override (id → CSS colour), paired with `barFill`; absent ⇒
   * today's criticality-based label ink. */
  barInk?: ReadonlyMap<string, string> | undefined;
  /** Baseline ghost bars drawn as a culled outline layer beneath the live bars (the Baseline overlay). */
  baselineGhosts?: readonly GhostBar[] | undefined;
  /** Levelled-placement ghosts (one-planning-surface M-E): where the levelling pass moved a bar to,
   * for the activities it MOVED. Absent ⇒ the overlay is off / levelling moved nothing ⇒ no layer
   * (parity). */
  levelledGhosts?: readonly LevelledGhost[] | undefined;
  /** The revision-comparison change picture (ADR-0127): where the CHANGED bars were on the old side
   * of the selected pair, including work no longer in the plan. Absent ⇒ the overlay is off / no
   * pair selected ⇒ no layer (parity). */
  compareGhosts?: readonly CompareGhost[] | undefined;
  /** The comparison's changed logic (ADR-0127) — drawn with the bars, under the same toggle. */
  compareLinks?: readonly CompareLink[] | undefined;
  // ── Over-allocation highlight (Stage E M2, spec `docs/specs/canvas-resource-view/`) ─────────
  /** Ids of engine-flagged over-allocated activities (`levelingWindowExceeded || selfOverAllocated`,
   * ADR-0041), marked on the canvas with a distinct mini-histogram badge (never colour-only). Absent ⇒
   * the highlight is off / nothing is over-allocated ⇒ byte-for-byte today's paint. `TsldPanel` derives
   * it (memoised). */
  flaggedIds?: ReadonlySet<string> | undefined;
  /** The swimlane stack the painter rules and (optionally) tints (swimlanes C5). `TsldPanel` derives it
   * from the same projection that swapped in the display lanes (memoised). Absent ⇒ no swimlanes ⇒
   * byte-for-byte today's paint (SC-3). */
  swimlaneMarks?: SwimlaneMarks | undefined;
  // ── Resource strip (Stage E, ADR-0049) ──────────────────
  // Both default-absent ⇒ byte-for-byte today's `measure()` + paint (the parity gate): no band is
  // reserved and the rAF loop does no strip work when the strip is inactive.
  /** When true, reserve the {@link RESOURCE_STRIP_HEIGHT} band at the container bottom and paint the
   * demand strip there each frame. When false/absent the band reserves nothing and no strip layer
   * mounts, so the scene is byte-for-byte today's. */
  resourceStripActive?: boolean;
  /** The immutable strip snapshot the DOM `ResourceStripPanel` publishes (selected series + pre-projected
   * bucket day-offsets + whole-series max). Writing it repaints ONLY the strip (a `stripDirtyRef` flag),
   * never the main scene. `null` ⇒ the band draws just its axis rule (the DOM shows the empty/loading
   * state). Ignored unless {@link resourceStripActive}. */
  resourceStrip?: ResourceStripSnapshot | null;
  // ── The minimap panel (ADR-0100, minimap M2) ─────────────────────────────────────────────
  // Both default-absent ⇒ no panel mounts, the rAF loop does no minimap work, and the frame is
  // byte-for-byte the pre-minimap paint (the rollback contract is this pair plus a commit boundary
  // — no VITE_ flag, ADR-0088).
  /** When true, mount the minimap panel in the container's bottom-right and keep its picture
   * fresh from the frame loop (rebuilt on scene change only — never per frame). */
  minimapActive?: boolean;
  /** The panel's close button (×). The panel is host-toggled, so closing is the host's move. */
  onMinimapClose?: () => void;
  /** Fallback focus target for the panel's × when its captured opener is unusable (reload). */
  minimapDismissFocusRef?: React.RefObject<HTMLElement | null>;
  /**
   * Publishes the node the host portals the **"Diagram viewport" cluster** into (toolbar-redesign
   * M4). The canvas owns the corner — the column, its inset, the minimap above it, and the reveal
   * margin — and the host owns the cluster's contents, because `TsldToolbarContext` is derived in
   * the workspace (the `useChromeSlot` pattern). Absent ⇒ no slot is rendered and the column holds
   * only the minimap.
   */
  onViewportSlot?: (node: HTMLDivElement | null) => void;
  /**
   * Where to draw the column, when the host wants it elsewhere in the DOM than the canvas's own box.
   * `TsldPanel` puts a host node **after** the parallel activity list, because Tab order is DOM
   * order and the column is inside the canvas box, which is *before* the list: the minimap and the
   * cluster would otherwise be tabbed to before the diagram's own keyboard surface, the opposite of
   * canvas, then minimap, then cluster (US-3). `undefined` draws the column in place (the canvas
   * mounted alone); `null` is a host that has not mounted yet and draws nothing for that commit.
   */
  columnHost?: HTMLElement | null;
  /**
   * The box that is actually on screen for this canvas. The canvas root keeps a minimum height
   * (`TsldPanel`'s `min-h-[240px]`) and the stage clips what overflows it, so below a short foot
   * row's worth of height the root's own bottom is **below** the visible edge — and a column
   * anchored to the root's bottom is anchored to a place nobody can see, with its buttons still in
   * the Tab order. This element's bottom is the real one; the column is lifted by the difference.
   * Absent ⇒ the root is the visible box.
   */
  visibleBoxRef?: React.RefObject<HTMLElement | null>;
  /** Reports whether the stage has room for the minimap, so the host's toggle can say why it is
   * shut. Fires on change only. */
  onMinimapRoomChange?: (room: boolean) => void;
  /** Imperative handle so the toolbar can command zoom presets / steps (ADR-0026 D3 seam). */
  controlRef?: React.Ref<TsldCanvasHandle>;
  /** Fires only when the active zoom preset changes (a stop-boundary crossing) — never per frame —
   * so the toolbar can reflect the active preset without per-frame React state. */
  onZoomStopChange?: (level: ZoomLevel) => void;
  /**
   * The pinned WBS band (ADR-0063): the groups to draw, or `null` when the band is off. The host
   * derives them (`features/wbs`) because the canvas imports no other feature (ADR-0026 §8).
   */
  wbsBandGroups?: readonly WbsBandGroup[] | null;
  /**
   * The band's reserved height in px — **`0` when the band is off**, which is what makes
   * `measure()` subtract nothing and the scene byte-for-byte today's. Derived by the host from the
   * same groups, so this component and the create popover cannot disagree about the offset.
   */
  wbsBandHeightPx?: number;
  /** Selecting a summary from a band bar. Never called for the derived bucket, which has no id. */
  onSelectBandSummary?: (activityId: string) => void;
  /**
   * The swimlane gutter's reservation at the left, in px — **`0` when it is off**, which is what
   * makes `measure()` subtract nothing and no gutter mount: the canvas is then exactly today's.
   * The host picks one of two fixed widths (`gutterWidthFor`) and passes the same number to
   * the create popover's x through {@link sceneOrigin}.
   */
  gutterWidthPx?: number;
  /**
   * What the gutter's labels say. Neutral on purpose: the canvas imports no other feature
   * (ADR-0026 §8), so the host maps the swimlanes onto `GutterSwimlane`. Ignored at width 0.
   */
  gutter?: Pick<SwimlaneGutterProps, 'swimlanes' | 'actions'> | null;
  /** Reports whether the container can hold the EXPANDED gutter, so the host's control can say
   * why it is shut. Fires on change only; the `minimapRoom` form. */
  onGutterRoomChange?: (room: boolean) => void;
}

/** Approximate popover footprint (w-56 + fields) used to keep it inside the canvas. */
const POPOVER_W = 224;
const POPOVER_H = 140;
const POPOVER_MARGIN = 8;

/**
 * The backing-store ratio: the display's, capped at 2, times the workspace's scale. A scaled canvas is
 * drawn at `scale` of its layout size, so a store sized to the layout resamples and blurs it; sized to
 * the pixels it is drawn at, it is as sharp as at 1 (SC-7, `m0-measurement.md` §2.6). The cap is on the
 * display, not on the product, so a 0.75 scale on a 2x display is 1.5.
 */
function getDpr(scale = 1): number {
  return Math.min(globalThis.devicePixelRatio || 1, 2) * scale;
}

/** Keep the create popover fully inside the canvas by clamping its anchor to the surface. */
function clampAnchor(point: Point, size: Size): Point {
  return {
    x: Math.max(POPOVER_MARGIN, Math.min(point.x, size.width - POPOVER_W - POPOVER_MARGIN)),
    y: Math.max(POPOVER_MARGIN, Math.min(point.y, size.height - POPOVER_H - POPOVER_MARGIN)),
  };
}

/** The live ghost rect for the in-flight gesture, or null when idle. */
function liveGhostRect(state: GestureState, view: Viewport): Rect | null {
  if (state.kind === 'creating') {
    const left = Math.min(state.originDay, state.currentDay);
    const right = Math.max(state.originDay, state.currentDay);
    return dayCellRect(left, right, state.laneIndex, view);
  }
  if (state.kind === 'repositioning') {
    // Free-2D (M4): the ghost tracks the live day column AND lane row under the pointer.
    return dayCellRect(
      state.currentStartDay,
      state.currentStartDay + state.spanDays,
      state.currentLaneIndex,
      view,
    );
  }
  return null;
}

/**
 * The OTHER selected bars' destinations during a plural drag (`docs/TECH_DEBT.md` #108's preview
 * half), or null in every other state. Each peer's own drawn rect, shifted by the grabbed bar's
 * live day/lane delta in PIXELS — the same per-activity delta the release writes through
 * `bulkMoveSnapshots`, lane part clamped as `moveMany` clamps it, so the preview cannot disagree
 * with the write about where a bar lands.
 * Null unless the drag's subject is one of a PLURAL selection: a single-bar drag adds not one
 * call to the overlay, which is the parity/draw-budget contract. Exported for unit tests (pure).
 */
export function livePeerGhostRects(
  state: GestureState,
  selectedIds: readonly string[] | undefined,
  lookup: (id: string) => RenderActivity | undefined,
  view: Viewport,
  dataDate: string,
): Rect[] | null {
  if (state.kind !== 'repositioning' || !selectedIds || selectedIds.length < 2) return null;
  if (!selectedIds.includes(state.activityId)) return null;
  const dx = (state.currentStartDay - state.originStartDay) * view.pxPerDay;
  // The lane part goes through the same set-level clamp the release writes, so a peer is never
  // previewed above lane 0 while the drop would hold the set at the top.
  const selected = selectedIds.flatMap((id) => {
    const found = lookup(id);
    return found ? [found] : [];
  });
  const { laneDelta } = clampLaneDelta(selected, {
    dayDelta: 0,
    laneDelta: state.currentLaneIndex - state.laneIndex,
  });
  const dy = laneDelta * LANE_HEIGHT;
  const rects: Rect[] = [];
  for (const id of selectedIds) {
    if (id === state.activityId) continue;
    const activity = lookup(id);
    if (!activity) continue;
    const rect = activityRect(activity, view, dataDate);
    if (!rect) continue;
    rects.push({ x: rect.x + dx, y: rect.y + dy, w: rect.w, h: rect.h });
  }
  return rects.length > 0 ? rects : null;
}

/**
 * The activity a gesture is currently dragging or resizing (ADR-0054 §1) — the bar the scene dims
 * so its ghost reads as the bar itself moving rather than a second shape beside it. A `creating`
 * gesture has no source bar yet, and the link / LOE tools move nothing. Exported for unit tests.
 */
export function gestureSourceId(state: GestureState): string | null {
  return state.kind === 'repositioning' || state.kind === 'resizing' ? state.activityId : null;
}

/**
 * Full-fidelity detail for that gesture's ghost (ADR-0054 §1): the manipulated bar's own label,
 * progress and glyph, so the ghost looks like the thing being moved. A create has no activity to
 * describe yet, so it ghosts plain — there is nothing truthful to draw. Exported for unit tests.
 */
export function gestureGhostDetail(
  state: GestureState,
  lookup: (id: string) => RenderActivity | undefined,
): GhostDetail | null {
  const id = gestureSourceId(state);
  if (id === null) return null;
  const activity = lookup(id);
  if (!activity) return null;
  return {
    label: activity.label,
    ...(activity.percentComplete === undefined
      ? {}
      : { percentComplete: activity.percentComplete }),
    ...(isMilestone(activity.type) ? { milestone: true } : {}),
  };
}

/** The in-flight resize ghost + its live readout (ADR-0052 M2/M3), or null. A finish drag pins
 * the start (label = the tentative duration); a start drag pins the finish and moves the left
 * edge (label = the tentative start date + duration — the two numbers the planner is choosing).
 * Exported for unit tests (pure). */
export function liveResize(
  state: GestureState,
  view: Viewport,
  dataDate: string,
  isWorkingDay?: ((dayOffset: number) => boolean) | null,
): ResizeOverlay | null {
  if (state.kind !== 'resizing') return null;
  // The gesture tracks CANVAS COLUMNS; the duration the activity ends up with is counted in
  // WORKING days. Over a weekend those differ, so a raw column count in the chip would promise a
  // number the commit cannot deliver — the exact thing this readout exists to prevent. Converted
  // through the same helper the write uses, so the chip and the saved duration are one number.
  // Without a calendar (not loaded) the column count is all there is, which is today's behaviour.
  const drawnEnd = state.currentStartDay + state.currentDurationDays - 1;
  const days = `${drawnSpanPlacement(state.currentStartDay, drawnEnd, isWorkingDay ?? null).durationDays}d`;
  return {
    rect: dayCellRect(
      state.currentStartDay,
      state.currentStartDay + state.currentDurationDays - 1,
      state.laneIndex,
      view,
    ),
    label:
      state.edge === 'start'
        ? `${formatCalendarDate(addCalendarDays(dataDate, state.currentStartDay))} · ${days}`
        : days,
  };
}

/** The in-flight lag-anchor drag's readout chip (ADR-0052 M3), or null: the tentative anchor's
 * screen point (the FORWARD anchor mapping over the drag's own lag-calendar walk — the exact
 * inverse pair of the gesture's `lagFromAnchorDay`) plus a compact `SS + 3d` / `FS - 1d` label.
 * Exported for unit tests (pure). */
export function liveLag(state: GestureState, view: Viewport): LagOverlay | null {
  if (state.kind !== 'lagDragging') return null;
  const day = lagAnchorDay(
    state.predStartDay,
    state.predFinishDay,
    state.depType,
    state.currentLagDays,
    state.walk,
  );
  const n = state.currentLagDays;
  return {
    x: screenXOfDay(day, view),
    y: state.anchorY,
    label: `${state.depType} ${n < 0 ? '-' : '+'} ${Math.abs(n)}d`,
  };
}

/** Build the {@link LagGrab} context for a `lagAnchor` press (ADR-0052 M3): the edge's type/lag,
 * the predecessor's day span (the anchor walk's base), the lag-calendar-resolved walk, and the
 * anchor bar's centre y for the readout chip. Undefined when the edge or its bars aren't drawn. */
function lagGrabOf(
  edges: readonly RenderEdge[],
  activities: readonly RenderActivity[],
  dependencyId: string,
  view: Viewport,
  dataDate: string,
  planWalk: DayWalk,
): LagGrab | undefined {
  const edge = edges.find((e) => e.id === dependencyId);
  if (!edge) return undefined;
  const pred = activities.find((a) => a.id === edge.predecessorId);
  // The draggable (offset) anchor sits on the successor for FS/FF, the predecessor for SS/SF —
  // the same rule classifyHit used to report the zone.
  const anchorBarId =
    edge.type === 'FS' || edge.type === 'FF' ? edge.successorId : edge.predecessorId;
  const anchorBar = activities.find((a) => a.id === anchorBarId);
  if (!pred || pred.drawnStart === null || !anchorBar) return undefined;
  const rect = activityRect(anchorBar, view, dataDate);
  if (!rect) return undefined;
  const predStartDay = axisDayOf(pred.type, dataDate, pred.drawnStart);
  const predFinishDay =
    pred.drawnFinish === null ? predStartDay : axisDayOf(pred.type, dataDate, pred.drawnFinish);
  return {
    dependencyId,
    type: edge.type,
    lagDays: edge.lagDays ?? 0,
    predStartDay,
    predFinishDay,
    walk: edge.lagCalendar === 'TWENTY_FOUR_HOUR' ? ELAPSED_DAY_WALK : planWalk,
    anchorY: rect.y + rect.h / 2,
  };
}

/** The picked-first-endpoint rect while a two-click tool waits for the second click — the `link` tool's
 * predecessor (M5) or the LOE tool's start driver (Stage D) — or null when not mid-pick. Drawn as a
 * highlight ring so the "now pick the second endpoint" step reads on the canvas. */
function linkPickRect(
  state: GestureState,
  view: Viewport,
  activities: readonly RenderActivity[],
  dataDate: string,
): Rect | null {
  const pickedId =
    state.kind === 'linkPicking'
      ? state.predecessorId
      : state.kind === 'loePicking'
        ? state.startId
        : null;
  if (pickedId === null) return null;
  const source = activities.find((a) => a.id === pickedId);
  return (source && activityRect(source, view, dataDate)) || null;
}

const NO_LINKS: ReadonlyMap<RenderEdge, Point[]> = new Map();

/** Build the body-grab (current day span + lane) the machine needs to reposition an activity. */
function bodyGrab(
  activities: readonly RenderActivity[],
  id: string,
  dataDate: string,
): BodyGrab | undefined {
  const a = activities.find((x) => x.id === id);
  if (!a || a.drawnStart === null) return undefined;
  const startDay = axisDayOf(a.type, dataDate, a.drawnStart);
  const endDay = a.drawnFinish === null ? startDay : axisDayOf(a.type, dataDate, a.drawnFinish);
  return {
    id,
    startDay,
    endDay,
    laneIndex: a.laneIndex,
    ...(a.startFrozen ? { startFrozen: true } : {}),
  };
}

/**
 * Reconcile one ruler row's label pool against a tick list: reuse/create absolutely-positioned
 * spans, position each at its band start (year/month bands clamp their label to the left edge so
 * the current period stays visible — "sticky"), and hide the surplus. A row given `centreWidth`
 * instead centres each label over the visible part of its band (see {@link rulerLabelBox}). No
 * per-frame allocation after warm-up, and no React — the whole ruler updates imperatively from the
 * rAF loop (ADR-0026 D3).
 */
function syncRulerRow(
  row: HTMLDivElement,
  pool: HTMLSpanElement[],
  ticks: { x: number; label: string; end?: number }[],
  clampLeft: boolean,
  centreWidth?: number,
  labelWidth = 0,
): void {
  for (let i = 0; i < ticks.length; i += 1) {
    let node = pool[i];
    if (!node) {
      node = document.createElement('span');
      node.style.position = 'absolute';
      node.style.left = '0';
      node.style.whiteSpace = 'nowrap';
      node.style.paddingInline = '3px';
      node.style.boxSizing = 'border-box';
      row.appendChild(node);
      pool[i] = node;
    }
    const tick = ticks[i]!;
    if (centreWidth !== undefined) {
      const box = rulerLabelBox(tick, centreWidth, true, labelWidth);
      node.style.transform = `translateX(${box.left}px)`;
      node.style.width = box.width === null ? '' : `${box.width}px`;
      node.style.textAlign = box.width === null ? '' : 'center';
    } else {
      const left = clampLeft ? Math.max(0, tick.x) : tick.x;
      node.style.transform = `translateX(${left}px)`;
    }
    node.textContent = tick.label;
    node.style.display = '';
  }
  for (let i = ticks.length; i < pool.length; i += 1) pool[i]!.style.display = 'none';
}

/**
 * Reconcile the ruler's month-tint layer: one absolutely-positioned span per odd-ordinal month in
 * view, spanning the ruler's full height behind the label rows. Pooled like the label rows.
 */
function syncRulerTint(
  layer: HTMLDivElement,
  pool: HTMLSpanElement[],
  bands: readonly { x: number; width: number }[],
): void {
  for (let i = 0; i < bands.length; i += 1) {
    let node = pool[i];
    if (!node) {
      node = document.createElement('span');
      node.style.position = 'absolute';
      node.style.left = '0';
      node.style.top = '0';
      node.style.height = '100%';
      // The token the canvas paints its month band with, so the ruler's stripes continue the
      // diagram's rather than adding a second tint. A literal class so Tailwind's scanner sees it.
      node.className = 'bg-canvas-band';
      layer.appendChild(node);
      pool[i] = node;
    }
    node.style.transform = `translateX(${bands[i]!.x}px)`;
    node.style.width = `${bands[i]!.width}px`;
    node.style.display = '';
  }
  for (let i = bands.length; i < pool.length; i += 1) pool[i]!.style.display = 'none';
}

/**
 * The axis-marker width cache's cap. Reached only by the transient row, whose labels are unbounded;
 * past it the map clears wholesale rather than evicting, because an LRU would cost more code than
 * the 0.041 ms it saves (M0-T7) and the three persistent labels are re-measured on the next frame
 * either way.
 */
const AXIS_MARKER_WIDTH_CACHE_MAX = 256;

function rememberWidth(cache: Map<string, number>, label: string, width: number): void {
  if (cache.size >= AXIS_MARKER_WIDTH_CACHE_MAX) cache.clear();
  cache.set(label, width);
}

/**
 * The axis markers' shared shape, and their two treatments.
 *
 * Written as literal class strings so Tailwind's scanner sees them — these nodes are created with
 * `document.createElement` from the rAF loop, so there is no JSX for the scanner to read.
 *
 * The hues come from the tokens the painter's own pills used (`render/palette.ts:103`, `:112`), so
 * the marks keep the marker-channel vocabulary they have always had; because the ruler sits inside
 * `<Surface tone="canvas">` (`TsldPanel.tsx:2478`) these resolve the DIAGRAM's family rather than
 * the page's, with no work — the seam ADR-0102 found the painter had never crossed. Both pairs are
 * gated by `token-contrast.test.ts`: each fill at 3:1 against the ruler ground (1.4.11) and each
 * word at 4.5:1 on its own fill (1.4.3).
 *
 * `h-3.5` matches the ruler's own rows — the proven height for 12 px text in this band, rather than
 * a number chosen to fit — and `inline-flex items-center` centres the word in it. Deliberately no
 * arbitrary values: the first version used `leading-[14px]` and `px-[3px]`, which pushed
 * `token-architecture.test.ts`'s sizing ratchet from 18 to 20 and tripped its "no arbitrary TYPE
 * sizes at all" assertion. The ratchet is right and the class was lazy; `items-center` and `px-1`
 * say the same thing in the ramp's own vocabulary.
 */
const AXIS_MARKER_CLASS = 'inline-flex h-3.5 items-center rounded-sm px-1 text-xs';
const AXIS_MARKER_DATA_DATE_CLASS = `${AXIS_MARKER_CLASS} bg-foreground text-background`;
const AXIS_MARKER_TODAY_CLASS = `${AXIS_MARKER_CLASS} bg-destructive text-destructive-foreground`;
/**
 * The transient cursor readout's treatment: the canvas chip's own colours — the bar fill with a
 * ring-hued outline — because it is a **live, temporary** mark and must not read as one of the two
 * standing facts beside it. The ring is what said so on the canvas (`docs/DESIGN_SYSTEM.md`'s
 * marker-channel table gives the ring hue to the cursor guideline for exactly this reason) and is
 * what says so here.
 *
 * **`bg-primary`, and this shipped once as `bg-card`, which three independent reviews blocked.**
 * `--card` and `--card-foreground` are ADR-0097 **resets**: deliberately absent from the
 * `[data-surface='canvas']` rebind, so inside `<Surface tone="canvas">` they resolve the PAGE's
 * white card rather than anything the diagram's family says — measured **1.13:1** against the ruler
 * ground, a mark whose fill is invisible and whose whole legibility rides on a 1 px ring. The old
 * canvas chip used `palette.bar` (= `--primary`, `render/palette.ts`), which IS rebound here, so
 * this is what the docblock above always claimed and what the code now does.
 *
 * It is also the second recorded instance of one defect: `docs/TECH_DEBT.md` **#162** logs the same
 * mistake in `TsldLegend.tsx`, one file over, raised the day before this epic began. The two
 * persistent treatments picked rebound tokens correctly and the third did not — the "one correct
 * pattern applied to a control and not its neighbour" shape this register has now recorded six
 * times, occurring inside the epic whose own ADR quotes it.
 */
const AXIS_MARKER_CURSOR_CLASS = `${AXIS_MARKER_CLASS} bg-primary text-primary-foreground ring-ring ring-1`;

/**
 * The Canvas 2D TSLD painter (ADR-0026). Draws the plan's computed schedule from the pure
 * render model, with cursor-anchored wheel zoom and drag-to-pan; the canvas is
 * **`aria-hidden`** (assistive tech uses the parallel representation in {@link TsldPanel}).
 *
 * **M2:** when `editing` is on, a second, pointer-transparent **interaction canvas** sits on
 * top and paints the live/pending edit ghost, and pointer-downs are routed through the pure
 * {@link reduce gesture machine}: in `add-activity` mode a drag draws a create ghost and emits
 * a `create` intent on release; in `select` mode a drag on a bar body starts a reposition ghost
 * that commits a `reposition` intent on drop (or selects the bar if it never moved), while empty
 * space keeps the M1 pan/select path. Committed edits go to `onIntent`; `TsldPanel` owns the
 * mutation + recalc (ADR-0026 §8). With `editing` off this is byte-for-byte the M1 read-only canvas.
 */
export function TsldCanvas({
  activities,
  edges,
  dataDate,
  selectedId,
  selectedIds,
  onSelect,
  onSelectLink,
  selectedLinkId = null,
  onBarMenu,
  onSelectRegion,
  onPressComplete,
  onActivateBar,
  fitSignal,
  viewKey,
  restoreView,
  onViewSettled,
  onOverviewChange,
  describeBar,
  editing = false,
  mode = 'select',
  createType,
  linkType,
  laneRange,
  canReposition = false,
  canResize = false,
  canLag = false,
  onIntent,
  onLoeSpanStep,
  onLinkPickStep,
  dropLinkPickSignal = 0,
  linkPickPredecessorId = null,
  loePickStartId = null,
  onExitAddMode,
  pending = null,
  writeGhost = null,
  writeBusy = false,
  view,
  isWorkingDay = null,
  todayOffset = null,
  todayFraction = null,
  dimmedIds,
  barFill,
  barInk,
  baselineGhosts,
  levelledGhosts,
  compareGhosts,
  compareLinks,
  flaggedIds,
  swimlaneMarks,
  resourceStripActive = false,
  minimapActive = false,
  onMinimapClose,
  minimapDismissFocusRef,
  onViewportSlot,
  columnHost,
  visibleBoxRef,
  onMinimapRoomChange,
  resourceStrip = null,
  controlRef,
  onZoomStopChange,
  wbsBandGroups = null,
  wbsBandHeightPx = 0,
  onSelectBandSummary,
  gutterWidthPx = 0,
  gutter = null,
  onGutterRoomChange,
}: TsldCanvasProps): React.ReactElement {
  // The painter draws from concrete resolved token colours (Canvas 2D `fillStyle` can't take a `var()`),
  // so the palette must re-resolve on a theme switch. `useThemeVersion` (the shared theme-mutation
  // counter, one source of truth) bumps then; an effect below re-resolves `paletteRef` + repaints. The
  // rAF loop reads the ref, so no per-frame work and no stale closure.
  const themeVersion = useThemeVersion();
  // The element whose scope the painter reads (ADR-0097 Landing E). Published as STATE by
  // `CanvasSurfaceProvider`, so this re-renders exactly once when the diagram's `<Surface>` mounts
  // and the palettes below re-resolve against the diagram's ground instead of the page's.
  const canvasSurface = useCanvasSurface();
  const paletteRef = useRef<TsldPalette | null>(null);
  paletteRef.current ??= resolveTsldPalette(canvasSurface);
  // The resource-strip layer (Stage E, ADR-0049): its own re-resolved palette (Canvas 2D can't take a
  // `var()`), the sibling band `<canvas>`, the published data snapshot (a ref — no per-frame React),
  // and a **separate** dirty flag set by DATA changes (picker/bucket/refetch/theme) so a strip-only
  // change never repaints the main scene. All inert when the strip is inactive (the parity gate).
  const stripPaletteRef = useRef<ResourceStripPalette | null>(null);
  stripPaletteRef.current ??= resolveResourceStripPalette(canvasSurface);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const interactionCanvasRef = useRef<HTMLCanvasElement>(null);
  const stripCanvasRef = useRef<HTMLCanvasElement>(null);
  const stripRef = useRef<ResourceStripSnapshot | null>(resourceStrip);
  // Mirrors the prop for `getResourceStrip`, whose handle is created once and so cannot close over it.
  const stripActiveRef = useRef(resourceStripActive);
  const stripDirtyRef = useRef(true);
  // The WBS band layer (ADR-0063) — the strip's trio reflected to the top of the container: its own
  // re-resolved palette, its own sibling `<canvas>`, its own dirty flag (so a groups-only change
  // never repaints the scene), plus the last frame's placed bars for the hit-test. All inert when
  // the band is off, which is the parity path.
  const wbsBandPaletteRef = useRef<WbsBandPalette | null>(null);
  wbsBandPaletteRef.current ??= resolveWbsBandPalette(canvasSurface);
  const wbsBandCanvasRef = useRef<HTMLCanvasElement>(null);
  const wbsBandDirtyRef = useRef(true);
  const wbsBandBarsRef = useRef<readonly WbsBandBar[]>([]);
  const wbsBandGroupsRef = useRef<readonly WbsBandGroup[] | null>(wbsBandGroups);
  // The minimap layer (ADR-0100): the visible picture canvas (inside `TsldMinimap`), the DOM
  // rectangle the loop transforms, the scene-change dirty flag, and the world→box mapping the
  // last build produced. The bitmap's dirty rule is DATA + theme + dpr — deliberately not the
  // scene effect below, which also runs on selection changes the picture must ignore (M2-T4's
  // spy is the gate on exactly that).
  const minimapCanvasRef = useRef<HTMLCanvasElement>(null);
  const minimapRectRef = useRef<HTMLDivElement>(null);
  const minimapDirtyRef = useRef(true);
  const minimapMappingRef = useRef<MinimapMapping | null>(null);
  // Responsive withdrawal (M4 ux gate; the route M2-T6 named): below this measured canvas
  // width the fixed 200×120 panel plus its clearances covers more than a third of the diagram
  // it exists to summarise, and — unlike the Legend — it cannot be dragged out of the way, so
  // it withdraws. Derived, not taste: 3 × MINIMAP_BOX.width. Defaults TRUE so an unmeasured
  // surface (jsdom, first frame) never suppresses the panel; only a real measure (> 1px wide)
  // may withdraw it.
  const [minimapRoom, setMinimapRoom] = useState(true);
  // The expanded gutter's room, from the CONTAINER's width (not the stage's, which the gutter itself
  // changes). Defaults TRUE for the same unmeasured-surface reason as `minimapRoom`.
  const [gutterRoom, setGutterRoom] = useState(true);
  const gutterRef = useRef<HTMLDivElement>(null);
  const gutterModelRef = useRef(gutter);
  const gutterSyncRef = useRef<{
    originY: number;
    height: number;
    model: unknown;
    root: Element | null;
  }>({ originY: Number.NaN, height: -1, model: null, root: null });
  // Whether the visible stage can hold the cluster at all. When it cannot (a short stage under a tall
  // foot row) the column is withdrawn rather than drawn clipped, because clipped is invisible and
  // still focusable — a Tab stop nobody can see (WCAG 2.4.7). Zoom and Fit stay one press away in
  // `View ▾`.
  const [clusterRoom, setClusterRoom] = useState(true);
  // How far the canvas root's bottom edge is below the edge that is on screen (see `visibleBoxRef`).
  const [clipShift, setClipShift] = useState(0);
  const clipShiftRef = useRef(0);
  // Bumped whenever the visible stage or the canvas root changes size, so the keyboard reveal runs
  // again against the stage as it now is (a selection docks its bar a frame before the stage settles).
  const [stageTick, setStageTick] = useState(0);
  const stageKeyRef = useRef('');
  const clusterRoomRef = useRef(true);
  // The column the minimap and the viewport cluster share (toolbar-redesign M4). Its LIVE rect is
  // what the keyboard reveal clears, so the margin follows whatever is actually open.
  const columnRef = useRef<HTMLDivElement>(null);
  // A column withdrawn under the reader's focus hands it to the diagram's list (the minimap's own
  // dismiss target) and says where the controls went; `View ▾` ▸ Zoom is the route that stays.
  useWithdrawnColumnHandoff({
    columnRef,
    withdrawn: !clusterRoom,
    target: minimapDismissFocusRef,
    fallbackSelector: CLUSTER_WITHDRAWN_FALLBACK,
    message: CLUSTER_WITHDRAWN_MESSAGE,
  });
  const coarse = useCoarsePointer();
  const coarseRef = useRef(coarse);
  const republishRoomRef = useRef<() => void>(() => {});
  const viewRef = useRef<Viewport>(DEFAULT_VIEWPORT);
  /** The links as the last frame drew them. */
  const linkLinesRef = useRef<ReadonlyMap<RenderEdge, Point[]>>(NO_LINKS);
  const machineCtx = () => ({
    mode,
    view: viewRef.current,
    dataDate,
    ...(createType ? { createType } : {}),
    ...(linkType ? { linkType } : {}),
    ...(laneRange ? { laneRange } : {}),
  });
  // Read by the frame loop, which is set up once and must see today's tool and lane limits.
  const machineCtxRef = useRef(machineCtx);
  const linkTypeRef = useRef<DependencyType>(linkType ?? 'FS');
  useLayoutEffect(() => {
    machineCtxRef.current = machineCtx;
    linkTypeRef.current = linkType ?? 'FS';
  });
  const sizeRef = useRef<Size>({ width: 0, height: 0 });
  // The workspace scale the backing stores were last sized at (`measure`), read by the paint loop.
  const scaleRef = useRef(1);
  const dirtyRef = useRef(true);
  const fittedRef = useRef(false);
  /** A press of Fit is waiting for the next frame, as against a first view or another plan's. */
  const fitPressedRef = useRef(false);
  /** Every row is squeezed on screen (`render/overview.ts`). The ref is the frame loop's; the state draws. */
  const overviewRef = useRef(false);
  const [overview, setOverview] = useState<number | null>(null);
  const offPlanRef = useRef(false);
  const [offPlan, setOffPlan] = useState(false);
  const extentRef = useRef<{
    of: readonly RenderActivity[];
    extent: ReturnType<typeof worldExtent>;
  } | null>(null);
  const [tip, setTip] = useState<{ id: string; x: number; top: number; bottom: number } | null>(
    null,
  );
  const tipTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tipIdRef = useRef<string | null>(null);
  const hideTip = useCallback((): void => {
    if (tipTimerRef.current !== null) clearTimeout(tipTimerRef.current);
    tipTimerRef.current = null;
    if (tipIdRef.current === null) return;
    tipIdRef.current = null;
    setTip(null);
  }, []);
  useEffect(() => hideTip, [hideTip]);
  const viewCallbacksRef = useRef({ restoreView, onViewSettled, onOverviewChange });
  useLayoutEffect(() => {
    viewCallbacksRef.current = { restoreView, onViewSettled, onOverviewChange };
  });
  // Whether the surface is on-screen (an IntersectionObserver drives it below). When it's hidden —
  // the short-body swap showing the activities panel, so the diagram row is `display:none` — the rAF loop
  // skips its paint/measure work (TECH_DEBT #30d). Defaults visible; where IntersectionObserver is
  // absent (jsdom) it stays visible, so the render path is unchanged under test.
  const visibleRef = useRef(true);

  // Live gesture + pending ghost drive the interaction layer; read by the rAF loop, so both
  // live in refs (per-frame writes must not go through setState — ADR-0026 D3).
  const gestureRef = useRef<GestureState>(IDLE);
  const gestureActiveRef = useRef(false);
  const interactionDirtyRef = useRef(true);
  // The idle-hovered bar's rect (ADR-0052 M4): published by the pointermove idle-hover branch
  // (which already classifies per move while the resize/lag zones are armed — no new hit-test)
  // and drawn as the hover ring on the interaction layer. Flag-off it is never written, so the
  // overlay stays byte-for-byte today's (the parity gate).
  const hoverRef = useRef<Rect | null>(null);
  // The last pointer position over the surface (ADR-0054 §2), for the cursor date readout. Written
  // per move (the readout tracks the pointer by design) but only ever read on the interaction
  // layer, which a move already repaints — so it adds no frame the surface was not drawing.
  // Flag-off nothing writes it and the overlay field stays null.
  const cursorPointRef = useRef<Point | null>(null);
  // The idle-hovered bar's id (ADR-0052 M5): published from the SAME classify as the hover rect
  // above, but into the SCENE (`TsldScene.hoverId`) — the base edge layer draws that bar's
  // incident links transiently highlighted, the pointer twin of the persistent selection
  // highlight (which stays the keyboard/AT-reachable equivalent, WCAG 2.1.1). A scene repaint is
  // marked only when the hovered BAR changes (never per move — the same discipline as the ring).
  // Flag-off the branch never runs, so the scene stays byte-for-byte today's (the parity gate).
  const hoverIdRef = useRef<string | null>(null);
  // The lag anchor drawing emphasised (ADR-0052 M3 discoverability fix): the hovered one, or the
  // one a `lagDragging` gesture holds. Published into the SCENE like `hoverId` (the handles live
  // on the base layer, above the bars), and written only when it actually changes — a scene
  // repaint per hovered-ANCHOR change, never per pointer move. Flag-off nothing writes it.
  const activeLagIdRef = useRef<string | null>(null);
  // The bar the in-flight gesture is dragging (ADR-0054 §1). Published into the SCENE (the bars
  // live on the base layer), so it is written — and the scene marked dirty — only when it actually
  // CHANGES: once when a drag arms and once when it drops, never per pointer move. Flag-off nothing
  // writes it, so the scene stays byte-for-byte today's (the parity gate).
  const gestureSourceIdRef = useRef<string | null>(null);
  // O(1) id→activity lookup for the per-move idle-hover branch (perf review): rebuilt only when
  // the activities ARRAY identity changes (a data rebuild), never per pointer move — a linear
  // `.find` per move over a 2,000-activity plan is avoidable per-frame work.
  const activityIndexRef = useRef<{
    list: readonly RenderActivity[];
    byId: ReadonlyMap<string, RenderActivity>;
  } | null>(null);
  const pendingRef = useRef<PendingGhost | null>(pending ?? writeGhost);
  // Read by the window key listener (set up once), so it sees the current mode/handler.
  const modeRef = useRef(mode);
  const exitAddModeRef = useRef(onExitAddMode);
  // Read by the window key listener (set up once) so an Escape that drops a pick can tell the shell,
  // which is otherwise left stating a pick the machine has already discarded.
  const linkPickStepRef = useRef(onLinkPickStep);
  useEffect(() => {
    modeRef.current = mode;
    exitAddModeRef.current = onExitAddMode;
    linkPickStepRef.current = onLinkPickStep;
  });

  // Canvas-first authoring (ADR-0032 M5) links with the two-click `link` tool, so there is no
  // edge-drag. Under direct manipulation (ADR-0052 §1) the bar ends are RESIZE handles, so the
  // selected-bar edge marks advertise resize (and the painter suppresses them for resize-ineligible
  // types).
  const showEdgeHandles = editing && canResize;
  // Whether a bar-end press/hover means "resize" (ADR-0052 M2/M3): editing + Select tool + a wired
  // handler. `lagArmed` is the same gate for the drawn lag-anchor grab zones (M3) — and, since the
  // fix, for the painted handles that advertise them, so the affordance and the target appear and
  // disappear together (a read-only surface gets neither).
  const resizeArmed = editing && mode === 'select' && canResize;
  const lagArmed = editing && mode === 'select' && canLag;
  // Ground, not data: the flag decides whether the band layer paints at all, so flag-off the scene
  // carries no `monthBands` and the frame is byte-for-byte today's (ADR-0055 §4). The user's own
  // `view?.monthBands` preference only narrows the flag-on case — it
  // never widens flag-off, which is what keeps the parity claim structural. Hoisted to one
  // expression (component-review finding) so the initial scene ref and the resync effect below
  // can't drift out of step.
  // **From `sceneLayers`, the one derivation the EXPORT also uses** — so the screen and the
  // deliverable cannot disagree about which layers exist. Two hand-written compositions is how
  // seven of them went missing from the export (TECH_DEBT #164); a shared derivation that only
  // one caller used would have been the worst of both, and was the state this file shipped in
  // for exactly one commit before a review caught it.
  //
  // **Memoised on `[view]`, which is load-bearing rather than tidy.** `sceneLayers` returns a
  // fresh object; the scene effect below keys on these values, so an unmemoised object would be
  // a new reference every render, marking the scene dirty and repainting every render. Nothing
  // would fail — ADR-0026 D3's render-count invariant has never been asserted (ADR-0078) — the
  // frame budget would simply double. Destructured to primitives so the dep arrays stay stable
  // whatever the memo does.
  const layers = useMemo(() => sceneLayers(view), [view]);
  const { monthBands: monthBandsEnabled, dataDateLine: dataDateLineEnabled } = layers;
  const sceneRef = useRef<TsldScene>({
    activities,
    edges,
    dataDate,
    selectedId,
    selectedIds,
    showEdgeHandles,
    view,
    isWorkingDay,
    todayOffset,
    todayFraction,
    monthBands: monthBandsEnabled,
    dataDateLine: dataDateLineEnabled,
    dimmedIds,
    barFill,
    barInk,
    baselineGhosts,
    levelledGhosts,
    compareGhosts,
    compareLinks,
    flaggedIds,
    swimlaneMarks,
    // M5 hover-driven incident-link highlight — null until the idle-hover branch publishes.
    hoverId: null,
    selectedLinkId,
    // The visible lag-anchor handles ride the SAME gate as their grab zones (`lagArmed`), so the
    // picture never advertises a drag the surface can't perform; `activeLagId` is null until a
    // hover / drag emphasises one.
    lagHandles: lagArmed,
    activeLagId: null,
    // The bar a gesture is dragging (ADR-0054 §1) — null until a gesture arms one.
    gestureSourceId: null,
  });

  /**
   * Publish the bar the in-flight gesture is dragging into the SCENE (ADR-0054 §1), mirroring
   * {@link setActiveLagId}: written — and the scene marked dirty — only when it actually changes,
   * so a drag costs exactly two scene repaints (arm and drop), never one per pointer move. Called
   * after every `gestureRef` transition.
   */
  const syncGestureSource = (): void => {
    const id = gestureSourceId(gestureRef.current);
    if (gestureSourceIdRef.current === id) return;
    gestureSourceIdRef.current = id;
    sceneRef.current = { ...sceneRef.current, gestureSourceId: id };
    dirtyRef.current = true;
  };

  const activityById = (id: string): RenderActivity | undefined => {
    const list = sceneRef.current.activities;
    let index = activityIndexRef.current;
    if (!index || index.list !== list) {
      index = { list, byId: new Map(list.map((a) => [a.id, a])) };
      activityIndexRef.current = index;
    }
    return index.byId.get(id);
  };

  // The date-ruler overlay is updated imperatively from the rAF loop off `viewRef` (ADR-0026 D3 —
  // no per-frame setState). Row containers + reusable element pools live in refs; `rulerSyncRef`
  // snapshots the last synced view so the loop reconciles only when the viewport actually moved.
  const rulerTintRef = useRef<HTMLDivElement>(null);
  const rulerTintPoolRef = useRef<HTMLSpanElement[]>([]);
  const rulerYearsRef = useRef<HTMLDivElement>(null);
  const rulerMonthsRef = useRef<HTMLDivElement>(null);
  const rulerDaysRef = useRef<HTMLDivElement>(null);
  const rulerPoolRef = useRef<{
    years: HTMLSpanElement[];
    months: HTMLSpanElement[];
    days: HTMLSpanElement[];
  }>({ years: [], months: [], days: [] });
  const rulerSyncRef = useRef({ pxPerDay: 0, originX: 0, width: 0, tint: false });
  // The widest day number at the ruler's CURRENT type size (#478). Measured when the surface is
  // measured, never in the per-frame sync, and memoised per computed font so a pan costs nothing.
  const dayLabelWidthRef = useRef(DAY_LABEL_DEFAULT_WIDTH_PX);
  const dayLabelWidthCacheRef = useRef(new Map<string, number>());
  // The widest year label, padding included, at the years row's CURRENT font — the floor under which
  // a year's visible sliver cannot hold its centred label. 0 until measured, so an unmeasured row
  // centres exactly as before rather than guessing a width.
  const yearLabelWidthRef = useRef(0);
  const yearLabelWidthCacheRef = useRef(new Map<string, number>());
  // The AXIS-MARKER band (#148): two rows inside the same 40 px ruler element, so the marks that
  // name the x axis stop being painted over the bars and cost the diagram nothing. Row B is
  // persistent (`Data date`, `Today`) and Row A transient (the cursor readout, M3).
  //
  // **Its dirty rule is its own, deliberately, and not `rulerSyncRef`'s.** That one compares
  // `pxPerDay` / `originX` / `width`, which is exactly right for ticks and wrong for markers: a
  // marker's CONTENT changes on a `useNow` tick (ADR-0056's `todayFraction` moves Today through the
  // day with the viewport perfectly still) and on a toggle, neither of which touches the viewport.
  // Inheriting the ticks' early-return would starve the markers on precisely the frames they exist
  // for.
  const axisMarkerRowRef = useRef<HTMLDivElement>(null);
  const axisMarkerTransientRowRef = useRef<HTMLDivElement>(null);
  const axisMarkerPoolRef = useRef<HTMLSpanElement[]>([]);
  const axisMarkerSyncRef = useRef('');
  // Label → rendered width. `getBoundingClientRect` on a ruler-resident span is a forced synchronous
  // layout; measured at 0.041 ms cold against 0.0015 ms warm (M0-T7), i.e. 27× — so it is cached by
  // label string and read ONLY inside the rAF frame, never in a pointer handler (ADR-0026 D3). The
  // persistent row has exactly three possible labels, so it is cold three times per session.
  //
  // **Bounded, unlike the precedent it is modelled on.** `render/measure.ts`'s `createMeasureCache`
  // documents itself as "bounded by the plan's label count", which is a finite set; this cache is
  // shared with the TRANSIENT row, whose labels are not — a create drag mints a fresh
  // `12 Sep – 30 Sep · 19d` per day the drag crosses, so it could only ever grow for the life of the
  // mounted canvas. The cost is measured in kilobytes rather than megabytes, which is why this is a
  // cap and not a strategy: past the limit it clears wholesale and the next three persistent labels
  // pay 0.041 ms each to come back. A frontend-performance review found this and recommended
  // filing it; capping it is cheaper than the register row.
  const axisMarkerWidthsRef = useRef(new Map<string, number>());
  const axisMarkerCursorNodeRef = useRef<HTMLSpanElement | null>(null);
  const axisMarkerCursorLabelRef = useRef<string | null>(null);
  const cursorAnchorRef = useRef(0);
  // Coarse active-preset feedback: report only when the zoom STOP changes, never per frame.
  const lastStopRef = useRef<ZoomLevel | null>(null);
  const onZoomStopChangeRef = useRef(onZoomStopChange);
  useEffect(() => {
    onZoomStopChangeRef.current = onZoomStopChange;
  });

  const fitSeenRef = useRef(fitSignal);
  useEffect(() => {
    fitPressedRef.current = fitSeenRef.current !== fitSignal;
    fitSeenRef.current = fitSignal;
    fittedRef.current = false;
    dirtyRef.current = true;
  }, [fitSignal, dataDate, viewKey]);

  /** The one place this host centres a view: the minimap's jumps, the presets and the overview's row alike. */
  const centredOn = useCallback(
    (view: Viewport, size: Size, day: number | null, lane: number | null): Viewport =>
      centerOnWorld(view, size, day, lane),
    [],
  );
  const showOverview = useCallback((rows: number | null): void => {
    if (overviewRef.current === (rows !== null)) return;
    overviewRef.current = rows !== null;
    setOverview(rows);
    viewCallbacksRef.current.onOverviewChange?.(rows);
    dirtyRef.current = true;
    interactionDirtyRef.current = true;
  }, []);

  useEffect(() => {
    sceneRef.current = {
      activities,
      edges,
      dataDate,
      selectedId,
      selectedIds,
      showEdgeHandles,
      view,
      isWorkingDay,
      todayOffset,
      todayFraction,
      monthBands: monthBandsEnabled,
      dataDateLine: dataDateLineEnabled,
      dimmedIds,
      barFill,
      barInk,
      baselineGhosts,
      levelledGhosts,
      compareGhosts,
      compareLinks,
      flaggedIds,
      swimlaneMarks,
      // Preserve the live hover highlight across a data/selection rebuild (M5) — the pointer
      // hasn't moved, so the hovered bar's ties should not flicker off. Flag-off this is
      // always null (the branch that writes it never runs), keeping the scene byte-identical.
      hoverId: hoverIdRef.current,
      selectedLinkId,
      lagHandles: lagArmed,
      // Preserved across a rebuild for the same reason as `hoverId`: the pointer hasn't moved (and
      // a drag may be in flight), so the emphasised handle must not blink back to rest.
      activeLagId: activeLagIdRef.current,
      // Preserved across a data/selection rebuild for the same reason as `hoverId` — a drag may be
      // in flight, and the source bar must not blink back to full strength mid-gesture.
      gestureSourceId: gestureSourceIdRef.current,
    };
    dirtyRef.current = true;
    interactionDirtyRef.current = true;
  }, [
    activities,
    edges,
    selectedLinkId,
    dataDate,
    // The flag-derived layers, now that they come from `sceneLayers` rather than being read
    // inline as build-time constants. They are booleans off a `useMemo` keyed on `view`, so they
    // are referentially stable and adding them cannot make this effect run more often — which is
    // the whole reason `layers` is destructured rather than listed as an object.
    selectedId,
    selectedIds,
    showEdgeHandles,
    lagArmed,
    view,
    monthBandsEnabled,
    dataDateLineEnabled,
    isWorkingDay,
    todayOffset,
    todayFraction,
    dimmedIds,
    barFill,
    barInk,
    baselineGhosts,
    levelledGhosts,
    compareGhosts,
    compareLinks,
    flaggedIds,
    swimlaneMarks,
  ]);

  // Report the active preset when the zoom stop crosses a boundary (called at the pxPerDay-changing
  // sites only). Kept off the per-frame path since pan never changes pxPerDay.
  const reportZoomStop = (): void => {
    const level = presetOf(viewRef.current.pxPerDay, sizeRef.current.width);
    if (level !== lastStopRef.current) {
      lastStopRef.current = level;
      onZoomStopChangeRef.current?.(level);
    }
  };

  // The minimap's two navigation commits (ADR-0100 M3) — ONE implementation each, serving
  // both the imperative handle and the panel's own gestures (drag, click-to-jump, keyboard),
  // so the three entry routes structurally cannot disagree about what "centre here" means
  // (the ADR-0065 `routeOrthogonal` rule; `minimap-one-commit.structural.test.ts` pins it).
  // Plain function references reading refs — stable for the handle's `[]` memo.
  const describeMinimapWindow = useCallback((): MinimapWindow => {
    const v = viewRef.current;
    const size = sizeRef.current;
    const leftDay = Math.floor(-v.originX / v.pxPerDay);
    const rightDay = Math.floor((-v.originX + size.width) / v.pxPerDay);
    const laneFrom = Math.max(0, Math.floor(-v.originY / LANE_HEIGHT));
    const laneTo = Math.max(laneFrom, Math.floor((-v.originY + size.height) / LANE_HEIGHT) - 1);
    return {
      startIso: addCalendarDays(sceneRef.current.dataDate, leftDay),
      endIso: addCalendarDays(sceneRef.current.dataDate, rightDay),
      laneFrom,
      laneTo,
    };
  }, []);
  const minimapCenterOnWorld = useCallback(
    (day: number | null, lane: number | null): MinimapWindow | null => {
      const size = sizeRef.current;
      if (size.width <= 1) return null;
      showOverview(null);
      viewRef.current = centredOn(viewRef.current, size, day, lane);
      dirtyRef.current = true;
      interactionDirtyRef.current = true;
      return describeMinimapWindow();
    },
    [describeMinimapWindow, showOverview, centredOn],
  );
  // A swimlane's button took focus: bring the swimlane into view if none of it is (C9). Pans the lane
  // axis only, through the minimap's one navigation primitive, so it is the same transform a drag makes.
  const revealSwimlane = useCallback(
    (swimlane: GutterSwimlane): void => {
      const lane = laneToReveal(swimlane, viewRef.current, sizeRef.current);
      if (lane !== null) minimapCenterOnWorld(null, lane);
    },
    [minimapCenterOnWorld],
  );
  // The TRUE viewport centre as a world point — the drag anchor (M4 B1). A pure read off
  // the refs through the same extracted arithmetic the display rectangle uses, so the
  // anchor and the picture cannot disagree.
  const minimapViewportCentre = useCallback((): { day: number; lane: number } | null => {
    const mapping = minimapMappingRef.current;
    const size = sizeRef.current;
    if (mapping === null || size.width <= 1) return null;
    return sceneWindowRect(viewRef.current, size, LANE_HEIGHT, mapping).centre;
  }, []);
  const minimapPanPages = useCallback(
    (dx: number, dy: number): MinimapWindow | null => {
      const size = sizeRef.current;
      if (size.width <= 1) return null;
      // Moving the VIEW one page later/lower moves the origin the other way — the same pure
      // `pan()` every pointer path uses (M3-T3's requirement is the identity, not the sign).
      showOverview(null);
      viewRef.current = pan(viewRef.current, -dx * size.width, -dy * size.height);
      dirtyRef.current = true;
      interactionDirtyRef.current = true;
      return describeMinimapWindow();
    },
    [describeMinimapWindow, showOverview],
  );

  useImperativeHandle(
    controlRef,
    () => ({
      zoomToPreset: (level: ZoomLevel) => {
        const size = sizeRef.current;
        const before = viewRef.current;
        const scene = sceneRef.current;
        const zoomed = zoomToPreset(before, size, level, MAX_PX_PER_DAY);
        // On the selected bar when there is one. With none, and the whole plan in sight, on today: the
        // middle of the window was a day nobody had asked for, often with no work on it (area 4, 10).
        const selected = scene.activities.find((a) => a.id === scene.selectedId);
        const bar = selected && activityRect(selected, before, scene.dataDate);
        const extent = worldExtent(scene.activities, scene.dataDate);
        if (bar && selected) {
          const day = (bar.x + bar.w / 2 - before.originX) / before.pxPerDay;
          viewRef.current = centredOn(
            zoomed,
            size,
            day,
            bar.y < 0 || bar.y + bar.h > size.height || overviewRef.current
              ? selected.laneIndex
              : null,
          );
        } else if (
          extent !== null &&
          zoomed.pxPerDay > before.pxPerDay &&
          (extent.maxDay - extent.minDay) * before.pxPerDay <= size.width
        ) {
          // A plan that today is not in, all behind or all ahead, is read from its data date.
          const today = scene.todayOffset;
          const now = today != null && today >= extent.minDay && today <= extent.maxDay ? today : 0;
          viewRef.current = centredOn(
            zoomed,
            size,
            Math.min(extent.maxDay, Math.max(extent.minDay, now)),
            null,
          );
        } else viewRef.current = zoomed;
        showOverview(null);
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
        reportZoomStop();
      },
      stepZoom: (factor: number) => {
        showOverview(null);
        viewRef.current = stepZoom(viewRef.current, sizeRef.current, factor, MAX_PX_PER_DAY);
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
        reportZoomStop();
      },
      goToDate: (iso: string) => {
        showOverview(null);
        // Pure pan (scale untouched, so it never crosses a zoom stop → no `reportZoomStop`); a view
        // jump only — no fetch, no persisted state, no schedule change (ADR-0033 "Go to date").
        viewRef.current = panToDate(
          viewRef.current,
          sceneRef.current.dataDate,
          iso,
          GOTO_LEFT_INSET,
        );
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
      },
      centerOnDate: (iso: string) => {
        showOverview(null);
        // Centred variant of `goToDate` (canvas nav): the target day lands at the surface's horizontal
        // centre (inset = half the measured width) rather than the left inset. Pure pan, same guarantees.
        viewRef.current = panToDate(
          viewRef.current,
          sceneRef.current.dataDate,
          iso,
          sizeRef.current.width / 2,
        );
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
      },
      centerOnActivity: (id: string, options): boolean => {
        showOverview(null);
        const size = sizeRef.current;
        if (size.width <= 1) return false;
        const activity = sceneRef.current.activities.find((a) => a.id === id);
        if (!activity) return false;
        const rect = activityRect(activity, viewRef.current, sceneRef.current.dataDate);
        if (!rect) return false;
        // Already in sight: moving the view would only move everything else from under the reader.
        if (
          options?.ifOutOfSight === true &&
          rect.x >= 0 &&
          rect.y >= 0 &&
          rect.x + rect.w <= size.width &&
          rect.y + rect.h <= size.height
        ) {
          return true;
        }
        // The same `revealOffset` the selection-reveal effect and `zoomToActivity` use, for the lane axis.
        viewRef.current = pan(
          viewRef.current,
          size.width / 2 - (rect.x + rect.w / 2),
          revealOffset(rect.y, rect.h, size.height, LANE_HEIGHT),
        );
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
        return true;
      },
      zoomToActivity: (id: string): boolean => {
        showOverview(null);
        const size = sizeRef.current;
        // An unmeasured canvas has no width to divide by, so every derived scale would be garbage.
        if (size.width <= 1) return false;
        const activity = sceneRef.current.activities.find((a) => a.id === id);
        if (!activity || activity.drawnStart === null) return false;
        // It IS `fitToContent`, handed a one-element array — not a second implementation of "frame
        // these". A parallel one would drift from `Fit to plan` about padding and the lane axis, and
        // the drift would only ever be visible to someone using both on the same plan.
        //
        // Two clamps, each for its own reason:
        //  - MIN_CONTEXT_DAYS, because a milestone has zero span and `fitToContent` would frame it to
        //    nothing; a bar with no surrounding days is also unreadable as a *position* in a plan.
        //  - the `day` preset's scale, because zooming past the finest preset leaves `presetOf`
        //    unable to name the result and the zoom control silently misreports where you are
        //    (ADR-0056: a preset is the vocabulary, not just a button).
        const framed = withMinimumSpan(activity, sceneRef.current.dataDate, MIN_CONTEXT_DAYS);
        viewRef.current = fitToContent(
          framed,
          size,
          sceneRef.current.dataDate,
          Math.min(MAX_PX_PER_DAY, pxPerDayForPreset('day', size.width)),
        );
        // **The lane axis is repaired after the fit** (`docs/TECH_DEBT.md` #152). `fitToContent`
        // frames the TIME axis and pins `originY` to the padding — right for whole-plan Fit at
        // lane 0, wrong for one activity in lane 273: proven live, the command announced "Zoomed
        // to A01928" while scrolling it OUT of view (topLane −1.1, visible: false). The
        // selection-reveal effect below cannot repair it, because it runs on selection CHANGE and
        // this command fires with the selection already set. Same `revealOffset` as that effect —
        // one arithmetic, never a second opinion.
        {
          // `activityRect` is null only for an undrawn activity, and the `drawnStart === null`
          // guard above already returned false for that — the check satisfies the type.
          const rect = activityRect(activity, viewRef.current, sceneRef.current.dataDate);
          if (rect) {
            const dy = revealOffset(rect.y, rect.h, size.height, LANE_HEIGHT);
            if (dy !== 0) viewRef.current = pan(viewRef.current, 0, dy);
          }
        }
        // The command owns the scale from here — a later resize preserves it (ADR-0056 M2).
        fittedRef.current = true;
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
        reportZoomStop();
        return true;
      },
      centerOnWorld: minimapCenterOnWorld,
      panPages: minimapPanPages,
      // A pure read of the live viewport (transform + measured size) for the current-view PNG export.
      // Returns copies so a caller can't mutate the rAF-owned refs; never repaints the live canvas.
      getViewport: () => ({ view: { ...viewRef.current }, size: { ...sizeRef.current } }),
      // The strip the band is painting right now, or `null` when it is not open — the export
      // composes the strip iff the planner can see it (ADR-0200 D1). A read of the ref the painter
      // reads, so the file and the screen cannot disagree about what the band holds.
      getResourceStrip: () => (stripActiveRef.current ? stripRef.current : null),
      getSceneLenses: () => {
        const {
          barFill,
          barInk,
          flaggedIds,
          baselineGhosts,
          levelledGhosts,
          compareGhosts,
          compareLinks,
          dimmedIds,
        } = sceneRef.current;
        return {
          barFill,
          barInk,
          flaggedIds,
          baselineGhosts,
          levelledGhosts,
          compareGhosts,
          compareLinks,
          dimmedIds,
        };
      },
    }),
    // Stable — reads live state through refs (the minimap commits and the two below are fixed callbacks).
    [minimapCenterOnWorld, minimapPanPages, centredOn, showOverview],
  );

  // A pointer change (a cover folded back) changes the cluster's height, hence the minimap's room.
  useEffect(() => {
    coarseRef.current = coarse;
    republishRoomRef.current();
  }, [coarse]);

  // Follow the edge that is on screen. Observing both boxes is what catches a foot row growing (the
  // box shrinks, the canvas root does not), which no resize of the root would report.
  useEffect(() => {
    const box = visibleBoxRef?.current;
    const root = containerRef.current;
    if (!box || !root) return;
    const read = (): void => {
      const rootRect = layoutRect(root);
      const shift = Math.max(0, Math.round(rootRect.bottom - layoutRect(box).bottom));
      const key = `${String(shift)}|${String(Math.round(rootRect.height))}`;
      if (key !== stageKeyRef.current) {
        stageKeyRef.current = key;
        setStageTick((tick) => tick + 1);
      }
      if (shift === clipShiftRef.current) return;
      clipShiftRef.current = shift;
      setClipShift(shift);
      republishRoomRef.current();
    };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(box);
    ro.observe(root);
    return () => ro.disconnect();
  }, [visibleBoxRef]);

  // Tell the host, so the Minimap toggle can state why it is shut instead of lighting and drawing
  // nothing. On change only: the first run reports the optimistic default, which is what the host
  // starts with.
  useEffect(() => {
    onMinimapRoomChange?.(minimapRoom);
  }, [minimapRoom, onMinimapRoomChange]);

  useEffect(() => {
    onGutterRoomChange?.(gutterRoom);
  }, [gutterRoom, onGutterRoomChange]);

  // The bar a POINTER last selected, so the reveal effect below can tell a click from an arrow key
  // (diagram-keys-and-selection M6, ADR-0219). Cleared by the reveal effect the moment the selection
  // moves to anything else, so an arrow back to the same bar later is a keyboard selection again.
  const pointerSelectRef = useRef<string | null>(null);
  // Focus-follows-viewport (M5, WCAG 2.4.7/2.4.11): when the selection changes — e.g. keyboard
  // navigation or chain-nav to an off-screen bar — pan the minimum distance so the selected bar's
  // ring is fully on-screen, kept off the edges by a margin so nothing obscures it. A no-op when
  // it has no drawn position.
  //
  // **The margin is for the keyboard.** The old comment promised "a no-op when it's already visible
  // (so pointer selection doesn't jump)", and the 60 px margin made that false for a bar within 60 px
  // of the edge the dock had just shrunk: a click on a low bar slid it up 12 px, and 130 px where the
  // shrink had hidden it (`docs/specs/diagram-keys-and-selection/m5-measurement.md`, H2). A bar the
  // pointer selected is the one the planner just aimed at, so it moves only when the stage really
  // hides some of it, and then by the minimum (margin 0). A keyboard selection keeps `LANE_HEIGHT`,
  // which is what WCAG 2.4.11 wants the focus ring held clear of the edge by.
  useEffect(() => {
    if (!selectedId) {
      pointerSelectRef.current = null;
      return;
    }
    const pointerSelected = pointerSelectRef.current === selectedId;
    if (!pointerSelected) pointerSelectRef.current = null;
    // Skip while a (re-)fit is pending: the next frame reframes the whole plan and would discard
    // this pan anyway, so revealing off the pre-fit viewport is pointless (and would flicker).
    if (!fittedRef.current) return;
    const size = sizeRef.current;
    if (size.width <= 1) return; // not measured yet
    const activity = activities.find((a) => a.id === selectedId);
    // A selected summary is not in the SCENE when the band is on (ADR-0063 §4) — it is a band bar.
    // The band is top-pinned, so it never needs revealing vertically, but it still scrolls out of
    // the viewport horizontally, and a keyboard user arrowing onto an off-screen phase would
    // otherwise be told nothing moved.
    const bandBar =
      !activity && selectedId !== null && wbsBandHeightPx > 0
        ? (wbsBandBarsRef.current.find((b) => b.id === selectedId) ?? null)
        : null;
    const rect = activity
      ? activityRect(activity, viewRef.current, dataDate)
      : bandBar
        ? { x: bandBar.x, y: 0, w: bandBar.w, h: 0 }
        : null;
    if (!rect) return;
    // A bar chosen from the list while every row is squeezed: back to reading size, on that bar.
    if (overviewRef.current) {
      showOverview(null);
      if (activity) {
        viewRef.current = centredOn(
          viewRef.current,
          size,
          (rect.x + rect.w / 2 - viewRef.current.originX) / viewRef.current.pxPerDay,
          activity.laneIndex,
        );
        dirtyRef.current = true;
      }
      return;
    }
    const margin = pointerSelected ? 0 : LANE_HEIGHT;
    // The shared `revealOffset` (render/viewport.ts) — extracted for #152 so `zoomToActivity`
    // repairs the lane axis with the SAME arithmetic rather than a second opinion.
    let dx = revealOffset(rect.x, rect.w, size.width, margin);
    // A band bar has no vertical position in the scene, so only the horizontal pan applies.
    // The visible height, not the canvas's own: with a selection bar docked the stage is clipped
    // below the canvas root's minimum, and a bar revealed to "inside the canvas" was under the foot.
    let dy = bandBar
      ? 0
      : revealOffset(rect.y, rect.h, Math.max(1, size.height - clipShiftRef.current), margin);
    // **The reveal margin for the corner column** (SC-15, WCAG 2.4.11). The column's LIVE rect, in
    // scene coordinates, is an obstacle: a bar revealed into the bottom-right would otherwise land
    // under the cluster or the minimap. Measured here, in the effect, because the column's size
    // changes with the minimap and the pointer and nothing should be cached that can go stale. A
    // band bar is pinned above the scene, so it has nothing to clear.
    const column = columnRef.current;
    const container = containerRef.current;
    // **A bar the pointer selected does not clear the column either.** The press proved a visible part
    // of the bar is not under it (the column's box is wider than its painted cards), and the 1024 x 600
    // journey caught the obstacle step sliding a wholly clickable bar 37 px before the dock had taken
    // anything. The keyboard has no such proof, so it keeps the clearance.
    if (column && container && !bandBar && !pointerSelected && clusterRoomRef.current) {
      const c = layoutRect(column);
      const o = layoutRect(container);
      const origin = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
      const extra = clearOfObstacle(
        { x: rect.x + dx, y: rect.y + dy, w: rect.w, h: rect.h },
        {
          x: c.left - o.left - origin.left,
          y: c.top - o.top - origin.top,
          w: c.width,
          h: c.height,
        },
        margin,
      );
      dx += extra.dx;
      dy += extra.dy;
    }
    if (dx !== 0 || dy !== 0) {
      viewRef.current = pan(viewRef.current, dx, dy);
      dirtyRef.current = true;
      interactionDirtyRef.current = true;
    }
    // `stageTick` is a trigger and not a read: a selection docks its bar in the same commit that
    // selects, and the stage shrinks a frame later, so the first run sees the old, taller stage.
  }, [
    selectedId,
    activities,
    dataDate,
    wbsBandHeightPx,
    gutterWidthPx,
    stageTick,
    centredOn,
    showOverview,
  ]);

  // Publish the held ghost to the loop. The create ghost and the write ghost share the one overlay
  // slot (they are mutually exclusive — see the prop docs), so the in-flight write keeps its
  // optimistic picture even though it no longer rides the `pending` gate. The Escape handler's
  // "no ghost pending" check reads this same ref, so its behaviour is byte-for-byte the old
  // single-prop gate's in both states.
  useEffect(() => {
    pendingRef.current = pending ?? writeGhost;
    interactionDirtyRef.current = true;
  }, [pending, writeGhost]);

  // Publish the resource-strip snapshot to the loop (Stage E, ADR-0049). Writing it marks ONLY the
  // strip dirty (`stripDirtyRef`) — never `dirtyRef` — so a picker/bucket/refetch change repaints the
  // strip band WITHOUT repainting the main scene (the two-dirty-flag decoupling). Inert when the strip
  // is inactive (nothing reads `stripRef` then), so this never affects the scene paint (parity).
  useEffect(() => {
    stripRef.current = resourceStrip;
    // Written with the snapshot, so `getResourceStrip` never sees one without the other.
    stripActiveRef.current = resourceStripActive;
    stripDirtyRef.current = true;
  }, [resourceStrip, resourceStripActive]);

  // Publish the gutter's swimlanes to the loop. Resetting the sync memo makes the next frame rewrite
  // every label, since the cache below is keyed on the view and would otherwise miss a rename.
  useEffect(() => {
    gutterModelRef.current = gutter;
    gutterSyncRef.current = { originY: Number.NaN, height: -1, model: null, root: null };
  }, [gutter]);

  // Publish the band's groups to the loop, marking ONLY the band dirty — the two-dirty-flag
  // decoupling the strip established, for the same reason: a membership change must not cost the
  // scene a repaint. Inert when the band is off (nothing reads the ref then).
  useEffect(() => {
    wbsBandGroupsRef.current = wbsBandGroups;
    wbsBandDirtyRef.current = true;
  }, [wbsBandGroups]);

  // The minimap picture's dirty rule (ADR-0100 decision 1): activity DATA and the data date —
  // never selection, never a clock tick, never a pan. Selection and Today are DOM overlays in
  // `TsldMinimap` precisely so this effect can stay this narrow.
  useEffect(() => {
    minimapDirtyRef.current = true;
  }, [activities, dataDate]);

  // Switching tools drops any in-progress gesture ghost — most importantly an unfinished link pick
  // (M5), so leaving the Link tool mid-pick never leaves a dangling highlight ring.
  useEffect(() => {
    if (gestureRef.current.kind !== 'idle') {
      gestureRef.current = IDLE;
      syncGestureSource();
      gestureActiveRef.current = false;
      interactionDirtyRef.current = true;
    }
  }, [mode]);

  // Single-source the LOE tool's picked start across modalities (Stage D, B3): the pick lives in
  // `TsldPanel`'s controlled `loePickStartId`; SEED the internal gesture from it so a keyboard-side
  // pick makes the next pointer click resolve as the SECOND pick (not a silent restart that discards
  // the keyboard pick). Runs AFTER the mode-reset effect above, so on arming (`mode → 'loe'`, pick
  // null) it leaves the gesture idle. The pointer→state direction feeds back here harmlessly — the
  // gesture already matches, so this is a no-op. Only touches the gesture in `loe` mode.
  useEffect(() => {
    if (mode !== 'loe') return;
    if (loePickStartId) {
      const g = gestureRef.current;
      if (g.kind !== 'loePicking' || g.startId !== loePickStartId) {
        gestureRef.current = { kind: 'loePicking', startId: loePickStartId };
        interactionDirtyRef.current = true;
      }
    } else if (gestureRef.current.kind === 'loePicking') {
      // The pick was cleared (Escape / cancel / commit) — drop the stale ring.
      gestureRef.current = IDLE;
      syncGestureSource();
      interactionDirtyRef.current = true;
    }
  }, [loePickStartId, mode]);

  // Seed the internal gesture from the shell's picked predecessor, so the keyboard pick (listbox
  // Enter) and the pointer pick are ONE state (ADR-0064 T6) — the `loePickStartId` precedent.
  useEffect(() => {
    if (mode !== 'link') return;
    const g = gestureRef.current;
    if (linkPickPredecessorId) {
      if (g.kind !== 'linkPicking' || g.predecessorId !== linkPickPredecessorId) {
        gestureRef.current = { kind: 'linkPicking', predecessorId: linkPickPredecessorId };
        syncGestureSource();
        interactionDirtyRef.current = true;
      }
      return;
    }
    if (g.kind === 'linkPicking') {
      gestureRef.current = IDLE;
      syncGestureSource();
      interactionDirtyRef.current = true;
    }
    // `syncGestureSource` is redefined per render and is deliberately not a dependency.
  }, [linkPickPredecessorId, mode]);

  // Drop an open link pick on the shell's signal (ADR-0064 T7). Skips the initial render — a `0`
  // signal means "nothing has asked yet", not "drop now" — and leaves the tool armed, because the
  // planner did not ask to stop linking; the schedule moved underneath them.
  const droppedPickSignalRef = useRef(dropLinkPickSignal);
  useEffect(() => {
    if (dropLinkPickSignal === droppedPickSignalRef.current) return;
    droppedPickSignalRef.current = dropLinkPickSignal;
    if (gestureRef.current.kind !== 'linkPicking') return;
    gestureRef.current = IDLE;
    syncGestureSource();
    interactionDirtyRef.current = true;
    linkPickStepRef.current?.(null);
    // `syncGestureSource` is a plain function redefined each render and is intentionally not a
    // dependency: this effect must run on a signal change and nothing else.
  }, [dropLinkPickSignal]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    let raf = 0;
    // The size actually WRITTEN to the canvas backing stores, tracked per loop-init rather than
    // compared against `sizeRef`.
    //
    // This is the fix for a canvas that looked dead while editing. The interaction canvas is mounted
    // by `editing` flipping true — i.e. it appears *after* the last measure, unsized (a default
    // 300×150 backing store) — while the container's own size has not changed. Comparing against
    // `sizeRef` therefore skipped the whole body, so the new canvas kept that default: the loop went
    // on painting ghosts, the cursor guideline and the resize readout onto a surface a fraction of
    // the size it was addressing, and everything past ~300px simply landed off it. Taking the pen
    // and drawing produced no visible bar; resizing the window (the one thing that does change the
    // container) silently "fixed" it, which is what made it look intermittent.
    //
    // Resetting per init makes the first measure after any (re-)mount always apply.
    let applied: Size = { width: 0, height: 0 };
    let appliedScale = 1;

    // The minimap's room is a function of the stage AND the pointer (the cluster's buttons are
    // taller under a finger), so it is recomputed from both: here when the stage resizes, and in the
    // effect below when the pointer changes.
    const publishMinimapRoom = (): void => {
      const stage = {
        width: sizeRef.current.width,
        height: Math.max(0, sizeRef.current.height - clipShiftRef.current),
      };
      setMinimapRoom(minimapHasRoom(stage, MINIMAP_BOX, coarseRef.current));
      const fits = clusterHasRoom(stage, coarseRef.current);
      clusterRoomRef.current = fits;
      setClusterRoom(fits);
    };
    republishRoomRef.current = publishMinimapRoom;

    // At 200 % text the ruler's 12 px type is 24 px, and "28" no longer fits the 18 px day pitch the
    // row is shown from. A probe in the real row is read once per font, so the width is the
    // browser's own and not an estimate (ADR-0056 amendment 2026-10-13).
    const measureDayLabel = (): void => {
      const row = rulerDaysRef.current;
      if (!row) return;
      // Letter and word spacing are in the key because WCAG 1.4.12 overrides change the width
      // without changing the font.
      const cs = getComputedStyle(row);
      const key = `${cs.font}|${cs.letterSpacing}|${cs.wordSpacing}`;
      const cache = dayLabelWidthCacheRef.current;
      let width = cache.get(key);
      if (width === undefined) {
        const probe = document.createElement('span');
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.whiteSpace = 'nowrap';
        row.appendChild(probe);
        // The ruler sets no `tabular-nums`, so digits may differ in width: take the widest of the
        // samples that stand for the proportional face's widest and typical pairs.
        width = 0;
        for (const sample of ['00', '88', '28', '69', '31']) {
          probe.textContent = sample;
          width = Math.max(width, layoutRect(probe).width);
        }
        probe.remove();
        // A zero width means the row was not laid out; do not cache a lie, keep the last good one.
        if (width <= 0) return;
        cache.set(key, width);
      }
      if (width !== dayLabelWidthRef.current) {
        dayLabelWidthRef.current = width;
        rulerSyncRef.current = { pxPerDay: 0, originX: 0, width: 0, tint: false };
        dirtyRef.current = true;
      }
    };

    // The same probe-in-the-real-row measurement for the year row, which carries its own weight and so
    // its own width. The label's 3 px inline padding is added: the sliver must hold the box, not
    // just the glyphs.
    const measureYearLabel = (): void => {
      const row = rulerYearsRef.current;
      if (!row) return;
      const cs = getComputedStyle(row);
      const key = `${cs.font}|${cs.letterSpacing}|${cs.wordSpacing}`;
      const cache = yearLabelWidthCacheRef.current;
      let width = cache.get(key);
      if (width === undefined) {
        const probe = document.createElement('span');
        probe.style.position = 'absolute';
        probe.style.visibility = 'hidden';
        probe.style.whiteSpace = 'nowrap';
        probe.style.paddingInline = '3px';
        row.appendChild(probe);
        width = 0;
        for (const sample of ['0000', '8888', '2026', '1999']) {
          probe.textContent = sample;
          width = Math.max(width, layoutRect(probe).width);
        }
        probe.remove();
        if (width <= 0) return;
        cache.set(key, width);
      }
      if (width !== yearLabelWidthRef.current) {
        yearLabelWidthRef.current = width;
        rulerSyncRef.current = { pxPerDay: 0, originX: 0, width: 0, tint: false };
        dirtyRef.current = true;
      }
    };

    const measure = (): void => {
      // Layout px: under a scaled workspace the screen rect is `s` times too small (ADR-0222 D6).
      const rect = layoutRect(container);
      // A hidden container (the short-body swap sets `display: none` on the canvas row) measures
      // 0 x 0. Applying it would clamp to 1 x 1, reallocate every backing store, and publish a
      // 1 px width to `setMinimapRoom`, all for a size nobody can see — then reallocate again on
      // return. The last real size, which the viewport math reads from `sizeRef`, stands instead.
      if (rect.width === 0 && rect.height === 0) return;
      measureDayLabel();
      measureYearLabel();
      // The canvas sits below the ruler band, so its drawable height is the container minus the ruler —
      // and, when the resource strip is active (Stage E, ADR-0049), minus the strip band at the bottom,
      // exactly as the ruler is subtracted from the top. Inactive ⇒ `stripBand` is 0, so the height
      // expression is byte-for-byte today's `rect.height - RULER_HEIGHT` (the parity gate).
      const stripBand = resourceStripActive ? RESOURCE_STRIP_HEIGHT : 0;
      // The WBS band (ADR-0063) reserves at the TOP, so it joins the ruler in `sceneOrigin` —
      // `wbsBandHeightPx` is 0 when the band is off, which is what keeps this expression
      // byte-for-byte the pre-band `rect.height - RULER_HEIGHT - stripBand`.
      // The gutter reserves at the LEFT, so it is subtracted from the width the same way
      // (`gutterWidthPx` is 0 when it is off, so the width is byte-for-byte `rect.width`).
      const origin = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
      // Measured on the container: the stage is what the gutter's own width changes.
      setGutterRoom(gutterHasRoom(rect.width));
      const size = {
        width: Math.max(1, rect.width - origin.left),
        height: Math.max(1, rect.height - origin.top - stripBand),
      };
      const scale = workspaceScaleOf(container);
      if (
        size.width !== applied.width ||
        size.height !== applied.height ||
        scale !== appliedScale
      ) {
        applied = size;
        appliedScale = scale;
        scaleRef.current = scale;
        sizeRef.current = size;
        publishMinimapRoom();
        const dpr = getDpr(scale);
        for (const c of [canvas, interactionCanvasRef.current]) {
          if (!c) continue;
          c.width = Math.round(size.width * dpr);
          c.height = Math.round(size.height * dpr);
          c.style.width = `${size.width}px`;
          c.style.height = `${size.height}px`;
        }
        // The strip band mirrors the scene canvas's DPR/backing-store sizing but keeps its FIXED band
        // height (only its width follows the container). Only when the band is mounted (active).
        const strip = stripCanvasRef.current;
        if (strip) {
          strip.width = Math.round(size.width * dpr);
          strip.height = Math.round(RESOURCE_STRIP_HEIGHT * dpr);
          strip.style.width = `${size.width}px`;
          strip.style.height = `${RESOURCE_STRIP_HEIGHT}px`;
          stripDirtyRef.current = true;
        }
        // The WBS band mirrors that exactly, keeping its own fixed band height (ADR-0063).
        const wbsBand = wbsBandCanvasRef.current;
        if (wbsBand) {
          wbsBand.width = Math.round(size.width * dpr);
          wbsBand.height = Math.round(wbsBandHeightPx * dpr);
          wbsBand.style.width = `${size.width}px`;
          wbsBand.style.height = `${wbsBandHeightPx}px`;
          wbsBandDirtyRef.current = true;
        }
        // Preserve the current viewport (pan + pxPerDay) across a surface resize — only the
        // backing store grows/shrinks and we repaint. Re-fitting here made the diagram "jump"
        // on every tick of a container resize (e.g. dragging the activity panel up/down —
        // ADR-0030). Explicit Fit and a dataDate change still re-frame via `fitSignal` (above);
        // mount fits once because `fittedRef` starts false.
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
      }
    };

    // **The gutter's sticky labels** (C3): DOM, positioned from `viewRef` in the frame the scene is
    // painted, the way the ruler is — a label that read the viewport from React state would trail the
    // bars by a frame on every pan. Not mounted while the width is 0, so the ref is null then and
    // this costs one null check. A label depends on the lane axis only, so the horizontal pan and
    // zoom frames return at the memo.
    const syncGutter = (): void => {
      const root = gutterRef.current;
      const model = gutterModelRef.current;
      if (!root || !model) return;
      const v = viewRef.current;
      const s = sizeRef.current;
      const last = gutterSyncRef.current;
      // `root` is in the memo because the labels mount when the width leaves 0, with `model` unchanged.
      if (
        v.originY === last.originY &&
        s.height === last.height &&
        model === last.model &&
        root === last.root
      )
        return;
      gutterSyncRef.current = { originY: v.originY, height: s.height, model, root };
      const labels = swimlaneGutterGeometry(model.swimlanes, v, s);
      for (const l of labels) {
        const node = root.children[l.index];
        if (!(node instanceof HTMLElement)) continue;
        if (!l.visible) {
          // Parked, not `display: none`: a button that is not rendered cannot take focus, and focus is
          // how an off-screen swimlane is brought into view (`SwimlaneGutter`).
          node.dataset['parked'] = 'true';
          node.style.top = '0px';
          node.style.height = '0px';
          continue;
        }
        delete node.dataset['parked'];
        node.style.top = `${String(l.top)}px`;
        node.style.height = `${String(l.height)}px`;
        // The rule under a label belongs to the swimlane's true end, not to a viewport clip.
        node.style.borderBottomWidth = l.blockTop + l.blockHeight <= s.height ? '' : '0px';
      }
    };

    const syncRuler = (): void => {
      const years = rulerYearsRef.current;
      const months = rulerMonthsRef.current;
      const days = rulerDaysRef.current;
      if (!years || !months || !days) return;
      const v = viewRef.current;
      const s = sizeRef.current;
      const last = rulerSyncRef.current;
      // Only re-tile when the viewport actually moved (pan changes originX every frame; idle skips).
      // The tint follows the `Month bands` preference, so a toggle must re-tile too.
      const tint = sceneRef.current.monthBands === true;
      if (
        v.pxPerDay === last.pxPerDay &&
        v.originX === last.originX &&
        s.width === last.width &&
        tint === last.tint
      )
        return;
      rulerSyncRef.current = { pxPerDay: v.pxPerDay, originX: v.originX, width: s.width, tint };
      const model = rulerTicks(
        v,
        s,
        sceneRef.current.dataDate,
        undefined,
        dayLabelWidthRef.current,
      );
      const pools = rulerPoolRef.current;
      // Years centre over their visible span; months stay pinned left, as a month's label is read
      // against its own first column.
      syncRulerRow(years, pools.years, model.years, true, s.width, yearLabelWidthRef.current);
      syncRulerRow(months, pools.months, model.months, true);
      syncRulerRow(days, pools.days, model.days, false);
      const tintLayer = rulerTintRef.current;
      if (tintLayer) {
        syncRulerTint(
          tintLayer,
          rulerTintPoolRef.current,
          tint ? rulerMonthBands(v, s, sceneRef.current.dataDate) : [],
        );
      }
    };

    const syncAxisMarkers = (): void => {
      const row = axisMarkerRowRef.current;
      if (!row) return;
      // ONE viewport snapshot per frame, the same one the painter used — two reads a few statements
      // apart during a pan give two viewports and the mark drifts a pixel from its own rule.
      const v = viewRef.current;
      const size = sizeRef.current;
      const scene = sceneRef.current;
      const todayToggle = scene.view?.today ?? DEFAULT_VIEW_TOGGLES.today;
      const key = [
        v.pxPerDay,
        v.originX,
        size.width,
        scene.todayOffset,
        scene.todayFraction,
        scene.dataDateLine,
        todayToggle,
      ].join('|');
      if (key === axisMarkerSyncRef.current) return;
      axisMarkerSyncRef.current = key;

      const widths = axisMarkerWidthsRef.current;
      const model = axisMarkers(
        v,
        size,
        {
          dataDateLine: scene.dataDateLine,
          todayOffset: scene.todayOffset,
          todayFraction: scene.todayFraction,
          todayToggle,
        },
        (label) => {
          const cached = widths.get(label);
          if (cached !== undefined) return cached;
          const probe = document.createElement('span');
          probe.className = AXIS_MARKER_CLASS;
          probe.style.position = 'absolute';
          probe.style.visibility = 'hidden';
          probe.textContent = label;
          row.appendChild(probe);
          const measured = layoutRect(probe).width;
          probe.remove();
          rememberWidth(widths, label, measured);
          return measured;
        },
      );

      const pool = axisMarkerPoolRef.current;
      for (let i = 0; i < model.marks.length; i += 1) {
        const mark = model.marks[i]!;
        let node = pool[i];
        if (!node) {
          node = document.createElement('span');
          node.style.position = 'absolute';
          node.style.left = '0';
          node.style.top = '0';
          node.style.whiteSpace = 'nowrap';
          row.appendChild(node);
          pool[i] = node;
        }
        // A stable hook for the browser gate, which locates markers by attribute rather than by
        // their copy (the ADR-0091 M7 rule, after three journeys broke on a label change).
        node.dataset.axisMarker = mark.kind;
        node.className =
          mark.kind === 'today' ? AXIS_MARKER_TODAY_CLASS : AXIS_MARKER_DATA_DATE_CLASS;
        node.textContent = mark.label;
        node.style.transform = `translateX(${String(mark.left ?? mark.x)}px)`;
        node.style.display = '';
      }
      for (let i = model.marks.length; i < pool.length; i += 1) pool[i]!.style.display = 'none';
    };

    /**
     * The TRANSIENT marker row: the cursor date readout (ADR-0054 §2), one node, above the
     * persistent row.
     *
     * **The calm-band invariant is what the two rows are for.** The persistent row is a function of
     * `(viewport, plan)` and this one is a function of the pointer; the input sets are disjoint, so
     * a persistent label cannot move because the mouse did. `axisMarkers()` takes no pointer
     * argument and `cursorReadout()` takes no marker argument, which is that invariant expressed as
     * two signatures rather than as a paragraph (`axis-markers.structural.test.ts`).
     *
     * Its own early-return is on the LABEL, not the viewport: the readout's whole job is to change
     * while the viewport stands still.
     */
    const syncCursorMarker = (label: string | null): void => {
      if (label === axisMarkerCursorLabelRef.current) return;
      axisMarkerCursorLabelRef.current = label;
      const row = axisMarkerTransientRowRef.current;
      if (!row) return;
      let node = axisMarkerCursorNodeRef.current;
      if (label === null) {
        if (node) node.style.display = 'none';
        return;
      }
      if (!node) {
        node = document.createElement('span');
        node.style.position = 'absolute';
        node.style.left = '0';
        node.style.top = '0';
        node.style.whiteSpace = 'nowrap';
        node.dataset.axisMarker = 'cursor';
        row.appendChild(node);
        axisMarkerCursorNodeRef.current = node;
      }
      node.className = AXIS_MARKER_CURSOR_CLASS;
      node.textContent = label;
      node.style.display = '';
      // Measured and clamped by the SAME rule the persistent marks use, so the two rows cannot
      // disagree about where the surface ends. The width memo is shared for the same reason — and
      // the cursor's labels are unbounded (a create drag mints `12 Sep – 30 Sep · 19d`), so this is
      // where the cache actually earns its 0.041 ms → 0.0015 ms (M0-T7).
      const widths = axisMarkerWidthsRef.current;
      let width = widths.get(label);
      if (width === undefined) {
        width = layoutRect(node).width;
        rememberWidth(widths, label, width);
      }
      node.style.transform = `translateX(${String(clampMarkLeft(cursorAnchorRef.current, width, sizeRef.current.width))}px)`;
    };

    /**
     * Dragging something against the edge brings the plan to it. The gesture is measured against the
     * viewport, so the viewport moves and the same pointer is read again; the two gestures that hold a
     * point on the SCREEN (a bar's vertical travel, a sweep's corner) have it moved with the plan.
     */
    const edgeScroll = (): void => {
      const g = gestureRef.current;
      const p = cursorPointRef.current;
      if (!gestureActiveRef.current || p === null || g.kind === 'linkPicking') return;
      const { width, height } = sizeRef.current;
      const vertical = g.kind === 'repositioning' || g.kind === 'marqueeing';
      const dx = edgeScrollSpeed(p.x, width);
      const dy = vertical ? edgeScrollSpeed(p.y, height) : 0;
      if (dx === 0 && dy === 0) return;
      // Nothing scrolls for a press that has not become a drag.
      if ('movedPastThreshold' in g && !g.movedPastThreshold) return;
      viewRef.current = pan(viewRef.current, dx, dy);
      const held: GestureState =
        g.kind === 'repositioning'
          ? { ...g, grabY: g.grabY + dy }
          : g.kind === 'marqueeing'
            ? { ...g, originPoint: { x: g.originPoint.x + dx, y: g.originPoint.y + dy } }
            : g;
      gestureRef.current = reduce(
        held,
        { type: 'pointerMove', point: p },
        machineCtxRef.current(),
      ).state;
      syncGestureSource();
      dirtyRef.current = true;
      interactionDirtyRef.current = true;
    };

    /** When a moved view counts as at rest; 0 once it has been reported. */
    let settleAt = 0;
    const frame = (): void => {
      raf = requestAnimationFrame(frame);
      // Skip all paint/measure work while the surface is hidden (e.g. the short-body swap has given
      // the body to the activities panel, so the diagram row is `display:none`, or the canvas is
      // scrolled off-screen):
      // otherwise the loop keeps painting an unseen canvas every frame (TECH_DEBT #30d). Visibility
      // comes from the IntersectionObserver below; where that API is absent (jsdom) it stays visible.
      if (!visibleRef.current) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const size = sizeRef.current;
      const dpr = getDpr(scaleRef.current);
      if (!fittedRef.current && size.width > 1) {
        const withDates = sceneRef.current.activities.some((a) => a.drawnStart !== null);
        const scene = sceneRef.current;
        const pressed = fitPressedRef.current;
        fitPressedRef.current = false;
        const kept = pressed ? null : (viewCallbacksRef.current.restoreView?.() ?? null);
        if (!withDates) viewRef.current = DEFAULT_VIEWPORT;
        else if (pressed) {
          const fit = planFit({
            activities: scene.activities,
            dimmedIds: scene.dimmedIds,
            size: { ...size, height: size.height - clipShiftRef.current },
            dataDate: scene.dataDate,
            maxPxPerDay: MAX_PX_PER_DAY,
            fromOverview: overviewRef.current,
          });
          viewRef.current = fit.view;
          showOverview(fit.overview ? overviewRows(scene.activities, size.height).rows : null);
        } else {
          showOverview(null);
          viewRef.current =
            kept !== null && !isOffPlan(worldExtent(scene.activities, scene.dataDate), kept, size)
              ? kept
              : fitToContent(scene.activities, size, scene.dataDate, MAX_PX_PER_DAY);
        }
        fittedRef.current = true;
        dirtyRef.current = true;
        interactionDirtyRef.current = true;
        reportZoomStop();
      }
      edgeScroll();
      // Snapshot before the paint clears it: everything that moves the selection anchor (pan, zoom,
      // resize, selection change) also sets `dirtyRef`, so we recompute the anchor only on those
      // frames — never on the many idle frames of a held selection (perf review).
      const movedThisFrame = dirtyRef.current;
      if (dirtyRef.current) {
        linkLinesRef.current = NO_LINKS;
        if (overviewRef.current) {
          paintOverview(
            ctx,
            sceneRef.current,
            viewRef.current,
            { ...size, height: size.height - clipShiftRef.current },
            paletteRef.current!,
            dpr,
          );
        } else {
          paintScene(ctx, sceneRef.current, viewRef.current, size, paletteRef.current!, dpr, {
            onLinksDrawn: (lines) => {
              linkLinesRef.current = lines;
            },
          });
        }
        dirtyRef.current = false;
        const scene = sceneRef.current;
        if (extentRef.current?.of !== scene.activities) {
          extentRef.current = {
            of: scene.activities,
            extent: worldExtent(scene.activities, scene.dataDate),
          };
        }
        const off =
          !overviewRef.current && isOffPlan(extentRef.current.extent, viewRef.current, size);
        if (off !== offPlanRef.current) {
          offPlanRef.current = off;
          setOffPlan(off);
        }
        settleAt = performance.now() + VIEW_SETTLED_MS;
      } else if (settleAt > 0 && performance.now() > settleAt) {
        settleAt = 0;
        if (!overviewRef.current && fittedRef.current && size.width > 1)
          viewCallbacksRef.current.onViewSettled?.(viewRef.current);
      }
      // Keep the date ruler pixel-synced to the same viewport snapshot the painter just used, so the
      // labels and the bars can never disagree. Early-returns unless the viewport actually moved.
      syncRuler();
      syncAxisMarkers();
      syncGutter();
      const ictx = interactionCanvasRef.current?.getContext('2d');
      if (ictx && overviewRef.current) {
        ictx.setTransform(1, 0, 0, 1, 0, 0);
        ictx.clearRect(0, 0, ictx.canvas.width, ictx.canvas.height);
        syncCursorMarker(null);
        interactionDirtyRef.current = false;
      } else if (ictx && interactionDirtyRef.current) {
        const p = pendingRef.current;
        const overlay: InteractionOverlay = {
          live: liveGhostRect(gestureRef.current, viewRef.current),
          pending: p ? dayCellRect(p.startDay, p.endDay, p.laneIndex, viewRef.current) : null,
          linkPick: linkPickRect(
            gestureRef.current,
            viewRef.current,
            sceneRef.current.activities,
            sceneRef.current.dataDate,
          ),
          // Bar-end resize ghost + live readout (ADR-0052 M2/M3), and the lag-drag readout chip
          // (M3). Both null except while their gesture is active, so every other frame paints
          // byte-for-byte as before.
          resize: liveResize(
            gestureRef.current,
            viewRef.current,
            sceneRef.current.dataDate,
            sceneRef.current.isWorkingDay,
          ),
          lag: liveLag(gestureRef.current, viewRef.current),
          // The idle-hover ring (M4), suppressed while a gesture is in flight — the ghost is the
          // live affordance then.
          hover: gestureActiveRef.current ? null : hoverRef.current,
          // Live feedback (ADR-0054 §1): the ghost carries the dragged bar's own label, progress
          // and glyph. Null whenever no bar is being manipulated (a create has none), so the
          // ghost falls back to the ADR-0052 treatment.
          ghost: gestureGhostDetail(gestureRef.current, activityById),
          // The cursor date readout (ADR-0054 §2). The day comes from the gesture where one is in
          // flight — so the chip states the date that will be COMMITTED, not the pixel under the
          // pointer — and from the pointer's own column when idle.
          cursor: cursorReadout({
            state: gestureRef.current,
            point: cursorPointRef.current,
            view: viewRef.current,
            dataDate: sceneRef.current.dataDate,
            isWorkingDay: sceneRef.current.isWorkingDay,
          }),
          linkLine: linkLineOf(
            gestureRef.current,
            cursorPointRef.current,
            viewRef.current,
            sceneRef.current.activities,
            sceneRef.current.dataDate,
            linkTypeRef.current,
          ),
          // The live marquee sweep (M2-T5). Read straight off the gesture state, which keeps raw
          // screen points — so the rectangle drawn is the rectangle the release will resolve, with
          // no second derivation that could disagree at the boundary. Null in every other state.
          marquee:
            gestureRef.current.kind === 'marqueeing'
              ? rectFromCorners(gestureRef.current.originPoint, gestureRef.current.currentPoint)
              : null,
          // Peer ghosts during a plural drag (#108): null in every other state, so the overlay
          // and the painter are untouched outside the one gesture this exists for.
          peers: livePeerGhostRects(
            gestureRef.current,
            sceneRef.current.selectedIds,
            activityById,
            viewRef.current,
            sceneRef.current.dataDate,
          ),
        };
        paintInteractionLayer(ictx, overlay, size, paletteRef.current!, dpr);
        cursorAnchorRef.current = overlay.cursor?.x ?? 0;
        syncCursorMarker(overlay.cursor?.label ?? null);
        interactionDirtyRef.current = false;
      }
      // Layer 3 — the resource strip (Stage E, ADR-0049). Painted from the SAME `viewRef` snapshot the
      // scene just used, so the demand bars stay pixel-aligned under the diagram columns at every frame.
      // Repaint when the viewport moved (`movedThisFrame`, shared with the scene — the strip re-aligns
      // for free) OR the data changed (`stripDirtyRef`). Only when the band is active — otherwise the
      // loop does no strip work at all (byte-for-byte today's paint).
      if (resourceStripActive) {
        const sctx = stripCanvasRef.current?.getContext('2d');
        if (sctx && (movedThisFrame || stripDirtyRef.current)) {
          paintResourceStrip(
            sctx,
            stripRef.current,
            viewRef.current,
            { width: size.width, height: RESOURCE_STRIP_HEIGHT },
            stripPaletteRef.current!,
            dpr,
          );
          stripDirtyRef.current = false;
        }
      }
      // Layer 4 — the WBS band (ADR-0063). Same `viewRef` snapshot the scene just used, so the
      // band's columns sit over the diagram's by construction; same repaint condition as the strip
      // (viewport moved OR groups/theme changed). `wbsBandBarsRef` keeps the placed bars for the
      // hit-test, so a click re-uses the frame's geometry rather than re-deriving it.
      const bandGroups = wbsBandGroupsRef.current;
      if (bandGroups !== null && wbsBandHeightPx > 0) {
        const bctx = wbsBandCanvasRef.current?.getContext('2d');
        if (bctx && (movedThisFrame || wbsBandDirtyRef.current)) {
          const bandSize = { width: size.width, height: wbsBandHeightPx };
          const bars = wbsBandBars(
            bandGroups,
            sceneRef.current.dataDate,
            viewRef.current,
            bandSize,
          );
          wbsBandBarsRef.current = bars;
          paintWbsBand(
            bctx,
            bars,
            sceneRef.current.selectedId ?? null,
            bandSize,
            wbsBandPaletteRef.current!,
            dpr,
          );
          wbsBandDirtyRef.current = false;
        }
      }
      // Layer 5 — the minimap (ADR-0100). Two costs, strictly separated: the PICTURE is rebuilt
      // only when `minimapDirtyRef` says the scene changed (data / theme / dpr — the loop's own
      // backing-store check below covers mount-after-measure and a dpr change, which is why this
      // does not join `measure()`: the panel can mount long after the last measure, exactly the
      // interaction-canvas trap documented above), and the RECTANGLE is one `style.transform`
      // write on the frames the viewport actually moved (plus the frame right after a rebuild,
      // or the mapping under it would be stale). No React render on either path (ADR-0026 D3).
      if (minimapActive) {
        const mmCanvas = minimapCanvasRef.current;
        if (mmCanvas) {
          const backingW = Math.round(MINIMAP_BOX.width * dpr);
          const backingH = Math.round(MINIMAP_BOX.height * dpr);
          if (mmCanvas.width !== backingW || mmCanvas.height !== backingH) {
            mmCanvas.width = backingW;
            mmCanvas.height = backingH;
            minimapDirtyRef.current = true;
          }
          let rebuilt = false;
          if (minimapDirtyRef.current) {
            const mctx = mmCanvas.getContext('2d');
            if (mctx) {
              // Built directly into the visible canvas: the picture never changes between
              // rebuilds (the rectangle is DOM), so a detached intermediary would be copied
              // exactly once per build and cached for nobody.
              const palette = paletteRef.current!;
              minimapMappingRef.current = buildMinimapBitmap(
                mctx,
                sceneRef.current.activities,
                sceneRef.current.dataDate,
                MINIMAP_BOX,
                {
                  ground: palette.canvasGround,
                  bar: palette.bar,
                  critical: palette.critical,
                  // The scene's third bar state, which the minimap did not have (M0 §2.3): every
                  // near-critical activity painted as an ordinary one, so the picture showed two
                  // states where the diagram beside it shows three.
                  nearCritical: palette.nearCritical,
                  outline: palette.outline,
                  dataDate: palette.dataDate,
                  // The temporal tiers (M3). The scene's own gridline inks — a whole-plan picture
                  // with no time structure at all reads as a smear rather than a programme.
                  gridMinor: palette.gridLineMonth,
                  gridYear: palette.gridLineYear,
                },
                dpr,
              );
              minimapDirtyRef.current = false;
              rebuilt = true;
            }
          }
          const rect = minimapRectRef.current;
          const mapping = minimapMappingRef.current;
          if (rect && mapping && (movedThisFrame || rebuilt)) {
            const v = viewRef.current;
            // The scene viewport, expressed in minimap coordinates: x through the SHARED
            // day→px transform, y through the scene's fixed `LANE_HEIGHT` lane rows compressed onto
            // the box's lane scale (the deliberate axis asymmetry — ADR-0100 decision 4).
            const leftDay = -v.originX / v.pxPerDay;
            // With every row squeezed on screen, the frame is every row.
            const topLane = overviewRef.current ? 0 : -v.originY / LANE_HEIGHT;
            const w = (size.width / v.pxPerDay) * mapping.view.pxPerDay;
            const h = overviewRef.current
              ? MINIMAP_BOX.height
              : (size.height / LANE_HEIGHT) * mapping.pxPerLane;
            // Clamp to the box and keep the frame legible: below 8px a border-only rectangle
            // reads as a smudge (spec AC-2.2).
            const cw = Math.min(MINIMAP_BOX.width, Math.max(8, w));
            const ch = Math.min(MINIMAP_BOX.height, Math.max(8, h));
            const cx = Math.min(
              MINIMAP_BOX.width - cw,
              Math.max(0, screenXOfDay(leftDay, mapping.view)),
            );
            const cy = Math.min(MINIMAP_BOX.height - ch, Math.max(0, topLane * mapping.pxPerLane));
            rect.style.transform = `translate(${cx}px, ${cy}px)`;
            rect.style.width = `${cw}px`;
            rect.style.height = `${ch}px`;
          }
        }
      }
    };

    measure();
    frame();

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => measure()) : null;
    ro?.observe(container);
    // The day row is `rem`-tall, so a text-size change resizes it even when the container does not;
    // a web-font swap does not resize anything, so `fonts.ready` covers it. The font-keyed cache
    // makes a spurious fire a no-op.
    const rulerRo =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            measureDayLabel();
            measureYearLabel();
          })
        : null;
    if (rulerDaysRef.current) rulerRo?.observe(rulerDaysRef.current);
    void document.fonts?.ready.then(() => {
      measureDayLabel();
      measureYearLabel();
    });

    // Pause the render loop when the surface is off-screen (hidden row / scrolled away), and re-arm
    // a repaint the moment it returns (TECH_DEBT #30d). No-op where IntersectionObserver is absent.
    const io =
      typeof IntersectionObserver !== 'undefined'
        ? new IntersectionObserver(([entry]) => {
            const visible = entry?.isIntersecting ?? true;
            visibleRef.current = visible;
            if (visible) {
              dirtyRef.current = true;
              interactionDirtyRef.current = true;
            }
          })
        : null;
    io?.observe(container);

    const onWheel = (e: WheelEvent): void => {
      e.preventDefault();
      hideTip();
      viewRef.current = zoomAt(
        viewRef.current,
        pointInLayout(e, canvas).x,
        e.deltaY < 0 ? 1.1 : 1 / 1.1,
        MAX_PX_PER_DAY,
      );
      dirtyRef.current = true;
      interactionDirtyRef.current = true;
      reportZoomStop();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });

    // Esc cancels an in-flight edit gesture; if none is active, it exits add-activity mode
    // back to Select (unless a create popover is open — that owns its own Esc).
    const onKey = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return;
      // A canvas nobody can see answers no shortcut: with the short-body swap the activities table
      // owns the screen, and an Escape that closes its row menu or cancels its cell edit must not
      // also reach a tool or the ladder here. The same flag that pauses painting while hidden.
      if (!visibleRef.current) return;
      // The same for a canvas the workspace has taken out of reach (`inert`: a dock has taken the
      // whole row, or the row is too short to show a bar). It is still laid out, so the observer
      // above calls it visible; the attribute is the only thing that says nobody can use it.
      if (container.closest('[inert]') !== null) return;
      // An Escape a native modal open above the canvas (the viewport notice, a dialog) already
      // answered is not ours to take as "leave the tool": the keydown bubbles through the DOM past
      // a top-layer modal. Deliberately NOT `e.defaultPrevented` — an open tooltip prevents default
      // on purpose without stopping propagation, so one Escape closes it AND reaches this rung.
      if (aNativeModalIsOpen()) return;
      // **An Escape typed into a text field belongs to that field**
      // (`docs/specs/canvas-search-navigation/` §4.5, M1-T4). This listener is on `window`, so
      // before the search field existed it fired wherever focus was — and with a tool armed, a
      // planner refining their search query lost the tool to a keystroke they aimed at the text.
      // That is the ADR-0064 defect class exactly, and it was live: the flag-on journey found it.
      //
      // The guard, not `stopPropagation` from the field: the toolbar is portalled into the chrome
      // band (ADR-0055 S2), so whether a React handler's `stopPropagation` reaches a `window`
      // listener depends on the native bubble path through the portal target — an assumption the
      // spec refuses to make (C15). This is the third consumer of the pattern
      // `use-plan-workspace-key-scope.ts` already uses for `?`.
      //
      // Deliberately about text ENTRY, not "anything that is not the canvas": Escape typed on a
      // toolbar button does not mean "undo my typing", so the tool contract still applies there.
      //
      const target = e.target;
      if (
        target instanceof HTMLElement &&
        target.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if (gestureActiveRef.current) {
        gestureActiveRef.current = false;
        if (canvasRef.current) canvasRef.current.style.cursor = '';
        gestureRef.current = reduce(
          gestureRef.current,
          { type: 'escape' },
          { mode: 'select', view: viewRef.current, dataDate: sceneRef.current.dataDate },
        ).state;
        syncGestureSource();
        interactionDirtyRef.current = true;
      } else if (gestureRef.current.kind === 'linkPicking') {
        // First Escape drops an unfinished link pick (M5) — the tool stays armed for another try.
        gestureRef.current = IDLE;
        syncGestureSource();
        interactionDirtyRef.current = true;
        linkPickStepRef.current?.(null);
      } else if (modeRef.current === 'marquee') {
        // The marquee is the one tool mode **not** gated on `editing` — selecting is a read, so a
        // Viewer can arm it. Its disarm must be ungated for the same reason, or the tool arms for a
        // reader who then has no way out of it: the plan's "arming a mode nobody can leave" risk,
        // which the `editing &&` below would have produced by inheritance rather than by decision.
        exitAddModeRef.current?.();
      } else if (
        editing &&
        (modeRef.current === 'add-activity' ||
          modeRef.current === 'link' ||
          modeRef.current === 'loe') &&
        !pendingRef.current
      ) {
        // With no pick/ghost pending, Escape leaves the authoring tool back to Select. For the LOE tool
        // this fires even mid-pick (its `loePicking` isn't caught above), so Escape both cancels the
        // pick and disarms the tool (Stage D spec: "Escape cancels and disarms").
        exitAddModeRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelAnimationFrame(raf);
      ro?.disconnect();
      rulerRo?.disconnect();
      io?.disconnect();
      canvas.removeEventListener('wheel', onWheel);
      window.removeEventListener('keydown', onKey);
    };
    // `resourceStripActive` re-inits the loop when the strip toggles (like `editing`) so `measure()`
    // re-reserves the band height and re-sizes the strip canvas; a stable `false` (inactive/flag-off)
    // never changes, so the loop init is byte-for-byte today's (the parity gate).
    //
    // `wbsBandHeightPx` is here for exactly the same reason and is the more dangerous of the two:
    // it feeds `measure()`'s scene height AND the band canvas's backing store, so without it a
    // band toggle would leave the scene sized for the wrong offset — the canvas would look right
    // and every pointer y would be out by the band's height. It is a stable `0` when the band is
    // off, so the flag-off loop init is unchanged.
    // `editing`: this effect's Escape handler reads it to decide whether an authoring tool may be
    // disarmed, so dropping it would close over a stale value.
    // `minimapActive` for the interaction-canvas reason above it: the panel mounts after the last
    // measure, and the loop's own backing-store check needs the re-inited loop to run at all.
  }, [
    editing,
    resourceStripActive,
    wbsBandHeightPx,
    gutterWidthPx,
    minimapActive,
    hideTip,
    showOverview,
  ]);

  // Re-resolve the painter palette on a theme switch (`useThemeVersion` bumps) and repaint. Kept out of
  // the rAF loop's effect so the loop isn't torn down/rebuilt on a theme change (theme flips are rare).
  // **`useLayoutEffect`, not `useEffect`, and keyed on the surface as well as the theme**
  // (ADR-0097 Landing E). The `??=` bootstrap above runs during the FIRST render, when the
  // provider's state is still null and `useCanvasSurface` therefore falls back to the page — so
  // something has to re-resolve once the diagram's `<Surface>` has mounted. A passive effect would
  // let the rAF loop paint page colours first; a layout effect runs before the browser paints.
  //
  // Keying on `themeVersion` alone would not do it: ADR-0097 §1.5a collapsed the product to one
  // theme, so that counter never bumps again and a missed first pass would have no second chance
  // for the life of the mount.
  useLayoutEffect(() => {
    paletteRef.current = resolveTsldPalette(canvasSurface);
    // Re-resolve the strip palette on the SAME bump so the demand bars track the scope like the
    // main painter (Canvas 2D `fillStyle` can't take a `var()`); mark the strip dirty so it repaints.
    stripPaletteRef.current = resolveResourceStripPalette(canvasSurface);
    wbsBandPaletteRef.current = resolveWbsBandPalette(canvasSurface);
    dirtyRef.current = true;
    interactionDirtyRef.current = true;
    stripDirtyRef.current = true;
    wbsBandDirtyRef.current = true;
    minimapDirtyRef.current = true;
  }, [themeVersion, canvasSurface]);

  // The idle-hover affordance writes an INLINE cursor ('ew-resize'), which beats the class-based
  // busy cursor. Clear it the moment a write starts: the hover branch only re-runs on the next
  // pointer move, so a stationary pointer over a handle would otherwise keep advertising a grab
  // the pointer-down gate now refuses.
  useEffect(() => {
    if (writeBusy && canvasRef.current) canvasRef.current.style.cursor = '';
  }, [writeBusy]);

  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  /** A press on a bar with the Link tool on: released on another bar, it links the two. */
  const linkDragRef = useRef<{ id: string; x: number; y: number; moved: boolean } | null>(null);
  // The bar the last run of presses plain-selected, and how many in a row (ADR-0218 D4). A `dblclick`
  // is only an activation when this reads two on one bar: a press that moved the bar, resized it,
  // dragged the ground, swept a marquee, picked a link end or carried a modifier resets it, so the
  // browser's `dblclick` after a drag or in another tool finds a count below two and does nothing.
  const plainSelectRef = useRef<{ id: string; count: number } | null>(null);
  const notePlainSelect = (id: string | null): void => {
    const last = plainSelectRef.current;
    plainSelectRef.current =
      id === null ? null : { id, count: last?.id === id ? last.count + 1 : 1 };
  };
  const localPoint = (e: React.PointerEvent | React.MouseEvent): Point => {
    return pointInLayout(e, canvasRef.current!);
  };
  // `ctrl` folds Ctrl and Cmd into one field on purpose (M2-T1): they are the same intent on two
  // platforms, and a downstream consumer that had to check both would eventually check one.
  const modifiersOf = (e: React.PointerEvent): Modifiers => ({
    ctrl: e.ctrlKey || e.metaKey,
    shift: e.shiftKey,
  });
  /**
   * The selection modifier a click carries, or `undefined` for a plain replace.
   *
   * Ctrl/Cmd wins over Shift when both are held. Arbitrary but stable, and stated rather than left
   * to reading order: toggle is the reversible one, so a planner who over-reaches with both fingers
   * down loses less.
   */
  const selectModifierOf = (e: React.PointerEvent): SelectModifier | undefined => {
    if (e.ctrlKey || e.metaKey) return 'toggle';
    if (e.shiftKey) return 'span';
    return undefined;
  };
  // The plan working-day walk the lag-anchor hit zones + grabs run on — memoised so the walk's own
  // per-(day, n) memo survives across pointer events (the painter builds its walk per frame; the
  // two share `makeWorkingDayWalk`, so they can never place an anchor differently). No calendar ⇒
  // elapsed, mirroring the painter's fallback.
  const lagWalk = useMemo(
    () => (isWorkingDay ? makeWorkingDayWalk(isWorkingDay) : ELAPSED_DAY_WALK),
    [isWorkingDay],
  );
  // The memoised id→activity resolve backing the idle-hover branch — `.get()` per move, with the
  // Map rebuilt only on an activities-array identity change (see `activityIndexRef`).
  /** Publish the emphasised lag anchor into the scene, repainting only on a real change. */
  const setActiveLagId = (id: string | null): void => {
    if (activeLagIdRef.current === id) return;
    activeLagIdRef.current = id;
    sceneRef.current = { ...sceneRef.current, activeLagId: id };
    dirtyRef.current = true;
  };
  const classifyAt = (p: Point, resizeZones = false, lagZones = false): HitZone => {
    const options: ClassifyHitOptions | undefined =
      resizeZones || lagZones
        ? {
            ...(resizeZones ? { resizeHandles: true } : {}),
            ...(lagZones ? { lagAnchors: { edges: sceneRef.current.edges, walk: lagWalk } } : {}),
          }
        : undefined;
    return classifyHit(sceneRef.current.activities, p, viewRef.current, dataDate, options);
  };

  const onSceneRelease = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    // A dragged link ends as its second click does, below: on another bar it is made, anywhere else
    // the pick is dropped. An unmoved press was only ever a click.
    linkDragRef.current = null;
    if (gestureActiveRef.current) {
      gestureActiveRef.current = false;
      drag.current = null;
      const p = localPoint(e);
      const { width, height } = sizeRef.current;
      // Releasing outside the canvas cancels the gesture (US-4) — no intent. Skip the
      // check until the surface has a real measured size (avoids a degenerate 1×1).
      const measured = width > 1 && height > 1;
      const outOfBounds = measured && (p.x < 0 || p.y < 0 || p.x > width || p.y > height);
      const pressed = gestureRef.current;
      const pressedLagOf =
        pressed.kind === 'lagDragging' && !pressed.movedPastThreshold ? pressed.dependencyId : null;
      const { state, intent, select, selectModifier } = reduce(
        gestureRef.current,
        outOfBounds ? { type: 'escape' } : { type: 'pointerUp' },
        machineCtx(),
      );
      gestureRef.current = state;
      syncGestureSource();
      interactionDirtyRef.current = true;
      if (canvasRef.current) canvasRef.current.style.cursor = '';
      // The drag is over — the next idle move re-emphasises whatever the pointer rests on.
      setActiveLagId(null);
      // A marquee is a SELECTION, not an edit, so it leaves through the selection channel:
      // routing it to `onIntent` would put it behind the host's in-flight-write guard, where
      // a planner mid-save could not re-select. Resolved here — the canvas owns the viewport.
      if (intent?.kind === 'marquee') {
        plainSelectRef.current = null;
        onSelectRegion?.(
          idsIntersecting(sceneRef.current.activities, intent.rect, viewRef.current, dataDate),
          intent.additive,
        );
        return;
      }
      notePlainSelect(!intent && select && !selectModifier ? select : null);
      // A lag's mark pressed and not dragged is a click on its link.
      if (pressedLagOf !== null && !intent && !outOfBounds) {
        onSelectLink?.(pressedLagOf);
        return;
      }
      if (intent) onIntent?.(intent, clampAnchor(p, sizeRef.current));
      else if (select) {
        // The modifier the press CARRIED, captured by the machine at press (ADR-0218 D5): an unmoved
        // Ctrl- or Shift-click on a bar toggles or extends, not replaces. Absent for a plain click, so
        // that call stays the one-argument call it has always been.
        pointerSelectRef.current = select;
        if (selectModifier) onSelect(select, selectModifier);
        else onSelect(select);
      }
      return;
    }
    const wasDrag = drag.current?.moved ?? false;
    drag.current = null;
    if (wasDrag) {
      plainSelectRef.current = null;
      return;
    }
    const p = localPoint(e);
    // Link tool (M5) / LOE tool (Stage D): a click picks the first endpoint, then the second —
    // the gesture machine holds the pick between clicks. Panning still works (a drag returns
    // above); only a stationary click reaches here. Other modes keep the plain M1 select-on-click.
    // A `link`/`loeSpan` commit rides `intent`; the LOE tool's per-pick prompts ride `loe`.
    if (editing && (mode === 'link' || mode === 'loe')) {
      plainSelectRef.current = null;
      const { state, intent, loe } = reduce(
        gestureRef.current,
        { type: 'click', hit: classifyAt(p) },
        machineCtx(),
      );
      gestureRef.current = state;
      syncGestureSource();
      interactionDirtyRef.current = true;
      if (intent) onIntent?.(intent, clampAnchor(p, sizeRef.current));
      if (loe) onLoeSpanStep?.(loe);
      if (mode === 'link') {
        onLinkPickStep?.(state.kind === 'linkPicking' ? state.predecessorId : null);
      }
      return;
    }
    // Ctrl/Cmd toggles one bar in or out; Shift extends from the primary. Flag-off the
    // modifier is never computed, so this call is the one-argument call it has always been —
    // and `Shift` in particular MUST stay unclaimed there, because the legacy link chord
    // reads it as start-to-start (M0-T1's derived flag makes the overlap impossible).
    const modifier = selectModifierOf(e);
    const target = hitTest(sceneRef.current.activities, p, viewRef.current, dataDate);
    const linkId =
      target === null && !modifier && mode === 'select' && onSelectLink
        ? hitTestLink(linkLinesRef.current, p)
        : null;
    if (linkId !== null) {
      plainSelectRef.current = null;
      onSelectLink?.(linkId);
      return;
    }
    notePlainSelect(modifier ? null : target);
    if (target) pointerSelectRef.current = target;
    if (modifier) onSelect(target, modifier);
    else onSelect(target);
  };

  /**
   * The press is over — hand the keyboard to the diagram's list (ADR-0218 D1). Called from BOTH the
   * pointer release and the `click` that follows it: a mouse release is enough, but on touch the
   * browser sends its compatibility `mousedown` AFTER `pointerup`, and that mousedown moves focus
   * back to the shell's `<main>`, undoing a focus made on release (measured, `m0-verification.md`).
   * `click` comes after it. The host treats a second call as a no-op when the list already has focus.
   * Never in the Add tool, where the release opens the create popover whose field must keep focus.
   */
  const pressComplete = (): void => {
    if (mode === 'add-activity' || pending) return;
    onPressComplete?.();
  };

  const activateBar = (): void => {
    const last = plainSelectRef.current;
    plainSelectRef.current = null;
    if (mode !== 'select' || pending || last === null || last.count < 2) return;
    onActivateBar?.(last.id);
  };

  /** Name the bar under a resting pointer, or the next one at once while a name is up. */
  const pointAtBar = (id: string | null, x: number, top: number, bottom: number): void => {
    if (describeBar === undefined || id === null) {
      hideTip();
      return;
    }
    if (tipIdRef.current === id) return;
    const show = (): void => {
      tipTimerRef.current = null;
      tipIdRef.current = id;
      setTip({ id, x, top, bottom });
    };
    if (tipTimerRef.current !== null) clearTimeout(tipTimerRef.current);
    if (tipIdRef.current !== null) show();
    else tipTimerRef.current = setTimeout(show, BAR_TIP_DELAY_MS);
  };
  const overviewPoint = (e: React.MouseEvent): ReturnType<typeof overviewAt> & Point => {
    const p = pointInLayout(e, canvasRef.current!);
    return {
      ...p,
      ...overviewAt(
        sceneRef.current.activities,
        p,
        viewRef.current,
        sizeRef.current.height - clipShiftRef.current,
        dataDate,
      ),
    };
  };
  // Escape leaves the squeezed view, as it leaves every other passing state; any key puts a name away.
  useEffect(() => {
    if (overview === null && tip === null) return;
    const onKey = (e: KeyboardEvent): void => {
      hideTip();
      if (e.key !== 'Escape' || overview === null || e.defaultPrevented) return;
      if (aNativeModalIsOpen()) return;
      e.preventDefault();
      e.stopPropagation();
      showOverview(null);
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [overview, tip, hideTip, showOverview]);
  const sceneAt = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
  const tipContent = tip === null ? null : (describeBar?.(tip.id) ?? null);

  const column = (
    <div
      ref={columnRef}
      data-testid="tsld-viewport-column"
      className={cn(
        'pointer-events-none absolute right-3 z-10 flex flex-col items-end gap-2',
        // Withdrawn, not drawn clipped: `visibility: hidden` takes the buttons out of the Tab order
        // and the accessibility tree with the picture, which `opacity` or an overflow clip would not.
        !clusterRoom && 'invisible',
      )}
      style={{
        bottom: COLUMN_INSET_PX + clipShift + (resourceStripActive ? RESOURCE_STRIP_HEIGHT : 0),
      }}
    >
      {/* Beside an open minimap there is not the height for both, and the button says the same. */}
      {overview !== null && !minimapActive ? (
        <div
          data-testid="tsld-overview-note"
          className="border-border bg-popover text-popover-foreground rounded-md border px-3 py-2 text-sm shadow-md"
        >
          <p>Whole plan</p>
          <p className="text-muted-foreground">{`${String(overview)} rows. Click one to open it at reading size.`}</p>
          <p className="text-muted-foreground">Press Fit again for the dates only.</p>
        </div>
      ) : null}
      {minimapActive && minimapRoom ? (
        <TsldMinimap
          activities={activities}
          dataDate={dataDate}
          selectedId={selectedId}
          onClose={onMinimapClose ?? (() => {})}
          bitmapCanvasRef={minimapCanvasRef}
          rectRef={minimapRectRef}
          onCenterWorld={minimapCenterOnWorld}
          onPanPages={minimapPanPages}
          readCentre={minimapViewportCentre}
          todayDay={todayOffset === null ? null : todayOffset + (todayFraction ?? 0)}
          {...(swimlaneMarks ? { swimlaneExtents: swimlaneMarks.extents } : {})}
          {...(minimapDismissFocusRef ? { dismissFocusRef: minimapDismissFocusRef } : {})}
        />
      ) : null}
      {onViewportSlot ? (
        <div
          ref={onViewportSlot}
          data-testid="tsld-viewport-slot"
          className="pointer-events-auto"
        />
      ) : null}
    </div>
  );

  return (
    // `aria-busy` states the in-flight write to AT (plan test: present while the write is pending,
    // absent after EVERY settle path incl. `.catch`). Deliberately not set for the create popover —
    // that is a held question awaiting the user, not the app being busy.
    <div
      ref={containerRef}
      aria-busy={writeBusy || undefined}
      className="bg-canvas relative h-full w-full overflow-hidden"
    >
      {gutterWidthPx > 0 && gutter ? (
        <SwimlaneGutter
          rootRef={gutterRef}
          swimlanes={gutter.swimlanes}
          widthPx={gutterWidthPx}
          cornerHeightPx={sceneOrigin(wbsBandHeightPx, gutterWidthPx).top}
          footPx={resourceStripActive ? RESOURCE_STRIP_HEIGHT : 0}
          actions={gutter.actions}
          onReveal={revealSwimlane}
        />
      ) : null}
      {/* The sticky date ruler: a DOM band updated imperatively from the rAF loop (aria-hidden — the
          canvas already has the parallel a11y listbox; pointer-events-none so pan/zoom fall through). */}
      <div
        aria-hidden="true"
        data-testid="tsld-ruler"
        data-chrome="ruler"
        className="bg-canvas text-muted-foreground border-border pointer-events-none absolute inset-x-0 top-0 z-10 overflow-hidden border-b text-xs leading-none"
        // RULER_HEIGHT is a raw px value (not a Tailwind class) because the canvas-sizing math in
        // measure() needs the exact same number — one source of truth for the CSS + JS.
        style={{ height: RULER_HEIGHT, ...(gutterWidthPx > 0 ? { left: gutterWidthPx } : {}) }}
      >
        <div
          ref={rulerYearsRef}
          className="text-foreground/70 absolute inset-x-0 top-0 h-3 font-medium"
        />
        <div
          ref={rulerMonthsRef}
          className="text-foreground/90 absolute inset-x-0 top-3 h-3.5 font-medium"
        />
        <div ref={rulerDaysRef} className="absolute inset-x-0 bottom-0 h-3.5" />
        {/* The AXIS-MARKER rows (#148). Two 14 px rows INSIDE the ruler, so a marker costs the
            diagram nothing and inherits the band's `aria-hidden` — the canvas already carries the
            parallel a11y listbox, and a marker that announced itself would be a second voice for a
            fact the listbox already states.

            Their y is an M0-T3 output, not a spec constant. The band's three rows measure y 0–12
            (years), 12–26 (months) and 26–40 (days); the month label is pinned at x = 0 and the year
            label centres over its visible span, so both are the one ruler content NOT inferable from a neighbour, while a day number is a
            repeating scale either neighbour gives you. And a left-clamped marker is the common case
            rather than the edge case — `fitToContent` frames from the plan start, so the data date's
            mark sits at the left edge on arrival, on every plan. So the rows sit at 12–26 and 26–40:
            the YEAR row is never occluded, and the month row only by the transient cursor row, at
            the pointer's x, for as long as the pointer is there. The alternative considered and
            rejected was suppressing a sticky label a marker would overprint (extending
            `dropOverprintedSticky`), which trades the harder problem for the easier one.

            Later siblings, so they paint over the tick rows without a z-index. */}
        <div
          ref={axisMarkerTransientRowRef}
          data-testid="tsld-axis-markers-transient"
          className="absolute inset-x-0 top-3 h-3.5"
        />
        <div
          ref={axisMarkerRowRef}
          data-testid="tsld-axis-markers"
          className="absolute inset-x-0 bottom-0 h-3.5"
        />
        {/* The month tint. LAST child, so the label rows keep their child indices (`children[2]` is
            the day row — the axis-marker journey reads it that way), and `-z-10` to paint beneath
            them: negative z-index sits above this stacking context's own background and below
            every in-flow row. */}
        <div ref={rulerTintRef} className="absolute inset-0 -z-10" />
      </div>
      {/* Layer 4 — the pinned WBS band (ADR-0063): an aria-hidden sibling canvas between the ruler
          and the scene. Unlike the resource strip it DOES take pointer events, because it is
          select-only and a click has to reach a summary. Mounted only when the band has height, so
          the scene is byte-for-byte today's when the band is off (the parity gate).

          Its a11y equivalent is the `Work breakdown bands` list `TsldPanel` renders beside the
          activity listbox. **This comment used to say "the band group in the parallel DOM
          listbox", and there was no such thing** (`docs/TECH_DEBT.md` #232): the listbox is built
          from activities, and the derived bucket has no activity id, so it structurally could not
          be an option in it. The claim was true of a real summary — an ordinary activity, and
          therefore already a row — and false of the one group with no other route, which is why
          nobody reading it noticed. */}
      {wbsBandHeightPx > 0 ? (
        <canvas
          ref={wbsBandCanvasRef}
          aria-hidden="true"
          data-layer="wbs-band"
          data-testid="tsld-wbs-band"
          style={{
            top: RULER_HEIGHT,
            height: wbsBandHeightPx,
            ...(gutterWidthPx > 0 ? { left: gutterWidthPx } : {}),
          }}
          className="absolute inset-x-0 block cursor-pointer"
          onClick={(e) => {
            const at = pointInLayout(e, e.currentTarget);
            const bar = wbsBandHitTest(wbsBandBarsRef.current, at.x, at.y);
            // A bar with no id is the derived bucket — it is not in the database, so there is
            // nothing to select. Refusing it here (rather than in the hit-test) keeps the geometry
            // a purely geometric question; see `wbsBandHitTest`.
            if (bar?.id != null) onSelectBandSummary?.(bar.id);
          }}
        />
      ) : null}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        data-layer="scene"
        style={originStyle(wbsBandHeightPx, gutterWidthPx)}
        className={`absolute inset-x-0 block touch-none ${
          editing && writeBusy
            ? // A write is in flight: `progress` (busy but still interactive) rather than `wait` —
              // pan/select/hover stay live; only a new edit grab is refused. This also replaces the
              // grab/crosshair affordance over bars, so the refusal is visible before the press.
              'cursor-progress'
            : editing && (mode === 'add-activity' || mode === 'link' || mode === 'loe')
              ? 'cursor-crosshair'
              : 'cursor-grab active:cursor-grabbing'
        }`}
        onPointerDown={(e) => {
          // A create popover is open — the canvas is inert until it commits or cancels, so an
          // in-progress name (and its ghost) is never lost to a stray drag.
          if (pending) return;
          hideTip();
          // The right button asks for a menu (`onContextMenu`) and starts nothing.
          if (e.button === 2) return;
          drag.current = { x: e.clientX, y: e.clientY, moved: false };
          canvasRef.current?.setPointerCapture?.(e.pointerId);
          linkDragRef.current = null;
          if (editing && mode === 'link' && gestureRef.current.kind === 'idle' && !writeBusy) {
            const pressed = localPoint(e);
            const id = hitTest(sceneRef.current.activities, pressed, viewRef.current, dataDate);
            if (id !== null) linkDragRef.current = { id, ...pressed, moved: false };
          }
          // The Link tool (M5) AND the LOE tool (Stage D) are click-driven (handled on pointer-up), not
          // drag gestures — so a press must NOT run the gesture reducer here, else it would clear an
          // in-progress pick before the second click's release lands. Panning still works via `drag`.
          // A marquee sweep is a READ (the ADR-0063 M4b rule), so it arms on a surface that has no
          // pen — a Viewer, or a writer who has not taken the lock. Everything else in this branch
          // is an edit gesture and stays gated on `editing`; the reducer itself will only reach the
          // `marqueeing` state from an empty-ground press in the two armed cases.
          const marqueeArmable = mode === 'marquee' || e.ctrlKey || e.metaKey;
          if ((editing || marqueeArmable) && mode !== 'link' && mode !== 'loe') {
            // A reposition/resize write is in flight (canvas status & feedback M2): refuse to START
            // another edit gesture. The panel's `onIntent` would drop its result anyway, and a drag
            // that runs, ghosts and then applies nothing is the "lit but inert" shape (ADR-0059 M6 /
            // ADR-0062 M6) — so it is refused before it arms, with the busy cursor + `aria-busy`
            // saying why. Returning HERE (after the pan setup above) keeps panning live by
            // construction, and a stationary press still selects through the plain click path on
            // pointer-up.
            // …but not a marquee: it writes nothing, so an in-flight save is no reason to refuse it.
            if (writeBusy && !marqueeArmable) return;
            const p = localPoint(e);
            const rawHit = classifyAt(p, resizeArmed, lagArmed);
            const isHandle = rawHit.kind === 'startHandle' || rawHit.kind === 'finishHandle';
            // Downgrade an unarmed edge zone to a body hit (ADR-0052 §1: there is no edge-drag
            // link; linking is the two-click tool) so a press there repositions (if wired) or
            // selects, as a press anywhere else on the bar does.
            const zone: HitZone = isHandle && rawHit.id ? { kind: 'body', id: rawHit.id } : rawHit;
            // With Select on, a press on a bar already in the set moves the set: it is what was just
            // selected for. Anywhere else still sweeps, and dragging nothing but ground never moves work.
            const movesSet =
              mode === 'marquee' &&
              editing &&
              canReposition &&
              !writeBusy &&
              !e.ctrlKey &&
              !e.metaKey &&
              zone.id !== undefined &&
              zone.id !== null &&
              (sceneRef.current.selectedIds?.includes(zone.id) === true ||
                sceneRef.current.selectedId === zone.id);
            const hit: HitZone = movesSet && zone.id ? { kind: 'body', id: zone.id } : zone;
            // A body grab in select mode needs the activity's current geometry to reposition it —
            // but only when a reposition handler is wired, else it falls through to M1 select. A
            // bar-end resize grab (ADR-0052 M2 finish, M3 start) needs the same geometry (its
            // start + span).
            const body =
              (mode === 'select' || movesSet) &&
              hit.id &&
              ((canReposition && hit.kind === 'body') ||
                hit.kind === 'resizeFinish' ||
                hit.kind === 'resizeStart')
                ? bodyGrab(sceneRef.current.activities, hit.id, dataDate)
                : undefined;
            // A lag-anchor grab (ADR-0052 M3) instead needs its edge's context + the resolved walk.
            const lag =
              hit.kind === 'lagAnchor' && hit.dependencyId
                ? lagGrabOf(
                    sceneRef.current.edges,
                    sceneRef.current.activities,
                    hit.dependencyId,
                    viewRef.current,
                    dataDate,
                    lagWalk,
                  )
                : undefined;
            const { state } = reduce(
              gestureRef.current,
              {
                type: 'pointerDown',
                point: p,
                hit,
                modifiers: modifiersOf(e),
                ...(body ? { body } : {}),
                ...(lag ? { lag } : {}),
              },
              machineCtx(),
            );
            gestureRef.current = state;
            syncGestureSource();
            // Hold the grabbed anchor emphasised for the whole drag: the idle-hover branch below
            // is skipped while a gesture runs, so without this the handle would drop back to rest
            // the moment the pointer moved.
            if (state.kind === 'lagDragging') setActiveLagId(state.dependencyId);
            if (state.kind !== 'idle') {
              gestureActiveRef.current = true;
              interactionDirtyRef.current = true;
            }
          }
        }}
        onPointerMove={(e) => {
          // Track the pointer for the cursor date readout (ADR-0054 §2). This is the one place the
          // epic costs a frame it was not already drawing: with no gesture in flight the
          // interaction layer previously repainted only on a hover-ring change, and a live
          // guideline must follow every move. It is the CHEAP layer — a clear plus a rule, a chip
          // and (when a gesture runs) one ghost — never the bar/link scene. Flag-off this whole
          // block is dead, so the idle repaint cadence is byte-for-byte today's.
          // Gated on `editing` as well as the flag, so on a read-only surface — a Viewer, or the
          // ADR-0051 guest share view — this does not force a `getBoundingClientRect()` on every
          // raw pointer move for a readout that is never shown. Per-EVENT layout reads are exactly
          // what ADR-0026 D3 avoids.
          //
          // **The reason this comment used to give was false, and had been for a while.** It said
          // "the interaction canvas only exists while editing (`ictx` is null otherwise)" —
          // ADR-0080 changed that, mounting the layer for every reader
          // so a Viewer could see a marquee sweep. The
          // gate's EFFECT was right throughout (a reader without the pen has never seen the cursor
          // readout, because THIS line is what withholds it); only its stated cause was stale, and
          // a stale cause is what a later edit reasons from. Found while moving the readout into
          // the ruler for #148, and repaired rather than stepped over.
          if (editing) {
            cursorPointRef.current = localPoint(e);
            interactionDirtyRef.current = true;
          }
          const linkDrag = linkDragRef.current;
          if (linkDrag !== null) {
            const p = localPoint(e);
            cursorPointRef.current = p;
            interactionDirtyRef.current = true;
            if (
              !linkDrag.moved &&
              Math.abs(p.x - linkDrag.x) + Math.abs(p.y - linkDrag.y) > CLICK_MOVE_THRESHOLD_PX
            ) {
              // The same pick the first click makes, so the ring, the line, the sentence and the held
              // recalculation are one thing however the link is drawn.
              linkDrag.moved = true;
              gestureRef.current = { kind: 'linkPicking', predecessorId: linkDrag.id };
              syncGestureSource();
              onLinkPickStep?.(linkDrag.id);
            }
            return;
          }
          if (gestureActiveRef.current) {
            const p = localPoint(e);
            const { state } = reduce(
              gestureRef.current,
              { type: 'pointerMove', point: p },
              machineCtx(),
            );
            gestureRef.current = state;
            syncGestureSource();
            interactionDirtyRef.current = true;
            // A started bar's drag holds its day: say so under the pointer while it is being
            // refused (docs/TECH_DEBT.md #431). An inline write, cleared on release.
            if (state.kind === 'repositioning' && canvasRef.current) {
              canvasRef.current.style.cursor =
                state.sidewaysBlocked === true || state.laneClamped === true ? 'not-allowed' : '';
            }
            return;
          }
          if (!drag.current) {
            // Idle hover (no gesture, no pan): show the ew-resize affordance over an eligible
            // bar's grab-zones (ADR-0052 M2 finish, M3 start + lag anchor — all horizontal
            // time-axis drags). Inline style wins over the className cursor and clears back to it
            // ('' → class fallback) off the zone. Flag-off / not armed ⇒ no classify, no style
            // write — byte-for-byte today's hover behaviour.
            const overLink =
              mode === 'select' &&
              onSelectLink !== undefined &&
              hitTest(sceneRef.current.activities, localPoint(e), viewRef.current, dataDate) ===
                null &&
              hitTestLink(linkLinesRef.current, localPoint(e)) !== null;
            if (e.pointerType !== 'touch') {
              const at = localPoint(e);
              const over = hitTest(sceneRef.current.activities, at, viewRef.current, dataDate);
              const bar = over === null ? undefined : activityById(over);
              const rect = bar ? activityRect(bar, viewRef.current, dataDate) : null;
              pointAtBar(over, at.x, rect?.y ?? 0, rect ? rect.y + rect.h : 0);
            }
            if (!(resizeArmed || lagArmed) && canvasRef.current) {
              canvasRef.current.style.cursor = overLink ? 'pointer' : '';
            }
            if (resizeArmed || lagArmed) {
              const hover = classifyAt(localPoint(e), resizeArmed, lagArmed);
              const surface = canvasRef.current;
              if (surface) {
                // While a write is in flight the grab is refused (M2), so the zone must not
                // advertise it — '' falls back to the class-based busy cursor.
                surface.style.cursor =
                  !writeBusy &&
                  (hover.kind === 'resizeFinish' ||
                    hover.kind === 'resizeStart' ||
                    hover.kind === 'lagAnchor')
                    ? 'ew-resize'
                    : overLink
                      ? 'pointer'
                      : '';
              }
              // Emphasise the hovered lag handle from the SAME classify (no extra hit-test) — the
              // visual twin of the cursor change, so the point announces itself before the press.
              setActiveLagId(hover.kind === 'lagAnchor' ? (hover.dependencyId ?? null) : null);
              // Hover ring (ADR-0052 M4): publish the hovered bar's rect for the interaction
              // layer — reusing the classify this branch already ran, so no extra hit-test. A
              // repaint is marked only when the hovered bar actually changes (not per move).
              // Suppressed on the SELECTED bar: its ±2px selection ring already outlines it, and
              // stacking the ±1.5px hover ring over it reads as one blurred double outline (ux
              // review) — the incident-link hover highlight below is unaffected (selection
              // already highlights its own ties).
              const hoveredActivity = hover.id ? activityById(hover.id) : undefined;
              const rect =
                hoveredActivity && hoveredActivity.id !== sceneRef.current.selectedId
                  ? activityRect(hoveredActivity, viewRef.current, dataDate)
                  : null;
              const prev = hoverRef.current;
              const changed =
                (prev === null) !== (rect === null) ||
                (prev !== null &&
                  rect !== null &&
                  (prev.x !== rect.x || prev.y !== rect.y || prev.w !== rect.w));
              if (changed) {
                hoverRef.current = rect;
                interactionDirtyRef.current = true;
              }
              // Incident-link hover highlight (ADR-0052 M5): the hovered bar's id rides the
              // SCENE so the base edge layer restyles its ties — a scene repaint per hovered-BAR
              // change (the same cost as a selection change), never per pointer move.
              const hoverId = hoveredActivity?.id ?? null;
              if (hoverId !== hoverIdRef.current) {
                hoverIdRef.current = hoverId;
                sceneRef.current = { ...sceneRef.current, hoverId };
                dirtyRef.current = true;
              }
            }
            return;
          }
          const dx = deltaInLayout(e.currentTarget, e.clientX - drag.current.x);
          const dy = deltaInLayout(e.currentTarget, e.clientY - drag.current.y);
          if (Math.abs(dx) + Math.abs(dy) > CLICK_MOVE_THRESHOLD_PX) drag.current.moved = true;
          viewRef.current = pan(viewRef.current, dx, dy);
          drag.current.x = e.clientX;
          drag.current.y = e.clientY;
          dirtyRef.current = true;
          interactionDirtyRef.current = true;
        }}
        onPointerUp={(e) => {
          if (e.button === 2) return;
          onSceneRelease(e);
          pressComplete();
        }}
        onClick={pressComplete}
        onDoubleClick={activateBar}
        onContextMenu={(e) => {
          // Shift+right-click keeps the browser's own menu, as on a Gantt row (ADR-0177 D3).
          if (!onBarMenu || e.shiftKey || pending || mode === 'add-activity') return;
          const g = gestureRef.current;
          // A hold on touch arrives mid-gesture: a drag under way is a drag, an unmoved press is let go.
          if (gestureActiveRef.current && 'movedPastThreshold' in g && g.movedPastThreshold) return;
          const id = hitTest(sceneRef.current.activities, localPoint(e), viewRef.current, dataDate);
          if (id === null) return;
          e.preventDefault();
          if (gestureActiveRef.current) {
            gestureActiveRef.current = false;
            gestureRef.current = IDLE;
            syncGestureSource();
            interactionDirtyRef.current = true;
          }
          drag.current = null;
          linkDragRef.current = null;
          onBarMenu(id, { x: e.clientX, y: e.clientY });
        }}
        onPointerLeave={() => {
          hideTip();
          // Drop the hover ring when the pointer leaves the surface (M4). Flag-off the ref is
          // never set, so this is a no-op — today's behaviour byte-for-byte.
          if (hoverRef.current !== null) {
            hoverRef.current = null;
            interactionDirtyRef.current = true;
          }
          // …and the transient incident-link highlight with it (M5) — same no-op flag-off.
          if (hoverIdRef.current !== null) {
            hoverIdRef.current = null;
            sceneRef.current = { ...sceneRef.current, hoverId: null };
            dirtyRef.current = true;
          }
          // …and the cursor date readout (ADR-0054 §2) — a guideline left behind by a pointer
          // that has gone would point at nothing.
          if (cursorPointRef.current !== null) {
            cursorPointRef.current = null;
            interactionDirtyRef.current = true;
          }
          // …and any emphasised lag handle with it (same no-op flag-off).
          setActiveLagId(null);
        }}
        onPointerCancel={() => {
          setActiveLagId(null); // a cancelled drag leaves no handle stuck emphasised
          if (linkDragRef.current?.moved) {
            gestureRef.current = IDLE;
            syncGestureSource();
            interactionDirtyRef.current = true;
            onLinkPickStep?.(null);
          }
          linkDragRef.current = null;
          if (!gestureActiveRef.current) return;
          gestureActiveRef.current = false;
          drag.current = null;
          if (canvasRef.current) canvasRef.current.style.cursor = '';
          gestureRef.current = reduce(gestureRef.current, { type: 'escape' }, machineCtx()).state;
          syncGestureSource();
          interactionDirtyRef.current = true;
        }}
      />
      {/* The interaction layer is mounted for every reader, not only those who may edit: the marquee
          is a read (the ADR-0063 M4b rule), so a Viewer can arm it and must see the sweep. */}
      <canvas
        ref={interactionCanvasRef}
        aria-hidden="true"
        data-layer="interaction"
        style={originStyle(wbsBandHeightPx, gutterWidthPx)}
        className="pointer-events-none absolute inset-x-0"
      />
      {/* Layer 3 — the resource-strip band (Stage E, ADR-0049): an aria-hidden, pointer-transparent
          sibling canvas pinned to the container bottom (the a11y equivalent is the reused `<table>` in
          the DOM `ResourceStripPanel`). Rendered only when active, so the scene is byte-for-byte today's
          when the strip is off. `measure()` reserves its height so it never overlaps the scene canvas. */}
      {resourceStripActive ? (
        <canvas
          ref={stripCanvasRef}
          aria-hidden="true"
          data-layer="resource-strip"
          data-testid="tsld-resource-strip"
          style={{
            height: RESOURCE_STRIP_HEIGHT,
            ...(gutterWidthPx > 0 ? { left: gutterWidthPx } : {}),
          }}
          className="pointer-events-none absolute inset-x-0 bottom-0 block"
        />
      ) : null}
      {/* Layer 5 — the bottom-right column (ADR-0100, toolbar-redesign M4): the minimap panel above
          the "Diagram viewport" cluster, one stack in the corner. **The cluster is the bottom
          item and the minimap stacks above it**, so opening or closing the minimap never moves the
          button the pointer is on. The column sits above the resource strip when it is active (the
          minimap does NOT inherit the Legend's over-the-strip liberty — M0-T3's recorded policy)
          and below the ruler, which `minimapHasRoom` guarantees by withdrawing the minimap when
          both do not fit. It is `pointer-events-none` so the empty strip beside the cluster still
          pans; only its two occupants take events. DOM order is Tab order: canvas, minimap, cluster.
          The loop above owns the picture and the rectangle; the panel owns the selection marker and
          Today (the marks that move without a scene change). */}
      {overview !== null ? (
        <>
          {/* The pointer's route only: the list beside the diagram reaches every activity by keyboard, and
              choosing one there comes back to reading size too. */}
          <div
            aria-hidden="true"
            data-testid="tsld-overview"
            className="absolute inset-x-0 bottom-0 cursor-pointer"
            style={originStyle(wbsBandHeightPx, gutterWidthPx)}
            onPointerMove={(e) => {
              const at = overviewPoint(e);
              pointAtBar(at.id, at.x, at.y - 4, at.y + 4);
            }}
            onPointerLeave={hideTip}
            onWheel={(e) => {
              hideTip();
              const at = overviewPoint(e);
              const size = sizeRef.current;
              viewRef.current = zoomAt(
                centredOn(viewRef.current, size, null, at.lane),
                at.x,
                e.deltaY < 0 ? 1.1 : 1 / 1.1,
                MAX_PX_PER_DAY,
              );
              showOverview(null);
              reportZoomStop();
            }}
            onClick={(e) => {
              hideTip();
              const at = overviewPoint(e);
              const size = sizeRef.current;
              const near = zoomToPreset(viewRef.current, size, 'month', MAX_PX_PER_DAY);
              viewRef.current = centredOn(
                near.pxPerDay > viewRef.current.pxPerDay ? near : viewRef.current,
                size,
                at.day,
                at.lane,
              );
              showOverview(null);
              reportZoomStop();
            }}
          />
          {gutterWidthPx > 0 && gutter ? (
            <div
              aria-hidden="true"
              className="bg-canvas text-foreground border-border absolute bottom-0 left-0 overflow-hidden border-r text-xs"
              style={{ top: sceneAt.top, width: gutterWidthPx }}
            >
              {gutter.swimlanes.map((swimlane) => (
                <span
                  key={swimlane.id ?? 'none'}
                  className="absolute right-1 left-2 truncate"
                  style={{
                    top: `calc(${String(OVERVIEW_PAD_PX)}px + ${String((swimlane.firstLane / overview) * 100)}%)`,
                  }}
                >
                  {swimlane.name ?? 'No swimlane'}
                </span>
              ))}
            </div>
          ) : null}
        </>
      ) : null}
      {tip !== null && tipContent !== null ? (
        <BarTip
          content={tipContent}
          x={tip.x + sceneAt.left}
          top={tip.top + sceneAt.top}
          bottom={tip.bottom + sceneAt.top}
        />
      ) : null}
      {offPlan ? (
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="absolute left-1/2 z-10 -translate-x-1/2 shadow-md"
          style={{ top: sceneAt.top + 12 }}
          onClick={() => {
            const extent = extentRef.current?.extent;
            if (!extent) return;
            viewRef.current = backToPlan(extent, viewRef.current, sizeRef.current);
            dirtyRef.current = true;
            interactionDirtyRef.current = true;
          }}
        >
          Back to the plan
        </Button>
      ) : null}
      {columnHost === undefined ? column : columnHost ? createPortal(column, columnHost) : null}
    </div>
  );
}
