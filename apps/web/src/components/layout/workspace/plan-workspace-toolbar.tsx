import type { ActivitySummary, ActivityType, DependencySummary } from '@repo/types';
import { useQuery } from '@tanstack/react-query';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import {
  ActivityBottomPanel,
  ActivityPanelCollapsedBar,
  useActivityPanelModel,
} from './activity-bottom-panel';
import { ActivityCrudDialogs } from './activity-crud-dialogs';
import { CanvasDock, CanvasDockProvider } from './canvas-dock';
import { focusOutsideInert, planSurfaceTarget } from './focus-reachable';
import { FOLLOW_PLAN_BUSY_REASON, followPlanOverLimitReason } from './follow-logic-offer';
import { PlanChromeDialogs } from './plan-chrome-dialogs';
import { PlanDialogs } from './plan-dialogs';
import { PlanFactsProvider } from './plan-facts-host';
import { PenStatusHost } from './plan-slot-host';
import { PlanShortcutsHelp } from './PlanShortcutsHelp';
import { ResourceStripPanel } from './resource-strip-panel';
import { revealTakesFocus } from './reveal-focus';
import { docksToClose, focusDockTrigger, type RightDock } from './right-docks';
import { GANTT_SWIMLANES_FAILED_NOTE, SwimlanesFailedRegion } from './swimlanes-failed-notice';
import { TouchGestureHint } from './touch-gesture-hint';
import {
  CANVAS_MIN_HEIGHT,
  DOCK_MIN_HEIGHT,
  PANEL_MAX_HEIGHT,
  PANEL_MIN_OPEN,
  isShortBody,
  useActivityPanelPrefs,
} from './use-activity-panel-prefs';
import { useDockOpener } from './use-dock-opener';
import { useLateOverlayAnnouncement } from './use-late-overlay-announcement';
import { NOTES_PANEL_MIN_WIDTH, useNotesPanelPrefs } from './use-notes-panel-prefs';
import { usePlanWorkspaceKeyScope } from './use-plan-workspace-key-scope';
import type { LoadedPlan, PlanWorkspaceModel } from './use-plan-workspace-model';
import { useRightDockSize } from './use-right-dock-size';
import { useShortBodySwap } from './use-short-body-swap';
import { useTouchGestureHint } from './use-touch-gesture-hint';
import { useWorkspaceMedia } from './workspace-media';
import { distanceFromEdgeInLayout, layoutRect } from './workspace-scale';
import { WorkspaceScaleBand } from './workspace-scale-provider';
import { CanvasLoading } from './workspace-skeleton';

import { Breadcrumbs } from '@/components/layout/breadcrumbs';
import { ChromePortal } from '@/components/layout/chrome/chrome-slot';
import { useRegisterShortcutsAction } from '@/components/layout/chrome/help-action';
import { PlanStatusBar } from '@/components/layout/status/plan-status-bar';
// The pure module directly, not through `plan-status-bar`'s compatibility re-export. That re-export
// exists so `plan-status-bar.test.tsx` passed UNEDITED through M2-T1's extraction — it is a seam for
// an existing consumer, and its own docblock says new ones should come here instead. This import was
// added by that same epic and did not follow the rule the epic wrote, which the component review
// caught: a rule its author's own next file ignores is a rule that lasts one commit.
import { deriveScheduleState, type ScheduleState } from '@/components/layout/status/schedule-state';
import { useAnnounce } from '@/components/ui/announcer';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { NoticeStrip } from '@/components/ui/notice-strip';
import { PanelResizer } from '@/components/ui/panel-resizer';
import { SheetHeader } from '@/components/ui/sheet';
import { PanelSurface } from '@/components/ui/surface';
import { Deck, Toolbar, splitByRow } from '@/components/ui/toolbar';
import { clampSize } from '@/components/ui/use-resizable-panel-prefs';
import {
  ActivityQuickCard,
  isQuickEditable,
  seedProgress,
  useUpdateActivityProgress,
  type ActivitiesTableCodeBulk,
  type ActivitiesTableSwimlanes,
  type ActivityQuickEdit,
} from '@/features/activities';
import { useUpdateActivityFields } from '@/features/activities/api/use-activities';
import { useBaselines, useBaselineVariance } from '@/features/baselines/api/use-baselines';
import { baselineSlipDays } from '@/features/baselines/model/baseline-slip';
import {
  CodeAssignButton,
  CodeAssignControl,
  CodeBulkAssignBar,
  CodeSwimlaneLanePlannerProvider,
  deriveCodesGate,
  useCodeColumns,
  useCodeTypes,
  useCodesDialog,
  useTableCodeColumns,
} from '@/features/codes';
import { formatLag, lagEndpoint, lagHoursPerDay, LinkCard } from '@/features/dependencies';
import {
  FloatPathsPanel,
  useFloatPathsPanelPrefs,
  FLOAT_PATHS_PANEL_MIN_WIDTH,
} from '@/features/float-paths';
import { GanttPanel, usePlanViewMode } from '@/features/gantt';
import { GanttLegend } from '@/features/gantt/components/GanttLegend';
import { GanttLogicPane } from '@/features/gantt/components/GanttLogicPane';
import {
  isDefaultWidths,
  resolveColumnWidths,
  shownColumns,
  pinnedExtraWidth,
  openingNameWidth,
} from '@/features/gantt/layout/column-widths';
import { narrowThreshold } from '@/features/gantt/layout/narrow-default';
import { UNASSIGNED_ROW_ID } from '@/features/gantt/layout/row-model';
import { settleBarWrite, type GanttBarDrag } from '@/features/gantt/model/bar-drag';
import { commitCell } from '@/features/gantt/model/cell-commit';
import type { ParsedHiddenColumns } from '@/features/gantt/model/gantt-view-state';
import { useGanttAuthoring } from '@/features/gantt/model/use-gantt-authoring';
import { useGanttColumnWidths } from '@/features/gantt/model/use-gantt-column-widths';
import { useGanttGridEditing } from '@/features/gantt/model/use-gantt-grid-editing';
import { useGanttGridPrefs } from '@/features/gantt/model/use-gantt-grid-prefs';
import { useGanttOpening } from '@/features/gantt/model/use-gantt-opening';
import { useGanttViewState } from '@/features/gantt/model/use-gantt-view-state';
import { PlanNotesSection } from '@/features/notes';
import {
  buildSelectionBarContext,
  type SelectionContextInput,
} from '@/features/plan-actions/build-selection-context';
import { clearVisualPlacementGate } from '@/features/plan-actions/conflict-remedy';
import { defaultMilestoneType } from '@/features/plan-actions/make-milestone-gate';
import { MakeMilestoneDialog } from '@/features/plan-actions/MakeMilestoneDialog';
import { SelectionActionsBar } from '@/features/plan-actions/selection-actions';
import { HANDOFF_ACTIONS, lockCopy, PenStatusCluster, usePenLockView } from '@/features/plan-lock';
import { PLAN_STATUS_LABELS, plansQueryOptions } from '@/features/plans';
import {
  LIVE_REVISION,
  REVISION_PANEL_MIN_WIDTH,
  RevisionComparePanel,
  REVISION_COMPARE_INCLUDES,
  isCrossPlanCompare,
  useCrossPlanRevisionCompare,
  useRevisionCompare,
  useRevisionComparePanelPrefs,
} from '@/features/revision-compare';
import { ProgrammeScheduleSection, useScheduleSummary } from '@/features/schedule';
import {
  HEALTH_PANEL_MIN_WIDTH,
  ScheduleHealthPanel,
  useCriticalPathTest,
  useScheduleHealth,
  useScheduleHealthPanelPrefs,
} from '@/features/schedule-health';
import {
  SWIMLANE_GROUND,
  useCodeSwimlaneAssignment,
  useBuildCodeSwimlaneLanePlanner,
  useCodeSwimlaneSource,
  useSwimlaneAssignment,
  useSwimlaneManagement,
  useSwimlaneScene,
} from '@/features/swimlanes';
import {
  HistoryResultStrip,
  LayoutResolvedStrip,
  FollowLogicStrip,
  TsldPanel,
  barDateSourceFor,
} from '@/features/tsld';
import { EditConflictBanner } from '@/features/tsld/components/EditConflictBanner';
import { legendDrawnFor, type LensLegendInfo } from '@/features/tsld/components/TsldLegend';
import { TsldLegendPanel } from '@/features/tsld/components/TsldLegendPanel';
import { deriveDiagramSource } from '@/features/tsld/model/derive-diagram-source';
import { buildColourLegend } from '@/features/tsld/render/lenses';
import { lensLegendVarPalette } from '@/features/tsld/render/palette';
import type { ResourceStripSnapshot } from '@/features/tsld/render/resource-strip';
import { makeWorkingDayPredicate } from '@/features/tsld/render/time-scale';
import type { CommandClass } from '@/features/tsld/toolbar/canvas-directed-commands';
import { DiagramViewportCluster } from '@/features/tsld/toolbar/diagram-viewport-cluster';
import {
  ALL_PROMOTION_ENTRIES,
  buildTsldToolbarItems,
} from '@/features/tsld/toolbar/tsld-toolbar-items';
import { useLegendPanelPrefs } from '@/features/tsld/toolbar/use-legend-panel-prefs';
import { useMinimapPanelPrefs } from '@/features/tsld/toolbar/use-minimap-panel-prefs';
import { usePromotionFocusFollow } from '@/features/tsld/toolbar/use-promotion-focus';
import {
  swimlanesShown,
  useTsldCanvasUiState,
} from '@/features/tsld/toolbar/use-tsld-canvas-ui-state';
import {
  useTsldToolbarContext,
  type PlanDialogKind,
} from '@/features/tsld/toolbar/use-tsld-toolbar-context';
import {
  blockedHistoryResult,
  historyResultAction,
  historyResultMessage,
  isHistoryFailure,
} from '@/features/undo-redo';
import { useReparentActivities } from '@/features/wbs';
import { WeeklyUpdatePanel } from '@/features/weekly-update';
import { barDatesFor } from '@/lib/bar-dates';
import { SHORT_QUERY } from '@/lib/breakpoints';
import { activitySchedulingHoursPerDay } from '@/lib/effective-hours-per-day';
import { cn } from '@/lib/utils';

/**
 * The Codes… dialog, fetched the first time it is asked for (see `useCodesDialog`). Imported by its
 * deep path on purpose: the `@/features/codes` barrel is statically imported by the workspace, so
 * exporting the component from it would pull the whole dialog into the plan's entry chunk.
 */
const CodesDialog = lazy(() =>
  import('@/features/codes/components/CodesDialog').then((m) => ({ default: m.CodesDialog })),
);

/** The swimlane dialogs, fetched the first time one is asked for (see `swimlaneDialogsWanted`). */
const SwimlaneDialogs = lazy(() =>
  import('@/features/swimlanes/components/SwimlaneDialogs').then((m) => ({
    default: m.SwimlaneDialogs,
  })),
);

/**
 * The height of the time-ruler band at the top of the canvas (`TsldCanvas`'s sticky date ruler), in
 * px — measured 40 in every cell of `docs/specs/retire-single-pane-workspace/m0-measurement.md` §2
 * (ADR-0151: a constant carries its justification).
 *
 * A canvas row shorter than the band shows a ruler and no bar, so nothing in it can be used; the
 * workspace makes such a row `inert` rather than leaving focusable controls in a box nobody can see
 * into (WCAG 2.4.7 / 2.4.11). It is the floor for "a sliver", not a layout target.
 */
const RULER_BAND_PX = 40;

/**
 * Whether this workspace gives the Gantt row menus. One value feeds both the grid pane's floor
 * (`pinnedExtraWidth`: the menu is a column of the pinned block) and the `rowMenuContextFor` prop,
 * so the pane cannot reserve a column the panel does not draw, or the reverse (#494).
 */
const GANTT_HAS_ROW_MENUS = true;

/**
 * The mode row's two switches, named (`docs/TECH_DEBT.md` #201).
 *
 * `Diagram | Gantt` is the one two-way switch left in the mode row (ADR-0148 deleted the
 * `Early mode | Visual mode` switch beside it), and the seven-group taxonomy puts it in `lens`.
 *
 * This replaces a single override, `{ lens: 'Scheduling and view' }`, which was the honest thing to
 * do while the primitive could only name a whole taxonomy group: a compound name at least stopped
 * the cluster announcing itself as "Display" (also the deck's `lens` group name — two regions, one
 * word). It could not say where one switch ended, because there was nothing in the markup that
 * knew.
 *
 * **"Plan view", not "View"** — `Toolbar.tsx:44-46` records a UX review rejecting exactly that
 * collision once already: `View ▾` is the deck's display-toggles trigger and `Display` is the
 * `lens` default, so a third "View" would give a screen-reader user one word for a mode group, a
 * menu of lenses and a trigger. Confirmed by the product owner, 2026-08-30.
 *
 * `plan-mode-segments.structural.test.ts` asserts this map covers every segment on the row, and
 * that every item on the row has one — so an item added without a segment fails CI rather than
 * silently reinstating the undifferentiated group.
 */
export const PLAN_MODE_SEGMENT_LABELS = {
  'view-mode': 'Plan view',
} as const;

/**
 * **The row-purpose captions are gone** (ADR-0090 M2-T6, landed at M5 — see below).
 *
 * A ux review once asked for them, and the plan committed to removing them again with the
 * replacement stated: each `role="group"` keeps its own visible hairline and its own accessible
 * name, and after M2's consolidation the rows are short enough to read without a gutter telling you
 * what they are. That is the trade, said out loud rather than quietly reversed.
 *
 * **One edit fixed three things.** 64 px of gutter per row; the collision where "Navigate" was both
 * the visible Row-1 caption and the `frame` group's `aria-label`, so AT announced it twice; and the
 * ux finding that neither caption described more than a fraction of its row — Row 1's "Navigate"
 * captioned five taxonomy groups, most of which do not navigate.
 *
 * **It is recorded here because it did not ship when it was supposed to.** M2-T6 specified this as
 * concrete steps, M2 shipped without them, and neither ADR-0090's "as built" section nor
 * `docs/TECH_DEBT.md` recorded the omission — a committed-to fix that silently did not happen,
 * which is the mirror image of the drift ADR-0058 was written about. The M5 ux gate found it.
 */

/**
 * The **canvas-maximal, toolbar-hosted** plan workspace (ADR-0031) — and, since ADR-0088 D3 retired
 * `VITE_CANVAS_TOOLBAR` and deleted the ADR-0030 layout that flag selected, the **only** plan
 * workspace there is (`PlanWorkspace` is now a thin re-export of this component).
 * It collapses the ADR-0030 chrome bands into a **one-line header**
 * (breadcrumb ending at the plan name + status pill + compact pen status) plus a
 * registry-driven **`Deck`** (ADR-0185: five named groups on a Look line, always live, and a Do line,
 * whose pen-gated authoring cluster shades as a set), over a **full-height chromeless canvas**
 * with the activities panel **collapsed by default** so the canvas gets the room. Every former band
 * (view toggles, legend, summary, plan actions, shortcuts) lives inline in the two rows or one click
 * away in their popovers.
 */
export function ToolbarPlanWorkspace({
  model,
  plan,
}: {
  model: PlanWorkspaceModel;
  plan: LoadedPlan;
}): React.ReactElement {
  // One shared canvas UI state drives both the chromeless canvas and the toolbar (ADR-0031).
  const canvasUi = useTsldCanvasUiState(plan.id);
  // The neutral swimlane input for the canvas and the export (swimlanes ui-architecture C8, C11). Built
  // here and not in the model because "shown" is the lens state, which lives in `canvasUi` (C1). A plan
  // with no hand-made swimlanes fetches nothing and `input` is `null`: the diagram is the swimlane-free
  // one. Memoised inside the hook, so the identity is stable across renders whose inputs are equal.
  const swimlanesAreShown = swimlanesShown(
    canvasUi.lensState.swimlanesOverride,
    plan.swimlaneSource,
  );
  const swimlaneScene = useSwimlaneScene({
    orgSlug: model.orgSlug,
    planId: model.planId,
    source: plan.swimlaneSource,
    level: plan.swimlaneWbsLevel,
    codeTypeId: plan.swimlaneCodeTypeId,
    activities: model.activities.data,
    shown: swimlanesAreShown,
  });
  // Setting up and managing swimlanes (M2-T9): the gutter's width and commands, the lens's button, and
  // the four dialogs, from one hook. The gutter is reserved only while a scene is drawn, so with
  // swimlanes hidden the width is 0.
  const swimlaneManagement = useSwimlaneManagement({
    orgSlug: model.orgSlug,
    planId: model.planId,
    plan,
    shown: swimlaneScene.input !== null,
    swimlaneCount: swimlaneScene.count,
    activities: model.activities.data,
    gate: { writable: model.canEditSchedule, reason: model.scheduleRefusal('change swimlanes') },
    record: model.recordSwimlaneEdit,
  });
  // The four dialogs are loaded the first time one is asked for, and stay mounted after (they unmount
  // their own contents on close). Almost no session ever opens one, so none of their code is paid for
  // on the way into the plan.
  const swimlaneDialogState = swimlaneManagement.dialogs.state;
  const [swimlaneDialogsWanted, setSwimlaneDialogsWanted] = useState(false);
  if (
    !swimlaneDialogsWanted &&
    (swimlaneDialogState.setup ||
      swimlaneDialogState.manage ||
      swimlaneDialogState.renameId !== null ||
      swimlaneDialogState.deleteId !== null)
  ) {
    setSwimlaneDialogsWanted(true);
  }
  // Codes… (P6 activity codes, M3-T1). Its writes are pen-gated like every other structural plan write.
  // `roleDenied` is the hierarchy-writer role rule (Planner, Org Admin: the roles holding `code:create`,
  // `code:update`, `code:delete` and `code:restore`, `org-permissions.ts`), read off `model.canWrite`,
  // which is false while the role is still unknown: an unresolved session is denied, never allowed.
  // No pen hand-off will ever open the controls for a role that cannot write.
  const codesDialog = useCodesDialog();
  const codesRoleDenied = !model.canWrite;
  const codesWritable = model.canEditSchedule;
  const codesReason = model.scheduleRefusal('change codes');
  const codesGate = useMemo(
    () =>
      deriveCodesGate({
        writable: codesWritable,
        reason: codesReason,
        roleDenied: codesRoleDenied,
      }),
    [codesWritable, codesReason, codesRoleDenied],
  );
  // The Codes row of the table's ticked-rows bar (M3-T3). Offered only once the plan has a code type: with
  // none there is nothing to set, and ticking would lead to a control that cannot change anything. The
  // renderer closes over the workspace's one history seam, so the set is the same undo step wherever it
  // is made.
  const codeTypesForBulk = useCodeTypes(model.orgSlug, model.planId);
  const recordCodeEdit = model.recordCodeEdit;
  const renderCodeBulk = useCallback<ActivitiesTableCodeBulk>(
    ({ activities, gate, companion, onDone, onClear }) => (
      <CodeBulkAssignBar
        orgSlug={model.orgSlug}
        planId={model.planId}
        activities={activities}
        gate={gate}
        record={recordCodeEdit}
        companion={companion}
        onDone={onDone}
        onClear={onClear}
      />
    ),
    [model.orgSlug, model.planId, recordCodeEdit],
  );
  const codeBulk = (codeTypesForBulk.data?.length ?? 0) > 0 ? renderCodeBulk : undefined;
  // Set code… on the diagram's two selection bars and the Gantt dock (M3-T4): the same control and the
  // same history seam as the table's, handed to `features/tsld` and `features/plan-actions` as render
  // functions because neither may import `features/codes`. Memoised, because the single bar's context
  // is rebuilt whenever `panel`'s identity changes. Absent while the plan has no code type.
  const hasCodeTypes = (codeTypesForBulk.data?.length ?? 0) > 0;
  const setCodeHost = useMemo(
    () =>
      hasCodeTypes
        ? {
            panel: (
              activity: ActivitySummary,
              gate: { writable: boolean; reason: string | null },
              initialFocus: React.RefObject<HTMLSelectElement | null>,
            ) => (
              <CodeAssignControl
                orgSlug={model.orgSlug}
                planId={model.planId}
                activities={[activity]}
                gate={gate}
                record={recordCodeEdit}
                selectRef={initialFocus}
              />
            ),
            action: (
              activities: readonly ActivitySummary[],
              gate: { writable: boolean; reason: string | null },
            ) => (
              <CodeAssignButton
                orgSlug={model.orgSlug}
                planId={model.planId}
                activities={activities}
                gate={gate}
                record={recordCodeEdit}
              />
            ),
          }
        : null,
    [hasCodeTypes, model.orgSlug, model.planId, recordCodeEdit],
  );
  const swimlanesManage = useMemo(
    () => ({ label: swimlaneManagement.manageLabel, open: swimlaneManagement.openSwimlanes }),
    [swimlaneManagement.manageLabel, swimlaneManagement.openSwimlanes],
  );
  // The activities panel's narrowed, stable slice of the model (`docs/TECH_DEBT.md` #334, M2-F1): the
  // whole `model` is a new object every render, and this component renders on every canvas selection.
  const activityPanelModel = useActivityPanelModel(model);
  const [dialog, setDialog] = useState<PlanDialogKind | null>(null);
  // The on-canvas floating Legend panel (ADR-0031 amendment): open state + drag position persist here,
  // toggled from the toolbar's Legend control and rendered over the canvas below.
  const legend = useLegendPanelPrefs();
  const minimap = useMinimapPanelPrefs();
  // The "Diagram viewport" cluster (toolbar-redesign M4): the node the canvas publishes for it and
  // the canvas's own answer to "is there room for the minimap", both held as state because a ref
  // would not re-render the portal or the toggle's reason when they arrive.
  const [viewportSlot, setViewportSlot] = useState<HTMLDivElement | null>(null);
  const [minimapRoom, setMinimapRoom] = useState(true);
  // Resource-view lens (Stage E, ADR-0049): the DOM `ResourceStripPanel`
  // publishes its strip snapshot here; the workspace forwards it (and the active flag) to the canvas,
  // which paints the demand bars on its sibling strip layer. `resourceViewActive` reserves the band +
  // mounts the panel — only when the lens is open and the plan is diagrammable (has a data date).
  const [stripSnapshot, setStripSnapshot] = useState<ResourceStripSnapshot | null>(null);
  const onStripSnapshot = useCallback(
    (snapshot: ResourceStripSnapshot | null) => setStripSnapshot(snapshot),
    [],
  );
  const resourceViewActive = model.resourceViewOpen && plan.plannedStart !== null;
  const setNotesOpen = model.setNotesOpen;
  // The docked Health check panel (health M2) — ephemeral open state, owned here like the other
  // right docks. No VITE_ flag (ADR-0088 D1): the rollback is a commit boundary.
  const [healthOpen, setHealthOpen] = useState(false);
  // The health panel's Gantt reveal channel (M3-T2): the offender the planner last pressed. An
  // EVENT lifted into state, because the Gantt's scroll + ancestor-expand hang off
  // `bringIntoViewActivityId` and the two existing sources (search nav, float paths) are standing
  // states a health activation satisfies neither of — without this, pressing an offender in the
  // Gantt moves the selection and reveals nothing. Cleared when the dock closes, so the standing
  // sources resume.
  const [healthRevealId, setHealthRevealId] = useState<string | null>(null);
  // The docked revision comparison (ADR-0125, revision M2) — the fourth right dock. The two sides
  // are EPHEMERAL state, not URL state: a comparison is a question a planner asks while looking at
  // the plan, not a place they navigate to, and putting revision ids in the URL would make a shared
  // link 404 for anybody whose organisation does not hold those baselines. No VITE_ flag (spec D7 /
  // ADR-0088 D1): the rollback is a commit boundary.
  const [revisionsOpen, setRevisionsOpen] = useState(false);
  // The comparison's Gantt reveal channel (M3-T1), the health dock's shape verbatim: an EVENT
  // lifted into state, because the Gantt's scroll + ancestor-expand hang off
  // `bringIntoViewActivityId` and selection alone scrolls nothing there. Cleared when the dock
  // closes, so the standing sources resume.
  const [revisionRevealId, setRevisionRevealId] = useState<string | null>(null);
  const [revisionFrom, setRevisionFrom] = useState<string | null>(null);
  const [revisionTo, setRevisionTo] = useState<string>(LIVE_REVISION);
  /**
   * The OTHER plan to compare against, or `null` for this plan's own revisions — the default and
   * the shipped behaviour.
   *
   * Local state rather than a URL param, matching every other choice inside this dock: the dock's
   * own open state is already the host's, and a picker inside a panel is not a destination.
   */
  const [comparePlanId, setComparePlanId] = useState<string | null>(null);
  /**
   * Whether a comparison pair is chosen — derived from the PICKERS and never from the payload.
   *
   * A stale query result outliving a cleared pair would otherwise leave the `Compare on diagram`
   * toggle enabled over a comparison nobody selected (M6-T2's second refusal); and an empty ghost
   * array is a real answer meaning "nothing moved", not "no pair", so inferring from it would
   * refuse the overlay with a sentence telling the planner to choose two revisions they already
   * chose. `to` always has a value (it defaults to the live plan), so the pair turns on `from`.
   */
  const hasRevisionPair = revisionFrom !== null || comparePlanId !== null;

  /**
   * **The comparison's two queries, HOISTED above the toolbar context** — because the exported
   * picture's title has to name both plans, and the toolbar context is built before the dock's
   * own section of this file. Kept as one block rather than splitting the cross-plan half out: two
   * halves of one decision, fifty lines apart, is how one comes to be edited and the other not.
   *
   * They gate on `revisionsOpen` rather than `revisionsDockActive`, which is defined below and is
   * that value verbatim.
   */
  // Enabled-gated on the dock being open AND on a pair being chosen, so a closed dock costs
  // nothing and an unanswered picker is not a failed request.
  const revisionCompare = useRevisionCompare(
    model.orgSlug,
    model.planId,
    revisionFrom,
    revisionTo,
    revisionsOpen,
    // **The change list is requested here or it does not exist.** The panel renders its view
    // switch only when the payload carries `changes`, so omitting this include would leave the
    // whole milestone dark behind a control nobody can reach — ADR-0081's shape, which this
    // register has now recorded five times. Progress is deliberately NOT requested: it moves on
    // nearly every activity every week and would bury the classes that explain a date move.
    //
    // `ghosts` rides along for the same ADR-0081 reason `changes` does: the `Compare on diagram`
    // toggle is derived from a pair being chosen, so omitting the include would leave a lit control
    // that draws nothing. It costs one array on a response the dock has already asked for, and
    // only for CHANGED activities.
    REVISION_COMPARE_INCLUDES,
  );
  /**
   * **The cross-plan comparison** — the same dock, another plan.
   *
   * Two hooks rather than one branching internally, mirroring the two routes: they take different
   * params and return different shapes, and a single hook would make `enabled` and the cache key
   * depend on a value the caller also has to reason about. Only one is ever enabled, so the dock
   * makes exactly one request either way.
   */
  const crossPlanCompare = useCrossPlanRevisionCompare(
    model.orgSlug,
    model.planId,
    comparePlanId,
    LIVE_REVISION,
    revisionTo,
    revisionsOpen,
    REVISION_COMPARE_INCLUDES,
  );
  /**
   * **One view of "the comparison", so every consumer below reads the same thing.**
   *
   * The overlay, the reveal channel and the panel all take whichever is live. Deriving each one
   * separately is how a diagram comes to draw one comparison while the panel names another.
   */
  const activeCompare = comparePlanId === null ? revisionCompare : crossPlanCompare;
  const compareGhosts = activeCompare.data?.ghosts;
  const compareLinks = activeCompare.data?.links;
  const compareGhostsUndrawable = activeCompare.data?.ghostsUndrawable ?? 0;
  const compareLinksUndrawable = activeCompare.data?.linksUndrawable ?? 0;
  // **One closure over the set** (health M2-T2 step 7): each dock's closer, keyed by the member
  // name, and `closeOtherDocks` derives what to close from `docksToClose` — so a fourth dock is one
  // map entry, never six hand-written statements of which five get written. Defined above every
  // opener so each can call it; reads the model's closers directly, which are stable.
  const modelFloatPathsClose = model.floatPaths.close;
  const closeDockOf: Record<RightDock, () => void> = useMemo(
    () => ({
      notes: () => setNotesOpen(false),
      floatPaths: modelFloatPathsClose,
      health: () => {
        setHealthOpen(false);
        setHealthRevealId(null);
      },
      // The chosen sides deliberately SURVIVE a close: reopening the dock should not make a planner
      // pick the same two revisions again because another dock stole the column for a moment.
      revisions: () => {
        setRevisionsOpen(false);
        setRevisionRevealId(null);
      },
    }),
    [setNotesOpen, modelFloatPathsClose],
  );
  const closeOtherDocks = useCallback(
    (opening: RightDock) => {
      for (const dock of docksToClose(opening)) closeDockOf[dock]();
    },
    [closeDockOf],
  );
  const revealComments = useCallback(() => {
    // Entry-route win 1: the Comments button is a genuine TOGGLE for the docked notes panel (open
    // when closed, close when open) — the panel docks in the layout below and pushes the canvas,
    // never overlays.
    // One-dock-at-a-time, derived from the SET (right-docks.ts) — never a hand-written pair.
    closeOtherDocks('notes');
    setNotesOpen((open) => !open);
  }, [setNotesOpen, closeOtherDocks]);

  /**
   * Hand focus to whichever plan surface is mounted — the Gantt's grid or the canvas's parallel
   * listbox (ADR-0026 D7).
   *
   * **One callback rather than one per view**, because its callers render in BOTH views and have no
   * business knowing which. It queries for the same reason `focusGanttGrid` does — neither panel
   * exposes a handle — and is referentially stable for the reason that one states.
   *
   * The Gantt first, then the canvas: only one of the two is in the document at a time, so the
   * order is a tie-break that never fires rather than a precedence.
   */
  const focusPlanSurface = useCallback(() => planSurfaceTarget()?.focus(), []);

  // **The right edge holds one dock at a time** (audit F4). Notes and Float paths are both docked
  // right columns, and each reserves `CANVAS_MIN_WIDTH` for the diagram only as a best-effort floor
  // (see `notesEffectiveMax` below) — two of them plus the Project Explorer rail on a 1280 px screen
  // leaves the picture unreadable, which is the half of the analysis that needs the pixels. So
  // opening one closes the other, here in the workspace that lays them out rather than in either
  // feature, which would have to know about a column it does not render.
  const floatPaths = model.floatPaths;
  const openFloatPathsWith = floatPaths.openWith;
  const closeFloatPaths = floatPaths.close;
  // Close the dock AND return focus — the notes dock's `closeNotes` rule, copied deliberately. The
  // panel's own Close button and its Escape handler both go through this, not through the raw
  // `close`: unmounting the focused Close button with nothing to catch focus strands it on `<body>`
  // (WCAG 2.4.3), which is what shipped until the a11y gate found it.
  //
  // **Three destinations, in order** (ADR-0135's hand-off, for a dock rather than a roving item):
  // the selection bar's Float paths control, which exists only while ONE activity is selected and is
  // searched from `document` because the plan's foot row is not a descendant of the workspace root;
  // else the control the panel was opened from, if it is still in the document (a Gantt row's `⋯`);
  // else the plan surface itself. The middle step is what the first version lacked: opened from a
  // row menu with nothing selected there is no bar control, and focus went to `<body>`, which also
  // silently disables every workspace accelerator (they are handlers on the root).
  const floatPathsOpener = useDockOpener();
  const closeFloatPathsAndFocus = useCallback(() => {
    closeFloatPaths();
    const opener = floatPathsOpener.take();
    const barControl = document.querySelector<HTMLElement>('[data-toolbar-item="float-paths"]');
    if (barControl) barControl.focus();
    else if (opener) opener.focus();
    else focusPlanSurface();
  }, [closeFloatPaths, floatPathsOpener, focusPlanSurface]);

  /**
   * Open Float paths into `targetId`, close it when it is already showing THAT activity, or
   * **retarget** when it is showing another. The target is **the activity the control belongs to** —
   * the selection bar's activity, or the Gantt row the menu was opened on — rather than "the
   * workspace selection", because a row menu acts on its own row (`rowMenuContextFor`). The old deck
   * item read the selection, which had to exist; this takes it as an argument, so a target is
   * required and never inferred (CQ-2). A press on a control whose activity is not the target must
   * not close the panel: its `aria-pressed` says "off", and a press on an off control turns it on.
   *
   * The opener is recorded at open time. A row menu's item is the active element when this runs, and
   * it unmounts with its menu — which restores focus to the `⋯` trigger a frame later — so a menu
   * item is resolved to its trigger there, after the menu has handed focus back.
   */
  const toggleFloatPathsInto = useCallback(
    (targetId: string) => {
      if (floatPaths.open && floatPaths.targetId === targetId) {
        closeFloatPathsAndFocus();
        return;
      }
      if (!floatPaths.open) {
        floatPathsOpener.remember();
        closeOtherDocks('floatPaths');
      }
      openFloatPathsWith(targetId);
    },
    [
      floatPaths.open,
      floatPaths.targetId,
      floatPathsOpener,
      closeFloatPathsAndFocus,
      openFloatPathsWith,
      closeOtherDocks,
    ],
  );

  // Close the health dock AND return focus — the Float-paths rule verbatim: the menu item that
  // opened this unmounts with its menu, so the stable ancestor (`analysis`, else the deck's `⋯`)
  // is the honest destination (WCAG 2.4.3).
  const closeHealthAndFocus = useCallback(() => {
    setHealthOpen(false);
    setHealthRevealId(null);
    focusDockTrigger('health');
  }, []);

  const toggleHealthCheck = useCallback(() => {
    if (healthOpen) {
      closeHealthAndFocus();
      return;
    }
    closeOtherDocks('health');
    setHealthOpen(true);
  }, [healthOpen, closeHealthAndFocus, closeOtherDocks]);

  // Close the comparison dock AND return focus — the health rule verbatim: the menu item that
  // opened this unmounts with its menu, so the stable ancestor (`analysis`, else the deck's `⋯`)
  // is the honest destination (WCAG 2.4.3).
  const closeRevisionsAndFocus = useCallback(() => {
    setRevisionsOpen(false);
    setRevisionRevealId(null);
    // The pair belongs to the open dock. Left set, `hasRevisionPair` kept the Compare-on-diagram
    // ghosts drawn over a comparison nobody could see or turn off from the dock, and the
    // Baseline switch then looked dead beneath them.
    setRevisionFrom(null);
    setRevisionTo(LIVE_REVISION);
    setComparePlanId(null);
    focusDockTrigger('revisions');
  }, []);

  const toggleRevisionCompare = useCallback(() => {
    if (revisionsOpen) {
      closeRevisionsAndFocus();
      return;
    }
    closeOtherDocks('revisions');
    setRevisionsOpen(true);
  }, [revisionsOpen, closeRevisionsAndFocus, closeOtherDocks]);

  // The view switch is router-backed, so the workspace (which is inside the router) owns it and
  // passes it down — exactly like `legend` and `revealComments`. Keeping `useNavigate` out of the
  // toolbar-context builder means the six spec files that render that builder standalone need no
  // router of their own.
  const [urlView, setPlanView] = usePlanViewMode();
  // The sheet is for whoever may report; its address opens the diagram for anybody else.
  const planView = urlView === 'update' && !model.canProgress ? 'tsld' : urlView;
  // Hoisted above the toolbar context because the PRINT path needs both, and re-deriving them
  // there would be the second derivation `host-parity.structural.test.ts` exists to prevent —
  // on the one artefact where a disagreement is least visible and most costly.
  // **Ungated with the mode** (one-planning-surface M-F-T5): the Late-start overlay reads the LATE
  // dates, has never consulted `schedulingMode`, and only carried `SCHEDULING_MODES_ENABLED &&`
  // because ADR-0033 shipped the two together.
  const lateOverlayActive = canvasUi.viewToggles.lateOverlay;
  /*
   * **The `schedulingMode` local is DELETED** (M-F-T6), and its story is worth one line: it existed
   * because the same ternary had been written out four times in this file, which a component review
   * flagged on sight as the shape this repository files as a defect (ADR-0073 C4, ADR-0094 M0). The
   * narrowing was correct and it is gone because the question is, along with all four readers.
   */

  /**
   * **Unconditional since the collapse** (M-F-T1): a bar is drawn where it is PLACED, on every
   * plan, and there is no mode left to consult. The flag gate went with the parameter — gating the
   * collapse on a `VITE_` constant would buy nothing an operator can use (ADR-0088 D1: it is
   * inlined at build time and every published image carries the default) while maintaining a
   * second product whose bars sit somewhere else.
   *
   * It now reads `lateOverlayActive` rather than the raw toggle, which is the value the print path
   * beside it already uses. The two agreed by accident while this resolved to `'early'` whenever
   * the flag was off; post-collapse they would not, and a second reading of "is the overlay on" is
   * exactly what the hoist above exists to prevent.
   */
  const barDateSource = barDateSourceFor(lateOverlayActive);
  useLateOverlayAnnouncement(lateOverlayActive);
  // Move to swimlane… for the selection bars and the table (M2-T10): one plan of the write, planned
  // against the projection the canvas draws. `null` — and so absent from both — unless the plan has
  // swimlanes to move to (hand-made, or made from a code). It works with the lens hidden (the list, or
  // the type's values, is the scene's own query).
  const handMadeAssignment = useSwimlaneAssignment({
    orgSlug: model.orgSlug,
    planId: model.planId,
    source: plan.swimlaneSource,
    activities: model.activities.data,
    barDateSource,
    dataDate: plan.plannedStart,
    shown: swimlanesAreShown,
    wbsBandOn: canvasUi.viewToggles.wbsBand ?? false,
    moveMany: model.bulkOperations.moveMany,
  });
  // A code source (p6-activity-codes M4): the type, its values and (when the list lacks them) the lanes
  // are the scene's own queries, so reading them here is the same fetch. Under it Move to swimlane…
  // writes the code, and every other codes write plans the lanes it must carry.
  const codeTypeId =
    plan.swimlaneSource === 'ACTIVITY_CODE' ? (plan.swimlaneCodeTypeId ?? null) : null;
  const codeSource = useCodeSwimlaneSource({
    orgSlug: model.orgSlug,
    planId: model.planId,
    codeTypeId,
    activities: model.activities.data,
  });
  const wbsBandOn = canvasUi.viewToggles.wbsBand ?? false;
  const codeAssignment = useCodeSwimlaneAssignment({
    orgSlug: model.orgSlug,
    planId: model.planId,
    code: codeSource,
    activities: codeTypeId === null ? undefined : model.activities.data,
    barDateSource,
    dataDate: plan.plannedStart,
    shown: swimlanesAreShown,
    wbsBandOn,
    record: model.recordCodeEdit,
  });
  const swimlaneAssignment = handMadeAssignment ?? (codeTypeId === null ? null : codeAssignment);
  const codeLanePlanner = useBuildCodeSwimlaneLanePlanner({
    orgSlug: model.orgSlug,
    planId: model.planId,
    codeTypeId,
    code: codeSource,
    activities: model.activities.data,
    barDateSource,
    dataDate: plan.plannedStart,
    wbsBandOn,
  });
  const codeTypeName = codeSource.type?.name;

  // What the Activities table is told about swimlanes (M4-T1): the same plan of the write the bars and
  // the editor use, or the WBS source's read-only column. Memoised so the panel's memo still hits.
  const tableSwimlanes = useMemo<ActivitiesTableSwimlanes | null>(
    () =>
      plan.swimlaneSource === 'WBS'
        ? { source: 'WBS' }
        : swimlaneAssignment
          ? codeTypeId !== null
            ? codeTypeName === undefined
              ? null
              : { source: 'ACTIVITY_CODE', assignment: swimlaneAssignment, typeName: codeTypeName }
            : { source: 'MANUAL', assignment: swimlaneAssignment }
          : null,
    [plan.swimlaneSource, swimlaneAssignment, codeTypeId, codeTypeName],
  );

  /**
   * The Duration column's day↔minute factor, per activity (ADR-0068), resolved HERE rather than in
   * `GanttPanel`.
   *
   * That panel has never known what a calendar is, and handing it the list so it could `.find()` per
   * row would make a display component a consumer of the calendar query — ADR-0089 D2b's rule for a
   * cross-scope fact is that the host resolves it and passes a plain value.
   *
   * One derivation, deliberately, even though only one host consumes it today: the canvas needs the
   * same factor the moment M3's drag parses a typed duration, and two spellings of "how long is a
   * day here" would disagree about what `4h` means in two views of one plan — `barDateSource` one
   * field along. `host-parity.structural.test.ts` names this as its next candidate row and cannot
   * express it yet, because its `pending` rule asserts a fact reaching the Gantt has also reached
   * the canvas, and this one legitimately has not.
   */
  const hoursPerDayFor = useCallback(
    (activity: ActivitySummary): number | undefined =>
      // Duration and remaining duration measure the WORK, so they are counted on the calendar the
      // activity schedules on (`docs/TECH_DEBT.md` #86). This feeds the Gantt Duration column, the
      // grid cell edit and the printed programme, which must all agree with the API. ONE shared
      // derivation (#317) — this was written out longhand here and in `ActivitiesTable`, which is
      // two spellings of one rule with nothing keeping them in step.
      activitySchedulingHoursPerDay(model.calendars.data ?? [], activity, plan.calendarId),
    [model.calendars.data, plan.calendarId],
  );

  // The Gantt's view memory (ADR-0095 M5-T6): sort, hidden columns and the collapse set in the URL.
  // Held HERE rather than in the panel because two surfaces read it — the grid itself and the
  // `View ▾` Columns chooser — and a second copy is the drift `barDateSource` and the float-path
  // set were both lifted to this file to end.
  // Every row that can be closed, for an address that says "all but these". Keyed on the ids, so it is the
  // same array until a stage is added or removed.
  const stageIdList = (model.activities.data ?? [])
    .filter((a) => a.type === 'WBS_SUMMARY')
    .map((a) => a.id)
    .join(',');
  const stageIds = useMemo(
    () => (stageIdList === '' ? [] : [...stageIdList.split(','), UNASSIGNED_ROW_ID]),
    [stageIdList],
  );
  const ganttViewState = useGanttViewState(stageIds);
  // The code columns each grid shows (P6 activity codes, M3-T2): the table keeps `acodes` and the Gantt
  // `gcodes`, because each has its own chooser and both can be on screen at once. Held HERE for the
  // reason the view state is: the grid, the chooser and the print read one answer, and the columns array
  // keeps its identity until a shown type, its name or its values change.
  const tableCodes = useTableCodeColumns(model.orgSlug, model.planId);
  const ganttCodes = useCodeColumns({
    orgSlug: model.orgSlug,
    planId: model.planId,
    requestedIds: ganttViewState.codeColumnIds,
    write: ganttViewState.onCodeColumnsChange,
  });
  // The planner's column widths and the grid pane's size (ADR-0173). Held here for the same reason as
  // the view state: the `View ▾` fields and the grid read ONE value, and two `useState`s over one
  // storage key do not sync. The pane's bounds derive from the same pure arithmetic the panel lays
  // out with, from the visible columns and whether a baseline column is showing.
  const ganttColumnWidths = useGanttColumnWidths();
  // The Baseline button is the one switch for it, here as in the diagram. The bars and their column were
  // drawn whenever the plan had a baseline, and the button did nothing.
  const ganttVarianceRows = canvasUi.lensState.baselineOverlay
    ? model.varianceByActivityId
    : undefined;
  const ganttExtraPinned = pinnedExtraWidth(
    ganttVarianceRows !== undefined && ganttVarianceRows.size > 0,
    GANTT_HAS_ROW_MENUS,
  );
  // **A view with no column choice opens with the columns its frame has room for**
  // (`docs/specs/gantt-narrow-default-columns/`): decided once per opening from the Gantt's own box, so an
  // open Explorer or side panel counts. A stated `ghide` is used as written and the width is never
  // consulted. `ganttFrameRef` is the box `GanttPanel` fills, attached where the surface mounts below.
  const ganttFrameRef = useRef<HTMLDivElement>(null);
  const ganttParsedHidden = useMemo<ParsedHiddenColumns>(
    () =>
      ganttViewState.hiddenStated
        ? { stated: true, hidden: ganttViewState.hiddenColumns }
        : { stated: false },
    [ganttViewState.hiddenStated, ganttViewState.hiddenColumns],
  );
  // The same query the model reads (shared cache), only for its loading state.
  const ganttVariance = useBaselineVariance(model.orgSlug, model.planId);
  const ganttOpening = useGanttOpening({
    frameRef: ganttFrameRef,
    active: planView === 'gantt',
    openingKey: model.planId,
    // The pieces the threshold is made of. The swimlane column has no pending signal of its own (a
    // deleted code type would never settle), so it is not waited for.
    ready:
      !model.activities.isPending &&
      !ganttVariance.isPending &&
      ganttCodes.choice.status !== 'loading',
    parsed: ganttParsedHidden,
    threshold: narrowThreshold({
      swimlanesOffered: tableSwimlanes !== null,
      extraPinned: ganttExtraPinned,
      codeCount: ganttCodes.columns.length,
    }),
  });
  // The panel and the chooser read one resolved set; the URL setters are untouched, so a change from
  // either writes a stated choice.
  const ganttResolvedViewState = useMemo(
    () => ({ ...ganttViewState, hiddenColumns: ganttOpening.hidden }),
    [ganttViewState, ganttOpening.hidden],
  );
  const ganttVisibleColumns = useMemo(
    () => shownColumns(ganttOpening.hidden, tableSwimlanes !== null),
    [ganttOpening.hidden, tableSwimlanes],
  );
  const ganttOpeningColumns = useMemo(
    () => shownColumns(ganttOpening.openingHidden, tableSwimlanes !== null),
    [ganttOpening.openingHidden, tableSwimlanes],
  );
  const ganttGridPrefs = useGanttGridPrefs({
    columns: ganttVisibleColumns,
    seedColumns: ganttOpeningColumns,
    seedNameWidth: openingNameWidth(
      ganttOpening.openingFrameWidth,
      ganttOpeningColumns,
      ganttExtraPinned,
      ganttCodes.columns.length,
    ),
    widths: ganttColumnWidths.widths,
    extraPinnedWidth: ganttExtraPinned,
    codeColumnCount: ganttCodes.columns.length,
  });
  const updateParents = useReparentActivities(model.orgSlug, model.planId);

  // **One call, two surfaces** (console epic M5). Its result goes to the deck's pen item through
  // the toolbar context and to the foot row's cluster through the status portal.
  const penLock = usePenLockView(model.pen, model.currentUserId ?? undefined);

  // Activities panel: collapsed by default on this surface (drag up / Expand to reveal). Collapse
  // is session-local here; the resizer still persists the height via the shared prefs.
  const [bodyHeight, setBodyHeight] = useState(0);
  const panel = useActivityPanelPrefs(bodyHeight);
  const [collapsed, setCollapsed] = useState(true);
  const [interacted, setInteracted] = useState(false);
  const collapse = useCallback(() => {
    setInteracted(true);
    setCollapsed(true);
  }, []);
  const expand = useCallback(() => {
    setInteracted(true);
    setCollapsed(false);
  }, []);

  const bodyRef = useRef<HTMLDivElement>(null);
  const canvasRowRef = useRef<HTMLDivElement>(null);
  const [bodyWidth, setBodyWidth] = useState(0);
  // `null` until the first observation: an unmeasured row is not a zero-high one, so nothing is made
  // `inert` for a height nobody has read (jsdom has no `ResizeObserver` and stays `null`).
  const [canvasRowHeight, setCanvasRowHeight] = useState<number | null>(null);
  useEffect(() => {
    const el = bodyRef.current;
    const row = canvasRowRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      // Layout px, not screen px: these feed the docks' bounds and the panel's clamp, which are in the
      // pixels the workspace is laid out in (ADR-0222 D6).
      const rect = layoutRect(el);
      setBodyHeight(rect.height);
      setBodyWidth(rect.width);
      if (row) setCanvasRowHeight(layoutRect(row).height);
    });
    ro.observe(el);
    // The row's height moves with the panel's even when the body's does not.
    if (row) ro.observe(row);
    return () => ro.disconnect();
  }, []);

  // **The four right docks' widths, from one function** (`dock-bounds.ts`; retire-single-pane AC-2.2).
  // Each dock is a resizable, collapsible RIGHT column that pushes the diagram and never overlays it,
  // on the shared resizable-panel prefs with its own storage key. They sit ABOVE the toolbar context
  // because `withDiagram` has to know whether a dock has taken the row. `dockBounds` reserves
  // `CANVAS_MIN_WIDTH` for the diagram and the splitter's pixel, caps the dock at the body, and
  // says when no dock width can leave the diagram that much (`squeezed`) — then the dock takes the
  // whole row and the diagram column is `inert`. A render clamp only: the stored width is never
  // rewritten, so a width dragged at 1440 is back at 1440 after a visit at 640.
  const notesPanel = useNotesPanelPrefs();
  const notesDockActive = model.notesOpen;
  const { bounds: notesBounds, onResize: onNotesResize } = useRightDockSize(
    notesPanel,
    NOTES_PANEL_MIN_WIDTH,
    bodyWidth,
  );
  // A right-docked panel grows as the pointer moves left: width = the body's right edge − X. One
  // callback for all four docks, since they share the body's right edge.
  const rightDockPointerToSize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) =>
      bodyRef.current
        ? distanceFromEdgeInLayout(bodyRef.current, 'right', event.clientX)
        : -event.clientX,
    [],
  );

  // The Float paths dock (audit F4) — the notes dock's sibling. Mutually exclusive with notes; see
  // `toggleFloatPathsInto` above for why.
  const floatPathsPrefs = useFloatPathsPanelPrefs();
  const floatPathsDockActive = floatPaths.open;
  const { bounds: floatPathsBounds, onResize: onFloatPathsResize } = useRightDockSize(
    floatPathsPrefs,
    FLOAT_PATHS_PANEL_MIN_WIDTH,
    bodyWidth,
  );

  // The Health check dock — the third member of the right-dock set, with its own DERIVED width floor
  // (see the prefs docblock).
  const healthPrefs = useScheduleHealthPanelPrefs();
  const healthDockActive = healthOpen;
  const { bounds: healthBounds, onResize: onHealthResize } = useRightDockSize(
    healthPrefs,
    HEALTH_PANEL_MIN_WIDTH,
    bodyWidth,
  );

  // The revision comparison dock — the fourth member, its floor DERIVED too (the two side pickers
  // side by side, not a number copied from a sibling).
  const revisionPrefs = useRevisionComparePanelPrefs();
  const revisionsDockActive = revisionsOpen;
  const { bounds: revisionBounds, onResize: onRevisionResize } = useRightDockSize(
    revisionPrefs,
    REVISION_PANEL_MIN_WIDTH,
    bodyWidth,
  );

  // An open dock that no width can fit beside the diagram has taken the row: the diagram column is
  // taken out of reach (`inert`: out of the tab order and the accessibility tree, but laid out, so the
  // canvas keeps its viewport — `display: none` would not) and `withDiagram` closes the dock before a
  // command that acts on the diagram (AC-2.4).
  const dockSqueezed =
    (notesDockActive && notesBounds.squeezed) ||
    (floatPathsDockActive && floatPathsBounds.squeezed) ||
    (healthDockActive && healthBounds.squeezed) ||
    (revisionsDockActive && revisionBounds.squeezed);

  // **The short-body swap** (`docs/specs/short-screen-vertical-budget`, ADR-0180) lives in
  // `useShortBodySwap`. `anyRightDockActive` is derived here, above the call, because the hook reads it
  // and `effectiveMax` below does too.
  const anyRightDockActive =
    notesDockActive || floatPathsDockActive || healthDockActive || revisionsDockActive;
  const {
    swapped,
    toolPutAway,
    collapseQuietly,
    panelBoxRef,
    collapseButtonRef,
    trackFocusIn,
    trackFocusOut,
  } = useShortBodySwap({
    bodyHeight,
    collapsed,
    setCollapsed,
    setInteracted,
    canvasUi,
    anyRightDockActive,
  });

  // The collapsed panel's other short case: a body that holds the foot row and not even the ruler
  // band above it (a zoomed laptop: `docs/specs/retire-single-pane-workspace/m0-measurement.md` §2).
  // Hidden by the swap the row measures 0, which is not this case.
  const canvasRowTooShort = !swapped && canvasRowHeight !== null && canvasRowHeight < RULER_BAND_PX;

  // A stage a dock has taken out of reach (`inert`) disarms an armed tool as the swap does: an armed
  // tool there has no target, and Escape, its way out, is a canvas key the stage would never receive.
  // No note is shown for it — the dock is the thing on screen — but the panel's own mode effects still
  // announce the disarm.
  // (A row merely too short for a bar is not covered: its measurement is the shell's, ADR-0181.)
  if (dockSqueezed && canvasUi.mode !== 'select') {
    canvasUi.setMode('select');
  }

  // Frames still owed to a command; cancelled on unmount so a command never runs on a torn-down
  // workspace.
  const pendingFramesRef = useRef(new Set<number>());
  useEffect(() => {
    const pending = pendingFramesRef.current;
    return () => {
      for (const id of pending) cancelAnimationFrame(id);
      pending.clear();
    };
  }, []);
  // The width case (retire-single-pane AC-2.4): a dock has taken the whole row, so the diagram is
  // `inert` and a viewport move or an armed tool would act on something nobody can reach. Close the
  // dock through its own closer — which also clears its toolbar toggle — then run the command on the
  // next frame, once the diagram column is back. A dock command is exempt: it already replaces the
  // open dock, and closing first would turn a toggle that means "close this one" into "reopen it".
  //
  // **Focus is handed on, and the closing is said.** The raw closers unmount whatever the planner
  // had focused inside the dock, which strands focus on <body> (WCAG 2.4.3) — the reason each dock's
  // own Close goes through an `...AndFocus` closer. Here the dock that held focus names its toolbar
  // control, and the polite region says why the panel went, because nothing else on screen does.
  const ganttAnnounce = useAnnounce();
  const closeAllDocks = useCallback(() => {
    const held = document.activeElement
      ?.closest('[data-right-dock]')
      ?.getAttribute('data-right-dock');
    for (const closeDock of Object.values(closeDockOf)) closeDock();
    if (held !== null && held !== undefined) focusDockTrigger(held as RightDock);
    ganttAnnounce('Panel closed to show the diagram.');
  }, [closeDockOf, ganttAnnounce]);
  const withDiagram = useCallback(
    <A extends unknown[]>(
      command: (...args: A) => void,
      when?: (...args: A) => boolean,
      commandClass?: CommandClass,
    ) =>
      (...args: A): void => {
        const aboutDiagram = when === undefined || when(...args);
        if (swapped && aboutDiagram) {
          collapseQuietly();
        } else if (dockSqueezed && aboutDiagram && commandClass !== 'dock') {
          closeAllDocks();
        } else {
          command(...args);
          return;
        }
        const pending = pendingFramesRef.current;
        const id = requestAnimationFrame(() => {
          pending.delete(id);
          command(...args);
        });
        pending.add(id);
      },
    [swapped, dockSqueezed, collapseQuietly, closeAllDocks],
  );

  // **Float paths opens a dock, so it is class `dock`** (`canvas-directed-commands.ts`): it replaces
  // an open dock and shares the short body with the expanded panel, exactly as the deck item it
  // replaced was wrapped. The bar in either view and the Gantt row menu take this one function.
  const onToggleFloatPaths = useCallback(
    (activity: ActivitySummary): void =>
      withDiagram((id: string) => toggleFloatPathsInto(id), undefined, 'dock')(activity.id),
    [withDiagram, toggleFloatPathsInto],
  );

  // The Gantt's Add is built further down, from what the toolbar's own context feeds.
  const ganttAddRef = useRef<(type: ActivityType) => void>(() => undefined);
  const onGanttAdd = useCallback((type: ActivityType): void => ganttAddRef.current(type), []);
  const ctx = useTsldToolbarContext({
    onGanttAdd,
    model,
    penLock,
    plan,
    canvasUi,
    swimlaneScene,
    swimlanesManage,
    swimlanesShown: swimlanesAreShown,
    swimlaneGround: SWIMLANE_GROUND,
    openDialog: setDialog,
    legend: { open: legend.open, toggle: legend.toggle },
    minimap: { open: minimap.open, toggle: minimap.toggle },
    minimapRoom,
    revealComments,
    hasRevisionPair,
    /**
     * **From the PAYLOAD, never from the picker.** The exported title must be true of the PICTURE,
     * and the picture is a beat behind the request while a switch is in flight — during which the
     * ghosts are absent entirely, so a picker-derived name would title an overlay that is not
     * drawn.
     */
    comparedWithPlanName:
      activeCompare.data !== undefined && isCrossPlanCompare(activeCompare.data)
        ? activeCompare.data.fromPlan.name
        : undefined,
    toggleHealthCheck,
    toggleRevisionCompare,
    healthOpen,
    revisionsOpen,
    planView,
    setPlanView,
    barDateSource,
    hoursPerDayFor,
    withDiagram,
    // Only in the Gantt: the diagram has no columns to choose, so the group is ABSENT there rather
    // than shaded (ADR-0082's omit branch — a thing the projection cannot do, not a permission).
    ganttColumns:
      planView === 'gantt'
        ? {
            hidden: ganttOpening.hidden,
            printHidden: ganttOpening.printHidden,
            narrowDefault: ganttOpening.narrowDefault,
            swimlanesOffered: tableSwimlanes !== null,
            setHidden: ganttViewState.onHiddenColumnsChange,
            widths: resolveColumnWidths(ganttColumnWidths.widths),
            setWidth: ganttColumnWidths.setWidth,
            table: {
              size: ganttGridPrefs.size,
              min: ganttGridPrefs.min,
              max: ganttGridPrefs.max,
              // Returns the width applied, like `setWidth`, so the field can say when it limited one.
              setSize: (size: number): number => {
                ganttGridPrefs.setSize(size);
                return clampSize(size, ganttGridPrefs.min, ganttGridPrefs.max);
              },
            },
            reset: () => {
              ganttColumnWidths.reset();
              ganttGridPrefs.resetSize();
            },
            isDefault:
              isDefaultWidths(ganttColumnWidths.widths) &&
              ganttGridPrefs.size === ganttGridPrefs.seed,
            codes: ganttCodes.choice,
            resolvePrintCodeColumns: ganttCodes.resolvePrintColumns,
          }
        : undefined,
  });
  const items = useMemo(() => buildTsldToolbarItems(), []);
  // Focus follows a command a resize moves between its menu and the bar (toolbar-redesign M5, E-1).
  // The demotion half (E-2) is the toolbar primitives' own hand-off.
  usePromotionFocusFollow(ctx.promotion, ALL_PROMOTION_ENTRIES);
  // Split the registry into the two rows (ADR-0031 two-row amendment): Row 1 · Look (view/navigate,
  // always live) and Row 2 · Do (build/manage, its authoring cluster pen-gated). Each row is its own
  // <Toolbar> so grouping/overflow stay per-row and the primitive is unchanged.
  const rows = useMemo(() => splitByRow(items), [items]);

  // "Press ? for keyboard shortcuts" (ADR-0031 amendment) — scoped to the workspace region rather than
  // the whole document (WCAG 2.1.4: a single-character shortcut must not be globally active). The
  // handler is bound to the workspace root, so it only fires when focus is inside it (keydown
  // bubbles from the canvas or a toolbar control — through the chrome portal too, since React
  // events follow the React tree), mirroring the listbox-scoped `?` in TsldPanel. Ignore it while
  // typing in a field, and don't stack the sheet on an already-open plan dialog / edit form.
  const showShortcuts = useCallback(() => canvasUi.setShowHelp(true), [canvasUi]);
  // Offer the sheet to the shell's account menu for as long as a plan is open (ADR-0091 M7-S5).
  // The `?` binding below and the toolbar's former `shortcuts` item both opened this same callback;
  // only the entry point moved, so the dialog and its state stay exactly where they were.
  useRegisterShortcutsAction(showShortcuts);
  const rootRef = useRef<HTMLDivElement>(null);
  // "A modal is open" — the plan dialogs + the edit-plan form + the activity edit/delete dialogs.
  // Gates both the `?` shortcut (don't stack the sheet on an open modal) and the undo/redo keybindings
  // (don't mutate plan state from beneath an open `ConfirmDialog`/`ActivityCreateDialog`, ADR-0048).
  // `editorIntent` is listed because it is the state
  // that opens the editor — `editActivityId` is never set on that path, so without this line the
  // undo/redo chords were live underneath the open editor, which is the exact thing this guard
  // exists to prevent.
  const anotherDialogOpen =
    dialog !== null ||
    model.editing ||
    model.editActivityId !== null ||
    model.editorIntent !== null ||
    model.deleteActivityId !== null ||
    model.dissolveActivityId !== null ||
    // The band-copy confirmation is a modal like the rest: Ctrl+Z or Ctrl+V beneath it would mutate
    // the plan the dialog is asking about.
    model.duplicateBandId !== null;

  const pointerToSize = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) =>
      bodyRef.current
        ? distanceFromEdgeInLayout(bodyRef.current, 'bottom', event.clientY)
        : -event.clientY,
    [],
  );

  // **The activities panel's clamp, computed BELOW the dock flags because it reads them** (the ux
  // gate's blocking finding on the polish pass, 2026-08-28). Since the dock-pushes-canvas-only
  // restructure, an open right dock's height IS the canvas row's height — so a clamp that reserved
  // only `CANVAS_MIN_HEIGHT` let an expanded activities panel squeeze an open Health/Float-paths/
  // Notes panel to the 240 px canvas floor: a scrolling review panel in a box shorter than the
  // content it exists to walk, in the pass whose item 8 was about STOPPING other layout state
  // taxing the docks. With a dock open the row keeps `DOCK_MIN_HEIGHT` instead; the cost runs the
  // other way and is stated in that constant's docblock (a taller persisted panel is render-clamped
  // while a dock is open, and restored exactly on close — `panel.size` is never overwritten).
  const effectiveMax = Math.min(
    PANEL_MAX_HEIGHT,
    Math.max(
      PANEL_MIN_OPEN,
      bodyHeight - (anyRightDockActive ? DOCK_MIN_HEIGHT : CANVAS_MIN_HEIGHT),
    ),
  );
  const panelHeight = Math.min(panel.size, effectiveMax);
  const onResize = useCallback(
    (next: number) => panel.setSize(Math.min(next, effectiveMax)),
    [panel, effectiveMax],
  );

  // Expand with a dock open: on a body too short for both, the dock closes first so its toolbar
  // toggle never claims a dock nobody can see. Not short: both stay, exactly as before the swap.
  const expandPanel = useCallback(() => {
    if (anyRightDockActive && isShortBody(bodyHeight, DOCK_MIN_HEIGHT, false)) closeAllDocks();
    expand();
  }, [anyRightDockActive, bodyHeight, closeAllDocks, expand]);
  // Enabled-gated on the panel being open, so a closed panel costs nothing — and keyed under the
  // schedule namespace, so the recalculation's existing invalidation sweeps it.
  const health = useScheduleHealth(model.orgSlug, model.planId, healthDockActive);
  // The on-demand metric-12 what-if (health M6): a mutation, so nothing but the row's button can
  // fire the two engine passes; the result merges over the placeholder inside the panel.
  const criticalPathTest = useCriticalPathTest(model.orgSlug, model.planId);

  // The one-time touch tip (`docs/specs/long-press-hint/`). Built here because it renders in BOTH
  // views' docks. Dismissal is per device, not per plan or account.
  const touchHint = useTouchGestureHint();
  const touchGestureHint = touchHint.due ? (
    <TouchGestureHint
      onOpenGestures={showShortcuts}
      onDismiss={touchHint.dismiss}
      restoreFocus={focusPlanSurface}
    />
  ) : null;
  // What an edit's automatic overlap resolution did (NetPoint-layout M3, ADR-0153). Built here, not
  // in the canvas: it renders in BOTH views' docks, and a table
  // or Gantt edit can resolve an overlap as readily as a canvas drag. Focus goes to the plan
  // surface first, because both buttons unmount the strip that holds them.
  // The same slot carries progress other people reported: the two are short, rare and dismissed alike,
  // and the notice about your own edit goes first.
  const progressNotice =
    model.progressNotice == null ? null : (
      <NoticeStrip
        data-testid="progress-reported"
        tone="muted"
        data-dock-row=""
        message={model.progressNotice}
        messageFit="wrap"
        density="comfortable"
      >
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => {
            focusPlanSurface();
            model.dismissProgressNotice();
          }}
        >
          Dismiss
        </Button>
      </NoticeStrip>
    );
  const overlapNotice =
    model.layoutResolved === null ? null : (
      <LayoutResolvedStrip
        message={model.layoutResolved.message}
        onUndo={model.undoRedo.undo}
        onDismiss={model.dismissLayoutResolved}
        restoreFocus={focusPlanSurface}
      />
    );
  const layoutResolvedNotice = overlapNotice ?? progressNotice;
  /**
   * **The edit offer** (placed-bar-follows-link M2, ADR-0216): an edit just left a placed bar
   * before its logic. Built here for the same reason as the notice above — it renders in BOTH views'
   * docks — and as a function because the Diagram hands it the Link tool's confirmation to carry.
   * Follow logic is shaded with the shared gate's reason while the Late-start overlay is on (the
   * read-only picture); without the pen the model raises no offer at all.
   */
  const followEdit = model.followEdit;
  const followEditShut = clearVisualPlacementGate({
    canEditSchedule: model.canEditSchedule,
    lateOverlayActive,
    hasSelection: true,
    scheduleRefusal: model.scheduleRefusal,
  });
  const followEditShutReason = followEditShut.enabled ? null : followEditShut.reason;
  const { acceptFollowEdit, keepFollowEdit, dismissFollowEdit, announceFollowEditShown } = model;
  const undoFollowEdit = model.undoRedo.undo;
  // Memoised on what it reads, so a render that changes none of it hands both docks the same function.
  const followEditNotice = useMemo(() => {
    if (followEdit === null) return null;
    return function renderFollowEdit(link?: {
      lead: string;
      onUndo?: (() => void) | undefined;
    }): React.ReactNode {
      if (followEdit.phase === 'done') {
        // The bars have moved: the existing result strip, with Undo, and its 15 s window. The
        // sentence was announced once when the write landed, so this says nothing more.
        return (
          <HistoryResultStrip
            kind="success"
            message={followEdit.message}
            action={followEdit.undoable ? { label: 'Undo', onClick: undoFollowEdit } : undefined}
            onDismiss={dismissFollowEdit}
            restoreTarget={planSurfaceTarget}
          />
        );
      }
      return (
        <FollowLogicStrip
          message={followEdit.message}
          phase={
            followEdit.phase === 'busy' || followEdit.phase === 'moving' ? 'busy' : followEdit.phase
          }
          onShown={announceFollowEditShown}
          lead={link?.lead}
          onUndo={link?.onUndo}
          onFollow={() => void acceptFollowEdit()}
          onKeep={keepFollowEdit}
          followReason={followEditShutReason}
          restoreTarget={planSurfaceTarget}
        />
      );
    };
  }, [
    followEdit,
    followEditShutReason,
    acceptFollowEdit,
    keepFollowEdit,
    dismissFollowEdit,
    announceFollowEditShown,
    undoFollowEdit,
  ]);
  /**
   * **The whole-plan offer** (placed-bar-follows-link M3, ADR-0216 D6): a standing condition, built
   * here for the reason the edit offer is — it renders in BOTH views' docks. A node and not a
   * function, because nothing carries it. Shaded with the shared gate's reason while the Late-start
   * overlay is on, and with its own when more bars qualify than one write may carry (the overlay's
   * reason leads: it is the one the planner can act on at once). Not announced on mount (ADR-0132:
   * the sentence reads the same to somebody arriving later); a failure and the confirmation are.
   */
  const followPlan = model.followPlan;
  const followPlanOverLimit = model.followPlanOverLimit;
  const { acceptFollowPlan, dismissFollowPlan, closeFollowPlanConfirmation } = model;
  const followPlanReason =
    followEditShutReason ??
    (followPlanOverLimit && followPlan !== null
      ? followPlanOverLimitReason(followPlan.count)
      : null);
  // **On a short window the standing offer is omitted** (ADR-0216 D6, ADR-0092): asking, it takes a
  // dock row of its own (the buttons alone are 200 px of an outlet about 350 px wide, so no copy fits
  // beside the facts), and at 1024 x 600 that leaves the diagram 312 px against the 350 it is owed.
  // The planner reaches the same action per bar, through the conflict chip and the selection bar's
  // Follow logic, exactly as before. Its busy, failed and done phases are events the planner started
  // and may use the row; a press can only have been made on a window tall enough to show it.
  const shortFrame = useWorkspaceMedia(SHORT_QUERY);
  const followPlanNotice = useMemo(() => {
    if (followPlan === null) return null;
    if (shortFrame && followPlan.phase === 'idle') return null;
    if (followPlan.phase === 'done') {
      return (
        <HistoryResultStrip
          kind="success"
          message={followPlan.message}
          action={followPlan.undoable ? { label: 'Undo', onClick: undoFollowEdit } : undefined}
          onDismiss={closeFollowPlanConfirmation}
          restoreTarget={planSurfaceTarget}
        />
      );
    }
    return (
      <FollowLogicStrip
        variant="plan"
        message={followPlan.message}
        phase={
          followPlan.phase === 'busy' || followPlan.phase === 'moving' ? 'busy' : followPlan.phase
        }
        onFollow={() => void acceptFollowPlan()}
        onKeep={dismissFollowPlan}
        followReason={followPlanReason}
        restoreTarget={planSurfaceTarget}
      />
    );
  }, [
    followPlan,
    shortFrame,
    followPlanReason,
    acceptFollowPlan,
    dismissFollowPlan,
    closeFollowPlanConfirmation,
    undoFollowEdit,
  ]);
  /**
   * **The arrow on the selection bar's Follow logic** (ADR-0216 D6, the short-window route): the one place
   * a planner on a short window can ask for the whole-plan offer the dock omits. The reason leads with the
   * shared gate's (the Late-start overlay), then a press already in flight, then the write's limit, so the
   * item says the thing the planner can act on first. The bars are the offer's own, so the number matches a
   * tall window's strip. `shown` is only the window: which bar and how many is the builder's per-bar call.
   */
  const followPlanTargetIds = model.followPlanTargetIds;
  const followPlanBusy =
    followPlan !== null && (followPlan.phase === 'busy' || followPlan.phase === 'moving');
  const followAll = useMemo(
    () => ({
      ids: followPlanTargetIds,
      shown: shortFrame,
      reason:
        followEditShutReason ??
        (followPlanBusy ? FOLLOW_PLAN_BUSY_REASON : null) ??
        (followPlanOverLimit ? followPlanOverLimitReason(followPlanTargetIds.size) : null),
      onFollowAll: () => void acceptFollowPlan(),
    }),
    [
      followPlanTargetIds,
      shortFrame,
      followEditShutReason,
      followPlanBusy,
      followPlanOverLimit,
      acceptFollowPlan,
    ],
  );
  /**
   * **Undo and redo are live only when the planner can author right now** — pen
   * and role fused, minus the read-only Late-start overlay. One value for the accelerators, the
   * strip's follow-up button and the refusal below, so they cannot disagree about it.
   */
  const undoRedoLive = model.canEditSchedule && !lateOverlayActive;
  // What the last undo/redo press came to (undo-redo M1), built here for the layout notice's reason:
  // it renders in BOTH views' docks. Focus goes to the plan surface first because every button on it
  // removes the strip that holds them.
  const historyResult = model.historyResult.result;
  const historyFailed = historyResult !== null && isHistoryFailure(historyResult);
  const historyMessage = historyResult === null ? null : historyResultMessage(historyResult);
  const historyResultNotice =
    historyResult === null || historyMessage === null
      ? null
      : {
          id: historyResult.id,
          kind: historyFailed ? ('failure' as const) : ('success' as const),
          message: historyMessage,
          node: (
            <HistoryResultStrip
              key={historyResult.id}
              kind={historyFailed ? 'failure' : 'success'}
              message={historyMessage}
              action={historyResultAction(historyResult, undoRedoLive, model.undoRedo)}
              onDismiss={model.historyResult.dismiss}
              restoreTarget={planSurfaceTarget}
            />
          ),
        };
  /**
   * **Say why `Ctrl+Z` did nothing** (undo-redo M1-T4). Called by the accelerator when it is off;
   * posts the refusal as a result and reports whether there was a step to refuse, so an empty
   * history leaves the key to the browser (`blockedHistoryResult`).
   */
  const onUndoRedoBlocked = (direction: 'undo' | 'redo'): boolean => {
    const posted = blockedHistoryResult({
      direction,
      label: direction === 'undo' ? model.undoRedo.undoLabel : model.undoRedo.redoLabel,
      canEditSchedule: model.canEditSchedule,
      scheduleRefusal: model.scheduleRefusal,
    });
    if (posted === null) return false;
    model.historyResult.post(posted);
    return true;
  };
  // Close the dock AND return focus to the Comments toggle (its stable `data-toolbar-item` node under
  // the workspace root) — otherwise unmounting the panel under the focused Close button / focused dock
  // strands focus on <body> (a11y). Used by the header Close button and the Escape handler. Closing via
  // the Comments button itself doesn't go through here (it stays mounted + focused), so no double-move.
  //
  // Searched from `document`, NOT from `rootRef`: the toolbar's DOM node lives in the chrome band
  // (ADR-0055 §3) and is not a DOM descendant of the workspace root, so a root-scoped query
  // silently found nothing and stranded focus. Only one plan workspace is mounted at a time, so
  // the attribute is unambiguous document-wide.
  const closeNotes = useCallback(() => {
    setNotesOpen(false);
    document.querySelector<HTMLElement>('[data-toolbar-item="comments"]')?.focus();
  }, [setNotesOpen]);

  // Canvas-first authoring makes the empty canvas an *interactive, drawable* surface, so it must not
  // be shown while the activities/dependencies are still loading — an empty array then reads as a
  // genuinely blank plan and invites a draw into data that's about to arrive (ux review). Until they
  // resolve, show a loading placeholder distinct from the empty state.
  //
  // The same holds for swimlanes (ADR-0202): while their list is on its way the FIRST paint stays in
  // this state rather than painting the swimlane-free layout and then jumping every bar into its
  // swimlane. Once the panel has painted it is never unmounted for a swimlane list: a toggle made
  // later would otherwise drop focus to <body> and lose the selection and the viewport.
  const loadingBeforeSwimlanes = model.activities.isPending || model.dependencies.isPending;
  const [panelPainted, setPanelPainted] = useState(false);
  const canvasLoading = loadingBeforeSwimlanes || (swimlaneScene.pending && !panelPainted);
  if (!canvasLoading && !panelPainted) setPanelPainted(true);

  // The project finish, for the canvas's recalculation-settle announcement. The SAME query the
  // toolbar's pinned Finish chip already runs, so this is a cache read and adds no request; a recalc
  // invalidates the key, which is exactly the value the settle needs to compare.
  const scheduleSummary = useScheduleSummary(model.orgSlug, model.planId);

  /**
   * **What the schedule owes the reader**, derived once for the status bar (M3-T4).
   *
   * The rule itself is `deriveScheduleState` — pure, exported and tested beside the component that
   * renders it, because a `useMemo` in a 1,600-line component is a rule nothing can check: this
   * suite mounts the workspace and reads the DOM, so deleting a branch of the derivation left it
   * green while breaking a journey. What is left here is the wiring.
   */
  // `scheduleRefusal` is read out of `model` first so the memo below **calls** the callback
  // rather than a member expression on `model` (`docs/TECH_DEBT.md` #353 E8/E20). The rule
  // accepts a plain property read (`model.planId`) with no further ask, and asks for `model`
  // itself only when a method is CALLED on it — `model.scheduleRefusal('recalculate')` did that,
  // even with `model.scheduleRefusal` already listed. Adding `model` would recompute this memo on
  // every render, since `use-plan-workspace-model.ts` returns a new object each time (E9): the
  // callback itself is already a stable `useCallback` and uses no `this`, so the fix changes the
  // call shape and nothing about correctness.
  const { scheduleRefusal } = model;
  const scheduleState = useMemo<ScheduleState>(
    () =>
      deriveScheduleState({
        isRecalculating: model.autoRecalc.isPending,
        pendingEdits: model.autoRecalc.pendingEdits,
        failed: model.autoRecalc.failed,
        editedSinceCalculated: plan.editedSinceCalculated,
        activities: model.activities.data,
        canRecalculate: model.canRecalc,
        refusalReason: scheduleRefusal('recalculate'),
        hasDataDate: plan.plannedStart != null,
      }),
    [
      model.autoRecalc,
      model.canRecalc,
      scheduleRefusal,
      plan.plannedStart,
      plan.editedSinceCalculated,
      model.activities.data,
    ],
  );

  // The read-only Late-start overlay (ADR-0033 M4) suppresses all editing. Derive it once so the
  // canvas, the toolbar's authoring group, and the explanatory note stay in lock-step — otherwise the
  // tools read as live while doing nothing on the canvas (ux/a11y review).
  // The canvas commands the docked selection bar offers (ADR-0090 M2-T1). Assembled HERE because
  // this is where both halves already live — `canvasUi` owns isolation, `ctx` owns the viewport
  // commands — and passed to `TsldPanel` as one prop, so that component never learns what isolating
  // means. Memoised: `selectionCtx` is a `useMemo` dependency down there, and a fresh object each
  // render would rebuild the bar's context on every frame of a pan.
  const selectionCanvas = useMemo(
    () => ({
      isolateActive: canvasUi.navState.isolateActive,
      isolateMode: canvasUi.navState.isolateMode,
      toggleIsolate: canvasUi.toggleIsolate,
      setIsolateMode: canvasUi.setIsolateMode,
      zoomToSelection: ctx.zoomToSelection,
    }),
    [
      canvasUi.navState.isolateActive,
      canvasUi.navState.isolateMode,
      canvasUi.toggleIsolate,
      canvasUi.setIsolateMode,
      ctx.zoomToSelection,
    ],
  );

  /**
   * May this reader change the schedule right now — role and pen fused (ADR-0060), minus the
   * Late-start overlay, which is read-only analysis (ADR-0033 M4).
   *
   * **Derived once and shared by both hosts** (M3). It was written inline at the `TsldPanel` mount
   * and `host-parity.structural.test.ts` carried it as a `pending` row with the milestone named,
   * because arming a Gantt drag from `canEditSchedule` alone would let bars move underneath a
   * banner reading "editing is paused" — a second expression of one rule, drifting where nobody
   * looks. That row flips to `required` in the same commit as this hoist.
   */
  const canEdit = model.canEditSchedule && !lateOverlayActive;

  // The workspace keyboard scope — `?` plus the ADR-0048 undo/redo accelerators — as ONE React
  // handler bound to the workspace root. React events follow the React tree, so this keeps working
  // when the toolbar is portalled into the chrome band (ADR-0055 S2); the two native listeners it
  // replaces would have gone silently deaf there. Undo/redo is live only when the flag is on AND
  // the user can author (holds the pen, not the read-only Late overlay) — the same predicate the
  // toolbar's pen-gated cluster uses, so keyboard and buttons gate identically.
  const onWorkspaceKeyDown = usePlanWorkspaceKeyScope({
    rootRef,
    modalOpen: anotherDialogOpen,
    onShowShortcuts: showShortcuts,
    undoRedoEnabled: undoRedoLive,
    undo: model.undoRedo.undo,
    redo: model.undoRedo.redo,
    onUndoRedoBlocked,
    // Copy/paste ride the SAME gate as undo/redo — flag on, and the planner can actually author.
    // A copy alone is a read, but the paste it exists to feed is not, and a `Ctrl+C` that works
    // followed by a `Ctrl+V` that refuses is a worse dead end than a shortcut that is simply off.
    clipboardEnabled: model.canEditSchedule && !lateOverlayActive,
    onCopy: model.copySelection,
    onPaste: () => void model.pasteClipboard(),
  });

  // The chromeless canvas is built once, so it isn't described twice and its viewport survives the
  // short-body swap hiding its row. Remount per plan so
  // selection/viewport state never leaks across a plan→plan nav.
  // ONE derivation of which persisted dates draw a bar, handed to both hosts (ADR-0033). Written as
  // a single binding rather than the same expression twice, for the reason the architecture review
  // gave about its sibling `canEdit`: two copies of a host-shared value drift, and a drift between
  // two views of one plan is invisible from either view alone. Pinned by
  // `gantt-canvas-bar-dates.test.tsx`, which asserts both hosts receive the identical value.

  // The partial PATCH (ADR-0060 §4), not the whole-definition one — a cell writes a slice.
  const updateActivityFields = useUpdateActivityFields(model.orgSlug, model.planId);

  /**
   * The plan's working-day predicate, built ONCE here and handed to every Gantt write that holds
   * one end of a bar — the finish-edge and start-edge drags and both typed date cells (ADR-0170
   * D2). Keyed to `plannedStart`, as the diagram's is: both views count `startDay` from it, so one
   * predicate fits both. Memoised so a row never rebuilds it and the panel's props stay stable.
   * Null until the calendar and the plan start have loaded, which the conversion reads as "fall
   * back to the calendar span".
   */
  const ganttWorkingDay = useMemo(
    () =>
      // Correct only while the diagram's origin is `plan.plannedStart` too (`dataDate={plan.plannedStart}`
      // on the canvas below): the predicate counts day offsets from it, and both views must count from
      // the same day.
      model.tsldCalendar && plan.plannedStart
        ? makeWorkingDayPredicate(plan.plannedStart, model.tsldCalendar)
        : null,
    [model.tsldCalendar, plan.plannedStart],
  );

  /** The same calendar asked about a day by its date, for the weekly sheet. */
  const isWorkingDate = useCallback(
    (day: string): boolean =>
      ganttWorkingDay === null || !plan.plannedStart
        ? true
        : ganttWorkingDay(
            Math.round((Date.parse(day) - Date.parse(plan.plannedStart)) / 86_400_000),
          ),
    [ganttWorkingDay, plan.plannedStart],
  );

  /**
   * In-grid editing for the Gantt (M2). Built here because it needs the workspace's OWN mutation
   * and undo recorder — the grid must not open a second write path to an activity (spec F5), and
   * `recordActivityUpdate` is the same recorder the canvas uses.
   *
   * Deliberately NOT a `host-parity` PLAN_FACT. The canvas edits an activity through its own
   * gestures and the editor dialog, not through grid cells, so there is nothing on the other host
   * for this to reach — the same reading that kept `hoursPerDayFor` out of that register, and for
   * the same reason: the rule there is about a fact BOTH projections must agree on, and a cell
   * editor is a property of one surface.
   */
  /**
   * The diagram's quick card. Duration goes through the grid's own `commitCell`, so a value typed on
   * either surface is read, refused, saved and recorded for undo in one way; progress is the editor's
   * own report with one number changed.
   */
  const reportProgress = useUpdateActivityProgress(model.orgSlug, model.planId);
  const quickEdit: ActivityQuickEdit = {
    hoursPerDayFor,
    duration: canEdit
      ? model.activityEditorGating.general
      : {
          ...model.activityEditorGating.general,
          writable: false,
          reason:
            model.activityEditorGating.general.reason ??
            'Late dates are a read-only overlay. Turn it off to edit.',
        },
    progress: model.activityEditorGating.progress,
    saveDuration: async (activity, text) => {
      const result = await commitCell({
        activity,
        key: 'duration',
        text,
        hoursPerDay: hoursPerDayFor(activity),
        barDateSource: barDateSource ?? 'early',
        plannedStartIso: plan.plannedStart ?? null,
        isWorkingDay: ganttWorkingDay,
        update: updateActivityFields.mutateAsync,
      });
      if (!result.ok) return { ok: false, message: result.failure.message };
      model.recordActivityUpdate(activity, result.activity);
      // Asked for outright, as the canvas's own edits do: an hours-only change and a progress report
      // are not in the signature that recalculates by itself, and the card reports what came of it.
      model.autoRecalc.notify();
      return { ok: true };
    },
    saveProgress: async (activity, percentComplete) => {
      const hoursPerDay = hoursPerDayFor(activity);
      try {
        const saved = await reportProgress.mutateAsync({
          activityId: activity.id,
          version: activity.version,
          hoursPerDay,
          ...seedProgress(activity, hoursPerDay),
          percentComplete,
        });
        model.onProgressSaved(activity, saved.data);
        return { ok: true };
      } catch (error) {
        return {
          ok: false,
          message: error instanceof Error ? error.message : 'Progress could not be saved.',
        };
      }
    },
  };

  const ganttEditing = useGanttGridEditing({
    activities: model.activities.data ?? [],
    gating: model.activityEditorGating,
    // The same question the panel asks before it draws a chart: has anything been scheduled? Read
    // from the rows rather than a plan flag, so it cannot disagree with what the grid is showing.
    hasComputedSchedule: (model.activities.data ?? []).some((a) => a.earlyStart !== null),
    barDateSource,
    hoursPerDayFor,
    plannedStartIso: plan.plannedStart ?? null,
    isWorkingDay: ganttWorkingDay,
    updateFields: updateActivityFields.mutateAsync,
    announce: ganttAnnounce,
    // Focus returns to the row the cell closed on (WCAG 2.4.3). The panel exposes no row handle, so
    // this asks the grid to restore its own roving stop — the smallest seam that keeps focus inside
    // the widget rather than dropping it to `<body>`.
    onCellClosed: () => {
      focusOutsideInert(
        document.querySelector<HTMLElement>('[role="treegrid"] [role="row"][tabindex="0"]'),
      );
    },
    recordUpdate: model.recordActivityUpdate,
  });

  /**
   * Moving a bar in the Gantt (M3).
   *
   * Both writes are the workspace's own — no new path — and both omit `laneIndex`, which makes "a
   * Gantt drag never changes lane" structural rather than a rule: the Gantt has no lane axis, and
   * a vertical drag there is a row-reorder question this milestone does not answer.
   *
   * The refusal sentence comes from the editor's gate object rather than being written here, so a
   * planner told why a bar will not move and a planner told why a field will not save are reading
   * the same rule (ADR-0060 §6).
   */
  const ganttDrag: GanttBarDrag = {
    canEdit,
    reason: model.activityEditorGating.general.reason,
    plannedStartIso: plan.plannedStart ?? null,
    isWorkingDay: ganttWorkingDay,
    moveTo: (activityId, startDay, applied) =>
      settleBarWrite(
        model.onTsldReposition({ activityId, startDay }),
        applied,
        'Couldn’t move the activity.',
        ganttAnnounce,
      ),
    resizeTo: (activityId, durationDays, applied) =>
      settleBarWrite(
        model.onTsldResize({ activityId, durationDays }),
        applied,
        'Couldn’t resize the activity.',
        ganttAnnounce,
      ),
    resizeStart: (activityId, startDay, durationDays, applied) =>
      settleBarWrite(
        model.onTsldResize({ activityId, startDay, durationDays }),
        applied,
        'Couldn’t resize the activity.',
        ganttAnnounce,
      ),
    // The SHARED polite live region (`components/ui/announcer`), not a second one. ADR-0073 C1
    // found two empty states collapsed into one sentence in the single channel a screen-reader user
    // has; a second region would be the same class of problem — two channels competing to be that
    // one channel.
    announce: ganttAnnounce,
  };

  const canvas = canvasLoading ? (
    <CanvasLoading />
  ) : (
    <TsldPanel
      key={model.planId}
      fill
      chromeless
      canvasUi={canvasUi}
      activities={model.activities.data ?? []}
      dependencies={model.dependencies.data ?? []}
      compareGhosts={compareGhosts}
      compareLinks={compareLinks}
      // Which of the levelled lens's two empty states the reader is in (M-E-T6). Off the loaded
      // plan, the same value the toolbar's shaded reason reads — so the control and the sentence
      // it does NOT cover cannot disagree about whether levelling ran.
      levelResources={plan.levelResources}
      compareGhostsUndrawable={compareGhostsUndrawable}
      compareLinksUndrawable={compareLinksUndrawable}
      hasRevisionPair={hasRevisionPair}
      touchGestureHint={touchGestureHint}
      layoutResolvedNotice={layoutResolvedNotice}
      followEditNotice={followEditNotice}
      followPlanNotice={followPlanNotice}
      historyResultNotice={historyResultNotice}
      dataDate={plan.plannedStart}
      swimlanes={swimlaneScene.input}
      swimlaneGround={SWIMLANE_GROUND}
      gutterWidthPx={swimlaneManagement.gutterWidthPx}
      gutterActions={swimlaneManagement.gutterActions}
      // The selection bars shade the move while swimlanes are off (`assignment.shown`); the editor
      // keeps it with a hint.
      swimlaneAssignment={swimlaneAssignment}
      setCode={setCodeHost}
      onGutterRoomChange={swimlaneManagement.onGutterRoomChange}
      // ADR-0033, via the single binding above — the Gantt receives the identical value.
      barDateSource={barDateSource}
      // The Late overlay is read-only analysis — suppress editing while it's on (ADR-0033 M4).
      canEdit={canEdit}
      scheduleRefusal={model.scheduleRefusal}
      onCreate={model.onTsldCreate}
      onReposition={model.onTsldReposition}
      // Bar-end resize (ADR-0052 M2/M3) + lag-anchor drag (M3). Always passed like onReposition;
      // the canvas arms them only for an editor who may resize and link.
      onResize={model.onTsldResize}
      onLag={model.onTsldLag}
      onLink={model.onTsldLink}
      // What a recalculation SETTLED (M5): the shared ADR-0032 coalescer's in-flight flag marks the
      // settle edge, and the summary's finish is the second fact. Both read-only — supplying them
      // does not make the panel trigger a recalculation, only describe one.
      recalcPending={model.autoRecalc.isPending}
      projectFinish={scheduleSummary.data?.projectFinish ?? null}
      // LOE endpoint-pick span (Stage D): the tool-mode the Add menu's Level-of-Effort item arms.
      onLoeSpan={model.createLoeSpan}
      // Quiescence during an open two-click pick + the ADR-0048 inverse the link confirmation
      // offers (ADR-0064 T5/T7) — the same three the legacy layout passes.
      //
      // **They were absent here, and this is the host that ships** — `plan-workspace.tsx` selected
      // it whenever `CANVAS_TOOLBAR_ENABLED` (default-on) until ADR-0088 D3 retired that flag and
      // left this the only host: `docs/TECH_DEBT.md` #103. So ADR-0064's
      // recalculation hold was `undefined` on the one surface planners use — the mechanism built
      // because six link attempts produced zero dependencies — and `CanvasModeBand.tsx:98` renders
      // the confirmation's Undo only when `onUndo` is passed, so that button had never appeared at
      // all, including through the §7 gate pass that found a defect in it.
      //
      // The third was found by diffing the two hosts' whole prop lists rather than fixing the two
      // the register named. Do that, not this, when a host divergence turns up.
      recalcHold={model.autoRecalcHold}
      dropLinkPickSignal={model.dropLinkPickSignal}
      onUndoLastEdit={model.undoRedo.canUndo ? model.undoRedo.undo : undefined}
      onAutoArrange={model.onTsldAutoArrange}
      onOpenLogic={model.onOpenLogic}
      onEditActivity={model.onEditActivity}
      quickEdit={{
        applies: isQuickEditable,
        render: (activity, onClose) => (
          <ActivityQuickCard
            activity={activity}
            edit={quickEdit}
            dates={barDatesFor(activity, barDateSource)}
            projectFinish={scheduleSummary.data?.projectFinish ?? null}
            recalc={model.autoRecalc}
            recalculates={model.canRecalc && plan.plannedStart != null}
            onUndo={model.undoRedo.canUndo ? model.undoRedo.undo : undefined}
            onAllDetails={() => {
              onClose();
              if (quickEdit.duration.writable) model.onEditActivity(activity);
              else model.onProgressActivity(activity);
            }}
            onClose={onClose}
          />
        ),
      }}
      linkEdit={{
        render: (link, onClose) => (
          <LinkCard
            link={link}
            hoursPerDay={lagHoursPerDay(link.lagCalendar, {
              calendars: model.calendars.data ?? [],
              ...(plan.calendarId ? { planCalendarId: plan.calendarId } : {}),
              predecessor: lagEndpoint(
                model.activities.data?.find((a) => a.id === link.predecessor.id),
              ),
              successor: lagEndpoint(
                model.activities.data?.find((a) => a.id === link.successor.id),
              ),
            })}
            gate={{
              readable: true,
              writable: canEdit,
              reason: canEdit
                ? null
                : (model.scheduleRefusal('change a link') ??
                  'Late dates are a read-only overlay. Turn it off to edit.'),
            }}
            onSave={model.saveLink}
            onRemove={model.removeLinkFromCard}
            onAllDetails={() => {
              onClose();
              const later = model.activities.data?.find((a) => a.id === link.successor.id);
              if (later) model.onOpenLogic(later);
            }}
            onClose={onClose}
          />
        ),
      }}
      onDeleteActivity={model.onDeleteActivity}
      // The plural selection's three operations (`docs/specs/canvas-multi-select/` M4). This is the
      // layout the toolbar flag selects, i.e. the one a planner actually gets — wiring only its
      // sibling `plan-workspace.tsx` left the bar unreachable in the shipped app while every unit
      // suite passed. Found by the flag-on journey; the same "applied to one host and not its
      // neighbour" shape ADR-0064 §7 records.
      bulk={model.bulkOperations}
      onDissolveSummary={model.onDissolveSummary}
      onDuplicateActivity={(a) => void model.onDuplicateActivity(a)}
      onDuplicateBand={model.onDuplicateBand}
      // Entry-route selection-bar actions (Resources / Report progress / Steps). Always passed; each
      // toolbar item decides its own visibility. Progress is role-gated via
      // `canReportProgress`; Steps hides for a duration-derived selection via `isStepsEligible`.
      onResources={model.onResourcesActivity}
      onProgress={model.onProgressActivity}
      canReportProgress={model.canProgress}
      roleCannotEdit={!model.canWrite}
      canWriteNotes={model.canWriteNotes}
      onNotes={model.revealActivityNotes}
      // The conflict remedies (ADR-0094 M4), and the `clear-visual-placement` action M4-T1 moved off
      // the command surface onto the selection bar. The gate is computed HERE because it reads the
      // Late-start overlay, which `TsldPanel` does not own — it also read the plan's
      // `schedulingMode` until the collapse (M-F-T6) — and
      // it is the SHARED `clearVisualPlacementGate`, so the bar and any future caller cannot drift
      // about what "you cannot clear this" means. `hasSelection` is `true` by construction: this bar
      // renders only for a selection (the ADR-0090 M2-T1 argument).
      clearPlacement={clearVisualPlacementGate({
        canEditSchedule: model.canEditSchedule,
        lateOverlayActive,
        hasSelection: true,
        scheduleRefusal: model.scheduleRefusal,
      })}
      onClearVisualPlacement={(a) => void model.clearVisualPlacement(a.id, a.version)}
      followAll={followAll}
      onOpenEditorAt={model.onOpenActivityEditorAt}
      // The editor's own `general` gate, by identity (ADR-0162 decision 4): Make milestone… on the
      // bar and on the table's row menu shade from ONE object, so they cannot give two reasons.
      definitionGate={model.activityEditorGating.general}
      onMakeMilestone={model.onMakeMilestone}
      onSelectionChange={model.onSelectionChange}
      onPluralSelectionChange={model.onPluralSelectionChange}
      onRefresh={model.onTsldRefresh}
      calendar={model.tsldCalendar}
      todayIso={model.todayIso}
      todayFraction={model.todayFraction}
      // Baseline overlay lens: reuse the shipped variance rows (route-composed for the activities
      // table) — no new fetch.
      varianceRows={model.variance.data?.rows}
      // Resource-view strip (Stage E, ADR-0049): reserve the band + paint the demand bars from the
      // snapshot the ResourceStripPanel below publishes. Inactive ⇒ no band, byte-for-byte today's.
      resourceStripActive={resourceViewActive}
      resourceStrip={stripSnapshot}
      minimapActive={minimap.open}
      onMinimapClose={minimap.close}
      onViewportSlot={setViewportSlot}
      onMinimapRoomChange={setMinimapRoom}
      // Over-allocation highlight (Stage E M2): flag the engine-flagged over-allocated bars. Its own
      // mode, independent of the demand strip being open.
      overAllocationHighlight={model.overAllocationHighlight}
      // Float-path emphasis (audit F4): the ONE derived set, handed to the canvas here and to the
      // Gantt below. Empty unless a path is selected ⇒ no scene field ⇒ byte-for-byte today's paint.
      floatPathIds={floatPaths.emphasisIds}
      selectionCanvas={selectionCanvas}
      floatPathsOpen={
        floatPaths.open &&
        floatPaths.targetId === (model.selectedActivityId ?? model.logicActivity?.id)
      }
      onToggleFloatPaths={onToggleFloatPaths}
    />
  );

  // The DOM chrome for the resource strip (picker + reused bucket Select + reused accessible table),
  // overlaid on whichever canvas region is active (its container is `relative`), like the Legend panel.
  // Mounts only when the lens is active; on reveal it moves focus into itself (mirrors the activities
  // panel). It publishes the strip snapshot into the canvas via `onStripSnapshot`.
  const resourceStripPanel =
    resourceViewActive && plan.plannedStart ? (
      <ResourceStripPanel
        orgSlug={model.orgSlug}
        planId={model.planId}
        dataDate={plan.plannedStart}
        onSnapshot={onStripSnapshot}
        focusOnMount
      />
    ) : null;

  // The workspace's primary surface: the TSLD canvas, or the Gantt when the view switch says so
  // (ADR-0059 §3). One view at a time, full width — two time-scaled surfaces sharing a screen is
  // worse than either alone. Flag-off `ctx.planView` is hard-wired to `'tsld'`, so this
  // expression is byte-for-byte the canvas and the Gantt subtree never mounts.
  //
  // Selection is workspace state, not view state, so choosing a row here opens the same Logic panel
  // the canvas opens — switching views keeps the activity you were looking at.
  // The ONE emphasis set the Gantt receives (M4). The canvas gets the matches through its own dim
  // seam; both read `ctx.matchedIds`, which `useSearchNavigation` derives once — so the two views
  // cannot disagree about what the search matched, which is the whole point of lifting it.
  const searchNavActive = ctx.matchedIds.size > 0;
  // The undo reveal holds only while its activity is still the selection: choosing anything else hands
  // the scroll back, and the Gantt withdraws it itself once it has scrolled.
  const undoRevealId =
    model.undoRevealId !== null && model.selectedActivityId === model.undoRevealId
      ? model.undoRevealId
      : null;
  const ganttEmphasisIds = useMemo<ReadonlySet<string>>(() => {
    if (!searchNavActive) return floatPaths.emphasisIds;
    if (floatPaths.emphasisIds.size === 0) return ctx.matchedIds;
    // Both active ⇒ intersection (see the prop's comment below for why, not union).
    const both = new Set<string>();
    for (const id of ctx.matchedIds) if (floatPaths.emphasisIds.has(id)) both.add(id);
    return both;
  }, [searchNavActive, ctx.matchedIds, floatPaths.emphasisIds]);

  /**
   * Hand focus back to the Gantt grid when the object bar unmounts while holding it.
   *
   * Queries rather than holding a ref because `GanttPanel` exposes none, and the alternative — a new
   * imperative handle — would be a wider change for one callback. It targets the row that is the
   * current roving tab stop (`tabIndex=0`), falling back to the grid itself, so focus lands where
   * the keyboard user left it rather than at the top.
   *
   * Referentially stable, which `SelectionActionsBar` asks for in its own docblock: an unstable
   * `restoreFocus` re-runs its unmount effect and can hand focus back on a render that was not an
   * unmount at all.
   */
  const focusGanttGrid = useCallback(() => {
    const grid = document.querySelector('[role="treegrid"]');
    const stop = grid?.querySelector<HTMLElement>('[role="row"][tabindex="0"]');
    focusOutsideInert(stop ?? (grid as HTMLElement | null));
  }, []);

  /**
   * Focus ONE activity's row, falling back to the grid's roving stop when that row is not mounted
   * (the grid virtualizes). The Make milestone dialog's successor (spec D4): the row survives the
   * conversion, so the dialog's native restore lands on the activity rather than on `<body>`.
   */
  const focusGanttRow = useCallback(
    (activityId: string) => {
      const row = document.querySelector<HTMLElement>(
        `[role="treegrid"] [role="row"][data-activity-id="${CSS.escape(activityId)}"]`,
      );
      if (row) row.focus();
      else focusGanttGrid();
    },
    [focusGanttGrid],
  );

  /**
   * **The Gantt's object-action context — M1, discharging the ADR-0093 promise.**
   *
   * ADR-0093 took `Report progress` off the command surface because an object action belongs on the
   * object, and its replacement — the canvas dock — was canvas-only. The product owner accepted
   * that on 2026-08-13 **explicitly on the basis that the Gantt would pick it up here**, so until
   * this exists a Contributor working in the Gantt reaches progress only through the activities
   * table's row menu. That is the oldest thing outstanding in this epic.
   *
   * Built by the SAME `buildSelectionBarContext` the canvas uses, with `canvas: null`. Everything
   * else comes from `model`, which already supplies every one of these to `TsldPanel` a hundred
   * lines above — so this is a second CALL, never a second assembly. Two hosts each assembling the
   * object's context is the defect this epic found twice already at one layer up.
   */
  // Not wrapped in `useMemo`: passing `model` wholesale as a dependency made the React Compiler's
  // lint analysis report "Existing memoization could not be preserved". Building the object each
  // render is a handful of closures over values the host already holds.
  //
  // The reason is narrower than this comment first claimed, and the M6 performance gate was right
  // about that half: `babel-plugin-react-compiler` is **not** wired into `vite.config.ts`, so there
  // is no build-time compilation for a manual memo to opt out of. What runs is the analysis inside
  // `eslint-plugin-react-hooks` v7. The memo would also buy nothing today for a second reason
  // measured there — nothing downstream is `React.memo`'d, so a stable reference has no comparison
  // to pass.
  // The logic pane's own jump: it selects, and the grid brings the row into view. Honoured only while
  // that activity is still the selection, so choosing anything else hands the scroll back.
  const [logicRevealId, setLogicRevealId] = useState<string | null>(null);
  const ganttSelectedId = model.selectedActivityId ?? model.logicActivity?.id;
  const { onSelectionChange, setLogicActivity } = model;
  const goToGanttActivity = useCallback(
    (activityId: string): void => {
      const target = model.activities.data?.find((a) => a.id === activityId);
      if (target === undefined) return;
      onSelectionChange(activityId);
      setLogicActivity(target);
      setLogicRevealId(activityId);
    },
    [model.activities.data, onSelectionChange, setLogicActivity],
  );
  const ganttLagText = useCallback(
    (dependency: DependencySummary): string => {
      const endpoint = (id: string) => lagEndpoint(model.activities.data?.find((a) => a.id === id));
      return formatLag(
        dependency,
        lagHoursPerDay(dependency.lagCalendar, {
          calendars: model.calendars.data ?? [],
          ...(plan.calendarId === null ? {} : { planCalendarId: plan.calendarId }),
          predecessor: endpoint(dependency.predecessor.id),
          successor: endpoint(dependency.successor.id),
        }),
      );
    },
    [model.activities.data, model.calendars.data, plan.calendarId],
  );

  const ganttSelectionInput: SelectionContextInput = {
    // The whole of the difference. The two canvas-only items (zoom-to-selection, isolate) gate
    // on `canvas !== null` and therefore do not render here — absent rather than shaded, because
    // they are things the object cannot do in this projection, not things this reader may not
    // do (ADR-0082's omit branch).
    canvas: null,
    ...(setCodeHost ? { setCodePanel: setCodeHost.panel } : {}),
    activities: model.activities.data ?? [],
    selectedId: model.selectedActivityId ?? model.logicActivity?.id,
    // The Gantt has no plural selection of its OWN yet (ADR-0080's model is canvas-derived and
    // lifting it is its own slice, spec D4) — but the workspace does, and it survives a view
    // switch. This read `1` unconditionally, so selecting several bars on the canvas and switching
    // to the Gantt offered single-activity actions on ONE of them, which is precisely the
    // inconsistency ADR-0093 recorded and corrected, re-appearing in a third view. Caught by
    // `e2e-workspace-chrome/progress-entry.spec.ts`, whose assertion is the product owner's own
    // condition for removing the command-surface copy.
    //
    // Above one the shared builder returns null, so the Gantt shows NO singular bar — matching the
    // canvas rule that a plural selection is not acted on one object at a time. It shows no plural
    // bar either, because it has no plural model; that is spec D4's slice and is a smaller gap
    // than offering the wrong action.
    selectionCount: model.pluralSelectionActive ? 2 : 1,
    canEditSchedule: model.canEditSchedule,
    scheduleRefusal: model.scheduleRefusal,
    canReportProgress: model.canProgress,
    roleCannotEdit: !model.canWrite,
    canWriteNotes: model.canWriteNotes,
    clearPlacement: clearVisualPlacementGate({
      canEditSchedule: model.canEditSchedule,
      lateOverlayActive,
      hasSelection: true,
      scheduleRefusal: model.scheduleRefusal,
    }),
    onOpenLogic: model.onOpenLogic,
    onEdit: model.onEditActivity,
    onDelete: model.onDeleteActivity,
    onDissolve: model.onDissolveSummary,
    onDuplicate: (a) => void model.onDuplicateActivity(a),
    onDuplicateBand: model.onDuplicateBand,
    onResources: model.onResourcesActivity,
    onProgress: model.onProgressActivity,
    onNotes: model.revealActivityNotes,
    onClearVisualPlacement: (a) => void model.clearVisualPlacement(a.id, a.version),
    followAll,
    onOpenEditorAt: model.onOpenActivityEditorAt,
    // The same object the canvas bar receives above, by identity (ADR-0162 decision 4).
    definitionGate: model.activityEditorGating.general,
    // Focus the activity's ROW before the dialog opens (spec D4): the dialog's native restore
    // returns focus to whatever held it at `showModal()`, and the control that opened it is gone
    // once the task is a milestone.
    onMakeMilestone: (a) => {
      focusGanttRow(a.id);
      model.onMakeMilestone(a);
    },
    // Float paths on the Gantt's bar and row menu (toolbar-redesign M2-T4): the same toggle the
    // diagram's bar receives (minus the diagram's swap), so the two views open the panel one way.
    // Pressed means THIS activity is the target — not that the panel is open for some other one.
    floatPathsOpen:
      floatPaths.open &&
      floatPaths.targetId === (model.selectedActivityId ?? model.logicActivity?.id),
    // Not wrapped in `withDiagram`: the Gantt has no diagram to collapse or restore, and wrapping
    // would make this input read the swap's refs during render (`react-hooks/refs`).
    onToggleFloatPaths: (activity) => toggleFloatPathsInto(activity.id),
  };

  const ganttSelectionCtx = buildSelectionBarContext(ganttSelectionInput);

  /**
   * One row's menu context (M5-T3), from the SAME input object the bar above is built from — so a
   * row menu and the docked bar cannot offer different things for one activity, and there is no
   * second assembly to keep in step. That identity is the point of `buildSelectionBarContext`
   * existing at all.
   *
   * `selectionCount: 1` is restated rather than inherited: a row menu always acts on its own row,
   * and passing the live count would make every row menu vanish the moment a planner happened to
   * have two bars selected elsewhere.
   */
  const rowMenuContextFor = (activity: ActivitySummary) =>
    buildSelectionBarContext({
      ...ganttSelectionInput,
      selectedId: activity.id,
      selectionCount: 1,
      floatPathsOpen: floatPaths.open && floatPaths.targetId === activity.id,
    });

  /**
   * The grid's structure WRITE (M5-T4). The panel decides *where* a row goes — it is the only
   * thing that knows the display order Indent reads — and this supplies the mutation.
   *
   * `useReparentActivities` is the ADR-0063 M4b batch the Members panel and the bulk-assign bar
   * already use, not a second reparent path: it carries each row's `version`, so a stale one
   * rejects the whole write with a 409 rather than half-moving a tree, and it invalidates the
   * baseline variance because `parentId` feeds the engine's WBS rollup.
   */
  const ganttLinkArmed =
    ctx.planView === 'gantt' && canvasUi.mode === 'link' && model.canEditSchedule;
  const { setMode } = canvasUi;
  const stopLinking = useCallback(() => setMode('select'), [setMode]);
  const ganttAuthoring = useGanttAuthoring({
    activities: model.activities.data ?? [],
    sortKey: `${ganttViewState.sort.key}:${ganttViewState.sort.direction}`,
    addRow: model.addGanttRow,
    beginName: ganttEditing.begin,
    onAdded: (created) => {
      onSelectionChange(created.id);
      setLogicActivity(created);
      setLogicRevealId(created.id);
    },
    link: model.onTsldLink,
    linkArmed: ganttLinkArmed,
    linkType: canvasUi.linkType,
    stopLinking,
    announce: ganttAnnounce,
  });
  const ganttSelected = model.activities.data?.find((a) => a.id === ganttSelectedId);
  useEffect(() => {
    ganttAddRef.current = (type) => ganttAuthoring.add(type, ganttSelected);
  });

  const rowStructure = {
    canEditSchedule: model.canEditSchedule,
    penRefusal: model.scheduleRefusal?.('change the structure') ?? null,
    onReparent: (activity: ActivitySummary, parentId: string | null) => {
      // The promise, not a per-call `onSuccess`: react-query keeps those only for the observer's
      // latest call, so a second Indent pressed while the first is in flight would lose the first's
      // announcement AND its undo record.
      void updateParents
        .mutateAsync({ parents: [{ id: activity.id, parentId, version: activity.version }] })
        .then(
          // **Both outcomes are announced, and the failure one is why this exists.**
          // The write has no optimistic update by design, so on a 409 — two planners indenting at
          // once, which this gesture makes easy — the row simply does not move after the refetch,
          // with nothing said. A keyboard or screen-reader planner who pressed Indent then has no
          // way to learn it failed, or why; and a silent no-op is indistinguishable from a control
          // that does nothing. `WbsBulkAssignBar` and `ActivityMembersPanel` already announce this
          // exact class of write (the same ADR-0063 M4b batch) — one correct pattern applied to two
          // controls and not their third, found by the 2026-08-18 reconciliation pass.
          (after) => {
            ganttAnnounce(
              parentId === null
                ? `${activity.name} moved to the top level.`
                : `${activity.name} filed under its summary.`,
            );
            model.recordReparent([activity], after);
          },
          (error: Error) => {
            ganttAnnounce(`${activity.name} could not be moved. ${error.message}`);
          },
        );
    },
    // M5-T5. The dialog itself is mounted once by `ActivityCrudDialogs`, which already owns the
    // workspace's activity dialogs so their behaviour cannot drift; this only opens it.
    onInsert: (activity: ActivitySummary) => ganttAuthoring.add('TASK', activity),
  };

  const surface =
    ctx.planView === 'gantt' ? (
      <>
        <GanttPanel
          key={`${model.planId}-gantt`}
          activities={model.activities.data ?? []}
          // One zoom control for both projections (ADR-0056 presets, ADR-0059 §2): the toolbar's
          // preset drives the diagram and the chart alike, so switching view keeps the scale.
          zoomLevel={ctx.zoomPreset}
          // Its own scale on top: the whole plan until a reader zooms or picks a preset.
          scale={canvasUi.ganttScale}
          zoom={{ stepZoom: ctx.stepZoom, fit: ctx.fit }}
          // Which persisted dates draw each bar — the SAME expression the canvas below receives, for
          // the same reason the float-path set above is shared: two derivations of "where does this
          // bar go" would drift, and the drift would be invisible because each view stays internally
          // consistent. It was worse than drift here — the Gantt had no such input at all and read
          // `earlyStart` unconditionally, so a VISUAL plan's chart and diagram disagreed about every
          // hand-placed bar (`docs/TECH_DEBT.md` #135). Flag-off this is always `early`.
          barDateSource={barDateSource}
          dataDateIso={plan.plannedStart}
          // The Duration column's factor (M2-T1). Host-resolved above, never looked up in the panel.
          hoursPerDayFor={hoursPerDayFor}
          // In-grid editing (M2). Its absence is the read-only grid byte-for-byte, so this prop is
          // the entry point the milestone claims (ADR-0081).
          editing={ganttEditing}
          // The Swimlane column (swimlanes M4-T2): the SAME composition the Activities table gets, so the
          // two cannot disagree about whether the plan has swimlanes or how a move is written.
          swimlanes={tableSwimlanes}
          // Bar movement (M3). `canEdit` is the SHARED binding the canvas receives — the same one,
          // not a second expression of it (`host-parity.structural.test.ts`).
          drag={ganttDrag}
          // The logic overlay (M4). The plan's dependencies are already fetched for the canvas, so
          // this adds no query — and `showAllLinks` reads the SAME `View ▾` toggle store the canvas
          // layers use, rather than a second piece of view state that could disagree about what the
          // planner asked for.
          dependencies={model.dependencies.data ?? []}
          showAllLinks={canvasUi.viewToggles.logicLinks === true}
          // The row menu's context (M5-T3). The SAME builder the dock uses, called per row — so
          // the menu and the bar cannot offer different things for one activity, and there is no
          // second assembly to keep in step.
          {...(GANTT_HAS_ROW_MENUS ? { rowMenuContextFor } : {})}
          // Sort, columns and the collapse set, made to stick (M5-T6). The SAME object the `View ▾`
          // chooser writes through, so the menu and the grid cannot disagree about what is hidden.
          viewState={ganttResolvedViewState}
          // Column widths and the grid pane, owned HERE so the `View ▾` fields and the grid read the
          // same numbers (ADR-0173).
          columnWidths={ganttColumnWidths}
          gridPrefs={ganttGridPrefs}
          // Read-only code columns after the standard ones, sharing one width (M3-T2).
          codeColumns={ganttCodes.columns}
          // Indent / Outdent (M5-T4). The panel resolves WHERE from its own row order; this is the
          // write.
          // Someone whose role can never change the plan is not shown three things they can never do.
          {...(model.canWrite ? { rowStructure } : {})}
          controlRef={canvasUi.ganttControlRef}
          linking={ganttAuthoring.linking}
          addedBelow={ganttAuthoring.addedBelow}
          addFirst={
            model.canEditSchedule
              ? { run: () => ganttAuthoring.add('TASK', undefined) }
              : { refusal: model.scheduleRefusal('add activities', 'ask') ?? '' }
          }
          todayIso={canvasUi.viewToggles.today ? model.todayIso : null}
          showDataDate={canvasUi.viewToggles.dataDate ?? true}
          showDaysOff={canvasUi.viewToggles.nonWorking}
          currentMatchId={searchNavActive ? (ctx.currentMatchId ?? undefined) : undefined}
          dimmedLabel={searchNavActive ? 'does not match' : undefined}
          // The baseline ghost + variance column (ADR-0025's deferred comparison), reusing the
          // variance rows the activities table already fetches — no extra query. Undefined when no
          // baseline is active, and the chart is then byte-for-byte what it was.
          varianceByActivityId={ganttVarianceRows}
          loading={model.activities.isPending}
          // Selection is workspace state, not view state — which this file already claimed above and
          // did not do. The Gantt fed only `logicActivity`, so the toolbar's selection-aware items
          // (which read `selectedActivityId`) were answering with a stale CANVAS selection while the
          // Gantt showed something else, and were shaded forever in a session that started in the
          // Gantt. Both stores are now written together. Found by the ui-architect review of the
          // Float paths panel, whose "select a row, press Float paths" journey is unbuildable without
          // it (audit F4).
          onSelectActivity={(activity) => {
            model.onSelectionChange(activity.id);
            model.setLogicActivity(activity);
          }}
          selectedActivityId={model.selectedActivityId ?? model.logicActivity?.id}
          // Float-path emphasis (audit F4): the SAME derived set the canvas above receives, so the
          // two views cannot disagree about which activities are on the path. Bring-into-view follows
          // the workspace selection, which the panel lifts when a chain row is activated —
          // scroll only, never focus, so the planner stays in the panel they are reading.
          // Emphasis is one prop with two possible sources (M4). When BOTH a float path and a live
          // search are narrowing, it is their **intersection** — the planner asking for both means
          // "the matches that are also on the path", and a union would emphasise activities neither
          // question selected. Defined here rather than left to whichever happens to be non-empty,
          // because "whichever is set" is not a rule, it is an accident that only shows up when both
          // are on at once.
          emphasisIds={ganttEmphasisIds}
          {...(undoRevealId !== null ? { onBroughtIntoView: model.onUndoRevealHandled } : {})}
          {...(undoRevealId !== null
            ? // What an undo or redo just changed outranks every standing source, and the dock presses
              // below: it is the newest instruction the planner gave. It holds only while that
              // activity is still the selection, so choosing anything else hands the scroll back.
              { bringIntoViewActivityId: undoRevealId }
            : logicRevealId !== null && logicRevealId === ganttSelectedId
              ? { bringIntoViewActivityId: logicRevealId }
              : healthDockActive && healthRevealId !== null
                ? // A health-offender press outranks both standing sources while its dock is open: it
                  // is the planner's NEWEST explicit instruction, where search nav and float paths are
                  // standing states that may have been set minutes ago. Cleared when the dock closes,
                  // so this cannot go stale over the other two — the "whichever is set is an accident"
                  // trap the comment above warns about, answered in writing for the third source.
                  { bringIntoViewActivityId: healthRevealId }
                : revisionsDockActive && revisionRevealId !== null
                  ? // The comparison's row press, on the same footing and for the same reason. It sits
                    // BELOW health rather than above only because the two docks are mutually exclusive
                    // (`right-docks.ts`), so the order between them is unreachable — stated rather than
                    // left as an apparent precedence somebody later "fixes" without knowing it is inert.
                    { bringIntoViewActivityId: revisionRevealId }
                  : searchNavActive && ctx.currentMatchId !== null
                    ? { bringIntoViewActivityId: ctx.currentMatchId }
                    : floatPaths.emphasisIds.size > 0 && model.selectedActivityId !== null
                      ? { bringIntoViewActivityId: model.selectedActivityId }
                      : {})}
        />
        {/* Under the chart, for the selected activity. It gives way to the Activities panel, which needs
            the same room and has each row's own way into its links. */}
        {collapsed ? (
          <GanttLogicPane
            activity={model.activities.data?.find((a) => a.id === ganttSelectedId)}
            activities={model.activities.data ?? []}
            dependencies={model.dependencies.data ?? []}
            source={barDateSource}
            dataDate={plan.plannedStart}
            isWorkingDay={ganttWorkingDay}
            lagText={ganttLagText}
            onGoTo={goToGanttActivity}
            onOpenEditor={model.onOpenLogic}
            canEdit={model.canEditSchedule}
          />
        ) : null}
        {/*
          The object-action bar, in the Gantt (M1). `CanvasDock` portals it into the Activities
          handle row when that outlet is registered and renders it in place when it is not — the
          ADR-0092 parity contract, unchanged. It is the SAME `SelectionActionsBar` the canvas
          renders, from the same registry, so the two views cannot offer different actions on the
          same object; only `canvas: null` differs.

          `restoreFocus` hands focus back to the grid when the bar unmounts while holding it. Without
          it, deselecting drops focus to `<body>` and silently disables the workspace accelerators —
          the WCAG 2.4.3 failure ADR-0080's journey found for the bulk delete, which this repo has
          now shipped three times in different costumes.
        */}
        <CanvasDock>
          <SelectionActionsBar context={ganttSelectionCtx} restoreFocus={focusGanttGrid} />
          {ganttAuthoring.linkNote === null ? null : (
            <NoticeStrip
              data-testid="gantt-link-note"
              emphasis="dashed"
              tone={ganttAuthoring.linkNote.refused ? 'destructive' : 'neutral'}
              message={ganttAuthoring.linkNote.text}
            >
              <Button type="button" variant="secondary" size="sm" onClick={stopLinking}>
                Stop linking
              </Button>
            </NoticeStrip>
          )}
          {/* **One transient strip at a time, in the canvas's order** (`resolveDockStrip`): an
              overlap resolved by the planner's last edit outranks the touch tip, which waits. The
              undo/redo result is the newest of the candidates — it describes the step just
              taken, and replaces the overlap notice it would otherwise contradict. The touch tip
              is last of all: it teaches a gesture and describes nothing about the plan. */}
          {historyResultNotice?.node ??
            followEditNotice?.() ??
            layoutResolvedNotice ??
            followPlanNotice ??
            touchGestureHint}
        </CanvasDock>
      </>
    ) : ctx.planView === 'update' ? (
      <>
        <WeeklyUpdatePanel
          key={`${model.planId}-update`}
          orgSlug={model.orgSlug}
          plan={plan}
          activities={model.activities.data ?? []}
          loading={model.activities.isPending}
          held={model.updateDrafts}
          canMoveDataDate={model.canWrite}
          hoursPerDayFor={hoursPerDayFor}
          isWorking={isWorkingDate}
          onSaved={model.onProgressUpdateSaved}
        />
        <CanvasDock>{historyResultNotice?.node ?? layoutResolvedNotice}</CanvasDock>
      </>
    ) : (
      canvas
    );

  // The floating Legend panel is overlaid on whichever canvas region is active (its container is
  // `relative`); it renders null when closed, so dropping it in both layout branches is cheap. Under
  // the canvas lenses it renders the ACTIVE Colour-by mode's key + the baseline-overlay entry. The band
  // colours come from the **var()** legend palette (`lensLegendVarPalette`), so the swatches are raw
  // `var(--color-*)` inline styles — inherently theme-reactive with zero JS, so the legend never goes
  // theme-stale on a light/dark switch (C1/U3; the canvas fills, which can't use `var()`, re-resolve via
  // `themeVersion` instead).
  const lensLegend = useMemo<LensLegendInfo>(() => {
    const { colourMode, baselineOverlay } = canvasUi.lensState;
    return {
      colourMode,
      baselineOverlay,
      lateOverlay: lateOverlayActive,
      colour: buildColourLegend(model.activities.data ?? [], colourMode, lensLegendVarPalette()),
    };
  }, [canvasUi.lensState, model.activities.data, lateOverlayActive]);
  // Worked out only while the legend is open: it reads every activity.
  const legendDrawn = useMemo(() => {
    if (!legend.open) return undefined;
    const { viewToggles } = canvasUi;
    return legendDrawnFor({
      activities: deriveDiagramSource(model.activities.data ?? [], {
        wbsBand: { toggleOn: false },
        source: viewToggles.lateOverlay ? 'late' : 'visual',
        dataDate: plan.plannedStart,
      }).renderActivities,
      dependencies: model.dependencies.data ?? [],
      nonWorking: viewToggles.nonWorking,
      dataDate: viewToggles.dataDate ?? true,
      today: viewToggles.today,
      window: viewToggles.floatTails === true,
      overAllocation: model.overAllocationHighlight,
    });
  }, [
    legend.open,
    canvasUi,
    model.activities.data,
    model.dependencies.data,
    model.overAllocationHighlight,
    plan.plannedStart,
  ]);
  const legendPanel = (
    <TsldLegendPanel
      open={legend.open}
      position={legend.position}
      onClose={legend.close}
      onPositionChange={legend.setPosition}
      leftInsetPx={swimlaneManagement.gutterWidthPx}
      swimlaneBoundary={swimlaneScene.input !== null}
      lens={lensLegend}
      drawn={legendDrawn}
    >
      {ctx.planView === 'gantt' ? (
        <GanttLegend
          activities={model.activities.data ?? []}
          baseline={ganttVarianceRows !== undefined && ganttVarianceRows.size > 0}
          today={canvasUi.viewToggles.today ? model.todayIso : null}
          dataDate={canvasUi.viewToggles.dataDate ?? true}
          daysOff={canvasUi.viewToggles.nonWorking}
          links={(model.dependencies.data ?? []).length > 0}
        />
      ) : undefined}
    </TsldLegendPanel>
  );

  // The docked-notes panel content (entry-route win 1) — the shared `SheetHeader` (title + Close, which
  // toggles the dock shut) over a scrollable `PlanNotesSection`. Built once and placed in the
  // right column.
  const notesDockContent = (
    // A named landmark for the dock (a11y) — "Plan notes panel" so it doesn't collide with the inner
    // note-thread region. Escape closes it (the non-modal dock has no native cancel) and returns focus
    // to Comments; scoped here + `stopPropagation` so it doesn't reach the workspace/canvas handlers.
    // The `onKeyDown` only OBSERVES Escape (it doesn't make the section a widget), so the a11y rule is
    // disabled deliberately, like the PanelResizer separator's listeners.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <section
      aria-label="Plan notes panel"
      className="flex h-full min-h-0 flex-col"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation();
          closeNotes();
        }
      }}
    >
      <SheetHeader title="Plan notes" onClose={closeNotes} closeLabel="Close plan notes" />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {/* `chromeless`: the SheetHeader "Plan notes" above is the single header + this `<section>` is
            the landmark, so PlanNotesSection carries no heading, description or card of its own (ux review). */}
        <PlanNotesSection
          orgSlug={model.orgSlug}
          planId={model.planId}
          canWrite={model.canWriteNotes}
        />
      </div>
    </section>
  );

  // The Float paths dock's content (audit F4). `onActivateActivity` is ONE workspace-level seam,
  // so the panel never learns which view is mounted: it lifts the selection and each view reveals
  // it its own way — the canvas pans the selected bar in, the Gantt scrolls its row. Deliberately
  // not `centerOnDate`, which is null whenever the Gantt is showing and would leave half the work
  // silently skipped in half the product (the ADR-0059 M6 shape).
  const floatPathsDockContent = floatPathsDockActive ? (
    <FloatPathsPanel
      model={floatPaths.model}
      selectedPathIndex={floatPaths.selectedPathIndex}
      isPending={floatPaths.isPending}
      isError={floatPaths.isError}
      planNotScheduled={floatPaths.planNotScheduled}
      targetMissing={floatPaths.targetMissing}
      canShowMore={floatPaths.canShowMore}
      suggestedTargetId={floatPaths.suggestedTargetId}
      suggestedTargetName={
        floatPaths.suggestedTargetId === null
          ? null
          : ((model.activities.data ?? []).find((a) => a.id === floatPaths.suggestedTargetId)
              ?.name ?? null)
      }
      onSelectPath={floatPaths.selectPath}
      onSetTarget={floatPaths.setTarget}
      onShowMore={floatPaths.showMore}
      onRetry={floatPaths.retry}
      onClose={closeFloatPathsAndFocus}
      // Offered only to someone who may actually run it — a Viewer gets the explanation without a
      // button that would refuse them.
      {...(model.canRecalc ? { onRecalculate: () => ctx.recalculate() } : {})}
      onActivateActivity={(activityId) => {
        canvasUi.requestSelectActivity(activityId);
        model.onSelectionChange(activityId);
      }}
    />
  ) : null;

  // The Health check dock's content (health M2). One `onActivateActivity` for both views — the
  // host lifts the selection and each view reveals it its own way (the Float-paths shape; the
  // Gantt reveal seam is M3's subject). Remedies are offered only to a caller who holds them
  // (ADR-0082): Recalculate needs `canRecalc`; opening Baselines to capture one needs `canWrite`.
  const healthDockContent = healthDockActive ? (
    <ScheduleHealthPanel
      report={health.data ?? null}
      isPending={health.isPending}
      isError={health.isError}
      onRetry={() => void health.refetch()}
      onClose={closeHealthAndFocus}
      {...(model.canRecalc ? { onRecalculate: () => ctx.recalculate() } : {})}
      {...(model.canWrite ? { onOpenBaselines: () => setDialog('baselines') } : {})}
      onActivateActivity={(activityId) => {
        // Focus stays on the offender button that was pressed: the panel announces the jump itself, from
        // inside that focus frame, and the reader is working down a list. Taking focus into the diagram
        // (the default) left a keyboard user at the canvas after every press with the next offender a
        // dock away (the search cycle's reason, ADR-0079), and made the panel's own "focus stays" claim
        // false.
        canvasUi.requestSelectActivity(activityId, { focusListbox: false });
        model.onSelectionChange(activityId);
        // The Gantt half of the reveal (M3-T2) — selection alone scrolls nothing there.
        setHealthRevealId(activityId);
      }}
      filterActive={
        canvasUi.lensState.filterQuery !== '' || canvasUi.lensState.filterAttrs.size > 0
      }
      criticalPathTest={{
        run: () => criticalPathTest.mutate(),
        isPending: criticalPathTest.isPending,
        isError: criticalPathTest.isError,
        result: criticalPathTest.data ?? null,
      }}
    />
  ) : null;

  // The revision comparison dock's content (revision M2). `baselines` feeds both pickers and is
  // the same query the Baselines dialog runs, so opening the dock after that dialog is a cache
  // read; `enabled` is not gated here because the panel needs the list to tell "no revisions yet"
  // from "still loading", which are its two distinct empty states.
  const revisionBaselines = useBaselines(model.orgSlug, model.planId);
  /**
   * The project's other plans, for the **Compare with** picker.
   *
   * Enabled only while the dock is open, like every other read this dock makes. **The open plan is
   * excluded HERE, at the host**, because only the host knows which plan it is showing — and
   * offering it would produce a same-plan pair, which the API refuses with a 422 telling the
   * reader to use this very panel. A soft-deleted plan is already absent: the endpoint is
   * org-scoped and active-only, which is also what stops the picker offering something the
   * comparison route would 404 on.
   */
  const projectPlans = useQuery({
    ...plansQueryOptions(model.orgSlug, plan.projectId),
    enabled: revisionsDockActive,
  });
  const otherPlans = useMemo(
    () => projectPlans.data?.filter((p) => p.id !== model.planId) ?? null,
    [projectPlans.data, model.planId],
  );
  const revisionsDockContent = revisionsDockActive ? (
    <RevisionComparePanel
      baselines={revisionBaselines.data ?? null}
      baselinesPending={revisionBaselines.isPending}
      compare={activeCompare.data ?? null}
      isPending={activeCompare.isPending && hasRevisionPair}
      isError={activeCompare.isError}
      onRetry={() => void activeCompare.refetch()}
      otherPlans={otherPlans}
      otherPlansPending={projectPlans.isPending}
      comparePlanId={comparePlanId}
      onComparePlanChange={setComparePlanId}
      from={revisionFrom}
      to={revisionTo}
      onFromChange={(id) => setRevisionFrom(id === '' ? null : id)}
      onToChange={setRevisionTo}
      onClose={closeRevisionsAndFocus}
      levelResources={plan.levelResources}
      {...(model.canWrite ? { onOpenBaselines: () => setDialog('baselines') } : {})}
      onActivateActivity={(activityId) => {
        canvasUi.requestSelectActivity(activityId);
        model.onSelectionChange(activityId);
        // The Gantt half of the reveal — selection alone scrolls nothing there. The SAME channel
        // the health dock uses (M3-T2 of that epic), not a third one.
        setRevisionRevealId(activityId);
      }}
    />
  ) : null;

  // **Reveal a completed copy.** A clone lands below the plan's lowest lane, so on a 60-lane
  // imported programme a successful duplicate otherwise produces no visible change at all — the
  // planner reads "1 activity duplicated." and sees nothing move. The implementation plan named
  // this as M1's risk (c) and US-1 made it an acceptance criterion; `createdIds` was produced and
  // read by nothing but a count until the M5 enablement pass found it.
  //
  // Reuses the seam Next-conflict and search navigation already use — centre, then lift the
  // selection — rather than a new inbound prop on `TsldPanel`. A second way to say "select this"
  // would fight the panel's own selection, which is the thing that owns it.
  useEffect(() => {
    const id = model.revealActivityId;
    if (id === null) return;
    const activity = (model.activities.data ?? []).find((a) => a.id === id);
    // Only once the row has arrived in the refetched list — a clone the client has not seen yet has
    // no date to centre on, and selecting an unknown id would be a no-op the effect never retries.
    if (activity === undefined) return;
    // Both axes: a bar in a lane below the fold must be visible, not merely centred in time. The date
    // pan stays as the fallback for a bar the scene has not drawn yet.
    const control = canvasUi.canvasControlRef.current;
    // An undo or redo leaves a bar that is in sight where it is; a copy just made is centred, as before.
    if (control && !control.centerOnActivity(id, { ifOutOfSight: model.revealKeepsFocus })) {
      const start = barDatesFor(activity, 'visual').start ?? activity.earlyStart;
      if (start !== null) control.centerOnDate(start);
    }
    // An undo or redo keeps focus where the planner is — only a focus that has already fallen to
    // `<body>` is handed to the diagram (ADR-0135), so the keyboard is never left nowhere. The other
    // callers land in the diagram, as they always have.
    canvasUi.requestSelectActivity(id, {
      focusListbox: revealTakesFocus(model.revealKeepsFocus, document.activeElement),
    });
    model.onSelectionChange(id);
    model.onRevealHandled();
  }, [model, canvasUi]);

  return (
    // The workspace root is an event DELEGATION root, not a control masquerading as one: no role,
    // no tabIndex, no click handler, never focusable itself. It only observes keydowns bubbling
    // from the real focusable controls inside it — the case jsx-a11y cannot distinguish from a
    // fake button. Making it focusable to satisfy the rule would ADD a meaningless tab stop, so
    // the accessible answer here is the disable, not the "fix".
    // **The facts provider wraps the whole workspace, above BOTH halves** (M2-T4). The producer is
    // the status bar, portalled into the shell's row 3; the outlet is in the activities row, inside
    // the canvas dock's provider. React context flows through portals — it is a property of the
    // React tree, not the DOM — so one provider here reaches both, and the shell stays plan-unaware
    // (ADR-0029) exactly as it does for the dock.
    <PlanFactsProvider>
      {/* The lanes a codes write carries while the swimlanes are made from a code (M4): one provider
          over every writer — the editor's Codes section, the table's bar and the diagram's two — so
          all four plan a write alike. */}
      <CodeSwimlaneLanePlannerProvider value={codeLanePlanner}>
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <div ref={rootRef} onKeyDown={onWorkspaceKeyDown} className="flex min-h-0 flex-1 flex-col">
          {/*
        The plan's accessible name for the `<main>` landmark, and it **stays here** while the visible
        identity line moves into the chrome band with the commands (ADR-0090 M4-T2).
        `document.querySelector('h1')` is not the point: a screen-reader user navigating by landmark
        lands in `main`, and a `main` with no heading is a region that does not say what it is. The
        band is outside `main`, so an `<h1>` moved there would name the banner instead.
      */}
          <h1 className="sr-only">{plan.name}</h1>

          {/* The two-row command surface (ADR-0031 two-row amendment). Row 1 · Look is always live; Row 2 ·
          Do carries the pen-gated authoring cluster (shaded as a set when the pen isn't held) beside
          the always-live plan & deliverable actions. Both rows share one `authoringEnabled` — only
          Row 2's `penGated` items react. Row 1 right-aligns its status read-outs (Finish/Summary/Legend). */}
          {/* These two rows portal into the chrome band, so the top of the app reads as one surface.
          Only the DOM node moves — in the React tree they stay right here, which is why `ctx`, the
          registry predicates and the workspace key scope are all untouched by the move. */}
          {/* **The plan identity line, merged into the app header row** (ADR-0097 D1b) — the merge
          ADR-0092 M5 withdrew at "134 px short at 1646", which Landing D1a paid for by moving the
          organisation nav into the rail (+250 px of slack at 1440; `m0-landing-d1-measurement.md`).
          It is a second named slot rather than a second portal API, and the header receives a NODE
          rather than content, so the shell stays plan-unaware (ADR-0029).

          **Tidied, and each cut was measured rather than judged.** The breadcrumb PATH goes (455 px)
          — the Project Explorer shows where you are and now holds the organisation's destinations
          too, so a second answer to the same question is what this landing exists to remove. The
          plan NAME stays, because that is the identity. The pen's badge and its live-region
          sentence go (223–257 px, ADR-0092 M0) — they sat beside a button already reading
          `Stop editing`, which is the redundancy that measurement named.

          Flag-off `ChromePortal` is an identity wrapper, so this renders in place exactly as it did
          before the band existed. */}

          <ChromePortal>
            {/* No `border-b` here since the console epic's M1-T2 (S2): it was a 1 px hairline sitting
              directly on the band's 3 px amber rule with nothing between them — a double seam that
              said the same thing twice, 1 px apart. */}
            {/* **A named `<section>`, so the band is a landmark** (`docs/TECH_DEBT.md` #493). The slot
              it is portalled into is a plain `div` outside `<main>`, which landmark navigation
              skipped and axe's `region` rule flagged. It lives here rather than on the slot so a
              page with no plan has no empty region. "Plan command band", not "Plan commands": that
              is the deck's own `toolbar` name inside it, and a landmark and a widget answering to
              the same words is one thing announced twice. */}
            <WorkspaceScaleBand label="Plan command band" className="flex flex-col">
              {/* **The mode cluster stays in the band, and this is a withdrawal recorded rather than a
              design.** D1b moved it into the header with the rest of the identity line, and the
              header cannot hold it: measured, the identity wants ~1170 px against ~861 px available
              at 1280, so something has to give. Every arrangement that made the header FIT put
              `Early | Visual | Diagram | Gantt` behind a `⋯` — and `e2e-gantt` then failed on the
              view switch, twice, because the one control that gets a planner from the diagram to
              the Gantt was in an overflow menu at every width. Not a locator nit: a real regression
              a browser found.

              So the modes come back here, where ADR-0091 D1 put them, and the header keeps the
              breadcrumb, the status and the edit pencil — which is ~770 px and fits. The canvas
              gives back the 45 px D1b won. **Whether to re-attempt the merge is the product owner's
              call and is written up with its numbers at the end of
              `m0-landing-d1-measurement.md`**; this is not that decision, it is declining to leave
              a shipped regression in place while the decision is open. */}
              {/* **The plan's identity, its modes and its pen controls — portalled into the APP HEADER
          ROW** (the one-row header, 2026-08-26). This block had a row of its own inside the band
          until now; the header row wraps, so it can hold this beside the brand and the account chip
          and give the canvas the row back.

          `ChromePortal` moves the DOM node and leaves the React tree alone, so every piece of state
          this block reads — `model`, `ctx`, the ADR-0031 registry, the workspace key scope — stays
          exactly where it was and the shell stays plan-unaware (ADR-0029).

          The band is a plain `<div>` that publishes no width, so there is nothing to wrap this in
          (`docs/TECH_DEBT.md` #193). */}
              {/* **The plan's identity — section 1 of the header row, beside the brand.** Split from the
          mode cluster below (2026-08-26): the header places the two in different sections of a
          `justify-between` row, and one slot cannot put its contents in two places.
          `chrome-slot.tsx` argues the naming.

          `ChromePortal` moves the DOM node and leaves the React tree alone, so every piece of state
          this block reads — `model`, `ctx`, the ADR-0031 registry, the workspace key scope — stays
          exactly where it was and the shell stays plan-unaware (ADR-0029). */}
              <ChromePortal name="identity">
                {/* **The plan identity line, merged into the mode row** (Graphite M3). It reached the
                app header through a portal until then (ADR-0097 D1b), and Graphite deleted that
                header — so without a home it would have taken a 44 px row of its own inside the
                band, and MEASUREMENT said so: deleting a 56 px bar bought 12 px, which is ADR-0092
                M4's "relocating a row inside one column removes nothing" happening again to the
                milestone that quotes it.

                It fits here because this row holds only four mode buttons and the pen status —
                none of the brand, switcher and account that made the header merge impossible at
                1280 (ADR-0091's retrospective: "the identity wants ~1170 px against ~861 px").
                Measured at 1920 / 1646 / 1440 / 1280 before it shipped, with the mode toolbar
                checked for demotion at each: an armed mode behind a `⋯` is the ADR-0064 dead end
                and the reason the header attempt was withdrawn.

                No portal any more: the identity and the modes are rendered by the same component,
                so the slot that carried it across the shell boundary has nothing left to carry. */}
                <div data-plan-identity className="flex min-w-0 shrink items-center gap-3">
                  {/* **`shrink` rather than `flex-1`, and this comment used to claim it was the line
              the one-row header turns on. It is not, and the correction is worth more than the
              claim was.** The journey's headline assertion — one line at 1646, two at 1440 — was run
              against a build with `flex-1` restored *here*, and it **passed**. The wrap is decided
              one level up, by the identity SLOT's own flex (`chrome-slot.tsx`), because the header
              row's children are the brand, the slot and the trailing group; what this block does
              inside the slot cannot make the row wrap or stop it. Putting `flex-1` on the slot fails
              that assertion at 1440, which is how the load-bearing line was actually identified.

              So this is `shrink` because it is *correct*, not because it is load-bearing: when the
              slot is shrunk by the row, this block should shrink with it rather than resist. It is
              text with a
              `title`, so shrinking it truncates a name a reader can still get at, while shrinking
              the mode cluster would fold `Early | Visual | Diagram | Gantt` onto a second line
              inside the row and turn one clean row into two ragged ones.

              What changed is *how* it gives way. `flex-1` makes an item absorb its line's slack, and
              an item that absorbs the slack means nothing ever moves to a second line — the plan
              name would truncate towards nothing while the row stayed one line tall, at every width.
              `shrink` with `min-w-0` gives wrap-then-truncate in the right order: flex starts a new
              line when the next item does not fit, and shrinks only within a line that still
              overflows, so truncation is the last resort it should be.

              Measured (`docs/specs/one-row-header/falsification.md`, third result): the header row
              breaks to two lines below a container of 1480 px — one line at 1646 and 1920, two at
              1440 and 1280, which is the behaviour the product owner asked for with no breakpoint
              constant anywhere.

              The ADR-0091 D1 objection this comment used to cite — a mode demoted behind a `⋯` — is
              **void**: ADR-0109 D1 deleted the width ladder and the overflow menu, and `Toolbar`
              wraps instead (`Toolbar.tsx:183-187`). The hazard is real but different, and it is
              named above. */}
                  <div className="flex min-w-0 shrink items-center gap-2">
                    {/* **Two crumbs: the project, then this plan.**
                D1b first shipped the plan name alone, on the measurement that the four-crumb trail
                cost 455 px and that the Project Explorer already answers "where am I". Right about
                orientation, wrong about navigation, and **three Playwright suites failed on one
                locator** saying so — `programme`, `multi-select` and `authoring-flow` all click a
                project link from inside an open plan.

                That was true when the tree navigated only for plans (`docs/TECH_DEBT.md` #143, since
                fixed): `HierarchyTree.tsx` now navigates for a client or a project row too, so this crumb
                is one route to the project among two, not the only one. It stays because it is the one
                that names where the plan lives, beside the plan.

                Two rather than four: the 455 px bought the whole trail, and Clients → client IS the
                duplicate of the rail that the tidy was right about. `variant="nowrap"` so a long
                name truncates instead of growing the header a line (the header row is `min-h-12` and
                may wrap; a wrapped crumb would cost a line of diagram, 48 px). At enlarged browser
                text the crumb is wider than at 100 % (`a11y-touch-sweep/m0-measurement.md` §4). */}
                    <Breadcrumbs
                      variant="nowrap"
                      items={[
                        {
                          label: model.project.data?.name ?? 'Project',
                          to: '/orgs/$orgSlug/projects/$projectId',
                          params: { orgSlug: model.orgSlug, projectId: plan.projectId },
                        },
                        { label: plan.name },
                      ]}
                    />
                    <Badge variant="neutral">{PLAN_STATUS_LABELS[plan.status]}</Badge>
                    {/* **The project-finish read-out, moved out of the command strip** (Graphite M5).
                ADR-0090 M2-T3 took it off the toolbar; ADR-0091 M7-S4 put it back as a
                `presentational` registry item, so the `⋯` could stay the row's rightmost control.
                It came here in M5 because M5-T1 measured the reduced strip **not fitting** at 768,
                960, 1280 or 1440, and that entry called itself "the interim home, not a second
                decision". **M7 is the decision**: a finish date is a fact, the status bar carries
                facts, and it has gone there. This comment is kept rather than deleted so the two
                moves read as one argument reaching its end. */}
                    {/* **The plan's facts, as their own named toolbar — Plan summary and Edit plan
                details** (toolbar-redesign M2-T1). The pencil that stood here was a hand-rolled
                `Button` and the Summary popover was a deck item two rows down; both are registry
                items now (`row: 'identity'`), rendered by one `Toolbar`, so they get the same
                gating, tooltip and roving model as every other command rather than a copy of it.

                Its own `role="toolbar"` and therefore its own Tab stop: the deck is one stop and
                the mode switch is another, and folding these two into either would put a plan fact
                in the middle of the sequence for a command surface. `ChromePortal` moves the DOM
                node and leaves the React tree alone, so `ctx` reaches it unchanged.

                The previous comment here argued `icon` against `icon-sm` for the pencil (ADR-0118
                M4: not a dense-list row, so it reaches 44 px under a coarse pointer). That is still
                the rule and is now the registry's: `ToolbarButton` and `ToolbarPopover` size
                through `toolbarControlVariants`, which reads `--control-h`. */}
                    <Toolbar
                      items={rows.identity}
                      context={ctx}
                      label="Plan details"
                      // The group is named for what it holds. The default, "Plan actions", would sit
                      // beside the deck's "Plan" group and the "Plan view" switch, and an accessible
                      // name that is a substring of two others is a locator trap (the e2e suites
                      // match by name).
                      groupLabels={{ object: 'About this plan' }}
                      // The header's toolbars wear the quieter glyph with the deck (toolbar-grid M3, D-5);
                      // the selection bar and the diagram-corner cluster do not.
                      quietIcons
                      className="shrink-0"
                    />
                  </div>
                </div>
              </ChromePortal>

              {/* **The plan's modes and pen — section 2, the middle of the header row.**
          Nothing publishes a band width any more, so there is no wrapper to omit
          (`docs/TECH_DEBT.md` #193). */}
              <ChromePortal name="mode">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  {/* **The mode cluster is back on the identity line, beside the pen** (workspace
                redesign, 2026-08-24) — where ADR-0091 D1 argued a mode belongs in the first place:
                a mode is not a command, it sets how every command behaves, which is exactly the
                pen's relationship to the deck.

                Graphite M5 had banished it to the vertical rail, and the reason it gave was
                sound at the time: on the horizontal band it was 400 px, a quarter of the room at
                1646, and squeezing it risked demoting an armed mode into the `⋯` — the ADR-0064
                dead end. **Both halves of that objection are now void.** The deck wraps instead of
                competing for this row's width, and there is no ladder and no `⋯` left to demote
                into. The constraint that moved these controls has been deleted, so they come back.

                Still a registry `Toolbar` rather than four hand-rolled buttons: arm/disarm, Escape
                precedence, announcement and pen gating are all the registry's, and hand-rolling is
                how one control gets a rule and its neighbour does not. `shrink-0` because the
                identity block beside it carries `flex-1` and is the one that should give way — it
                is text with a `title`, so shrinking truncates a name a reader can still reach.

                **The `shrink-0` that stood on both of these divs is gone** (ADR-0118 M3): it made
                the cluster `max-content` and unshrinkable, so at 390 px it laid out past the right
                edge of the viewport with `Gantt` and `Stop editing` beyond it — painted, focusable,
                and unclickable. They now wrap. The ADR-0112 ordering is unaffected, because the
                identity slot beside this one carries `min-w-0` and therefore gives way first and
                completely; see `chrome-slot.tsx`. */}
                  {/* **The `MODE` caption is gone** (ADR-0119, ux gate). It was one `aria-hidden`
                    word spanning what are now two hairline-separated switches, so it asserted the
                    single umbrella this change exists to remove — and ADR-0119's first draft cited
                    it as *evidence the visual half was carried*, which is the opposite of what it
                    did. Deleting it costs no information (it was `aria-hidden`, so no AT user ever
                    received it), removes the false statement, and BUYS width on a width-critical
                    row. ADR-0090 M2-T6 set the precedent by deleting this surface's other
                    row-purpose captions. */}
                  <div className="flex items-center gap-2">
                    <Toolbar
                      items={rows.mode}
                      context={ctx}
                      // **"Plan view", down from "Plan mode and view"** (one-planning-surface
                      // M-F-T5). ADR-0119's ux gate established the rule: a compound name is wrong for
                      // a group and right for a **container of two groups** — `Plan mode` wrapping a
                      // group named `Plan view` had an AT user hearing the container deny its own
                      // child. The scheduling-mode segment is gone, so this container now holds one
                      // group, and keeping the compound name would reintroduce that contradiction
                      // from the other end: a container promising a mode that is not in it.
                      label="Plan view"
                      authoringEnabled={model.canEditSchedule && !lateOverlayActive}
                      // One named sub-group now — see the map's docblock. ADR-0119's precondition is
                      // all-or-nothing rather than plural, and it records the one-segment case
                      // explicitly, so the partition still holds with `view-mode` alone.
                      //
                      // **`groupLabels` is defence in depth, not decoration** (accessibility gate).
                      // The partition is all-or-nothing, so an item arriving without a `segment` makes
                      // the whole group fall back to one region named from here. Omitting this left
                      // that fallback rendering `Display` — the deck's `lens` group name, i.e. exactly
                      // the collision `Toolbar.tsx:44-46` records a UX review rejecting once already.
                      // It costs nothing while the structural gate holds and only matters the one day
                      // it does not.
                      groupLabels={{ lens: 'Plan view' }}
                      segmentLabels={PLAN_MODE_SEGMENT_LABELS}
                      quietIcons
                    />
                  </div>
                  {/* **The pen's VERB left this row for the command deck** (console epic M5): it is
                    the control that unlocks the eleven authoring commands, and it sat three
                    sections away from them. Its badge, its `role="status"` sentence and its seven
                    hand-off actions render in the plan's foot row instead — the product owner's
                    answer to CQ-4, measured at M0-T4 as costing that row nothing at 1646.

                    The cluster is portalled from here rather than rendered by the foot, because
                    `usePenLockView` is called ONCE (below) and its result feeds both this and the
                    deck's control. The hook holds local state, so a second call would let the two
                    halves disagree about the same lock. */}
                  <PenStatusHost>
                    <PenStatusCluster
                      penLock={penLock}
                      only={HANDOFF_ACTIONS}
                      portalSentence={false}
                    />
                  </PenStatusHost>
                </div>
              </ChromePortal>

              {/*
            **The plan identity line** — breadcrumb, status, project finish, Edit plan, pen status —
            folded into the band **above** the commands it governs (ADR-0090 M4-T2). Measured gain:
            the 53 px row plus the 8 px that separated it from the workspace pane, against a 533 px
            canvas at 1080 — **~61 px, +11 %**. That is deliberately not the figure `design.md` §2.1
            implies (it puts 199 px above the canvas against a measured 257, and 717 px of canvas
            against a measured 533); see `docs/specs/workspace-layout/m4-vertical-stack.md`.

            **A `<div>`, not the `<header>` it used to be.** Inside `<main>` a `<header>` carries no
            landmark role; in the band it is outside `main`, where it would become a **second
            `banner`** beside the app header row's. Two banners is a worse outcome than the element
            name is worth, and nothing depended on the tag — the accessible name of this screen is
            the `sr-only <h1>` above, which is why that stayed behind.

            **No new focus-return code, which is the point rather than an omission.** The
            pre-approval review flagged that this file has shipped a `rootRef`-scoped
            `querySelector` twice (`:164-169`, `:330-338`), each time silently finding nothing
            because `ChromePortal` moves the node out of the workspace root's subtree, and required
            any new restore to be `document`-scoped. There is none to write: the only focusable
            control here is Edit plan, and the dialog it opens restores focus through its own
            `restoreFocusRef`, which holds an element reference and never queries the DOM at all.
          */}
              {/* `py-1`, not the `py-2` this row carried as a standalone header. Inside the band it sits
              directly above two rows that are `py-1` around a `min-h-9` control, and a third rhythm
              in one surface reads as three surfaces. Measured: 53 → 45 px, the same height as Row 1.
              `px-4` stays: the rows indent by their `w-16` caption gutter, which this line has no
              equivalent of, so matching their `px-2` would leave the breadcrumb hanging left of
              everything below it. */}
              {/* **The command deck** (workspace redesign, 2026-08-24) — `Deck`, not `Toolbar`, and the
              difference is the whole point rather than a styling choice.

              `Toolbar` answers "too many commands" by measuring its container and demoting the
              lowest-priority items into a `⋯`. Four epics (ADR-0090/0091/0092/0094) tuned that
              mechanism, and the product owner's verdict was that the overflow "is not what we
              agreed to — we need all commands visible when we can". Reading the OLD Flask app
              settled it: its toolbar wrapped over five labelled group cards and had no overflow
              because a row allowed to become two rows cannot run out of width. The entire ladder
              was a consequence of insisting this surface stay one row tall.

              So `Deck` wraps, groups into four foldable captioned cards, and has no `⋯` at all.
              `alignEndGroup` goes with the ladder — a trailing edge is a property of a single row,
              and there is no longer one to have an edge. `className="flex-1"` goes too: the deck
              fills the band by wrapping into it rather than by being told to grow, and a flex child
              that grows is exactly how a row ends up measuring its own leftover width, which is the
              defect class this replaces. */}
              {/* `py-1` since the console epic's M6-T2 — the captions left this deck, so the
                wrapper's own inset is the last of the band's height that is not a control.
                `activity-bottom-panel.tsx` follows it by the rule written in that file: its inset
                COPIES this one rather than judging its own, so the two cannot part company. */}
              <div className="band-max-lg:px-0 px-2 py-1">
                <Deck
                  items={rows.strip}
                  context={ctx}
                  label="Plan commands"
                  authoringEnabled={model.canEditSchedule && !lateOverlayActive}
                />
              </div>
            </WorkspaceScaleBand>
          </ChromePortal>

          {/* Export/print failures surface here as a dismissable `role="alert"` banner (UX review B2) — the
          toolbar commands only announce (sr-only), so this is the sighted-user error surface. Renders
          nothing until an export/print fails; `null` when the flag is off. */}
          {/* **The "Diagram viewport" cluster** (toolbar-redesign M4) — portalled into the slot the canvas
            publishes at its bottom-right, so the context stays derived once, here. The slot exists
            only while the diagram is mounted: in the Gantt it is `null` and the cluster is absent
            rather than shaded (CQ-1, owner decision), which is also what hands focus on
            (`DiagramViewportCluster`). */}
          {viewportSlot
            ? createPortal(
                <DiagramViewportCluster items={rows.canvas} context={ctx} />,
                viewportSlot,
              )
            : null}

          {/* A change refused because the tab had been away while its hold lapsed (ADR-0220 D8, E4): the
          pen took itself back, the change did not apply, and nothing was re-sent. Same banner as a refused
          export, at `info` (polite) because it reports something after the fact; it is the only thing that
          announces it. */}
          {model.pen.awayWrite ? (
            <div className="px-4 pt-2">
              <EditConflictBanner
                message={lockCopy.awayWrite}
                severity="info"
                onDismiss={() => {
                  // Focus first: the Dismiss button is about to leave, and focus would fall to <body>
                  // (WCAG 2.4.3), which also disables the workspace's keyboard accelerators.
                  focusPlanSurface();
                  model.pen.dismissAwayWrite();
                }}
              />
            </div>
          ) : null}

          {ctx.exportError ? (
            <div className="px-4 pt-2">
              <EditConflictBanner message={ctx.exportError} onDismiss={ctx.dismissExportError} />
            </div>
          ) : null}

          {/* A lossy-but-successful interchange export (ADR-0050 M4d) surfaces here as a dismissable INFO
          banner with an opt-in "Download report" button — the export already downloaded; the report is
          offered on click (not auto-fired, which the browser's multi-download guard can silently block). */}
          {ctx.exportNotice ? (
            <div className="px-4 pt-2">
              <EditConflictBanner
                message={ctx.exportNotice.message}
                severity="info"
                action={{ label: 'Download report', onClick: ctx.exportNotice.downloadReport }}
                onDismiss={ctx.dismissExportNotice}
              />
            </div>
          ) : null}

          {/*
        The keyboard-shortcuts sheet, mounted ONCE for the whole workspace (`docs/TECH_DEBT.md`
        #137). It used to live inside `TsldPanel`, so in the Gantt the `?` binding and the account
        menu set `showHelp` and nothing rendered — a lit-but-inert control in the view that had
        just gained six bindings and no other place documenting them. The state was always shared
        (`use-tsld-canvas-ui-state`); only the render was trapped one level down.

        `view` selects which set it shows. The two views share key NAMES and not meanings — Enter
        opens the logic editor on the canvas and commits a cell edit in the grid — so one merged
        list would qualify half its rows into unreadability.
      */}
          <PlanShortcutsHelp
            open={canvasUi.showHelp}
            onClose={() => canvasUi.setShowHelp(false)}
            editingEnabled={model.canEditSchedule}
            view={ctx.planView}
          />

          {/* Programme scheduling (ADR-0045) — renders nothing unless the plan has live cross-plan
          links, so the slim toolbar layout is unchanged for an ordinary plan. */}
          <div className="px-4 pt-2">
            <ProgrammeScheduleSection
              orgSlug={model.orgSlug}
              planId={model.planId}
              canRecalc={model.canRecalc}
            />
          </div>

          {/* Why the (otherwise-enabled) editing tools are greyed out while the Late-start overlay is on. */}
          {lateOverlayActive && model.canEditSchedule ? (
            <div className="px-4 pt-2">
              <p
                role="status"
                className="text-muted-foreground border-border rounded-md border border-dashed px-3 py-1.5 text-sm"
              >
                The Late-start overlay is on — editing is paused. Turn off{' '}
                <span className="font-medium">Late-start overlay</span> to edit.
              </p>
            </div>
          ) : null}

          {/* The canvas dock (workspace-chrome M3) wraps the diagram AND the activities row, because
          the strips are produced by the first and land in the second. Provider here rather than at
          the shell, so the shell stays plan-unaware (ADR-0029). */}
          <CanvasDockProvider>
            {/* **No inset** (workspace visual polish, 2026-08-28): the `px-3 pb-3` that floated the
            stage as a card on the gradient is removed with the card itself — the fully-flush
            steer. The workspace body IS the window's inner wall now, deliberately. */}
            <div
              ref={bodyRef}
              data-testid="workspace-body"
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
              {/* A vertical stack at EVERY width (ADR-0181) — the canvas row (canvas beside any open right
              dock) above the full-width activities foot. **A dock pushes the CANVAS only**
              (workspace visual polish item 8, 2026-08-28): the docks used to be full-height siblings
              of this whole stack, so opening one narrowed the foot row too — and a narrowed foot is
              exactly the wrap ADR-0114/0115 measured at 36–76 px of lost diagram. The product owner
              asked "when the right popout is open should it just push the canvas rather than the
              bottom toolbar?", and the geometry now says yes by construction: the docks are siblings
              of the stage inside the canvas row, and the foot spans the full width beneath both.
              Measured at 1646 (M0 → after): the Health dock's bottom edge moves from the window
              (888) to the foot's top (845), and with the dock open the foot spans its full 1369 px
              instead of narrowing to 944. (The M0 table's 1345 was the pre-full-bleed width — M1
              removed the 12 px frame before this landed.) */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
                <div
                  ref={canvasRowRef}
                  // Hidden by the swap, never unmounted: no `aria-hidden`, no `inert` (display:none
                  // already removes it from the tree), and the canvas keeps its viewport.
                  hidden={swapped}
                  onFocus={trackFocusIn}
                  onBlur={trackFocusOut}
                  className={cn('min-h-0 flex-1 overflow-hidden', swapped ? undefined : 'flex')}
                >
                  {/* Full-height chromeless canvas — the toolbar hosts its controls; the floating Legend
                panel (when open) is overlaid via the `relative` container. */}
                  {/* The stage was a CARD from the 2026-08-24 redesign to the 2026-08-28 polish
                  pass; it is FULLY FLUSH now on the product owner's explicit steer — no radius,
                  no hairline, no shadow, the diagram runs to the surfaces around it. */}
                  {/* **No padding: the canvas fills its section** (workspace-chrome M1). The inset read as a
                  card floating in a pane rather than as the surface the workspace exists to show, and
                  it cost 8 px of height and 32 px of width for nothing. Separation from the band
                  above is the band's own `border-b`; from the dock beside it, the dock's. */}
                  {/* **`inert` while a dock has taken the row** (retire-single-pane AC-2.4): the stage is
                  then a sliver beside a dock that fills the body, and a focusable diagram nobody can
                  see is a focus-visibility failure of its own. Laid out, not `display: none`, so the
                  canvas keeps its viewport; the legend and the resource strip ride inside it.

                  **Also while the row is too short to show a bar** (the collapsed panel on a body that
                  holds the foot row and not the ruler above it). It is the STAGE that goes inert and not
                  the row: the row also holds the four right docks, and an inert dock cannot take focus
                  on mount or be closed from the keyboard. */}
                  <div
                    ref={ganttFrameRef}
                    inert={dockSqueezed || canvasRowTooShort}
                    className="relative flex min-h-0 min-w-0 flex-1 flex-col gap-2 overflow-hidden"
                  >
                    {/* The list failed while swimlanes are on, and this says so with a retry (the lens row
                    carries the sentence too). The region is mounted empty in both views so the
                    sentence is announced when it arrives. On the diagram it fires on the failure
                    alone: the diagram is drawn without the division. In the Gantt it fires only when
                    the Swimlane column is actually gone (`tableSwimlanes` is null while the list is
                    missing), so a failure that leaves a column on screen does not claim it is hidden
                    (#549). */}
                    <SwimlanesFailedRegion
                      failed={
                        swimlanesAreShown &&
                        swimlaneScene.failed &&
                        (ctx.planView !== 'gantt' || tableSwimlanes === null)
                      }
                      onRetry={swimlaneScene.refetch}
                      restoreFocus={focusPlanSurface}
                      message={ctx.planView === 'gantt' ? GANTT_SWIMLANES_FAILED_NOTE : undefined}
                    />
                    {surface}
                    {legendPanel}
                    {resourceStripPanel}
                  </div>

                  {/* Docked notes panel (entry-route win 1) — a resizable RIGHT column that pushes the
                canvas, never overlays; toggled by Comments. Its vertical splitter sets the width. */}
                  {/* Each dock's resizer is withheld when `dockBounds` says it means nothing: a squeezed dock
                  is pinned to the whole row, and one whose minimum already fills the body has no range
                  (retire-single-pane AC-2.2). `max-w-full` on the dock is the visual bound on the first
                  paint, before the observer has reported a width. */}
                  {floatPathsDockActive ? (
                    <>
                      {floatPathsBounds.resizable ? (
                        <PanelResizer
                          orientation="vertical"
                          size={floatPathsBounds.width}
                          min={floatPathsBounds.min}
                          max={floatPathsBounds.max}
                          label="Resize float paths panel"
                          sizeLabel="Float paths panel width"
                          onReset={floatPathsPrefs.resetSize}
                          onResize={onFloatPathsResize}
                          pointerToSize={rightDockPointerToSize}
                          reverseKeys
                          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
                        />
                      ) : null}
                      {/* **The right docks are `panel` surfaces, not `bg-card` boxes** (workspace
                    visual polish item 7, 2026-08-28). The Project Explorer on the other side of
                    the stage is `<Surface tone="panel">`; these three were `bg-card` on the page
                    scope — two mechanisms for one near-white, the exact split-pair class
                    ADR-0097 names, and the product owner saw it as "does the grey/white need
                    standardising between the project explorer and the right panels?". One scope
                    now serves both edges: every token inside the docks rebinds to the panel
                    family with no component change, and `border-border` draws the seam in the
                    panel's own vocabulary. */}
                      <PanelSurface
                        border="start"
                        data-right-dock="floatPaths"
                        style={{ width: floatPathsBounds.width }}
                        className="max-w-full shrink-0"
                      >
                        {floatPathsDockContent}
                      </PanelSurface>
                    </>
                  ) : null}

                  {healthDockActive ? (
                    <>
                      {healthBounds.resizable ? (
                        <PanelResizer
                          orientation="vertical"
                          size={healthBounds.width}
                          min={healthBounds.min}
                          max={healthBounds.max}
                          label="Resize health check panel"
                          sizeLabel="Health check panel width"
                          onReset={healthPrefs.resetSize}
                          onResize={onHealthResize}
                          pointerToSize={rightDockPointerToSize}
                          reverseKeys
                          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
                        />
                      ) : null}
                      {/* `panel` scope — see the Float paths dock above (item 7). */}
                      <PanelSurface
                        border="start"
                        data-right-dock="health"
                        style={{ width: healthBounds.width }}
                        className="max-w-full shrink-0"
                      >
                        {healthDockContent}
                      </PanelSurface>
                    </>
                  ) : null}

                  {revisionsDockActive ? (
                    <>
                      {revisionBounds.resizable ? (
                        <PanelResizer
                          orientation="vertical"
                          size={revisionBounds.width}
                          min={revisionBounds.min}
                          max={revisionBounds.max}
                          label="Resize revision comparison panel"
                          sizeLabel="Revision comparison panel width"
                          onReset={revisionPrefs.resetSize}
                          onResize={onRevisionResize}
                          pointerToSize={rightDockPointerToSize}
                          reverseKeys
                          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
                        />
                      ) : null}
                      {/* `panel` scope — see the Float paths dock above (item 7). */}
                      <PanelSurface
                        border="start"
                        data-right-dock="revisions"
                        style={{ width: revisionBounds.width }}
                        className="max-w-full shrink-0"
                      >
                        {revisionsDockContent}
                      </PanelSurface>
                    </>
                  ) : null}

                  {notesDockActive ? (
                    <>
                      {notesBounds.resizable ? (
                        <PanelResizer
                          orientation="vertical"
                          size={notesBounds.width}
                          min={notesBounds.min}
                          max={notesBounds.max}
                          label="Resize notes panel"
                          sizeLabel="Notes panel width"
                          onReset={notesPanel.resetSize}
                          onResize={onNotesResize}
                          pointerToSize={rightDockPointerToSize}
                          // End-anchored (right dock): pointer-drag LEFT grows it, so invert the arrow keys to
                          // match (Left = grow, Right = shrink) — otherwise keyboard contradicts the pointer.
                          reverseKeys
                          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
                        />
                      ) : null}
                      {/* `panel` scope — see the Float paths dock above (item 7). */}
                      <PanelSurface
                        border="start"
                        data-right-dock="notes"
                        style={{ width: notesBounds.width }}
                        className="max-w-full shrink-0"
                      >
                        {notesDockContent}
                      </PanelSurface>
                    </>
                  ) : null}
                </div>

                {/* The full-width foot: below the canvas row, outside any dock's column — see the
                branch comment above (item 8). */}
                {collapsed ? (
                  <ActivityPanelCollapsedBar
                    onExpand={expandPanel}
                    focusExpandOnMount={interacted}
                  />
                ) : (
                  <>
                    {/* Withheld while swapped: the panel owns the body, so there is no edge to drag.
                    `contents` keeps the wrapper out of the flex layout; it is only here to hear
                    the focus the unmount would strand. */}
                    {swapped ? null : (
                      <div className="contents" onFocus={trackFocusIn} onBlur={trackFocusOut}>
                        <PanelResizer
                          orientation="horizontal"
                          size={panelHeight}
                          min={PANEL_MIN_OPEN}
                          max={effectiveMax}
                          label="Resize activities panel"
                          sizeLabel="Activities panel height"
                          onReset={panel.resetSize}
                          onResize={onResize}
                          pointerToSize={pointerToSize}
                          className="bg-border/60 hover:bg-border focus-visible:bg-ring"
                        />
                      </div>
                    )}
                    {/* The same box in both states, re-styled and never re-mounted, so the plan's
                    facts and dock outlets (inside the panel's foot row) mount exactly once. */}
                    <div
                      ref={panelBoxRef}
                      style={swapped ? undefined : { height: panelHeight }}
                      className={cn('min-h-0', swapped ? 'flex-1' : 'shrink-0')}
                    >
                      <ActivityBottomPanel
                        model={activityPanelModel}
                        onCollapse={collapse}
                        focusCollapseOnMount={interacted}
                        diagramHidden={swapped}
                        hiddenView={ctx.planView === 'gantt' ? 'gantt' : 'diagram'}
                        toolDisarmed={toolPutAway}
                        collapseRef={collapseButtonRef}
                        swimlanes={tableSwimlanes}
                        onOpenCodes={codesDialog.request}
                        codeColumns={tableCodes.columns}
                        codeColumnsChoice={tableCodes.choice}
                        {...(codeBulk ? { codeBulk } : {})}
                      />
                    </div>
                  </>
                )}
              </div>
            </div>
          </CanvasDockProvider>

          {/* Plan-chrome dialogs the toolbar overflow opens (shared with the ADR-0030 header menu). */}
          <PlanChromeDialogs
            dialog={dialog}
            onClose={() => setDialog(null)}
            model={model}
            plan={plan}
          />

          {/* Edit-plan form + logic editor (shared with the ADR-0030 layout). */}
          <PlanDialogs model={model} plan={plan} />

          {/* **The status bar** (Graphite M7). Portalled into the shell's row 3 for the same reason the
          command band and the mode cluster are portalled: the facts belong to the plan, the row
          belongs to the shell, and ADR-0029 says the shell must not learn the difference. */}
          <ChromePortal name="status">
            <PlanStatusBar
              activityCount={scheduleSummary.data?.activityCount}
              criticalCount={scheduleSummary.data?.criticalCount}
              dataDate={scheduleSummary.data?.dataDate}
              projectFinish={scheduleSummary.data?.projectFinish}
              baselineSlip={baselineSlipDays(model.variance)}
              scheduleState={scheduleState}
              onRecalculate={() => ctx.recalculate()}
              pending={scheduleSummary.isPending}
            />
          </ChromePortal>

          {/* Activity edit/delete dialogs the floating selection bar opens (ADR-0031). */}
          <ActivityCrudDialogs model={model} swimlaneAssignment={swimlaneAssignment} />
          {codesDialog.wanted ? (
            <Suspense fallback={null}>
              <CodesDialog
                open={codesDialog.open}
                onClose={codesDialog.close}
                orgSlug={model.orgSlug}
                planId={model.planId}
                activities={model.activities.data}
                gate={codesGate}
                swimlaneSourceTypeId={
                  plan.swimlaneSource === 'ACTIVITY_CODE' ? plan.swimlaneCodeTypeId : null
                }
                record={model.recordCodeEdit}
              />
            </Suspense>
          ) : null}
          {swimlaneDialogsWanted ? (
            <Suspense fallback={null}>
              <SwimlaneDialogs {...swimlaneManagement.dialogs} />
            </Suspense>
          ) : null}

          {/* Make milestone… (ADR-0162 decision 4), mounted once for every surface that opens it —
            the canvas bar, the Gantt row menu and the activities table. A fresh `key` per target,
            so a pick or an error never carries over from a previous opening. */}
          {model.makeMilestoneActivity ? (
            <MakeMilestoneDialog
              // Mounted while closed, so closing runs `close()` and the native restore returns focus
              // to the activity (the model's docblock). A fresh key per OPENING, not per target.
              key={`${model.makeMilestoneActivity.id}:${String(model.makeMilestoneOpening)}`}
              open={model.makeMilestoneOpen}
              onClose={model.closeMakeMilestone}
              activityName={model.makeMilestoneActivity.name}
              reportedDate={
                model.makeMilestoneActivity.visualEffectiveStart ??
                model.makeMilestoneActivity.earlyStart
              }
              defaultType={defaultMilestoneType(
                model.makeMilestoneActivity.id,
                model.dependencies.data ?? [],
              )}
              carriesProjectFinish={
                scheduleSummary.data?.projectFinish != null &&
                (model.makeMilestoneActivity.visualEffectiveFinish ??
                  model.makeMilestoneActivity.earlyFinish) === scheduleSummary.data.projectFinish
              }
              onConfirm={model.confirmMakeMilestone}
            />
          ) : null}

          {/* The progress editor (toolbar Report-progress + the entry-route selection-bar Report-progress)
          now lives in the shared `PlanDialogs`, so it's mounted once for whichever canvas layout is
          active and both entry points open the same dialog. */}
        </div>
      </CodeSwimlaneLanePlannerProvider>
    </PlanFactsProvider>
  );
}
