import type {
  ActivityStep,
  ActivitySummary,
  ActivityType,
  BaselineVarianceRow,
  CrossPlanDependencySummary,
  DependencySummary,
  LevellingApplication,
  SwimlaneSummary,
} from '@repo/types';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import {
  FOLLOW_LOGIC_CONFLICT,
  FOLLOW_PLAN_LIMIT,
  followFailedSentence,
  followLogicDoneSentence,
  followLogicLabel,
  followLogicRows,
  isPlacedBeforeLogic,
} from './follow-logic-offer';
import { useAutoResolveOverlaps } from './use-auto-resolve-overlaps';
import { useFollowLogicOffer } from './use-follow-logic-offer';
import { useFollowPlanOffer } from './use-follow-plan-offer';
import { useProgressFollow } from './use-progress-follow';

import { useAnnounce } from '@/components/ui/announcer';
import {
  useActivities,
  useCreatePlacedActivity,
  useUpdateActivity,
  useUpdateActivityFields,
  useRepositionLane,
  useSetActivityVisualStart,
  useBatchPositions,
  useBatchPlacements,
  useDeleteActivity,
  useBulkDeleteActivities,
  useRestoreDeleteBatch,
  isMilestoneType,
} from '@/features/activities';
// Deep import, deliberately (the `@/features/navigator/lib` precedent): these are pure, dependency-
// free helpers, and the activities barrel pulls the whole data layer with it — which is exactly why
// a dozen workspace tests replace that barrel wholesale. Routing pure logic through a mocked module
// would have those tests exercising a stub of the gate this epic exists to get right.
// Deep imports for the next three groups, for the reason the activities note above gives: these are
// plain mutation hooks, and the barrels they belong to are replaced wholesale by a dozen workspace
// tests that never mean to stub a write.
import type { DissolveSummaryResponse } from '@/features/activities/api/use-activities';
import { useWriteActivityProgress } from '@/features/activities/api/use-activities';
import { useReplaceActivityStepsOn } from '@/features/activities/api/use-activity-steps';
import { deriveActivityEditorGating } from '@/features/activities/lib/activity-editor-gating';
import {
  openActivityEditor,
  type ActivityEditorIntent,
} from '@/features/activities/lib/activity-editor-intent';
import {
  bandCopyConfirmation,
  bandMembers,
  MAX_CLONE_ASSIGNMENT_COUNT,
  missingNote,
  planClone,
  refusalMessage,
  resolveClipboard,
  type BandCopyCopy,
  type ClipboardContents,
  type CloneRefusal,
} from '@/features/activity-copy';
import { useCreateClonedActivity } from '@/features/activity-copy/api/use-clone-activities';
import {
  useCloneCarriage,
  type SkippedAssignment,
} from '@/features/activity-copy/api/use-clone-carriage';
import { useSession } from '@/features/auth';
import { useBaselineVariance } from '@/features/baselines';
import { useCalendar, usePlanScopedCalendars } from '@/features/calendars';
import { useClient } from '@/features/clients';
import { useWriteActivityCodes } from '@/features/codes';
import {
  useCreateCrossPlanLink,
  useDeleteCrossPlanLink,
} from '@/features/cross-plan-dependencies/api/use-cross-plan-dependencies';
import {
  type LagEndpoint,
  lagEndpoint,
  lagHoursPerDay,
  resolveLagDragWrite,
  useCreateDependency,
  useDeleteDependency,
  usePlanDependencies,
  useUpdateDependency,
  type LinkChange,
  type LinkWriteResult,
} from '@/features/dependencies';
import { useFloatPathsPanel } from '@/features/float-paths';
import { useActivityNoteCounts } from '@/features/notes';
import type { MilestoneChoice } from '@/features/plan-actions/make-milestone-gate';
import { derivePlanGating, scheduleRefusal, usePlanPen } from '@/features/plan-lock';
import { usePlan } from '@/features/plans';
import { useProject } from '@/features/projects';
import {
  useCreateAssignmentOn,
  useDeleteAssignment,
  useUpdateAssignment,
} from '@/features/resources/api/use-resources';
import type { AssignmentEdit } from '@/features/resources/model/assignment-edit';
import {
  APPLY_LEVELLING_CONFLICT,
  applyLevellingAnnouncement,
  applyLevellingLabel,
  levellingApplicationSnapshots,
  scheduleKeys,
  usePlanAutoRecalc,
} from '@/features/schedule';
import {
  swimlanePictureInput,
  swimlanePictureOn,
  swimlaneKeys,
  useCodeSwimlaneSource,
  useSwimlanes,
  useWriteSwimlaneLanes,
  type SwimlaneLaneRow,
} from '@/features/swimlanes';
import {
  addCalendarDays,
  todayDayFraction,
  useCoalescedLagNudge,
  useNow,
  type TsldCreateInput,
  type TsldCreateOutcome,
  type TsldLinkInput,
  type TsldLinkOutcome,
  type TsldLoeSpanInput,
  type TsldLoeSpanOutcome,
  type TsldLagInput,
  type SwimlaneInput,
  type SwimlaneLanePlacement,
  type TsldRepositionInput,
  type TsldRepositionOutcome,
  type TsldResizeInput,
  type TsldEditOutcome,
} from '@/features/tsld';
import { dayOf, laneSnapshotOf, resolveLaneDrop } from '@/features/tsld/model/auto-resolve';
import {
  bulkMoveSnapshots,
  clampLaneDelta,
  isLaneOnly,
  isNoOp,
  PLACEMENTS_BATCH_MAX,
  tooManyToMoveReason,
} from '@/features/tsld/model/bulk-move';
import { ROWS_GONE_REASON } from '@/features/tsld/model/swimlane-lanes';
import { formatCanvasDate } from '@/features/tsld/render/geometry';
import {
  progressCommand,
  progressUpdateCommand,
  activityDefinitionInput,
  assignmentAddCommand,
  assignmentChanged,
  assignmentEditCommand,
  assignmentRemoveCommand,
  autoArrangeCommand,
  bulkDeleteCommand,
  bulkMoveCoalesceKey,
  bulkPlacementCommand,
  type Command,
  createActivityCommand,
  createLoeSpanCommand,
  crossPlanLinkAddCommand,
  crossPlanLinkRemoveCommand,
  linkChainCommand,
  pasteActivitiesCommand,
  deleteActivityCommand,
  dissolveCommand,
  dependencyAddCommand,
  dependencyEditChanged,
  dependencyEditCommand,
  dependencyRemoveCommand,
  durationResizeCommand,
  lagDragCommand,
  relaneCommand,
  reparentCommand,
  reparentedRows,
  reparentLabel,
  stepsChanged,
  stepsReplaceCommand,
  swimlaneLanesCommand,
  composeSteps,
  typeChangeCommand,
  updateCommand,
  visualResizeCommand,
  visualStartCommand,
  usePlanEditHistory,
  usePlanUndoRedo,
  useHistoryResult,
  type CheckableCommand,
  type LanePlacement,
} from '@/features/undo-redo';
import { useDissolveSummaryInSwimlanes, useReparentActivities } from '@/features/wbs';
import { useSaveProgressUpdate, useUpdateDrafts } from '@/features/weekly-update';
import {
  canCalculateSchedule,
  canExportSchedule,
  canManageHierarchy,
  canReportProgress,
  canSharePlan,
  canWriteNotes,
  useOrgRole,
} from '@/hooks/use-org-role';
import { ApiFetchError } from '@/lib/api/client';
import { finishMilestoneDayShift } from '@/lib/milestone-day';
import { activityKeys } from '@/lib/query/hierarchy-keys';

/**
 * What a duplicate attempt did. Three distinguishable outcomes, because a planner needs to know
 * which happened: a **refusal** (a pre-check said no before any write), a **conflict** (the server
 * rejected the write and the copy was rolled back), and success.
 */
/**
 * The stale-version sentence for a move, shared by the single-bar drag and the plural one.
 *
 * At module scope because the plural path lives in a memo declared **above** where this used to sit
 * as a `const` inside the hook — which was the stated reason the plural path did no conflict
 * handling at all. Hoisting a string is the whole of that obstacle, and one sentence in two places
 * is how the same refusal comes to read differently depending on how many bars you dragged.
 */
const MOVE_CONFLICT =
  'This plan changed since you opened it — your move wasn’t applied. Refresh to see the latest.';

/** The stale-version sentence for an arrangement, on either layout. */
const ARRANGE_CONFLICT =
  'The plan changed since you opened it, so auto-arrange wasn’t applied. Refresh and try again.';

/** A create on the swimlane layout whose row persisted but whose lane inside the swimlane did not. */
const NEW_BAR_LANE_NOTE =
  'Activity added, but its lane in the swimlane couldn’t be saved, so it sits where the swimlane places it.';

export interface DuplicateOutcome {
  readonly applied: boolean;
  /** Set when a pre-check refused. Carries the numbers/names a message needs to be specific. */
  readonly refusal: CloneRefusal | null;
  /** Set when the server rejected a write (409/422); the copy has already been rolled back. */
  readonly conflict: string | null;
  readonly createdIds?: readonly string[];
  /**
   * Assignments the copy could not take because their resource is archived (M4, ADR-0053 §4).
   *
   * Not an error — the copy succeeded — but not silence either: the source keeps a live assignment
   * the clone is refused, so a planner who is not told ends up with a copy that is quietly
   * short-crewed. Named per activity so the message can say which work lost which resource.
   */
  readonly skippedAssignments?: readonly SkippedAssignment[];
}

/**
 * What a progress report gives the engine. In the signature below so that a report recalculates wherever
 * it was made; without it only the quick card did. Nothing here is written by a recalculation. A
 * summary's figures are worked out on this side and are never an input.
 */
function progressInputs(a: ActivitySummary): string {
  if (a.type === 'WBS_SUMMARY') return '';
  return [
    a.percentComplete,
    a.actualStart,
    a.actualFinish,
    a.remainingDurationMinutes,
    a.resumeDate,
  ].join(',');
}

/**
 * The single source of a plan surface's route-composed orchestration — every query, the
 * gating matrix, and the TSLD edit callbacks (create / reposition / link / auto-arrange /
 * refresh) that compose a mutation + authoritative recalc across features (ADR-0026 §8).
 *
 * Extracted from `PlanDetailScreen` so the legacy stacked page and the canvas-first
 * `PlanWorkspace` (ADR-0030) render the **same** behaviour from one implementation — the
 * flag only chooses the layout, never the logic. The callbacks are lifted verbatim; this
 * hook adds no new behaviour.
 */
export function usePlanWorkspaceModel(orgSlug: string, planId: string) {
  const role = useOrgRole(orgSlug);
  const session = useSession();
  const currentUserId = session.data?.user.id;
  // The edit-lock "pen" (ADR-0028): schedule editing needs the role AND holding the pen.
  const pen = usePlanPen(orgSlug, planId, currentUserId);
  const canWrite = canManageHierarchy(role); // role only — plan metadata + baselines
  // Notes (ADR-0046) are collaborative annotations: Contributor upward may write, and unlike schedule
  // editing they are NOT pen-gated (the progress precedent). Role-only, like `canWrite`.
  const canWriteNotesValue = canWriteNotes(role);
  // The on-canvas schedule model (activities/dependencies/positions/recalculate) is
  // additionally pen-gated: a Planner must hold the pen to edit it (spec §3.1 / ADR-0028).
  const { canEditSchedule, canRecalc, canProgress, penReadOnly } = derivePlanGating({
    holdsPen: pen.holdsPen,
    canWrite,
    canProgress: canReportProgress(role),
    canCalculate: canCalculateSchedule(role),
  });
  const penHolder = pen.status?.holder ?? null;
  const refuseSchedule = useCallback(
    (action: string, form?: 'reason' | 'ask') =>
      scheduleRefusal({ canEditSchedule, penReadOnly }, penHolder, action, form),
    [canEditSchedule, penReadOnly, penHolder],
  );
  const [editing, setEditing] = useState(false);
  // The canvas-axis-aligned **resource-view** lens (Stage E, ADR-0049):
  // an ephemeral, session-local open flag toggled from the `resource-view` toolbar item, exactly like the
  // other Look-row lenses.
  const [resourceViewOpen, setResourceViewOpen] = useState(false);
  const toggleResourceView = useCallback(() => setResourceViewOpen((open) => !open), []);
  // The on-canvas **over-allocation highlight** mode (Stage E M2, spec `docs/specs/canvas-resource-view/`):
  // an ephemeral, session-local flag toggled from the
  // `over-allocation` toolbar item that flags bars carrying the engine-owned levelling over-allocation
  // flags (ADR-0041) — its own mode, independent of whether the demand strip is open.
  const [overAllocationHighlight, setOverAllocationHighlight] = useState(false);
  const toggleOverAllocation = useCallback(() => setOverAllocationHighlight((on) => !on), []);
  const [logicActivity, setLogicActivity] = useState<ActivitySummary | undefined>(undefined);
  // The activity targeted by the floating selection bar's Edit / Delete actions (ADR-0031). Held as
  // ids (not the row) so a 409 retry re-derives the current version from the live query — the shared
  // `ActivityCrudDialogs` renders the edit/delete dialogs from these, so the canvas and the table
  // trigger the same host-owned dialogs (ADR-0026 §8: the canvas imports no other feature).
  const [editActivityId, setEditActivityId] = useState<string | null>(null);
  const [deleteActivityId, setDeleteActivityId] = useState<string | null>(null);
  const onDeleteActivity = useCallback((a: ActivitySummary) => setDeleteActivityId(a.id), []);

  // The summary targeted by **Dissolve** (WBS improvements M2). Deliberately its own state rather
  // than a mode on `deleteActivityId`: the two confirmations say opposite things about the work
  // underneath, and sharing one slot is how they would end up sharing one sentence.
  const [dissolveActivityId, setDissolveActivityId] = useState<string | null>(null);
  const onDissolveSummary = useCallback((a: ActivitySummary) => setDissolveActivityId(a.id), []);
  // The summary targeted by **Duplicate band** (`docs/specs/activity-copy-paste/` M2). Its own
  // state for the same reason Dissolve has its own: the two confirmations describe opposite fates
  // for the work underneath, and one slot is how they would end up sharing one sentence.
  const [duplicateBandId, setDuplicateBandId] = useState<string | null>(null);
  const onDuplicateBand = useCallback((a: ActivitySummary) => setDuplicateBandId(a.id), []);
  /**
   * An activity the canvas should select and scroll to, set by a completed duplicate or paste.
   *
   * A **one-shot request** rather than a mirror of the selection: the canvas owns its selection and
   * reports it outward (`onSelectionChange`), so a second inbound source of truth would fight it —
   * every arrow-key move would be pulled back. The panel clears this the moment it honours it.
   */
  const [revealActivityId, setRevealActivityId] = useState<string | null>(null);
  // Whether honouring that request leaves keyboard focus where the planner has it. A duplicate or
  // paste is asked for from a menu or a dialog that has just closed, so landing in the diagram is
  // right; an undo is pressed from the toolbar (or the keyboard) and must not be moved off it.
  const [revealKeepsFocus, setRevealKeepsFocus] = useState(false);
  // The activity the last undo/redo asked the Gantt to bring into view (undo-redo M4). Its scroll hangs
  // off a prop that must persist across the re-render that expands a collapsed ancestor, so it is
  // withdrawn by the Gantt once it has actually scrolled (`onUndoRevealHandled`), not on a timer — and
  // only honoured while that activity is still the selection.
  const [undoRevealId, setUndoRevealId] = useState<string | null>(null);
  const onRevealHandled = useCallback(() => {
    setRevealActivityId(null);
    setRevealKeepsFocus(false);
  }, []);
  const onUndoRevealHandled = useCallback(() => setUndoRevealId(null), []);
  const onUndoReveal = useCallback((activityId: string) => {
    setRevealKeepsFocus(true);
    setRevealActivityId(activityId);
    setUndoRevealId(activityId);
  }, []);
  /**
   * The tabbed editor's open intent (ADR-0060 §7, M5) — the ONE piece of state the three entry
   * points (**Edit**, **Report progress**, **Steps**) now share, replacing the three that could
   * drift. `null` ⇒ closed. Flag-off it is never set: each opener below falls back to the legacy
   * per-dialog state, so the old surface is byte-for-byte what it was.
   */
  const [editorIntent, setEditorIntentState] = useState<ActivityEditorIntent | null>(null);

  /**
   * Setting an intent opens the editor. It no longer asks a shell to reveal anything: the editor is
   * a modal dialog again (ADR-0101), so `open` is the whole story, as it was before Graphite M6.
   *
   * The ADR-0099 M10 note this replaces is worth keeping in one line, because it records a real
   * hole a journey found and the reason the ask lived on this funnel: Escape collapsed the drawer
   * without clearing the intent, so `open` was already `true` when the planner reopened the editor
   * from the row menu, and the menu item did nothing at all. A modal has no such state to get out
   * of step with — closing it clears the intent — which is one of the reasons a dialog suits an
   * editor that four entry points share.
   */
  const setEditorIntent = useCallback((next: ActivityEditorIntent | null) => {
    setEditorIntentState(next);
  }, []);

  const onEditActivity = useCallback(
    (a: ActivitySummary) => setEditorIntent(openActivityEditor(a, 'edit')),
    [setEditorIntent],
  );
  // The **Logic** entry point, shared by the canvas selection bar, the canvas keyboard (Enter on a
  // focused bar), the row menu and the bottom panel. It opens the editor's Logic tab.
  const onOpenLogic = useCallback(
    (a: ActivitySummary) => setEditorIntent(openActivityEditor(a, 'logic')),
    [setEditorIntent],
  );
  // Toolbar **Add note** (quick-wins F4/U4): opens the editor's Notes tab, which IS the notes surface.
  const revealActivityNotes = useCallback(
    (activity: ActivitySummary) => setEditorIntent(openActivityEditor(activity, 'notes')),
    [setEditorIntent],
  );
  // Plan notes right-side drawer (entry-route win 1): the open flag the toolbar **Comments** button
  // toggles (`revealComments`) and the drawer's Close button clears.
  const [notesOpen, setNotesOpen] = useState(false);
  // **Resources** is a tab of the one editor rather than a dialog of its own.
  const onResourcesActivity = useCallback(
    (a: ActivitySummary) => setEditorIntent(openActivityEditor(a, 'resources')),
    [setEditorIntent],
  );
  /**
   * Open the editor **where a conflict actually lives** (ADR-0094 M4) — the route behind the
   * selection bar's conflict remedy: the tab that holds the offending field.
   */
  const onOpenActivityEditorAt = useCallback(
    (a: ActivitySummary, at: 'constraint' | 'resources') =>
      setEditorIntent(openActivityEditor(a, at)),
    [setEditorIntent],
  );
  // **Steps** is not a dialog of its own: it opens the editor's Progress tab with focus on the
  // Weighted-steps panel, beside the physical % it overrides (ADR-0060 §7). It held its own id and
  // its own dialog until `VITE_ACTIVITY_EDITOR_TABS` retired (ADR-0089) and there was no longer a
  // second surface for it to open.
  const onStepsActivity = useCallback(
    (a: ActivitySummary) => setEditorIntent(openActivityEditor(a, 'steps')),
    [setEditorIntent],
  );
  // The canvas selection lifted to the workspace (toolbar quick-wins F0, spec
  // `docs/specs/toolbar-quick-wins/`): the TSLD panel reports its selection here so the main toolbar's
  // selection-aware items (Update progress / Add note / Follow logic) can read it — mirroring
  // the `editActivityId`/`deleteActivityId` precedent. Held as an id; the resolved row is derived below
  // from the live query so it clears when the row is deleted. Nothing else reads it until a row is selected.
  const [selectedActivityId, setSelectedActivityId] = useState<string | null>(null);
  const onSelectionChange = useCallback((id: string | null) => setSelectedActivityId(id), []);
  // The canvas's PLURAL selection, lifted for `Ctrl+C` (`docs/specs/activity-copy-paste/` M3). Held
  // in a ref rather than state: its only consumer is a keydown handler, so storing it in state would
  // re-render the whole workspace on every selection transition — including marquee drags, which
  // emit one per frame — to feed something that reads it lazily and renders nothing.
  const pluralSelectionRef = useRef<readonly string[]>([]);
  // Whether that selection is PLURAL, as reactive state — the one bit of it a renderer needs.
  // `buildSelectionBarContext` returns null above one (ADR-0080: the bulk bar replaces the singular
  // one rather than joining it), and the Gantt's bar hard-coded `selectionCount: 1`, so selecting
  // several on the canvas and switching view offered single-activity actions on one of them — the
  // ADR-0093 inconsistency this repository has now corrected twice, re-introduced in a third view.
  //
  // A BOOLEAN rather than the count, which is what makes it affordable: a marquee emits a new
  // selection every frame, and `setState` with an unchanged value is a bail-out, so a drag across
  // forty bars re-renders the workspace once — when it crosses one — instead of once per frame.
  // That is the cost the ref above exists to avoid, kept.
  const [pluralSelectionActive, setPluralSelectionActive] = useState(false);
  const onPluralSelectionChange = useCallback((ids: readonly string[]) => {
    pluralSelectionRef.current = ids;
    setPluralSelectionActive(ids.length > 1);
  }, []);
  // The app clipboard (M3). A ref for the same reason: nothing renders from it, and re-rendering the
  // workspace on a copy would be a visible cost for an invisible change. Its lifetime is the plan's:
  // `PlanDetailScreen` keys the whole workspace by plan, so a switch remounts this model and the ref
  // starts empty — the ADR-0048 history lifetime, mirrored deliberately rather than coincidentally.
  // The paste's `planId` check is the backstop if that remount is ever lost.
  const clipboardRef = useRef<ClipboardContents | null>(null);
  // The toolbar's **Update progress…** action (F3) and the canvas selection bar's **Report
  // progress** both open the editor's Progress tab — where the reported % sits beside the measure
  // it does NOT control (ADR-0060 §7). Each held its own id and its own dialog until
  // `VITE_ACTIVITY_EDITOR_TABS` retired (ADR-0089).
  const onProgressActivity = useCallback(
    (a: ActivitySummary) => setEditorIntent(openActivityEditor(a, 'progress')),
    [setEditorIntent],
  );

  const plan = usePlan(orgSlug, planId);
  const project = useProject(orgSlug, plan.data?.projectId ?? '');
  const client = useClient(orgSlug, project.data?.clientId ?? '');
  // Shares the activities cache with the table (same query key); used to populate the
  // logic-editor's add picker and the TSLD canvas.
  const activities = useActivities(orgSlug, planId);
  // The plan's dependency edges — drawn as logic lines on the TSLD canvas.
  const dependencies = usePlanDependencies(orgSlug, planId);
  // The calendars offered by the plan and activity calendar pickers (read for every member): the
  // set usable in this plan's PROJECT — its own calendars plus every organisation one (ADR-0053
  // §1), which is precisely what the API's write guard accepts here. That resolution lives in the
  // calendars feature; this composer only supplies the project. (It was selected by
  // `VITE_LIBRARY_SCOPING` until ADR-0088 D3 retired that flag; flag-off read the org library.)
  const calendars = usePlanScopedCalendars(orgSlug, plan.data?.projectId ?? '');
  // The plan's working-day calendar (mask + holiday exceptions) drives the TSLD's non-working
  // shading. The mask comes from the already-loaded list; the exceptions from the (cached) detail.
  const planCalendarId = plan.data?.calendarId ?? null;
  const calendarDetail = useCalendar(orgSlug, planCalendarId ?? '');
  const tsldCalendar = useMemo(() => {
    const mask =
      calendars.data?.find((c) => c.id === planCalendarId)?.workingWeekdays ??
      calendarDetail.data?.workingWeekdays;
    if (mask == null) return null;
    const exceptions = new Map<string, boolean>(
      (calendarDetail.data?.exceptions ?? []).map((e) => [e.date, e.isWorking]),
    );
    return { workingWeekdays: mask, exceptions };
  }, [calendars.data, calendarDetail.data, planCalendarId]);
  // Today as a local calendar day (`YYYY-MM-DD`), for the TSLD's "today" marker — resolved here so
  // the diagram does no wall-clock math. `useNow` bumps a counter
  // every 60s (paused while the tab is hidden) so this — and `todayFraction` below — re-derive
  // instead of freezing at whatever instant the plan happened to mount, which is what made the
  // pre-existing integer marker go stale across a session left open past midnight.
  useNow(60_000);
  const now = new Date();
  const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // The viewer-local time-of-day fraction (F6a), so the Today marker sits at its time of day.
  const todayFraction = todayDayFraction(now.getTime(), now.getTimezoneOffset());
  // Variance vs the plan's active baseline (M7). The route composes it and passes a
  // per-activity map into the activities table, so that feature imports no baseline code.
  const variance = useBaselineVariance(orgSlug, planId);
  const varianceByActivityId = useMemo(() => {
    if (!variance.data || variance.data.summary.baselineId === null) return undefined;
    return new Map<string, BaselineVarianceRow>(
      variance.data.rows.map((row) => [row.activityId, row]),
    );
  }, [variance.data]);
  const canManageLogic = canEditSchedule; // dependency write is pen-gated schedule editing

  /**
   * The tabbed editor's per-scope write gate (ADR-0060 §6), derived **once** here and handed to
   * every host — the workspace's editor and both `ActivitiesTable` mounts. That is the point: the
   * role/pen split cannot be reconstructed from `canEditSchedule` alone (it has already fused the
   * two), so a host given only that boolean would have to guess which sentence to show, and would
   * eventually guess differently from its sibling. Deriving it where both inputs still exist makes
   * the divergence impossible rather than merely unlikely.
   */
  const activityEditorGating = useMemo(
    () =>
      deriveActivityEditorGating({
        holdsPen: pen.holdsPen,
        canWrite,
        canProgress,
        // The server's own answer, because the activity DTO returns `null` for both "unset" and
        // "not permitted" (TECH_DEBT #62). Falls back to the role only against an API that predates
        // the field (the two apps release separately, ADR-0027) — sound while `cost:read` and
        // `activity:update` share a role set, which `org-permissions.spec.ts` asserts.
        canReadCost: plan.data?.canReadCost ?? canWrite,
        // Who holds the pen, when it is not this reader (`docs/TECH_DEBT.md` #115). Without it the
        // refusal says "Start editing to …" to somebody whose screen shows **Request control** and
        // no Start-editing button — naming a control they do not have. The pen layer already knows
        // (`lock-view.ts` reads the same `status.holder`), so this is threading, not new data.
        holder: pen.status?.holder ?? null,
      }),
    [pen.holdsPen, canWrite, canProgress, plan.data?.canReadCost, pen.status?.holder],
  );

  // Per-activity note counts for the activities-table row badge (ADR-0046), route-composed like
  // `varianceByActivityId` — ONE batch query for the whole table (never per-row).
  const noteCounts = useActivityNoteCounts(orgSlug, planId, true);
  const noteCountByActivityId = useMemo(() => {
    if (!noteCounts.data) return undefined;
    return new Map<string, number>(noteCounts.data.map((entry) => [entry.activityId, entry.count]));
  }, [noteCounts.data]);

  // Resolve the lifted selection / progress target from the live query (toolbar quick-wins F0/F3), so
  // each carries the current `version` and becomes undefined the moment its row is deleted — the
  // selection-aware toolbar items then re-disable and the progress dialog closes, with no extra effect.
  const selectedActivity = useMemo(
    () =>
      selectedActivityId
        ? (activities.data ?? []).find((a) => a.id === selectedActivityId)
        : undefined,
    [selectedActivityId, activities.data],
  );
  // **Float paths** (audit F4) — the ranked driving chains into one activity.
  // Hosted here rather than in either view because the emphasis id-set it derives is handed to BOTH
  // the canvas and the Gantt: two derivations of "which activities are on the path" would differ
  // eventually, and only in a screenshot or a printed programme (the ADR-0063 `wbs-band-source`
  // rule). Its query is `enabled`-gated on the panel being open with a target, so a closed panel
  // costs nothing — this endpoint runs a full `computeSchedule` per request.
  const floatPaths = useFloatPathsPanel({
    orgSlug,
    planId,
    activities: activities.data ?? [],
    planCalendarId: plan.data?.calendarId ?? null,
    calendars: calendars.data ?? [],
    selectedActivityId,
  });

  // The resolved Steps-dialog target (entry-route), derived from the live query like the resources/
  // progress targets — closes the dialog the moment its activity is deleted.

  // Unified auto-recalc (ADR-0032 M3): any structural edit — from
  // the canvas *or* the activities table — triggers a coalesced recalculation, so the canvas plots
  // new/changed rows without a manual Recalculate. Enabled only when a recalc could succeed (role +
  // pen + a start date); guarded live at fire time. Recalc failures announce (rare). The manual
  // button becomes `flush()`.
  const announce = useAnnounce();
  // Undo/redo command stack (ADR-0048). Records the inverse of each structural edit. The store is
  // keyed on `planId` so switching plans resets history.
  const bulkDeleteActivities = useBulkDeleteActivities(orgSlug, planId);
  const restoreDeleteBatch = useRestoreDeleteBatch(orgSlug, planId);
  const editHistory = usePlanEditHistory(planId);
  // Undo/redo user-visible surface (ADR-0048 M3): wraps the store with the replay
  // contract (ADR-0176: a step that cannot apply is set aside + refetch; 423 → the shared pen
  // contract, history kept) and the success announcements. Shared by the toolbar controls + keybindings (the SAME store the
  // recording seams above push onto).
  // What a press came to, held for the dock strip (undo-redo M1) — a sibling of the wrapper rather
  // than part of its return value, so a press does not rebuild the toolbar-context memo.
  const historyResult = useHistoryResult(editHistory, planId);
  const plainUndoRedo = usePlanUndoRedo({
    history: editHistory,
    orgSlug,
    planId,
    announce,
    onResult: historyResult.post,
    onReveal: onUndoReveal,
    onLockLost: pen.onWriteRejected,
    // `autoRecalc` is declared just below; the callback only runs on a replay, long after render.
    onReplayed: () => autoRecalc.notify(),
  });
  /**
   * Bumped when a recalculation hold expires (ADR-0064 T7) — the canvas drops any open link pick,
   * because the bars are about to move and a pick taken against the old positions is no longer the
   * pick the planner made. A counter rather than a boolean: the canvas needs "this is a new
   * request", not "a request is outstanding".
   */
  const [dropLinkPickSignal, setDropLinkPickSignal] = useState(0);
  const autoRecalc = usePlanAutoRecalc(orgSlug, planId, {
    enabled: canRecalc && plan.data?.plannedStart != null,
    onMessage: announce,
    onHoldExpired: () => {
      setDropLinkPickSignal((n) => n + 1);
      announce(
        'Schedule recalculated — the unfinished link was dropped. Pick the predecessor again.',
      );
    },
  });
  const batchPositions = useBatchPositions(orgSlug, planId);
  const writeSwimlaneLanesMutation = useWriteSwimlaneLanes(orgSlug, planId);
  const queryClient = useQueryClient();
  // The swimlane picture auto-resolve reads (swimlanes M2-T5). It exists only for a plan with
  // swimlanes — hand-made, or from the WBS (M3) — that the planner can write (`swimlanePictureOn`, the
  // same gate the scene uses); otherwise nothing is fetched and auto-resolve is the plain one. Once
  // on, the list is wanted even when the lens is not showing it, because an edit made in one picture
  // can overlap bars in the other; it is the scene's own query, so one fetch.
  const swimlaneSource = plan.data?.swimlaneSource ?? 'NONE';
  const swimlaneLevel = plan.data?.swimlaneWbsLevel ?? null;
  const swimlaneCodeTypeId = plan.data?.swimlaneCodeTypeId ?? null;
  const swimlanePicture = swimlanePictureOn({
    source: swimlaneSource,
    level: swimlaneLevel,
    codeTypeId: swimlaneCodeTypeId,
    canEdit: canEditSchedule,
  });
  // The list is only a hand-made plan's; a WBS plan's swimlanes are read from the activities.
  const swimlaneList = useSwimlanes(
    orgSlug,
    planId,
    swimlanePicture && swimlaneSource === 'MANUAL',
  );
  // A code source's type, values and lanes: the scene's own queries (one fetch each), enabled here too
  // because auto-resolve reads them from the cache at settle time.
  const codeSource = useCodeSwimlaneSource({
    orgSlug,
    planId,
    codeTypeId: swimlanePicture && swimlaneSource === 'ACTIVITY_CODE' ? swimlaneCodeTypeId : null,
    activities: activities.data,
  });
  const readSwimlaneInput = (): SwimlaneInput | null =>
    swimlanePictureInput({
      on: swimlanePicture,
      source: swimlaneSource,
      level: swimlaneLevel,
      code: codeSource,
      list:
        queryClient.getQueryData<SwimlaneSummary[]>(swimlaneKeys.byPlan(orgSlug, planId)) ??
        swimlaneList.data,
      activities:
        queryClient.getQueryData<ActivitySummary[]>(activityKeys.listByPlan(orgSlug, planId)) ??
        activities.data,
    });
  /**
   * **An edit moves only the bar that caused it** (NetPoint-layout M3, ADR-0153). Every planner
   * command that can change a drawn span calls `autoResolve.begin(subjects)` BEFORE its write; the
   * hook resolves any overlap the edit created once the recalculation settles, as its own undo step.
   * `use-auto-resolve.census.structural.test.ts` holds every command constructor to that.
   *
   * It reads the activities list from the query cache rather than `activities.data`: the settle it
   * reacts to is the moment the recalculation's refetch has landed IN THE CACHE, and a render that
   * has not caught up yet would hand it the dates the recalculation replaced.
   */
  const readCachedActivities = (): readonly ActivitySummary[] | undefined =>
    queryClient.getQueryData<ActivitySummary[]>(activityKeys.listByPlan(orgSlug, planId)) ??
    activities.data;
  /**
   * **A bar you placed stays put, and an edit that leaves it behind offers to let it follow**
   * (ADR-0216). It rides on the same snapshot lifecycle as the overlap resolution: `beginLayoutEdit`
   * takes both, a replay drops both, and the offer is decided once the resolution has recorded its
   * own step, so it binds to the step actually on top.
   */
  const followOffer = useFollowLogicOffer({
    enabled: canEditSchedule,
    settled: autoRecalc.settled,
    pendingEdits: autoRecalc.pendingEdits,
    isWriting: () => queryClient.isMutating() > 0,
    readActivities: readCachedActivities,
    history: editHistory,
    announce,
  });
  /**
   * **The whole-plan offer** (ADR-0216 D6): the standing counterpart of the edit offer, read from the
   * live list. It shares the edit offer's write (`followLogicRowsWrite`) and its phases, not its
   * snapshot lifecycle.
   */
  const followPlan = useFollowPlanOffer({
    enabled: canEditSchedule,
    planId,
    activities: activities.data,
    settled: autoRecalc.settled,
    pendingEdits: autoRecalc.pendingEdits,
    history: editHistory,
    announce,
    userId: currentUserId,
  });
  const autoResolve = useAutoResolveOverlaps({
    enabled: canEditSchedule,
    settled: autoRecalc.settled,
    pendingEdits: autoRecalc.pendingEdits,
    readActivities: readCachedActivities,
    isWriting: () => queryClient.isMutating() > 0,
    batchPositions: batchPositions.mutateAsync,
    readSwimlaneInput,
    writeLayouts: writeSwimlaneLanesMutation.mutateAsync,
    history: editHistory,
    announce,
    onWriteRejected: pen.onWriteRejected,
    afterResolve: followOffer.evaluate,
  });
  const beginAutoResolve = autoResolve.begin;
  const beginFollowOffer = followOffer.begin;
  const beginLayoutEdit = useCallback(
    (subjects: Iterable<string>): void => {
      beginAutoResolve(subjects);
      beginFollowOffer();
    },
    [beginAutoResolve, beginFollowOffer],
  );
  const writeProgress = useWriteActivityProgress(orgSlug, planId);
  const writeProgressAsync = writeProgress.mutateAsync;
  /** Record a progress report on the undo stack. Only the holder of the edit control has one. */
  const recordProgress = useCallback(
    (before: ActivitySummary, after: ActivitySummary): void => {
      // After the write and still a true "before", for the reason `recordActivityUpdate` gives.
      beginLayoutEdit([after.id]);
      editHistory.record(progressCommand({ write: writeProgressAsync, before, after }));
    },
    [editHistory, writeProgressAsync, beginLayoutEdit],
  );
  const progressFollow = useProgressFollow({
    orgSlug,
    planId,
    plan: plan.data,
    canRecalc,
    ownRecalculations: autoRecalc.settled,
    recalculating: autoRecalc.isPending,
    notify: autoRecalc.notify,
    record: recordProgress,
    announce,
  });
  const saveProgressUpdate = useSaveProgressUpdate(orgSlug, planId);
  const saveProgressUpdateAsync = saveProgressUpdate.mutateAsync;
  const followOwnSave = progressFollow.followOwnSave;
  /** After the weekly sheet saves: one step on the undo stack, and one recalculation. */
  const onProgressUpdateSaved = useCallback(
    (saved: {
      before: ActivitySummary[];
      after: ActivitySummary[];
      dataDate: { before: string; after: string } | null;
    }): void =>
      followOwnSave(() => {
        beginLayoutEdit(saved.after.map((row) => row.id));
        editHistory.record(progressUpdateCommand({ write: saveProgressUpdateAsync, ...saved }));
      }),
    [followOwnSave, beginLayoutEdit, editHistory, saveProgressUpdateAsync],
  );
  const updateDrafts = useUpdateDrafts();
  const resolveLayoutNow = autoResolve.resolveNow;
  /**
   * The undo/redo every surface calls, with the replay noted first. A replay restores a recorded
   * state; resolving an overlap against it would move a bar the planner has just asked to have
   * back (spec §4.4, "never during replay"). Wrapped HERE, once, because the toolbar, the
   * keybindings and the dock notices all reach undo through `model.undoRedo` — a guard inside one
   * of them is how the others come to resolve against a replay.
   */
  const noteResolveReplay = autoResolve.noteReplay;
  const noteFollowReplay = followOffer.noteReplay;
  const noteFollowPlanReplay = followPlan.noteReplay;
  const noteReplay = useCallback((): void => {
    noteResolveReplay();
    noteFollowReplay();
    noteFollowPlanReplay();
  }, [noteResolveReplay, noteFollowReplay, noteFollowPlanReplay]);
  const undoRedo = useMemo(
    () => ({
      ...plainUndoRedo,
      undo: () => {
        noteReplay();
        plainUndoRedo.undo();
      },
      redo: () => {
        noteReplay();
        plainUndoRedo.redo();
      },
    }),
    [plainUndoRedo, noteReplay],
  );
  // Any structural edit — from the canvas, the activities table, or the logic editor — should
  // auto-recalc. Watching only the row *count* misses in-place edits that change the schedule
  // without adding/removing a row (a duration or constraint edit from the table — ux review), so we
  // key on a **scheduling-input signature**: each activity's duration/type/constraint/WBS-parent and
  // each dependency's type/lag. `parentId` is included because reparenting to (or out of) a
  // WBS_SUMMARY changes that summary's rollup dates, which are themselves engine-computed — without
  // this a WBS reassignment would silently never auto-recalc. Crucially this excludes the engine-
  // *computed* fields (early/late dates, floats, critical) that a recalc writes back, so a settled
  // recalc never re-triggers `notify()` — no loop. Layout-only `laneIndex` is excluded too (a lane
  // move needs no recalc; the canvas path already skips it). The canvas reposition/link callbacks
  // still `notify()` explicitly, which just coalesces with this. Baseline is taken on the first
  // *loaded* (non-pending) observation, so opening a plan never fires a gratuitous recalc.
  //
  // **`visualStart` joined the signature at one-planning-surface M-F, and its absence was a
  // regression the collapse introduced rather than an old gap.** A hand-placement IS a scheduling
  // input — it is what Pass 2 solves from — so it belongs here on the rule this comment already
  // states; what kept it out was that it used to be a VISUAL-mode-only field.
  //
  // The net this signature casts is what used to catch **undo**, and it is no longer the only thing:
  // a successful undo/redo now calls `notify()` itself (`onReplayed`, above), because the signature
  // cannot see every field an inverse restores — a sub-day duration, a lag in minutes or a calendar
  // change leaves it unchanged, so those undos never recalculated. It still matters for the
  // `visualStart` case below, which it catches on its own. Lane-only replays (`affectsSchedule:
  // false`) are the one kind that does not notify.
  //
  // Before the collapse a drag wrote an `SNET`, which is watched two fields to
  // the left, so undoing one changed the signature and the recalculation followed. After it a drag
  // writes a `visualStart`, which was watched by nothing, so `PATCH …/activities/placements`
  // restored the INPUT and left `visualEffectiveStart` describing the edit just reversed.
  //
  // Measured on a real plan before the fix: three bars dragged and undone read `visualStart: null`
  // on all three — undo fired and was correct — with `visualEffectiveStart` still a day late on all
  // three, so the bars stayed where they had been dragged. `e2e-multi-select` is what found it, and
  // only because its assertion stopped polling `earlyStart`, which the drag no longer moves.
  //
  // No loop: this is an input the planner writes, not an engine-computed column a recalculation
  // writes back — which is the discriminator the paragraph above already draws.
  const structureSignature = useMemo(() => {
    const acts = (activities.data ?? [])
      .map(
        (a) =>
          `${a.id}:${a.type}:${a.durationDays}:${a.constraintType ?? ''}:${a.constraintDate ?? ''}:${a.parentId ?? ''}:${a.visualStart ?? ''}:${progressInputs(a)}`,
      )
      .sort()
      .join('|');
    const deps = (dependencies.data ?? [])
      .map((d) => `${d.id}:${d.type}:${d.lagDays}`)
      .sort()
      .join('|');
    // The data date is the day everything is scheduled from, so moving it is a scheduling edit too.
    return `${acts}##${deps}##${plan.data?.plannedStart ?? ''}`;
  }, [activities.data, dependencies.data, plan.data?.plannedStart]);
  const structureSizeRef = useRef<string | null>(null);
  useEffect(() => {
    if (activities.isPending || dependencies.isPending) return; // wait for a real loaded baseline
    if (structureSizeRef.current === null) {
      structureSizeRef.current = structureSignature;
      return;
    }
    if (structureSizeRef.current !== structureSignature) {
      structureSizeRef.current = structureSignature;
      autoRecalc.notify();
    }
  }, [structureSignature, activities.isPending, dependencies.isPending, autoRecalc]);

  // TSLD create-by-drag (M2): the route composes the create + recalc so the canvas imports
  // no other feature (ADR-0026 §8). A drag becomes a 1-day-min TASK **hand-placed** at the dropped
  // day, then the authoritative recalc lands its dates. (It read "pinned … with an SNET
  // constraint" until the M-J gate pass — true of the code M-F-T3 deleted, and contradicted
  // twenty lines below by the block that describes what replaced it.)
  const createPlacedActivity = useCreatePlacedActivity(orgSlug, planId);
  // Delete, used by the undo/redo inverses (ADR-0048 M2): undoing a create deletes it. The
  // full-definition CREATE that undoing a delete used to need is gone with `docs/TECH_DEBT.md` #92 —
  // the inverse is now the id-stable batch restore, so there is nothing left here to re-create.
  const createClone = useCreateClonedActivity(orgSlug, planId);
  const cloneCarriage = useCloneCarriage(orgSlug);
  const writeClonedCodes = useWriteActivityCodes(orgSlug, planId);
  const deleteActivity = useDeleteActivity(orgSlug, planId);
  // The writes the undo history replays for the records beside the bar (undo-redo M3). Each is a
  // plain mutation hook the history calls through `mutateAsync`; the surfaces that make the forward
  // writes have their own observers and report what landed through the `record*` seams below.
  const updateParents = useReparentActivities(orgSlug, planId);
  const dissolveSummary = useDissolveSummaryInSwimlanes(orgSlug, planId);
  const replaceSteps = useReplaceActivityStepsOn(orgSlug, planId);
  const createAssignmentOn = useCreateAssignmentOn(orgSlug, planId);
  const updateAssignment = useUpdateAssignment(orgSlug, planId);
  const deleteAssignment = useDeleteAssignment(orgSlug, planId);
  const createCrossPlanLink = useCreateCrossPlanLink(orgSlug);
  const deleteCrossPlanLink = useDeleteCrossPlanLink(orgSlug);
  const onTsldCreate = async (input: TsldCreateInput): Promise<TsldCreateOutcome> => {
    // Post-M1 every saved plan has a mandatory start (ADR-0033 M1), so the ADR-0032 "first draw pins
    // the start to today" special-case is gone — a plan can't exist start-less. This guard is now
    // purely defensive (the plan's data simply hasn't loaded yet); the canvas isn't drawable until it
    // has, so a draw here is a no-op rather than an error.
    const plannedStart = plan.data?.plannedStart;
    if (!plannedStart) return { recalcConflict: null };
    // The create must land first (this throw keeps the popover open with the error). Only
    // then recalc — a recalc failure is non-fatal: the row persisted, so we report the
    // conflict without re-prompting (never a second POST). The next recalc reconciles dates.
    // The draw kind (ADR-0032 M4): a task spans its dragged days; a milestone is a zero-duration
    // point (the canvas already collapsed the drag to a single day, and the API rejects a non-zero
    // milestone duration). The drop hand-places `visualStart` and writes **no implicit
    // constraint** (M-F-T3); recalc then lands the dates. The `EARLY` branch that pinned an SNET
    // at the start day is deleted with the mode: pinning a constraint was never what a planner
    // asked for by drawing a bar, it was how a plan with no placement column could remember a
    // position at all.
    // `startDay` is an AXIS day; a finish milestone's date is the day before the boundary it is
    // drawn on (#381, `lib/milestone-day.ts`), so a click lands the diamond where it was clicked.
    const dropDate = addCalendarDays(
      plannedStart,
      input.startDay - finishMilestoneDayShift(input.type),
    );
    const placedInput = {
      name: input.name,
      type: input.type,
      durationDays: isMilestoneType(input.type) ? 0 : input.endDay - input.startDay + 1,
      laneIndex: input.laneIndex,
      visualStart: dropDate,
      // Drawn in a swimlane: it joins that swimlane (nothing to send for "No swimlane"). By hand that
      // is its `swimlaneId`; from the WBS the swimlane IS a summary, so it is filed under it (SQ-5) and
      // the endpoint, which refuses a `swimlaneId` there, derives the membership from the parent. From
      // a code the swimlane IS a value, so the bar is created carrying it, in the one request: a create
      // then a codes write would leave a frame where the new bar sits in "No <type>" (M4, §5.4).
      ...(input.swimlane?.swimlaneId
        ? swimlaneSource === 'WBS'
          ? { parentId: input.swimlane.swimlaneId }
          : swimlaneSource === 'ACTIVITY_CODE'
            ? swimlaneCodeTypeId === null
              ? {}
              : {
                  codes: [
                    { codeTypeId: swimlaneCodeTypeId, codeValueId: input.swimlane.swimlaneId },
                  ],
                }
            : { swimlaneId: input.swimlane.swimlaneId }
        : {}),
    };
    // Before the write, so the new bar is "not in S0" and rule 1 can move it (ADR-0153).
    beginLayoutEdit([]);
    const created = await createPlacedActivity.mutateAsync(placedInput);
    autoResolve.addSubjects([created.id]);
    // Record the create for undo (ADR-0048 M2) — the single user edit, NOT the follow-up recalc.
    // Undo deletes the created activity; redo restores that delete's batch, so the id is stable and
    // later steps that name it stay valid (ADR-0176).
    editHistory.record(
      createActivityCommand({
        created,
        deleteActivity: deleteActivity.mutateAsync,
        restoreBatch: restoreDeleteBatch.mutateAsync,
      }),
    );
    // Drawn on the swimlane layout: the activity has joined its swimlane (the create carried it), and
    // its lane inside it is written now, with the swimlane's unplaced members, so nothing on screen
    // moves but the new bar. Not a second undo step — undoing the create deletes the row and its lane
    // rows go with it. Non-fatal like the recalc: the row persisted, and until the lane lands the
    // swimlane places it where its span fits.
    let laneConflict: string | null = null;
    if (input.swimlane) {
      try {
        const laned = await writeSwimlaneLanes(
          [{ id: created.id, lane: input.swimlane.lane }, ...input.swimlane.materialised],
          { label: `Add \u201c${created.name}\u201d` },
        );
        if (!laned.applied) laneConflict = NEW_BAR_LANE_NOTE;
      } catch {
        laneConflict = NEW_BAR_LANE_NOTE;
      }
    }
    // Canvas-first authoring (ADR-0032 M3): hand the recalc to the coalescer and return — the new
    // bar plots a beat later (the optimistic pending bar covers the gap).
    autoRecalc.notify();
    return { recalcConflict: laneConflict };
  };

  // TSLD free-2D reposition (M4): a body drag moves a bar in time and/or lane at once, reported
  // as the axes that changed. A day change hand-places `visualStart` at the drop + recalc (M2, and
  // this said "an SNET-at-new-start" until the M-J gate pass); a lane change is
  // a layout-only `laneIndex` write with NO recalc. Both go through the single-activity PATCH with
  // the live version (optimistic lock) — a stale version is a non-destructive conflict, never re-sent.
  const updateActivity = useUpdateActivity(orgSlug, planId);
  // The partial PATCH: the Make-milestone write, and every definition step's undo/redo — a step
  // writes only the fields it changed (ADR-0176), which the whole-form `updateActivity` cannot do.
  const patchActivityFields = useUpdateActivityFields(orgSlug, planId);
  const patchActivityFieldsAsync = patchActivityFields.mutateAsync;
  const repositionLane = useRepositionLane(orgSlug, planId);
  const setVisualStart = useSetActivityVisualStart(orgSlug, planId);
  // Dependency create/delete. `createDependency` backs the canvas link (onTsldLink); both also back the
  // undo/redo inverses (ADR-0048 M2) — undoing a link removes it, undoing a remove re-creates it.
  const createDependency = useCreateDependency(orgSlug);
  const deleteDependency = useDeleteDependency(orgSlug);

  /**
   * The three bulk operations the canvas's plural selection offers
   * (`docs/specs/canvas-multi-select/` M4).
   *
   * Assembled HERE rather than in the panel because this is where the mutations and the ADR-0048
   * command stack already live; the TSLD takes these as plain async functions rather than
   * reaching for the hooks (ADR-0026 §8 as amended: the canvas imports no feature).
   *
   * The gate is `canEditSchedule` — the same fused role+pen boolean every other authoring action
   * uses — with `penReadOnly` deciding which of the two sentences to show. A gate assembled a
   * second way here would eventually disagree with the toolbar beside it about whether the same
   * planner may write.
   */
  // The four mutations the memo below closes over, taken as plain functions FIRST.
  // `exhaustive-deps` reports the whole mutation object as missing when the same `.mutateAsync` is
  // read from more than one nested closure in a single memo — and depending on the objects would
  // rebuild this on every render, since `useMutation` returns a fresh result each time. Naming the
  // functions removes the member expression, so the deps say exactly what the memo actually uses.
  const batchPlacementsMutation = useBatchPlacements(orgSlug, planId);
  const bulkDelete = bulkDeleteActivities.mutateAsync;
  const restoreBatch = restoreDeleteBatch.mutateAsync;
  const createLink = createDependency.mutateAsync;
  // Taken as a plain function for the same `exhaustive-deps` reason as its siblings above.
  const batchPlacements = batchPlacementsMutation.mutateAsync;
  const writeLanes = writeSwimlaneLanesMutation.mutateAsync;
  const removeLink = deleteDependency.mutateAsync;
  // Destructured, not reached through `pen`, so the memo depends on the stable `useCallback` rather
  // than on the pen object — which is rebuilt on every 15-second status poll and would otherwise
  // rebuild every callback the canvas holds, four times a minute, for nothing.
  const { onWriteRejected } = pen;
  /**
   * **The one write for a lane move on the swimlane layout** (swimlanes M2-T4): the bars' lanes
   * inside their swimlanes — plus the swimlane when a bar crosses into another, and the swimlane's
   * unplaced members at the lanes they are drawn in (materialise on write) — as one all-or-nothing
   * batch and, for the bars the planner moved, one undo step. It sends **no `laneIndex`**: the
   * swimlane-free layout is not this write's to touch (SC-1), which is what makes turning swimlanes
   * off lossless.
   *
   * Versions are read from the query cache at the moment of the write, not from `activities.data`: a
   * drag that also moved the bar in time has just written it, and the closure still holds the version
   * before that.
   */
  // What the screen last drew, for the moment the cache has nothing (a plan whose list was evicted).
  const renderedActivities = useRef(activities.data);
  useEffect(() => {
    renderedActivities.current = activities.data;
  });
  const writeSwimlaneLanes = useCallback(
    async (
      placements: readonly SwimlaneLanePlacement[],
      options: {
        label: string;
        pressedAt?: number;
        /**
         * Return the undo step instead of recording it, so the caller can fold it with the time
         * write of the same gesture into one (`composeSteps`).
         */
        hold?: boolean;
        /** Versions the caller has just been handed by a write, which the cache may not show yet. */
        versions?: ReadonlyMap<string, number>;
      },
    ): Promise<{
      applied: boolean;
      conflict: string | null;
      refreshable?: boolean;
      command?: CheckableCommand;
    }> => {
      if (placements.length > PLACEMENTS_BATCH_MAX) {
        return {
          applied: false,
          conflict: tooManyToMoveReason(placements.length),
          refreshable: false,
        };
      }
      const rows =
        queryClient.getQueryData<ActivitySummary[]>(activityKeys.listByPlan(orgSlug, planId)) ??
        renderedActivities.current ??
        [];
      const byId = new Map(rows.map((r) => [r.id, r]));
      const positions: SwimlaneLaneRow[] = placements.flatMap((p) => {
        const version = options.versions?.get(p.id) ?? byId.get(p.id)?.version;
        return version === undefined
          ? []
          : [
              {
                id: p.id,
                version,
                swimlane: {
                  ...(p.swimlaneId !== undefined ? { swimlaneId: p.swimlaneId } : {}),
                  laneIndex: p.lane,
                },
              },
            ];
      });
      // Never write a smaller batch than the one asked for: a bar missing from the list is a plan that
      // has changed under the move, and the planner is told so rather than shown a partial one.
      if (positions.length < placements.length) {
        return { applied: false, conflict: ROWS_GONE_REASON };
      }
      try {
        const saved = await writeLanes({ positions });
        const moved = placements.flatMap((p) =>
          p.from === undefined ? [] : [{ p, from: p.from }],
        );
        if (moved.length === 0) return { applied: true, conflict: null };
        const command = swimlaneLanesCommand({
          writeLanes,
          before: moved.map(({ p, from }) => ({
            id: p.id,
            swimlaneId: from.swimlaneId,
            lane: from.lane,
          })),
          after: moved.map(({ p, from }) => ({
            id: p.id,
            swimlaneId: p.swimlaneId !== undefined ? p.swimlaneId : from.swimlaneId,
            lane: p.lane,
          })),
          saved,
          label: options.label,
        });
        if (options.hold) return { applied: true, conflict: null, command };
        // layout-exempt: the swimlane model places the bar on a lane that is free at its span
        // before this writes, a lane-only write never settles, and it sends no `laneIndex`, so the
        // swimlane-free picture cannot gain an overlap from it either. Both pictures are
        // therefore clear without a resolution (swimlanes M2-T5 revisited this and kept it). Evidence:
        // `swimlane-lanes.test.ts` ("takes the dropped lane … when it is free", "goes on to the next
        // free lane", "never carries a swimlane-free laneIndex") and `use-swimlane-lanes.test.ts`
        // ("never a swimlane-free laneIndex (SC-1)").
        editHistory.record(
          command,
          options.pressedAt !== undefined ? { at: options.pressedAt } : undefined,
        );
        return { applied: true, conflict: null };
      } catch (err) {
        // The refusals every other lane write already handles, for the same reasons: a peer taking
        // the pen is not a conflict to banner, and a stale version means nothing was written.
        if (onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
        if (err instanceof ApiFetchError && err.status === 409) {
          return { applied: false, conflict: MOVE_CONFLICT };
        }
        throw err;
      }
    },
    [queryClient, orgSlug, planId, writeLanes, editHistory, onWriteRejected],
  );
  const bulkOperations = useMemo(
    () => ({
      gate: {
        writable: canEditSchedule,
        reason: canEditSchedule ? null : refuseSchedule('change this plan'),
      },
      deleteMany: async (rows: readonly ActivitySummary[]): Promise<void> => {
        if (rows.length === 0) return;
        const activities = rows.map((a) => ({ id: a.id, version: a.version }));
        // A delete takes logic with it, so successors can fall earlier into a neighbour.
        beginLayoutEdit([]);
        const result = await bulkDelete({ activities });
        // ONE reversible step for the whole gesture, and its undo is the id-stable batch restore
        // (CQ-4) — re-creating N activities would silently lose the links BETWEEN them.
        editHistory.record(
          bulkDeleteCommand({
            bulkDelete: bulkDelete,
            restoreBatch: restoreBatch,
            activities: rows.map((a) => ({ id: a.id, name: a.name })),
            deleteBatchId: result.deleteBatchId,
          }),
        );
        autoRecalc.notify();
      },
      /**
       * Move every selected activity by one delta — ONE batch write, ONE undoable step
       * (`docs/TECH_DEBT.md` #108).
       *
       * Every piece below this shipped with ADR-0080 and had **no caller**: `bulkMoveSnapshots`
       * builds the before/after and the version map, `useBatchPlacements` sends the single
       * `PATCH …/activities/placements`, and `bulkPlacementCommand` makes the pair reversible. The
       * gesture kept moving one bar, so the data layer was correct and unreachable.
       *
       * Its placement arithmetic lives in `bulkMoveSnapshots`, never inline — the single-bar drag
       * writes the same field by the same rule, and doing that a second time here is how the two
       * come to disagree, invisibly, because each looks right alone and only a planner who moved
       * one bar and then twelve would ever see it. Since M-F-T3 there is ONE rule rather than two,
       * which makes the seam cheaper to keep rather than less necessary.
       */
      moveMany: async (
        rows: readonly ActivitySummary[],
        requested: { dayDelta: number; laneDelta: number },
        options?: {
          coalesce?: boolean;
          pressedAt?: number;
          swimlaneLanes?: readonly SwimlaneLanePlacement[];
          label?: string;
        },
      ): Promise<{ applied: boolean; conflict: string | null; refreshable?: boolean }> => {
        // On the swimlane layout the lane part arrives as each bar's lane inside its swimlane and the
        // delta carries none (swimlanes M2-T4): this writes the time part exactly as it always has,
        // with no lane, and the lanes through their own endpoint — never a `laneIndex` (SC-1).
        const swimlaneLanes = options?.swimlaneLanes;
        // The ONE authoritative set-level lane clamp on the write path (the drag and the keyboard
        // both arrive here): a move that clamps down to nothing sends nothing, and the routing
        // below reads the delta that is written. `bulkMoveSnapshots` takes it pre-clamped.
        const delta = clampLaneDelta(rows, requested);
        if (rows.length === 0 || (isNoOp(delta) && swimlaneLanes === undefined)) {
          return { applied: false, conflict: null };
        }
        // Refused before anything is written or held, here rather than in either gesture so the
        // drag and the keyboard share it (TECH_DEBT #528).
        if (rows.length > PLACEMENTS_BATCH_MAX)
          // A rule, not stale data: Refresh cannot change the size of the selection.
          return { applied: false, conflict: tooManyToMoveReason(rows.length), refreshable: false };
        const snapshots = bulkMoveSnapshots({
          activities: rows,
          delta,
        });
        // `null` is "leave the lane": the row still travels complete, and the swimlane layout's
        // bars are never given a swimlane-free lane by arithmetic on a display one.
        const laneless = (placements: typeof snapshots.after): typeof snapshots.after =>
          swimlaneLanes === undefined
            ? placements
            : placements.map((placement) => ({ ...placement, laneIndex: null }));
        const before = laneless(snapshots.before);
        const after = laneless(snapshots.after);
        const { versions } = snapshots;
        const writesTime = delta.dayDelta !== 0 || swimlaneLanes === undefined;
        // On the swimlane layout the placement's undo step is held until the lanes are written, so the
        // two are recorded as the one step the planner thinks of (`composeSteps`).
        let heldPlacement: { command: CheckableCommand; saved: readonly ActivitySummary[] } | null =
          null;
        if (writesTime) {
          // Hold the coalesced recalculation across the write so the bars cannot move under the
          // planner mid-batch, released in `finally` — a leaked hold stalls every later
          // recalculation for the session with no error and no surface (ADR-0064).
          const holdToken = Symbol('bulk-move');
          autoRecalc.hold(holdToken);
          beginLayoutEdit(rows.map((a) => a.id));
          try {
            const saved = await batchPlacements({
              placements: after.flatMap((placement) => {
                const version = versions.get(placement.id);
                return version === undefined ? [] : [{ ...placement, version }];
              }),
            });
            const placement = bulkPlacementCommand({
              batchPlacements,
              before,
              after,
              saved,
              label:
                rows.length === 1 && rows[0] !== undefined
                  ? `Move \u201c${rows[0].name}\u201d`
                  : `Move ${String(rows.length)} activities`,
              // Opt-in, and keyed by the set actually written: the keyboard nudge folds a burst of
              // presses on one selection into one step, the drag never does.
              ...(options?.coalesce && swimlaneLanes === undefined
                ? { coalesceKey: bulkMoveCoalesceKey(rows.map((a) => a.id)) }
                : {}),
            });
            if (swimlaneLanes !== undefined) {
              heldPlacement = { command: placement, saved };
            } else {
              editHistory.record(
                placement,
                // The window is measured between keypresses: this write lands after a debounce and a
                // wait for the previous write's refetch, so by completion time two taps 200 ms apart
                // would look seconds apart and never fold.
                options?.coalesce && options.pressedAt !== undefined
                  ? { at: options.pressedAt }
                  : undefined,
              );
            }
          } catch (err) {
            // **The same refusals the single-bar drag already handles**, and for the same reasons.
            // This block replaced a comment claiming pen handling was impossible here "because both
            // are declared after this memo". Half of that was false and it was the load-bearing
            // half: `pen` is declared at the top of this hook, hundreds of lines ABOVE this memo —
            // only the sentence was below, and a string constant hoists. Skipping `onWriteRejected`
            // meant a peer taking the pen mid-drag left the client's pen state stale until the next
            // 15-second poll, on the one gesture that moves a dozen bars at once. Checked, not
            // reasoned about (ADR-0076): the declaration order is the first thing this file shows.
            // Nothing was written, so `applied` is false — a caller that announced "moved" on a
            // pen rejection told a listener about a move that never happened.
            if (onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
            if (err instanceof ApiFetchError && err.status === 409)
              return { applied: false, conflict: MOVE_CONFLICT };
            throw err;
          } finally {
            // Released on every path including a throw — a leaked hold stalls every later
            // recalculation for the session, with no error and no surface (ADR-0064).
            autoRecalc.release(holdToken);
          }
        }
        if (swimlaneLanes !== undefined) {
          const label =
            options?.label ??
            (rows.length === 1 && rows[0] !== undefined
              ? `Move \u201c${rows[0].name}\u201d`
              : `Move ${String(rows.length)} activities`);
          const placement = heldPlacement;
          let laned: Awaited<ReturnType<typeof writeSwimlaneLanes>> | null = null;
          try {
            laned = await writeSwimlaneLanes(swimlaneLanes, {
              label,
              hold: placement !== null,
              // The placements batch has just bumped these rows; the cache may not show it yet.
              ...(placement
                ? { versions: new Map(placement.saved.map((r) => [r.id, r.version])) }
                : {}),
              ...(options?.coalesce && options.pressedAt !== undefined
                ? { pressedAt: options.pressedAt }
                : {}),
            });
          } finally {
            // The placements have landed whatever the lane write did — even when it THROWS (a 5xx, a
            // dropped connection, a lost pen) — so their undo step is recorded either way: composed
            // with the lanes when both landed, alone otherwise. A step lost here is a drag the planner
            // cannot undo. A burst that mixes day and lane presses is one step per burst and does not
            // fold into the next: composed steps are not coalescable (see `composeSteps`).
            if (placement !== null) {
              editHistory.record(
                laned?.command
                  ? composeSteps({ label, steps: [placement.command, laned.command] })
                  : placement.command,
              );
            }
            // The time part, if there was one, has landed; its recalculation is owed either way.
            if (writesTime) autoRecalc.notify();
          }
          if (!laned.applied) {
            return {
              applied: writesTime,
              conflict: laned.conflict,
              ...(laned.refreshable !== undefined ? { refreshable: laned.refreshable } : {}),
            };
          }
          return { applied: true, conflict: null };
        }
        // A lane-only move changes no date, so it needs no recalculation — the same minimal-write
        // rule the single-bar drag already follows. It will therefore never SETTLE either, so an
        // overlap it dropped the selection into is resolved now rather than on a settle that is not
        // coming (ADR-0153).
        if (!isLaneOnly(delta)) autoRecalc.notify();
        else resolveLayoutNow();
        return { applied: true, conflict: null };
      },
      linkChain: async (
        edges: readonly { predecessorId: string; successorId: string }[],
      ): Promise<void> => {
        // Sequential, and rolled back as a set. There is no batch dependency endpoint, so a
        // mid-loop failure would otherwise leave a partial chain — half a sequence is worse than
        // none, because the plan then looks finished (the `createLoeSpanCommand` precedent).
        const created: DependencySummary[] = [];
        beginLayoutEdit(edges.flatMap((e) => [e.predecessorId, e.successorId]));
        try {
          for (const edge of edges) {
            const dependency = await createLink({
              planId,
              predecessorId: edge.predecessorId,
              successorId: edge.successorId,
              type: 'FS',
              lagDays: 0,
              lagCalendar: 'PROJECT_DEFAULT',
            });
            created.push(dependency);
          }
        } catch (error) {
          for (const dependency of created.reverse()) {
            // Best-effort: a failed rollback leaves edges the planner can delete, whereas throwing
            // here would replace the real error with a second one and tell them nothing useful.
            await removeLink(dependency.id).catch(() => undefined);
          }
          throw error;
        }
        if (created.length > 0) {
          editHistory.record(
            linkChainCommand({
              created,
              createDependency: createLink,
              deleteDependency: removeLink,
            }),
          );
        }
        autoRecalc.notify();
      },
    }),
    [
      canEditSchedule,
      refuseSchedule,
      bulkDelete,
      restoreBatch,
      createLink,
      removeLink,
      editHistory,
      autoRecalc,
      planId,
      // Both stable `useCallback`s over refs (`use-auto-resolve-overlaps.ts`), so listing them
      // costs this memo nothing — which is why they are destructured rather than `autoResolve`,
      // whose identity changes whenever its notice does.
      beginLayoutEdit,
      resolveLayoutNow,
      // `moveMany`'s own two, below. **This named a third, `isVisualMode`, and explained at length
      // why omitting it would leave the memo writing `SNET` constraints on a plan switched to
      // Visual** — a hazard M-F removed along with the mode and the branch, so the paragraph
      // survived as a warning about a fork that no longer exists. A plural move hand-places, on
      // every plan, with nothing to be stale about.
      //
      // `pen.onWriteRejected` and not `pen`: the whole object is rebuilt on every status poll, so
      // depending on it would rebuild this memo — and every callback the canvas holds — four times a
      // minute for no reason. The function itself is a `useCallback` over
      // `[acknowledgeLost, queryClient, orgSlug, planId]`, checked rather than assumed.
      batchPlacements,
      onWriteRejected,
      writeSwimlaneLanes,
    ],
  );

  /**
   * **Apply levelled dates** (`docs/specs/apply-levelled-dates/` T2.3) — write the preview's rows as
   * ONE batch and record ONE undo step, through the parts `moveMany` already uses.
   *
   * The rows go to `PATCH …/activities/placements` **unchanged**, as `{ placements: rows }` and never
   * with an empty list: the preview carries each row's constraint as stored so a stale cache cannot
   * clear one, and the client has no rule about which bars move to second-guess it. The undo step's
   * `before` is built from the preview's `items` (`levellingApplicationSnapshots`), which is the one
   * place a prior placement survives as null.
   *
   * The recalculation hold is released in `finally`, on every path including a throw — a leaked hold
   * stalls every later recalculation for the session with no error and no surface (ADR-0064). The
   * recalculation itself is requested once the write has landed, and `visualStart` is in the
   * scheduling-input signature above, so the auto-recalc would fire regardless; the explicit notify
   * only coalesces with it. The 2,000-row cap is not checked here: the dialog offers no Apply above it
   * and the route refuses it (`@ArrayMaxSize(2000)`), so this sends what it is given. Nothing is
   * announced on a failure: a 409 or 423 is shown by the dialog or the pen, and "moved N" is a
   * statement that is only true after the write.
   */
  const applyLevelling = useCallback(
    async (
      application: LevellingApplication,
    ): Promise<{ applied: boolean; conflict: string | null; lostPen: boolean }> => {
      if (application.rows.length === 0) return { applied: false, conflict: null, lostPen: false };
      const { before, after } = levellingApplicationSnapshots(application);
      const holdToken = Symbol('apply-levelling');
      autoRecalc.hold(holdToken);
      beginLayoutEdit(application.rows.map((row) => row.id));
      try {
        const saved = await batchPlacements({ placements: application.rows });
        editHistory.record(
          bulkPlacementCommand({
            batchPlacements,
            before,
            after,
            saved,
            label: applyLevellingLabel(application.rows.length),
          }),
        );
      } catch (err) {
        if (onWriteRejected(err).kind === 'lock') {
          return { applied: false, conflict: null, lostPen: true };
        }
        if (err instanceof ApiFetchError && err.status === 409) {
          return { applied: false, conflict: APPLY_LEVELLING_CONFLICT, lostPen: false };
        }
        throw err;
      } finally {
        autoRecalc.release(holdToken);
      }
      // The preview described a plan that has just changed, so it is marked stale rather than left
      // to be reopened; the recalculation's own sweep would do it later, and "later" is the window a
      // planner could press the command again and read a list that no longer exists. `refetchType:
      // 'none'` because the dialog is still mounted when this runs and an immediate re-read would run
      // the engine twice for a list nobody is going to see — the next opening fetches fresh.
      void queryClient.invalidateQueries({
        queryKey: scheduleKeys.levellingApplication(orgSlug, planId),
        refetchType: 'none',
      });
      announce(applyLevellingAnnouncement(application.rows.length));
      autoRecalc.notify();
      return { applied: true, conflict: null, lostPen: false };
    },
    [
      autoRecalc,
      beginLayoutEdit,
      batchPlacements,
      editHistory,
      onWriteRejected,
      queryClient,
      orgSlug,
      planId,
      announce,
    ],
  );

  // Record an activity DEFINITION edit (rename / duration / constraint / …) on the undo stack (ADR-0048,
  // dark M1). Called by `ActivityCrudDialogs` when the shared edit dialog saves, with the pre-edit row
  // and the server's post-edit row; the inverse re-PATCHes only the fields the edit changed (ADR-0176)
  // through the partial-PATCH endpoint.
  const recordActivityUpdate = useCallback(
    (before: ActivitySummary, after: ActivitySummary): void => {
      // AFTER the dialog's write, unlike the canvas handlers, and still a true "before": the write
      // changed an input, and a bar is drawn from what the engine computes from its inputs, so no
      // drawn span moves until the recalculation this edit triggers (ADR-0153).
      beginLayoutEdit([after.id]);
      editHistory.record(updateCommand({ patch: patchActivityFieldsAsync, before, after }));
    },
    [editHistory, patchActivityFieldsAsync, beginLayoutEdit],
  );
  /**
   * Record an activity DELETE on the undo stack (ADR-0048 M2, amended). Called by
   * `ActivityCrudDialogs` after a successful delete, with the pre-delete row **and the batch the
   * delete returned**.
   *
   * **Every delete is one undo step, a phase included** (`docs/TECH_DEBT.md` #230). Undo restores
   * that batch, ids and links intact (#92 — it used to re-create, which minted a new id and
   * silently dropped every dependency the activity had).
   *
   * A **cascade** — a WBS summary with a subtree (ADR-0038) — used to take a different branch and
   * **truncate** the history instead, on ADR-0048 M2's stated grounds that a re-create could only
   * rebuild the summary and "a partial re-create would be a broken undo". That reason lapsed when
   * ADR-0048's own M4 landed: a cascade stamps ONE `deleteBatchId` across the whole subtree, and
   * `POST …/activities/restore-batch/:batchId` brings the phase, its work, its nesting and its
   * links back together. Nothing here special-cases a summary any more, which is the point — a
   * planner who deletes a phase keeps the rest of their session's history too.
   *
   * A dissolve is recorded too — `recordActivityDissolve` below.
   */
  const recordActivityDelete = useCallback(
    (activity: ActivitySummary, deleteBatchId: string): void => {
      // After the dialog's write and still a true "before" — see `recordActivityUpdate` (ADR-0153).
      beginLayoutEdit([]);
      editHistory.record(
        deleteActivityCommand({
          activity,
          deleteBatchId,
          restoreBatch,
          deleteActivity: deleteActivity.mutateAsync,
        }),
      );
    },
    [editHistory, restoreBatch, deleteActivity.mutateAsync, beginLayoutEdit],
  );
  // Record a dependency REMOVE on the undo stack (ADR-0048 M2). Called by the Logic panel after
  // a successful remove, with the pre-remove edge. The inverse re-creates the link (a new id) from its
  // endpoints/type/lag; redo removes it again.
  const recordDependencyRemove = useCallback(
    (dependency: DependencySummary): void => {
      // After the dialog's write and still a true "before" — see `recordActivityUpdate` (ADR-0153).
      beginLayoutEdit([dependency.predecessor.id, dependency.successor.id]);
      editHistory.record(
        dependencyRemoveCommand({
          dependency,
          createDependency: createDependency.mutateAsync,
          deleteDependency: deleteDependency.mutateAsync,
        }),
      );
    },
    [editHistory, createDependency.mutateAsync, deleteDependency.mutateAsync, beginLayoutEdit],
  );
  // Record a dependency ADD on the undo stack (ADR-0048 M2), the mirror of `recordDependencyRemove`.
  // Called by the Logic panel after a successful add — the canvas link path records its own inline
  // (there is no shared code path, so there is no double-count; a test asserts exactly one command
  // per add). Undoing an add was asymmetric until this: removing a link from the panel could be
  // undone, adding one could not.
  const recordDependencyAdd = useCallback(
    (dependency: DependencySummary): void => {
      // After the dialog's write and still a true "before" — see `recordActivityUpdate` (ADR-0153).
      beginLayoutEdit([dependency.predecessor.id, dependency.successor.id]);
      editHistory.record(
        dependencyAddCommand({
          dependency,
          createDependency: createDependency.mutateAsync,
          deleteDependency: deleteDependency.mutateAsync,
        }),
      );
    },
    [editHistory, createDependency.mutateAsync, deleteDependency.mutateAsync, beginLayoutEdit],
  );
  // The activity list as the cache holds it right now — read at the moment of a record rather than
  // closed over, so the seams below stay referentially stable across refetches (the activity panel's
  // narrowed model is memoised on them, `activity-bottom-panel.render-count.test.tsx`).
  const cachedActivities = useCallback(
    (): readonly ActivitySummary[] =>
      queryClient.getQueryData<ActivitySummary[]>(activityKeys.listByPlan(orgSlug, planId)) ?? [],
    [queryClient, orgSlug, planId],
  );
  /**
   * Record a summary **dissolve** as one undo step (undo-redo M6, ADR-0176). Called by both hosts
   * after the dissolve lands, with the summary as it was and what the server answered: the promoted
   * children and the batch the summary went in. Undo restores that batch and files the children back
   * under it; a dissolve used to clear the whole history instead, on the grounds that the client had no
   * inverse — which lapsed once the response carried the batch id.
   */
  const recordActivityDissolve = useCallback(
    (summary: ActivitySummary, result: DissolveSummaryResponse): void => {
      // A history fault must never break a write that already succeeded (see `recordReparent`).
      try {
        const known = cachedActivities();
        // layout-exempt: promoting a child changes its parent, not a lane or a drawn span, and the
        // restore brings the summary back where it was — no bar moves until the recalculation.
        editHistory.record(
          dissolveCommand({
            summary,
            result,
            childNames: new Map(
              result.promoted.flatMap((child) => {
                const name = known.find((a) => a.id === child.id)?.name;
                return name === undefined ? [] : [[child.id, name] as const];
              }),
            ),
            restoreBatch,
            dissolve: dissolveSummary.mutateAsync,
            updateParents: updateParents.mutateAsync,
          }),
        );
      } catch (error) {
        console.error('Could not record dissolving a summary for undo', error);
      }
    },
    [
      editHistory,
      restoreBatch,
      dissolveSummary.mutateAsync,
      updateParents.mutateAsync,
      cachedActivities,
    ],
  );

  /**
   * Record an activity **created from a dialog or a Gantt row** — the panel's "New activity" and the
   * Gantt's Add (undo-redo M3). Called with the row the server returned.
   * It is the same step the canvas's draw records: undo deletes the row, and redo restores that
   * delete's batch, so the id is stable and a later step that names it stays valid (ADR-0176).
   */
  const recordActivityCreate = useCallback(
    (created: ActivitySummary): void => {
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        // layout-exempt: a dialog create sends no lane or placement, so there is no drawn span for the
        // overlap rule to protect; it never took a snapshot before this seam existed either.
        editHistory.record(
          createActivityCommand({
            created,
            deleteActivity: deleteActivity.mutateAsync,
            restoreBatch: restoreDeleteBatch.mutateAsync,
          }),
        );
      } catch (error) {
        console.error('Could not record adding an activity for undo', error);
      }
    },
    [editHistory, deleteActivity.mutateAsync, restoreDeleteBatch.mutateAsync],
  );
  /**
   * Add a row to the Gantt's table: an activity of this type, filed under `parentId`, one undo step. It is
   * given no start, so its links will place it; a start would hold it where the planner never put it. Its
   * lane is a new one below the diagram's, where nothing can overlap it.
   */
  const addGanttRow = async (input: {
    type: ActivityType;
    parentId: string | null;
    name: string;
  }): Promise<ActivitySummary> => {
    const lanes = (activities.data ?? []).map((a) => a.laneIndex);
    try {
      const created = await createPlacedActivity.mutateAsync({
        name: input.name,
        type: input.type,
        durationDays: isMilestoneType(input.type) ? 0 : 1,
        laneIndex: lanes.length === 0 ? 0 : Math.max(...lanes) + 1,
        ...(input.parentId === null ? {} : { parentId: input.parentId }),
      });
      recordActivityCreate(created);
      autoRecalc.notify();
      return created;
    } catch (error) {
      pen.onWriteRejected(error);
      throw error;
    }
  };
  /**
   * Record a **re-parenting** batch — Indent / Outdent, a summary's Members save, the bulk-assign bar.
   * One endpoint call is one step however many rows it moved (undo-redo M3). A batch that moved
   * nothing records nothing.
   */
  const recordReparent = useCallback(
    (
      before: readonly ActivitySummary[],
      after: readonly ActivitySummary[],
      label?: string,
    ): void => {
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        const moved = reparentedRows(before, after);
        if (moved.length === 0) return;
        // layout-exempt: a parent is not a lane or a drawn span — the WBS band rolls up from it, and no
        // bar moves until the recalculation, which cannot make an overlap between two lanes.
        editHistory.record(
          reparentCommand({
            before,
            after,
            updateParents: updateParents.mutateAsync,
            label: label ?? reparentLabel(moved, cachedActivities()),
          }),
        );
      } catch (error) {
        console.error('Could not record moving activities in the outline for undo', error);
      }
    },
    [editHistory, updateParents.mutateAsync, cachedActivities],
  );
  /**
   * Record a **weighted-steps save** (undo-redo M3): the list before and the list the server saved. A
   * save that changed nothing records nothing.
   */
  const recordStepsSaved = useCallback(
    (
      activity: ActivitySummary,
      before: readonly ActivityStep[],
      after: readonly ActivityStep[],
    ): void => {
      if (!stepsChanged(before, after)) return;
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        // layout-exempt: steps feed the physical % rollup and never a date, so no bar can move.
        editHistory.record(
          stepsReplaceCommand({
            activity,
            before,
            after,
            replaceSteps: replaceSteps.mutateAsync,
          }),
        );
      } catch (error) {
        console.error('Could not record saving steps for undo', error);
      }
    },
    [editHistory, replaceSteps.mutateAsync],
  );
  const assignmentWrites = useMemo(
    () => ({
      createAssignment: createAssignmentOn.mutateAsync,
      updateAssignment: updateAssignment.mutateAsync,
      deleteAssignment: deleteAssignment.mutateAsync,
    }),
    [createAssignmentOn.mutateAsync, updateAssignment.mutateAsync, deleteAssignment.mutateAsync],
  );
  /**
   * Record a **resource-assignment write** — assign, edit, unassign (undo-redo M3). Called by the
   * Resources tab and the Resources dialog with the rows on either side. An edit that changed no field
   * a step would write records nothing.
   */
  const recordAssignmentEdit = useCallback(
    (edit: AssignmentEdit): void => {
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        if (edit.kind === 'edited' && !assignmentChanged(edit.before, edit.after)) return;
        const subject = edit.kind === 'edited' ? edit.after : edit.assignment;
        const activityName =
          cachedActivities().find((a) => a.id === subject.activityId)?.name ?? 'this activity';
        // After the write, and still a true "before": units, the join lag and a driver are scheduling
        // inputs, so no drawn span moves until the recalculation this edit triggers (ADR-0153).
        beginLayoutEdit([subject.activityId]);
        const displacedOf = (row: typeof subject | undefined) =>
          row === undefined
            ? {}
            : { displaced: { assignment: row, resourceName: 'The driving resource' } };
        if (edit.kind === 'added') {
          editHistory.record(
            assignmentAddCommand({
              assignment: edit.assignment,
              resourceName: edit.resourceName,
              activityName,
              writes: assignmentWrites,
              ...displacedOf(edit.displaced),
            }),
          );
        } else if (edit.kind === 'removed') {
          editHistory.record(
            assignmentRemoveCommand({
              assignment: edit.assignment,
              resourceName: edit.resourceName,
              activityName,
              writes: assignmentWrites,
            }),
          );
        } else {
          editHistory.record(
            assignmentEditCommand({
              before: edit.before,
              after: edit.after,
              resourceName: edit.resourceName,
              activityName,
              writes: assignmentWrites,
              ...(edit.editedField ? { editedField: edit.editedField } : {}),
              ...displacedOf(edit.displaced),
            }),
          );
        }
      } catch (error) {
        console.error('Could not record a resource assignment for undo', error);
      }
    },
    [editHistory, assignmentWrites, cachedActivities, beginLayoutEdit],
  );
  /**
   * Record a **cross-plan link** add or remove (undo-redo M3). Called by the cross-plan section and its
   * add dialog, wherever the host mounts them.
   */
  const recordCrossPlanLinkAdd = useCallback(
    (link: CrossPlanDependencySummary): void => {
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        // layout-exempt: a cross-plan link moves nothing in this plan until a programme recalculation,
        // which is its own explicit action and not this plan's coalesced settle.
        editHistory.record(
          crossPlanLinkAddCommand({
            link,
            createLink: createCrossPlanLink.mutateAsync,
            deleteLink: deleteCrossPlanLink.mutateAsync,
          }),
        );
      } catch (error) {
        console.error('Could not record adding a cross-plan link for undo', error);
      }
    },
    [editHistory, createCrossPlanLink.mutateAsync, deleteCrossPlanLink.mutateAsync],
  );
  const recordCrossPlanLinkRemove = useCallback(
    (link: CrossPlanDependencySummary): void => {
      // A history fault must never break a write that already succeeded: the edit is on the
      // server and the planner has been told so, and losing its undo step is the smaller failure.
      try {
        // layout-exempt: see `recordCrossPlanLinkAdd`.
        editHistory.record(
          crossPlanLinkRemoveCommand({
            link,
            createLink: createCrossPlanLink.mutateAsync,
            deleteLink: deleteCrossPlanLink.mutateAsync,
          }),
        );
      } catch (error) {
        console.error('Could not record removing a cross-plan link for undo', error);
      }
    },
    [editHistory, createCrossPlanLink.mutateAsync, deleteCrossPlanLink.mutateAsync],
  );
  // A day-drag hand-places `visualStart` (no constraint of any kind), then the effective-Visual
  // recalc pins the bar and pushes its unplaced successors.
  //
  // **The second half of this comment described a branch M-F-T3 deleted**, and called the EARLY
  // `SNET` path "byte-for-byte unchanged" — in a function that has had one branch since the
  // collapse. It is corrected at one-planning-surface M-I rather than in M-F because M-I is the
  // milestone that strips the rows that path left behind, and a reader arriving at the strip would
  // otherwise find the product's own drag handler claiming it still writes them. The sibling
  // docblock inside `onTsldResize`'s `else` WAS updated by M-F and its parent was not, which is
  // the one-neighbour-and-not-the-other shape rather than an oversight about the code itself.
  const onTsldReposition = async (
    { activityId, startDay, laneIndex, swimlaneLanes }: TsldRepositionInput,
    /**
     * Set by the swimlane branch below when it calls this for the time half of one gesture: the undo
     * step and the row the write returned are left here instead of being recorded, so the two halves
     * can be recorded as one.
     */
    held?: { command: CheckableCommand | null; saved: ActivitySummary | null },
  ): Promise<TsldRepositionOutcome> => {
    const activity = (activities.data ?? []).find((a) => a.id === activityId);
    if (!activity) return { applied: false, conflict: null };

    // A move made on the swimlane layout (swimlanes M2-T4). Its lane part is the bar's lane inside
    // its swimlane, written through its own endpoint with no `laneIndex` (SC-1); its time part, if
    // any, is the ordinary hand-placed `visualStart` below, written first and carrying no lane. Two
    // writes — the placement endpoints cannot take an in-swimlane lane — but one gesture, so ONE undo
    // step: the time write's step is held, the lane write is made at the version the time write
    // returned (the cache may not show it yet), and the two are recorded as one composed step.
    if (swimlaneLanes !== undefined) {
      const timeHalf: NonNullable<typeof held> = { command: null, saved: null };
      let timeConflict: string | null = null;
      if (startDay !== undefined) {
        const timed = await onTsldReposition({ activityId, startDay }, timeHalf);
        if (!timed.applied) return timed;
        timeConflict = timed.conflict;
      }
      const timeCommand = timeHalf.command;
      let laned: Awaited<ReturnType<typeof writeSwimlaneLanes>> | null = null;
      try {
        laned = await writeSwimlaneLanes(swimlaneLanes, {
          label: `Move \u201c${activity.name}\u201d to lane`,
          hold: timeCommand !== null,
          ...(timeHalf.saved
            ? { versions: new Map([[timeHalf.saved.id, timeHalf.saved.version]]) }
            : {}),
        });
      } finally {
        // The time half has landed even if the lane write THROWS (5xx, network, a lost pen), so its
        // step is recorded either way: composed with the lane when both landed, alone otherwise.
        if (timeCommand !== null) {
          // layout-exempt: the time half snapshotted with `beginLayoutEdit` in its own write above;
          // this only records the halves.
          editHistory.record(
            laned?.command
              ? composeSteps({
                  label: `Move \u201c${activity.name}\u201d`,
                  steps: [timeCommand, laned.command],
                })
              : timeCommand,
          );
        }
      }
      return {
        applied: laned.applied || startDay !== undefined,
        conflict: laned.conflict ?? timeConflict,
        ...(laned.refreshable !== undefined ? { refreshable: laned.refreshable } : {}),
      };
    }

    // Pure lane move: the cheap, layout-only PATCH — no constraint change, no recalc.
    if (startDay === undefined) {
      if (laneIndex === undefined) return { applied: false, conflict: null };
      // **A lane drop resolves BEFORE it writes** (spec §4.2, ADR-0153): one write, one undo step,
      // to the next free lane in the direction of travel. A drop that would overlap is never
      // written and then corrected — a second write would be a second undo step for one gesture.
      // layout-exempt: resolved here rather than by `beginLayoutEdit`, which waits for a settle a
      // lane move never produces.
      const landed = resolveLaneDrop(laneSnapshotOf(activities.data ?? []), activityId, laneIndex);
      if (landed === activity.laneIndex) {
        announce(`No free lane above “${activity.name}”; it stays in lane ${landed + 1}.`);
        return { applied: false, conflict: null, laneIndex: landed };
      }
      try {
        const saved = await repositionLane.mutateAsync({
          activityId,
          laneIndex: landed,
          version: activity.version,
        });
        // Record the lane move for undo (ADR-0048, dark M1) — only the user edit, never the recalc
        // (a pure lane move has none).
        editHistory.record(
          relaneCommand({
            repositionLane: repositionLane.mutateAsync,
            activityId,
            fromLaneIndex: activity.laneIndex,
            toLaneIndex: landed,
            saved,
            activityName: activity.name,
          }),
        );
        return landed === laneIndex
          ? { applied: true, conflict: null }
          : { applied: true, conflict: null, laneIndex: landed };
      } catch (err) {
        if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
        if (err instanceof ApiFetchError && err.status === 409) {
          return { applied: false, conflict: MOVE_CONFLICT };
        }
        throw err;
      }
    }

    // Day changed (optionally lane too). Hand-place `visualStart` at the drop via the minimal
    // PATCH — **no constraint write** — then recalc; the effective-Visual pass pins this bar and
    // pushes its unplaced successors.
    //
    // **The `EARLY` branch is deleted** (M-F-T3), and what goes with it is worth naming: it sent a
    // FULL activity update imposing an SNET at the new start, which by design overwrote whatever
    // constraint was there — so dragging a bar silently replaced a commitment somebody had
    // recorded on purpose. It also had to round-trip fifteen definition fields to avoid clearing
    // them, each of which this file records having been forgotten once. The minimal placement
    // PATCH carries none of that risk because it touches one column.
    const plannedStart = plan.data?.plannedStart;
    if (!plannedStart) return { applied: false, conflict: null };
    // `startDay` is an AXIS day — where the bar was dropped on screen. A finish milestone is drawn
    // on the END of its dated day (#381, `lib/milestone-day.ts`), so its date is one day earlier
    // than the day it was dropped at. The lane snapshot below is in axis dates, the write in dates.
    const axisDate = addCalendarDays(plannedStart, startDay);
    const droppedDate = addCalendarDays(
      plannedStart,
      startDay - finishMilestoneDayShift(activity.type),
    );
    beginLayoutEdit([activityId]);
    // A drag that also changes lane is resolved at the drop like a pure lane move, against the span
    // the bar is being dropped AT — its current drawn length from the dropped day. Left to the
    // settle instead, rule 1 would send it to the NEAREST free lane, which is usually the one it
    // was dragged out of. The engine may still move it in time; any overlap THAT makes is the
    // settle's to resolve.
    let landed = laneIndex;
    if (laneIndex !== undefined) {
      const snapshot = new Map(laneSnapshotOf(activities.data ?? []));
      const self = snapshot.get(activityId);
      if (self !== undefined) {
        const length = dayOf(self.finish) - dayOf(self.start);
        snapshot.set(activityId, {
          ...self,
          start: axisDate,
          finish: addCalendarDays(axisDate, length),
        });
      }
      landed = resolveLaneDrop(snapshot, activityId, laneIndex);
    }
    try {
      const saved = await setVisualStart.mutateAsync({
        activityId,
        visualStart: droppedDate,
        version: activity.version,
        ...(landed !== undefined ? { laneIndex: landed } : {}),
      });
      // Record the Visual-mode placement for undo (ADR-0048 M2) — the single user edit, NOT the
      // follow-up recalc. The inverse restores the prior `visualStart` (and lane); a drag/nudge
      // burst coalesces to one step (the command carries a coalescing key).
      const placement = visualStartCommand({
        setVisualStart: setVisualStart.mutateAsync,
        activityId,
        before: { visualStart: activity.visualStart, laneIndex: activity.laneIndex },
        after: { visualStart: droppedDate, laneIndex: landed ?? activity.laneIndex },
        saved,
        activityName: activity.name,
      });
      if (held) {
        held.command = placement;
        held.saved = saved;
      } else {
        editHistory.record(placement);
      }
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && err.status === 409) {
        // Stale version — the move was NOT applied (nothing changed); never re-send.
        return { applied: false, conflict: MOVE_CONFLICT };
      }
      throw err;
    }
    // The move landed; a recalc failure is non-fatal (dates stay stale until the next recalc).
    autoRecalc.notify();
    return landed !== undefined && landed !== laneIndex
      ? { applied: true, conflict: null, laneIndex: landed }
      : { applied: true, conflict: null };
  };

  // TSLD bar-end resize (ADR-0052 M2 finish edge, M3 start edge).
  // **Finish edge** (`startDay` absent): the drag / `Shift+←/→`
  // nudge becomes a `PATCH durationDays` through the SAME single-activity update the reposition
  // path uses — carried as the FULL definition round-trip (`activityDefinitionInput`) so
  // durationType / EV / accrual / constraints are resent verbatim, never silently cleared; it does
  // NOT touch the primary constraint or lane. **Start edge** (`startDay` present): move the start,
  // keep the finish by hand-placing `visualStart` + the new duration through the minimal
  // `setVisualStart` PATCH — no constraint write, no definition resend, the same seam a reposition
  // drop uses. (This read "mode-aware (ADR-0052 §3): EARLY imposes an SNET at the new start …"
  // until one-planning-surface M-I; M-F-T3 deleted that half, and the `else` below carries its own
  // docblock saying so — see the note above `onTsldReposition` for why the correction lands here.) Optimistic-lock 409 and pen-loss 423 reuse the exact reposition contract; the
  // follow-up recalc is the coalesced auto-recalc (or the inline recalc when authoring is off).
  const resizeConflict =
    'This plan changed since you opened it — your resize wasn’t applied. Refresh to see the latest.';
  const onTsldResize = async ({
    activityId,
    durationDays,
    startDay,
  }: TsldResizeInput): Promise<TsldEditOutcome> => {
    const activity = (activities.data ?? []).find((a) => a.id === activityId);
    if (!activity) return { applied: false, conflict: null };
    // Defensive no-op (finish edge): the gesture/nudge only emit a *changed* duration, but a stale
    // caller must never burn a version bump (and a recalc) on an identical write. A start-edge
    // drag always moves the start (the gesture selects instead when nothing changed).
    if (startDay === undefined && durationDays === activity.durationDays) {
      return { applied: false, conflict: null };
    }
    const plannedStart = plan.data?.plannedStart;
    if (startDay !== undefined && !plannedStart) return { applied: false, conflict: null };
    beginLayoutEdit([activityId]);
    try {
      if (startDay !== undefined) {
        // VISUAL start-edge: hand-place the new start + duration in ONE minimal PATCH — the
        // effective-Visual pass then pins the bar (ADR-0033), exactly like a reposition drop.
        const saved = await setVisualStart.mutateAsync({
          activityId,
          visualStart: addCalendarDays(
            plannedStart!,
            startDay - finishMilestoneDayShift(activity.type),
          ),
          durationDays,
          version: activity.version,
        });
        // Record for undo (ADR-0048): the inverse restores the prior `visualStart` AND duration
        // through the same seam; a drag burst coalesces to one step (`resize:{id}`).
        editHistory.record(
          visualResizeCommand({
            setVisualStart: setVisualStart.mutateAsync,
            before: activity,
            after: saved,
          }),
        );
      } else {
        /**
         * **The FINISH-edge resize, which changes the duration and nothing else.**
         *
         * This branch used to be shared with the EARLY start-edge drag — one `else` doing two
         * jobs, distinguished inside itself by a spread on `startDay !== undefined`. M-F-T3
         * deleted the start-edge half and very nearly took this with it: removing the
         * `isVisualMode` condition makes the `if` read as "start-edge", and the `else` then looks
         * like dead EARLY-mode code rather than the only route a finish-edge drag has.
         *
         * Caught by `tsc` reporting newly-unused imports and by reading the diff, not by a test —
         * the resize suites mock the mutation, so a dropped call reads as "no write" and a no-op
         * resize asserts nothing. Recorded because the next reader meets the same shape: an `else`
         * that survives a collapsed condition is not automatically the branch that was collapsed.
         *
         * No constraint is written here and none ever was: a finish-edge drag spread neither
         * field, so a stored constraint round-trips verbatim.
         */
        const saved = await updateActivity.mutateAsync({
          activityId,
          version: activity.version,
          ...activityDefinitionInput(activity),
          // The resize is a DAY drag on a day-scaled diagram, so it sets days — and takes
          // precedence over the exact-minutes round-trip the spread above carries (ADR-0070).
          durationDays,
        });
        // Record the resize for undo (ADR-0048) — the single user edit, NOT the follow-up recalc.
        // The inverse restores the pre-edit definition; a drag/held-key burst coalesces to one
        // step (`resize:{id}`).
        editHistory.record(
          durationResizeCommand({
            patch: patchActivityFieldsAsync,
            before: activity,
            after: saved,
          }),
        );
      }
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && err.status === 409) {
        // Stale version — the resize was NOT applied (nothing changed); never re-send.
        return { applied: false, conflict: resizeConflict };
      }
      throw err;
    }
    // The resize landed; a recalc failure is non-fatal (dates stay stale until the next recalc).
    autoRecalc.notify();
    return { applied: true, conflict: null };
  };

  // TSLD lag-anchor drag (ADR-0052 M3): the dragged (or
  // Logic-panel-nudged) lag becomes a `PATCH /dependencies/:id` echoing the row's unchanged type +
  // lag calendar at the live version — exactly `useUpdateDependency`'s input, the same endpoint the
  // Edit-link dialog writes through. Optimistic-lock 409 and pen-loss 423 reuse the reposition
  // contract; the follow-up recalc is the coalesced auto-recalc (or the inline recalc when
  // authoring is off). A no-op when the lag is already the persisted value.
  const updateDependency = useUpdateDependency(orgSlug);
  const lagConflict =
    'This plan changed since you opened it — the lag wasn’t changed. Refresh to see the latest.';
  // An endpoint, for the lag factor. `undefined` when the row is not loaded is a real answer and NOT
  // the same as a calendar of `null` (bound to nothing, inherits the plan's) — `lagHoursPerDay` reads
  // the difference and only the second falls back (ADR-0070 §3). It carries the type and driving
  // calendar too, because the frame is type-gated (`docs/TECH_DEBT.md` #86).
  const lagEndpointOf = (activityId: string): LagEndpoint | undefined =>
    lagEndpoint((activities.data ?? []).find((a) => a.id === activityId));

  const onTsldLag = async ({ dependencyId, lagDays }: TsldLagInput): Promise<TsldEditOutcome> => {
    const dependency = (dependencies.data ?? []).find((d) => d.id === dependencyId);
    if (!dependency) return { applied: false, conflict: null };
    // **The gesture says how many DAYS you moved; the write carries minutes** (`docs/TECH_DEBT.md`
    // #233). This handler used to compare the gesture's whole-day target against the row's
    // `lagDays` — which is ROUNDED from the stored minutes — and send days, so one drag flattened a
    // two-hour cure or a ninety-minute lift to a whole day. The pixel-precise alternative was
    // measured and rejected: one pixel is 5 minutes at the Day preset and 6.3 HOURS at Year, so a
    // gesture at coarse zoom cannot author a minute figure anybody meant. See `lag-drag.ts` for
    // why a delta cancels the rounding, and why an unknown calendar factor degrades rather than
    // guesses.
    const write = resolveLagDragWrite(
      dependency,
      lagDays,
      lagHoursPerDay(dependency.lagCalendar, {
        calendars: calendars.data ?? [],
        ...(plan.data?.calendarId ? { planCalendarId: plan.data.calendarId } : {}),
        // The whole endpoint, because the frame is type-gated (#86) — see `LagEndpoint`.
        predecessor: lagEndpointOf(dependency.predecessor.id),
        successor: lagEndpointOf(dependency.successor.id),
      }),
    );
    // Zero days moved is nothing to write — and a stale caller must never burn a version bump
    // (and a recalc) on an identical write.
    if (write.kind === 'noop') return { applied: false, conflict: null };
    const lagFields =
      write.kind === 'minutes' ? { lagMinutes: write.lagMinutes } : { lagDays: write.lagDays };
    beginLayoutEdit([dependency.predecessor.id, dependency.successor.id]);
    try {
      const saved = await updateDependency.mutateAsync({
        dependencyId,
        type: dependency.type,
        ...lagFields,
        lagCalendar: dependency.lagCalendar,
        version: dependency.version,
      });
      // Record the lag change for undo (ADR-0048) — the single user edit, NOT the follow-up
      // recalc. The inverse restores the prior lag through the same PATCH; a drag/nudge burst
      // coalesces to one step (`lag:{dependencyId}`).
      editHistory.record(
        lagDragCommand({
          updateDependency: updateDependency.mutateAsync,
          dependency,
          // The SAME resolved write, so undo restores the exact stored minutes rather than the
          // rounded day the gesture named — otherwise the remainder this fix preserves would be
          // destroyed by the first Ctrl+Z, which is the same defect one layer along.
          after: lagFields,
          saved,
        }),
      );
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && err.status === 409) {
        // Stale version — the change was NOT applied (nothing changed); never re-send.
        return { applied: false, conflict: lagConflict };
      }
      throw err;
    }
    // The change landed; a recalc failure is non-fatal (dates stay stale until the next recalc).
    autoRecalc.notify();
    return { applied: true, conflict: null };
  };

  // The keyboard lag nudge (ADR-0052 M3) composed once, here, rather than in whichever component
  // happens to host the Logic panel: it is rendered by the editor's Logic tab, and a second
  // call site of the same hook is how two surfaces would drift. The coalescing is what makes `Shift+←/→` held down one PATCH rather than ten.
  const nudgeDependencyLag = useCoalescedLagNudge({
    onLag: onTsldLag,
    dependencies: dependencies.data ?? [],
    announce,
  });

  // Record an **Edit link** dialog save on the undo stack (`docs/TECH_DEBT.md` #65) — the third
  // way a link changes, and the last one that recorded nothing. Called by the Logic panel with the
  // pre-edit row and the PATCH response; the inverse restores type + lag + lag calendar in ONE
  // PATCH, because the forward write is atomic and a partial inverse is a new edit wearing an
  // undo's label.
  //
  // A save that changed nothing records nothing: the dialog resends the whole form, so reading a
  // link and pressing Save is a real PATCH with no field different, and a step whose inverse moves
  // nothing pushes the planner's genuine last edit one press further away. `dependencyEditChanged`
  // compares MINUTES — two lags an hour apart are equal in days, so a days comparison would drop
  // the step for exactly the edits this seam exists to make undoable.
  const recordDependencyEdit = useCallback(
    (before: DependencySummary, after: DependencySummary): void => {
      if (!dependencyEditChanged(before, after)) return;
      // After the dialog's write and still a true "before" — see `recordActivityUpdate` (ADR-0153).
      beginLayoutEdit([after.predecessor.id, after.successor.id]);
      editHistory.record(
        dependencyEditCommand({
          updateDependency: updateDependency.mutateAsync,
          before,
          after,
        }),
      );
    },
    [editHistory, updateDependency.mutateAsync, beginLayoutEdit],
  );
  /** What a refused link write says on its card. A lost pen has a banner of its own, so says only that. */
  const linkWriteFailure = (err: unknown): string => {
    if (pen.onWriteRejected(err).kind === 'lock') return 'You are no longer editing this plan.';
    if (err instanceof ApiFetchError && err.status === 409) onTsldRefresh();
    return err instanceof ApiFetchError ? err.error.message : 'Couldn’t save the link.';
  };
  /** Save a type or a lag from the card beside a link; one step to undo, like the editor's own save. */
  const saveLink = async (
    link: DependencySummary,
    change: LinkChange,
  ): Promise<LinkWriteResult> => {
    try {
      const saved = await updateDependency.mutateAsync({
        dependencyId: link.id,
        ...('type' in change
          ? { type: change.type, lagMinutes: link.lagMinutes }
          : { type: link.type, ...change }),
        lagCalendar: link.lagCalendar,
        version: link.version,
      });
      recordDependencyEdit(link, saved);
      autoRecalc.notify();
      announce('Link saved.');
      return null;
    } catch (err) {
      return linkWriteFailure(err);
    }
  };
  const removeLinkFromCard = async (link: DependencySummary): Promise<LinkWriteResult> => {
    try {
      await deleteDependency.mutateAsync({ dependencyId: link.id, version: link.version });
      recordDependencyRemove(link);
      autoRecalc.notify();
      announce(`Link from “${link.predecessor.name}” to “${link.successor.name}” removed.`);
      return null;
    } catch (err) {
      return linkWriteFailure(err);
    }
  };
  // TSLD dependency-draw (M2): a drag from one bar's edge to another becomes a link. The route
  // composes the create + recalc (ADR-0026 §8). A cycle or duplicate (ADR-0021) is a 422/409 the
  // engine rejects — surfaced non-destructively (nothing was created), never retried.
  const onTsldLink = async ({
    predecessorId,
    successorId,
    type,
  }: TsldLinkInput): Promise<TsldLinkOutcome> => {
    beginLayoutEdit([predecessorId, successorId]);
    try {
      const created = await createDependency.mutateAsync({
        planId,
        predecessorId,
        successorId,
        type,
        lagDays: 0,
        lagCalendar: 'PROJECT_DEFAULT',
      });
      // Record the link for undo (ADR-0048 M2) — the single user edit, NOT the follow-up recalc.
      // Undo removes the created edge; redo re-creates it from the captured endpoints/type/lag.
      editHistory.record(
        dependencyAddCommand({
          dependency: created,
          createDependency: createDependency.mutateAsync,
          deleteDependency: deleteDependency.mutateAsync,
        }),
      );
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && (err.status === 409 || err.status === 422)) {
        // A cycle/duplicate the engine refused — nothing was created; show the reason, don't retry.
        return { applied: false, conflict: err.error.message };
      }
      throw err;
    }
    // The link landed; a recalc failure is non-fatal (dates stay stale until the next recalc).
    autoRecalc.notify();
    return { applied: true, conflict: null };
  };

  // TSLD auto-arrange (M4 4.3): persist the packed lane changes through the batch positions
  // endpoint — all-or-nothing, no recalc (lane is layout). The panel computed the moves with the
  // pure packer; here we attach each row's live version and surface the batch's N-row 409.
  // (`batchPositions` is declared beside `autoResolve`, which writes through it too.)
  const onTsldAutoArrange = async (
    changes: readonly { id: string; laneIndex: number }[],
    swimlaneLanes?: readonly SwimlaneLanePlacement[],
  ): Promise<TsldEditOutcome> => {
    // On the swimlane layout the arrangement is a set of lanes inside swimlanes, written with no
    // `laneIndex` so the swimlane-free layout is untouched (SC-1); one batch, one undo step.
    if (swimlaneLanes !== undefined) {
      if (swimlaneLanes.length === 0) return { applied: false, conflict: null };
      const written = await writeSwimlaneLanes(swimlaneLanes, { label: 'Arrange' });
      return {
        applied: written.applied,
        conflict: written.conflict === MOVE_CONFLICT ? ARRANGE_CONFLICT : written.conflict,
        ...(written.refreshable !== undefined ? { refreshable: written.refreshable } : {}),
      };
    }
    const rows = activities.data ?? [];
    const versionById = new Map(rows.map((a) => [a.id, a.version]));
    const laneById = new Map(rows.map((a) => [a.id, a.laneIndex]));
    const positions = changes.flatMap((c) => {
      const version = versionById.get(c.id);
      return version === undefined ? [] : [{ id: c.id, laneIndex: c.laneIndex, version }];
    });
    if (positions.length === 0) return { applied: false, conflict: null };
    // Snapshot each affected row's prior lane so the undo can restore it (ADR-0048 M2.3). `after` is
    // the packed target; `before` the pre-arrange lane. Only rows we can source a prior lane for.
    const before: LanePlacement[] = positions.flatMap((p) => {
      const laneIndex = laneById.get(p.id);
      return laneIndex === undefined ? [] : [{ id: p.id, laneIndex }];
    });
    const after: LanePlacement[] = positions.map((p) => ({ id: p.id, laneIndex: p.laneIndex }));
    // layout-exempt: Arrange packs with `packLanes`, which refuses same-lane overlap, so its result
    // has no overlap to resolve — and it writes lanes only, so it would never settle anyway.
    try {
      const saved = await batchPositions.mutateAsync({ positions });
      // Record the whole batch as ONE reversible step (ADR-0048 M2.3): undo restores every prior
      // lane, redo re-applies the pack. Versions are seeded from this forward response so the inverse
      // carries current versions. A lane batch has no recalc to double-record.
      editHistory.record(
        autoArrangeCommand({
          batchPositions: batchPositions.mutateAsync,
          before,
          after,
          saved,
        }),
      );
      return { applied: true, conflict: null };
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && err.status === 409) {
        // All-or-nothing: one stale row rejected the whole pack — nothing moved.
        return {
          applied: false,
          conflict: ARRANGE_CONFLICT,
        };
      }
      throw err;
    }
  };

  // The conflict banner's Refresh: re-pull the plan's server truth (diagram + variance) so a
  // "changed elsewhere" 409 has a real recovery action, not just copy telling the user to refresh.
  const onTsldRefresh = (): void => {
    void activities.refetch();
    void dependencies.refetch();
    void variance.refetch();
  };

  // The live activities held in a ref so `clearVisualPlacement` can read the pre-clear row WITHOUT
  // taking `activities.data` as a dependency — react-query hands a fresh array reference on every
  // recalc, so depending on it would re-identify the callback each recalc cycle and churn the toolbar
  // context memo (which keys on this callback), re-rendering all ~46 toolbar buttons flag-independently
  // (perf review P1). Mirrors the `usePlanAutoRecalc` live-ref precedent.
  const activitiesRef = useRef(activities.data);
  useEffect(() => {
    activitiesRef.current = activities.data;
  });
  const notifyRecalc = autoRecalc.notify;
  const onPenWriteRejected = pen.onWriteRejected;
  /**
   * **Follow logic, for a set of bars** (ADR-0216 D3): `visualStart := null`, the constraint sent
   * back as stored, the lane left alone, through the existing batch placement route — one
   * all-or-nothing write, recorded as ONE undo step with `bulkPlacementCommand`, the shape apply
   * levelling uses. It **reports its outcome and never throws**: `ok` carries the step it recorded; a
   * stale version on any row refuses the whole batch (`conflict`); a lost pen (423) defers to the
   * shared pen banner (`lock`); anything else is `error`, with the cause. Either failure applied
   * nothing, recorded nothing and is never re-sent. What each caller SAYS about a failure is the
   * caller's, because the dock offer shows it in its strip and the selection bar only announces it.
   *
   * `beginLayoutEdit(ids)` first, so a bar that now overlaps another is moved clear on the settle
   * (ADR-0153), exactly as the single-bar clear always did. Summaries are the route's refusal
   * (`SUMMARY_NOT_BULK_ELIGIBLE`), so they are filtered here and never reach it.
   */
  const followLogicRowsWrite = useCallback(
    async (
      rows: readonly ActivitySummary[],
      /** Called the instant the undo step is recorded, before anything else can render. */
      onRecorded?: (command: Command) => void,
    ): Promise<
      | { status: 'ok'; command: Command }
      | { status: 'none' | 'lock' | 'conflict' }
      | { status: 'error'; error: unknown }
    > => {
      const eligible = rows.filter((row) => row.type !== 'WBS_SUMMARY');
      const [first] = eligible;
      if (first === undefined) return { status: 'none' };
      const { placements, before, after } = followLogicRows(eligible);
      beginLayoutEdit(eligible.map((row) => row.id));
      let command: Command;
      try {
        const saved = await batchPlacements({ placements });
        command = bulkPlacementCommand({
          batchPlacements,
          before,
          after,
          saved,
          label: followLogicLabel(eligible.length),
        });
        editHistory.record(command);
        onRecorded?.(command);
      } catch (err) {
        if (onPenWriteRejected(err).kind === 'lock') return { status: 'lock' };
        if (err instanceof ApiFetchError && err.status === 409) return { status: 'conflict' };
        return { status: 'error', error: err };
      }
      // Announce success so the (otherwise-silent) canvas re-plot is reachable to AT (WCAG 4.1.3).
      announce(followLogicDoneSentence(first.name, eligible.length));
      notifyRecalc();
      return { status: 'ok', command };
    },
    [beginLayoutEdit, batchPlacements, editHistory, onPenWriteRejected, announce, notifyRecalc],
  );
  // The dock offer's **Follow logic**. The offer is NOT consumed by the press: it goes busy, and the
  // write's outcome decides what the strip becomes (B1, B2 of the M2 UX review). The bars are read at
  // press time, so the versions are the freshest the cache holds, and a bar that has stopped being
  // stranded since (a refresh after a 409, a peer's edit) is left out; with none left the offer is
  // simply withdrawn and says so.
  const startFollowOffer = followOffer.start;
  const succeedFollowOffer = followOffer.succeed;
  const failFollowOffer = followOffer.fail;
  const restoreFollowOffer = followOffer.restore;
  const settleNothingFollowOffer = followOffer.settleNothing;
  const dismissFollowOffer = followOffer.dismiss;
  const acceptFollowEdit = useCallback(async (): Promise<void> => {
    const ids = startFollowOffer();
    if (ids === null) return;
    const wanted = new Set(ids);
    const rows = (activitiesRef.current ?? []).filter(
      (a) => wanted.has(a.id) && isPlacedBeforeLogic(a),
    );
    const [first] = rows;
    if (first === undefined) {
      // Visible, not only announced: the strip says it, with no Undo (nothing was written).
      settleNothingFollowOffer('Nothing to move: those bars already follow their logic.');
      return;
    }
    // The offer is rebound to the new step the moment it is recorded, so the strip cannot be hidden
    // for a frame between the step landing on the stack and `succeed` running.
    const outcome = await followLogicRowsWrite(rows, succeedFollowOffer);
    switch (outcome.status) {
      case 'ok':
        return;
      case 'lock':
        restoreFollowOffer();
        return;
      case 'conflict':
        failFollowOffer(FOLLOW_LOGIC_CONFLICT);
        return;
      case 'none':
        dismissFollowOffer();
        return;
      case 'error':
        console.error('Follow logic could not be applied', outcome.error, {
          activities: rows.map((row) => row.id),
        });
        failFollowOffer(followFailedSentence(first.name, rows.length));
        return;
    }
  }, [
    startFollowOffer,
    succeedFollowOffer,
    failFollowOffer,
    restoreFollowOffer,
    settleNothingFollowOffer,
    dismissFollowOffer,
    followLogicRowsWrite,
  ]);

  // The whole-plan offer's **Follow logic** (ADR-0216 D6): the same write, the same outcomes and the
  // same visible phases as the edit offer's, over every bar the plan holds before its logic. The rows
  // are read at press time so the versions are the freshest the cache holds. More than the route's
  // 2,000 is refused here as well as shaded in the strip: a series of writes is not atomic.
  // **Keep it here is also an answer to the standing offer, for exactly the bars it was about.** They
  // are flagged and placed, so without this the whole-plan offer would ask the same question the
  // moment the edit offer went. Other flagged bars keep their offer.
  const keepFollowOffer = followOffer.keep;
  const dismissFollowPlan = followPlan.dismiss;
  const dismissPlanBars = followPlan.dismissBars;
  const keepFollowEdit = useCallback((): void => {
    dismissPlanBars(keepFollowOffer());
  }, [keepFollowOffer, dismissPlanBars]);
  const selectFollowPlan = followPlan.select;
  const startFollowPlan = followPlan.start;
  const succeedFollowPlan = followPlan.succeed;
  const failFollowPlan = followPlan.fail;
  const restoreFollowPlan = followPlan.restore;
  const acceptFollowPlan = useCallback(async (): Promise<void> => {
    const rows = selectFollowPlan(activitiesRef.current ?? []);
    const [first] = rows;
    if (first === undefined || rows.length > FOLLOW_PLAN_LIMIT) return;
    if (
      !startFollowPlan(
        first.name,
        rows.map((row) => row.id),
      )
    )
      return;
    const outcome = await followLogicRowsWrite(rows, succeedFollowPlan);
    switch (outcome.status) {
      case 'ok':
        return;
      case 'lock':
        restoreFollowPlan();
        return;
      case 'conflict':
        failFollowPlan(FOLLOW_LOGIC_CONFLICT);
        return;
      case 'none':
        restoreFollowPlan();
        return;
      case 'error':
        console.error('Follow logic could not be applied to the plan', outcome.error, {
          activities: rows.map((row) => row.id),
        });
        failFollowPlan(followFailedSentence(first.name, rows.length));
        return;
    }
  }, [
    selectFollowPlan,
    startFollowPlan,
    succeedFollowPlan,
    failFollowPlan,
    restoreFollowPlan,
    followLogicRowsWrite,
  ]);

  // Clear a bar's hand-placed `visualStart` (toolbar quick-wins F5, spec `docs/specs/toolbar-quick-wins/`)
  // — the selection bar's **Follow logic**. One write path with the dock offer's: a one-row batch
  // (ADR-0216; its undo step is `bulkPlacementCommand`'s where it used to be `visualStartCommand`'s).
  // **A summary keeps the single-activity PATCH**: the batch route refuses one, and a summary's
  // per-object Follow logic still works. The row's `version` is the caller's, so a stale selection
  // bar refuses rather than overwriting. Stable identity (the toolbar context memo depends on it):
  // the pre-clear row is read through `activitiesRef` at call time, so the deps array is all-stable.
  const setVisualStartAsync = setVisualStart.mutateAsync;
  const clearVisualPlacement = useCallback(
    async (activityId: string, version: number): Promise<void> => {
      const activity = (activitiesRef.current ?? []).find((a) => a.id === activityId);
      if (activity !== undefined && activity.type !== 'WBS_SUMMARY') {
        const outcome = await followLogicRowsWrite([{ ...activity, version }]);
        // Nothing applied, nothing recorded, never re-sent. A 409 is announced, and anything else is
        // the caller's to see, as it always was (T5).
        if (outcome.status === 'conflict') announce(FOLLOW_LOGIC_CONFLICT);
        if (outcome.status === 'error') throw outcome.error;
        return;
      }
      const name = activity?.name ?? 'the activity';
      beginLayoutEdit([activityId]);
      try {
        const saved = await setVisualStartAsync({ activityId, visualStart: null, version });
        editHistory.record(
          visualStartCommand({
            setVisualStart: setVisualStartAsync,
            activityId,
            before: {
              visualStart: activity?.visualStart ?? null,
              laneIndex: activity?.laneIndex ?? 0,
            },
            after: { visualStart: null, laneIndex: activity?.laneIndex ?? 0 },
            saved,
            activityName: name,
          }),
        );
      } catch (err) {
        if (onPenWriteRejected(err).kind === 'lock') return;
        if (err instanceof ApiFetchError && err.status === 409) {
          announce(
            'This plan changed since you opened it — the visual placement wasn’t cleared. Refresh to see the latest.',
          );
          return;
        }
        throw err;
      }
      announce(followLogicDoneSentence(name, 1));
      notifyRecalc();
    },
    [
      followLogicRowsWrite,
      editHistory,
      setVisualStartAsync,
      notifyRecalc,
      onPenWriteRejected,
      announce,
      beginLayoutEdit,
    ],
  );

  /**
   * **Make milestone…** (ADR-0162 decision 4, spec D4, M4-T3). The dialog is mounted once, by the
   * workspace, and every surface opens it through {@link onMakeMilestone} — so the canvas bar, the
   * Gantt row menu and the activities table convert through one path. The target resolves from the
   * live query, so the dialog closes if its row is deleted under it.
   *
   * Each host moves focus to the activity BEFORE calling this (the canvas listbox, the Gantt row, the
   * table's menu restore), because the control that opened the dialog is gone once the task is a
   * milestone and the dialog's native restore returns focus to whatever held it at `showModal()`.
   */
  /**
   * **The target outlives the open flag, so closing is `close()`, not an unmount.** A `<dialog>`
   * returns focus to its `showModal()`-time owner only when `close()` runs on it (`dialog.tsx`);
   * removing an open modal from the document returns focus nowhere, and the browser leaves it on
   * `<body>`. The first version cleared the target on close, so the host unmounted the dialog and
   * every Cancel and every successful conversion dropped focus to `<body>` (WCAG 2.4.3), found by
   * the M4 journey. `opening` keys a fresh dialog per opening, so a pick or an error never carries
   * over.
   */
  const [makeMilestone, setMakeMilestone] = useState<{
    id: string;
    opening: number;
    open: boolean;
  } | null>(null);
  const makeMilestoneId = makeMilestone?.open ? makeMilestone.id : null;
  const makeMilestoneOpen = makeMilestone?.open ?? false;
  const makeMilestoneOpening = makeMilestone?.opening ?? 0;
  const makeMilestoneActivity =
    makeMilestone === null
      ? null
      : ((activities.data ?? []).find((a) => a.id === makeMilestone.id) ?? null);
  const onMakeMilestone = useCallback((activity: ActivitySummary) => {
    setMakeMilestone((prev) => ({
      id: activity.id,
      opening: (prev?.opening ?? 0) + 1,
      open: true,
    }));
  }, []);
  const closeMakeMilestone = useCallback(
    () => setMakeMilestone((prev) => (prev === null ? null : { ...prev, open: false })),
    [],
  );
  /**
   * The announcement owed once the recalculation this conversion triggers has settled (spec D4 step
   * 4, `use-focus-handoff.ts`'s order: focus, then announce). A ref, read by the effect below on
   * each new settle, so the sentence is built from the RECALCULATED row — the date a finish
   * milestone reads is the engine's, and the client does not preview it.
   */
  const makeMilestoneAnnouncementRef = useRef<{
    activityId: string;
    name: string;
    type: MilestoneChoice;
    afterSettle: number;
  } | null>(null);
  const settledRef = useRef(autoRecalc.settled);
  useEffect(() => {
    settledRef.current = autoRecalc.settled;
    const owed = makeMilestoneAnnouncementRef.current;
    if (owed === null || autoRecalc.settled <= owed.afterSettle) return;
    makeMilestoneAnnouncementRef.current = null;
    const row = (
      queryClient.getQueryData<ActivitySummary[]>(activityKeys.listByPlan(orgSlug, planId)) ??
      activitiesRef.current ??
      []
    ).find((a) => a.id === owed.activityId);
    announce(makeMilestoneSentence(owed.name, owed.type, row ?? null));
  }, [autoRecalc.settled, queryClient, orgSlug, planId, announce]);
  const confirmMakeMilestone = useCallback(
    async (type: MilestoneChoice): Promise<void> => {
      const activity = (activitiesRef.current ?? []).find((a) => a.id === makeMilestoneId);
      if (!activity) throw new Error('This activity is no longer in the plan.');
      // The glyph's drawn span changes with its type (spec E23), so the overlap rule snapshots it
      // first (ADR-0153).
      beginLayoutEdit([activity.id]);
      let saved: ActivitySummary;
      try {
        // A plain `PATCH {version, type}` (decision 4): the server re-expresses the unsent stored
        // dates across the convention (decision 3), which is what keeps the instant.
        saved = await patchActivityFieldsAsync({
          activityId: activity.id,
          version: activity.version,
          patch: { type },
        });
      } catch (err) {
        // Unlike `clearVisualPlacement`, which returns silently and leaves the edit-lock banner to
        // say it, this write runs from a modal `<dialog>`: the page behind it, banner included, is
        // inert under the top layer, so a sighted reader would see a Confirm that did nothing.
        // The dialog says it itself; an AT user may also hear the banner, accepted (M6 UX review).
        if (onPenWriteRejected(err).kind === 'lock') {
          throw new Error('You’re no longer editing this plan, so nothing was changed.');
        }
        if (err instanceof ApiFetchError && err.status === 409) {
          throw new Error(
            'This activity changed since you opened it, so nothing was changed. Close and try again.',
          );
        }
        throw err;
      }
      editHistory.record(
        typeChangeCommand({
          patch: patchActivityFieldsAsync,
          activityId: activity.id,
          before: activity.type,
          after: type,
          saved,
          activityName: activity.name,
        }),
      );
      makeMilestoneAnnouncementRef.current = {
        activityId: activity.id,
        name: activity.name,
        type,
        afterSettle: settledRef.current,
      };
      // Closing lets the dialog's native restore return focus to the activity the host focused
      // before it opened; the announcement follows the recalculated row (above), never this call.
      closeMakeMilestone();
      notifyRecalc();
    },
    [
      makeMilestoneId,
      closeMakeMilestone,
      beginLayoutEdit,
      patchActivityFieldsAsync,
      onPenWriteRejected,
      editHistory,
      notifyRecalc,
    ],
  );

  // Compose a **Level of Effort span** from two driver activities (Stage D, spec
  // `docs/specs/canvas-activity-types/`) — the canvas endpoint-pick
  // tool's commit. It reuses the *shipped* LOE type + API (M5-epic, ADR-0035 §21): create a
  // `LEVEL_OF_EFFORT` activity (duration is engine-derived, so `durationDays: 0`) → SS (start → LOE) →
  // FF (LOE → finish), recorded as ONE undoable `createLoeSpanCommand` (undo deletes the LOE, cascading
  // its edges; redo re-composes). It is NON-ATOMIC across three POSTs, so on ANY sub-mutation failure it
  // ROLLS BACK the just-created LOE (delete → cascade removes any partial edge) so no orphan survives,
  // refetches the server truth, and clears the now-untrustworthy redo branch (ADR-0048's conflict
  // contract) — mirroring `onTsldLink`'s non-destructive 409/422 + 423 handling. The engine already
  // produces-and-flags a no-span LOE (N12 `loeNoSpan`), so the no-span case just succeeds. No `HAMMOCK`
  // is ever created — the LOE is the span-derived hammock (Stage D Q1). Only the existing activity +
  // dependency creates run, so the CPM engine and its recalc parity gate are untouched.
  const createLoeSpan = async ({
    startDriverId,
    finishDriverId,
    name,
  }: TsldLoeSpanInput): Promise<TsldLoeSpanOutcome> => {
    // Defensive: the tool pre-checks the same-activity case (an LOE can't be its own driver), so this
    // is a no-op guard, never a request.
    if (startDriverId === finishDriverId) return { applied: false, conflict: null };
    const rows = activitiesRef.current ?? [];
    // Place the LOE in its start driver's lane so it appears beside the span it derives from (layout
    // only; the engine owns its dates). Fall back to lane 0 if the driver isn't loaded.
    const laneIndex = rows.find((a) => a.id === startDriverId)?.laneIndex ?? 0;
    const placedInput = {
      name,
      type: 'LEVEL_OF_EFFORT' as const,
      durationDays: 0,
      laneIndex,
    };
    // Step 1 — create the LOE. A failure here leaves nothing to roll back.
    beginLayoutEdit([startDriverId, finishDriverId]);
    let loe: ActivitySummary;
    try {
      loe = await createPlacedActivity.mutateAsync(placedInput);
      autoResolve.addSubjects([loe.id]);
    } catch (err) {
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && (err.status === 409 || err.status === 422)) {
        onTsldRefresh();
        editHistory.clearRedo();
        return { applied: false, conflict: err.error.message };
      }
      throw err;
    }
    // Steps 2 & 3 — the SS + FF edges. Both depend only on the new LOE id (not on each other), so they
    // fire concurrently (`Promise.all`) to save a round-trip. On ANY failure, roll back the LOE (delete
    // cascades any partial edge), refetch, and clear redo — so no orphan LOE with 0/1 edge is ever left
    // behind; `Promise.all` rejects on the first failure but both POSTs have already been dispatched, so
    // the rollback still cleans up a landed edge.
    try {
      await Promise.all([
        createDependency.mutateAsync({
          planId,
          predecessorId: startDriverId,
          successorId: loe.id,
          type: 'SS',
          lagDays: 0,
          lagCalendar: 'PROJECT_DEFAULT',
        }),
        createDependency.mutateAsync({
          planId,
          predecessorId: loe.id,
          successorId: finishDriverId,
          type: 'FF',
          lagDays: 0,
          lagCalendar: 'PROJECT_DEFAULT',
        }),
      ]);
    } catch (err) {
      // Best-effort rollback — a failed delete (e.g. the pen was also lost) still leaves the server to
      // reconcile on refetch; never surface the rollback's own error over the original cause.
      try {
        await deleteActivity.mutateAsync(loe.id);
      } catch {
        /* swallow: the refetch below re-syncs the client to server truth */
      }
      onTsldRefresh();
      editHistory.clearRedo();
      if (pen.onWriteRejected(err).kind === 'lock') return { applied: false, conflict: null };
      if (err instanceof ApiFetchError && (err.status === 409 || err.status === 422)) {
        return { applied: false, conflict: err.error.message };
      }
      throw err;
    }
    // Record the whole compose as ONE reversible step (ADR-0048) — undo deletes the LOE (cascading its
    // edges); redo re-composes. The single user edit, NOT the follow-up recalc.
    editHistory.record(
      createLoeSpanCommand({
        loe,
        placedInput,
        planId,
        startDriverId,
        finishDriverId,
        createPlaced: createPlacedActivity.mutateAsync,
        createDependency: createDependency.mutateAsync,
        deleteActivity: deleteActivity.mutateAsync,
      }),
    );
    // Fire the coalesced auto-recalc so the LOE redraws at its engine-derived span (ADR-0032). A recalc
    // failure is non-fatal — the span persisted; the dates land on the next recalc. This is unconditional
    // because `createLoeSpan` is only reachable when the LOE tool is armed (the Add split-button);
    // `notifyRecalc` is itself a no-op when `autoRecalc` is not enabled (no role, pen or start date).
    notifyRecalc();
    return { applied: true, conflict: null };
  };

  /**
   * **Duplicate one or more activities** (`docs/specs/activity-copy-paste/` M1-T2).
   *
   * Pre-checks come from `planClone`'s refusal union rather than from ad-hoc tests here, so a case
   * cannot be handled in one call site and forgotten in the next. Everything else follows
   * `createLoeSpan`'s shape: it is NON-ATOMIC across N creates, so any failure rolls the clones back,
   * refetches server truth, and clears the redo branch (ADR-0048's conflict contract).
   *
   * The **recalculation hold** is the part most likely to break quietly. ADR-0064 says in terms that
   * a leaked hold stalls every later recalculation for the session — there is no error and no
   * surface, the schedule simply stops updating — so it is released in a `finally`, and the failure
   * path has its own test rather than an assumption.
   *
   * The CPM engine is not imported: this composes creates the product already makes.
   */
  /**
   * The ONE `planClone` input derivation.
   *
   * Extracted because the band confirmation and the write that follows it must plan the *same*
   * copy: a preview built from a second derivation would drift, and it would drift in the one place
   * a planner cannot check — the sentence says "3 activities and 2 links", the write does something
   * else, and both look right in isolation. That is the ADR-0065 argument applied to a dialog.
   */
  const cloneInputFor = (
    sources: readonly ActivitySummary[],
    rows: readonly ActivitySummary[],
  ): Parameters<typeof planClone>[0] => ({
    set: sources,
    dependencies: dependencies.data ?? [],
    usedNames: new Set(rows.map((a) => a.name)),
    archivedCalendarIds: new Set(
      (calendars.data ?? []).filter((c) => c.archivedAt !== null).map((c) => c.id),
    ),
    offsetDays: 0,
    laneOffset:
      rows.reduce((hi, a) => Math.max(hi, a.laneIndex), -1) +
      1 -
      Math.min(...sources.map((a) => a.laneIndex)),
  });

  const duplicateActivities = async (
    sources: readonly ActivitySummary[],
  ): Promise<DuplicateOutcome> => {
    const rows = activitiesRef.current ?? [];
    const plan_ = planClone(cloneInputFor(sources, rows));
    if (!plan_.ok) return { applied: false, refusal: plan_.refusal, conflict: null };

    // Hold the coalesced recalculation for the whole composite so the bars cannot move between the
    // creates — released in `finally`, never on the happy path alone (ADR-0064).
    const holdToken = Symbol('duplicate');
    autoRecalc.hold(holdToken);
    // A copy is not in S0, so a copy dropped onto an occupied lane is the bar that moves (rule 1).
    beginLayoutEdit([]);
    const created: ActivitySummary[] = [];
    // The clones with no cloned parent. A band's undo deletes these and lets the ADR-0038 cascade
    // take the subtree, because `bulkDelete` refuses a batch containing a summary by design.
    const roots: { id: string; version: number }[] = [];
    const idMap = new Map<string, string>();
    const skippedAssignments: SkippedAssignment[] = [];
    try {
      // **Read every source BEFORE writing anything.** Two reasons, and the second is the one that
      // made this an ordering rather than a preference.
      //
      // `MAX_CLONE_ASSIGNMENT_COUNT` bounds the third rate-limit handler this composite touches,
      // and `planClone` structurally cannot check it — it never sees an assignment. Counting here,
      // before the first create, turns "over the cap" into a refusal that costs nothing to recover
      // from. Counting as we went would mean discovering it half way through a 50-activity band and
      // rolling the whole copy back, which is the failure the caps exist to prevent rather than a
      // milder version of it.
      //
      // The request count is unchanged: these are the same two GETs per source the carriage made
      // anyway, moved earlier.
      const sources = new Map<string, Awaited<ReturnType<typeof cloneCarriage.readSource>>>();
      let assignmentCount = 0;
      for (const step of plan_.creates) {
        const source = await cloneCarriage.readSource(step.sourceId);
        sources.set(step.sourceId, source);
        assignmentCount += source.assignments.length;
      }
      if (assignmentCount > MAX_CLONE_ASSIGNMENT_COUNT) {
        return {
          applied: false,
          refusal: {
            kind: 'too-many-assignments',
            assignments: assignmentCount,
            cap: MAX_CLONE_ASSIGNMENT_COUNT,
          },
          conflict: null,
        };
      }

      for (const step of plan_.creates) {
        const parentId = step.parentSourceId === null ? undefined : idMap.get(step.parentSourceId);
        const row = await createClone.mutateAsync({
          ...step.body,
          ...(parentId === undefined ? {} : { parentId }),
        });
        idMap.set(step.sourceId, row.id);
        created.push(row);
        if (step.parentSourceId === null) roots.push({ id: row.id, version: row.version });
      }

      // **The copies' codes, between the creates and the carriage** (P6 activity codes, M3-T3). A
      // clone is made by the create DTO, which takes no codes; a copy within the plan keeps its
      // source's by one write of its own, for every clone whose source carries any. The order is the
      // one `use-clone-carriage.ts` records: a units-driven assignment create bumps the clone's
      // version, so a codes write sent AFTER the carriage would 409 on exactly the clones that have a
      // resource rate and roll the whole paste back. The clone set is at most 50, so this is one
      // request. A cross-plan paste is refused before any write (`clipboard.ts`), so there is nothing
      // to drop and count here.
      // A source value deleted since reads as absent: the list the clones are copied from omits an
      // assignment whose value or type is deleted, so it is dropped here, never sent and never an error.
      const liveById = new Map(rows.map((a) => [a.id, a] as const));
      const withCodes = plan_.creates.flatMap((step) => {
        const codes = liveById.get(step.sourceId)?.codes ?? [];
        const cloneId = idMap.get(step.sourceId);
        const clone = created.find((c) => c.id === cloneId);
        return codes.length === 0 || clone === undefined
          ? []
          : [
              {
                id: clone.id,
                version: clone.version,
                codes: codes.map((c) => ({
                  codeTypeId: c.codeTypeId,
                  codeValueId: c.codeValueId,
                })),
              },
            ];
      });
      if (withCodes.length > 0) {
        const written = await writeClonedCodes.mutateAsync({ activities: withCodes });
        // The carriage and a rollback both address a clone at the version it has NOW.
        for (const row of written) {
          const at = created.findIndex((c) => c.id === row.id);
          if (at !== -1) created[at] = row;
          const root = roots.find((r) => r.id === row.id);
          if (root) root.version = row.version;
        }
      }

      for (const step of plan_.creates) {
        // Carry the crew and the step breakdown onto this clone (M4). Inside the same try, so a
        // failure here rolls the whole copy back like any other write — a clone that exists without
        // the resources it was supposed to carry is a half-copy the planner has no way to spot, and
        // the confirmation has already promised them otherwise.
        const source = sources.get(step.sourceId);
        const clone = created.find((c) => c.id === idMap.get(step.sourceId));
        if (source === undefined || clone === undefined) continue;
        const carried = await cloneCarriage.carry({
          cloneId: clone.id,
          cloneVersion: clone.version,
          sourceName: step.sourceName,
          assignments: source.assignments,
          steps: source.steps,
        });
        skippedAssignments.push(...carried.skipped);
      }
      // Links are created SEQUENTIALLY, and the plan's "bound the concurrency, start at 4" is
      // deliberately not followed. Every dependency create runs inside a transaction under
      // `lockPlanForWrite(plan.id)` — a PLAN-SCOPED advisory lock
      // (`dependencies.service.ts:213-222`, read before deciding). Concurrent creates on one plan
      // therefore serialise on that lock server-side: parallelism buys no throughput, and it costs
      // a worse failure mode, because four in-flight requests failing together make "which one
      // broke, and what landed" much harder to answer than one at a time does. If M2-T4's
      // measurement shows the wall clock is the problem, the answer is a batch endpoint
      // (Milestone B), not client-side fan-out at a lock.
      for (const link of plan_.links) {
        const predecessorId = idMap.get(link.predecessorSourceId);
        const successorId = idMap.get(link.successorSourceId);
        // Defensive only: `planClone` filters to edges whose BOTH endpoints are in the create set,
        // and a structural test pins that. A miss here would mean the two have drifted.
        if (predecessorId === undefined || successorId === undefined) continue;
        await createDependency.mutateAsync({
          planId,
          predecessorId,
          successorId,
          type: link.type,
          lagMinutes: link.lagMinutes,
          lagCalendar: link.lagCalendar,
        });
      }
    } catch (err) {
      // Roll the whole copy back. Best-effort: a failed rollback still leaves the refetch below to
      // re-sync, and the original cause must never be replaced by the rollback's own error.
      if (created.length > 0) {
        try {
          // Roots only when the copy is not flat — a rollback batch holding the band's summary is
          // refused for the same reason its undo is (422 SUMMARY_NOT_BULK_ELIGIBLE), which would
          // leave the half-copy in place under a message about the original failure.
          if (roots.length === created.length) {
            await bulkDeleteActivities.mutateAsync({
              activities: created.map((row) => ({ id: row.id, version: row.version })),
            });
          } else {
            for (const root of roots) await deleteActivity.mutateAsync(root.id);
          }
        } catch {
          /* swallow — the refetch re-syncs the client to server truth */
        }
      }
      onTsldRefresh();
      editHistory.clearRedo();
      if (pen.onWriteRejected(err).kind === 'lock') {
        return { applied: false, refusal: null, conflict: null };
      }
      if (err instanceof ApiFetchError && (err.status === 409 || err.status === 422)) {
        return { applied: false, refusal: null, conflict: err.error.message };
      }
      throw err;
    } finally {
      autoRecalc.release(holdToken);
    }

    autoResolve.addSubjects(created.map((c) => c.id));
    editHistory.record(
      pasteActivitiesCommand({
        created,
        roots,
        deleteActivity: deleteActivity.mutateAsync,
        bulkDelete: bulkDeleteActivities.mutateAsync,
        restoreBatch: restoreDeleteBatch.mutateAsync,
        label:
          sources.length === 1 && sources[0] !== undefined
            ? `Duplicate \u201c${sources[0].name}\u201d`
            : `Copy ${String(sources.length)} activities`,
      }),
    );
    notifyRecalc();
    // The skipped-assignment sentence rides the SAME announcement rather than a second one: two
    // live-region writes in one frame collapse to the last (the ADR-0073 C1 / TECH_DEBT #104
    // shape), so a planner would hear only whichever won and never the fact that a resource was
    // dropped. Success and its caveat are one sentence because they reach one channel.
    const skippedNote =
      skippedAssignments.length === 0
        ? ''
        : skippedAssignments.length === 1
          ? ' 1 resource assignment was not copied because its resource is archived.'
          : ` ${String(skippedAssignments.length)} resource assignments were not copied because their resources are archived.`;
    announce(
      (created.length === 1
        ? '1 activity duplicated.'
        : `${String(created.length)} activities duplicated.`) + skippedNote,
    );
    // **Reveal the copy.** A clone lands below the plan's lowest lane, so on a 60-lane imported
    // programme a successful duplicate otherwise produces no visible change at all — the planner
    // reads "1 activity duplicated." and sees nothing move. The implementation plan named this as
    // M1's risk (c) and US-1 made it an acceptance criterion; `createdIds` was produced and then
    // read by nothing but a count until the M5 enablement pass. Selecting the first clone puts the
    // canvas cursor on it, which is also what scrolls it into view.
    const anchorId = created[0]?.id ?? null;
    if (anchorId !== null) setRevealActivityId(anchorId);

    return {
      applied: true,
      refusal: null,
      conflict: null,
      createdIds: created.map((c) => c.id),
      skippedAssignments,
    };
  };

  /**
   * **Duplicate a band** — the summary and its whole subtree
   * (`docs/specs/activity-copy-paste/` M2, US-2).
   *
   * The confirmation's counts come off the **plan** `planClone` will execute, never off the
   * selection, so the sentence a planner reads and the write that follows cannot disagree. Returns
   * `null` when the band cannot be copied at all, so the caller can announce the refusal instead of
   * opening a dialog that only says no.
   *
   * This is where M2's model finally reaches a planner. `bandMembers` and `bandCopyConfirmation`
   * shipped with unit tests and **no caller at all** — the enablement review found them validating
   * dead code, and the toolbar comment beside the excluded summary still read "copying the band
   * with its subtree is M2" as though M2 were future work. The capability was not lit-but-inert; it
   * was never offered.
   */
  const bandCopyPreview = (summary: ActivitySummary): BandCopyCopy | null => {
    const rows = activitiesRef.current ?? [];
    const members = bandMembers(rows, summary.id);
    if (members.length === 0) return null;
    const preview = planClone(cloneInputFor(members, rows));
    if (!preview.ok) return null;
    return bandCopyConfirmation(summary.name, preview);
  };

  /**
   * `Ctrl+C` — capture the canvas's current selection (`docs/specs/activity-copy-paste/` M3).
   *
   * Stores **ids**, resolved against the live plan at paste time, so a copy always pastes what those
   * activities are now rather than what they were when the planner pressed the key. The clipboard is
   * per plan and cleared on plan switch, mirroring the ADR-0048 history lifetime — the two are the
   * same mental object to a planner, and separate lifetimes would leave a paste landing work that
   * can no longer be undone in one step.
   */
  const copySelection = (): void => {
    const ids = pluralSelectionRef.current;
    if (ids.length === 0) {
      announce('Select an activity to copy.');
      return;
    }
    clipboardRef.current = { planId, activityIds: [...ids] };
    announce(ids.length === 1 ? '1 activity copied.' : `${String(ids.length)} activities copied.`);
  };

  /**
   * `Ctrl+V` — paste the clipboard by the M2 rules.
   *
   * **Paste does not touch any ADR-0064 tool mode.** It arms nothing, disarms nothing and does not
   * take an open link pick's next click: it composes the same `duplicateActivities` the row action
   * and the toolbar item already call, and that function's whole surface is mutations plus the
   * recalculation hold. The non-interaction is structural rather than a rule to remember — there is
   * no mode setter in reach of this module at all, which `paste-tool-mode.structural.test.ts`
   * asserts directly (and was verified red by planting one).
   */
  const pasteClipboard = async (): Promise<void> => {
    const contents = clipboardRef.current;
    if (contents === null) {
      announce('Nothing has been copied yet.');
      return;
    }
    if (contents.planId !== planId) {
      // Refused rather than translated. A cross-plan paste needs calendars, resources and a parent
      // tree resolved into a different org-scoped world; guessing would produce a copy that
      // schedules differently from its source with nothing saying why.
      announce('That copy came from a different plan.');
      return;
    }
    const { present, missingCount } = resolveClipboard(contents, activitiesRef.current ?? []);
    if (present.length === 0) {
      announce('The activities you copied no longer exist.');
      return;
    }
    const outcome = await duplicateActivities(present);
    if (outcome.refusal !== null) {
      announce(refusalMessage(outcome.refusal));
      return;
    }
    if (outcome.conflict !== null) {
      announce(outcome.conflict);
      return;
    }
    // `duplicateActivities` has already announced the success and any skipped assignments. The
    // stale-id note is folded in by re-announcing the whole sentence rather than adding a second
    // live-region write, which would collapse to whichever landed last (TECH_DEBT #104).
    if (missingCount > 0) {
      announce(
        `${String(outcome.createdIds?.length ?? present.length)} activities pasted.` +
          missingNote(missingCount),
      );
    }
  };

  /**
   * Run the band copy the confirmation described.
   *
   * Re-derives the members from the **live** rows rather than closing over what the preview saw: a
   * planner can leave the dialog open while a colleague adds an activity to the band, and copying
   * the band the dialog described rather than the band that exists would be a quietly wrong copy.
   */
  const confirmDuplicateBand = async (): Promise<void> => {
    const summaryId = duplicateBandId;
    if (summaryId === null) return;
    const members = bandMembers(activitiesRef.current ?? [], summaryId);
    setDuplicateBandId(null);
    if (members.length === 0) {
      announce('There is nothing in this band to copy.');
      return;
    }
    const outcome = await duplicateActivities(members);
    if (outcome.refusal !== null) announce(refusalMessage(outcome.refusal));
    else if (outcome.conflict !== null) announce(outcome.conflict);
  };

  /**
   * The single-row entry point both hosts call. Refusals and conflicts are **announced**, because
   * this is the live region every other canvas action already speaks through and a planner driving
   * from the keyboard has no other channel; a refusal that only appeared visually would be silent
   * for exactly the person who cannot see the bar not changing.
   */
  const onDuplicateActivity = async (activity: ActivitySummary): Promise<void> => {
    const outcome = await duplicateActivities([activity]);
    if (outcome.refusal !== null) {
      announce(refusalMessage(outcome.refusal));
      return;
    }
    if (outcome.conflict !== null) announce(outcome.conflict);
  };

  return {
    orgSlug,
    planId,
    duplicateActivities,
    onDuplicateActivity,
    /** Duplicate a band (M2): the confirmation's state, its copy, and the run. */
    duplicateBandId,
    setDuplicateBandId,
    onDuplicateBand,
    bandCopyPreview,
    confirmDuplicateBand,
    /** The canvas should select and scroll to this activity, then call `onRevealHandled`. */
    revealActivityId,
    revealKeepsFocus,
    undoRevealId,
    onUndoRevealHandled,
    onRevealHandled,
    /** The app clipboard (`docs/specs/activity-copy-paste/` M3): `Ctrl+C` / `Ctrl+V`. */
    copySelection,
    pasteClipboard,
    onPluralSelectionChange,
    pluralSelectionActive,
    // Queries
    plan,
    project,
    client,
    activities,
    dependencies,
    calendars,
    variance,
    // Derived
    tsldCalendar,
    todayIso,
    todayFraction,
    varianceByActivityId,
    // Per-activity note counts for the row badge (ADR-0046)
    noteCountByActivityId,
    // Gating / identity
    pen,
    currentUserId,
    canWrite,
    canWriteNotes: canWriteNotesValue,
    canEditSchedule,
    canRecalc,
    canProgress,
    /**
     * Why a pen-gated schedule command is shut, given a phrase naming what it does — `null` when it
     * is open (`docs/TECH_DEBT.md` #114.1). Bound here because this is the one place that holds
     * both halves the sentence needs: the role/pen split (`penReadOnly`, which `canEditSchedule`
     * has already fused away) and who currently holds the pen. A caller given only
     * `canEditSchedule` cannot tell a Viewer from a Planner without the lock, and every caller that
     * tried wrote a sentence that is false for one of them.
     */
    scheduleRefusal: refuseSchedule,
    // Schedule interchange export (ADR-0050 M4d) — every member may export (Viewer upward, a read-egress
    // of on-screen schedule data), so this is role-only (NOT pen-gated). Gates the Export menu's
    // "Interchange" group. Named to match the `canExportSchedule`
    // rbac fn end-to-end. False for a signed-out / unknown role.
    canExportSchedule: canExportSchedule(role),
    // External-Guest share links (ADR-0051 F-M4): who may create/list/revoke a plan's share links —
    // Planner + Org Admin (`plan:share`, a governance act that mints a bearer credential), NOT pen-gated
    // (it grants read access, it doesn't edit the plan). Gates the toolbar Share affordance. Named to match the `canSharePlan` rbac fn; false for a signed-out role.
    canShare: canSharePlan(role),
    canManageLogic,
    penReadOnly,
    // Neither may ever edit the plan, so neither is shown a row of editing commands switched off. A
    // Contributor's own commands, progress and notes, are not among them.
    viewOnly: !canWrite,
    // Unified auto-recalc (ADR-0032 M3): the manual Recalculate button flushes it.
    autoRecalc,
    // Local UI state
    editing,
    setEditing,
    // Resource-view lens (Stage E, ADR-0049): the ephemeral open flag + toggle the `resource-view`
    // toolbar item drives; the workspace mounts the `ResourceStripPanel` + strip band when open.
    resourceViewOpen,
    toggleResourceView,
    // Over-allocation highlight (Stage E M2): the ephemeral mode flag + toggle the `over-allocation`
    // toolbar item drives; TsldPanel flags the over-allocated bars when on.
    overAllocationHighlight,
    toggleOverAllocation,
    logicActivity,
    setLogicActivity,
    // The Logic entry point every host calls (canvas bar, row menu, keyboard Enter): it builds the
    // editor intent for the Logic tab.
    onOpenLogic,
    // The coalesced keyboard lag nudge, composed once here.
    nudgeDependencyLag,
    // The toolbar **Add note** opener (toolbar quick-wins U4/A4): opens the editor's Notes tab.
    revealActivityNotes,
    // Activity edit/delete targeted from the floating selection bar (rendered by ActivityCrudDialogs).
    editActivityId,
    setEditActivityId,
    deleteActivityId,
    setDeleteActivityId,
    onEditActivity,
    // The conflict remedy route (ADR-0094 M4) — see the callback for why it composes the two
    // existing openers rather than setting the intent itself.
    onOpenActivityEditorAt,
    onDeleteActivity,
    // Dissolve target (WBS improvements M2) — set by the canvas selection bar, rendered by
    // ActivityCrudDialogs.
    dissolveActivityId,
    setDissolveActivityId,
    onDissolveSummary,
    // The tabbed editor's single open intent + the per-scope gate every host shares (ADR-0060 §7,
    // M5). Flag-off `editorIntent` is never set, so the legacy per-dialog state above still drives.
    editorIntent,
    setEditorIntent,
    activityEditorGating,
    // Canvas selection lifted to the workspace (toolbar quick-wins F0) + the toolbar's Update-progress
    // target (F3). `selectedActivity`/`progressActivity`
    // resolve from the live query, so they clear when their row is deleted.
    selectedActivityId,
    onSelectionChange,
    selectedActivity,
    // Plan notes right-side drawer (entry-route win 1): the open flag +
    // setter the toolbar Comments button and the drawer's Close control drive.
    notesOpen,
    setNotesOpen,
    // The Float paths panel's whole state, actions and derived emphasis set, as ONE bundle rather
    // than eight loose fields — `PlanWorkspaceModel` is consumed by ~30 files and widening it a
    // field at a time is how it got to this length.
    floatPaths,
    // Resources opener from the canvas selection bar (entry-route win 2): opens the editor's
    // Resources tab.
    onResourcesActivity,
    // Report-progress opener from the canvas selection bar (entry-route) — reuses `progressActivityId`
    // so it opens the ONE workspace-hosted `ActivityProgressDialog`.
    onProgressActivity,
    // Steps dialog target from the canvas selection bar (entry-route + earned-value/steps flags): the
    // opener + resolved row + close setter, mirroring the resources trio.
    onStepsActivity,
    // Make milestone… (ADR-0162 decision 4): the opener every surface calls, the resolved target the
    // one workspace-mounted dialog reads, and its confirm/close.
    onMakeMilestone,
    makeMilestoneActivity,
    makeMilestoneOpen,
    makeMilestoneOpening,
    confirmMakeMilestone,
    closeMakeMilestone,
    // Clear a hand-placed `visualStart` (toolbar quick-wins F5) — the null-visualStart PATCH + undo
    // inverse + auto-recalc; only the existing PATCH hook, so the parity gate is untouched.
    clearVisualPlacement,
    // Undo/redo recording seam (ADR-0048, dark M1). `ActivityCrudDialogs` calls this when the shared
    // edit dialog saves so a definition edit joins the reposition/relane commands recorded inline in
    // the TSLD callbacks.
    recordActivityUpdate,
    // Undo/redo recording seams for delete (ADR-0048 M2). `ActivityCrudDialogs` calls
    // `recordActivityDelete` after a successful delete, with the batch it returned — an id-stable
    // restore, a WBS phase and its subtree included (`docs/TECH_DEBT.md` #230); the
    // Logic panel calls `recordDependencyRemove` after a successful link removal.
    recordActivityDelete,
    // A dissolve is one undo step (undo-redo M6) — see `recordActivityDissolve`.
    recordActivityDissolve,
    recordDependencyRemove,
    recordDependencyAdd,
    recordDependencyEdit,
    saveLink,
    removeLinkFromCard,
    // The records beside the bar (undo-redo M3). Each is called by the surface that makes the write —
    // a dialog, a tab, a bar — with the rows on either side of it, so the history records what landed.
    recordActivityCreate,
    recordReparent,
    recordStepsSaved,
    /** After any progress save: recalculates, and records it for undo where that applies. */
    onProgressSaved: progressFollow.onProgressSaved,
    onProgressUpdateSaved,
    updateDrafts,
    /** Progress other people reported while this plan was open, for the dock. */
    progressNotice: progressFollow.notice,
    dismissProgressNotice: progressFollow.dismissNotice,
    recordAssignmentEdit,
    recordCrossPlanLinkAdd,
    recordCrossPlanLinkRemove,
    // The history seam itself, for the swimlane writes (M2-T9): they build their own commands
    // (`swimlane-commands.ts`) inside `useSwimlaneActions`, which records them as it writes. They move
    // no drawn span and no lane, so there is no `beginLayoutEdit` to take.
    recordSwimlaneEdit: editHistory.record,
    // The same seam for the Codes… dialog's type and value writes (P6 activity codes, M3-T1): its
    // actions build their commands (`code-commands.ts`) and record them as they write, and move no
    // drawn span, so there is no `beginLayoutEdit` to take either.
    recordCodeEdit: editHistory.record,
    // Undo/redo user-visible surface (ADR-0048 M3): the toolbar Undo/Redo items + the workspace
    // keybindings drive this, sharing the ONE history instance the recording seams above push onto.
    undoRedo,
    /** What the last undo/redo press came to, for the dock's `'history'` strip (undo-redo M1). */
    historyResult,
    /**
     * What the dock says after an edit moved a bar clear of an overlap (NetPoint-layout M3), or
     * null. Its `Undo` is `undoRedo.undo`, and it is withdrawn the moment anything else is on top of
     * the stack — see `use-auto-resolve-overlaps.ts`.
     */
    layoutResolved: autoResolve.notice,
    dismissLayoutResolved: autoResolve.dismissNotice,
    /**
     * The edit offer (ADR-0216): a placed bar an edit newly left before its logic, with **Follow
     * logic** (`accept`, one undo step) and **Keep it here** (`dismiss`), or null. Withdrawn the
     * moment anything else is on top of the undo stack.
     */
    followEdit: followOffer.offer,
    acceptFollowEdit,
    keepFollowEdit,
    dismissFollowEdit: followOffer.dismiss,
    announceFollowEditShown: followOffer.announceShown,
    /**
     * The whole-plan offer (ADR-0216 D6): every placed bar the plan holds before its logic, with
     * **Follow logic** (`acceptFollowPlan`, one undo step) and **Dismiss**, or null. A standing
     * condition: not announced, dismissible for the session, omitted without the pen.
     */
    followPlan: followPlan.offer,
    followPlanOverLimit: followPlan.overLimit,
    /**
     * The ids "let all follow" would move, whatever the pen: the selection bar's arrow reads whether
     * the selected bar is one of them and how many there are (ADR-0216 D6, the short-window route).
     */
    followPlanTargetIds: followPlan.targetIds,
    acceptFollowPlan,
    dismissFollowPlan,
    closeFollowPlanConfirmation: followPlan.closeConfirmation,
    /** The canvas's plural-selection operations (`docs/specs/canvas-multi-select/` M4). */
    bulkOperations,
    applyLevelling,
    /** The ADR-0064 T7 quiescence seam + its drop signal, handed to the canvas by the workspace. */
    autoRecalcHold: { hold: autoRecalc.hold, release: autoRecalc.release },
    dropLinkPickSignal,
    // TSLD edit callbacks
    onTsldCreate,
    addGanttRow,
    onTsldReposition,
    // Bar-end resize (ADR-0052 M2 finish, M3 start): the
    // full-definition durationDays PATCH (+ a hand-placed `visualStart` for a start drag) +
    // coalesced recalc + coalesced undo. The `mode-aware SNET` half of this sentence described
    // ADR-0052 §3's `EARLY` branch, which M-F deleted along with the mode.

    onTsldResize,
    // Lag-anchor drag / Logic-panel lag nudge (ADR-0052 M3): the dependency PATCH echoing the
    // unchanged type + lag calendar + coalesced recalc + coalesced undo.
    onTsldLag,
    onTsldLink,
    onTsldAutoArrange,
    onTsldRefresh,
    // Compose a Level of Effort span from two driver activities (Stage D)
    // — reuses the shipped LOE type/API; one undoable action with rollback-on-partial-failure.
    createLoeSpan,
  };
}

export type PlanWorkspaceModel = ReturnType<typeof usePlanWorkspaceModel>;

/**
 * What Make milestone… says once the recalculated row has arrived (spec US-3): the kind it now is
 * and the date it now reads, taken from that row — `visualEffective*`, the dates every bar draws
 * from, falling back to the early dates. Without a date (a plan with no computed schedule) it says
 * the kind alone rather than inventing one.
 */
export function makeMilestoneSentence(
  name: string,
  type: MilestoneChoice,
  row: Pick<
    ActivitySummary,
    'visualEffectiveStart' | 'visualEffectiveFinish' | 'earlyStart' | 'earlyFinish'
  > | null,
): string {
  const kind = type === 'FINISH_MILESTONE' ? 'a finish milestone' : 'a start milestone';
  const date =
    row === null
      ? null
      : type === 'FINISH_MILESTONE'
        ? (row.visualEffectiveFinish ?? row.earlyFinish)
        : (row.visualEffectiveStart ?? row.earlyStart);
  const dated = date === null ? '' : `, dated ${formatCanvasDate(date, { weekday: true })}`;
  return `${name} is now ${kind}${dated}. Its successors and float are unchanged.`;
}

/** The plan detail, narrowed to loaded — the screen guards pending/error before rendering a layout. */
export type LoadedPlan = NonNullable<PlanWorkspaceModel['plan']['data']>;
