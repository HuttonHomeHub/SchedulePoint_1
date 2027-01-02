import {
  ACTIVITY_TYPE_LABELS,
  type ActivitySummary,
  type ActivityType,
  type BaselineVarianceRow,
  type DependencySummary,
  type DependencyType,
} from '@repo/types';
import { lazy, Suspense, useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';

import type { EditIntent, EditMode, LoeSpanStep } from '../interaction/gesture-machine';
import { useCoalescedDurationNudge } from '../interaction/use-coalesced-duration-nudge';
import { useCoalescedNudge } from '../interaction/use-coalesced-nudge';
import { useCoalescedPluralNudge } from '../interaction/use-coalesced-plural-nudge';
import { useSwimlaneEditing } from '../interaction/use-swimlane-editing';
import { arrangeOfferMessage, computeLaneArrangement } from '../model/arrange-lanes';
import { barTipFor } from '../model/bar-tip';
import { clampLaneDelta, isNoOp } from '../model/bulk-move';
import {
  addAll,
  type CanvasSelection,
  clear,
  EMPTY_SELECTION,
  isSelected,
  replace,
  replaceAll,
  toggle,
} from '../model/canvas-selection';
import { planChain } from '../model/chain-order';
import { deriveDiagramSource } from '../model/derive-diagram-source';
import { resolveDockStrip } from '../model/dock-strip';
import { drawnDaySpan } from '../model/drawn-span';
import type {
  TsldBulkOperations,
  TsldEditOutcome,
  TsldRepositionInput,
  TsldRepositionOutcome,
} from '../model/edit-types';
import { groupListboxRows, listboxOrder, swimlaneLaneClauses } from '../model/group-listbox';
import { placeCardClearOf } from '../model/place-card';
import {
  pluralMoveAnnouncement,
  MOVE_FAILED_NOTE,
  pluralMoveHint,
  repositionAnnouncement,
  STILL_SAVING_NOTE,
  stayInSwimlaneAnnouncement,
  swimlanePlace,
  swimlanePluralAnnouncement,
} from '../model/reposition-announcement';
import { moveToSwimlaneGate, type SwimlaneAssignment } from '../model/swimlane-assignment';
import { edgeNoteFor, inSwimlaneLanes, type SwimlaneLanePlacement } from '../model/swimlane-lanes';
import { useUnshownHistoryAnnouncement } from '../model/use-unshown-history-announcement';
import {
  announceChainStep,
  baselineGhostClause,
  compareClause,
  compareOverlaySummary,
  chainNeighbour,
  composeListboxRowText,
  describeActivity,
  lagPhrase,
  levelledGhostClause,
  levelledOverlaySummary,
  summarizeLogic,
  wbsGroupClause,
} from '../render/a11y';
import { useCanvasSurface, useRegisterCanvasSurface } from '../render/canvas-surface';
import {
  isStartEdgeFrozen,
  START_EDGE_FROZEN_REASON,
  START_NOT_CHANGED_NOTE,
  startFrozenPluralReason,
  summaryNotMovablePluralReason,
  STARTS_NOT_CHANGED_NOTE,
  topLanePluralReason,
} from '../render/hit-test';
import {
  buildBaselineGhosts,
  buildLevelledGhosts,
  buildColourInkMap,
  buildColourMap,
  isFilterActive,
  matchesActivityFilter,
  overAllocatedIds,
  wbsGroupLabelById,
} from '../render/lenses';
import { linkIllegalMessage, linkLegality } from '../render/link-legality';
import { computeLogicPath, isolateDimmedIds } from '../render/logic-path';
import type { CompareGhost, CompareLink } from '../render/paint';
import { resolveLensPalette } from '../render/palette';
import { swimlaneMarksOf, type SwimlaneInput } from '../render/project-swimlanes';
import {
  activityRect,
  addCalendarDays,
  daysBetween,
  isMilestone,
  isResizeEligibleType,
  slackByDependencyId,
  type LinkGap,
  type Point,
  type Viewport,
} from '../render/render-model';
import type { ResourceStripSnapshot } from '../render/resource-strip';
import { drawnSpanPlacement, rollForwardToWorkingDay } from '../render/snap';
import { ghostLaneOf, placeCompareGhosts, type GhostLaneScene } from '../render/swimlane-ghosts';
import { gutterSwimlanesFrom, type GutterActions } from '../render/swimlane-gutter';
import { makeWorkingDayPredicate, type WorkingDayCalendar } from '../render/time-scale';
import { toRenderEdges, type BarDateSource } from '../render/to-render-model';
import { useThemeVersion } from '../render/use-theme-version';
import { useTsldCanvasUiState, type TsldCanvasUiState } from '../toolbar/use-tsld-canvas-ui-state';
import { useRecalcOutcomeAnnouncer } from '../use-recalc-outcome-announcer';

import type { BarTipContent } from './BarTip';
import { BulkSelectionBar } from './BulkSelectionBar';
import { CanvasModeBand, modeStatementText, type CanvasModeStatement } from './CanvasModeBand';
import { CreateActivityPopover } from './CreateActivityPopover';
import { EditConflictBanner } from './EditConflictBanner';
import { GuestSelectionFacts } from './GuestSelectionFacts';
import { LinkChainDialog } from './LinkChainDialog';
import { sceneOrigin, TsldCanvas, type PendingGhost, type SelectModifier } from './TsldCanvas';
import { legendDrawnFor, TsldLegend } from './TsldLegend';
import { TsldToolbar } from './TsldToolbar';
import { TsldViewControls } from './TsldViewControls';
import type { ArrangeChoice, ArrangeOutcome, ArrangeSearchInput } from './use-arrange-search';

import { CanvasDock } from '@/components/layout/workspace/canvas-dock';
import { useAnnounce } from '@/components/ui/announcer';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Disclosure } from '@/components/ui/disclosure';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { EmptyState } from '@/components/ui/page';
import { Surface } from '@/components/ui/surface';
import { ActivityActionsMenu } from '@/features/plan-actions/ActivityActionsMenu';
import {
  buildSelectionBarContext,
  type SelectionContextInput,
} from '@/features/plan-actions/build-selection-context';
import {
  SelectionActionsBar,
  deleteRefusal,
  doubleClickRoute,
  type SelectionBarContext,
  type SelectionCanvasContext,
} from '@/features/plan-actions/selection-actions';
import { isTextEntryTarget } from '@/features/undo-redo';
import { wbsBandDescribedRows, wbsGroupAccessibleName } from '@/features/wbs';
import { barDatesFor } from '@/lib/bar-dates';
import { formatCalendarDate } from '@/lib/format-date';
import type { ScopeGate } from '@/lib/scope-gate';
import { cn } from '@/lib/utils';

/** The Arrange window and its search, fetched the first time it is opened: most visits never do. */
const ArrangeSearchDialog = lazy(() =>
  import('./ArrangeDialog').then((m) => ({ default: m.ArrangeSearchDialog })),
);

/** Fixed screen anchor for the keyboard (`n`) create popover — a stable top-left corner, since a
 * keyboard invocation has no pointer position (the drag/toolbar paths pass the real anchor). */
const KEYBOARD_CREATE_ANCHOR: Point = { x: 24, y: 24 };

export type {
  TsldBulkOperations,
  TsldEditOutcome,
  TsldRepositionInput,
  TsldRepositionOutcome,
} from '../model/edit-types';

/** A committed create from the canvas; the route maps it to `POST /activities` + recalc. */
export interface TsldCreateInput {
  name: string;
  /** The activity type to create (ADR-0032 M4); TASK unless the add tool selected a milestone. */
  type: ActivityType;
  startDay: number;
  endDay: number;
  /**
   * The lane in the swimlane-free layout. With swimlanes shown it is the first free lane at the
   * span — the new bar's place when swimlanes are turned off — and `swimlane` carries where it sits
   * in the picture the planner drew it on.
   */
  laneIndex: number;
  /** Present only while swimlanes are shown (swimlanes M2-T4). */
  swimlane?: {
    /** The swimlane to file the activity in; `null` for "No swimlane", where nothing is sent. */
    swimlaneId: string | null;
    /** Its lane inside the swimlane. */
    lane: number;
    /** The swimlane's unplaced members, written in the same batch (materialise on write). */
    materialised: readonly SwimlaneLanePlacement[];
  };
}

/**
 * The outcome of a create. It **resolves iff the activity was persisted** — so the panel
 * closes the popover and never re-POSTs. `recalcConflict` carries a non-fatal message when the
 * row was created but the follow-up recalc was refused (e.g. the plan lock was held): the row
 * stays, and the message is surfaced via the conflict banner, not the create popover. A create
 * failure (validation/duplicate) rejects, keeping the popover open with the inline error.
 */
export interface TsldCreateOutcome {
  recalcConflict: string | null;
}

/**
 * A committed bar-end resize (ADR-0052 M2 finish edge, M3 start edge) — the new whole-day
 * duration, plus (start edge only) the new start day. Finish edge: the route maps it to a
 * `PATCH durationDays` carrying the FULL definition round-trip (like a reposition) + the
 * coalesced recalc; start day and lane are untouched. Start edge (`startDay` present): the
 * finish stays pinned (`durationDays` = finish − newStart + 1) and the route maps it
 * to `PATCH {visualStart, durationDays}`. **There is no longer a mode to be aware of**
 * (one-planning-surface M-F): ADR-0052 §3's `EARLY` branch, which imposed an `SNET` at the new
 * start, went with the mode it belonged to.
 */
export interface TsldResizeInput {
  activityId: string;
  /** The new duration in whole days (≥ 1 — the gesture/nudge clamp before emitting). */
  durationDays: number;
  /** The new start day offset (present iff the START edge was dragged — ADR-0052 M3). */
  startDay?: number;
}

export type TsldResizeOutcome = TsldEditOutcome;

/**
 * A committed lag-anchor drag (ADR-0052 M3) — the dependency's new signed whole-day lag
 * (negative = lead), snapped on its lag calendar by the inverse anchor mapping. The route maps
 * it to a `PATCH /dependencies/:id` echoing the unchanged type + lag calendar at the live
 * version, + the coalesced recalc.
 */
export interface TsldLagInput {
  dependencyId: string;
  lagDays: number;
}

export type TsldLagOutcome = TsldEditOutcome;

/** A committed dependency-draw — predecessor → successor with the Link tool's type. */
export interface TsldLinkInput {
  predecessorId: string;
  successorId: string;
  type: DependencyType;
}

export type TsldLinkOutcome = TsldEditOutcome;

/** A committed LOE endpoint-pick (Stage D) — the two driver activities the span hangs off. The route
 * composes a `LEVEL_OF_EFFORT` activity plus an SS (start → LOE) and FF (LOE → finish) edge as one
 * undoable action; no `HAMMOCK` is ever created (the LOE is the span-derived hammock). */
export interface TsldLoeSpanInput {
  startDriverId: string;
  finishDriverId: string;
  name: string;
}

export type TsldLoeSpanOutcome = TsldEditOutcome;

export interface TsldPanelProps {
  activities: readonly ActivitySummary[];
  dependencies: readonly DependencySummary[];
  /**
   * The revision-comparison change picture (ADR-0127), supplied by whoever owns the comparison
   * dock's state — this panel does not fetch it.
   *
   * `hasRevisionPair` is passed **separately from the ghosts** and is not derived from them, because
   * they answer different questions. An empty ghost array is a real and common answer (a pair whose
   * bars did not move), and inferring "no pair chosen" from it would shade the toggle with a
   * sentence telling the planner to choose two revisions they have already chosen — the false
   * refusal this epic removed one file along.
   */
  compareGhosts?: readonly CompareGhost[] | undefined;
  /** The comparison's changed logic (ADR-0127) — drawn with the ghosts, under the same toggle. */
  compareLinks?: readonly CompareLink[] | undefined;
  /** Changed activities the old side never recorded a position for. Stated, never folded into zero. */
  compareGhostsUndrawable?: number | undefined;
  /**
   * The plan's `levelResources` switch (ADR-0041), for the levelled lens's empty-state sentence
   * (M-E-T6) — which of "levelling is off" and "levelling moved nothing" the reader is looking at.
   *
   * **Optional, and absent means the host cannot know — never `false`.** A default of `false` would
   * have this panel state something about the plan on a host that was never told it, which is the
   * `budgetedExpense` rule ("0 is a claim") one layer up. The only such host today is the guest
   * share view, where the scope is `SCHEDULE_READ` (ADR-0051) and carries no plan settings — and
   * where the lens is unreachable anyway, because that host mounts no toolbar to toggle it. Absent,
   * the lens simply says nothing rather than guessing.
   */
  levelResources?: boolean | undefined;
  /** Changed links with an endpoint no longer in the plan. Same rule: counted, never guessed. */
  compareLinksUndrawable?: number | undefined;
  hasRevisionPair?: boolean;
  /**
   * Whether the legend lists the constraint pin. Default `true`; the share view passes `false`
   * because a guest's activities can never carry a constraint (ADR-0051 §4, TECH_DEBT #521).
   * `!canEdit` cannot stand in for it: a member without the pen is read-only yet still sees
   * constraints, so the key must keep naming the pin for them.
   */
  showConstraintKey?: boolean;
  /** The plan's start (`plannedStart`) — the diagram's day-zero origin. Null → not schedulable. */
  dataDate: string | null;
  /**
   * The neutral swimlane input, composed by the host and present only while swimlanes are drawn
   * (swimlanes ui-architecture C6, C8). Absent or `null` is the swimlane-free diagram, byte for byte
   * (SC-3). The panel imports no swimlanes code: it hands this to `deriveDiagramSource`.
   */
  swimlanes?: SwimlaneInput | null;
  /** Tint alternate swimlanes (feature-spec SQ-6). The host owns the answer; absent is no tint. */
  swimlaneGround?: boolean;
  /**
   * The Swimlanes checkbox on the panel's own view controls, for a host that has no `View ▾` to carry
   * the lens (the guest share view, swimlanes M4-T3). Ignored when chromeless: the workspace toolbar
   * hosts the lens there. Absent offers none.
   */
  swimlanesToggle?: { checked: boolean; onChange: () => void };
  /** Whether the viewer may edit (Planner/Org Admin). Gates editing. */
  canEdit?: boolean;
  /**
   * Why a pen-gated selection action is shut, given a phrase naming what it does — `null` when it
   * is open. Supplied by the host because only the plan model can tell a role refusal from a pen
   * held elsewhere; `canEdit` above has already fused the two (`docs/TECH_DEBT.md` #114.1).
   * Defaults to a fixed sentence so a host that has not been wired yet is no worse than today.
   * The optional second argument is a sentence **shape** (`'ask'` names who can help), never a
   * policy: the host still decides whether, and why, the action is refused.
   */
  scheduleRefusal?: (action: string, form?: 'reason' | 'ask') => string | null;
  /** Route-composed create handler (owns the mutation + recalc, ADR-0026 §8). Its presence +
   * `canEdit` enable on-canvas editing. Resolves once the activity persists (see
   * {@link TsldCreateOutcome}); rejects only when the create itself failed. */
  onCreate?: (input: TsldCreateInput) => Promise<TsldCreateOutcome>;
  /** Route-composed reposition handler (the minimal `visualStart` PATCH + recalc). Resolves with a
   * conflict message
   * when the move was refused (stale version) or dates couldn't recalc; rejects on real error. */
  onReposition?: (input: TsldRepositionInput) => Promise<TsldRepositionOutcome>;
  /** Route-composed bar-end resize handler (ADR-0052 M2 finish edge, M3 start edge): the
   * full-definition `PATCH durationDays` (+ `visualStart` for a start drag) +
   * recalc. Its presence arms the bar-end
   * resize handles + the `Shift+←/→` duration nudge. Resolves with a conflict message when
   * refused (stale version); rejects on real error. */
  onResize?: (input: TsldResizeInput) => Promise<TsldResizeOutcome>;
  /** Route-composed lag-drag handler (ADR-0052 M3): `PATCH /dependencies/:id` echoing the
   * unchanged type + lag calendar + recalc. Its presence arms the drawn lag-anchor grab zones.
   * Resolves with a conflict message when refused (stale version); rejects on real error. */
  onLag?: (input: TsldLagInput) => Promise<TsldLagOutcome>;
  /** Route-composed dependency-draw handler (`POST /dependencies` + recalc). Resolves with a
   * conflict message on a cycle/duplicate (ADR-0021) or a recalc refusal; rejects on real error. */
  onLink?: (input: TsldLinkInput) => Promise<TsldLinkOutcome>;
  /**
   * The three bulk operations, supplied by the host that owns the mutations and the command stack
   * (`docs/specs/canvas-multi-select/` M4).
   *
   * One object rather than three props, because they arrive and leave together: a host that can do
   * none of them passes nothing and the bar never renders, which is what keeps a half-wired bar —
   * the "lit but inert" shape this repo has now found at four consecutive enablement passes — from
   * being expressible at all.
   *
   * The host owns the mutations and the command stack (ADR-0026 §8 lists the few features the
   * panel does import), so the panel takes the operations as plain functions and never reaches for
   * a hook.
   */
  bulk?: TsldBulkOperations | undefined;
  /**
   * Undo the last plan edit — the **existing** ADR-0048 inverse, passed in by the host that owns the
   * command stack. The mode band's link confirmation offers it (ADR-0064 T5); absent, the
   * confirmation still states what was created but shows no Undo, because a button that cannot undo
   * anything is worse than none.
   */
  onUndoLastEdit?: (() => void) | undefined;
  /**
   * The one-time touch-gesture tip (`docs/specs/long-press-hint/`), already rendered by the host —
   * `null`/absent until a finger has pressed the workspace, and again once the reader dismisses it.
   * A node because the host owns the storage and the focus hand-back.
   * It is the dock's lowest rung of all — see `resolveDockStrip`.
   */
  touchGestureHint?: React.ReactNode | null | undefined;
  /**
   * What an edit's automatic overlap resolution did (NetPoint-layout M3), built by the host because
   * the undo step and its lifetime belong to the workspace model. Null when there is nothing to say.
   */
  layoutResolvedNotice?: React.ReactNode | null | undefined;
  /**
   * The edit offer (placed-bar-follows-link M2, ADR-0216), or `null` when there is none: an edit
   * left a placed bar before its logic and the offer to let it follow is still bound to the top
   * undo step. A function rather than a node because the panel owns what the Link tool's
   * confirmation says: when that confirmation is showing, the offer carries it (`link`), so one strip
   * holds both and the armed tool's band never hides the offer.
   */
  followEditNotice?:
    | ((link?: { lead: string; onUndo?: (() => void) | undefined }) => React.ReactNode)
    | null
    | undefined;
  /**
   * The whole-plan offer (placed-bar-follows-link M3, ADR-0216 D6), or `null`: the plan holds placed
   * bars before their logic and the reader has not dismissed the offer to let them follow. A standing
   * condition rather than an event, so a node, and the dock's rung for it sits below the empty notice.
   * Omitted by the host without the pen.
   */
  followPlanNotice?: React.ReactNode | null | undefined;
  /**
   * What the last undo/redo press left behind (undo-redo M1), built by the host for the reason
   * `layoutResolvedNotice` is: the step and its lifetime belong to the workspace model, and the Gantt
   * dock renders the same strip. `kind` is what the panel needs for precedence — a failure outranks
   * an armed tool, a success yields to it — and `id` + `message` let the panel speak a failure the
   * strip cannot show (a conflict banner outranks it). Null when there is nothing to say.
   */
  historyResultNotice?:
    | { id: number; kind: 'success' | 'failure'; message: string; node: React.ReactNode }
    | null
    | undefined;
  /**
   * The plan's auto-recalculation coalescer's hold seam (ADR-0064 T7), supplied by the host that
   * owns it. While a two-click pick is open the panel takes a hold, so a coalesced recalculation
   * cannot move the bars between the planner's two clicks. Absent ⇒ today's cadence exactly.
   */
  recalcHold?: { hold: (token: symbol) => void; release: (token: symbol) => void } | undefined;
  /** Forwarded to the canvas: drop an open link pick because the schedule is about to move (T7). */
  dropLinkPickSignal?: number;
  /**
   * Whether a recalculation is in flight — the shared ADR-0032 coalescer's `isPending`, covering
   * the debounced auto-recalc **and** the manual Recalculate flush. Feeds the settle announcer
   * (`useRecalcOutcomeAnnouncer`): the pending→idle edge is what "the schedule settled" means.
   * Absent ⇒ no settle is ever detected ⇒ nothing announced (the read-only guest view).
   */
  recalcPending?: boolean;
  /**
   * The plan's computed project finish (`YYYY-MM-DD`), for the settle announcer's second sentence.
   * Null/absent before the first recalculation ⇒ that sentence is never spoken.
   */
  projectFinish?: string | null;
  /** Route-composed **LOE span** handler (Stage D): composes a `LEVEL_OF_EFFORT` activity + SS/FF edges
   * as one undoable action (`model.createLoeSpan`). Resolves with a conflict message on a
   * cycle/duplicate/stale/pen-loss (rolled back, no orphan); rejects on real error. Its presence + the
   * LOE tool-mode (armed from the Add-menu item) enables the on-canvas endpoint-pick. */
  onLoeSpan?: (input: TsldLoeSpanInput) => Promise<TsldLoeSpanOutcome>;
  /** Route-composed auto-arrange handler (M4 4.3): persists the packed lanes via the batch
   * positions endpoint (all-or-nothing, no recalc). Resolves with a conflict message when a stale
   * version refused the whole batch; rejects on real error. Its presence shows the toolbar action. */
  onAutoArrange?: (
    changes: readonly { id: string; laneIndex: number }[],
    /**
     * Set instead of the changes' lanes while swimlanes are shown (swimlanes M2-T6): each moved bar's
     * lane **inside its swimlane**, written through the positions endpoint with no `laneIndex`
     * (SC-1), as one undo step. `changes` is then only the count of what moved.
     */
    swimlaneLanes?: readonly SwimlaneLanePlacement[],
  ) => Promise<TsldEditOutcome>;
  /** Open the logic (dependency) editor for an activity — the keyboard equivalent of link-draw,
   * invoked from the parallel listbox (no pointer-only capability, WCAG 2.1.1). Also the read action
   * on the docked {@link SelectionActionsBar}. */
  onOpenLogic?: (activity: ActivitySummary) => void;
  /** Open the edit dialog for an activity — the **floating selection bar**'s Edit action (ADR-0031).
   * The host owns the dialog, which lives in `features/activities` (ADR-0026 §8); its presence
   * (with {@link onDeleteActivity}) mounts the bar over the selected bar. */
  onEditActivity?: (activity: ActivitySummary) => void;
  /**
   * The card beside the bar for duration and progress. With it, Edit and a double-click open the card
   * for a task, and the editor is its "All details…". Absent ⇒ they open the editor, as in the Gantt.
   */
  quickEdit?: {
    /** Whether the card can edit this activity. Stable: the selection context is memoised on it. */
    applies: (activity: ActivitySummary) => boolean;
    render: (activity: ActivitySummary, onClose: () => void) => React.ReactNode;
  };
  /** The card beside a clicked link for its type and lag. Absent ⇒ links are not clickable. */
  linkEdit?: {
    render: (link: DependencySummary, onClose: () => void) => React.ReactNode;
  };
  /** Delete an activity (host-owned confirm) — the docked selection bar's Delete action (ADR-0031). */
  onDeleteActivity?: (activity: ActivitySummary) => void;
  /**
   * Dissolve the selected WBS summary — remove the grouping and keep the work.
   * The host owns the confirm dialog and the mutation (ADR-0026 §8).
   * Optional: absent ⇒ the action is inert; the `dissolve` item in {@link selectionActionItems} is
   * hidden for a non-summary selection.
   */
  onDissolveSummary?: (activity: ActivitySummary) => void;
  /**
   * Duplicate the selected activity (`docs/specs/activity-copy-paste/` M1). Host-owned like
   * {@link onDissolveSummary}; the `duplicate` item is only registered when the flag is on, and an
   * unwired host makes it a no-op rather than an error.
   */
  onDuplicateActivity?: (activity: ActivitySummary) => void;
  /** Duplicate the selected summary and its whole subtree (M2, US-2) — a confirmed action. */
  onDuplicateBand?: (activity: ActivitySummary) => void;
  /** Open the per-activity resource-assignment editor — the docked selection bar's **Resources**
   * action (entry-route win 2). The host owns the dialog (ADR-0026 §8). Optional:
   * absent ⇒ the selection bar isn't wired (like the edit/delete pair). The `resources` toolbar item
   * that surfaces it is gated in {@link selectionActionItems}. */
  onResources?: (activity: ActivitySummary) => void;
  /** Open the progress editor — the selection bar's **Report progress** action (entry-route).
   * Host-owned dialog. The item is role-gated via {@link canReportProgress}. */
  onProgress?: (activity: ActivitySummary) => void;
  /** Whether the viewer may report progress (Contributor upward) — gates the selection bar's Progress
   * action (role only, not pen-gated), mirroring the toolbar's Update-progress command. Default false. */
  canReportProgress?: boolean;
  /** Their role can never edit this plan, whoever holds the edit control (see `omitForReaders`). */
  roleCannotEdit?: boolean;
  /** Whether the viewer may write notes (Contributor upward) — gates the selection bar's Notes
   * action. Role only, never pen-gated (ADR-0046). Default false. */
  canWriteNotes?: boolean;
  /** Open the selected activity's Notes tab — the selection bar's **Notes** action, moved here from
   * the command surface (`docs/specs/object-bar-defects/` M2). Host-owned dialog. */
  onNotes?: (activity: ActivitySummary) => void;
  /** Report the current canvas selection to the host (toolbar quick-wins F0) — the id of the selected
   * activity, or null when none. Called on every selection transition (select / chain-nav / focus /
   * delete-reconcile) so the main toolbar's selection-aware items can read it. Optional: absent ⇒ no
   * behaviour change (the in-panel `SelectionActionContext` is unaffected). */
  onSelectionChange?: (id: string | null) => void;
  /** Report the **plural** selection to the host (`docs/specs/activity-copy-paste/` M3), so the
   * workspace-root `Ctrl+C` can copy what the canvas has selected. A sibling of
   * `onSelectionChange` rather than a widening of it: that callback's `id | null` is read by six
   * selection-aware toolbar items, and changing its shape would touch all of them to serve one new
   * caller. Reports `selection.ids` verbatim — plan order, primary included. Optional: absent ⇒ no
   * behaviour change. */
  onPluralSelectionChange?: (ids: readonly string[]) => void;
  /** Refetch the plan's server truth (activities/links/variance). Wired to the conflict banner's
   * Refresh so the "this changed elsewhere" cases have a real recovery action, not just copy. */
  onRefresh?: () => void;
  /** The plan's working-day calendar (weekly mask + holiday exceptions), for the non-working
   * shading. Null/absent → no shading. The route resolves it from the plan's calendar. */
  calendar?: WorkingDayCalendar | null;
  /** Today as a calendar day (`YYYY-MM-DD`), for the TODAY marker. The route passes it (floored
   * to the local day) so the component does no wall-clock math. */
  todayIso?: string;
  /** The viewer-local time-of-day fraction (0…1) for a fractional Today line + pill (F6a/F6b) —
   * undefined/null keeps the plain integer marker. The route derives it (`todayDayFraction` off its own `useNow` tick). */
  todayFraction?: number | null | undefined;
  /** Fill the available height instead of the default fixed 480px box. When set, the canvas
   * container is `h-full` (with a min-height floor) so the diagram fills the workspace region —
   * used by the canvas-first `PlanWorkspace` (ADR-0030). Default (unset) keeps today's boxed look.
   *
   * **`fill` is a contract on the HOST, and a new host owes a measured test.** `h-full` is a
   * percentage, so it resolves to nothing unless every ancestor up to the viewport has a
   * **definite** height. A host that reaches for `min-h-dvh` — which leaves computed height `auto`
   * — collapses the canvas to **1 px** while every other thing on the screen looks right: the
   * header renders, the legend renders, and ADR-0026 D7's parallel focusable listbox still holds
   * one option per activity, so `getByRole('option')` passes and the reader sees an empty box.
   *
   * That shipped, publicly, on the guest share view, and no unit or a11y assertion could have
   * caught it — they all read the DOM layer, which is exactly what the canvas is not.
   *
   * So: a new `fill` host adds a browser assertion on the measured canvas height, in its own
   * Playwright suite. `apps/web/e2e-share/share.spec.ts` is the worked example. */
  fill?: boolean;
  /** **Chromeless** (ADR-0031): drop the panel's own hint line, editing/view toolbars, legend and
   * shortcuts button, leaving just the canvas + parallel listbox + inline editing surfaces (create
   * popover, conflict banner, auto-arrange + help dialogs). The canvas-first toolbar hosts those
   * controls instead. Default (unset) keeps the self-contained chrome for the flag-off / legacy path. */
  chromeless?: boolean;
  /**
   * **The guest share view's chrome** (ADR-0051, ADR-0127): no shortcuts button, and a legend that
   * keys only the marks this diagram is drawing, folded away until asked for. The shortcuts sheet
   * mounts at the workspace (`plan-workspace-toolbar.tsx`), which a guest never reaches, so the
   * button would open nothing; and a guest's diagram has no constraints, baseline, resources or
   * overlays, so the full key describes marks that cannot appear. Ignored when chromeless.
   *
   * It also swaps the hint row's instruction for the selected activity's facts while one is selected
   * (`GuestSelectionFacts`, `docs/specs/guest-activity-details/`). That branch sits inside the
   * non-chromeless row, so a host that passes `guestChrome` while chromeless renders no facts line.
   */
  guestChrome?: boolean;
  /** Externally-owned canvas UI state (mode/toggles/zoom/fit/help), so the workspace toolbar and the
   * canvas share one source of truth (ADR-0031). Absent → the panel owns it (unchanged behaviour). */
  canvasUi?: TsldCanvasUiState;
  /** Which engine dates draw each bar (`@/lib/bar-dates`): `visual` (the placed span — the plan
   * as the planner laid it out, ADR-0148) for a real plan, `late` for the read-only Late-Start
   * overlay, or `early` (classic CPM) for an analysis that measures the network rather than the
   * plan as placed. **`early` is the default here only because 78 test mounts across 35 suites
   * rely on it, not because it is the right value for a real screen** (ADR-0163 spec §4.8) — every
   * PRODUCTION host states its basis explicitly (`barDateSourceFor`), pinned by
   * `guest-bar-basis.structural.test.ts`. Since M-F the plan carries no `schedulingMode` for a
   * caller to derive this from — it is a fact about the VIEW (which overlay is on), not the plan. */
  barDateSource?: BarDateSource;
  /**
   * The conflict remedy the selection bar offers (ADR-0094 M4) — the shared
   * `clearVisualPlacementGate`'s verdict plus the action behind it.
   *
   * Supplied by the workspace, because the gate reads the plan's `schedulingMode` and the Late-start
   * overlay, neither of which this component owns. Absent ⇒ a **shut** gate with an honest reason
   * rather than an enabled button with a no-op behind it, which is the "lit but inert" shape this
   * repository keeps recording. The editor route is unaffected: reading where a problem lives is not
   * a write.
   */
  clearPlacement?: { enabled: boolean; reason: string | null };
  /** Withdraw the selected activity's hand-placed `visualStart` (ADR-0094 M4). */
  onClearVisualPlacement?: (activity: ActivitySummary) => void;
  /**
   * The arrow beside the selection bar's Follow logic (ADR-0216 D6): the bars the whole-plan offer counts,
   * whether this window offers the arrow, and the write behind it. Supplied by the workspace, which owns
   * the offer. Absent ⇒ plain Follow logic.
   */
  followAll?: SelectionContextInput['followAll'];
  /** Open the activity editor where a conflict lives — `constraint` → Scheduling, `resources` →
   * Resources. Opaque so `features/tsld` need not import `ActivityEditorPurpose` (§5/§12). */
  onOpenEditorAt?: (activity: ActivitySummary, at: 'constraint' | 'resources') => void;
  /**
   * The workspace's `activityEditorGating.general`, passed through to the selection bar untouched so
   * Make milestone… shades from the same object as the editor and the table (ADR-0162 decision 4).
   * Absent in a host that offers no conversion, which omits the action.
   */
  definitionGate?: ScopeGate | undefined;
  /** Open the Make milestone dialog for the activity (ADR-0162 decision 4). Absent ⇒ omitted. */
  onMakeMilestone?: ((activity: ActivitySummary) => void) | undefined;
  /** The plan's baseline-variance rows (`useBaselineVariance`), for the **Baseline overlay** lens
   * (spec `docs/specs/canvas-lenses/`). The host passes the shipped
   * variance data (already route-composed for the activities table) so no new fetch is added; the
   * ghost geometry joins these captured dates to the live lanes. Absent/empty ⇒ no ghost layer. */
  varianceRows?: readonly BaselineVarianceRow[] | undefined;
  /** Whether the canvas-axis-aligned resource strip is active (Stage E, ADR-0049) — reserves the strip band at the canvas bottom and paints the demand
   * bars. Absent/false ⇒ no band, byte-for-byte today's canvas. Forwarded straight to `TsldCanvas`.
   *
   * NB this lens intentionally takes a SEPARATE boolean + data prop ({@link resourceStrip}), unlike the
   * sibling `flaggedIds` / `baselineGhosts` lenses that derive a single optional field: the band's
   * height must be reserved (`active`) during the loading state — before any snapshot exists (`data` is
   * still `null`) — so the two can't collapse into one. Don't "fix" the inconsistency. */
  /** Minimap panel (ADR-0100): mounted by the canvas when true; closing is host-owned. */
  minimapActive?: boolean;
  onMinimapClose?: () => void;
  /** The "Diagram viewport" cluster's slot and the minimap-room fact — see `TsldCanvas`. */
  onViewportSlot?: (node: HTMLDivElement | null) => void;
  onMinimapRoomChange?: (room: boolean) => void;
  /**
   * The swimlane gutter's reservation in px, the labels it shows, and the room fact the canvas
   * publishes — all passed to `TsldCanvas`, which documents them. The panel needs the width itself
   * for the create popover's x (`sceneOrigin`). `0`, the default, is today's panel.
   */
  gutterWidthPx?: number;
  /** The gutter's commands (swimlanes M2-T9). Its labels come from the same projection that swapped
   * in the display lanes, so the host supplies no swimlane list of its own. Memoised by the host:
   * the canvas rewrites every label when this identity changes. Absent: a read-only gutter. */
  gutterActions?: GutterActions | null;
  /**
   * **Move to swimlane…** (swimlanes M2-T10): the host's plan for filing work in a swimlane. It lives
   * on the host and not here because the activity editor offers the same control from outside this
   * panel, and one plan of the write is what keeps the two from disagreeing. Absent or `null`
   * omits the control from both selection bars (the plan has no hand-made swimlanes).
   */
  swimlaneAssignment?: SwimlaneAssignment | null;
  /**
   * **Set code…** (P6 activity codes, M3-T4), supplied by the host as render functions because this
   * feature must not import `features/codes` (`docs/TECH_DEBT.md` #548). `panel` fills the single
   * bar's popover for one activity; `action` is the plural bar's whole button for the selection.
   * Both memoised by the host: the single bar's context is rebuilt when `panel` changes. Absent
   * omits Set code… from both bars (the plan has no code types).
   */
  setCode?: {
    panel: (
      activity: ActivitySummary,
      gate: { writable: boolean; reason: string | null },
      initialFocus: React.RefObject<HTMLSelectElement | null>,
    ) => React.ReactNode;
    action: (
      activities: readonly ActivitySummary[],
      gate: { writable: boolean; reason: string | null },
    ) => React.ReactNode;
  } | null;
  onGutterRoomChange?: (room: boolean) => void;
  resourceStripActive?: boolean;
  /** The resource-strip snapshot the workspace's `ResourceStripPanel` publishes (selected series +
   * pre-projected bucket day-offsets + whole-series max). Forwarded to `TsldCanvas`, which paints ONLY
   * the strip on a change. `null`/absent ⇒ the band (if {@link resourceStripActive}) draws just its
   * axis rule — the loading/empty state where the band is reserved but there's nothing to plot yet. */
  resourceStrip?: ResourceStripSnapshot | null;
  /** Whether the **over-allocation highlight** mode is on (Stage E M2)
   * — flags bars carrying the engine-owned levelling over-allocation flags (`levelingWindowExceeded ||
   * selfOverAllocated`, ADR-0041) with a non-colour-only badge + a parallel listbox mark + a count
   * announcement. Absent/false ⇒ no `flaggedIds` scene field ⇒ byte-for-byte today's canvas + a11y tree. */
  overAllocationHighlight?: boolean;
  /**
   * The activities on the **selected float path** (audit F4) — everything
   * else recedes, through the same `dimmedIds` seam the filter and isolate lenses use.
   *
   * The set is derived ONCE by the plan workspace and handed to both this view and the Gantt, so
   * the two cannot disagree about which activities are on the path (the ADR-0063 `wbs-band-source`
   * rule). Only the complement is computed here, from a list this view already holds.
   *
   * Absent or empty ⇒ this contributes no member to `dimmedIds` ⇒ byte-for-byte today's paint.
   */
  floatPathIds?: ReadonlySet<string> | undefined;
  /**
   * The canvas commands the docked selection bar offers (ADR-0090 M2-T1) — Zoom to, and Isolate
   * logic path. Assembled by the workspace, which already builds every field for the toolbar
   * context; **absent ⇒ the bar is byte-for-byte its pre-M2 self**, which is the rollback contract.
   */
  selectionCanvas?: SelectionCanvasContext | undefined;
  /**
   * Float paths on the docked selection bar (toolbar-redesign M2-T4): whether the panel is showing,
   * and the toggle that opens it into the given activity or closes it. Both come from the workspace,
   * which owns the right-hand dock they open; **absent ⇒ the bar offers no Float paths**, never a
   * lit control that does nothing.
   */
  floatPathsOpen?: boolean | undefined;
  onToggleFloatPaths?: ((activity: ActivitySummary) => void) | undefined;
}

/** What an arrangement says it did. */
const ARRANGED: Record<ArrangeChoice, string> = {
  overlaps: 'Cleared the overlaps',
  tidy: 'Tidied the diagram',
  relayout: 'Re-laid out the diagram',
};

interface PendingSpan {
  startDriverId: string;
  finishDriverId: string;
  anchor: Point;
  saving: boolean;
  error: string | null;
}

interface PendingCreate {
  type: ActivityType;
  startDay: number;
  endDay: number;
  laneIndex: number;
  anchor: Point;
  saving: boolean;
  error: string | null;
}

/** The box a host's card (a bar's quick edit, a link's) is drawn in; `place` puts it beside its subject. */
function CardPlace<T>({
  subject,
  place,
  render,
  onClose,
}: {
  subject: T;
  place: (card: HTMLDivElement | null) => void;
  render: (subject: T, onClose: () => void) => React.ReactNode;
  onClose: () => void;
}): React.ReactElement {
  return (
    <div ref={place} className="absolute z-20 w-80 max-w-full">
      {render(subject, onClose)}
    </div>
  );
}

/**
 * The Time-Scaled Logic Diagram (TSLD) panel (ADR-0026). Renders the plan's computed schedule
 * on a Canvas 2D surface paired with a **parallel focusable listbox** (the canvas is
 * `aria-hidden`; keyboard/AT users navigate the listbox, and selecting rings the bar). The
 * activities table remains the fuller conforming alternative.
 *
 * **M2:** when editing is enabled (`canEdit` + `onCreate`),
 * a toolbar adds an **Add activity** tool — drag on the timeline to draw a task, then name it
 * in an inline popover — and in **Select** mode a writer drags a bar's body sideways to move it
 * in time (a hand-placement) or drags from a bar's **edge handle** to another bar to draw a
 * dependency (modifier picks the type). Edits show an instant optimistic preview; the route owns
 * the write + authoritative recalc, and a stale-version / cycle / duplicate conflict surfaces as
 * a non-destructive banner. With editing off the surface is byte-for-byte the M1 read-only diagram.
 */
export function TsldPanel({
  activities,
  compareGhosts,
  compareLinks,
  compareGhostsUndrawable = 0,
  levelResources,
  compareLinksUndrawable = 0,
  hasRevisionPair = false,
  dependencies,
  dataDate: dataDateProp,
  swimlanes = null,
  swimlaneGround = false,
  swimlanesToggle,
  canEdit = false,
  scheduleRefusal = (action) => `Start editing to ${action}.`,
  onCreate,
  onReposition,
  onResize,
  onLag,
  onLink,
  onUndoLastEdit,
  touchGestureHint,
  layoutResolvedNotice,
  followEditNotice,
  followPlanNotice,
  historyResultNotice,
  recalcHold,
  dropLinkPickSignal = 0,
  recalcPending = false,
  projectFinish = null,
  onLoeSpan,
  onAutoArrange,
  onOpenLogic,
  onEditActivity,
  quickEdit,
  linkEdit,
  onDeleteActivity,
  bulk,
  onDissolveSummary,
  onDuplicateActivity,
  onDuplicateBand,
  onResources,
  onProgress,
  canReportProgress = false,
  roleCannotEdit = false,
  canWriteNotes = false,
  onNotes,
  onSelectionChange,
  onPluralSelectionChange,
  onRefresh,
  calendar = null,
  todayIso,
  todayFraction = null,
  fill = false,
  chromeless = false,
  guestChrome = false,
  showConstraintKey = true,
  canvasUi,
  barDateSource = 'early',
  clearPlacement,
  onClearVisualPlacement,
  followAll,
  onOpenEditorAt,
  definitionGate,
  onMakeMilestone,
  varianceRows,
  resourceStripActive = false,
  resourceStrip = null,
  minimapActive = false,
  onMinimapClose,
  onViewportSlot,
  onMinimapRoomChange,
  gutterWidthPx = 0,
  gutterActions = null,
  swimlaneAssignment = null,
  setCode = null,
  onGutterRoomChange,
  overAllocationHighlight = false,
  floatPathIds,
  selectionCanvas,
  floatPathsOpen,
  onToggleFloatPaths,
}: TsldPanelProps): React.ReactElement {
  // Canvas-first authoring (ADR-0032): the timeline needs an origin to draw against, so when the
  // plan has no `plannedStart` yet the canvas anchors to **today** — letting a planner draw the
  // first activity on a blank plan. Once a start is set this is exactly the prop. The first structural write pins `plannedStart` to
  // this anchor (the workspace's `onTsldCreate`), keeping the persisted dates coherent.
  const dataDate = dataDateProp ?? todayIso ?? null;
  const announce = useAnnounce();
  // What a recalculation SETTLED, as opposed to what an edit promised. The edit paths below note the
  // activity they wrote; this speaks the result once the schedule stops moving. Keyed by the host's
  // `key={planId}` remount, so nothing is ever said about a plan that is no longer open.
  const recalcOutcome = useRecalcOutcomeAnnouncer({
    pending: recalcPending,
    activities,
    projectFinish,
    announce,
  });
  const listboxId = useId();
  const optionId = (id: string): string => `${listboxId}-opt-${id}`;
  // The canvas selection is a SET internally (`docs/specs/canvas-multi-select/` M0-T3), and this
  // milestone is deliberately **inert**: only `replace` and `clear` are wired, so `ids.length <= 1`
  // holds after any sequence of events and every consumer below still reads one nullable id.
  //
  // `selectedId` stays exactly the name and the type it was, derived from `primaryId`. That is the
  // whole point of the "set with a primary" shape — roughly forty read sites, the edge handles, the
  // activity panel and `aria-activedescendant` are all singular by nature, and none of them should
  // have to learn that a selection can be plural before the milestone that makes it plural.
  const [selection, setSelection] = useState<CanvasSelection>(EMPTY_SELECTION);
  const selectedId = selection.primaryId;
  // A drop-in for the old setter, so no call site changes in this milestone. Stable, because the
  // reducers are pure and take no closure — which also means the existing effects that list it in a
  // dependency array keep firing exactly when they did.
  const setSelectedId = useCallback((id: string | null): void => {
    setSelection(id === null ? clear() : replace(id));
  }, []);
  /**
   * The listbox's **active option** — the keyboard cursor, which a multi-selectable listbox has to
   * keep separate from what is selected (`docs/specs/canvas-multi-select/` M3-T1, APG Listbox).
   *
   * Before this milestone the two were the same thing, correctly: in a single-select list the
   * focused option *is* the selection. Space now toggles the focused row **without moving focus**,
   * and toggling the primary off would otherwise teleport the cursor to whichever row happened to
   * be added last — a listbox where pressing Space moves you somewhere else.
   *
   * Stored raw and **reconciled at read** (the ADR-0063 M4b rule, the same one `reconcile` follows):
   * a cursor pointing at a row that has left the plan resolves to the primary rather than being
   * repaired by an effect that can run a frame late.
   */
  const [activeIdRaw, setActiveIdRaw] = useState<string | null>(null);

  /** The bulk surfaces' own state (`docs/specs/canvas-multi-select/` M4). */
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [chainOpen, setChainOpen] = useState(false);
  const [chainReversed, setChainReversed] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  // The selected activity's live viewport geometry, written by the canvas each frame and read by the
  // floating selection bar to follow pan/zoom without per-frame React state (ADR-0026 D3 / ADR-0031).
  // Canvas UI state (mode/toggles/zoom/fit/help): externally-owned when the workspace toolbar
  // drives the canvas (ADR-0031), else owned here (flag-off / legacy — unchanged). The hook is
  // always called (rules of hooks); its result is ignored when `canvasUi` is supplied.
  const ownCanvasUi = useTsldCanvasUiState();
  const {
    mode,
    setMode,
    viewToggles,
    toggleView,
    zoomPreset,
    setZoomPreset,
    fitSignal,
    requestFit,
    autoArrangeSignal,
    // `showHelp` is no longer read here — the sheet mounts at the workspace so it renders in BOTH
    // views (#137). `setShowHelp` stays: the canvas's own `?` binding still opens it.
    setShowHelp,
    canvasControlRef,
    createType,
    linkType,
    loeStartId,
    setLoeStartId,
    lensState,
    navState,
    viewMemory,
  } = canvasUi ?? ownCanvasUi;
  const [pendingCreate, setPendingCreate] = useState<PendingCreate | null>(null);
  /** A level of effort whose two ends are picked and whose name is being typed. */
  const [pendingSpan, setPendingSpan] = useState<PendingSpan | null>(null);
  // The moved bar's ghost while a reposition mutation is in flight (no popover, just the ghost).
  const [pendingReposition, setPendingReposition] = useState<PendingGhost | null>(null);
  // The Arrange dialog (NetPoint-layout M5). Its search input is captured ONCE, when it opens, so
  // the layouts it works out and the moves its confirm writes are about the same diagram even if the
  // plan refetches while the worker runs. `arrangeRun` remounts the dialog per opening.
  const [arrangeInput, setArrangeInput] = useState<ArrangeSearchInput | null>(null);
  const [arrangeRun, setArrangeRun] = useState(0);
  const [arranging, setArranging] = useState(false);
  const [arrangeError, setArrangeError] = useState<string | null>(null);
  // A rejected-edit banner message. `refreshable` gates the "Refresh" action: most conflicts are a
  // stale server truth (refetch reconciles), but the local link-draw pre-check verdict comes from
  // the already-loaded graph, so Refresh can't change it — that path sets `refreshable: false`.
  const [conflict, setConflict] = useState<{ message: string; refreshable: boolean } | null>(null);
  const clearConflict = (): void => setConflict(null);
  const showConflict = (message: string, refreshable = true): void =>
    setConflict({ message, refreshable });
  // Focus returns here when the create popover closes, so keyboard users aren't dropped to
  // <body> (they're placed back on the tool to draw again).
  const addActivityRef = useRef<HTMLButtonElement>(null);
  // The element whose scope the lens palettes read (ADR-0097 Landing E). `TsldPanel` is one of the
  // two consumers ABOVE the canvas, which is why the element is published as state: these are
  // `useMemo`s, so a ref would leave them holding page colours forever and looking correct.
  const canvasSurface = useCanvasSurface();
  const registerCanvasSurface = useRegisterCanvasSurface();
  const listboxRef = useRef<HTMLUListElement>(null);
  // The node the canvas draws its bottom-right column into — after the activity list, so Tab
  // reaches the diagram's keyboard surface before the minimap and the cluster (see `TsldCanvas`).
  const [columnHost, setColumnHost] = useState<HTMLDivElement | null>(null);
  // The section is the box that is on screen: `h-full min-h-0` inside the stage, while the surface
  // inside it keeps a 240 px minimum that the stage then clips (`TsldCanvas`'s `visibleBoxRef`).
  const visibleBoxRef = useRef<HTMLElement>(null);
  // Where the docked selection bar hands focus back when it hides/unmounts while focused (so a
  // keyboard user is never dropped to <body> on pan-away or a last-activity delete). Stable.
  const restoreSelectionFocus = useCallback(() => listboxRef.current?.focus(), []);
  // The docked bar's visible Clear control: the plural bar's own `onClear`, and Escape's, in one
  // spelling, so the three exits leave the same state and say the same sentence.
  const clearSelectionFromBar = useCallback(() => {
    setSelection(EMPTY_SELECTION);
    setActiveIdRaw(null);
    announce('Selection cleared.');
  }, [announce]);
  /**
   * Focus the listbox **after** a closing modal has released it.
   *
   * A native `<dialog>` returns focus to whatever had it when `showModal()` ran, and it does that
   * inside the effect that calls `close()` — i.e. *after* the handler that asked us to focus. When
   * the element it returns to has itself unmounted (the bulk bar's Delete button, once the whole
   * selection is gone) the browser lands on `<body>`, and a synchronous `focus()` from the handler
   * is silently undone a moment later.
   *
   * That is not only a WCAG 2.4.3 failure: the workspace's undo/redo accelerators are a **React**
   * `onKeyDown` on the workspace root (`use-plan-workspace-key-scope.ts`), so focus on `<body>`
   * means Ctrl+Z reaches nothing. The flag-on journey found it exactly that way — the bulk delete
   * landed, the undo keystroke did nothing, and no unit suite could see it because jsdom has no
   * modal focus restoration to lose the race to.
   */
  const focusListboxAfterModal = useCallback((then?: () => void) => {
    /**
     * **Self-verifying, not fire-and-forget** (`docs/TECH_DEBT.md` #184).
     *
     * One `requestAnimationFrame` was a race won by a margin nobody had measured, and the estate
     * sweep found the margin: `e2e-multi-select`'s `expect(list).toBeFocused()` failed in TWO
     * consecutive 35-suite sweeps and passed on its own after each — load-dependent, which is
     * exactly what a single-frame race looks like on a busy runner.
     *
     * So it asks whether it won rather than assuming: focus, check, and try again next frame if the
     * dialog's own restoration landed after us. Bounded at five frames (~80 ms) because an
     * unbounded retry against a genuinely unmountable target is a loop, and `then` fires exactly
     * once either way — the announcement must not be spoken twice, and must still be spoken if the
     * cap is reached, or a planner loses the confirmation as well as the focus.
     *
     * It cannot make the winning case worse: when the first frame lands, this is the previous
     * behaviour with one comparison added.
     */
    const MAX_FRAMES = 5;
    let frames = 0;
    const attempt = (): void => {
      listboxRef.current?.focus();
      if (document.activeElement !== listboxRef.current && frames < MAX_FRAMES) {
        frames += 1;
        requestAnimationFrame(attempt);
        return;
      }
      then?.();
    };
    requestAnimationFrame(attempt);
  }, []);
  // Set just before a Next-conflict cycle focuses the listbox programmatically, so the listbox's
  // `onFocus` default-select (pick the first row when nothing is selected) doesn't clobber the conflict
  // selection we set in the same tick (the closure's `selectedId` is still stale then). Consumed once.
  const conflictFocusPendingRef = useRef(false);
  // The same one-shot idea for a press on the canvas (ADR-0218 D1): set only for the duration of the
  // synchronous `focus()` call in `focusListFromPointer`, so the default row-0 select cannot turn an
  // empty-ground click that just CLEARED the selection into a selection of the first row. It is never
  // left set — `focus()` fires `onFocus` before it returns, and a no-op focus fires nothing.
  const pointerFocusRef = useRef(false);
  /**
   * A press on the canvas has finished: give the diagram's list the keyboard, so Ctrl+Z, Ctrl+C/V,
   * Escape and the arrows act on what was just clicked (ADR-0218 D1). Without it the browser leaves
   * focus on the shell's `<main>`, an ancestor of the key scope, and every one of those keys is dead.
   *
   * Not scrolled (`preventScroll`): the list is `sr-only`, and the page must not jump to it. Not when
   * something that owns the keyboard holds focus — a dialog, a menu, a form (the create popover) or a
   * text field — which a canvas press cannot normally leave focused (a mousedown blurs it), but which
   * this must never take from. Not when the list already has it, so the second call (the `click`
   * after the release) costs nothing.
   */
  const listMayTakeFocusFromPointer = useCallback((): boolean => {
    const list = listboxRef.current;
    if (list === null) return false;
    const active = document.activeElement;
    if (active === list) return false;
    return !(
      active !== null &&
      active !== document.body &&
      (isTextEntryTarget(active) ||
        active.closest('dialog, [role="dialog"], [role="alertdialog"], [role="menu"], form') !==
          null)
    );
  }, []);
  const focusListFromPointer = useCallback(() => {
    if (!listMayTakeFocusFromPointer()) return;
    pointerFocusRef.current = true;
    try {
      listboxRef.current?.focus({ preventScroll: true });
    } finally {
      pointerFocusRef.current = false;
    }
  }, [listMayTakeFocusFromPointer]);
  // Where focus returns when the create popover closes: the listbox when opened via `n`, else the
  // Add-activity tool (drag/toolbar). Reset after each close.
  const createReturnFocusRef = useRef<HTMLElement | null>(null);
  // The LOE endpoint-pick tool's picked **start driver** (Stage D, `docs/specs/canvas-activity-types/`)
  // now lives in the shared canvas UI state (destructured above) so it is the ONE source of truth read
  // by the keyboard flow (listbox Enter), the pointer flow (seeded into the canvas via `loePickStartId`),
  // and the toolbar's Add-trigger label. Null when no start is picked; cleared when the tool disarms.
  // Whether the LOE tool's disarm was triggered by a SUCCESSFUL commit (B1) rather than an Escape /
  // abandon — so the disarm effect below announces "cancelled/closed" only on a genuine cancel, never
  // after the success announcement (spec B2 sequencing). Set by `runLoeSpan` just before it disarms.
  const loeCommitDisarmRef = useRef(false);
  /**
   * The Link tool's open pick and the last link created — the two things the ADR-0064 mode band
   * states that no other state already holds. Both are inert with the flag off: nothing writes
   * them, so the band renders `null` and the surface is byte-for-byte the prior one.
   */
  const [linkPickedId, setLinkPickedId] = useState<string | null>(null);
  const [lastLink, setLastLink] = useState<{
    predecessorName: string;
    successorName: string;
    linkType: string;
    /**
     * Which **arming of the Link tool** created this link. The confirmation renders only while that
     * is still the current arming, so it cannot outlive the session it belongs to.
     *
     * This replaces an `atMode: EditMode` field that was always set to the literal `'link'` and
     * only ever read inside a `mode === 'link'` branch — a guard that could never be false. The
     * effect was that once a planner had made one link, **every later arming of the tool replayed
     * that confirmation**, next to an Undo wired to the top of the command stack — which by then
     * was some other, more recent edit. A sentence naming one link beside a button that discards a
     * different one is worse than no sentence. Found by the ADR-0064 enablement UX review.
     */
    armGeneration: number;
  } | null>(null);
  /**
   * Bumped on every arming of the Link tool. Held as **both** a ref and state on purpose: the
   * commit callback needs the current value without re-subscribing (the ref), and the render needs
   * to react when it changes (the state).
   */
  const linkArmGenerationRef = useRef(0);
  const [linkArmGeneration, setLinkArmGeneration] = useState(0);
  // Mirror the live picked-start id so the mode effect can read it at disarm time WITHOUT listing
  // `loeStartId` as a dep (which would re-announce the arm prompt on every pick).
  const loeStartIdRef = useRef(loeStartId);
  useEffect(() => {
    loeStartIdRef.current = loeStartId;
  }, [loeStartId]);
  // True while the LOE tool is armed, so the disarm branch only reacts to a real transition FROM `'loe'`
  // (never the initial mount, where `mode` starts `'select'`).
  const loeArmedRef = useRef(false);
  // Arm/disarm side effects: announce the first prompt when the LOE tool is armed (its canvas is
  // aria-hidden, so the prompt must be spoken), and — on disarm — drop any half-finished pick and
  // announce the disarm (WCAG 4.1.3), UNLESS a successful commit already announced its success. Runs
  // only on a `mode` transition.
  useEffect(() => {
    if (mode === 'loe') {
      loeArmedRef.current = true;
      announce('Level of effort (hammock): pick the start driver, then the finish driver.');
      return;
    }
    // Only react to a genuine disarm (a transition FROM `'loe'`), not the mount / other-mode renders.
    if (!loeArmedRef.current) return;
    loeArmedRef.current = false;
    const hadStart = loeStartIdRef.current !== null;
    // Leaving the LOE tool drops any half-finished pick, so a re-arm never inherits a stale start driver.
    // The endorsed "subscribe to an external system (the toolbar-owned tool `mode`), setState in
    // response" effect case (mirrors the Next-conflict select-signal sync above). `setLoeStartId` is the
    // shared canvas-UI setter (a prop, not local state), so no set-state-in-effect suppression is needed.
    setLoeStartId(null);
    // A successful commit already announced "Added a level-of-effort span…"; don't also say "cancelled".
    if (loeCommitDisarmRef.current) {
      loeCommitDisarmRef.current = false;
      return;
    }
    // Otherwise this is an Escape / menu-toggle / re-select disarm — announce it so the aria-hidden
    // canvas's silent tool change isn't invisible to AT (B2). "Cancelled" when a start was pending, else
    // "closed"; keep the "(hammock)" anchor a planner may have searched for (S2).
    announce(
      hadStart ? 'Level of effort (hammock) cancelled.' : 'Level of effort (hammock) tool closed.',
    );
  }, [mode, announce, setLoeStartId]);

  /**
   * Announce the **Add** and **Link** tools arming and disarming (ADR-0064 T3, WCAG 4.1.3).
   *
   * The canvas is `aria-hidden` (ADR-0026 D7), so a tool change is otherwise conveyed only by the
   * toolbar label — visible, and silent to anyone not looking at it. Which tool is armed decides
   * what the next canvas click *means*, so it is exactly the state change that must not be silent.
   * `loe` is excluded because the effect above already speaks its richer prompt; announcing here as
   * well would say two different things about the same transition.
   */
  const announcedModeRef = useRef<EditMode>(mode);
  useEffect(() => {
    const previous = announcedModeRef.current;
    if (previous === mode) return;
    announcedModeRef.current = mode;
    if (mode === 'add-activity') {
      announce(
        modeStatementText({
          kind: 'adding',
          typeLabel: ACTIVITY_TYPE_LABELS[createType],
          gesture: isMilestone(createType) ? 'click' : 'drag',
        }),
      );
    } else if (mode === 'link') {
      // A fresh arming of the tool is a fresh session: bump the generation so any confirmation from
      // a PREVIOUS arming stops matching and the band goes back to prompting. See the state's
      // docblock — this replaces an `atMode` guard that could never be false.
      linkArmGenerationRef.current += 1;
      setLinkArmGeneration(linkArmGenerationRef.current);
      announce(modeStatementText({ kind: 'linking', linkType }));
    } else if (mode === 'marquee') {
      announce(modeStatementText({ kind: 'marquee' }));
    } else if (previous === 'add-activity' || previous === 'link' || previous === 'marquee') {
      announce('Tool closed. Select mode.');
    }
  }, [mode, announce, createType, linkType]);

  /**
   * Hold the coalesced recalculation while a two-click pick is open (ADR-0064 T7), and release it on
   * every exit — commit, Escape, disarm, unmount. The token is per-panel and stable, so a release
   * can only ever open this panel's own hold.
   *
   * The cleanup is the load-bearing half. A leaked hold does not fail loudly: the plan's dates
   * simply stop updating for the rest of the session, and the only symptom is a canvas that quietly
   * disagrees with the schedule. Releasing in the effect's cleanup means every exit path — including
   * ones nobody has thought of yet — releases by construction rather than by remembering to.
   */
  const [recalcHoldToken] = useState(() => Symbol('tsld-pick-hold'));
  const emptyStateReasonId = useId();
  const recalcHoldRef = useRef(recalcHold);
  useEffect(() => {
    recalcHoldRef.current = recalcHold;
  });
  const pickIsOpen = linkPickedId !== null;
  useEffect(() => {
    if (!pickIsOpen) return;
    const seam = recalcHoldRef.current;
    seam?.hold(recalcHoldToken);
    return () => seam?.release(recalcHoldToken);
  }, [pickIsOpen, recalcHoldToken]);

  /**
   * What the mode band says, or null for "say nothing and take no height". Derived rather than
   * stored: every input already exists, and a second copy of "which tool is armed" is exactly the
   * kind of state that drifts from the one the canvas actually obeys.
   */
  const modeStatement: CanvasModeStatement | null =
    mode === 'marquee'
      ? // **`marquee` is KEPT.** `marquee-select` is a plain `ToolbarButton` whose label stays
        // `Select` when armed (the `marquee-select` registration in `tsld-toolbar-items.tsx`, whose
        // `label` is the literal `'Select'`) — only the pressed wash changes.
        // So unlike Add and Link there is no restated text anywhere, and the band is the only place
        // a sighted planner learns a sweep is armed rather than plain selection.
        { kind: 'marquee' }
      : mode === 'add-activity'
        ? // **`adding` is WITHDRAWN.** The trigger already says it: `AddActivityControl` swaps its
          // visible label to `Adding ${type}` and sets `pressed` (`AddActivityControl`'s `triggerLabel`
          // and `armed` in `tsld-toolbar-items.tsx`), so the band restated a fact the planner could
          // already read on the control they
          // had just pressed. The instruction it also carried is not lost — `Esc to stop` and the
          // undocumented `or click for a day` shortcut move onto that trigger as a described
          // `sr-only` sibling, which is where a keyboard reader can actually reach them.
          null
        : mode === 'loe'
          ? // **`loe` is WITHDRAWN**, for the same reason and more strongly: the trigger swaps to
            // `Pick start driver` / `Pick finish driver`, which distinguishes the two phases of the
            // pick exactly as the band did.
            null
          : mode === 'link'
            ? linkPickedId
              ? {
                  kind: 'linkPicking',
                  linkType,
                  predecessorName:
                    activities.find((a) => a.id === linkPickedId)?.name ?? 'the picked activity',
                }
              : lastLink?.armGeneration === linkArmGeneration
                ? // **`linked` is KEPT**, and it is not an armed-tool statement at all — it is
                  // ADR-0064's link confirmation, which names the direction and carries an Undo
                  // `<Button>`. Withdrawing it would delete a control; hiding it visually would
                  // leave that control focusable at zero size, which is WCAG 2.4.7 and the
                  // ADR-0090 defect this epic exists to remove.
                  {
                    kind: 'linked',
                    predecessorName: lastLink.predecessorName,
                    successorName: lastLink.successorName,
                    linkType: lastLink.linkType,
                  }
                : // **`linking` is WITHDRAWN**: the trigger reads `Linking · FS` and is pressed.
                  // Note this is the ARMED state only — `linkPicking` above is kept, because the
                  // trigger's label is byte-identical across both phases and the band is the only
                  // place the picked predecessor is named or the two-rung Escape is stated.
                  null
            : null;

  /**
   * The pinned WBS band (ADR-0063). Derived HERE rather than inside the canvas because
   * the canvas imports no other feature (ADR-0026 §8) and the group model lives in
   * `features/wbs` — the panel composes the two. `null` when the toggle is off, which is what makes
   * `wbsBandHeightPx` 0, `measure()` subtract nothing and no band canvas mount.
   *
   * `wbsBandHeightPx` is derived once and used by BOTH the canvas (its reservation) and the create
   * popover (its container conversion, via the shared `sceneOrigin`). Two derivations of the
   * same number is exactly how the popover would come to open above where the user clicked.
   *
   * The derivation itself is shared with the image export (`deriveWbsBandSource`), so the printed
   * picture and the screen cannot disagree about the band's height or about which activities the
   * scene paints.
   */
  /**
   * The plural selection's activities, in plan order, reconciled to what still exists.
   *
   * Derived at read (the ADR-0063 M4b rule) — an id deleted elsewhere leaves here rather than being
   * swept by an effect that can run a frame late and let a bulk action name a row that is gone.
   */
  const selectedActivities = useMemo(
    () => activities.filter((a) => selection.ids.includes(a.id)),
    [activities, selection.ids],
  );

  // The one selected activity a share-link guest reads the facts of (`GuestSelectionFacts`), derived
  // at read like the plural set above. Null for no selection, a plural one, or an id that has gone.
  // `guestChrome` is only read inside the non-chromeless row (the facts line, the shortcuts button),
  // so a host passing both gets neither and nothing says why; say it while developing.
  useEffect(() => {
    if (import.meta.env.DEV && guestChrome && chromeless) {
      console.warn(
        'TsldPanel: guestChrome has no effect while chromeless; the guest facts line and legend are not drawn.',
      );
    }
  }, [guestChrome, chromeless]);

  const guestSelected = useMemo(
    () => (guestChrome && selection.ids.length === 1 ? (selectedActivities[0] ?? null) : null),
    [guestChrome, selection.ids.length, selectedActivities],
  );

  /**
   * What the chain would be, recomputed from the live selection every render.
   *
   * Cheap (a sort and a bounded DFS over the plan's edges) and, more to the point, **never stale**:
   * a stored preview would keep describing a selection the planner has since changed, and the whole
   * purpose of the preview is that it describes what is about to be written.
   */
  const chain = useMemo(
    () =>
      planChain({
        candidates: selectedActivities.map((a) => ({
          id: a.id,
          name: a.name,
          // The bar's start as the canvas draws it, so the chain's order matches the picture.
          start: (barDateSource === 'visual' ? a.visualEffectiveStart : null) ?? a.earlyStart,
        })),
        existing: dependencies.map((d) => ({
          predecessorId: d.predecessor.id,
          successorId: d.successor.id,
          type: d.type,
        })),
        reversed: chainReversed,
      }),
    [selectedActivities, dependencies, chainReversed, barDateSource],
  );

  const closeBulkSurfaces = (): void => {
    setConfirmBulkDelete(false);
    setChainOpen(false);
    setBulkError(null);
    setBulkBusy(false);
  };

  const runBulkDelete = (): void => {
    if (!bulk || bulkBusy) return;
    setBulkBusy(true);
    setBulkError(null);
    void bulk
      .deleteMany(selectedActivities)
      .then(() => {
        const count = selectedActivities.length;
        closeBulkSurfaces();
        // Clear FIRST, then announce: a selection of rows that no longer exist would otherwise
        // survive one render as a set `reconcile` is about to empty anyway, and the bar would
        // flicker a count nobody can act on.
        setSelection(EMPTY_SELECTION);
        setActiveIdRaw(null);
        // Announced INSIDE the focus callback, and that ordering is load-bearing: focusing the
        // listbox fires its `onFocus` default-select, which announces the row it lands on. Announced
        // first, "2 activities deleted." is spoken and then immediately overwritten by a row
        // description — so the one fact the planner needs confirmed is the one they never hear.
        focusListboxAfterModal(() => announce(`${count} activities deleted.`));
      })
      .catch((error: unknown) => {
        setBulkBusy(false);
        setBulkError(error instanceof Error ? error.message : 'Couldn’t delete. Please try again.');
      });
  };

  const runLinkChain = (): void => {
    if (!bulk || bulkBusy || chain.refusal) return;
    setBulkBusy(true);
    setBulkError(null);
    void bulk
      .linkChain(chain.edges)
      .then(() => {
        const count = chain.edges.length;
        closeBulkSurfaces();
        announce(`${count} ${count === 1 ? 'link' : 'links'} created in sequence.`);
      })
      .catch((error: unknown) => {
        setBulkBusy(false);
        setBulkError(
          error instanceof Error ? error.message : 'Couldn’t create the links. Please try again.',
        );
      });
  };

  /*
   * The diagram's input, from the ONE derivation the image export also calls (swimlanes C7).
   * Memoised on the data it reads, so it runs once per change to the activities, the toggle, the
   * bar basis or the swimlane input — never per frame, and never per render of the parent.
   *
   * The scene's activities. With the band on, summaries are drawn IN the band and not in the scene
   * (ADR-0063 §4) — drawing them in both would put one object on screen twice at two sizes, which
   * is how a planner comes to believe a summary has two sets of dates.
   *
   * The a11y invariant this has to respect is that a summary must still be **reachable**. It is,
   * by construction rather than by a second DOM group: the parallel listbox below is driven by
   * `activities`, not by this, so excluding a summary from the paint cannot remove it from the
   * accessibility tree. A test pins the count across the toggle anyway, because "by construction"
   * is a property of today's code and not a promise about tomorrow's.
   */
  const diagramSource = useMemo(
    () =>
      deriveDiagramSource(activities, {
        wbsBand: { toggleOn: viewToggles.wbsBand ?? false },
        swimlanes,
        source: barDateSource,
        dataDate,
      }),
    [activities, viewToggles.wbsBand, barDateSource, swimlanes, dataDate],
  );
  // The rule and ground marks for the painter (swimlanes C5), off the projection that swapped in the
  // display lanes so the two cannot disagree. Memoised on it: a fresh object per render would mark
  // the canvas scene dirty and repaint every render. SQ-6's default is the ground ON.
  const swimlaneMarks = useMemo(
    () => swimlaneMarksOf(diagramSource.swimlaneScene, swimlaneGround),
    [diagramSource.swimlaneScene, swimlaneGround],
  );
  // The projection, in the shape the ghosts read: absent exactly when swimlanes are not drawn. The
  // `source` is the input's own, so a WBS input (M3) is placed by its own basis and not the hand-made one.
  const ghostLaneScene = useMemo<GhostLaneScene | null>(
    () =>
      diagramSource.swimlaneScene
        ? {
            ...diagramSource.swimlaneScene,
            source: swimlanes?.source ?? 'MANUAL',
            ...(swimlanes?.codeTypeId !== undefined ? { codeTypeId: swimlanes.codeTypeId } : {}),
          }
        : null,
    [diagramSource.swimlaneScene, swimlanes],
  );
  // What the gutter shows, off the same projection (never a list of the host's own, which could
  // disagree with the stack). Memoised on the projection and the actions: `TsldCanvas` rewrites every
  // label when this identity changes, so a fresh object per render would do that per render.
  const gutter = useMemo(
    () =>
      diagramSource.swimlaneScene !== null && swimlanes
        ? {
            swimlanes: gutterSwimlanesFrom(diagramSource.swimlaneScene),
            actions: gutterActions ?? undefined,
          }
        : null,
    [diagramSource.swimlaneScene, swimlanes, gutterActions],
  );
  const wbsBandGroupRows = diagramSource.bandGroups;
  const wbsBandHeightPx = diagramSource.bandHeight;
  const renderActivities = diagramSource.renderActivities;
  const renderEdges = useMemo(() => toRenderEdges(dependencies), [dependencies]);
  // The listbox option text (Tier-1 `describeActivity`) is memoised by activity, keyed on
  // `activities` only — NOT on selection or unrelated parent re-renders. Without this, any parent
  // render (e.g. every pointermove while dragging the workspace's activity-panel resizer) re-ran
  // `describeActivity` for every row, which measured ~1.3s at 2,000 activities (ADR-0030 perf).
  const swimlaneScene = diagramSource.swimlaneScene;
  const optionDescriptions = useMemo(() => {
    // Which activities the render pass flagged as sharing a lane with a time-overlapping neighbour
    // (TECH_DEBT #24c) — computed once on the drawn dates, so the spoken cue matches the canvas badge.
    const overlap = new Map(renderActivities.map((r) => [r.id, r.laneOverlap ?? false]));
    // With swimlanes drawn the sentence says where the bar is in the stack ("in Mechanical, lane 2 of
    // 3") in place of its stored lane, which is the swimlane-free layout's (C9).
    const places = swimlaneScene ? swimlaneLaneClauses(swimlaneScene) : null;
    return new Map(
      activities.map((a) => [
        a.id,
        describeActivity(a, {
          ...(places ? { swimlane: places.get(a.id) ?? null } : {}),
          overlapsInLane: overlap.get(a.id) ?? false,
          withCodes: viewToggles.activityCodes ?? false,
          // The spoken dates must be the drawn ones: `describeActivity` no longer chooses a basis,
          // so omitting this speaks placed dates under the read-only Late overlay (#402).
          barDateSource,
        }),
      ]),
    );
  }, [activities, renderActivities, viewToggles.activityCodes, barDateSource, swimlaneScene]);
  // ── Insight lenses (spec `docs/specs/canvas-lenses/`) ──────────
  // Precomputed, memoised maps handed to the painter via the `TsldScene`, so the culled rAF loop draws
  // from them with zero per-frame allocation (ADR-0026 draw budget). ALL default to `undefined` — when
  // the flag is off, no filter is active, the mode is the default Criticality, or the overlay is off —
  // so the scene carries no lens fields and the paint is byte-for-byte today's.
  const {
    filterQuery,
    filterAttrs,
    colourMode,
    baselineOverlay,
    compareOverlay,
    levelledOverlay,
    searchCursorId,
  } = lensState;
  // Bumps on a light/dark/system switch so the Colour-by fill + ink maps re-resolve their token colours
  // (the canvas paints concrete colours, not `var()`), matching the base painter's re-theme (C1/U3).
  const themeVersion = useThemeVersion();
  const filterActive = isFilterActive(filterQuery, filterAttrs);
  // The ids of the NON-matching activities (dimmed on the canvas + marked in the listbox). Absent when
  // no filter is active, so an empty/cleared filter dims nothing (parity).
  const filterDimmedIds = useMemo<Set<string> | undefined>(() => {
    if (!filterActive) return undefined;
    const set = new Set<string>();
    for (const a of activities) {
      if (!matchesActivityFilter(a, filterQuery, filterAttrs)) set.add(a.id);
    }
    return set;
  }, [filterActive, activities, filterQuery, filterAttrs]);
  // ── Isolate logic path (canvas nav, `docs/specs/canvas-nav/`) ──────────────────
  // The selected activity's transitive logic chain (full or driving-only), memoised on the selection +
  // edges + mode only — never per frame (perf; O(V+E)). Absent unless isolate is active AND something
  // is selected, so no-selection contributes NO dim.
  const isolateChain = useMemo<Set<string> | undefined>(() => {
    if (!navState.isolateActive || selectedId === null) return undefined;
    return computeLogicPath(selectedId, dependencies, { mode: navState.isolateMode });
  }, [navState.isolateActive, navState.isolateMode, selectedId, dependencies]);
  // The complement of the chain within the plan — the ids isolate dims. Reuses the Stage A dim seam.
  const isolateDimmed = useMemo<Set<string> | undefined>(() => {
    if (!isolateChain) return undefined;
    return isolateDimmedIds(
      activities.map((a) => a.id),
      isolateChain,
    );
  }, [isolateChain, activities]);
  // The complement of the selected FLOAT PATH within the plan — the ids that path recedes (audit
  // F4). The emphasis set itself is derived once by the workspace and handed to both views; only
  // the complement is per-view arithmetic, over a list this view already holds. Reuses the shipped
  // `isolateDimmedIds` helper rather than a second "everything except these" loop.
  const floatPathDimmed = useMemo<Set<string> | undefined>(() => {
    if (floatPathIds === undefined || floatPathIds.size === 0) return undefined;
    return isolateDimmedIds(
      activities.map((a) => a.id),
      floatPathIds,
    );
  }, [floatPathIds, activities]);
  // The scene's dim set is the UNION of the filter dim, the isolate dim and the float-path dim (each
  // recedes a bar; they are independent, and dimming composes). Absent when none is active ⇒ no
  // `dimmedIds` scene field ⇒ byte-for-byte today's paint.
  //
  // The single-contributor shortcut is load-bearing, not a micro-optimisation: returning the ONE
  // live set unchanged keeps its identity stable, so a plan with a filter running does not churn
  // the memo (and, through it, the paint) on every unrelated render.
  const dimmedIds = useMemo<Set<string> | undefined>(() => {
    const contributors = [filterDimmedIds, isolateDimmed, floatPathDimmed].filter(
      (set): set is Set<string> => set !== undefined,
    );
    if (contributors.length === 0) return undefined;
    if (contributors.length === 1) return contributors[0];
    const union = new Set(contributors[0]);
    for (const set of contributors.slice(1)) for (const id of set) union.add(id);
    return union;
  }, [filterDimmedIds, isolateDimmed, floatPathDimmed]);
  // The Colour-by fill + inside-label ink overrides. Criticality (the default) ⇒ `undefined` so the
  // painter's own criticality fills/inks run (byte-for-byte parity); the other modes precompute per-id
  // maps from the token palette. Re-resolved on a theme switch (`themeVersion`) so the recoloured bars
  // and their labels track light/dark, like the base painter (C1/U3). `barInk` is paired 1:1 with
  // `barFill` so an inside-bar label clears 4.5:1 on the recoloured hue (WCAG 1.4.3; U2/A1).
  //
  // **Resolved ONCE and shared.** The two maps used to call `resolveLensPalette` separately from
  // memos with identical dependency arrays, so every theme bump or activity change read ~20 CSS
  // custom properties twice over to build two halves of one pairing — and the pairing is the point:
  // `barInk[id]` must be the ink chosen for `barFill[id]`, which is only guaranteed while both come
  // from the same resolve (`docs/TECH_DEBT.md` #160).
  const lensPalette = useMemo(
    () => resolveLensPalette(canvasSurface),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- themeVersion re-resolves the token palette
    [themeVersion, canvasSurface],
  );
  const barFill = useMemo<Map<string, string> | undefined>(() => {
    if (colourMode === 'criticality') return undefined;
    return buildColourMap(activities, colourMode, lensPalette);
  }, [colourMode, activities, lensPalette]);
  const barInk = useMemo<Map<string, string> | undefined>(() => {
    if (colourMode === 'criticality') return undefined;
    return buildColourInkMap(activities, colourMode, lensPalette);
  }, [colourMode, activities, lensPalette]);
  // The baseline ghost bars — the captured baseline spans joined to the live lanes. Absent unless the
  // overlay is on AND there are variance rows to draw (and at least one joins a live activity).
  const baselineGhosts = useMemo(() => {
    if (!baselineOverlay || !varianceRows || varianceRows.length === 0) {
      return undefined;
    }
    // The lane a ghost sits at is its bar's DISPLAY lane while swimlanes are shown, so the two share
    // a row; an activity with no bar there has no ghost. Without swimlanes this is the stored lane.
    const laneById = new Map<string, { laneIndex: number; type: ActivityType }>();
    for (const a of activities) {
      const laneIndex = ghostLaneOf(ghostLaneScene, a.id, a.laneIndex);
      if (laneIndex !== null) laneById.set(a.id, { laneIndex, type: a.type });
    }
    const ghosts = buildBaselineGhosts(varianceRows, laneById);
    return ghosts.length > 0 ? ghosts : undefined;
  }, [baselineOverlay, varianceRows, activities, ghostLaneScene]);
  /**
   * The levelled-placement ghosts (one-planning-surface M-E) — where the levelling pass moved a bar
   * to, for the activities it MOVED and for nothing else.
   *
   * Read straight off the activities the panel already has: `leveledStart`/`leveledFinish` are
   * engine-owned columns (ADR-0041) the schedule write persists, so there is no second query and no
   * client re-derivation of levelling. The plan's `levelResources` switch is **not** consulted here
   * — with the pass off the engine writes null overlays, so `buildLevelledGhosts` returns nothing
   * anyway, and gating on the flag as well would be two answers to one question. The toolbar reads
   * the switch for a different job: naming the setting in the shaded control's reason.
   *
   * Undefined rather than an empty array when there is nothing to draw, so the layer is skipped
   * entirely and the paint is byte-for-byte today's — the parity contract every sibling lens keeps.
   */
  const levelledGhosts = useMemo(() => {
    if (!levelledOverlay) return undefined;
    const ghosts = buildLevelledGhosts(
      activities.flatMap((a) => {
        const laneIndex = ghostLaneOf(ghostLaneScene, a.id, a.laneIndex);
        return laneIndex === null
          ? []
          : [
              {
                id: a.id,
                laneIndex,
                type: a.type,
                visualEffectiveStart: a.visualEffectiveStart,
                leveledStart: a.leveledStart,
                leveledFinish: a.leveledFinish,
              },
            ];
      }),
    );
    return ghosts.length > 0 ? ghosts : undefined;
  }, [levelledOverlay, activities, ghostLaneScene]);

  /**
   * What the levelled lens is showing, or why it is showing nothing (M-E-T6).
   *
   * Gated on the TOGGLE and not on the ghosts, which is the whole point: a summary derived from
   * `levelledGhosts` alone would be `null` in exactly the state that needs a sentence. FC-1
   * predicts this is the common case on the day it ships.
   */
  const levelledSummary = useMemo(
    () =>
      levelledOverlay && levelResources !== undefined
        ? levelledOverlaySummary(levelledGhosts?.length ?? 0, { levelResources })
        : null,
    [levelledOverlay, levelledGhosts, levelResources],
  );

  /**
   * The spoken twin of the levelled layer. Built by walking `levelledGhosts` — what is DRAWN —
   * rather than re-testing the overlay columns, so the picture and its description cannot disagree
   * about whether a row has a ghost. The same rule `baselineClauseById` and `compareClauseById`
   * already follow, and the reason all three are maps rather than inline tests.
   */
  const levelledStartById = useMemo<ReadonlyMap<string, string> | undefined>(() => {
    if (!levelledGhosts) return undefined;
    return new Map(levelledGhosts.map((g) => [g.id, g.leveledStart]));
  }, [levelledGhosts]);

  /**
   * The revision-comparison change picture (ADR-0127), gated on the toggle AND on there being a
   * pair — the server sends nothing without one, but the guard is stated rather than relied on,
   * because a stale query result outliving a cleared pair is exactly how an overlay comes to
   * describe a comparison nobody selected (M6-T2's second refusal).
   *
   * Undefined rather than an empty array when there is nothing to draw, so the layer is skipped
   * entirely and the paint is byte-for-byte today's — the parity contract every sibling lens here
   * keeps.
   */
  const comparePlacement = useMemo(() => {
    if (!compareOverlay || !hasRevisionPair || !compareGhosts || compareGhosts.length === 0) {
      return undefined;
    }
    return placeCompareGhosts(compareGhosts, ghostLaneScene);
  }, [compareOverlay, hasRevisionPair, compareGhosts, ghostLaneScene]);
  const compareGhostBars = comparePlacement?.ghosts;
  // Counted apart from the server's `compareGhostsUndrawable`: the two have different causes and the
  // spoken summary words each (ADR-0127).
  const compareGhostsUnplaced = comparePlacement?.counted ?? 0;

  /** The logic half, on the SAME gate — one toggle, one picture. */
  const compareLinkLines = useMemo(() => {
    if (!compareOverlay || !hasRevisionPair || !compareLinks || compareLinks.length === 0) {
      return undefined;
    }
    return compareLinks;
  }, [compareOverlay, hasRevisionPair, compareLinks]);

  /**
   * The per-row spoken twin of the comparison overlay — where THIS activity was.
   *
   * Built by walking `compareGhostBars`, so a row gets a clause exactly when the picture draws it a
   * ghost; two derivations would answer "does this bar have a ghost?" differently. Removed
   * activities are absent by construction: they have no live row to attach a clause to, which is
   * why the `sr-only` list below exists as their separate route.
   */
  const compareClauseById = useMemo<ReadonlyMap<string, string> | undefined>(() => {
    if (!compareGhostBars) return undefined;
    const clauses = new Map<string, string>();
    for (const ghost of compareGhostBars) {
      if (!ghost.removed) clauses.set(ghost.activityId, compareClause(ghost));
    }
    return clauses.size > 0 ? clauses : undefined;
  }, [compareGhostBars]);

  /**
   * The spoken twin of the comparison overlay. Built by walking `compareGhostBars` — what is
   * DRAWN — rather than the raw prop, so the picture and its description can never disagree about
   * whether the overlay is on.
   */
  const compareSummary = useMemo(
    () =>
      compareOverlaySummary(
        compareGhostBars ?? [],
        compareGhostBars ? compareGhostsUndrawable : 0,
        {
          drawn: compareLinkLines?.length ?? 0,
          undrawable: compareLinkLines ? compareLinksUndrawable : 0,
        },
        compareGhostBars ? compareGhostsUnplaced : 0,
        swimlanes?.source === 'ACTIVITY_CODE' ? 'CODE' : 'SWIMLANE',
      ),
    [
      compareGhostBars,
      compareGhostsUndrawable,
      compareGhostsUnplaced,
      compareLinkLines,
      compareLinksUndrawable,
      swimlanes?.source,
    ],
  );

  // The spoken twin of the ghost layer above (WCAG 1.4.1). Built by walking `baselineGhosts` itself
  // rather than re-filtering the variance rows, so "which rows have a ghost" is answered ONCE: a bar
  // drawn a ghost always says so, and one that isn't never does. Absent ⇒ no clause on any row.
  const baselineClauseById = useMemo<ReadonlyMap<string, string> | undefined>(() => {
    if (!baselineGhosts || !varianceRows) return undefined;
    const rowById = new Map(varianceRows.map((row) => [row.activityId, row]));
    const clauses = new Map<string, string>();
    for (const ghost of baselineGhosts) {
      const row = rowById.get(ghost.id);
      // The Late overlay repaints the live bars at their late dates, so the comparison the ghost
      // shows is baseline-vs-late — the qualification the legend already makes in text.
      if (row)
        clauses.set(ghost.id, baselineGhostClause(row, { lateView: barDateSource === 'late' }));
    }
    return clauses.size > 0 ? clauses : undefined;
  }, [baselineGhosts, varianceRows, barDateSource]);
  // The spoken twin of the Colour-by-WBS fills (WCAG 1.4.1 — the a11y audit's one blocker: membership
  // was carried by hue alone). Only while WBS is the ACTIVE colour mode: the clause describes what is
  // drawn, so on any other mode there is nothing to describe and the row text is byte-for-byte today's.
  const wbsGroupClauseById = useMemo<ReadonlyMap<string, string> | undefined>(() => {
    if (colourMode !== 'wbs') return undefined;
    const labelById = wbsGroupLabelById(activities);
    return new Map(activities.map((a) => [a.id, wbsGroupClause(a, labelById)]));
  }, [colourMode, activities]);
  // ── Over-allocation highlight (Stage E M2, spec `docs/specs/canvas-resource-view/`) ──────────
  // The ids of the engine-flagged over-allocated activities (`levelingWindowExceeded ||
  // selfOverAllocated`, ADR-0041) — marked on the canvas with a badge + in the parallel listbox, and
  // announced. Read ENGINE-OWNED flags only (never re-derive over-allocation client-side). Absent when
  // the mode is off or nothing is over-allocated (`overAllocatedIds` returns
  // undefined on an empty set) — so no `flaggedIds` scene field ⇒ byte-for-byte today's paint.
  const flaggedIds = useMemo<Set<string> | undefined>(() => {
    if (!overAllocationHighlight) return undefined;
    return overAllocatedIds(activities);
  }, [overAllocationHighlight, activities]);
  // A **value-stable** signature of the flagged set (sorted ids), so the announce effect below fires only
  // on a real change — not on every unrelated refetch that hands `activities` a fresh array reference with
  // the SAME over-allocated ids (which would otherwise re-speak the identical announcement, N4). Empty ⇒
  // `''` (activity ids never contain a comma, so the split-count below is exact).
  const flaggedSignature = useMemo(
    () => (flaggedIds ? [...flaggedIds].sort().join(',') : ''),
    [flaggedIds],
  );
  // ── The parallel listbox's row text — ONE composition, two consumers ─────────────────────────
  // The rendered `<li>` and the sentence `select()` announces both read this map. They used to be
  // composed separately, and had drifted: selection spoke the Tier-1 line alone while the row it
  // named also carried its dim reasons and its over-allocation mark.
  //
  // Memoised over the whole plan rather than composed per row on every render: the inputs are the
  // precomputed lens maps, so this recomputes when a lens changes and not when (say) the workspace's
  // resizer drags.
  const rowTextById = useMemo(() => {
    const text = new Map<string, string>();
    for (const a of activities) {
      // The canvas dimming, mirrored so it isn't conveyed by colour/emphasis alone (WCAG 1.4.1).
      // Isolate (canvas nav) and the insight-lens filter each carry their own wording, and a row
      // dimmed by more than one names EVERY cause — a single-cause suffix would hide the others.
      //
      // A REASONS ARRAY rather than nested ternaries: with two causes that was four branches and
      // readable; a third makes it eight, and one of the eight ends up wrong with nobody noticing.
      // The order below is the reading order, fixed.
      const dimReasons = [
        filterDimmedIds?.has(a.id) === true ? 'filtered out' : '',
        isolateDimmed?.has(a.id) === true ? 'off the logic path' : '',
        floatPathDimmed?.has(a.id) === true ? 'off the float path' : '',
      ].filter(Boolean);
      text.set(
        a.id,
        composeListboxRowText({
          description: optionDescriptions.get(a.id) ?? '',
          dimReasons,
          overAllocated: flaggedIds?.has(a.id) ?? false,
          baseline: baselineClauseById?.get(a.id),
          wbsGroup: wbsGroupClauseById?.get(a.id),
          compare: compareClauseById?.get(a.id),
          // **The levelled ghost, and only that.** The feasible window needs no clause of its
          // own: the Tier-1 sentence already states the remaining float, the positive drift and
          // the negative-drift conflict, which are exactly the two facts the bracket's caps draw.
          // Established by reading the finished row in a browser rather than by reasoning about
          // two functions separately (`m-e/window.md` §11).
          levelled: levelledGhostClause(levelledStartById?.get(a.id) ?? null),
        }),
      );
    }
    return text;
  }, [
    activities,
    optionDescriptions,
    filterDimmedIds,
    isolateDimmed,
    floatPathDimmed,
    flaggedIds,
    baselineClauseById,
    wbsGroupClauseById,
    levelledStartById,
    // **Omitted until 2026-09-20, and the omission was a live defect.** Toggling the comparison
    // overlay changes `compareClauseById` and nothing else this memo reads, so the map never
    // recomputed: every row went on speaking `(earlier revision …)` after the overlay was switched
    // off, and said nothing after it was switched on. The canvas is `aria-hidden`, so this text is
    // the ONLY route a screen-reader user has to the picture — which is the whole reason
    // `compareClause` exists (ADR-0127 D6's gap, found by the M8 accessibility review). A stale
    // description is worse than the absent one that review closed: absence is legible, and a
    // confident wrong sentence is not.
    //
    // `react-hooks/exhaustive-deps` named it, at `warn`, from the day it shipped — so `pnpm lint`
    // printed `ok` over it and `prepush.sh` printed only the verdict. `docs/TECH_DEBT.md` #353.
    compareClauseById,
  ]);
  // Announce the filter match count for AT (WCAG 4.1.3) — the canvas dimming is otherwise invisible.
  // Debounced (announce, not paint): a burst of keystrokes speaks once the query settles. When the
  // filter clears (active → inactive), announce a neutral empty message so the polite live region drops
  // the stale "N of M activities match" text rather than leaving it to be re-read.
  const filterWasActiveRef = useRef(false);
  useEffect(() => {
    // Once the planner has pressed Enter, the JUMP owns the live region
    // (`docs/specs/canvas-search-navigation/` M1-T2 step 3). Returning early here is the "cancel the
    // pending count timer" seam: the effect's own cleanup clears whatever was armed, and nothing new
    // is scheduled — so one keystroke says one thing.
    //
    // Without it the count re-arms on every re-render that hands the effect a fresh `filterDimmedIds`
    // Set (a selection change does), and eventually lands 400 ms AFTER a jump, overwriting
    // "Match 3 of 5: Pile cap B." with a stale "3 of 5 activities match." The flag-on journey caught
    // exactly that, four jumps in — a unit test cannot, because it does not run two debounces against
    // each other.
    //
    // Typing again clears the cursor (`setFilterQuery`/`toggleFilterAttr` reset it), so the count
    // returns for the phase it is actually for: refining the query, before any jump.
    if (searchCursorId !== null) return;
    if (!filterActive) {
      // On the active → inactive transition, replace the stale "N of M activities match" rather than
      // leaving it to be re-read. It says **what happened** instead of saying nothing: the
      // clear is otherwise silent to a screen-reader user on both routes that reach it (the Clear
      // button and the field's first Escape), and a blank live region is indistinguishable from one
      // that was never updated.
      //
      // The message lives HERE and not in `escapeSearchField`, which is where it was first written:
      // this effect runs after the commit, so it would have overwritten the handler's announcement
      // with the blank — one control, two announcements, and the useful one loses. The journey
      // caught exactly that. Owning it here also covers the Clear button for free.
      if (filterWasActiveRef.current) announce('Search cleared.');
      filterWasActiveRef.current = false;
      return;
    }
    filterWasActiveRef.current = true;
    const total = activities.length;
    // Count against the FILTER dim only (not the combined `dimmedIds`, which may also carry the isolate
    // complement) so "N of M match" reports the search/filter result truthfully.
    const matched = total - (filterDimmedIds?.size ?? 0);
    const handle = setTimeout(() => {
      announce(matched === 0 ? 'No activities match.' : `${matched} of ${total} activities match.`);
    }, 400);
    return () => clearTimeout(handle);
  }, [filterActive, activities.length, filterDimmedIds, searchCursorId, announce]);
  // Announce isolate for AT (WCAG 4.1.3 / 1.4.1) — the canvas dimming + listbox marking are otherwise
  // colour/emphasis-only. Fires on activate, selection change, or mode change; clears on exit. Isolate
  // changes only on those (not per keystroke), so no debounce is needed.
  const isolateWasActiveRef = useRef(false);
  useEffect(() => {
    if (!isolateChain || selectedId === null) {
      if (isolateWasActiveRef.current) announce('');
      isolateWasActiveRef.current = false;
      return;
    }
    isolateWasActiveRef.current = true;
    const target = activities.find((a) => a.id === selectedId);
    const name = target?.name ?? 'the selected activity';
    const count = isolateChain.size;
    announce(
      `Isolating ${count} ${count === 1 ? 'activity' : 'activities'} on the ${
        navState.isolateMode === 'driving' ? 'driving' : 'full'
      } logic path for ${name}.`,
    );
  }, [isolateChain, selectedId, navState.isolateMode, activities, announce]);
  // Announce the over-allocation count for AT (WCAG 4.1.3 / 1.4.1) — the canvas badges + listbox marking
  // are otherwise shape/emphasis-only. Fires when the highlight turns on or the flagged set changes;
  // clears on exit. Changes only on those (not per keystroke), so no debounce is needed. Inert when the
  // mode is off (the effect early-returns).
  const overAllocWasActiveRef = useRef(false);
  useEffect(() => {
    if (!overAllocationHighlight) {
      if (overAllocWasActiveRef.current) announce('');
      overAllocWasActiveRef.current = false;
      return;
    }
    overAllocWasActiveRef.current = true;
    // Derive the count from the stable signature (not `flaggedIds.size`), so the object ref stays out of
    // the deps and the effect keys purely on value-stable inputs (N4).
    const count = flaggedSignature === '' ? 0 : flaggedSignature.split(',').length;
    const total = activities.length;
    // The NOUN follows `total`, the VERB follows `count` (N1) — so count=1/total=2 reads
    // "1 of 2 activities is over-allocated." rather than the ungrammatical "…activity is…".
    announce(
      count === 0
        ? 'No activities are over-allocated.'
        : `${count} of ${total} ${total === 1 ? 'activity' : 'activities'} ${
            count === 1 ? 'is' : 'are'
          } over-allocated.`,
    );
  }, [overAllocationHighlight, flaggedSignature, activities.length, announce]);
  // Apply a Next-conflict selection command from the toolbar (canvas nav): select the requested activity
  // so the canvas rings it (the toolbar centres it first, so the reveal-on-select pan is a no-op). De-
  // duped by the signal's `nonce` so repeated jumps to the same id still fire. Inert when the flag is off.
  // Sync the canvas selection from the toolbar's one-shot **select signal** (the external command system
  // the effect subscribes to, de-duped by `nonce`). Set it WITHOUT announcing — the toolbar already
  // announced "Conflict i of n", which a description announce would overwrite. This is the effect rule's
  // endorsed "subscribe to an external system, setState in response" case (like the delete-reconcile
  // effect below), so the direct setState is intentional.
  const selectSignalSeenRef = useRef<number | null>(navState.selectSignal?.nonce ?? null);
  useEffect(() => {
    // Always subscribed: Enter-to-jump from the search and the reveal of a completed duplicate or
    // paste both lift a selection through this one-shot signal, so it cannot sit behind the nav
    // flag alone.
    const signal = navState.selectSignal;
    if (!signal || signal.nonce === selectSignalSeenRef.current) return;
    selectSignalSeenRef.current = signal.nonce;
    if (signal.id === null) {
      // The FOCUS-ONLY form (`requestFocusDiagram`, spec §4.5): the second Escape in the search
      // field hands the planner to the diagram with no match to land on. No `conflictFocusPending`
      // guard, deliberately — with nothing selected, the listbox's own `onFocus` selecting row 0 is
      // the right answer to "put me in the diagram", and suppressing it would leave focus on a list
      // with no active option.
      listboxRef.current?.focus();
      return;
    }
    if (activities.some((a) => a.id === signal.id)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- external one-shot signal → selection sync
      setSelectedId(signal.id);
      // The keyboard cursor goes with it. With multi-select on, `aria-activedescendant` names the
      // CURSOR, not the selection, so selecting alone left it on whichever row the planner had last
      // walked to — a reveal (undo, a duplicate, a search hit) that selected the right bar and told a
      // screen reader about the wrong one (WCAG 4.1.2).
      setActiveIdRaw(signal.id);
      // Move DOM focus into the parallel listbox so `aria-activedescendant` is actually conveyed and an
      // SR user who pressed the toolbar's Next-conflict button LANDS on the conflict (a11y-rec-1) — not
      // just hears the announcement. Guarded to this conflict-cycle path so ordinary canvas selection
      // never steals focus; the guard also stops the listbox's `onFocus` from re-selecting row 0.
      // Only when the signal asked for it. The Next-conflict cycle does (the planner pressed a
      // toolbar button and must land somewhere); the search cycle does not, because focus has to stay
      // in the field or the next Enter goes nowhere.
      if (signal.focusListbox) {
        conflictFocusPendingRef.current = true;
        listboxRef.current?.focus();
      }
    }
  }, [navState.selectSignal, activities, setSelectedId, setActiveIdRaw]);

  const isCalculated = activities.some((a) => a.earlyStart !== null);
  // The interactive canvas mounts once there's a timeline origin. Canvas-first authoring
  // (ADR-0032) mounts a **blank, draw-ready** canvas before any recalc so the first activity can be
  // placed on it; uncalculated bars simply don't paint (`paint.ts` skips `drawnStart === null`).
  const showDiagram = dataDate !== null;

  const editingEnabled = showDiagram && canEdit && onCreate !== undefined;
  // The plural-move capability exists only where the keymap will honour it: the hint is a claim
  // about what Alt+arrow does, so it needs the same conditions the keydown branch needs.
  const canMovePlural =
    editingEnabled &&
    onReposition !== undefined &&
    bulk?.moveMany !== undefined &&
    bulk.gate.writable;

  /**
   * What one press of `Arrange` would do — **derived once**, and read by the dock's offer, the
   * confirmation dialog and the toolbar's early return alike (diagram-legibility M-C2).
   *
   * Before this the pack ran only when a planner pressed the button. The offer has to know the
   * answer **before** they ask — that is what makes it an offer rather than a button — so the
   * derivation moves onto the render path. **Measured before it was moved** (M-C0-T3b, FC-C8's
   * cost limb): 8.15 ms worst of nine runs at `scale-2000` against a 16 ms frame budget, with the
   * withdrawal clause written down first. It is memoised on the four inputs it reads, so a pan, a
   * zoom, a selection or a hover costs nothing.
   *
   * `diagramSource.sceneActivities` is what the canvas paints and what gets packed into the low lanes
   * (`docs/TECH_DEBT.md` #364); band off, that field is `activities` by identity, so this is the
   * pre-#364 pack unchanged.
   */
  const arrangePack = useMemo(
    () =>
      computeLaneArrangement({
        activities,
        sceneActivities: diagramSource.sceneActivities,
        dependencies,
        dataDate,
      }),
    [activities, diagramSource.sceneActivities, dependencies, dataDate],
  );
  /**
   * How many drawn activities overlap another in their row (NetPoint-layout M5). The offer shows on
   * this and only this: it is already computed per render (`laneOverlap`, the same flag the canvas
   * badges and the listbox speaks), and it is a fact rather than a result the offer has not worked
   * out. A hidden-link count was the other candidate and FC-N2's offer limb refused it: one whole-plan
   * objective costs ~250 ms at 2,000 activities against an 8 ms bar.
   */
  const overlappingCount = useMemo(
    () => renderActivities.filter((r) => r.laneOverlap === true).length,
    [renderActivities],
  );
  /**
   * Dismissed for this plan, for this session. **Not persisted**, consistent with every other
   * toggle on this surface (`use-tsld-canvas-ui-state.ts` holds them all in `useState`), and per
   * plan by construction rather than by a key: the host remounts this panel on `key={planId}`.
   */
  const [arrangeOfferDismissed, setArrangeOfferDismissed] = useState(false);
  /**
   * **Omitted, not shaded, when the reader cannot take it** (ADR-0082's omit clause). The strip's
   * entire content is an offer to press a pen-gated command, so without the pen there is nothing
   * left of it but a permanently un-actionable notice — the lit-but-inert defect ADR-0059 M6 and
   * ADR-0062 M6 both record shipping. That is the opposite of how every *command* on this surface
   * is gated, and deliberately so: a command shaded with a reason still tells you what it would do.
   *
   * It reads `editingEnabled` — the panel's one authoring gate — rather than assembling a fourth
   * `{ role, pen }` boolean beside it (ADR-0062's rule). That makes it **one conjunct stricter**
   * than the toolbar item, which does not consult `onCreate`: a host that wired `onAutoArrange`
   * and not `onCreate` would get the command and no offer. No such host exists, and the honest
   * trade is one shared gate against a fourth hand-assembled one.
   */
  const arrangeOfferAvailable =
    onAutoArrange !== undefined && editingEnabled && !arrangeOfferDismissed && overlappingCount > 0;

  /**
   * Which strip the canvas dock shows. The rule and its reasoning live in
   * `model/dock-strip.ts`, exported so the DECISION can be asserted rather than the DOM
   * (`docs/TECH_DEBT.md` #202(b)); this is the one call site.
   */
  /** Neither a Planner nor a Contributor (see `omitForReaders`). */
  const viewOnly = !editingEnabled && !canReportProgress && !canWriteNotes;
  const dockStrip = resolveDockStrip({
    hasConflict: conflict !== null,
    modeStatement,
    showDiagram,
    activityCount: activities.length,
    mode,
    hasTouchGestureHint: touchGestureHint != null,
    hasArrangeOffer: arrangeOfferAvailable,
    hasLayoutResolvedNotice: layoutResolvedNotice != null,
    hasFollowEdit: followEditNotice != null,
    hasFollowPlan: followPlanNotice != null,
    historyResult: historyResultNotice?.kind ?? null,
  });

  useUnshownHistoryAnnouncement(historyResultNotice, dockStrip, announce);

  // The docked selection-actions bar (ADR-0031) is wired iff the host supplies the object actions
  // (open-logic + edit + delete). Its mutating actions are pen-gated as a set via `canEditSchedule`,
  // mirroring the main toolbar's `authoringEnabled` (role + pen). Read actions stay available. The
  // context is null when nothing's selected or the host didn't opt in — the bar then renders nothing.
  const selectionActionsWired =
    onOpenLogic !== undefined && onEditActivity !== undefined && onDeleteActivity !== undefined;
  // Assembled by the SHARED builder in `features/plan-actions`, not here (M0-F2 / M1). This lived
  // in the panel, which made it a canvas artefact by accident of location; the Gantt needs the same
  // bar over the same objects, and two hosts assembling it independently is the defect this epic
  // already found twice one layer up (`barDateSource`, `lateOverlayActive`). The canvas half is the
  // whole of the difference and is passed as one prop.
  // The memo depends on the render function, not the host object that carries `action` as well.
  const setCodePanel = setCode?.panel;
  const [quickCardId, setQuickCardId] = useState<string | null>(null);
  // Closed for good when the selection leaves its bar, so coming back does not reopen it.
  if (quickCardId !== null && (quickCardId !== selectedId || selection.ids.length !== 1)) {
    setQuickCardId(null);
  }
  const quickApplies = quickEdit?.applies;
  const quickActivity =
    quickCardId === null ? undefined : activities.find((a) => a.id === quickCardId);
  const [linkCardId, setLinkCardId] = useState<string | null>(null);
  const linkCard =
    linkCardId === null ? undefined : dependencies.find((link) => link.id === linkCardId);
  // Closed for good when a bar is chosen or the link goes, for the quick card's reason above.
  if (linkCardId !== null && (selection.ids.length > 0 || linkCard === undefined)) {
    setLinkCardId(null);
  }
  const closeLinkCard = (): void => {
    setLinkCardId(null);
    listboxRef.current?.focus({ preventScroll: true });
  };
  const openLinkCard = (id: string): void => {
    setSelection(EMPTY_SELECTION);
    setActiveIdRaw(null);
    setLinkCardId(id);
  };
  /** Put the card by its link, once, clear of both bars it joins where there is room for that. */
  const placeLinkCard = (card: HTMLDivElement | null): void => {
    if (card === null || card.style.left !== '' || !linkCard || !dataDate) return;
    const viewport = canvasControlRef.current?.getViewport();
    if (!viewport) return;
    const { width, height } = viewport.size;
    const rects = [linkCard.predecessor.id, linkCard.successor.id].flatMap((id) => {
      const drawn = renderActivities.find((row) => row.id === id);
      const rect = drawn ? activityRect(drawn, viewport.view, dataDate, new Map()) : null;
      return rect ? [rect] : [];
    });
    const at = placeCardClearOf(
      rects,
      { w: card.offsetWidth, h: card.offsetHeight },
      { w: width, h: height },
    );
    const origin = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
    card.style.left = `${String(origin.left + at.x)}px`;
    card.style.top = `${String(origin.top + at.y)}px`;
  };
  const [barMenu, setBarMenu] = useState<{ id: string; x: number; y: number } | null>(null);
  const closeQuickCard = (): void => {
    setQuickCardId(null);
    listboxRef.current?.focus();
  };
  /** Put the card under the visible middle of its bar, once; above it where there is no room. */
  const placeQuickCard = (card: HTMLDivElement | null): void => {
    if (card === null || card.style.left !== '') return;
    const drawn = renderActivities.find((row) => row.id === quickCardId);
    const viewport = canvasControlRef.current?.getViewport();
    const rect =
      drawn && viewport && dataDate
        ? activityRect(drawn, viewport.view, dataDate, new Map())
        : null;
    const origin = sceneOrigin(wbsBandHeightPx, gutterWidthPx);
    const { width, height } = viewport?.size ?? { width: 0, height: 0 };
    const clamp = (value: number, max: number): number => Math.max(8, Math.min(value, max - 8));
    const middle = rect ? (Math.max(rect.x, 0) + Math.min(rect.x + rect.w, width)) / 2 : 0;
    const below = rect ? rect.y + rect.h + 14 : 0;
    const fits = below + card.offsetHeight + 8 <= height;
    const top = fits || !rect ? below : rect.y - card.offsetHeight - 26;
    card.style.left = `${String(origin.left + clamp(middle - card.offsetWidth / 2, width - card.offsetWidth))}px`;
    card.style.top = `${String(origin.top + clamp(top, height - card.offsetHeight))}px`;
  };
  const selectionCtx = useMemo<SelectionBarContext | null>(
    () =>
      buildSelectionBarContext({
        canvas: selectionCanvas ?? null,
        activities,
        selectedId,
        selectionCount: selection.ids.length,
        canEditSchedule: canEdit,
        scheduleRefusal,
        canReportProgress,
        roleCannotEdit,
        canWriteNotes,
        clearPlacement,
        onOpenLogic: (a) => onOpenLogic?.(a),
        onNotes,
        onEdit: (a) => (quickApplies?.(a) ? setQuickCardId(a.id) : onEditActivity?.(a)),
        onDelete: (a) => onDeleteActivity?.(a),
        onDissolve: onDissolveSummary,
        onDuplicate: onDuplicateActivity,
        onDuplicateBand,
        onResources,
        onProgress,
        onClearVisualPlacement,
        followAll,
        onOpenEditorAt,
        definitionGate,
        onMakeMilestone,
        floatPathsOpen,
        onToggleFloatPaths,
        moveToSwimlane: swimlaneAssignment,
        ...(setCodePanel ? { setCodePanel } : {}),
      }),
    [
      swimlaneAssignment,
      setCodePanel,
      selectionCanvas,
      selectedId,
      selection.ids.length,
      activities,
      canEdit,
      scheduleRefusal,
      canReportProgress,
      roleCannotEdit,
      clearPlacement,
      onOpenLogic,
      onEditActivity,
      quickApplies,
      onDeleteActivity,
      onDissolveSummary,
      onDuplicateActivity,
      onDuplicateBand,
      onResources,
      onProgress,
      onClearVisualPlacement,
      followAll,
      onOpenEditorAt,
      definitionGate,
      onMakeMilestone,
      // The same omission as `rowTextById`'s above, found the same way and fixed in the same pass:
      // a role change that revokes note-writing, or a host that swaps its notes handler, left the
      // selection bar offering the old answer.
      canWriteNotes,
      onNotes,
      floatPathsOpen,
      onToggleFloatPaths,
    ],
  );

  // View controls (read-only or editing) — zoom preset (reflected from the canvas's coarse
  // stop-crossing callback) + layer toggles + the imperative canvas handle — now live in the
  // shared {@link useTsldCanvasUiState} above so the canvas-first toolbar can drive them (ADR-0031).

  // The non-working predicate + today marker offset, derived from the plan calendar / today. The
  // predicate is memoised (referentially stable) so it doesn't re-trigger the canvas scene effect
  // every render (ADR-0026 D3 / ui-architect note); both are null when their inputs are absent.
  const workingDayPredicate = useMemo(
    () => (calendar && dataDate ? makeWorkingDayPredicate(dataDate, calendar) : null),
    [calendar, dataDate],
  );
  const todayOffset = useMemo(
    () => (dataDate && todayIso ? daysBetween(dataDate, todayIso) : null),
    [dataDate, todayIso],
  );
  // What this diagram draws, for the guest key (`guestChrome`). Read from the panel's own scene
  // activities and the toggles the painter reads, so the key cannot describe a mark that is not there.
  const legendDrawn = useMemo(
    () =>
      guestChrome
        ? legendDrawnFor({
            activities: renderActivities,
            dependencies,
            nonWorking: viewToggles.nonWorking && workingDayPredicate !== null,
            dataDate: (viewToggles.dataDate ?? true) && dataDate !== null,
            today: viewToggles.today && todayOffset !== null,
            window: viewToggles.floatTails === true,
            overAllocation: overAllocationHighlight,
          })
        : undefined,
    [
      guestChrome,
      renderActivities,
      dependencies,
      viewToggles.nonWorking,
      viewToggles.dataDate,
      viewToggles.today,
      viewToggles.floatTails,
      workingDayPredicate,
      dataDate,
      todayOffset,
      overAllocationHighlight,
    ],
  );
  // The same per-tie slack the canvas draws as an `Nd` chip on the selected activity's links
  // (ADR-0054 §5), built from the one shared builder so the drawn number and the spoken one are the
  // same computation. Fed to the Tier-2 `Space` summary, which is the only way a non-sighted
  // planner can get it (WCAG 1.1.1). Empty (and the sentence unchanged) until the plan has dates.
  //
  // **Same builder is not enough: it must be fed the same DATES.** The chip is computed from the
  // render model, whose `drawnStart`/`drawnFinish` hold the drawn span; this was fed the API rows,
  // whose fields of the same name hold the network's — so a hand-placed successor showed a gap on
  // the canvas and was announced with none (reported 2026-09-23; `docs/TECH_DEBT.md` #372 is the
  // naming trap that made the two lines look identical).
  const linkSlack = useMemo(() => {
    if (!dataDate) return new Map<string, LinkGap>();
    const drawn = activities.map((a) => {
      const { start, finish } = barDatesFor(a, barDateSource);
      return { id: a.id, drawnStart: start, drawnFinish: finish };
    });
    // In working days on the plan calendar, the unit the canvas's gap labels print (NetPoint
    // grammar M3-T2); calendar days, said as such, when no calendar is loaded.
    return slackByDependencyId({
      dataDate,
      activities: drawn,
      dependencies,
      isWorkingDay: workingDayPredicate,
    });
  }, [dataDate, activities, dependencies, barDateSource, workingDayPredicate]);

  /**
   * The resolved keyboard cursor. Flag-off it **is** `selectedId`, expression for expression, so
   * `aria-activedescendant` and every keyboard branch below are byte-for-byte the prior surface.
   *
   * **Every single-activity command issued from this listbox acts on the CURSOR, not the primary.**
   * The two can diverge — `Ctrl/Cmd+A` moves the primary to the last row in plan order without
   * moving the cursor, and `Space` can deselect the row the cursor is on — and when they did, the
   * accessibility review over this epic's diff reproduced `aria-activedescendant` naming "Cure"
   * while `Enter` opened the logic editor for "Pour". That is WCAG 4.1.2: the exposed active
   * descendant has to identify what widget operations affect. A sighted keyboard user never saw it,
   * because the canvas paints no separate cursor ring — the ring and the Enter target agreed by
   * construction, which is what let it past a visual read.
   */
  const activeId: string | null =
    activeIdRaw && activities.some((a) => a.id === activeIdRaw) ? activeIdRaw : selectedId;

  const select = (id: string | null, modifier?: SelectModifier, quiet = false): void => {
    // Pointing at a row — by click or by arrow — moves the cursor there. Only Space, Ctrl/Cmd+A and
    // the marquee change the selection without moving it, which is exactly the distinction the
    // separate cursor exists to hold.
    setActiveIdRaw(id);
    if (modifier && id) {
      setSelection((current) => {
        const next =
          modifier === 'toggle'
            ? toggle(current, id)
            : // A span with nothing to span FROM is a plain click, not a no-op: a planner who
              // shift-clicks first has expressed a selection, and refusing it would be a dead end
              // whose only cue is that nothing happened.
              current.primaryId === null
              ? replace(id)
              : addAll(current, spanIds(current.primaryId, id));
        announceSelectionCount(next, current.ids.length);
        return next;
      });
      return;
    }
    setSelectedId(id);
    if (id) {
      // The row's OWN text, not a rebuild of part of it — so what is spoken and what is on screen
      // are the same string by construction, including the lens marks (WCAG 1.4.1 / 4.1.3).
      const rowText = rowTextById.get(id);
      if (rowText && !quiet) announce(rowText);
    }
  };

  /**
   * A selection made by a press on the canvas. When the press is about to hand the keyboard to the
   * list (ADR-0218 D1), the list's own focus announcement speaks the active option and its
   * description, so the polite row text would be a second telling of the same row (the accessibility
   * review of D1). Where no focus move follows — the Add tool, an open create popover, focus held by
   * a field or a dialog, the list already focused — nothing else speaks, so the announcement stays.
   *
   * **A press on the bar that is already the whole selection says nothing.** The list holds focus by
   * then, so the rule above would speak the row again — which is exactly what the second click of a
   * double-click did, ahead of the editor it opens (the M3 review). Nothing changed, so nothing is said.
   */
  const selectFromPointer = (id: string | null, modifier?: SelectModifier): void => {
    const focusWillSpeak =
      mode !== 'add-activity' && pendingCreate === null && listMayTakeFocusFromPointer();
    const unchanged =
      !modifier && id !== null && selection.ids.length === 1 && selection.ids[0] === id;
    select(id, modifier, focusWillSpeak || unchanged);
  };

  /**
   * A double-click on a bar (ADR-0218 D4): open the editor where the reader can work, or say why not.
   * The first click has already made this bar the selection, so the object bar's context IS this bar's;
   * if it is not (the selection moved or went plural in between) there is nothing to open. The routing
   * is `doubleClickRoute`'s, over the same gates the Edit and Progress buttons use.
   */
  const activateBar = (id: string): void => {
    if (selectionCtx === null || selectedId !== id) return;
    const route = doubleClickRoute(selectionCtx);
    const target = activities.find((a) => a.id === id);
    if (route.kind === 'edit') selectionCtx.onEdit();
    else if (route.kind === 'progress') {
      if (target && quickApplies?.(target)) setQuickCardId(id);
      else selectionCtx.onProgress();
    } else announce(route.reason);
  };

  /**
   * A committed marquee sweep, already resolved to ids by the canvas.
   *
   * ONE announcement, on COMMIT — never per frame. A marquee moves ~60 times a second and a polite
   * live region cannot keep up with that, so a per-frame count would be noise where a single count
   * is information.
   */
  const selectRegion = (ids: readonly string[], additive: boolean): void => {
    setSelection((current) => {
      const next = additive ? addAll(current, ids) : replaceAll(ids);
      announceSelectionCount(next, current.ids.length);
      return next;
    });
  };

  /**
   * The ids between two activities in the plan's own order — what Shift+click extends over.
   *
   * Deliberately the **row order**, not the geometric one: the parallel listbox, the activities
   * table and the Gantt all walk the plan in this order, so a span means the same run of work
   * wherever a planner builds it. A span defined by screen position would change with the zoom.
   */
  const spanIds = (fromId: string, toId: string): string[] => {
    const order = activities.map((a) => a.id);
    const from = order.indexOf(fromId);
    const to = order.indexOf(toId);
    if (from < 0 || to < 0) return [toId];
    const [lo, hi] = from <= to ? [from, to] : [to, from];
    return order.slice(lo, hi + 1);
  };

  /**
   * One utterance for a plural selection — the count, not a list nobody can hold in their head.
   *
   * On the transition INTO plural it adds the move hint, so a screen-reader user learns once that
   * the arrow chord moves the whole set (WCAG 4.1.3); repeated on every Space toggle it would drown
   * the count it follows. Only when the caller can write: otherwise the sentence would describe a
   * capability they do not have, which is why the hint could not be spoken until the keyboard route
   * existed (`docs/TECH_DEBT.md` #116 item 2).
   */
  const announceSelectionCount = (next: CanvasSelection, previousCount: number): void => {
    if (next.ids.length === 0) {
      announce('Selection cleared.');
      return;
    }
    if (next.ids.length === 1) {
      const only = next.ids[0];
      const rowText = only ? rowTextById.get(only) : undefined;
      announce(rowText ?? '1 activity selected.');
      return;
    }
    const count = `${String(next.ids.length)} activities selected.`;
    announce(
      previousCount < 2 && canMovePlural ? `${count} ${pluralMoveHint(next.ids.length)}` : count,
    );
  };

  const describeBar = (id: string): BarTipContent | null => {
    const activity = activities.find((a) => a.id === id);
    return activity ? barTipFor(activity, barDateSource) : null;
  };
  const announceOverview = (rows: number | null): void =>
    announce(
      rows === null
        ? 'Rows back at reading size.'
        : `Showing all ${String(rows)} rows. Press Fit again for the dates only.`,
    );

  const selectEvery = (): void => {
    const next = replaceAll(activities.map((a) => a.id));
    setSelection(next);
    announceSelectionCount(next, selection.ids.length);
  };
  const selectEveryRef = useRef(selectEvery);
  useEffect(() => {
    selectEveryRef.current = selectEvery;
  });
  /**
   * **Ctrl/Cmd+A from the toolbar.** The list answers it while it has focus; pressing Select, or any other
   * command, leaves focus on that button, and the browser then highlighted the page's words instead. Heard
   * from the plan's own toolbars and from nowhere at all, never from a field, a table or a dialog.
   */
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== 'a' || event.defaultPrevented) return;
      const active = document.activeElement;
      const onToolbar = active?.closest('[role="toolbar"]') != null;
      if (!onToolbar && active !== document.body && active !== null) return;
      if (isTextEntryTarget(active) || document.querySelector('dialog[open]')) return;
      event.preventDefault();
      // Focus first: with nothing selected, arriving in the list selects its first bar.
      listboxRef.current?.focus({ preventScroll: true });
      selectEveryRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // **The hint, spoken when the capability arrives** (TECH_DEBT #529). A selection made without the
  // pen is announced as a bare count, and the move hint is only ever appended on the transition
  // INTO plural; so a screen-reader user who then takes the pen would learn that the arrow chord
  // moves the set only by reading the bar. This fires on `canMovePlural` turning true while the
  // selection is already plural, and on nothing else: entering plural with the capability already
  // held is `announceSelectionCount`'s, so the hint is never said twice for one selection. The ref
  // is seeded with the capability the panel mounted with, so the first run is never a transition.
  // A true -> false -> true toggle (the pen lost and retaken) re-speaks the hint by design: the
  // capability really did arrive again.
  const selectedCount = selection.ids.length;
  const couldMovePluralRef = useRef(canMovePlural);
  useEffect(() => {
    const couldBefore = couldMovePluralRef.current;
    couldMovePluralRef.current = canMovePlural;
    if (canMovePlural && !couldBefore && selectedCount > 1) {
      announce(pluralMoveHint(selectedCount));
    }
  }, [canMovePlural, selectedCount, announce]);

  // Keep the focused activity's list position, so if it's deleted elsewhere (arriving via a
  // refetch) we can move the ring to the nearest survivor rather than stranding keyboard focus.
  const selectedIndexRef = useRef(0);
  useEffect(() => {
    if (selectedId === null) return;
    const idx = activities.findIndex((a) => a.id === selectedId);
    if (idx >= 0) {
      selectedIndexRef.current = idx;
      return;
    }
    // The selected bar vanished — reconcile selection to the nearest remaining activity.
    const next = activities[Math.min(selectedIndexRef.current, activities.length - 1)];
    setSelectedId(next ? next.id : null);
    announce('Activity removed.');
  }, [activities, selectedId, announce, setSelectedId]);

  // Report the selection to the host on every transition (toolbar quick-wins F0), so the main toolbar's
  // selection-aware items track it. One effect covers all paths — select / chain-nav / focus and the
  // delete-reconcile above — rather than threading the callback through each `setSelectedId` site. The
  // host's callback is a stable `useCallback`, so this fires only on a real selection change; an absent
  // callback is a no-op (unchanged behaviour for the flag-off / legacy hosts).
  useEffect(() => {
    onSelectionChange?.(selectedId);
  }, [selectedId, onSelectionChange]);

  // The plural sibling (M3). Keyed on `selection.ids`, which is a new array identity on every
  // selection transition — including one that leaves the SET unchanged — so the host's setter must
  // tolerate being called with an equal list. It does: the workspace stores it in state whose
  // consumers are a keydown handler and nothing that renders, so a redundant set costs one render
  // of a hook with no visual output rather than a loop.
  useEffect(() => {
    onPluralSelectionChange?.(selection.ids);
  }, [selection.ids, onPluralSelectionChange]);

  /**
   * **The one place an edit is recorded for the settle announcement.**
   *
   * The settle announcer needs a note ("this planner edited that activity") to have something to
   * compare the recalculated dates against; without one it returns early and says nothing. That note
   * used to be taken inside the pointer-gesture handler (`onIntent`), which the keyboard nudges do
   * not go through — they commit through their own coalescing hooks — so `Alt`+arrow and
   * `Shift`+arrow wrote to the API and then settled in permanent silence, while the identical mouse
   * edit got both sentences (WCAG 4.1.3).
   *
   * Both routes do share exactly one seam: the host's `onReposition` / `onResize` callbacks. Noting
   * there covers every present and future caller by construction, rather than leaving three call
   * sites to be kept in step — which is the failure mode this fix exists to remove, not to repeat.
   *
   * The lane-only rule is preserved and is now *derivable* rather than restated: a write that
   * carries no `startDay` changed only layout, recalculates nothing, and must not leave an open note
   * for some unrelated recalculation to consume and narrate as this planner's doing.
   */
  const { noteEdit } = recalcOutcome;
  const notedReposition = useMemo(
    () =>
      onReposition
        ? (input: TsldRepositionInput): Promise<TsldRepositionOutcome> => {
            if (input.startDay !== undefined) noteEdit(input.activityId);
            return onReposition(input);
          }
        : undefined,
    [onReposition, noteEdit],
  );
  /*
   * **Everything that differs while swimlanes are drawn** lives in `useSwimlaneEditing`: the activity
   * list in display lanes (`laneActivities`, for geometry and wording only — a write never takes a
   * lane from it, SC-1), the reposition and plural-move wrappers that turn a display lane into a lane
   * inside a swimlane, and the boundaries the drag and the nudges stop at. With no swimlanes each is
   * the identity or absent and this panel is what it was (SC-3).
   */
  const swimlaneEditing = useSwimlaneEditing({
    activities,
    diagramSource,
    swimlanes,
    barDateSource,
    dataDate,
    reposition: notedReposition,
    bulkMoveMany: bulk?.moveMany,
  });
  const { laneActivities, laneRange, moveMany } = swimlaneEditing;
  // A resize always changes a duration, so it always recalculates — note it unconditionally.
  const notedResize = useMemo(
    () =>
      onResize
        ? (input: TsldResizeInput): Promise<TsldResizeOutcome> => {
            noteEdit(input.activityId);
            return onResize(input);
          }
        : undefined,
    [onResize, noteEdit],
  );

  // Coalesced keyboard nudge (M5 5.2) — a held Alt+arrow becomes one net write per burst, read at
  // the live version, serialized, flushed on unmount, and race-free vs. an in-flight pointer drag.
  // The full state machine + its correctness reasoning live in the hook (unit-tested there).
  const pointerRepositionBusyRef = useRef(false);
  // Each keyboard nudge's "I have a write pending or in flight", held in a ref and set in the same
  // tick as the press. They are read by the OTHER hook's busy predicate, so neither direction goes
  // through render state (the ghost's `pendingReposition`, refreshed only after a render) — a
  // single-bar press and a plural press in one tick could otherwise both pass the check.
  const pluralNudgeBusyRef = useRef(false);
  const singleNudgeBusyRef = useRef(false);
  const nudge = useCoalescedNudge({
    barDateSource,
    onReposition: swimlaneEditing.repositionByKeyboard,
    activities: laneActivities,
    // The top lane is the top of the bar's own swimlane, and the sentence names it (C9).
    topLane: swimlaneEditing.topLane,
    dataDate,
    // The single hook sets a ghost when it accepts a press and clears it when its write settles,
    // which is exactly its busy window, so the ref tracks the ghost without editing that hook.
    setGhost: (ghost) => {
      singleNudgeBusyRef.current = ghost !== null;
      setPendingReposition(ghost);
    },
    // A nudge conflict is a stale-version reject (refreshable); null clears the banner.
    setConflict: (message, refreshable) =>
      message === null ? clearConflict() : showConflict(message, refreshable),
    announce,
    // The hook asks this once per press and drops the press when it is true, so say so here: a key
    // that does nothing and says nothing reads as a broken key.
    isPointerBusy: () => {
      const busy = pointerRepositionBusyRef.current || pluralNudgeBusyRef.current;
      if (busy) announce(STILL_SAVING_NOTE);
      return busy;
    },
  });
  // Coalesced keyboard nudge of the plural selection (`docs/TECH_DEBT.md` #116 item 1) — one write
  // per burst through the same `moveMany` seam the plural drag uses. A sibling of the hook above,
  // not a mode of it; the two see each other through the busy refs so they never write at once.
  const pluralNudge = useCoalescedPluralNudge({
    barDateSource,
    moveMany,
    activities: laneActivities,
    laneFloor: swimlaneEditing.laneFloor,
    topLaneReason: swimlaneEditing.topLaneReason,
    dataDate,
    setGhost: setPendingReposition,
    setConflict: (message, refreshable) =>
      message === null ? clearConflict() : showConflict(message, refreshable),
    announce,
    isOtherWriteBusy: () => pointerRepositionBusyRef.current || singleNudgeBusyRef.current,
    busyRef: pluralNudgeBusyRef,
  });
  // Coalesced duration nudge (ADR-0052 M2, WCAG 2.5.7) — the `Shift+←/→` keyboard equivalent of
  // the finish-edge resize drag, sharing the pointer-busy gate + ghost + banner seams with the
  // reposition nudge above. Inert unless the direct-manipulation flag armed the keyboard branch.
  const durationNudge = useCoalescedDurationNudge({
    barDateSource,
    onResize: notedResize,
    activities: laneActivities,
    dataDate,
    setGhost: setPendingReposition,
    setConflict: (message) => (message === null ? clearConflict() : showConflict(message)),
    announce,
    isPointerBusy: () => pointerRepositionBusyRef.current,
  });

  // **The listbox's order is its rendered order** (swimlanes M2-T10, C9): with swimlanes drawn the
  // options sit in a `role="group"` per swimlane, so ArrowDown must walk them group after group or the
  // cursor would jump across the groups a screen-reader user has just been told about. With none
  // drawn this is `activities` itself.
  const listGroups = useMemo(
    () => groupListboxRows(activities, swimlaneScene ? swimlanes : null),
    [activities, swimlaneScene, swimlanes],
  );
  const listOrder = useMemo(() => listboxOrder(listGroups), [listGroups]);
  const renderOption = (a: ActivitySummary): React.ReactElement => (
    // Every canvas mark this row mirrors — the dim reasons, the over-allocation flag, the
    // WBS group and the baseline ghost — is composed in `rowTextById`, which `select()`
    // also announces, so the two can never again say different things (WCAG 1.4.1).
    //
    // A marked row stays fully selectable/navigable (dim-not-hide) — so NO `aria-disabled`,
    // which would wrongly signal an inoperable option (a11y review).
    <li
      key={a.id}
      id={optionId(a.id)}
      role="option"
      // Flag-on this reflects the SET, not the cursor: `aria-selected` is what a
      // screen-reader user hears as "selected", and pointing it at the active option
      // would report exactly one member of a selection of twelve.
      aria-selected={isSelected(selection, a.id)}
    >
      {rowTextById.get(a.id)}
    </li>
  );
  const onListKeyDown = (event: React.KeyboardEvent): void => {
    if (activities.length === 0) return;
    // LOE endpoint-pick keyboard path (Stage D) — the parallel-DOM equivalent of the pointer two-pick,
    // so the tool is fully keyboard-operable (WCAG 2.1.1). In the LOE tool, Enter picks the FOCUSED
    // activity: first as the start driver (prompt for the finish), then — on a DIFFERENT activity — it
    // commits the span. Re-picking the same activity is rejected + re-prompted (spec §Edge cases).
    // Escape (the canvas window listener) disarms the whole tool. Takes precedence over the Enter →
    // open-logic path below while the tool is armed.
    if (editingEnabled && mode === 'loe' && onLoeSpan && event.key === 'Enter') {
      event.preventDefault();
      const current = activities.find((a) => a.id === activeId);
      if (!current) return;
      if (loeStartId === null) {
        setLoeStartId(current.id);
        announce(
          `Picked “${current.name}” as the level-of-effort start driver. Now pick the finish driver.`,
        );
        return;
      }
      if (current.id === loeStartId) {
        announce('That’s the start driver — pick a different activity as the finish driver.');
        return;
      }
      nameLoeSpan(loeStartId, current.id, KEYBOARD_CREATE_ANCHOR);
      return;
    }
    /**
     * **Keyboard parity for the two-click Link tool** (ADR-0064 T6). With the tool armed, Enter on
     * the focused activity picks the predecessor; Enter on a *different* one commits the link with
     * the armed FS/SS/FF type — the exact sequence the pointer performs.
     *
     * Without this the Link tool was pointer-only: a keyboard user could reach the Logic dialog
     * (the branch below) and create the same link there, so the *capability* existed, but the tool
     * on the toolbar did nothing for them. Gated on `mode === 'link'`, so Enter outside the tool
     * still opens the Logic tab exactly as it did — tested both ways.
     */
    if (editingEnabled && mode === 'link' && onLink && event.key === 'Enter') {
      event.preventDefault();
      const current = activities.find((a) => a.id === activeId);
      if (!current) return;
      if (linkPickedId === null) {
        setLinkPickedId(current.id);
        announce(
          modeStatementText({ kind: 'linkPicking', linkType, predecessorName: current.name }),
        );
        return;
      }
      if (current.id === linkPickedId) {
        announce('That’s the predecessor — pick a different activity as the successor.');
        return;
      }
      const predecessorId = linkPickedId;
      setLinkPickedId(null);
      // The anchor positions the create popover, which a `link` intent never opens; the LOE
      // keyboard path passes nothing for the same reason. Zero is the honest "no pointer here".
      onIntent(
        { kind: 'link', predecessorId, successorId: current.id, type: linkType },
        { x: 0, y: 0 },
      );
      return;
    }
    // Enter on the focused activity opens its logic (dependency) editor — the keyboard path for
    // creating links, so link-draw introduces no pointer-only capability (WCAG 2.1.1).
    if (event.key === 'Enter' && onOpenLogic) {
      const current = activities.find((a) => a.id === activeId);
      if (current) {
        event.preventDefault();
        onOpenLogic(current);
      }
      return;
    }
    /**
     * **Delete / Backspace — delete the selection, after the question the Delete button asks**
     * (ADR-0218 D3). One activity opens the host's single confirmation; two or more open the plural
     * one, each through the very path its button uses, so the dialog, the focus return and the undo
     * are the button's. Refused ALOUD with the button's own reason rather than silently (ADR-0204).
     *
     * On the listbox, not the root, for Ctrl+A's reason: this handler runs only when the list has
     * focus, so a Backspace typed into the search box or a field is structurally the field's. The
     * armed tool does not matter (the bar stays on screen and its button works); a held key repeats
     * into the modal, not the plan. A modified press (Ctrl+Backspace and the like) is not ours.
     */
    if (
      (event.key === 'Delete' || event.key === 'Backspace') &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !event.shiftKey
    ) {
      // Nothing wired to answer it (a host without the object actions, or two selected with no bulk
      // operations): there is no button to mirror and no sentence the product has for it, so the key
      // is left unclaimed rather than swallowed to no effect.
      const count = selection.ids.length;
      const answerable = count === 0 || (count === 1 ? selectionCtx !== null : bulk !== undefined);
      if (!answerable) return;
      event.preventDefault();
      // A held key repeats: the first press opened the modal or said the refusal, and a repeat must
      // not re-announce it on every tick (the modal takes the repeats once open).
      if (event.repeat) return;
      if (count === 0) {
        announce('Nothing is selected to delete.');
      } else if (selectionCtx !== null && count === 1) {
        const refusal = deleteRefusal(selectionCtx);
        if (refusal !== null) announce(refusal);
        else selectionCtx.onDelete();
      } else if (bulk) {
        if (!bulk.gate.writable) announce(bulk.gate.reason ?? 'You can’t delete these right now.');
        else {
          setBulkError(null);
          setConfirmBulkDelete(true);
        }
      }
      return;
    }
    // ? opens the keyboard-shortcuts help (discoverability, read — no flag).
    if (event.key === '?') {
      event.preventDefault();
      setShowHelp(true);
      return;
    }
    // [ / ] — driving-first chain navigation to the predecessor / successor (read — no flag).
    // Selection follows (the canvas reveals + rings it); the announcement names the tie + driving,
    // so driving/logic context is delivered exactly when a planner traces the path (M5 §2/§3).
    if (event.key === '[' || event.key === ']') {
      event.preventDefault();
      const current = activities.find((a) => a.id === activeId);
      if (!current) return;
      const dir = event.key === '[' ? 'pred' : 'succ';
      const neighbour = chainNeighbour(
        current.id,
        dependencies,
        dir,
        viewToggles.activityCodes ?? false,
      );
      // `select`, not `setSelectedId`: this is a NAVIGATION command, so the keyboard cursor has to
      // follow the selection. Setting only the selection left `aria-activedescendant` on the row
      // the planner walked away from — and made a second press re-read the same neighbour, because
      // the walk starts from the cursor. Same root cause as the WCAG 4.1.2 finding above.
      if (neighbour) select(neighbour.id);
      announce(announceChainStep(dir, neighbour));
      return;
    }
    /**
     * **Space** — Tier-2 "tell me more" flag-off; flag-on it **toggles** the focused row in the
     * selection and the logic summary moves to `i` (CQ-1, answered "Space toggles").
     *
     * Space is the APG binding for toggling an option in a multi-selectable listbox, and a planner
     * arriving from any other list will press it. The rebinding is recorded in
     * `docs/DECISIONS.md`, listed in the shortcuts sheet, and pinned in both directions by tests —
     * because the cost of getting this wrong is silent: the old binding still "works", it just
     * says something instead of doing what the planner meant.
     *
     * The cursor does **not** move: that is the whole reason `activeIdRaw` exists.
     */
    if (event.key === ' ') {
      event.preventDefault();
      if (activeId) {
        // Computed from the render's own `selection` and announced beside the write, rather than
        // announcing inside the updater: a `setState` updater must be pure, and React may invoke
        // it more than once. `select()` uses the updater form because the canvas can call it from
        // a stale closure; a key handler is re-created every render and has no such problem.
        const next = toggle(selection, activeId);
        setSelection(next);
        announceSelectionCount(next, selection.ids.length);
      }
      return;
    }
    // `i` — the logic summary Space used to give. Verified free against the current keymap before
    // it was taken (`Enter`, `?`, `[`, `]`, `Space`, `n`, `Alt+*`, `Shift+←/→`, arrows, Home/End).
    if (event.key === 'i' || event.key === 'I') {
      event.preventDefault();
      const current = activities.find((a) => a.id === activeId);
      if (current) announce(summarizeLogic(current.id, dependencies, linkSlack));
      return;
    }
    /**
     * **Ctrl/Cmd+A** — select every activity in the plan.
     *
     * Handled on the listbox rather than on `window`, which is what keeps it from swallowing the
     * browser's select-all in a text context: this handler only runs when the listbox itself has
     * focus, so the guard is structural rather than a `target.closest('input')` test that has to be
     * kept in step (the ADR-0079 Escape guard exists precisely because a `window` listener cannot
     * make that promise).
     */
    if ((event.ctrlKey || event.metaKey) && event.key === 'a') {
      event.preventDefault();
      selectEvery();
      return;
    }
    /**
     * **Escape — the last rung of the ladder** (M3-T2).
     *
     * The order is tool → open pick → selection, and it is enforced by guards here rather than by
     * hoping the two listeners fire in a helpful order: the canvas's `window` handler owns the
     * first two rungs (ADR-0064), and both handlers see the same keystroke. Clearing the selection
     * unconditionally would take a planner's tool *and* their selection with one press — the
     * ADR-0064 defect class, arriving through a door that decision did not have.
     */
    if (
      event.key === 'Escape' &&
      mode === 'select' &&
      linkPickedId === null &&
      selection.ids.length > 0
    ) {
      event.preventDefault();
      setSelection(EMPTY_SELECTION);
      announceSelectionCount(EMPTY_SELECTION, selection.ids.length);
      return;
    }
    // Shift+←/→ nudges the focused activity's DURATION one day (ADR-0052 M2) — the keyboard
    // equivalent of the finish-edge resize drag (WCAG 2.5.7), coalesced like the Alt+arrow moves.
    // Same eligibility as the pointer path: the flag, a wired handler, editing, and a bar whose
    // duration is a real user input (milestones / LOE / WBS summaries no-op).
    if (
      editingEnabled &&
      onResize &&
      event.shiftKey &&
      !event.altKey &&
      (event.key === 'ArrowLeft' || event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      const current = activities.find((a) => a.id === activeId);
      if (!current || !isResizeEligibleType(current.type)) return;
      durationNudge(current, event.key === 'ArrowRight' ? 1 : -1);
      return;
    }
    // Alt+arrows nudge the focused activity — or the whole plural selection, below — vertical = lane
    // (no recalc), horizontal = start day (a hand-placed `visualStart`, recalcs). The keyboard
    // equivalent of a free-2D drag, coalesced so a held key is one net write (WCAG 2.1.1; no
    // pointer-only capability). Behind the edit flag.
    if (
      editingEnabled &&
      onReposition &&
      event.altKey &&
      (event.key === 'ArrowUp' ||
        event.key === 'ArrowDown' ||
        event.key === 'ArrowLeft' ||
        event.key === 'ArrowRight')
    ) {
      event.preventDefault();
      const current = laneActivities.find((a) => a.id === activeId);
      if (!current) return;
      const axis = event.key === 'ArrowUp' || event.key === 'ArrowDown' ? 'lane' : 'time';
      const delta = event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
      // The cursor decides, as the grab does for the drag: the whole selection moves only when it
      // holds more than one activity AND includes the cursor row. A cursor outside the set moves
      // that one bar, as it always has.
      if (bulk?.moveMany && selection.ids.length > 1 && selection.ids.includes(current.id)) {
        pluralNudge(selection.ids, current, axis, delta);
      } else {
        nudge(current, axis, delta);
      }
      return;
    }
    // n opens the create-activity popover pre-filled from the focused activity's lane + start —
    // in-canvas keyboard parity for create (the activities-table dialog is the 2.1.1 alternative).
    if (editingEnabled && (event.key === 'n' || event.key === 'N')) {
      event.preventDefault();
      const current = laneActivities.find((a) => a.id === activeId);
      const startDay =
        current && dataDate ? (drawnDaySpan(current, barDateSource, dataDate)?.startDay ?? 0) : 0;
      clearConflict();
      createReturnFocusRef.current = listboxRef.current; // return focus to the list, not the toolbar
      setPendingCreate({
        type: createType ?? 'TASK',
        startDay,
        endDay: startDay,
        laneIndex: current ? current.laneIndex : 0,
        anchor: KEYBOARD_CREATE_ANCHOR,
        saving: false,
        error: null,
      });
      return;
    }
    const index = listOrder.findIndex((a) => a.id === activeId);
    let next = index;
    if (event.key === 'ArrowDown') next = Math.min(listOrder.length - 1, index + 1);
    else if (event.key === 'ArrowUp') next = Math.max(0, index < 0 ? 0 : index - 1);
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = listOrder.length - 1;
    else return;
    event.preventDefault();
    const target = listOrder[next];
    if (!target) return;
    /**
     * **Shift+↑/↓ extends the selection** by one row, the APG contiguous-select binding.
     *
     * Vertical only, and that is a constraint rather than a scoping choice: `Shift+←/→` is already
     * the ADR-0052 duration nudge, and this listbox navigates vertically, so the horizontal chord
     * is both taken and meaningless here. Taking it would have silently removed a shipped edit
     * accelerator to add a navigation one nobody asked for.
     */
    if (event.shiftKey && !event.altKey) {
      setActiveIdRaw(target.id);
      const grown = addAll(selection, [target.id]);
      setSelection(grown);
      announceSelectionCount(grown, selection.ids.length);
      return;
    }
    select(target.id);
  };

  const closeCreate = (): void => {
    setPendingCreate(null);
    // Return focus to wherever create was invoked from (the listbox for `n`, else the tool).
    (createReturnFocusRef.current ?? addActivityRef.current)?.focus();
    createReturnFocusRef.current = null;
  };

  // Auto-arrange (M4 4.3): pack the drawn (dated) activities into the fewest non-overlapping lanes.
  // The rule lives in `model/arrange-lanes` — pure, and testable without driving the `View ▾` menu
  // to reach the band toggle its answer depends on. (Returns [] when the plan isn't schedulable —
  // a dead case here, since the toolbar only renders when editing is enabled, which already
  // requires a data date.)
  //
  // `diagramSource.sceneActivities` is what the canvas paints, and it is what gets packed into the low
  // lanes: the summaries the band draws are appended above it rather than threaded through it
  // (`docs/TECH_DEBT.md` #364). Band off, that field is `activities` by identity, so this is the
  // pre-#364 pack unchanged.
  // This is Re-layout's SEED (NetPoint-layout M5): the dialog's search starts from it and improves
  // it, so it is no longer what the confirm writes on its own.
  const computeArrangeChanges = (): { id: string; laneIndex: number }[] => arrangePack;

  // Toolbar click, and the dock offer's button: open the dialog and let the worker work out what
  // each option would do (NetPoint-layout M5). There is no early "nothing to move" return any more,
  // because Tidy can improve a diagram the pack would leave alone, and only the search can say so.
  const openAutoArrange = (): void => {
    if (!onAutoArrange || dataDate === null) return;
    // The dialog returns focus to the DIAGRAM on confirm, cancel and close, from either entry point
    // (ADR-0149 D8, NetPoint-layout M5): a native `<dialog>` restores focus to whatever held it when
    // `showModal()` ran, so the listbox takes it first. After arranging, the next thing a planner
    // does is on the diagram, and from the toolbar the old restore target was the Arrange button.
    listboxRef.current?.focus();
    setArrangeError(null);
    // While swimlanes are drawn the search works in lanes inside each swimlane and keeps every bar in
    // its own (feature-spec §4.5); `renderActivities` carry display lanes, so they are swapped here.
    const inSwimlanes = swimlaneEditing.arrangeScene();
    setArrangeInput({
      activities: inSwimlanes
        ? inSwimlaneLanes(renderActivities, inSwimlanes.lanes)
        : renderActivities,
      edges: renderEdges,
      dataDate,
      isWorkingDay: workingDayPredicate,
      packChanges: inSwimlanes ? [] : computeArrangeChanges(),
      textToggles: viewToggles,
      ...(inSwimlanes ? { swimlanes: inSwimlanes.partition } : {}),
    });
    setArrangeRun((n) => n + 1);
  };

  const closeAutoArrange = (): void => {
    setArrangeInput(null);
    setArrangeError(null);
  };

  // Confirm: persist exactly the moves the dialog showed (the route owns the batch write, which is
  // one `autoArrangeCommand` and therefore one undo step).
  const runAutoArrange = (choice: ArrangeChoice, outcome: ArrangeOutcome): void => {
    if (!onAutoArrange || outcome.changes.length === 0) return;
    clearConflict();
    // The search's lanes are lanes inside swimlanes, so they are written as such and never as a
    // `laneIndex` (SC-1); the placements are built against the swimlanes as drawn now.
    const swimlaneLanes = swimlaneEditing.arrangePlacements?.(
      new Map(outcome.changes.map((c) => [c.id, c.laneIndex])),
    );
    // The diagram changed under the open dialog and the answer is already what is drawn: say so
    // rather than closing as if something had been written.
    if (swimlaneLanes?.length === 0) {
      setArrangeError('Nothing would move.');
      return;
    }
    setArranging(true);
    void (
      swimlaneLanes ? onAutoArrange(outcome.changes, swimlaneLanes) : onAutoArrange(outcome.changes)
    )
      .then((result) => {
        setArranging(false);
        setArrangeInput(null);
        if (result.conflict) showConflict(result.conflict);
        if (result.applied) {
          const n = outcome.changes.length;
          announce(`${ARRANGED[choice]}; ${n} ${n === 1 ? 'activity' : 'activities'} moved.`);
        }
      })
      .catch((err: unknown) => {
        setArranging(false);
        setArrangeError(err instanceof Error ? err.message : 'Couldn’t arrange the rows.');
      });
  };

  // When chromeless, the workspace toolbar triggers auto-arrange by bumping `autoArrangeSignal`
  // (the on-canvas TsldToolbar button is gone). Open the same confirm flow on each bump; the ref
  // skips the initial value so a fresh mount never auto-opens (ADR-0031).
  const arrangeSignalSeen = useRef(autoArrangeSignal);
  useEffect(() => {
    if (autoArrangeSignal === arrangeSignalSeen.current) return;
    arrangeSignalSeen.current = autoArrangeSignal;
    openAutoArrange();
    // openAutoArrange reads current activities at call time; re-run only on a new signal.
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads live at call time (see above)
  }, [autoArrangeSignal]);

  // Compose the LOE span from the two picked drivers (Stage D) — shared by the pointer commit (a
  // `loeSpan` intent) and the keyboard commit (the second listbox Enter). Clears the pick, then hands
  // off to the route's `onLoeSpan` (which owns the create + SS/FF + one-undo + rollback + recalc);
  // announces only when the span actually landed, mirroring the link path's outcome handling.
  //
  // The name is asked for first, as it is for everything else drawn here. It used to be made unasked as
  // "Level of effort", and a planner who typed a name out of habit was working the list's shortcut keys:
  // the `n` in "management" started a new task (app review area 3, finding 12).
  const nameLoeSpan = (startDriverId: string, finishDriverId: string, anchor: Point): void => {
    if (!onLoeSpan) return;
    clearConflict();
    setLoeStartId(null);
    setPendingSpan({ startDriverId, finishDriverId, anchor, saving: false, error: null });
  };
  const closeSpan = (): void => {
    setPendingSpan(null);
    listboxRef.current?.focus({ preventScroll: true });
  };
  const runLoeSpan = (name: string): void => {
    if (!onLoeSpan || pendingSpan === null) return;
    const { startDriverId, finishDriverId } = pendingSpan;
    setPendingSpan({ ...pendingSpan, saving: true, error: null });
    const start = activities.find((a) => a.id === startDriverId);
    const finish = activities.find((a) => a.id === finishDriverId);
    void onLoeSpan({ startDriverId, finishDriverId, name })
      .then((outcome) => {
        closeSpan();
        if (outcome.conflict) showConflict(outcome.conflict);
        if (outcome.applied) {
          announce(
            `Added “${name}”, a level-of-effort span from “${start?.name ?? 'activity'}” to “${finish?.name ?? 'activity'}”.`,
          );
          // Disarm the tool after a successful compose (spec §2/§workflow AC; WCAG 4.1.3 — a sticky
          // armed state reads as ambiguous to AT after the success announcement). This intentionally
          // diverges from the Link tool's sticky-after-commit behaviour — the LOE spec wants a disarm.
          // Flag the disarm as commit-driven so the mode effect doesn't ALSO announce "cancelled" over
          // the success message (B2 sequencing). A conflict/rollback keeps the tool armed for a retry.
          loeCommitDisarmRef.current = true;
          setMode('select');
        }
      })
      .catch((err: unknown) => {
        const message =
          err instanceof Error ? err.message : 'Couldn’t add the level-of-effort span.';
        setPendingSpan((span) => (span ? { ...span, saving: false, error: message } : span));
      });
  };

  // The LOE tool's per-pick feedback from the canvas (Stage D) — announce the prompt + keep the
  // parallel `loeStartId` in step with the pointer pick, so the keyboard and pointer flows agree.
  const handleLoeSpanStep = (step: LoeSpanStep): void => {
    if (pendingSpan) return;
    if (step.kind === 'start') {
      setLoeStartId(step.startId);
      const picked = activities.find((a) => a.id === step.startId);
      announce(
        `Picked “${picked?.name ?? 'activity'}” as the level-of-effort start driver. Now pick the finish driver.`,
      );
    } else if (step.kind === 'reprompt') {
      announce('That’s the start driver — pick a different activity as the finish driver.');
    } else {
      setLoeStartId(null);
      announce('Level-of-effort pick cancelled. Pick the start driver.');
    }
  };

  /**
   * The Link tool's per-pick feedback from the **canvas**, the exact sibling of
   * `handleLoeSpanStep` above — and for the same reason: the canvas is `aria-hidden` (ADR-0026 D7),
   * so a pick made with the pointer is otherwise a silent state change.
   *
   * This was `setLinkPickedId` passed raw, which meant the keyboard path announced its picks (it
   * calls `announce` inline) and the pointer path announced nothing. Worse, the two **drop** routes
   * — the first Escape, and the ADR-0064 T7 recalculation-cap drop — also came through here, and
   * the cap drop happens with **no user gesture at all**. A screen-reader user mid-pick was given
   * no notice their pick had gone, so their next Enter was read as a fresh predecessor rather than
   * the successor they intended: a wrong link, silently. (WCAG 4.1.3; found by the ADR-0064
   * enablement accessibility review.)
   */
  const handleLinkPickStep = (predecessorId: string | null): void => {
    setLinkPickedId(predecessorId);
    if (predecessorId === null) {
      // Only worth saying if something was actually open — this also fires on the seeding echo.
      if (linkPickedId !== null) announce('Link pick dropped. Pick the predecessor again.');
      return;
    }
    // A new pick is a new try: the last refusal would otherwise stand over it.
    clearConflict();
    const picked = activities.find((a) => a.id === predecessorId);
    announce(
      modeStatementText({
        kind: 'linkPicking',
        linkType,
        predecessorName: picked?.name ?? 'the picked activity',
      }),
    );
  };

  /**
   * A bar that was dragged is the bar being worked on. Until this, the buttons went on acting on whatever
   * was selected before it, Delete included (app review area 3, finding 2). Quiet, because the move has a
   * sentence of its own; and a bar that is already one of a set leaves the set alone.
   */
  const selectDragged = (id: string): void => {
    if (!selection.ids.includes(id)) select(id, undefined, true);
  };

  const onIntent = (intent: EditIntent, anchor: Point): void => {
    // Ignore a new gesture while a create popover or a reposition is already in flight.
    if (pendingCreate || pendingSpan || pendingReposition) return;
    if (intent.kind === 'create') {
      clearConflict();
      setPendingCreate({ ...intent, anchor, saving: false, error: null });
      return;
    }
    if (intent.kind === 'reposition') {
      // In display lanes while swimlanes are drawn, because the intent is: see `laneActivities`.
      const activity = laneActivities.find((a) => a.id === intent.activityId);
      if (!activity || !notedReposition) return;
      selectDragged(intent.activityId);
      // A started activity's drag never carries a day (the gesture holds its ghost in its column);
      // a sideways-only drop arrives as a refusal to speak. Not refreshable — a rule, not stale
      // data — and the banner's `role="alert"` says it, as the start-edge backstop does.
      if (intent.laneClamped && intent.startDay === undefined && intent.laneIndex === undefined) {
        announce(edgeNoteFor(swimlanes));
        return;
      }
      if (intent.sidewaysRefused) {
        const selected = selection.ids.includes(intent.activityId)
          ? activities.filter((a) => selection.ids.includes(a.id) && isStartEdgeFrozen(a))
          : [];
        showConflict(
          selected.length > 1 ? startFrozenPluralReason(selected.length) : START_EDGE_FROZEN_REASON,
          false,
        );
        return;
      }
      clearConflict();

      // **The plural drag** (`docs/TECH_DEBT.md` #108). When the dragged bar is part of a selection
      // of more than one, the whole set moves by the drag's delta as ONE batch and ONE undoable
      // step. Routed here rather than in the gesture machine because the machine is pure geometry
      // and knows nothing about the selection; the delta it already computed is all that is needed.
      //
      // Falls through to the single-bar path whenever the selection is one, does not contain the
      // dragged bar, or the host supplied no `moveMany` — so every existing caller is unchanged.
      const pluralIds = selection.ids.length > 1 ? selection.ids : [];
      if (moveMany && pluralIds.includes(intent.activityId)) {
        const rows = laneActivities.filter((a) => pluralIds.includes(a.id));
        // A WBS summary can be in the selection (Ctrl+A takes every row), and the server refuses a
        // batch that holds one — say which part of the selection stopped it before writing.
        const summaryCount = rows.filter((a) => a.type === 'WBS_SUMMARY').length;
        if (summaryCount > 0) {
          showConflict(summaryNotMovablePluralReason(summaryCount), false);
          return;
        }
        // One started bar in the set would be slid sideways with the rest, writing a placement the
        // schedule ignores (#431): refuse the whole sideways batch rather than move some of it.
        const startedCount = rows.filter(isStartEdgeFrozen).length;
        if (intent.startDay !== undefined && startedCount > 0) {
          showConflict(startFrozenPluralReason(startedCount), false);
          return;
        }
        // The gesture's `startDay` is measured off the DRAWN bar, so the delta must be too: from
        // the early start, a placed primary shifted every selected bar by its own drift as well
        // as by the drag (reported 2026-09-23).
        const originSpan = dataDate ? drawnDaySpan(activity, barDateSource, dataDate) : null;
        const originStart = originSpan?.startDay ?? 0;
        const requested = {
          dayDelta: intent.startDay === undefined ? 0 : intent.startDay - originStart,
          laneDelta: intent.laneIndex === undefined ? 0 : intent.laneIndex - activity.laneIndex,
        };
        // The set keeps its shape at the top (TECH_DEBT #526): the lane part is held to what the
        // topmost selected bar can take, the same answer the keyboard's Alt+Up gives by refusing.
        // A drag that was ONLY upward and is clamped to nothing says why, rather than reporting a
        // failed write that never happened.
        // On the swimlane layout the set's top is each bar's own swimlane's, which the write path
        // checks (and refuses aloud) rather than this lane-0 clamp.
        const delta = swimlaneEditing.active ? requested : clampLaneDelta(rows, requested);
        if (isNoOp(delta) && !isNoOp(requested)) {
          // The count is of rows at lane 0 — the only rows that can have stopped an upward clamp,
          // since the set-level clamp is bounded by the topmost row alone.
          showConflict(
            topLanePluralReason(rows.filter((a) => a.laneIndex === 0).length, rows.length),
            false,
          );
          return;
        }
        // **Hold the dragged bar at the drop position while the batch is in flight**, exactly as
        // the single-bar path below does. Without this the gesture machine clears its own ghost
        // synchronously at pointer-up, so the bar the planner just dragged snapped *back* to its
        // stale position and sat there until the refetch landed — reading as "the drag did
        // nothing" on the one gesture that moves a dozen bars. Two further things ride on the same
        // state and were therefore also missing: `writeBusy` (the busy cursor, and the visible
        // refusal of a new grab), and `onIntent`'s own `if (pendingCreate || pendingReposition)`
        // re-entrancy guard at the top of this function — so a second plural drag could start
        // while the first batch write was still in flight.
        //
        // Only the dragged bar gets a ghost. The other N-1 still jump on release; that is the
        // preview gap `docs/TECH_DEBT.md` #108 is narrowed to, and it has a painting cost to
        // measure against ADR-0026 §9 before it moves.
        const span = originSpan ? originSpan.endDay - originSpan.startDay : 0;
        const ghostStart = originStart + delta.dayDelta;
        setPendingReposition({
          startDay: ghostStart,
          endDay: ghostStart + span,
          laneIndex: activity.laneIndex + delta.laneDelta,
        });
        pointerRepositionBusyRef.current = true;
        void moveMany(rows, delta)
          .then((outcome) => {
            setPendingReposition(null);
            if (outcome.conflict) showConflict(outcome.conflict, outcome.refreshable ?? true);
            // Only a write that landed is announced: a pen rejection resolves without a conflict
            // and without having moved anything.
            else if (outcome.applied)
              announce(
                `${
                  outcome.swimlaneMoved
                    ? swimlanePluralAnnouncement({
                        ...outcome.swimlaneMoved,
                        timeChanged: delta.dayDelta !== 0,
                      })
                    : pluralMoveAnnouncement({ count: rows.length, ...delta })
                }${intent.sidewaysDiscarded ? ` ${STARTS_NOT_CHANGED_NOTE}` : ''}`,
              );
            else announce(MOVE_FAILED_NOTE);
          })
          .catch((err: unknown) => {
            setPendingReposition(null);
            // The real message, like every sibling write in this file. `.catch(() => …)` threw the
            // server's sentence away and replaced it with a generic one, on the only path that had
            // no specific conflict sentence of its own.
            showConflict(err instanceof Error ? err.message : 'Couldn’t move those activities.');
          })
          .finally(() => {
            pointerRepositionBusyRef.current = false;
          });
        return;
      }
      // **The ghost applies the rule the SERVER will apply** (workspace-chrome M2). The engine rolls
      // every `visualStart` FORWARD to a working instant unconditionally (`compute.ts:335-338`), so
      // a bar dropped on a Saturday always returns on Monday — painting Saturday until the
      // recalculation lands is a preview that is knowingly wrong. This replaced a `Snap to grid`
      // toggle whose only effect was the tie-break DIRECTION (nearest, earlier-first) and which the
      // product owner correctly reported as making no difference: the snapping was never its doing.
      //
      // Preview only. `previewStartDay` is NOT what gets written — see `rollForwardToWorkingDay`
      // for why a client-computed day must not be persisted.
      const previewStartDay =
        barDateSource === 'visual' && intent.startDay !== undefined && workingDayPredicate
          ? rollForwardToWorkingDay(intent.startDay, workingDayPredicate)
          : intent.startDay;
      // Free-2D: the intent carries only the axes that changed. Fill the unchanged axis from the
      // activity's current geometry so the optimistic ghost sits at the resulting day+lane.
      const drawn = dataDate ? drawnDaySpan(activity, barDateSource, dataDate) : null;
      const span = drawn ? drawn.endDay - drawn.startDay : 0;
      const currentStartDay = drawn?.startDay ?? 0;
      const startDay = previewStartDay ?? currentStartDay;
      const laneIndex = intent.laneIndex ?? activity.laneIndex;
      setPendingReposition({ startDay, endDay: startDay + span, laneIndex });
      // The settle note is taken at the shared write seam (`notedReposition`), not here: this
      // handler is the pointer route only, and the keyboard nudges — which commit through the same
      // callback — were silently missing it.
      // Flag the pointer write in flight so a keyboard nudge can't race it (M5 5.2).
      pointerRepositionBusyRef.current = true;
      void (swimlaneEditing.repositionByPointer ?? notedReposition)({
        activityId: intent.activityId,
        // The RAW dropped day: the server owns the roll, on the activity's own calendar at
        // minute granularity, which the client's plan-calendar day predicate cannot reproduce.
        ...(intent.startDay !== undefined ? { startDay: intent.startDay } : {}),
        ...(intent.laneIndex !== undefined ? { laneIndex: intent.laneIndex } : {}),
      })
        .then((outcome) => {
          setPendingReposition(null);
          if (outcome.conflict) showConflict(outcome.conflict, outcome.refreshable ?? true);
          else if (!outcome.applied && outcome.swimlane) {
            announce(stayInSwimlaneAnnouncement(activity.name, outcome.swimlane));
          }
          // Announce "Moved" only when the move actually landed, so it never contradicts a
          // "wasn't applied" conflict banner (WCAG 4.1.3); name the new lane when it changed and,
          // for any time change (placement + recalc), that the dates will update — matching the keyboard
          // nudge's wording so the same operation reads the same to AT users.
          if (outcome.applied) {
            const timeChanged = intent.startDay !== undefined;
            const laneChanged = intent.laneIndex !== undefined;
            // When the drop landed on a non-working day and will therefore move, name the day it
            // will move TO, so the roll is legible to AT rather than a silent correction
            // (a11y-rec-2). Announced from the PREVIEW, which is the client's best statement of the
            // server's rule — if the activity's own calendar disagrees, the recalculation corrects
            // the bar and this sentence was a good-faith approximation, not a claim of record.
            const snappedDay =
              intent.startDay !== undefined &&
              previewStartDay !== undefined &&
              previewStartDay !== intent.startDay
                ? previewStartDay
                : null;
            const snappedDate =
              snappedDay !== null && dataDate
                ? formatCalendarDate(addCalendarDays(dataDate, snappedDay))
                : null;
            // One sentence builder for every move (`reposition-announcement.ts`), so this path and
            // the keyboard nudge cannot state the landed lane differently.
            // A started bar's sideways part was dropped by the gesture: say so, politely, in the
            // same sentence — a second announce would replace the move's own.
            const moved = repositionAnnouncement({
              name: activity.name,
              snappedDate,
              timeChanged,
              laneChanged,
              requested: laneIndex,
              landed: outcome.laneIndex ?? laneIndex,
              original: activity.laneIndex,
              ...(outcome.swimlane ? { swimlane: outcome.swimlane } : {}),
            });
            const notes = [
              intent.sidewaysDiscarded ? START_NOT_CHANGED_NOTE : null,
              intent.laneClamped ? edgeNoteFor(swimlanes) : null,
            ].filter((note) => note !== null);
            announce([moved, ...notes].join(' '));
          }
        })
        .catch((err: unknown) => {
          setPendingReposition(null);
          showConflict(err instanceof Error ? err.message : 'Couldn’t move the activity.');
        })
        .finally(() => {
          pointerRepositionBusyRef.current = false;
        });
      return;
    }
    if (intent.kind === 'resize') {
      // Bar-end resize (ADR-0052 M2 finish edge, M3 start edge) — the reposition contract. A
      // finish drag pins the start (the ghost's right edge tracks the new duration); a start drag
      // pins the finish (the ghost's left edge tracks the new start, which the route hand-places as
      // a `visualStart` — ADR-0052 §3's mode-aware fork went with the mode at M-F). The route owns
      // the PATCH + recalc; a stale-version refusal banners.
      const activity = laneActivities.find((a) => a.id === intent.activityId);
      if (!activity || !notedResize) return;
      selectDragged(intent.activityId);
      // The start edge of a started activity writes an inert placement and moves the finish
      // (ADR-0170 D3). The grab zone is withheld, so this is the backstop: refuse out loud. Not
      // refreshable — a rule, not stale data — and the banner's `role="alert"` speaks it.
      if (intent.edge === 'start' && isStartEdgeFrozen(activity)) {
        showConflict(START_EDGE_FROZEN_REASON, false);
        return;
      }
      clearConflict();
      // A finish-edge drag keeps the start where the bar is DRAWN. From the early start, the
      // working-day count below ran over a range the bar does not occupy, so a placed bar's resize
      // could write a duration that differed from the one dragged (reported 2026-09-23).
      const startDay =
        intent.edge === 'start'
          ? intent.newStartDay
          : dataDate
            ? (drawnDaySpan(activity, barDateSource, dataDate)?.startDay ?? 0)
            : 0;
      // The gesture measures in CANVAS COLUMNS — the drag's whole-day geometry off the drawn bar —
      // but `durationDays` is a WORKING-day duration, the same unit mismatch the create path had.
      // A 4-day activity drawn over a weekend occupies 6 columns; dragging its end one column right
      // sent 7, and the engine laid out 7 *working* days (9 calendar). Convert the drawn span the
      // same way a fresh draw is converted, so one column of drag is one working day of growth.
      const drawnEndDay = startDay + intent.newDurationDays - 1;
      const placement = drawnSpanPlacement(startDay, drawnEndDay, workingDayPredicate);
      const days = placement.durationDays;
      // The optimistic ghost keeps the DRAWN span: it is the shape the pointer just described, and
      // (barring a start snapped off a non-working day) it is where the recalculated bar lands.
      setPendingReposition({
        startDay: placement.startDay,
        endDay: drawnEndDay,
        laneIndex: activity.laneIndex,
      });
      // The settle note rides the shared write seam (`notedResize`), which the `Shift+←/→` nudge
      // commits through as well — see the seam's docblock.
      // Share the pointer-busy gate with reposition so a keyboard nudge can't race this write.
      pointerRepositionBusyRef.current = true;
      void notedResize({
        activityId: intent.activityId,
        durationDays: days,
        ...(intent.edge === 'start' ? { startDay: placement.startDay } : {}),
      })
        .then((outcome) => {
          setPendingReposition(null);
          if (outcome.conflict) showConflict(outcome.conflict);
          // Announce only when the resize actually landed (WCAG 4.1.3), wording matched to the
          // keyboard nudge so the same operation reads the same to AT users. A start drag also
          // names the new start date — the number that edge actually chose.
          if (outcome.applied) {
            const newStart =
              intent.edge === 'start' && dataDate
                ? formatCalendarDate(addCalendarDays(dataDate, placement.startDay))
                : null;
            announce(
              newStart
                ? `Moved the start of “${activity.name}” to ${newStart} (${days} ${days === 1 ? 'day' : 'days'}, finish unchanged); dates will update.`
                : `Resized “${activity.name}” to ${days} ${days === 1 ? 'day' : 'days'}; dates will update.`,
            );
          }
        })
        .catch((err: unknown) => {
          setPendingReposition(null);
          showConflict(err instanceof Error ? err.message : 'Couldn’t resize the activity.');
        })
        .finally(() => {
          pointerRepositionBusyRef.current = false;
        });
      return;
    }
    if (intent.kind === 'lag') {
      // Lag-anchor drag (ADR-0052 M3): the dependency PATCH echoing the unchanged type + lag
      // calendar. No optimistic ghost — the link redraws from the persisted lag on refetch, and
      // the readout chip already previewed the value through the drag.
      if (!onLag) return;
      const dependency = dependencies.find((d) => d.id === intent.dependencyId);
      clearConflict();
      void onLag({ dependencyId: intent.dependencyId, lagDays: intent.newLagDays })
        .then((outcome) => {
          if (outcome.conflict) showConflict(outcome.conflict);
          // Announce only when the change actually landed (WCAG 4.1.3), speaking the same
          // lagPhrase the a11y layer uses for the drawn offset.
          if (outcome.applied && dependency) {
            const phrase = lagPhrase({
              type: dependency.type,
              lagDays: intent.newLagDays,
              lagCalendar: dependency.lagCalendar,
            });
            announce(
              `Set the link “${dependency.predecessor.name}” → “${dependency.successor.name}” to ${phrase}${intent.newLagDays === 0 ? ' (no lag)' : ''}; dates will update.`,
            );
          }
        })
        .catch((err: unknown) => {
          showConflict(err instanceof Error ? err.message : 'Couldn’t change the link’s lag.');
        });
      return;
    }
    if (intent.kind === 'link') {
      if (!onLink) return;
      clearConflict();
      const pred = activities.find((a) => a.id === intent.predecessorId);
      const succ = activities.find((a) => a.id === intent.successorId);
      // Client-side legality pre-check (ADR-0026 D5): if the loaded graph already proves the link
      // illegal (self/duplicate/cycle), surface it locally and skip the doomed POST. The server
      // stays authoritative for anything the client can't yet see.
      const illegal = linkLegality(
        intent.predecessorId,
        intent.successorId,
        intent.type,
        renderEdges,
      );
      if (illegal) {
        // Not refreshable — the verdict is from the loaded graph, so Refresh can't change it. The
        // banner's `role="alert"` announces it (no extra `announce()` — that would double-speak).
        // NB: `self` is currently unreachable via pointer (the gesture machine never targets the
        // source), kept as a mirror of the server invariant for future entry points.
        showConflict(
          linkIllegalMessage(illegal, {
            predecessor: pred?.name ?? 'This activity',
            successor: succ?.name ?? 'the other activity',
          }),
          false,
        );
        return;
      }
      void onLink({
        predecessorId: intent.predecessorId,
        successorId: intent.successorId,
        type: intent.type,
      })
        .then((outcome) => {
          if (outcome.conflict) showConflict(outcome.conflict);
          // Announce only when the link was actually created (never on a cycle/duplicate reject).
          if (outcome.applied) {
            // One source for the sentence: the band shows it and the live region speaks it, both
            // from `modeStatementText`. Two strings agree the day they are written and diverge the
            // day one is edited.
            const created = {
              predecessorName: pred?.name ?? 'activity',
              successorName: succ?.name ?? 'activity',
              linkType: intent.type,
            };
            setLastLink({ ...created, armGeneration: linkArmGenerationRef.current });
            announce(modeStatementText({ kind: 'linked', ...created }));
          }
        })
        .catch((err: unknown) => {
          showConflict(err instanceof Error ? err.message : 'Couldn’t create the link.');
        });
    }
    if (intent.kind === 'loeSpan') {
      // The two-click LOE tool committed (Stage D). Compose the span via the shared helper — the route
      // owns the create + SS/FF edges + one-undo + rollback + recalc (`model.createLoeSpan`).
      nameLoeSpan(intent.startDriverId, intent.finishDriverId, anchor);
    }
  };

  const commitCreate = (name: string): void => {
    if (!pendingCreate || !onCreate) return;
    const { type, laneIndex } = pendingCreate;
    // Translate the drawn CALENDAR span into the WORKING-day duration the engine schedules with
    // (ADR-0023/0036). Without this a Friday→Tuesday drag — 5 columns on a calendar x-axis — was
    // created as `durationDays: 5`, which the engine lays out as five *working* days, so the bar
    // came back two days longer than it was drawn and its finish sat nowhere near the release
    // point. A milestone is a point and keeps its press day untouched.
    const { startDay, durationDays } = isMilestone(type)
      ? { startDay: pendingCreate.startDay, durationDays: 0 }
      : drawnSpanPlacement(pendingCreate.startDay, pendingCreate.endDay, workingDayPredicate);
    // `onCreate` still speaks in drawn days, so hand back the inclusive end the duration implies.
    const endDay = startDay + Math.max(0, durationDays - 1);
    setPendingCreate((p) => (p ? { ...p, saving: true, error: null } : p));
    // onCreate resolves iff the row persisted → close and never re-POST. A recalc conflict is
    // non-fatal (row kept) and shown in the banner; only a create failure keeps the popover.
    // On the swimlane layout the click's lane is a display lane: the new bar joins the swimlane under
    // it, and its `laneIndex` is the first free lane of the swimlane-free layout (feature-spec,
    // "Create on the canvas"). Nothing else about the create changes.
    const placed = swimlaneEditing.placeCreate(laneIndex, { startDay, endDay });
    void onCreate({
      name,
      type,
      startDay,
      endDay,
      laneIndex: placed?.laneIndex ?? laneIndex,
      ...(placed
        ? {
            swimlane: {
              swimlaneId: placed.swimlaneId,
              lane: placed.lane,
              materialised: placed.materialised,
            },
          }
        : {}),
    })
      .then((outcome) => {
        closeCreate();
        announce(
          placed
            ? `Activity “${name}” added, in ${swimlanePlace(placed.landed)}.`
            : `Activity “${name}” added.`,
        );
        if (outcome.recalcConflict) showConflict(outcome.recalcConflict);
      })
      .catch((err: unknown) => {
        const message = err instanceof Error ? err.message : 'Couldn’t add the activity.';
        setPendingCreate((p) => (p ? { ...p, saving: false, error: message } : p));
      });
  };

  // Canvas-first authoring (ADR-0032) mounts a blank, draw-ready canvas on an empty plan (there's a
  // timeline anchor via `dataDate`), so skip the empty-state note in that case and fall through to
  // the interactive canvas below. With no anchor the empty-state note stays.
  if (activities.length === 0 && !showDiagram) {
    return (
      // **Converged on the same file's own answer** (`docs/specs/empty-state-consolidation/` M6):
      // `:2700` below already renders its empty canvas through `NoticeStrip emphasis="dashed"`,
      // and this hand-rolled box sat two hundred lines above it saying the same kind of thing a
      // different way. `render/` is untouched, so the ADR-0034 parity gate and `docs/TECH_DEBT.md`
      // #75's draw budget are unaffected by construction — stated so a reviewer need not work it out.
      <NoticeStrip
        emphasis="dashed"
        density="comfortable"
        messageFit="grow"
        // In the canvas-first workspace the region is tall; fill it and centre the message rather
        // than leaving a small box pinned to the top (ADR-0030). Boxed otherwise — the `fill`
        // behaviour is the reason this passes a className rather than taking the default box.
        className={cn('items-center', fill ? 'h-full min-h-[240px] justify-center' : '')}
        message="No activities to diagram yet. Add activities to this plan to see the logic diagram."
      />
    );
  }

  return (
    <section
      ref={visibleBoxRef}
      aria-label="Time-scaled logic diagram"
      className={fill ? 'flex h-full min-h-0 flex-col gap-2' : 'flex flex-col gap-2'}
    >
      {chromeless ? null : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          {guestChrome && guestSelected ? (
            <GuestSelectionFacts
              activity={guestSelected}
              barDateSource={barDateSource}
              withCodes={viewToggles.activityCodes ?? false}
            />
          ) : guestChrome && selection.ids.length > 1 ? (
            <p className="text-muted-foreground min-h-5 text-sm">
              {`${String(selection.ids.length)} activities selected.`}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">
              {!isCalculated
                ? 'Recalculate the schedule to plot the activities on the timeline.'
                : editingEnabled && mode === 'add-activity'
                  ? 'Drag on the timeline to add an activity. Esc cancels.'
                  : 'Drag to pan, scroll to zoom. The critical path is highlighted.'}
            </p>
          )}
          {editingEnabled ? (
            <TsldToolbar
              mode={mode}
              onModeChange={setMode}
              {...(onAutoArrange ? { onAutoArrange: openAutoArrange } : {})}
              addActivityRef={addActivityRef}
            />
          ) : null}
          {showDiagram && !guestChrome ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowHelp(true)}
              aria-haspopup="dialog"
            >
              Diagram shortcuts and gestures
            </Button>
          ) : null}
        </div>
      )}

      {/* Always-available view controls (read-only or editing): zoom, Fit, and layer toggles.
          Hosted by the workspace toolbar instead when chromeless (ADR-0031). */}
      {!chromeless && showDiagram ? (
        <TsldViewControls
          zoomPreset={zoomPreset}
          onZoomPreset={(level) => canvasControlRef.current?.zoomToPreset(level)}
          onZoomStep={(factor) => canvasControlRef.current?.stepZoom(factor)}
          onFit={requestFit}
          toggles={viewToggles}
          onToggle={toggleView}
          swimlanes={swimlanesToggle}
        />
      ) : null}

      {/* **`Surface tone="canvas"` with `className="contents"`** (light-theme M2, TECH_DEBT #159).
          The legend describes the DIAGRAM, so its swatches have to be the diagram's values — and it
          renders here, above the `tone="canvas"` Surface, so without a scope of its own it resolved
          the page's family. On the light theme that showed: the "On schedule" swatch painted the
          page's navy beside bars painted the diagram's blue, i.e. a legend misdescribing the thing
          it exists to explain, on the one screen a person outside the organisation sees.

          `contents` is the `explorer-column.tsx` precedent: the element provides the scope and
          generates no box, so this is a colour correction with no layout consequence. Wrapping it
          in a real box would also hand the legend the diagram's GROUND, which is a visual decision
          nobody asked for. */}
      {!chromeless && showDiagram ? (
        <Surface tone="canvas" className="contents">
          {guestChrome ? (
            <Disclosure label="Legend" collapsed="hidden">
              <TsldLegend
                withoutConstraint={!showConstraintKey}
                swimlaneBoundary={swimlaneScene !== null}
                drawn={legendDrawn}
              />
            </Disclosure>
          ) : (
            <TsldLegend
              withoutConstraint={!showConstraintKey}
              swimlaneBoundary={swimlaneScene !== null}
            />
          )}
        </Surface>
      ) : null}

      {/*
        **The dock** (workspace-chrome M3). Every transient strip the diagram shows — the
        conflict banner, the armed-tool statement, the singular and plural selection bars and
        the empty-plan notice — renders at the FOOT of the workspace rather than above the
        scene. ADR-0064's rule is intact (nothing overlays the diagram) and it now costs no
        canvas height, because the row it lands in already exists. See `canvas-dock.tsx`.

        With no outlet registered — the legacy stacked layout, and every unit test that mounts
        this panel alone — `CanvasDock` renders in place, exactly where these strips have
        always been. That is the parity contract, not a convenience.
      */}
      <CanvasDock>
        {/* ── The dock's precedence policy (foot-row epic M5) ─────────────────────────────────────
            **At most ONE transient strip, plus at most one selection bar.**

            The dock hosts five things and, until now, three of them could paint at once — a
            conflict banner, an armed-tool statement and the empty-plan notice were each guarded
            only against their own absence. `canvas-dock.tsx:87` already records the one exception
            somebody had noticed and fixed at source: the plural selection bar replaces the
            singular one, because ADR-0080 always said it does. This generalises that rather than
            adding a fourth guard.

            The alternative — a WIDTH budget, asking whether the strips fit the row's leftover —
            was the spec's first draft and is withdrawn: a confirmation carries two activity names
            and a conflict banner grows to its message, so the answer is unbounded and measuring it
            could only ever have proved it. A precedence decided at source is bounded by
            construction and testable as an invariant.

            **The order, and what it costs.** A conflict outranks everything: it reports a write
            that failed and needs dismissing, and it is the only strip carrying a consequence rather
            than an instruction. Below it the mode band, whose surviving statements are the ones
            the toolbar cannot restate. Below that the empty-plan notice, which already yielded to
            an armed tool.

            **The accepted cost, stated in full after the component gate found half of it missing.**
            A conflict arriving mid-pick hides `linkPicking`'s predecessor name — a sentence. It can
            also hide the `linked` confirmation, which carries a real `Undo` **button**, and the
            first version of this comment did not say so. Both are accepted rather than
            special-cased, for three reasons: the two barely co-occur (a refused link resolves
            `applied: false` and produces no confirmation, so it takes an unrelated write failing
            while a confirmation is still up); the suppression is **recoverable**, because
            `modeStatement` is derived rather than stored and the gate is a render-time ternary, so
            dismissing the banner re-renders the same confirmation with its Undo; and `Ctrl+Z` is
            bound throughout, so the capability never leaves even while the affordance does. A rule
            with an exception in it is how the three-at-once state arose in the first place. */}
        {dockStrip === 'conflict' && conflict ? (
          <EditConflictBanner
            message={conflict.message}
            onDismiss={() => clearConflict()}
            {...(conflict.refreshable && onRefresh
              ? {
                  onRefresh: () => {
                    onRefresh();
                    clearConflict();
                  },
                }
              : {})}
          />
        ) : null}

        {/* The mode statement band (ADR-0064 T4/T5). **It is inside `CanvasDock` above** — this
            comment said "reserved chrome ABOVE the scene" until 2026-08-26, which described the
            arrangement before ADR-0092 docked every transient strip at the foot. ADR-0064's rule
            (nothing overlays the diagram) is intact either way; what changed is that the band now
            costs no canvas height at all, which is why withdrawing three of its six statements is a
            decluttering decision and NOT a height saving. See `docs/specs/foot-row/spec.md` D3. */}
        {dockStrip === 'mode' ? (
          <CanvasModeBand statement={modeStatement} onUndo={onUndoLastEdit} />
        ) : null}

        {/* The link confirmation carrying the edit offer (ADR-0216 D5): the mode band's own place,
            before the object bar, which is where the confirmation always sat. Every other face of
            the offer follows the bar, below. */}
        {dockStrip === 'follow-edit' && modeStatement?.kind === 'linked'
          ? followEditNotice?.({ lead: modeStatementText(modeStatement), onUndo: onUndoLastEdit })
          : null}

        {/*
          The object-actions bar for the SINGLE selected activity (ADR-0031, Fork-2) — in the same
          reserved chrome as the plural bar below it, never floating over the scene. It floated until
          2026-08-13; see `SelectionActionsBar`'s docblock for why it stopped. Rendered inline so it
          stays DOM-adjacent to the listbox for Tab order; renders nothing until an activity is
          selected, and only when the host wired the object actions.
        */}
        {showDiagram && selectionActionsWired ? (
          <SelectionActionsBar
            context={selectionCtx}
            restoreFocus={restoreSelectionFocus}
            onClear={clearSelectionFromBar}
          />
        ) : null}

        {/*
          The bulk selection bar (`docs/specs/canvas-multi-select/` M4-T7) — beside the mode band in
          the SAME reserved chrome, never floating over the scene. Renders nothing below two selected,
          and nothing at all when the host wired no operations, so a partially-wired host cannot ship
          a button that does nothing.
        */}
        {bulk ? (
          <BulkSelectionBar
            count={selection.ids.length}
            primaryName={activities.find((a) => a.id === selectedId)?.name ?? null}
            link={{
              // Gated on the WRITE RIGHT only, deliberately — never on the chain's own refusal.
              //
              // It used to be gated on both, with the reason "open the preview to see why". The
              // preview is opened by this button, so for the two refusals that actually happen — a
              // chain over the 50-link cap, and one that would close a cycle — the sentence told a
              // planner to do the thing the shading prevented, and the dialog built to explain the
              // refusal was unreachable in exactly the state it exists for. Found by the UX review
              // over this epic's diff. `LinkChainDialog` owns the refusal: it keeps the ordered
              // preview on screen and names the reason beside it.
              enabled: bulk.gate.writable,
              reason: bulk.gate.writable ? null : bulk.gate.reason,
            }}
            remove={{
              enabled: bulk.gate.writable,
              reason: bulk.gate.writable ? null : bulk.gate.reason,
            }}
            onLink={() => {
              setBulkError(null);
              // Reverse is a choice about THIS preview, so it does not survive it. A sticky reverse
              // would open the next chain already flipped, with nothing on screen saying it had been
              // — which is the ADR-0064 report (a link recorded the wrong way round) reappearing as a
              // state nobody set. Found by the flag-on journey, which cancelled one preview after
              // pressing Reverse and opened the next.
              setChainReversed(false);
              setChainOpen(true);
            }}
            onDelete={() => {
              setBulkError(null);
              setConfirmBulkDelete(true);
            }}
            onClear={() => {
              setSelection(EMPTY_SELECTION);
              setActiveIdRaw(null);
              announce('Selection cleared.');
              listboxRef.current?.focus();
            }}
            busy={bulkBusy}
            canMove={canMovePlural}
            moveToSwimlane={
              swimlaneAssignment
                ? {
                    assignment: swimlaneAssignment,
                    ids: selectedActivities.map((a) => a.id),
                    names: selectedActivities.map((a) => a.name),
                    gate: moveToSwimlaneGate(swimlaneAssignment, bulk.gate),
                  }
                : null
            }
            codeAction={setCode ? setCode.action(selectedActivities, bulk.gate) : null}
          />
        ) : null}

        {dockStrip === 'history' ? historyResultNotice?.node : null}

        {/*
          **The `Arrange` offer** (diagram-legibility M-C2), closing `docs/TECH_DEBT.md` #363's
          second half: the command existed and nothing ever told a planner it was worth pressing.

          The sentence states what the press would DO, in all three directions, because a press can
          legitimately make the diagram taller — `packLanes` refuses same-lane time overlap, so a
          layout that overlaps needs more rows to be correct, and an offer that only ever promised
          a saving would be false on exactly those plans. Measured at `scale-2000`: 50 rows → 41.
          Measured on a synthetic 500-bar scene whose generator deals bands into lanes without
          regard to overlap: 32 → 41.

          Omitted rather than shaded without the pen — see `arrangeOfferAvailable`.
        */}
        {dockStrip === 'follow-edit' && modeStatement?.kind !== 'linked'
          ? followEditNotice?.()
          : null}

        {dockStrip === 'layout-resolved' ? layoutResolvedNotice : null}

        {/* The whole-plan Follow logic offer (ADR-0216 D6): below the empty notice, above the Arrange
            offer — see `resolveDockStrip`. */}
        {dockStrip === 'follow-plan' ? followPlanNotice : null}

        {dockStrip === 'arrange-offer' ? (
          <NoticeStrip
            data-testid="canvas-arrange-offer"
            emphasis="dashed"
            message={arrangeOfferMessage(overlappingCount)}
          >
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                // The SUCCESS path has the Dismiss hazard one step later, and only here — the
                // toolbar's Arrange button survives its own press, this one does not. A native
                // `<dialog>` restores focus on close to whatever held it when `showModal()` ran,
                // and by then the write has landed, the overlaps are gone and this
                // strip has gone: focus would be handed back to a button that no longer exists.
                // Moving it first makes the listbox the restore target, so the dialog returns the
                // planner to the diagram it just rearranged. Since NetPoint-layout M5 that move is
                // inside `openAutoArrange`, so the toolbar's entry does the same.
                //
                // Proven in a browser rather than reasoned about: without it `e2e-arrange`'s step
                // (5) goes red with focus on <body>. The accessibility review raised it as a RISK it
                // could not settle from source, and it is real.
                openAutoArrange();
              }}
            >
              Arrange…
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                // Dismissing UNMOUNTS the strip holding the button being pressed, and the rung
                // below it (`touch-hint`) may not render at all — so without a
                // destination focus reverts to <body>. That is WCAG 2.4.3, and on THIS surface it
                // is also silent: every keyboard accelerator is a React `onKeyDown` on the
                // workspace root, and <body> is that root's ancestor, so a planner who dismisses
                // the offer loses Undo, Escape and the arrow keys with nothing on screen saying
                // so. Focus goes to the diagram's parallel listbox for the same reason the empty
                // strip's button sends it there (above): it is where the canvas is operated from
                // next, and it is this file's established destination for a programmatic move.
                // Ordered BEFORE the state flip, because the element focus is leaving is the one
                // the flip destroys.
                listboxRef.current?.focus();
                setArrangeOfferDismissed(true);
              }}
            >
              Dismiss
            </Button>
          </NoticeStrip>
        ) : null}

        {/* The one-time touch tip: the dock's lowest rung. */}
        {dockStrip === 'touch-hint' ? touchGestureHint : null}
      </CanvasDock>

      {/* **The diagram's surface scope** (ADR-0097 Landing E). Inside it every semantic token name
          keeps its meaning and starts resolving against the diagram's own ground — which is what
          lets `render/palette.ts` make its 86 token reads without changing a line, and what finally
          brings the plot into the contrast matrix.

          The element registers itself with `CanvasSurfaceProvider` (mounted in
          `plan-workspace.tsx`, above the toolbar hook that reaches the export path), so every
          resolver reads THIS node. `registerCanvasSurface` is a stable callback, so React never
          detaches and reattaches it. */}
      <Surface
        tone="canvas"
        ref={registerCanvasSurface}
        className={
          // `fill` is the canvas-first workspace, where the diagram IS the screen: no border and no
          // radius, so it meets the chrome band and the dock rather than floating inside them
          // (workspace-chrome M1). `overflow-hidden` stays — it clips the canvas layers, which is
          // load-bearing, not decoration. The non-fill variant is the legacy long-scrolling page,
          // where the panel really is one card among several, and keeps its box.
          fill
            ? 'relative min-h-[240px] flex-1 overflow-hidden'
            : 'border-border relative h-[480px] overflow-hidden rounded-lg border'
        }
      >
        {showDiagram && dataDate ? (
          <>
            {/*
              **The empty-plan state** (ADR-0064 T9): what the first gesture is, on the surface it is
              made on. In the middle of the diagram, not in the foot row with the other strips: there
              is nothing here to cover, and in the corner it was the one thing a new planner needed
              and the last thing they saw. Still ranked with those strips (`resolveDockStrip`), so an
              armed tool or a conflict replaces it and there is one instruction at a time.

              Shaded with a reason without the pen, and left out for a Viewer. The box takes no pointer events, so the canvas around it still pans.
            */}
            {dockStrip === 'empty' ? (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center p-4">
                <div
                  data-testid="canvas-empty-state"
                  className="bg-background pointer-events-auto rounded-lg"
                >
                  <EmptyState
                    className="py-8"
                    title={<>This plan has no activities yet. </>}
                    description={
                      editingEnabled ? (
                        'Press the button, then drag across the diagram and type a name.'
                      ) : (
                        // The host's sentence, not a fixed one: this is shown mostly to people for whom
                        // "Start editing" is wrong, because a colleague is editing or the role cannot.
                        <span id={emptyStateReasonId}>
                          {scheduleRefusal('add activities', 'ask')}
                        </span>
                      )
                    }
                    action={
                      // A Viewer is told who can add activities, not shown a button that will never work.
                      viewOnly ? undefined : (
                        <Button
                          type="button"
                          aria-disabled={!editingEnabled}
                          {...(editingEnabled ? {} : { 'aria-describedby': emptyStateReasonId })}
                          onClick={(event) => {
                            if (!editingEnabled) {
                              event.preventDefault();
                              return;
                            }
                            // Arming REPLACES this notice with the mode band's instruction (above), which
                            // unmounts the button being pressed — and the band deliberately carries no focusable
                            // element for the `adding` statement. Without a destination, focus reverts to
                            // <body> and the next Tab restarts at the top of the document (WCAG 2.4.3), on the
                            // one screen this notice exists to make self-explanatory. So the transition carries
                            // focus to the diagram's parallel listbox, which is both where drawing is operated
                            // from next and the existing pattern for a programmatic move here (the
                            // Next-conflict cycle above). Done HERE, in the button's own click handler, rather
                            // than in an effect keyed on `mode`: a mode change arriving from the toolbar or a
                            // shortcut is not this planner asking to be moved, and a focus move with no gesture
                            // behind it is its own defect. The disarm direction needs nothing — focus is on the
                            // listbox by then, so restoring the notice strands no one.
                            listboxRef.current?.focus();
                            setMode('add-activity');
                          }}
                        >
                          Draw the first activity
                        </Button>
                      )
                    }
                  />
                </div>
              </div>
            ) : null}
            <TsldCanvas
              onLinkPickStep={handleLinkPickStep}
              dropLinkPickSignal={dropLinkPickSignal}
              linkPickPredecessorId={linkPickedId}
              activities={renderActivities}
              swimlaneMarks={swimlaneMarks}
              laneRange={laneRange}
              edges={renderEdges}
              dataDate={dataDate}
              selectedId={selectedId}
              onSelect={selectFromPointer}
              onSelectRegion={selectRegion}
              {...(linkEdit ? { onSelectLink: openLinkCard, selectedLinkId: linkCardId } : {})}
              {...(selectionActionsWired
                ? {
                    onBarMenu: (id: string, at: { x: number; y: number }) => {
                      if (selectedId !== id || selection.ids.length !== 1)
                        select(id, undefined, true);
                      setBarMenu({ id, ...at });
                    },
                  }
                : {})}
              onPressComplete={focusListFromPointer}
              {...(selectionActionsWired ? { onActivateBar: activateBar } : {})}
              // The plural set only when it IS plural: at one selected the canvas
              // receives `undefined` and builds the scene it always built.
              selectedIds={selection.ids.length > 1 ? selection.ids : undefined}
              fitSignal={fitSignal}
              viewKey={viewMemory?.planId}
              {...(viewMemory
                ? {
                    restoreView: () => viewMemory.restore(dataDate),
                    onViewSettled: (view: Viewport) => viewMemory.remember(view, dataDate),
                  }
                : {})}
              onOverviewChange={announceOverview}
              describeBar={describeBar}
              editing={editingEnabled}
              mode={mode}
              createType={createType}
              linkType={linkType}
              canReposition={onReposition !== undefined}
              canResize={onResize !== undefined}
              canLag={onLag !== undefined}
              onIntent={onIntent}
              onLoeSpanStep={handleLoeSpanStep}
              loePickStartId={loeStartId}
              onExitAddMode={() => setMode('select')}
              view={viewToggles}
              isWorkingDay={workingDayPredicate}
              todayOffset={todayOffset}
              todayFraction={todayFraction}
              dimmedIds={dimmedIds}
              barFill={barFill}
              barInk={barInk}
              baselineGhosts={baselineGhosts}
              levelledGhosts={levelledGhosts}
              compareGhosts={compareGhostBars}
              compareLinks={compareLinkLines}
              flaggedIds={flaggedIds}
              resourceStripActive={resourceStripActive}
              resourceStrip={resourceStrip}
              minimapActive={minimapActive}
              {...(onMinimapClose ? { onMinimapClose } : {})}
              columnHost={columnHost}
              visibleBoxRef={visibleBoxRef}
              {...(onViewportSlot ? { onViewportSlot } : {})}
              {...(onMinimapRoomChange ? { onMinimapRoomChange } : {})}
              gutterWidthPx={gutterWidthPx}
              gutter={gutter}
              {...(onGutterRoomChange ? { onGutterRoomChange } : {})}
              minimapDismissFocusRef={listboxRef}
              controlRef={canvasControlRef}
              onZoomStopChange={setZoomPreset}
              wbsBandGroups={wbsBandGroupRows}
              wbsBandHeightPx={wbsBandHeightPx}
              {...(onSelectionChange ? { onSelectBandSummary: onSelectionChange } : {})}
              // The substantive M2 change (canvas status & feedback): `pending` NARROWS to the
              // create-popover ghost only — a reposition/resize write no longer freezes the whole
              // surface. Its optimistic ghost still paints (writeGhost) and new edit grabs are
              // refused visibly (writeBusy); `onIntent`'s double-write guard above is untouched.
              pending={
                pendingCreate
                  ? {
                      startDay: pendingCreate.startDay,
                      endDay: pendingCreate.endDay,
                      laneIndex: pendingCreate.laneIndex,
                    }
                  : null
              }
              writeGhost={pendingReposition}
              writeBusy={pendingReposition !== null}
            />

            {quickEdit && quickActivity ? (
              <CardPlace
                key={quickActivity.id}
                subject={quickActivity}
                place={placeQuickCard}
                render={quickEdit.render}
                onClose={closeQuickCard}
              />
            ) : null}

            {linkEdit && linkCard ? (
              <CardPlace
                key={linkCard.id}
                subject={linkCard}
                place={placeLinkCard}
                render={linkEdit.render}
                onClose={closeLinkCard}
              />
            ) : null}
            <ActivityActionsMenu
              // Built for the selection, which the right-click has just made this bar.
              context={barMenu !== null && barMenu.id === selectedId ? selectionCtx : null}
              anchor={barMenu}
              activityName={selectionCtx?.targetName ?? 'this activity'}
              onClose={() => setBarMenu(null)}
              openerRef={listboxRef}
              restoreFocusRef={listboxRef}
            />
            {pendingSpan ? (
              <CreateActivityPopover
                x={pendingSpan.anchor.x + sceneOrigin(wbsBandHeightPx, gutterWidthPx).left}
                y={pendingSpan.anchor.y + sceneOrigin(wbsBandHeightPx, gutterWidthPx).top}
                saving={pendingSpan.saving}
                error={pendingSpan.error}
                placeholder="e.g. Site management"
                onCommit={runLoeSpan}
                onCancel={closeSpan}
              />
            ) : null}
            {pendingCreate ? (
              <CreateActivityPopover
                x={pendingCreate.anchor.x + sceneOrigin(wbsBandHeightPx, gutterWidthPx).left}
                // The anchor is canvas-relative; the popover is positioned against the outer
                // container. `sceneOrigin` is the ONE definition of where the scene starts
                // (ADR-0063 §5) — the ruler plus the WBS band down, the swimlane gutter across.
                // Writing `RULER_HEIGHT` here was correct only while the ruler was the sole thing above
                // the scene, and its failure mode is quiet: the popover opens above the drop point
                // and everything else still looks right.
                y={pendingCreate.anchor.y + sceneOrigin(wbsBandHeightPx, gutterWidthPx).top}
                saving={pendingCreate.saving}
                error={pendingCreate.error}
                onCommit={commitCreate}
                onCancel={closeCreate}
              />
            ) : null}

            {/*
              The data date stated once in TEXT (canvas status & feedback M1, WCAG 1.4.1): the
              marker a screen-reader user cannot see is still a fact they have. Linked to the
              listbox with `aria-describedby` rather than trusting reading order — a landmark-
              navigating reader lands INSIDE the region and never passes a preceding paragraph
              (the ADR-0073 C2.5 finding, applied rather than re-learnt). Deliberately NOT a
              live region: a standing fact re-announced on every re-render is noise. Today is
              named only when it differs — absence a reader can distinguish from a fact.
            */}
            {/*
              **The WBS band's text equivalent** (`docs/TECH_DEBT.md` #232). The band canvas is
              `aria-hidden`, so this is the only route to it — and until now there was none, while
              two places in the repository said there was. The Gantt has named its bucket row since
              ADR-0059; the diagram, the surface this product exists to be, named nothing.

              **Inside the region and before the listbox**, deliberately: a landmark-navigating
              reader lands INSIDE the diagram and never passes a preceding sibling (the ADR-0073
              C2.5 finding the data-date paragraph below records). It is NOT `aria-describedby`-
              linked like that paragraph, because a description is flattened to a string and would
              destroy the `aria-level` structure that carries the nesting.

              `role="list"`/`role="listitem"` are explicit rather than implicit: Tailwind v4's
              Preflight sets `list-style: none` on every `ul`, which is a documented cause of
              WebKit/VoiceOver dropping the implicit roles. Nothing else in this codebase
              compensates for that, so there is no precedent to lean on.

              `aria-level` mirrors `GanttPanel`'s treatment of the same hierarchy. It is what stops
              a reader summing a parent's count and a child's — the counts are subtree totals, so a
              nested group's is already inside its ancestors'.

              Nothing here is focusable or operable: a band group is not a bar, and ADR-0063 §7
              refuses selection for the derived bucket. It therefore adds no `option` to the
              listbox and cannot change the count of AT-reachable activities (ADR-0063 §4).
            */}
            {wbsBandGroupRows !== null && wbsBandGroupRows.length > 0 ? (
              // `jsx-a11y/no-redundant-roles` is right in general and wrong here, so it is
              // suppressed at exactly these two lines with the reason rather than turned off:
              // Tailwind v4's Preflight sets `list-style: none` on every `ul` and `ol`
              // (`preflight.css:202-206`, under the comment "Make lists unstyled by default"),
              // which is a documented cause of WebKit/VoiceOver dropping the implicit list
              // semantics. The role is redundant in the DOM and load-bearing in the accessibility
              // tree.
              //
              // That citation is now **registered**, so a Tailwind bump fails `pnpm check:claims`
              // and somebody re-reads it. It could not be until `docs/TECH_DEBT.md` #240 was
              // fixed: both of that gate's citation patterns ended in a JavaScript extension, so a
              // claim about a stylesheet was invisible to it in both directions.
              // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above
              <ul className="sr-only" role="list" aria-label="Work breakdown bands">
                {wbsBandDescribedRows(wbsBandGroupRows).map((group) => (
                  // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above
                  <li key={group.id ?? 'unassigned'} role="listitem" aria-level={group.depth + 1}>
                    {wbsGroupAccessibleName({ label: group.label, count: group.count })}
                  </li>
                ))}
              </ul>
            ) : null}
            <p id={`${listboxId}-data-date`} className="sr-only">
              {`Data date ${formatCalendarDate(dataDate)}.`}
              {todayIso && todayIso !== dataDate
                ? ` Today is ${formatCalendarDate(todayIso)}.`
                : ''}
            </p>
            {levelledSummary !== null && levelledSummary.undrawnLabel !== '' ? (
              /*
                **The lens is on and drew nothing, said visibly** (M-E-T6). Its neighbour below
                renders the same way for the comparison overlay and for the same reason — a diagram
                has no "showing N of M", so a picture with nothing in it is indistinguishable from a
                feature that does not work. Here it is not the exceptional case: resource levelling
                is opt-in and off by default, so this is what the lens says on nearly every plan
                until somebody turns levelling on.

                Rendered only when there is something to say, so a lens that DID draw carries no
                chrome. `bottom-1` rather than `top-1`, because the comparison overlay's strip owns
                the top corner and both can be on at once.
              */
              <p
                aria-hidden
                className="text-muted-foreground pointer-events-none absolute right-2 bottom-1 z-10 text-xs"
              >
                {levelledSummary.undrawnLabel}
              </p>
            ) : null}
            {levelledSummary !== null ? (
              /*
                The spoken twin, inside the diagram region for ADR-0122 D2's reason — and the ONLY
                spoken copy, which is why the visible strip above is `aria-hidden`.

                The journey caught them both rendering: a screen-reader user heard "Levelled
                placement: resource levelling did not move any activity" and then "Levelled
                placement: nothing to show — resource levelling did not move any activity", which
                is the same fact twice in the channel least able to skim past it. The precedent is
                already in this file — `searchStatus`'s chip is `aria-hidden` so the announcement
                is heard once, from one place — and the fuller sentence is the one worth keeping.
              */
              <p className="sr-only">{levelledSummary.heading}</p>
            ) : null}
            {compareSummary !== null && compareSummary.undrawn > 0 ? (
              /*
                **What the overlay could NOT draw, VISIBLY.** The count was in the `sr-only`
                summary alone, so the epic's own rule — a diagram has no "showing N of M", so a
                picture missing rows is unnoticeable — was honoured for screen-reader users and
                broken for everybody else. The M8 ux review found the inversion. It renders only
                when there is something to say, so a complete picture carries no chrome at all.
              */
              <p className="text-muted-foreground pointer-events-none absolute top-1 right-2 z-10 text-xs">
                {compareSummary.undrawnLabel}
              </p>
            ) : null}
            {compareSummary !== null ? (
              /*
                The spoken twin of the comparison overlay (ADR-0127, WCAG 1.4.1). INSIDE the
                diagram region and before the listbox, because a landmark-navigating reader lands
                inside a region and never passes a preceding sibling (ADR-0122 D2).

                NOT focusable, and not part of the listbox: a removed activity is not selectable —
                it is not in the plan — so giving it a tab stop would offer an interaction the
                product cannot honour. Activities that merely MOVED are absent from this list on
                purpose: their live row already exists in the listbox below.

                `role="list"` and `role="listitem"` are stated explicitly. Tailwind Preflight sets
                `list-style: none`, which drops the implicit roles in WebKit/VoiceOver (ADR-0122
                D3) — so the markup that looks like a list is not announced as one.
              */
              <div className="sr-only">
                <p>{compareSummary.heading}</p>
                {compareSummary.removed.length > 0 ? (
                  // ADR-0122 D3: Preflight's `list-style: none` drops the implicit roles in
                  // WebKit/VoiceOver. Same reason and same file as the listbox below.
                  // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above
                  <ul role="list" aria-label="Removed in this revision">
                    {/*
                      **Keyed on the id, not the name** (`docs/TECH_DEBT.md` #255 item 6). Nothing
                      makes an activity name unique here — only `code` carries a per-plan unique
                      index — so two removed "Excavate" rows, which is what a re-sequenced
                      programme produces, shared one React key and rendered as one item. The
                      reader simply did not get told about the second, in the one channel with no
                      way to check.
                    */}
                    {compareSummary.removed.map((entry) => (
                      // eslint-disable-next-line jsx-a11y/no-redundant-roles -- see above
                      <li role="listitem" key={entry.activityId}>
                        {entry.name}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}
            {/*
              The accessible parallel representation: a focusable listbox mirroring the
              canvas (ADR-0026). Visually hidden — the canvas is the sighted view and rings
              the selection — but fully keyboard-operable and announced, so the diagram is
              never pointer-only. `aria-activedescendant` publishes the active option to AT;
              `sr-only` keeps the widget in the a11y tree and tab order.
            */}
            <ul
              ref={listboxRef}
              id={listboxId}
              role="listbox"
              aria-label="Activities in the diagram"
              tabIndex={0}
              // The in-flight write, stated on the widget the keyboard planner is actually on. The
              // canvas container carries the same attribute for the pointer path (kept — it is what
              // the busy cursor sits on), but that node has no role and no accessible name and is
              // structurally elsewhere from this listbox, so a nudge committed from here was
              // invisible until it settled. Same source of truth as the canvas's `writeBusy`, so
              // the two can never disagree; `undefined` rather than `false` keeps the attribute
              // absent while idle (the existing `[aria-busy="true"]` assertions).
              aria-busy={pendingReposition !== null || undefined}
              className="sr-only"
              aria-describedby={`${listboxId}-data-date`}
              // An `aria-multiselectable` listbox whose Space does nothing plural would be a
              // promise the surface does not keep; here Space toggles the cursor row.
              aria-multiselectable
              aria-activedescendant={activeId ? optionId(activeId) : undefined}
              onKeyDown={onListKeyDown}
              onFocus={() => {
                // A press on the canvas focused us (ADR-0218 D1): the click already decided the
                // selection, including "none" — do not pick row 0 over an empty-ground clear.
                if (pointerFocusRef.current) return;
                // A Next-conflict cycle focused us programmatically and already set the selection — skip
                // the default row-0 select so it isn't clobbered (a11y-rec-1). Consume the one-shot flag.
                if (conflictFocusPendingRef.current) {
                  conflictFocusPendingRef.current = false;
                  return;
                }
                if (!selectedId && listOrder[0]) select(listOrder[0].id);
              }}
            >
              {listGroups.length === 1 && listGroups[0]?.label === null
                ? listGroups[0].rows.map(renderOption)
                : listGroups.map((group) => (
                    // A group is named by its swimlane, so a screen reader announces "Mechanical,
                    // group" as the cursor crosses into it. Empty swimlanes keep their group: the
                    // structure is the point, and the gutter lists them too.
                    <li key={group.key} role="none">
                      <ul role="group" aria-label={group.label ?? undefined}>
                        {group.rows.map(renderOption)}
                      </ul>
                    </li>
                  ))}
            </ul>
            {/* The canvas's bottom-right column (minimap above the "Diagram viewport" cluster) is
                drawn here, after the list above, so Tab order is the diagram's keyboard surface,
                then the minimap, then the cluster. A full-surface overlay that takes no pointer
                events itself; its two occupants do. */}
            <div
              ref={setColumnHost}
              data-testid="tsld-column-host"
              className="pointer-events-none absolute inset-0 z-10"
            />
          </>
        ) : (
          <div className="text-muted-foreground flex h-full items-center justify-center p-8 text-center text-sm">
            The diagram appears once the schedule has been calculated.
          </div>
        )}
      </Surface>

      {/*
        Bulk delete's confirmation. The copy names BOTH what goes: the activities and the links
        between and into them. The single-activity dialog learnt this the hard way (ADR-0063 M6's
        "honest WBS delete confirmation") — a count alone lets a planner agree to lose logic they
        did not know was in scope.
      */}
      <ConfirmDialog
        open={confirmBulkDelete}
        onClose={() => {
          setConfirmBulkDelete(false);
          setBulkError(null);
        }}
        onConfirm={runBulkDelete}
        title={`Delete ${selectedActivities.length} activities?`}
        description={`Their dependencies go too. You can undo this — one step restores all ${selectedActivities.length} with their links intact.`}
        confirmLabel={`Delete ${selectedActivities.length}`}
        pending={bulkBusy}
        error={bulkError}
      />

      <LinkChainDialog
        open={chainOpen}
        onClose={() => {
          setChainOpen(false);
          setBulkError(null);
        }}
        ordered={chain.ordered}
        existingCount={chain.existingCount}
        refusal={chain.refusal}
        reversed={chainReversed}
        onToggleReverse={() => setChainReversed((r) => !r)}
        onConfirm={runLinkChain}
        pending={bulkBusy}
        error={bulkError}
      />

      {arrangeRun > 0 ? (
        <Suspense fallback={null}>
          <ArrangeSearchDialog
            key={arrangeRun}
            input={arrangeInput}
            onClose={closeAutoArrange}
            onConfirm={runAutoArrange}
            pending={arranging}
            error={arrangeError}
          />
        </Suspense>
      ) : null}

      {/*
        The shortcuts sheet is NOT mounted here any more. It lived inside this panel, which the
        Gantt does not render — so in that view the `?` binding and the account-menu item set
        `showHelp` and nothing drew it (`docs/TECH_DEBT.md` #137). The state was always shared;
        only the render was trapped. It now mounts once at the workspace, above both views.
      */}
    </section>
  );
}
