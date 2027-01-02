import type { ActivitySummary, BaselineVarianceRow, DependencySummary } from '@repo/types';
import { useVirtualizer } from '@tanstack/react-virtual';
import {
  ChevronDown,
  ChevronRight,
  ListChevronsDownUp,
  ListChevronsUpDown,
  TriangleAlert,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { barLabelMode, constraintBadge } from '../layout/bar-annotations';
import {
  barGeometry,
  baselineGeometry,
  chartAnchor,
  chartWidth,
  daysOffRuns,
  spanGeometry,
} from '../layout/bar-geometry';
import { columnRules } from '../layout/column-rules';
import {
  DEFAULT_COLUMN_WIDTHS,
  ACTIONS_COLUMN_WIDTH,
  VARIANCE_COLUMN_WIDTH,
  chartGuard,
  codeColumnWidth,
  ganttColumnWidth,
  ganttFixedWidth,
  isResizableKey,
  shownColumns,
  pinnedExtraWidth,
  type ColumnWidths,
  type ResizableColumnKey,
} from '../layout/column-widths';
import {
  columnsMoved,
  dateAtChartX,
  finishEdgePlacement,
  landedSpan,
  previewBarSpan,
  startDayAtChartX,
  startEdgePlacement,
} from '../layout/drag-day';
import { ganttPxPerDay, PRESET_GANTT_SCALE, type GanttScale } from '../layout/gantt-scale';
import { varianceText, type GanttColumn } from '../layout/grid-columns';
import {
  ganttLinkPaths,
  predecessorNamesBySuccessor,
  predecessorSummary,
} from '../layout/link-paths';
import {
  DEFAULT_GANTT_SORT,
  UNASSIGNED_ROW_ID,
  buildRows,
  rowDisclosure,
  rowId,
  rowsDateSpan,
  type GanttActivityRow,
  type GanttBucketRow,
  type GanttRow,
  type GanttSort,
  type GanttSortKey,
} from '../layout/row-model';
import {
  NUDGE_DAYS,
  barEdgeGate,
  barMoveGate,
  moveAnnouncement,
  resizeAnnouncement,
  startEdgeAnnouncement,
  type GanttBarDrag,
} from '../model/bar-drag';
import {
  GANTT_EDITABLE_COLUMNS,
  isCellOpen,
  openCell,
  type GanttCellKey,
  type GanttGridEditing,
} from '../model/cell-edit';
import {
  DEFAULT_HIDDEN_COLUMNS,
  MAX_COLLAPSED_IN_URL,
  type GanttColumnKey,
} from '../model/gantt-view-state';
import { indentTarget, isRefusal, outdentTarget } from '../model/structure-edit';
import { swimlaneCellGate, swimlaneCellLabel, type GanttSwimlanes } from '../model/swimlane-cell';
import { TOUCH_ARM_HINT, takeTouchHint, touchSelectionNote } from '../model/touch-note';
import { useBarPointerDrag, type DragScrollRegion } from '../model/use-bar-pointer-drag';
import type { GanttColumnWidthsBundle } from '../model/use-gantt-column-widths';
import { useGanttGridPrefs, type GanttGridPrefs } from '../model/use-gantt-grid-prefs';
import type { GanttViewStateBundle } from '../model/use-gantt-view-state';

import { GanttCell } from './GanttCell';
import { GanttColumnEdge } from './GanttColumnEdge';
import { GanttGridlines } from './GanttGridlines';
import { GanttLinkOverlay } from './GanttLinkOverlay';
import type { GanttRowStructureActions } from './GanttRowMenu';
import { GanttRowMenu, type GanttRowMenuHandle } from './GanttRowMenu';
import { GanttRuler, RULER_HEIGHT } from './GanttRuler';
import { GanttSwimlaneCell } from './GanttSwimlaneCell';
import { GanttZoomControls } from './GanttZoomControls';

import { CodeColumnsNotice } from '@/components/layout/code-columns-notice';
import { pointInLayout, workspaceScaleOf } from '@/components/layout/workspace/workspace-scale';
import { Button } from '@/components/ui/button';
import {
  FORCED_ARMED_OUTLINE,
  FORCED_BAND_IN_OUTLINED_BAR,
  FORCED_BAND_IN_SOLID_BAR,
  FORCED_EDGED_SOLID_BAR,
  FORCED_HEAVY_EDGE_BAR,
  FORCED_OUTLINED_BAR,
  FORCED_SELECTED_EDGE,
  FORCED_SOLID_MARK,
} from '@/components/ui/forced-colors';
import { LoadingShape, Skeleton } from '@/components/ui/page';
import { PanelResizer } from '@/components/ui/panel-resizer';
import { Surface } from '@/components/ui/surface';
import { useTooltip } from '@/components/ui/tooltip';
import { OFF_FLOAT_PATH_LABEL } from '@/features/float-paths';
import type { SelectionBarContext } from '@/features/plan-actions/selection-actions';
import { joinConflictReasons, matchingConflictFlags } from '@/features/tsld/render/conflicts';
import type { ZoomLevel } from '@/features/tsld/render/render-model';
import { addCalendarDays, daysBetween } from '@/features/tsld/render/working-time';
import { wbsGroupAccessibleName } from '@/features/wbs';
import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { codeCellText, NO_CODE_COLUMNS, type CodeColumn } from '@/lib/code-columns';
import { formatCalendarDate } from '@/lib/format-date';
import { finishMilestoneDayShift } from '@/lib/milestone-day';
import { cn } from '@/lib/utils';

/**
 * Row height in pixels. Fixed, so the virtualizer needs no measurement pass.
 *
 * **28, down from 32 (ADR-0097, CQ-B): ONE row rhythm rather than two that drift.** The Gantt and
 * the tables were on different heights for no reason anybody recorded, which is the shape this
 * epic exists to remove — a value that looks decided and was only ever defaulted.
 *
 * It duplicates `--row-h` rather than reading it, and that is deliberate: the virtualizer needs a
 * NUMBER before layout, and reading a custom property means a `getComputedStyle` call on the
 * critical path of a view whose whole design is "no measurement pass" (ADR-0059). The duplication
 * is the cost; `row-rhythm.structural.test.ts` is what stops it becoming a drift.
 */
export const GANTT_ROW_HEIGHT = 28;

/**
 * The scale used before the bar region has been measured, and whenever measurement is
 * unavailable. Not a design constant — the real scale is derived from the container width via
 * ADR-0056's {@link pxPerDayForPreset}, per ADR-0059 §2 ("the time axis is shared, not
 * reimplemented"). A second date-to-pixel scale is how two views drift about where a Monday is.
 */
const FALLBACK_PX_PER_DAY = 6;

/**
 * The narrowest bar that offers a start handle: two 8 px handles (ADR-0170 D5). Below it the two
 * would overlap each other and the body's grab area, so narrow bars are byte-for-byte what they were
 * and the typed `Start` cell is the route.
 */
const START_HANDLE_MIN_BAR_PX = 16;

const GRIP_MARKS = [0, 1, 2] as const;

/** Half the milestone diamond's width, point to point. */
const MILESTONE_HALF_PX = 8;

/** Room the dates beside a dragged bar need. */
const DRAG_NOTE_ROOM_PX = 210;

/** How long a date asked for with Go to date stays marked. */
const MARKED_DATE_MS = 6000;

/**
 * Where a row's menu opens when the keyboard asks for it: the row's left edge (clamped on screen),
 * at its bottom — the same place the `⋯` anchors, so the two routes do not disagree about it.
 */
function rowMenuAnchor(row: HTMLElement): { x: number; y: number } {
  const box = row.getBoundingClientRect();
  return { x: Math.max(box.left, 0), y: box.bottom };
}

/**
 * An edge handle's own classes, **without `touch-none`**: that is added only while the bar is
 * selected (ADR-0177 D2). It used to be unconditional, so a finger landing on the end of ANY bar
 * resized it instead of scrolling — measured live in 11 of 12 runs (M0 P2b).
 */
const EDGE_HANDLE_CLASS = 'absolute top-1/2 h-3.5 w-2 -translate-y-1/2 cursor-ew-resize';

/** Frames roughly a year — the range a stakeholder reading a programme usually wants first. */
const DEFAULT_ZOOM: ZoomLevel = 'month';

/**
 * The anchor used when nothing is scheduled yet.
 *
 * Never visible: with no dates every `barGeometry` call returns null, so no bar is positioned
 * against it. It exists so the grid can render on an uncalculated plan without the chart having to
 * invent a date and present it as fact — a fixed constant rather than `today`, so two renders a day
 * apart produce identical output and nothing in a test depends on the clock.
 */
const UNSCHEDULED_ANCHOR = '1970-01-01';

/**
 * The hidden set a panel with no `viewState` uses — `predecessors` only, i.e. exactly the six
 * columns that shipped in ADR-0059. A module constant so it is one allocation rather than a new
 * Set per render, which would re-identify the `COLUMNS` memo on every pass.
 */
const DEFAULT_HIDDEN_SET: ReadonlySet<GanttColumnKey> = new Set(DEFAULT_HIDDEN_COLUMNS);

/**
 * How a row not on the selected float path recedes (audit F4).
 *
 * A **token**, not an opacity number. The canvas dims a painted bar to `DIMMED_ALPHA = 0.3`, and
 * copying that figure onto DOM text would drop a row's contrast below 4.5:1 — the row's dates and
 * name are still content, not decoration. `text-muted-foreground` is a value already validated
 * against every surface (ADR-0055), so the row reads as receded and stays readable. The meaning
 * itself is carried by {@link OFF_FLOAT_PATH_LABEL} in words, never by this.
 */
const OFF_FLOAT_PATH_ROW_CLASS = 'text-muted-foreground';

/** The warning beside the name of a bar that breaks a rule. The row's own description says which. */
const CONFLICT_MARK = (
  <TriangleAlert
    aria-hidden="true"
    data-gantt-conflict
    className="text-warning-text mr-1 inline size-3 align-[-1px]"
  />
);

/**
 * **The disclosure slot: a 24 × 24 box, drawn on every row of the Activity column** (ADR-0177
 * D4). `size-6` is WCAG 2.2 §2.5.8's 24 px floor, not a rhythm choice: the arrow was a bare 12 px
 * icon, and the row it sits in is itself a target, so no spacing exception applied. The icon stays
 * 12 px and the row stays 28 — the BOX grew, not the glyph. A leaf and a bucket row draw the same
 * empty box so the names line up whatever their kind.
 */
/** Every column heading, sortable or not, so the header reads as one row. */
const HEADING_CLASS = 'text-foreground text-xs font-semibold';

/** A bar's or milestone's name beside it. */
const BAR_LABEL_CLASS =
  'text-foreground pointer-events-none absolute top-1/2 -translate-y-1/2 px-0.5 text-xs leading-tight whitespace-nowrap';

const DISCLOSURE_SLOT_CLASS =
  'inline-flex size-6 in-data-[workspace-scaled]:size-8 shrink-0 items-center justify-center align-middle';

/** Indent per WBS level, ahead of the slot, in the Activity column. */
const NAME_INDENT_PX = 14;

/**
 * **The table half gives way to a long-press after a finger or stylus** (`docs/TECH_DEBT.md` #464).
 *
 * What is under the finger decides whether a hold reaches the row's `contextmenu`: selectable
 * content makes it a selection gesture and the browser's own menu wins. Putting the class on the
 * words alone fixed a hold on the words (device check 12a) and not a hold on blank space in a cell
 * (12b, 2026-10-07 — the gridcell div and the `sr-only` spans were still selectable), so it sits on
 * the whole sticky table-half container of a row instead. `data-last-input` is written once, at the
 * grid root, by the scroll surface's `pointerdown` capture — keyed on the input event rather than
 * `pointer-coarse:`, because the Surface reports `pointer: fine` with the cover attached
 * (ADR-0118 D7). It is a DOM attribute rather than state so a press does not re-render every
 * virtualised row. A row with an open cell leaves the class off the container altogether, so an
 * open cell's `<input>` is never inside an element carrying it.
 */
const SELECT_NONE_AFTER_TOUCH = 'group-data-[last-input=touch]/grid:select-none';

export interface GanttPanelProps {
  activities: readonly ActivitySummary[];
  /**
   * Active-baseline variance rows, keyed by activity id (ADR-0025). When present the chart draws a
   * ghost bar beneath each live bar and the grid gains a variance column — the comparison ADR-0025
   * deferred "until a Gantt exists".
   *
   * Absent (no baseline captured, or the flag/lens is off) ⇒ no ghost, no column, and the chart is
   * byte-for-byte what it was. Reuses the variance rows the activities table already fetches — this
   * adds no query.
   */
  varianceByActivityId?: ReadonlyMap<string, BaselineVarianceRow> | undefined;
  /**
   * The shared zoom preset (ADR-0056). Passed from the workspace so ONE control drives both
   * projections — a Gantt with its own private zoom would disagree with the diagram about how
   * much schedule a screen holds.
   */
  zoomLevel?: ZoomLevel;
  /** Fitted to the plan, or stepped from the preset. Absent, the chart is at the preset. */
  scale?: GanttScale | undefined;
  /** The corner's zoom buttons. Absent, there are none. */
  zoom?: { stepZoom: (factor: number) => void; fit: () => void } | undefined;
  /**
   * Which persisted dates draw each bar (ADR-0033) — the same value, from the same resolver, that
   * the canvas receives. Absent ⇒ `early`, which is what this panel did unconditionally until
   * 2026-08-17 and is still correct for every EARLY-mode plan (`docs/TECH_DEBT.md` #135).
   */
  barDateSource?: BarDateSource;
  /** The plan's data date, marked on the ruler and down the chart. Absent, nothing is marked. */
  dataDateIso?: string | null | undefined;
  /**
   * The activity's own working-hours factor (ADR-0068), for the Duration column.
   *
   * A **resolver from the host**, not a calendar list: this panel has never known what a calendar
   * is, and giving it one to run `.find()` per row would make a display component a consumer of the
   * calendar query. ADR-0089 D2b makes host-resolution the rule for a cross-scope fact, and
   * `host-parity.structural.test.ts` is what stops one host supplying it and the other not — which
   * is how the Gantt came to read `earlyStart` unconditionally in the first place.
   *
   * Absent, or returning undefined, ⇒ the read-out degrades to whole working days (ADR-0070).
   */
  hoursPerDayFor?: (activity: ActivitySummary) => number | undefined;
  /**
   * In-grid editing (M2). **Absent ⇒ the read-only grid renders byte-for-byte**, which is what
   * keeps every pre-existing test of this panel meaningful through the change rather than merely
   * passing, and what lets the print surface share `GANTT_COLUMNS` without ever growing an editing
   * path.
   */
  editing?: GanttGridEditing | undefined;
  /**
   * The plan's swimlanes, for the Swimlane column (swimlanes M4-T2). **Absent ⇒ the column is not
   * offered** and the grid is exactly what it was; present, the column shows each activity's swimlane
   * and, with `editing`, lets a planner move one (hand-made) or reads the WBS rule (shut with its reason).
   */
  swimlanes?: GanttSwimlanes | null | undefined;
  /**
   * Bar movement (M3). Absent ⇒ no gesture and no keyboard binding, which is the read-only chart
   * exactly as it was — the same parity contract `editing` carries.
   */
  drag?: GanttBarDrag | undefined;
  /**
   * The plan's dependencies, for the logic overlay (M4). Absent ⇒ no arrows and no textual
   * equivalent — the read-only chart exactly as it was, the same parity contract the other two
   * bundles carry.
   */
  dependencies?: readonly DependencySummary[] | undefined;
  /**
   * Build the row menu's context for one activity, or null when there is nothing to offer.
   *
   * A **function from the host**, not a prebuilt context: the menu is per row and the context
   * carries that row's callbacks, so a single object would either be wrong for every row but one or
   * force the panel to assemble one — which is the assembly `buildSelectionBarContext` exists to
   * keep in a single place (it is the same builder the dock uses, by construction).
   */
  rowMenuContextFor?: (activity: ActivitySummary) => SelectionBarContext | null;
  /**
   * The structure WRITE, and whether the reader may make it (M5-T4).
   *
   * The panel resolves *where* a row goes, because Indent reads the DISPLAY order and this
   * component is the only thing that knows it — sort and the collapse set are resolved here. The
   * host supplies the mutation and the permission, which are equally its own.
   */
  rowStructure?:
    | {
        canEditSchedule: boolean;
        penRefusal: string | null;
        onReparent: (activity: ActivitySummary, parentId: string | null) => void;
        /**
         * Open the create dialog with this parent pre-set (M5-T5). Optional: a host that does not
         * supply it gets no "Insert activity below" item at all, rather than a shaded one whose
         * reason is that nobody wired it.
         */
        onInsert?: ((activity: ActivitySummary) => void) | undefined;
      }
    | undefined;
  /**
   * Draw EVERY link in the window, not only the selected row's. Default off (the product owner's
   * Q1 answer): logic on a dense programme is a thicket, and the selection path answers "why is
   * this bar here?" without it.
   */
  showAllLinks?: boolean;
  /**
   * Sort, hidden columns and the collapse set, made to stick in the URL (M5-T6).
   *
   * Absent, the panel keeps its own state and is byte-for-byte the chart that shipped in M5 — which
   * is what the print surface and every suite mounting this component outside a router rely on.
   */
  viewState?: GanttViewStateBundle | undefined;
  /**
   * The planner's column widths (ADR-0173), held by the host so the `View ▾` fields and this grid
   * read one value. Absent ⇒ every column is its default width, which is the grid that shipped.
   */
  columnWidths?: GanttColumnWidthsBundle | undefined;
  /**
   * The grid pane's remembered size, **owned by the host** for the same reason: the `Table width`
   * field and the `Grid width` divider must show one number. Absent ⇒ the panel keeps its own
   * instance, which is what the print surface and every suite mounting this component bare rely on.
   */
  gridPrefs?: GanttGridPrefs | undefined;
  /**
   * The code columns drawn after the standard ones (P6 activity codes, M3-T2), in type order, already
   * resolved to names by the host. **Read-only here**: a code is written from the editor, the table or
   * the diagram, never in a cell. They share one remembered width (`codes`). The host holds the array
   * stable until a shown type, its name or its values change; absent ⇒ none, which is the grid that
   * shipped.
   */
  codeColumns?: readonly CodeColumn[] | undefined;
  /** True while the first page is loading. */
  loading?: boolean;
  /** Set when the activities query failed; renders the error state with a retry. */
  error?: { message: string; retry: () => void } | undefined;
  /** Called when a row is chosen, so selection stays shared with the TSLD. */
  onSelectActivity?: (activity: ActivitySummary) => void;
  selectedActivityId?: string | undefined;
  /**
   * The activities on the selected **float path** (audit F4). Rows not in the set are visually
   * de-emphasised and carry a text marker; rows in it are unchanged.
   *
   * The set is the SAME one the canvas receives, derived once by the plan workspace — so the two
   * views cannot disagree about which activities are on the path (the ADR-0063 `wbs-band-source`
   * rule), and that identity is a test rather than a convention.
   *
   * De-emphasis is **visual only**. Never `visibility: hidden`, never the native `disabled`
   * attribute: a de-emphasised row keeps its tab stop, its `aria-rowindex` and its activation (the
   * ADR-0063 M6 / ADR-0060 M6 findings). Absent or empty ⇒ every row is unchanged.
   */
  emphasisIds?: ReadonlySet<string> | undefined;
  /**
   * Scroll this activity's row into view **without moving focus** (audit F4 — the panel's chain
   * rows). Focus stays where the planner put it; yanking it out of the panel mid-chain is the
   * defect this deliberately avoids.
   *
   * Resolved to an index HERE rather than by the caller, because `sort` and `collapsed` are this
   * component's own state and the caller cannot know the row order. A target inside a collapsed
   * summary is expanded to first — silently doing nothing is the lit-but-inert shape.
   */
  bringIntoViewActivityId?: string | undefined;
  /**
   * Called after the row named by {@link bringIntoViewActivityId} has been scrolled to, so a host
   * whose request is an EVENT (an undo's reveal) can withdraw it. Without it the id stays a standing
   * source and this component's effect keeps re-running on every collapse and re-sort — re-expanding
   * an ancestor the planner just collapsed.
   */
  onBroughtIntoView?: (() => void) | undefined;
  /** What the rows left out of `emphasisIds` are, in words: off a float path, or not what was searched for. */
  dimmedLabel?: string | undefined;
  /** The search match the reader is on, which its row says. */
  currentMatchId?: string | undefined;
  /** Today, when its line is on. */
  todayIso?: string | null | undefined;
  /** Whether the data date's line, and the shading of days nobody works, are on. Both are by default. */
  showDataDate?: boolean;
  showDaysOff?: boolean;
  /** Go to a date from the toolbar. */
  controlRef?: React.Ref<GanttPanelHandle> | undefined;
  /** The Link tool, armed: a row pressed is an end of the link and not the selection. */
  linking?: { pickedId: string | null; onPick: (activity: ActivitySummary) => void } | undefined;
  /** Rows just added, each under the row it was added from. */
  addedBelow?: ReadonlyMap<string, string> | undefined;
  /** The empty plan's first step, where the reader may add one; otherwise why they may not. */
  addFirst?: { run: () => void } | { refusal: string } | undefined;
}

/** What the toolbar may ask of the chart. */
export interface GanttPanelHandle {
  /** Bring a date into view and mark it. False when it is outside the dates the chart covers. */
  goToDate: (iso: string) => boolean;
}

/**
 * The Gantt view (ADR-0059): a pinned identity/date grid beside a time-scaled bar chart, rows and
 * bars in lockstep.
 *
 * **The lockstep is structural, not synchronised.** Grid and bars live in ONE scroll container;
 * the grid column is `position: sticky; left: 0` and the ruler `top: 0`. There is no scroll
 * listener, no second scroller and no rAF loop keeping two panes aligned — which is exactly the
 * class of defect (visible desync on momentum scroll) that a two-scroller design invites and that
 * no test catches reliably.
 *
 * Rows are virtualized (`@tanstack/react-virtual`, the ADR-0059 rationale and the pattern the
 * Project Explorer already uses), so the live node count is bounded by the viewport whether the
 * plan holds 200 activities or 20,000.
 *
 * **A working surface since ADR-0095**, and it said "read-only by design … no mutation, no pen
 * interaction" until ADR-0177 corrected it: bars move and resize (`drag`), cells edit (`editing`)
 * and rows reparent (`rowStructure`), each behind a host-supplied bundle the print surface and the
 * guest view do not pass. What stays true is the last clause: **no path into the CPM engine** —
 * every write here is the host's, and recalculation is the server's.
 */
export function GanttPanel(props: GanttPanelProps): React.ReactElement {
  // The host's instance when it supplies one, the panel's own only when mounted bare — a hook cannot
  // be called conditionally, so the two are two components rather than one with a branch inside.
  // Two instances over one key would not sync (each holds its own state), which is why the host's
  // is used whole and never alongside a second.
  return props.gridPrefs === undefined ? (
    <BareGanttPanel {...props} />
  ) : (
    <GanttPanelBody {...props} gridPrefs={props.gridPrefs} />
  );
}

const NO_WIDTHS: ColumnWidths = {};

function BareGanttPanel(props: GanttPanelProps): React.ReactElement {
  const { viewState, columnWidths, varianceByActivityId, codeColumns = NO_CODE_COLUMNS } = props;
  const hiddenColumns = viewState?.hiddenColumns ?? DEFAULT_HIDDEN_SET;
  const columns = useMemo(
    () => shownColumns(hiddenColumns, props.swimlanes != null),
    [hiddenColumns, props.swimlanes],
  );
  const gridPrefs = useGanttGridPrefs({
    columns,
    widths: columnWidths?.widths ?? NO_WIDTHS,
    extraPinnedWidth: pinnedExtraWidth(
      varianceByActivityId !== undefined && varianceByActivityId.size > 0,
      props.rowMenuContextFor !== undefined,
    ),
    codeColumnCount: codeColumns.length,
  });
  return <GanttPanelBody {...props} gridPrefs={gridPrefs} />;
}

function GanttPanelBody({
  activities,
  varianceByActivityId,
  zoomLevel = DEFAULT_ZOOM,
  scale = PRESET_GANTT_SCALE,
  zoom,
  barDateSource,
  dataDateIso,
  hoursPerDayFor,
  editing,
  swimlanes,
  drag,
  dependencies,
  rowMenuContextFor,
  showAllLinks = false,
  loading = false,
  error,
  onSelectActivity,
  selectedActivityId,
  emphasisIds,
  bringIntoViewActivityId,
  onBroughtIntoView,
  viewState,
  rowStructure,
  columnWidths,
  gridPrefs,
  codeColumns = NO_CODE_COLUMNS,
  dimmedLabel = OFF_FLOAT_PATH_LABEL,
  currentMatchId,
  todayIso = null,
  showDataDate = true,
  showDaysOff = true,
  controlRef,
  linking,
  addedBelow,
  addFirst,
}: GanttPanelProps & { gridPrefs: GanttGridPrefs }): React.ReactElement {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rowRefs = useRef(new Map<string, HTMLDivElement>());
  const menuHandles = useRef(new Map<string, GanttRowMenuHandle>());
  // Each editable cell's "show your reason" function, keyed `activityId:cellKey`. F2 on a row whose
  // cells are all shut cannot ask a cell directly — focus is on the row — so it asks through this.
  const cellShows = useRef(new Map<string, () => void>());
  const registerCellShow = useCallback((cellId: string, show: (() => void) | null): void => {
    if (show) cellShows.current.set(cellId, show);
    else cellShows.current.delete(cellId);
  }, []);
  // Each Swimlane cell's `open`, keyed `activityId:swimlane`: the cell owns its open state, so
  // Shift+F2 on a row asks it through this (the same shape as `cellShows`).
  const cellOpens = useRef(new Map<string, () => void>());
  const registerCellOpen = useCallback((cellId: string, open: (() => void) | null): void => {
    if (open) cellOpens.current.set(cellId, open);
    else cellOpens.current.delete(cellId);
  }, []);
  const pendingFocus = useRef(false);

  // Sort and the collapse set are the panel's own state UNLESS a host supplies `viewState` — the
  // bundle idiom this epic already uses for `editing`, `drag` and `dependencies`. Absent, the panel
  // behaves byte-for-byte as it did before M5-T6, which is what keeps the print surface and every
  // suite that mounts this component outside a router untouched (`useUrlFilterState`'s own docblock
  // names props as the answer for exactly that case).
  const [ownSort, setOwnSort] = useState<GanttSort>(DEFAULT_GANTT_SORT);
  const [ownCollapsed, setOwnCollapsed] = useState<ReadonlySet<string>>(() => new Set());
  const sort = viewState?.sort ?? ownSort;
  const collapsed = viewState?.collapsed ?? ownCollapsed;
  const setSort = viewState?.onSortChange ?? setOwnSort;
  const setCollapsed = viewState?.onCollapsedChange ?? setOwnCollapsed;

  /**
   * The columns this render draws, and their total width.
   *
   * Without a bundle the hidden set is the DEFAULT one, which hides `predecessors` and nothing
   * else — i.e. exactly the six columns that shipped in ADR-0059. That is the parity contract, and
   * it is a derivation rather than a branch: there is no "columns feature off" path to keep in step.
   */
  const hiddenColumns = viewState?.hiddenColumns ?? DEFAULT_HIDDEN_SET;
  const COLUMNS = useMemo(
    () => shownColumns(hiddenColumns, swimlanes != null),
    [hiddenColumns, swimlanes],
  );
  const widths = columnWidths?.widths ?? NO_WIDTHS;
  const [focusedId, setFocusedId] = useState<string | undefined>(undefined);

  // The line a finger or stylus is shown when it selects a bar (ADR-0177 D2): the refusal reason, or
  // the first-session hint. Panel state rather than the row's because it renders OUTSIDE the
  // scroller — a status line inside it would scroll away, and one above the rows would move them
  // under the finger that just tapped.
  const [touchNote, setTouchNote] = useState<{ id: string; text: string } | null>(null);
  const onTouchSelect = useCallback(
    (activity: ActivitySummary | null, hasDraggableBar = true) => {
      if (activity === null || drag === undefined) {
        setTouchNote(null);
        return;
      }
      const gate = barMoveGate(activity, drag);
      // A diamond carries no pointer handler (ADR-0095), and an uncalculated row has no bar: "drag
      // to move" would be a promise nothing keeps. A refusal's reason is still true of either.
      const text = touchSelectionNote(gate, takeTouchHint, hasDraggableBar);
      setTouchNote(text === null ? null : { id: activity.id, text });
    },
    [drag],
  );
  // The hint teaches the gesture, so it goes once the finger starts using one: the first press
  // after it, or the menu opening. A refusal's reason stays — it is still true.
  const dismissTouchHint = useCallback(
    () => setTouchNote((note) => (note?.text === TOUCH_ARM_HINT ? null : note)),
    [],
  );
  const shownTouchNote =
    touchNote !== null && touchNote.id === selectedActivityId ? touchNote.text : null;

  const showVariance = varianceByActivityId !== undefined && varianceByActivityId.size > 0;
  /**
   * What the pinned block needs — the floor a resizable pane may not go below.
   *
   * **`Start vs baseline` is part of it**, and leaving it out was a live defect until 2026-09-01: that
   * column renders inside the pinned block with its own width but is not a `GanttColumn`, so
   * `name` absorbed against a floor 72 px short and the block summed to `pane + 72` at EVERY
   * width, not merely at the floor. Measured in a browser: `Start vs baseline` spanned 817–889 with the
   * chart starting at 817 — ADR-0095's Float incident, reproduced by a column added afterwards.
   */
  const FIXED_WIDTH = useMemo(
    () =>
      ganttFixedWidth(
        COLUMNS,
        widths,
        pinnedExtraWidth(showVariance, rowMenuContextFor !== undefined),
        codeColumns.length,
      ),
    [COLUMNS, widths, showVariance, rowMenuContextFor, codeColumns.length],
  );
  /**
   * **The grid pane's width, draggable** (ADR-0099 D6, Graphite M8) — an instance the HOST owns
   * (`useGanttGridPrefs`) so the `View ▾` Table width field and this divider show one number.
   *
   * **`gridWidth` is routed as ONE value through all fourteen sites** — the header cell, every
   * activity row, every WBS bucket row, the chart's left offset and the content width. That matters
   * more than it sounds: ADR-0095 found `GRID_WIDTH` as a literal disagreeing with its own columns,
   * which painted the Float column 80 px on top of the chart. A resizable width has the same
   * failure mode and a wider blast radius, and the reason it cannot recur here is that there is
   * nowhere else for the number to come from.
   *
   * **The planner's width wins over a column change.** A width somebody placed is stored and then
   * stands: widening or hiding a column afterwards does not move a divider the planner placed —
   * Activity gives up the room instead. A pane nobody placed is not stored, and reads the seed of the
   * columns the view opened with (this said it seeded "on first use" and stored it, which is why a
   * hidden column's room went to Activity and never to the timeline). Its floor and ceiling are the host's
   * `min`/`max`, derived from the same `column-widths.ts` arithmetic as `FIXED_WIDTH` above.
   */
  const gridWidth = gridPrefs.size;

  // The bar region's own width, measured so the zoom preset can frame its target range in the
  // space actually available (`pxPerDayForPreset` is width-dependent by design — ADR-0056).
  //
  // **It reads the pane as rendered (`gridWidth`) and no other column's width** (ADR-0173 D5, #437):
  // the pane is set by the Grid width divider and by Activity's edge, and either moves the chart's
  // left edge, so the preset frames what remains. Another column's drag only redistributes room
  // inside the pane and must never rescale the bars; hiding a column leaves it alone for the same
  // reason. The pane already carries the row-menu column and the end gutter (#494).
  //
  // Only the scroller's width is state: the subtraction happens in render, so the framing never
  // lags the pane by a frame. It is live during a drag (PanelResizer exposes no drag-end signal).
  //
  // **The scroller is state as well as a ref**, because it is not there on the first render: a plan opened
  // straight into the Gantt is still loading, and an effect that ran once measured nothing. The chart then
  // stayed at the fallback scale, and every zoom button did nothing until the window was resized.
  const [scrollerWidth, setScrollerWidth] = useState(0);
  const [scrollerElement, setScrollerElement] = useState<HTMLDivElement | null>(null);
  const attachScroller = useCallback((element: HTMLDivElement | null): void => {
    scrollRef.current = element;
    setScrollerElement(element);
  }, []);
  useEffect(() => {
    const element = scrollerElement;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const measure = (): void => setScrollerWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [scrollerElement]);
  const barRegionWidth = Math.max(0, scrollerWidth - gridWidth);

  /**
   * **One width per column, resolved against the pane** — used by the header, the activity rows and
   * the WBS bucket rows alike.
   *
   * `name` takes whatever the pane has beyond the fixed columns, floored at
   * `NAME_COLUMN_MIN_WIDTH`. That is what makes the splitter mean something in both
   * directions: wider gives the activity name more room rather than adding blank space, narrower
   * takes it back rather than pushing the columns over the chart.
   *
   * Three call sites read it and none computes its own, which is the property ADR-0095's `Float`
   * incident argues for: that defect was a width literal disagreeing with its own columns.
   */
  const codeWidth = codeColumnWidth(widths);
  const resolveColumnWidth = useCallback(
    (column: GanttColumn): number => ganttColumnWidth(column, widths, gridWidth, FIXED_WIDTH),
    [widths, gridWidth, FIXED_WIDTH],
  );

  // The chart guard (ADR-0173 §2.5): published for the host's `setWidth` to apply, because only this
  // component knows whether a baseline column is showing, what the pane is, and how wide the
  // scroller is. Applied at typing time only — nothing is shrunk automatically afterwards.
  const registerGuard = columnWidths?.registerGuard;
  // Read through a ref so the guard registers once, not on every drag frame (each frame changes
  // `widths` or `gridWidth`); the effect below keeps the ref current after every commit.
  const hasRowMenus = rowMenuContextFor !== undefined;
  const codeCount = codeColumns.length;
  const guardInputs = useRef({ COLUMNS, widths, showVariance, hasRowMenus, gridWidth, codeCount });
  useEffect(() => {
    guardInputs.current = { COLUMNS, widths, showVariance, hasRowMenus, gridWidth, codeCount };
  }, [COLUMNS, widths, showVariance, hasRowMenus, gridWidth, codeCount]);
  useEffect(() => {
    if (registerGuard === undefined) return undefined;
    return registerGuard((key: ResizableColumnKey, candidate: number): number => {
      const current = guardInputs.current;
      const others = current.COLUMNS.filter((c) => c.key !== key);
      return chartGuard(candidate, {
        fixedWithoutColumn: ganttFixedWidth(
          others,
          current.widths,
          pinnedExtraWidth(current.showVariance, current.hasRowMenus),
          // The shared code width is one key: resizing it leaves the code columns out of "the rest", the
          // way resizing any other column leaves that column out.
          key === 'codes' ? 0 : current.codeCount,
        ),
        pane: current.gridWidth,
        scrollerWidth: scrollRef.current?.clientWidth ?? Number.POSITIVE_INFINITY,
      });
    });
  }, [registerGuard]);

  // The header edges (ADR-0173 M2). A resizable column's edge changes that column's width and
  // Activity gives up the difference; **Activity's own edge is the table width** — the value the
  // `Grid width` separator sets — because Activity has no width of its own. Only the pointer's
  // frames pass through `setTransient`, so a drag stores once, on release.
  const dragColumnEdge = (key: GanttColumn['key'] | 'codes', width: number): void => {
    if (isResizableKey(key)) columnWidths?.setTransient(key, width);
    else if (key === 'name') gridPrefs.setSize(width);
  };
  const resetColumnEdge = (key: GanttColumn['key'] | 'codes'): void => {
    if (isResizableKey(key)) columnWidths?.setWidth(key, DEFAULT_COLUMN_WIDTHS[key]);
    else if (key === 'name') gridPrefs.resetSize();
  };

  // The row menu occupies a COLUMN, and every index after it shifts. `role="row"` may contain only
  // cells (`gridcell`/`columnheader`/`rowheader`), so M5-T3's trigger sitting as a direct child of
  // the row was an `aria-required-children` violation — axe rates it critical, and it fired once
  // per rendered row. Derived at panel level rather than per row so the header, the activity rows
  // and the WBS bucket rows cannot disagree about where the Timeline column starts.
  const actionColumns = rowMenuContextFor === undefined ? 0 : 1;

  const rows = useMemo(
    // The derived Unassigned bucket (WBS improvements M3). `buildRows` additionally requires at
    // least one real summary before it emits the bucket — heading a flat plan "Unassigned" would
    // invent a hierarchy it does not have.
    () =>
      buildRows(activities, sort, collapsed, {
        unassignedBucket: true,
        // The bucket's span follows the drawn dates. `buildRows` had accepted this option since the
        // WBS band shipped and this caller never passed it, so the one row summarising the plan's
        // unfiled work was framed on the early dates in a VISUAL plan while its members' bars sat
        // elsewhere — plumbing that existed and was not connected.
        barDateSource,
        addedBelow,
      }),
    [activities, sort, collapsed, barDateSource, addedBelow],
  );
  const span = useMemo(() => rowsDateSpan(rows, barDateSource), [rows, barDateSource]);
  // One scale for bars, ruler and lines. The fallback stands until the region has been measured.
  const pxPerDay =
    barRegionWidth > 0
      ? ganttPxPerDay(scale, { widthPx: barRegionWidth, preset: zoomLevel, span })
      : FALLBACK_PX_PER_DAY;

  /**
   * The arrows for the rows currently mounted.
   *
   * Keyed by the RENDERED rows rather than by a scroll range, so "is this endpoint on screen?" and
   * "where is it?" come from one lookup — a range comparison could disagree with what the
   * virtualizer actually mounted, and the disagreement would show as an arrow pointing at nothing.
   */
  const rowIndexById = useMemo(() => {
    const map = new Map<string, number>();
    rows.forEach((r, index) => {
      if (r.kind === 'activity') map.set(r.activity.id, index);
    });
    return map;
  }, [rows]);
  // Built once per dependency set, not per row. See `predecessorNamesBySuccessor`.
  const predecessorsById = useMemo(
    () => predecessorNamesBySuccessor(dependencies ?? []),
    [dependencies],
  );
  const linkSet = useMemo(
    () =>
      ganttLinkPaths({
        dependencies: dependencies ?? [],
        rowIndexById,
        showAll: showAllLinks,
        selectedId: selectedActivityId,
      }),
    [dependencies, rowIndexById, showAllLinks, selectedActivityId],
  );
  const anchor = span === null ? null : chartAnchor(span);
  /** The middle of the selected bar, in days from the chart's left: what a change of zoom keeps in view. */
  const selectedMiddle = useMemo(() => {
    const row = rows.find((r) => r.kind === 'activity' && r.activity.id === selectedActivityId);
    if (anchor === null || row === undefined || row.kind !== 'activity') return null;
    const bar = barGeometry(row.activity, anchor, 1, barDateSource);
    return bar === null ? null : bar.x + bar.width / 2;
  }, [rows, selectedActivityId, anchor, barDateSource]);
  // **Zoom about the selected bar, or about the middle of what shows.** Keeping the left edge took the
  // work being looked at off the screen with every press (app review area 5, finding 11).
  const scaledAt = useRef(pxPerDay);
  useLayoutEffect(() => {
    const was = scaledAt.current;
    scaledAt.current = pxPerDay;
    const scroller = scrollRef.current;
    if (scroller === null || was === pxPerDay || was <= 0) return;
    const middle = selectedMiddle ?? (scroller.scrollLeft + barRegionWidth / 2) / was;
    scroller.scrollLeft = Math.max(0, middle * pxPerDay - barRegionWidth / 2);
  }, [pxPerDay, selectedMiddle, barRegionWidth]);

  /** The date Go to date was last asked for. A fitted chart has nowhere to scroll, so it is marked too. */
  const [markedIso, setMarkedIso] = useState<string | null>(null);
  useEffect(() => {
    if (markedIso === null) return undefined;
    const timer = setTimeout(() => setMarkedIso(null), MARKED_DATE_MS);
    return () => clearTimeout(timer);
  }, [markedIso]);
  const chartPx =
    span === null
      ? 0
      : scale.base === 'fit'
        ? // Fitted, the chart fills its region: the room past the last bar is for that bar's name.
          Math.max(chartWidth(span, pxPerDay), barRegionWidth)
        : chartWidth(span, pxPerDay);

  const calendarStart = drag?.plannedStartIso ?? null;
  const calendarDays = drag?.isWorkingDay ?? null;
  const daysOff = useMemo(
    () =>
      showDaysOff && anchor !== null
        ? daysOffRuns({
            anchorIso: anchor,
            plannedStartIso: calendarStart,
            widthPx: chartPx,
            pxPerDay,
            isWorkingDay: calendarDays,
          })
        : [],
    [showDaysOff, anchor, calendarStart, chartPx, pxPerDay, calendarDays],
  );

  /** A date's place on the chart, or null where the chart does not reach it. */
  const chartXOf = (iso: string | null | undefined): number | null => {
    if (iso === null || iso === undefined || anchor === null) return null;
    const x = daysBetween(anchor, iso) * pxPerDay;
    return x >= 0 && x <= chartPx ? x : null;
  };
  useImperativeHandle(controlRef, () => ({
    goToDate: (iso) => {
      const x = chartXOf(iso);
      const scroller = scrollRef.current;
      if (x === null || scroller === null) return false;
      scroller.scrollLeft = Math.max(0, x - barRegionWidth / 2);
      setMarkedIso(iso);
      return true;
    },
  }));

  // `useVirtualizer` returns functions the compiler's analysis cannot prove are safe to memoize, so
  // it skips this WHOLE component's analysis (the `react-hooks/refs`/`set-state-*` diagnostics
  // below do not run here, D3/`docs/TECH_DEBT.md` #353) — the exact hazard the `activitiesRef`
  // effect two paragraphs down exists to guard against by hand. Turning the rule off would let a
  // NEW incompatible call site pass silently; wrapping the call in a local hook would hide the
  // incompatibility from the analysis without making the code any safer, and would become a real
  // stale-UI defect the day `babel-plugin-react-compiler` is wired into the build (not today,
  // per the note two paragraphs down). `incompatible-library` costs nothing EXTRA here — the
  // component was already skipped because of the library — and `reportUnusedDisableDirectives`
  // (ESLint 9's default) flags this directive the day `useVirtualizer` stops needing it.
  // eslint-disable-next-line react-hooks/incompatible-library -- see above
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => GANTT_ROW_HEIGHT,
    overscan: 12,
    initialRect: { width: 960, height: 600 },
  });

  // Focus the row a keyboard move just landed on — never on a background refetch, which would
  // yank focus back into the grid while the user is elsewhere.
  useEffect(() => {
    if (pendingFocus.current && focusedId !== undefined) {
      rowRefs.current.get(focusedId)?.focus();
      pendingFocus.current = false;
    }
  }, [focusedId]);

  const focusRowAt = useCallback(
    (index: number): void => {
      const row = rows[index];
      if (!row) return;
      pendingFocus.current = true;
      setFocusedId(rowId(row));
      virtualizer.scrollToIndex(index, { align: 'auto' });
    },
    [rows, virtualizer],
  );

  // Bring a panel-chosen activity into view. Scroll ONLY — `focusRowAt` above also sets
  // `pendingFocus`, which would pull focus out of the Float paths panel the planner is reading.
  // `virtualizer.scrollToIndex` is the only correct call: `rowRefs` holds RENDERED rows, so
  // `element.scrollIntoView()` on a row outside the window is a silent no-op.
  const emphasisRowIndex = useMemo(
    () =>
      bringIntoViewActivityId === undefined
        ? -1
        : rows.findIndex((row) => rowId(row) === bringIntoViewActivityId),
    [rows, bringIntoViewActivityId],
  );
  // `activities` is read through a LIVE REF, not a dependency.
  //
  // react-query hands a fresh array reference after every recalculation (the same trap
  // `use-plan-workspace-model.ts` records costing a re-render of ~46 toolbar buttons). Listed as a
  // dep, this effect would re-run on every unrelated recalc and re-centre the grid — yanking the
  // planner's scroll position back to the emphasised row after they had deliberately scrolled
  // away, and rebuilding an O(n) map of the whole plan each time. `bringIntoViewActivityId` is not
  // a one-shot token: it is passed for as long as a path is selected, so "re-runs" means "every
  // time anything in the plan changes". Found by the performance gate.
  const activitiesRef = useRef(activities);
  // Synced in an EFFECT, never during render.
  //
  // It was `activitiesRef.current = activities` in the render body, which React forbids, and
  // `pnpm lint` did not catch it. `eslint-plugin-react-hooks` v7 carries the React Compiler's
  // analysis as lint rules — that is where `react-hooks/refs` comes from — but this component also
  // calls `useVirtualizer`, which the same analysis reports as an **incompatible library** and then
  // bails out of the WHOLE component for it (the `Compilation Skipped` finding, now suppressed at
  // the call site with the consequence stated — `docs/TECH_DEBT.md` #353 D3 — rather than printing
  // on every run, which is what it did before that suppression existed). The M6 component gate
  // reproduced that blind spot in an isolated component rather than asserting it. So the rule that
  // caught the identical pattern in `use-gantt-grid-editing.ts` gave no protection here: the same
  // defect, in the same diff, in the one file the tool cannot see.
  //
  // Worth being precise, because the M6 performance gate over-read this in the other direction and
  // reported the compiler as "not running at all": `babel-plugin-react-compiler` is indeed **not**
  // wired into `vite.config.ts`, so nothing is auto-memoized in the shipped bundle — but the
  // analysis does run, in the linter, and it is what refused this write.
  // The idiom is `TsldPanel.tsx:813-816`'s — a deps-free effect.
  const onBroughtIntoViewRef = useRef(onBroughtIntoView);
  useEffect(() => {
    activitiesRef.current = activities;
    onBroughtIntoViewRef.current = onBroughtIntoView;
  });
  useEffect(() => {
    if (bringIntoViewActivityId === undefined) return;
    if (emphasisRowIndex >= 0) {
      virtualizer.scrollToIndex(emphasisRowIndex, { align: 'center' });
      onBroughtIntoViewRef.current?.();
      return;
    }
    // Not in `rows` — its WBS parent is collapsed. Expand every collapsed ancestor rather than
    // doing nothing; the next render resolves the index and this effect scrolls to it.
    const ancestors = new Set<string>();
    const byId = new Map(activitiesRef.current.map((a) => [a.id, a]));
    let cursor = byId.get(bringIntoViewActivityId)?.parentId ?? null;
    while (cursor !== null) {
      ancestors.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
    if (ancestors.size === 0) return;
    // Value, not an updater: a host-supplied `onCollapsedChange` writes the URL and takes the next
    // set, so both paths have to agree on a plain call. The no-op guard is kept and matters more
    // here than it did — writing an unchanged set would push a navigation on every render.
    if ([...ancestors].every((id) => !collapsed.has(id))) return;
    const expanded = new Set(collapsed);
    for (const id of ancestors) expanded.delete(id);
    setCollapsed(expanded);
  }, [bringIntoViewActivityId, emphasisRowIndex, virtualizer, collapsed, setCollapsed]);

  /** Every row that can be closed, and whether they all are. */
  const stageIds = useMemo(() => collapsibleIds(activities), [activities]);
  const allClosed = stageIds.length > 0 && stageIds.every((id) => collapsed.has(id));
  const toggleCollapsed = useCallback(
    (id: string, collapse: boolean): void => {
      const next = new Set(collapsed);
      if (collapse) next.add(id);
      else next.delete(id);
      setCollapsed(next);
    },
    [collapsed, setCollapsed],
  );

  /**
   * Indent / Outdent for one row (M5-T4), resolved against the order the planner is LOOKING at.
   *
   * `ordered` is the flattened row list (buckets dropped), so "the summary above this row" means what it
   * appears to mean. Answering from plan order would file a row under a summary that is elsewhere
   * on screen — correct by some ordering, and wrong by the only one the planner can see.
   */
  const rowStructureFor = useCallback(
    (activity: ActivitySummary): GanttRowStructureActions | undefined => {
      if (rowStructure === undefined) return undefined;
      const ordered = rows.flatMap((r) => (r.kind === 'bucket' ? [] : [r.activity]));
      const indent = indentTarget(ordered, activity.id);
      const outdent = outdentTarget(ordered, activity.id);
      return {
        indent: {
          refusal: isRefusal(indent) ? indent.reason : null,
          run: () => {
            if (!isRefusal(indent)) rowStructure.onReparent(activity, indent.parentId);
          },
        },
        outdent: {
          refusal: isRefusal(outdent) ? outdent.reason : null,
          run: () => {
            if (!isRefusal(outdent)) rowStructure.onReparent(activity, outdent.parentId);
          },
        },
        // Insert files the new activity **beside** the row, i.e. under the row's own parent —
        // not under the row itself. "Below" in a grid means the next line at the same level; a
        // planner who wanted it nested would use Indent, which is one keystroke away and says so.
        ...(rowStructure.onInsert === undefined
          ? {}
          : {
              insert: {
                refusal: null,
                run: () => rowStructure.onInsert?.(activity),
              },
            }),
        canEditSchedule: rowStructure.canEditSchedule,
        penRefusal: rowStructure.penRefusal,
      };
    },
    [rowStructure, rows],
  );

  const onSort = useCallback(
    (key: GanttSortKey): void => {
      // Computed from the CURRENT sort rather than passed as an updater function: a host-supplied
      // `onSortChange` writes the URL and takes a value, not a reducer, so the two paths have to
      // agree on a plain call. The toggle rule is identical either way.
      const next: GanttSort =
        sort.key === key
          ? { key, direction: sort.direction === 'asc' ? 'desc' : 'asc' }
          : { key, direction: 'asc' };
      setSort(next);
    },
    [sort, setSort],
  );

  const focusedIndex = rows.findIndex((r) => rowId(r) === focusedId);
  // The roving tab stop: the focused row, or the first row when nothing has been focused yet, so
  // one Tab always reaches the grid and arrow keys take over from there.
  const tabStopIndex = focusedIndex >= 0 ? focusedIndex : 0;

  /**
   * Move the focused activity's bar by `deltaDays`, or report why it cannot move.
   *
   * Returns whether the key was ours, so the caller only calls `preventDefault` when something
   * actually happened — a swallowed Alt+Arrow that did nothing would take the browser's own
   * behaviour away for no benefit.
   *
   * A refusal is **announced**, never silent. A nudge that does nothing and says nothing is
   * indistinguishable from a dead key, which is the lit-but-inert shape this register keeps
   * recording; and on a chart the bar that did not move may be off-screen anyway.
   */
  const nudgeBar = (row: GanttRow, deltaDays: number): boolean => {
    if (drag === undefined || row.kind !== 'activity') return false;
    const activity = row.activity;
    const gate = barMoveGate(activity, drag);
    if (!gate.movable) {
      if (gate.reason !== null) drag.announce(gate.reason);
      return true;
    }
    const { plannedStartIso } = drag;
    const start = barDatesFor(activity, barDateSource).start;
    if (plannedStartIso === null || start === null) {
      drag.announce('This activity has no scheduled start to move yet.');
      return true;
    }
    // An axis day, as the pointer path sends: a finish milestone's is one after its date (#381).
    const startDay =
      daysBetween(plannedStartIso, start) + finishMilestoneDayShift(activity.type) + deltaDays;
    // The host announces once the write has settled (ADR-0170 D6); only a refusal is said here.
    void drag.moveTo(
      activity.id,
      startDay,
      moveAnnouncement(
        activity.name,
        landedSpan({
          plannedStartIso,
          startIso: addCalendarDays(start, deltaDays),
          durationDays: activity.durationDays,
          isWorkingDay: drag.isWorkingDay,
        }).startIso,
      ),
    );
    return true;
  };

  /**
   * Lengthen or shorten the focused activity by `deltaDays`, or say why it cannot change.
   *
   * The keyboard half of the finish-edge drag. Refuses below one day for the reason the pointer
   * path does: a zero-duration activity IS a milestone, and a keystroke must not be able to change
   * an activity's type.
   */
  const resizeBar = (row: GanttRow, deltaDays: number): boolean => {
    if (drag === undefined || row.kind !== 'activity') return false;
    const activity = row.activity;
    const gate = barEdgeGate(activity, drag, 'finish');
    if (!gate.resizable) {
      if (gate.reason !== null) drag.announce(gate.reason);
      return true;
    }
    const next = Math.max(1, activity.durationDays + deltaDays);
    if (next === activity.durationDays) {
      drag.announce(`${activity.name} is already one day long.`);
      return true;
    }
    void drag.resizeTo(activity.id, next, resizeAnnouncement(activity.name, next));
    return true;
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const index = tabStopIndex;
    const row = rows[index];
    // **`ContextMenu` / `Shift+F10` opens the focused row's menu** — the pattern `HierarchyTree`
    // already ships for the identical shape (a roving-tabindex widget whose per-row `⋯` trigger is
    // deliberately not a tab stop). Without it, Indent, Outdent and Insert — which exist ONLY in
    // that menu, because the docked bar cannot carry them — were reachable by mouse alone (WCAG
    // 2.1.1, Level A).
    //
    // It activates the row's OWN trigger rather than signalling the menu to open itself, so the
    // keyboard and the pointer are one code path by construction and cannot drift about what the
    // menu contains or where it anchors. The selector is the trigger's semantics
    // (`aria-haspopup="menu"`), not a class or a test id, so restyling cannot break it.
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
      const rowElement = rowRefs.current.get(rowId(row!));
      const handle = menuHandles.current.get(rowId(row!));
      // No handle means no menu is rendered for this row (a bucket row, or a host that supplies no
      // `rowMenuContextFor`) — and a handle that opens nothing says the same. Leave the key alone
      // rather than consuming it to show nothing, which reads as a broken control instead of an
      // absent feature.
      //
      // The handle and not the `⋯` trigger's `click()`: the trigger is `tabIndex={-1}`, so closing
      // the menu handed focus to a control the roving tab stop deliberately excludes. Opening
      // through `openAt` names the ROW as where focus returns (ADR-0177 D3).
      if (rowElement && handle?.openAt(rowMenuAnchor(rowElement), rowElement)) {
        event.preventDefault();
      }
      return;
    }
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        focusRowAt(Math.min(index + 1, rows.length - 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        focusRowAt(Math.max(index - 1, 0));
        break;
      case 'Home':
        event.preventDefault();
        focusRowAt(0);
        break;
      case 'End':
        event.preventDefault();
        focusRowAt(rows.length - 1);
        break;
      case 'ArrowRight':
      case 'ArrowLeft': {
        if (!row) break;
        // **Alt+←/→ nudges the bar; the bare keys stay disclosure.**
        //
        // The plan said bare arrows until the accessibility re-review, and they are already bound
        // to treegrid disclosure right here — so the original would have collided with a shipped
        // binding while citing a canvas precedent (`TsldPanel.tsx:1848`) that uses Alt for exactly
        // this. The keyboard equivalent exists at all because a pointer-only capability is a WCAG
        // 2.1.1 failure; matching the canvas verbatim means a planner learns one chord, not two.
        if (event.altKey) {
          if (nudgeBar(row, event.key === 'ArrowRight' ? NUDGE_DAYS : -NUDGE_DAYS)) {
            event.preventDefault();
          }
          break;
        }
        // **Shift+←/→ changes the duration** — ADR-0052's chord, matching the canvas.
        //
        // This was MISSING until the M6 ux gate, while a comment beside the pointer handle claimed
        // it existed and called that handle "an additional affordance rather than the only one".
        // It was the only one: resizing was pointer-only, a WCAG 2.1.1 gap, with the docblock
        // actively telling the next reader it was not. ADR-0076 Class 3 — a decision-bearing claim
        // asserted and never checked — inside an epic that had already fixed two of its own.
        if (event.shiftKey) {
          if (resizeBar(row, event.key === 'ArrowRight' ? NUDGE_DAYS : -NUDGE_DAYS)) {
            event.preventDefault();
          }
          break;
        }
        const disclosure = rowDisclosure(row);
        const wantExpanded = event.key === 'ArrowRight';
        if (disclosure !== null && disclosure.expanded !== wantExpanded) {
          event.preventDefault();
          toggleCollapsed(rowId(row), !wantExpanded);
        }
        break;
      }
      case 'F2': {
        // The APG grid convention for "start editing the focused thing", and the reason cells are
        // `tabIndex={-1}` rather than tab stops: a treegrid navigates by row and enters a cell on
        // demand, so a keyboard planner is not made to tab through six cells per row to reach the
        // seventh row.
        //
        // It opens the FIRST writable editable cell rather than a remembered column. A per-row
        // memory would be the better spreadsheet behaviour and needs a cell cursor to hang it on;
        // this milestone deliberately ships the entry point rather than the cursor, and says so
        // rather than leaving a reader to infer that F2 is arbitrary.
        if (!row || row.kind !== 'activity' || editing === undefined) break;
        const activity = row.activity;
        // **Shift+F2 is the keyboard route to the Swimlane cell** (WCAG 2.1.1). Plain F2 keeps opening
        // the first writable typed cell, and the grid has no cell cursor to say "the third column", so
        // the picker gets its own chord rather than being reachable only by a double-click. Shut, it
        // states its reason the way a refused F2 does.
        if (event.shiftKey) {
          if (!swimlanes || !COLUMNS.some((c) => c.key === 'swimlane')) break;
          event.preventDefault();
          const swimlaneId = `${activity.id}:swimlane`;
          const gate = swimlaneCellGate(swimlanes, editing, activity.id);
          if (gate.writable) {
            cellOpens.current.get(swimlaneId)?.();
          } else if (!event.repeat) {
            cellShows.current.get(swimlaneId)?.();
            if (gate.reason !== null) drag?.announce(gate.reason);
          }
          break;
        }
        let firstRefusal: { cellKey: GanttCellKey; reason: string } | null = null;
        for (const column of COLUMNS) {
          const cellKey = GANTT_EDITABLE_COLUMNS[column.key];
          if (cellKey === undefined) continue;
          const gate = editing.gateFor(cellKey, activity.id);
          if (!gate.writable) {
            if (firstRefusal === null && gate.reason !== null) {
              firstRefusal = { cellKey, reason: gate.reason };
            }
            continue;
          }
          event.preventDefault();
          editing.begin(
            { activityId: activity.id, key: cellKey },
            column.value(activity, barDateSource, hoursPerDayFor?.(activity)),
          );
          return;
        }
        // **Nothing could open, so say why** (ADR-0204 amended, #538): the first shut cell's tip for a
        // sighted reader, and the same sentence once in the polite region for a screen reader, whose
        // F2 used to fall through in silence. The tip is aria-hidden, so nothing is read twice.
        if (firstRefusal !== null) {
          event.preventDefault();
          // A held key repeats: the tip is already up and the reason already said.
          if (event.repeat) break;
          cellShows.current.get(`${activity.id}:${firstRefusal.cellKey}`)?.();
          drag?.announce(firstRefusal.reason);
        }
        break;
      }
      case 'Escape': {
        // Returns from cell mode to row mode. The cell's own handler already stops Escape reaching
        // here while a field is open (ADR-0079's rule — an Escape typed into a field belongs to that
        // field), so this only runs when the planner is on a row; it is the rung below.
        if (editing === undefined || editing.state.status === 'idle') break;
        event.preventDefault();
        editing.cancel();
        focusRowAt(index);
        break;
      }
      default:
        break;
    }
  };

  if (error) {
    return (
      <GanttMessage title="That schedule could not be loaded">
        <p className="text-muted-foreground text-sm">{error.message}</p>
        <Button variant="outline" size="sm" onClick={error.retry} className="mt-3">
          Try again
        </Button>
      </GanttMessage>
    );
  }

  if (loading) {
    return (
      <LoadingShape label="Loading the schedule…" className="grid min-h-0 flex-1">
        <div className="flex flex-col gap-2 p-4">
          {Array.from({ length: 8 }, (_, i) => (
            <Skeleton key={i} className="h-6" />
          ))}
        </div>
      </LoadingShape>
    );
  }

  if (rows.length === 0) {
    return (
      <GanttMessage title="This plan has no activities yet">
        {addFirst === undefined ? null : 'refusal' in addFirst ? (
          <p className="text-muted-foreground text-sm">{addFirst.refusal}</p>
        ) : (
          <>
            <p className="text-muted-foreground text-sm">
              Add the first one here, or draw it in the diagram.
            </p>
            <Button size="sm" onClick={addFirst.run} className="mt-3">
              Add the first activity
            </Button>
          </>
        )}
      </GanttMessage>
    );
  }

  // Rows exist but nothing is scheduled: the plan has never been calculated. No CHART is drawn —
  // that would mean choosing an arbitrary anchor date and presenting it as fact — but the grid
  // renders, and that is a decision rather than an oversight (M2-T4).
  //
  // It used to return the message alone, which made every cell unreachable on precisely the plan a
  // planner is most likely to be typing into: a freshly created one, before the first
  // recalculation. The first draft of the fix made duration read-only there too; the ux re-review
  // corrected it and the correction is the better reasoning — a duration is an INPUT, not a rollup,
  // so it does not depend on a computed schedule the way a date does. `ganttCellGate` reads
  // `hasComputedSchedule` and shuts the two date cells with a reason that names the action
  // ("Recalculate the plan to set dates"); name and duration stay writable.
  //
  // The anchor falls back to the first row's absence rather than being invented: with no dates,
  // `barGeometry` returns null for every activity (`bar-geometry.ts:61`), so nothing is drawn at
  // any anchor and the value can never reach the screen. `chartPx` is already 0 here.
  const notCalculated = span === null || anchor === null;
  const safeAnchor = anchor ?? UNSCHEDULED_ANCHOR;

  const contentWidth = gridWidth + chartPx;

  // Only where the chart reaches: a date outside the plan's own has nowhere to be drawn.
  const dataDateX = showDataDate ? chartXOf(dataDateIso) : null;
  const todayX = chartXOf(todayIso);

  const gridRules = columnRules([
    ...COLUMNS.map(resolveColumnWidth),
    ...codeColumns.map(() => codeWidth),
    ...(actionColumns === 0 ? [] : [ACTIONS_COLUMN_WIDTH]),
    ...(showVariance ? [VARIANCE_COLUMN_WIDTH] : []),
  ]);

  return (
    // **The Gantt joins the diagram's surface scope** (ADR-0097 Landing E, L4-2): one drawing
    // ground, one grid vocabulary, one bar palette, in both views of the same plan. That is
    // ADR-0059's "the time axis is shared, not reimplemented" applied one level up — a `bg-primary`
    // bar here and a `--color-primary` bar on the canvas now resolve to the same value because they
    // are the same concept, rather than by both happening to read `:root`.
    //
    // **It wraps the WHOLE panel, and the design's own words are corrected here.** `design.md` §1.2
    // says "the Gantt's chart AREA takes `tone="canvas"` too" — there is no such element. The chart
    // is a per-row `<div role="gridcell">` at the end of each row (below), so the only things that
    // could be wrapped are ~N of them. Doing that would put a bar inside the scope and the row
    // background it sits on outside it: a pair split across two scopes, which is precisely the
    // defect ADR-0097 §1.5's closure defines and exists to prevent. Wrapping the panel is therefore
    // the correct answer rather than the convenient one, and the split is the trap.
    //
    // Nothing visible moves today beyond the critical bar: 30 of the 31 `--plot-*` members alias
    // the page, and the ground is 1.02:1 from it. What it buys is that every pair the panel can
    // composite is now swept by `token-contrast.test.ts` under the `canvas` scope, which none of
    // them were before.
    // **A positioned wrapper, so the splitter does not scroll with the content** (Graphite M8).
    //
    // The grid column is `position: sticky; left: 0`, so its right edge is always `gridWidth` from
    // the scroller's left edge whatever the horizontal scroll. A divider drawn at that offset
    // therefore has to be measured from the SCROLLER, not from the content — an absolutely
    // positioned sibling outside the scrolling box, never a child of it.
    //
    // It is also outside `role="treegrid"` deliberately: a `row` may contain only cells, and
    // ADR-0095 M5-T3 already paid for putting a non-cell inside one (an `aria-required-children`
    // violation axe rates critical, firing once per rendered row).
    <div className="relative flex min-h-0 flex-1 flex-col">
      <Surface
        tone="canvas"
        ref={attachScroller}
        className="group/grid relative min-h-0 flex-1 overflow-auto"
        data-testid="gantt-scroll"
        // Capture, so it lands before any bar that stops propagation, and before the `mousedown`
        // whose default action would start a selection. `pointerType` only: the compatibility
        // mouse events a touch emits afterwards must not flip it back, and a pen counts as touch.
        onPointerDownCapture={(event) => {
          const { pointerType } = event;
          if (pointerType === 'mouse') event.currentTarget.dataset.lastInput = 'mouse';
          else if (pointerType === 'touch' || pointerType === 'pen') {
            event.currentTarget.dataset.lastInput = 'touch';
          }
        }}
      >
        {/* The explanation stays even though the grid now renders (M2-T4). Dropping it was the first
          version of this change and it was wrong twice over: a reader met a chart column with no
          bars and nothing saying why, and a screen-reader user met it with no cue at all. The grid
          appearing is the fix for "the cells were unreachable"; it is not a reason to stop saying
          the plan has not been calculated. */}
        {/* **The cap says what it withheld.** A silent truncation reads as "that is all the links there
          are", and a reader draws a conclusion from an absence that is an artefact — the defect
          class ADR-0081 (a dark capability), ADR-0059 M6 (an inert control) and ADR-0090 ("no
          silent caps") each record separately. Either the count is visible or there is no cap.
          `role="status"` so it is not sight-only, since the arrows themselves are aria-hidden. */}
        {linkSet.withheld > 0 ? (
          <div
            role="status"
            className="border-border bg-muted text-muted-foreground border-b px-3 py-1 text-xs"
          >
            {linkSet.withheld} more {linkSet.withheld === 1 ? 'link is' : 'links are'} not shown.
          </div>
        ) : null}
        {/* **The collapse cap says what it withheld, for the same reason the link cap does.**
          `serialiseCollapsed` computed this count from the day it shipped, its docblock said it was
          "reported rather than silently truncated", ADR-0095 and `docs/TECH_DEBT.md` #136 both
          recorded it as reported — and NOTHING read it. A planner on a programme with more than 40
          collapsed phases reloaded, watched some re-expand, and was told nothing.
          That is ADR-0081's shape exactly: a capability with no entry point, its unit test passing
          because it drives the pure function the UI never calls. It shipped past the author, the
          pull request, CI and the register row that claimed it — and was caught by the
          reconciliation pass's own step 7, eight lines below a comment reading "Either the count is
          visible or there is no cap." */}
        {viewState !== undefined && viewState.collapsedWithheld > 0 ? (
          <div
            role="status"
            className="border-border bg-muted text-muted-foreground border-b px-3 py-1 text-xs"
          >
            {viewState.collapsedWithheld} collapsed{' '}
            {viewState.collapsedWithheld === 1 ? 'section is' : 'sections are'} not remembered in
            this link — the address can only carry {MAX_COLLAPSED_IN_URL}.
          </div>
        ) : null}
        {/* One sentence for the grid, with Retry (`CodeColumnsNotice`); mounted empty so a failure is announced. */}
        <CodeColumnsNotice
          columns={codeColumns}
          restoreFocus={() =>
            scrollRef.current?.querySelector<HTMLElement>('[role="treegrid"]')?.focus()
          }
        />
        {notCalculated ? (
          <div role="status" className="border-border bg-muted border-b px-3 py-2">
            <p className="text-foreground text-sm font-medium">This plan has not been calculated</p>
            <p className="text-muted-foreground text-sm">
              {rows.length === 1 ? 'The activity has' : `All ${rows.length} activities have`} no
              scheduled dates yet. Recalculate the schedule to see the bar chart. You can still name
              activities and set their durations.
            </p>
          </div>
        ) : null}
        <div
          role="treegrid"
          aria-label="Schedule as a bar chart"
          aria-rowcount={rows.length + 1}
          aria-colcount={COLUMNS.length + codeCount + actionColumns + (showVariance ? 2 : 1)}
          // Rows carry the roving tab stop, so the grid itself is never tabbed to — but an
          // interactive role must still be focusable, so it stays a programmatic focus target.
          tabIndex={-1}
          onKeyDown={onKeyDown}
          style={{ width: contentWidth }}
        >
          <div
            role="row"
            aria-rowindex={1}
            className="bg-background sticky top-0 z-30 flex"
            style={{ height: RULER_HEIGHT }}
          >
            <div
              className="bg-muted border-input sticky left-0 z-10 flex shrink-0 items-end border-r border-b"
              style={{ width: gridWidth, ...gridRules }}
            >
              {COLUMNS.map((column, i) => {
                const active = sort.key === column.key;
                const sortable = column.sortable !== false;
                return (
                  <div
                    key={column.key}
                    role="columnheader"
                    aria-colindex={i + 1}
                    // `aria-sort` only where sorting is offered. On a column that cannot be sorted,
                    // `none` is not "no sort applied" — it announces a sortable column nobody has
                    // sorted yet, which is a promise the header does not keep.
                    {...(sortable
                      ? {
                          'aria-sort': active
                            ? sort.direction === 'asc'
                              ? ('ascending' as const)
                              : ('descending' as const)
                            : ('none' as const),
                        }
                      : {})}
                    className={cn(
                      'relative shrink-0 px-2 pb-1',
                      column.key === 'name' && stageIds.length > 0 && 'flex items-end pr-1',
                    )}
                    style={{ width: resolveColumnWidth(column) }}
                  >
                    {sortable ? (
                      <button
                        type="button"
                        data-gantt-coarse-exempt="sort"
                        onClick={() => onSort(column.key as GanttSortKey)}
                        className={cn(
                          'focus-visible:ring-ring flex w-full items-end rounded-sm focus-visible:ring-2 focus-visible:outline-none',
                          // **`min-h-6` is WCAG 2.2 §2.5.8's 24 px floor, not a rhythm choice**
                          // (`docs/TECH_DEBT.md` #214). These six sort controls were **16 px**
                          // tall — the label's own line box, because the button wrapped nothing
                          // else and the row bottom-aligns them. The row is `RULER_HEIGHT` (34)
                          // with `pb-1`, so 24 fits with headroom and `items-end` keeps the label
                          // painted exactly where it was: this raises the TARGET, not the text.
                          //
                          // Found by the Gantt half of an approved clause that was never built —
                          // the target-size sweep was specified to run "in both plan views" and
                          // ran in one, so the only surface with sortable headers had never been
                          // swept at all.
                          // A scaled workspace lays it out at 32 so it renders at 24 or more (ADR-0222 D3).
                          'min-h-6 in-data-[workspace-scaled]:min-h-8',
                          column.align === 'right' ? 'justify-end text-right' : 'text-left',
                          HEADING_CLASS,
                        )}
                      >
                        {column.label}
                        {active ? (
                          <span aria-hidden="true">{sort.direction === 'asc' ? ' ▲' : ' ▼'}</span>
                        ) : null}
                      </button>
                    ) : (
                      // Plain text, NOT a shaded button: there is nothing here a planner could do if
                      // only they had permission, so a disabled control would be ADR-0082's "omit"
                      // case dressed as its "shade with a reason" case.
                      <span
                        className={cn(
                          'block w-full',
                          HEADING_CLASS,
                          column.align === 'right' ? 'text-right' : 'text-left',
                        )}
                      >
                        {column.label}
                      </span>
                    )}
                    {column.key === 'name' && stageIds.length > 0 ? (
                      <StagesButton
                        allClosed={allClosed}
                        onPress={() => setCollapsed(allClosed ? new Set() : new Set(stageIds))}
                      />
                    ) : null}
                    {columnWidths === undefined ||
                    !(isResizableKey(column.key) || column.key === 'name') ? null : (
                      <GanttColumnEdge
                        startWidth={() =>
                          isResizableKey(column.key) ? resolveColumnWidth(column) : gridWidth
                        }
                        onDrag={(width) => dragColumnEdge(column.key, width)}
                        // The Activity edge writes through gridPrefs.setSize (the Grid width path), so
                        // its commit is a no-op commit.
                        onCommit={columnWidths.commit}
                        onReset={() => resetColumnEdge(column.key)}
                      />
                    )}
                  </div>
                );
              })}
              {codeColumns.map((column, j) => (
                // Plain text, never a sort: code columns are `sortable: false` in v1 (`m3-ui-design.md`
                // §5.2), the Predecessors column's treatment. They share one width, so one edge on each.
                <div
                  key={`code:${column.key}`}
                  role="columnheader"
                  aria-colindex={COLUMNS.length + j + 1}
                  className="relative shrink-0 px-2 pb-1"
                  style={{ width: codeWidth }}
                >
                  <span className={cn('block w-full truncate text-left', HEADING_CLASS)}>
                    {column.label}
                  </span>
                  {columnWidths === undefined ? null : (
                    <GanttColumnEdge
                      startWidth={() => codeWidth}
                      onDrag={(width) => dragColumnEdge('codes', width)}
                      onCommit={columnWidths.commit}
                      onReset={() => resetColumnEdge('codes')}
                    />
                  )}
                </div>
              ))}
              {actionColumns === 0 ? null : (
                // The column has a width (`ACTIONS_COLUMN_WIDTH`) and no visible heading: the name is
                // `sr-only`, so it reaches assistive technology without a label above a lone `⋯`.
                <div
                  role="columnheader"
                  aria-colindex={COLUMNS.length + codeCount + 1}
                  className="shrink-0"
                  style={{ width: ACTIONS_COLUMN_WIDTH }}
                >
                  <span className="sr-only">Actions</span>
                </div>
              )}
              {showVariance ? (
                <div
                  role="columnheader"
                  aria-colindex={COLUMNS.length + codeCount + actionColumns + 1}
                  aria-sort="none"
                  className={cn('shrink-0 px-2 pb-1 text-right leading-tight', HEADING_CLASS)}
                  style={{ width: VARIANCE_COLUMN_WIDTH }}
                >
                  Start vs baseline
                </div>
              ) : null}
            </div>
            <div
              role="columnheader"
              aria-colindex={COLUMNS.length + codeCount + actionColumns + (showVariance ? 2 : 1)}
              aria-sort="none"
              className="bg-muted border-input shrink-0 border-b"
              style={{ width: chartPx }}
            >
              <span className="sr-only">Timeline</span>
              {/* No ruler on an uncalculated plan: a date scale over an empty chart would be the
                invented fact the fallback anchor exists to avoid showing. */}
              {notCalculated ? null : (
                <GanttRuler
                  anchorIso={safeAnchor}
                  widthPx={chartPx}
                  pxPerDay={pxPerDay}
                  dataDateX={dataDateX}
                  todayX={todayX}
                  stickyLeft={gridWidth}
                />
              )}
            </div>
          </div>

          <div style={{ height: virtualizer.getTotalSize(), position: 'relative' }}>
            {notCalculated ? null : (
              <GanttGridlines
                anchorIso={safeAnchor}
                widthPx={chartPx}
                pxPerDay={pxPerDay}
                left={gridWidth}
                dataDateX={dataDateX}
                todayX={todayX}
                markedX={chartXOf(markedIso)}
                daysOff={daysOff}
              />
            )}
            {/* The logic overlay sits ABOVE the rows and takes no pointer events, so an arrow is
              never a hole in the drag surface — without that the resize handle under a passing
              link would silently stop responding on exactly the dense plans where both matter. */}
            <GanttLinkOverlay
              paths={linkSet.paths}
              withheld={linkSet.withheld}
              rowHeight={GANTT_ROW_HEIGHT}
              height={virtualizer.getTotalSize()}
              width={contentWidth}
              chartLeft={gridWidth}
              barBoundsForRow={(index) => {
                const target = rows[index];
                if (target === undefined || target.kind !== 'activity') return null;
                const g = barGeometry(target.activity, safeAnchor, pxPerDay, barDateSource);
                if (g === null) return null;
                // A milestone has no width of its own; its mark does.
                return g.milestone
                  ? { x: g.x - MILESTONE_HALF_PX, width: MILESTONE_HALF_PX * 2 }
                  : { x: g.x, width: g.width };
              }}
            />
            {virtualizer.getVirtualItems().map((item) => {
              const row = rows[item.index];
              if (!row) return null;
              const id = rowId(row);
              const shared = {
                rowIndex: item.index,
                top: item.start,
                anchorIso: safeAnchor,
                chartPx,
                pxPerDay,
                barDateSource,
                hoursPerDayFor,
                editing,
                swimlanes,
                // A press picks an end of the link while linking, so it must not begin a move.
                drag: linking === undefined ? drag : undefined,
                dependencies,
                predecessorsById,
                rowMenuContextFor,
                rowStructureFor,
                actionColumns,
                columns: COLUMNS,
                codeColumns,
                codeWidth,
                gridWidth,
                gridRules,
                scrollRef,
                resolveColumnWidth,
                showVariance,
                isTabStop: item.index === tabStopIndex,
                registerRef: (element: HTMLDivElement | null) => {
                  if (element) rowRefs.current.set(id, element);
                  else rowRefs.current.delete(id);
                },
                onFocusRow: () => setFocusedId(id),
                onToggle: toggleCollapsed,
                // Only when a path is actually selected: an absent/empty set leaves every row's
                // classes and cells exactly as they are, which is the parity contract.
                offFloatPath:
                  emphasisIds !== undefined && emphasisIds.size > 0 && !emphasisIds.has(id),
              };
              return row.kind === 'bucket' ? (
                <GanttBucketRowView key={id} row={row} {...shared} />
              ) : (
                <GanttRowView
                  key={id}
                  row={row}
                  variance={varianceByActivityId?.get(id)}
                  isSelected={id === (linking?.pickedId ?? selectedActivityId)}
                  onSelect={linking?.onPick ?? onSelectActivity}
                  dimmedLabel={dimmedLabel}
                  isMatch={id === currentMatchId}
                  onTouchSelect={onTouchSelect}
                  onTouchEngaged={dismissTouchHint}
                  registerCellShow={registerCellShow}
                  registerCellOpen={registerCellOpen}
                  registerMenu={(handle: GanttRowMenuHandle | null) => {
                    if (handle) menuHandles.current.set(id, handle);
                    else menuHandles.current.delete(id);
                  }}
                  {...shared}
                />
              );
            })}
          </div>
        </div>
      </Surface>
      {/* **Always mounted, and empty until there is something to say.** A live region inserted
          already holding its text is announced unreliably, and one that appears also moves the
          scroller above it. `empty:` collapses the padding and border to nothing, so the node stays
          in the accessibility tree at zero height (ADR-0177 D2). Only where a host supplies the
          `drag` bundle — the read-only chart has nothing to say. */}
      {drag === undefined ? null : (
        <div
          role="status"
          className="border-border bg-muted text-muted-foreground border-t px-3 py-1 text-xs empty:border-t-0 empty:p-0"
        >
          {shownTouchNote}
        </div>
      )}
      {zoom === undefined || notCalculated ? null : (
        <GanttZoomControls {...zoom} fitted={scale.base === 'fit' && scale.factor === 1} />
      )}
      {/* The divider itself. `PanelResizer` is the APG window splitter this app already uses for the
          Explorer rail and the Graphite drawer — `role="separator"`, `aria-valuenow`, arrow-key
          steps, Home/End — so §A15's "not a mouse-only handle" is satisfied by reusing the thing
          that satisfies it rather than by writing a second one. */}
      <div
        // `w-1.5` (6 px) is the sizing scale's own answer for a grab strip; the half-width offset
        // rides in the dynamic style, where the position already lives. The first version wrote
        // `w-[6px] -left-[3px]` and `token-architecture.test.ts` refused both — correctly, since a
        // ratchet that admits an arbitrary value whenever something new arrives is a counter.
        className="absolute inset-y-0 z-30 w-1.5"
        style={{ left: gridWidth - 3 }}
        data-gantt-grid-splitter
      >
        <PanelResizer
          orientation="vertical"
          size={gridWidth}
          min={gridPrefs.min}
          max={gridPrefs.max}
          label="Grid width"
          // The same name the `View ▾` field has, so the two routes to one value read alike.
          sizeLabel="Table width"
          onReset={gridPrefs.resetSize}
          // **The named exception to the 44 px strip** (ADR-0188 D3): this line runs through the last
          // grid column and the chart's first bars, so a finger-sized strip would cover whole 28 px
          // row menus and the Float left and Timeline headers (19 to 25 px each, `m0-measurement.md`
          // §2). `View ▾` › Columns › `Table width` is the typed, finger-sized equivalent.
          coarseStrip="none"
          onResize={gridPrefs.setSize}
          // Measured from the SCROLLER's left edge, because that is what the sticky column's width
          // is measured from — `clientX` alone would be the viewport's and would be wrong by
          // however far the panel sits from the window edge.
          pointerToSize={(event) => {
            const scroller = scrollRef.current;
            return scroller ? pointInLayout(event, scroller).x : gridWidth;
          }}
          className="absolute inset-0"
        />
      </div>
    </div>
  );
}

/**
 * The derived **Unassigned** row (WBS improvements M3). Deliberately a different component from
 * {@link GanttRowView} rather than a branch inside it: the bucket has no activity, so it has no
 * selection, no variance, no progress fill and nothing to open — and a component that took an
 * optional activity would let each of those quietly do nothing while looking wired up.
 *
 * It IS a row of the grid (focusable, counted in `aria-rowindex`, expandable), because a grouping
 * the keyboard cannot reach is a grouping half the users cannot collapse.
 */
function GanttBucketRowView({
  actionColumns,
  columns: COLUMNS,
  codeColumns,
  row,
  rowIndex,
  top,
  anchorIso,
  chartPx,
  pxPerDay,
  gridWidth,
  gridRules,
  resolveColumnWidth,
  showVariance,
  isTabStop,
  registerRef,
  onFocusRow,
  onToggle,
  offFloatPath = false,
}: {
  row: GanttBucketRow;
  rowIndex: number;
  top: number;
  anchorIso: string;
  chartPx: number;
  pxPerDay: number;
  gridWidth: number;
  gridRules: React.CSSProperties;
  /** One width per column, resolved against the pane — see the panel's own docblock. */
  resolveColumnWidth: (column: GanttColumn) => number;
  showVariance: boolean;
  actionColumns: number;
  /** The columns THIS render draws — hideable since M5-T1, so never a module constant. */
  columns: readonly GanttColumn[];
  /** The code columns after them: a bucket has no codes, but the Timeline cell's index counts them. */
  codeColumns: readonly CodeColumn[];
  /** Shared with the activity rows; a bucket has no activity, so it never renders a menu. */
  rowStructureFor?: unknown;
  isTabStop: boolean;
  registerRef: (element: HTMLDivElement | null) => void;
  onFocusRow: () => void;
  /**
   * True when a float path is selected and this row is not on it (audit F4). A derived bucket never
   * is — it is a grouping, not an activity — so this fades with the rest rather than staying bright
   * and reading as though the bucket were part of the chain.
   */
  offFloatPath?: boolean;
  onToggle: (id: string, collapse: boolean) => void;
}): React.ReactElement {
  const bracket = spanGeometry(row, anchorIso, pxPerDay);
  // One composer, shared with the TSLD's WBS band (`docs/TECH_DEBT.md` #232) — the reasoning that
  // used to sit here moved into its docblock rather than being deleted with the literal.
  const label = wbsGroupAccessibleName({ label: row.label, count: row.count });
  // The name column's position, not a literal 1: Code is hideable, and the bucket's arrow and label
  // belong in the same cell a leaf's name is in.
  const nameIndex = Math.max(
    0,
    COLUMNS.findIndex((column) => column.key === 'name'),
  );
  const leadingWidth = COLUMNS.slice(0, nameIndex).reduce(
    (sum, column) => sum + resolveColumnWidth(column),
    0,
  );

  return (
    <div
      ref={registerRef}
      role="row"
      aria-rowindex={rowIndex + 2}
      aria-level={1}
      aria-expanded={row.expanded}
      tabIndex={isTabStop ? 0 : -1}
      onFocus={onFocusRow}
      onClick={() => onToggle(row.id, row.expanded)}
      onKeyDown={(event) => {
        if (!rowOwnsKey(event)) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onToggle(row.id, row.expanded);
        }
      }}
      className={cn(
        'border-canvas-grid-day absolute left-0 flex items-center border-b outline-none',
        'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-inset',
        'hover:bg-muted/50',
        offFloatPath && OFF_FLOAT_PATH_ROW_CLASS,
      )}
      style={{ top, height: GANTT_ROW_HEIGHT, width: gridWidth + chartPx }}
    >
      <div
        className={cn(
          'border-border bg-background sticky left-0 z-10 flex h-full shrink-0 items-center border-r',
          SELECT_NONE_AFTER_TOUCH,
        )}
        style={{ width: gridWidth, ...gridRules }}
      >
        {/* One empty cell per column ahead of the name, so the arrow and label sit where the data
            rows' names do whether or not the hideable Code column is showing. */}
        {COLUMNS.slice(0, nameIndex).map((column, i) => (
          <div
            key={column.key}
            role="gridcell"
            aria-colindex={i + 1}
            className="text-muted-foreground shrink-0 truncate px-2 text-xs"
            style={{ width: resolveColumnWidth(column) }}
          />
        ))}
        <div
          role="gridcell"
          aria-colindex={nameIndex + 1}
          className="text-muted-foreground shrink-0 truncate px-2 text-xs italic"
          style={{ width: gridWidth - leadingWidth }}
        >
          <span aria-hidden="true" className={cn(DISCLOSURE_SLOT_CLASS, 'text-muted-foreground')}>
            {row.expanded ? (
              <ChevronDown className="size-3" />
            ) : (
              <ChevronRight className="size-3" />
            )}
          </span>
          <span>{label}</span>
          {/* The bucket fades with everything else off the path, so it needs the same marker the
              activity rows carry. Without it a screen-reader user gets no sign that this row
              receded while every sighted user watches it dim (WCAG 1.4.1) — the a11y gate's
              finding, and exactly the half of a pattern that gets applied to one control and not
              its neighbour. */}
          {offFloatPath ? <span className="sr-only"> ({OFF_FLOAT_PATH_LABEL})</span> : null}
        </div>
      </div>

      <div
        role="gridcell"
        aria-colindex={COLUMNS.length + codeColumns.length + actionColumns + (showVariance ? 2 : 1)}
        className="relative h-full shrink-0"
        style={{ width: chartPx }}
      >
        {bracket === null ? null : (
          // A bracket, not a filled bar: the bucket is not a scheduled thing, it is the extent of
          // things that are. Drawing it as a bar would put a fourth kind of bar on the chart and
          // read as work nobody planned.
          <span
            aria-hidden="true"
            className="border-muted-foreground/60 absolute top-1/2 h-2 -translate-y-1/2 rounded-sm border border-b-0"
            style={{ left: bracket.x, width: bracket.width }}
          />
        )}
      </div>
    </div>
  );
}

/**
 * The grid half of a row. The top level's band is navy, which is the `chrome` surface: every name its
 * cells and its menu read is then the pair already solved for navy, rather than a list of overrides.
 */
function GridSide({
  navy,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { navy: boolean }): React.ReactElement {
  return navy ? <Surface tone="chrome" {...props} /> : <div {...props} />;
}

/** Every row that can be closed: the stages that hold something, and the Unassigned heading. */
function collapsibleIds(activities: readonly ActivitySummary[]): string[] {
  const held = new Set(activities.flatMap((a) => (a.parentId === null ? [] : [a.parentId])));
  const stages = activities.filter((a) => held.has(a.id)).map((a) => a.id);
  return stages.length === 0 ? [] : [...stages, UNASSIGNED_ROW_ID];
}

/** Close or open every stage at once: on a plan of two thousand rows, one at a time is not a way to. */
function StagesButton({
  allClosed,
  onPress,
}: {
  allClosed: boolean;
  onPress: () => void;
}): React.ReactElement {
  const label = allClosed ? 'Open all stages' : 'Close all stages';
  const { triggerProps, tooltip } = useTooltip({ content: label, purpose: 'name-echo' });
  return (
    <>
      <Button
        {...triggerProps}
        type="button"
        variant="ghost"
        size="icon-row"
        aria-label={label}
        onClick={onPress}
        className="-mb-1 shrink-0"
      >
        {allClosed ? (
          <ListChevronsUpDown aria-hidden="true" className="size-4" />
        ) : (
          <ListChevronsDownUp aria-hidden="true" className="size-4" />
        )}
      </Button>
      {tooltip}
    </>
  );
}

function GanttMessage({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <div className="flex min-h-0 flex-1 items-center justify-center p-6">
      <div className="max-w-sm text-center">
        <h3 className="text-foreground text-sm font-semibold">{title}</h3>
        {children}
      </div>
    </div>
  );
}

interface GanttRowViewProps {
  row: GanttActivityRow;
  rowIndex: number;
  top: number;
  anchorIso: string;
  chartPx: number;
  pxPerDay: number;
  barDateSource: BarDateSource | undefined;
  hoursPerDayFor: ((activity: ActivitySummary) => number | undefined) | undefined;
  editing: GanttGridEditing | undefined;
  swimlanes: GanttSwimlanes | null | undefined;
  drag: GanttBarDrag | undefined;
  dependencies: readonly DependencySummary[] | undefined;
  predecessorsById: ReadonlyMap<string, readonly string[]>;
  rowMenuContextFor: ((activity: ActivitySummary) => SelectionBarContext | null) | undefined;
  rowStructureFor:
    ((activity: ActivitySummary) => GanttRowStructureActions | undefined) | undefined;
  actionColumns: number;
  /** The columns THIS render draws — hideable since M5-T1, so never a module constant. */
  columns: readonly GanttColumn[];
  /** The code columns drawn after them, read-only, sharing {@link GanttRowViewProps.codeWidth}. */
  codeColumns: readonly CodeColumn[];
  codeWidth: number;
  gridWidth: number;
  /** The lines between the columns, shared with the header ({@link columnRules}). */
  gridRules: React.CSSProperties;
  /** The horizontal scroller, so a bar drag can scroll the timeline at its edge. */
  scrollRef: React.RefObject<HTMLDivElement | null>;
  /** One width per column, resolved against the pane — see the panel's own docblock. */
  resolveColumnWidth: (column: GanttColumn) => number;
  variance: BaselineVarianceRow | undefined;
  showVariance: boolean;
  isTabStop: boolean;
  isSelected: boolean;
  registerRef: (element: HTMLDivElement | null) => void;
  onFocusRow: () => void;
  onSelect?: ((activity: ActivitySummary) => void) | undefined;
  /** Told which activity a click selected when it came from a finger or stylus, else null. */
  onTouchSelect?:
    ((activity: ActivitySummary | null, hasDraggableBar?: boolean) => void) | undefined;
  /** A finger or stylus pressed in this row, or opened its menu: the first-use hint has done its job. */
  onTouchEngaged?: (() => void) | undefined;
  /** Hands the panel this row's menu handle, so the keyboard opens it the way a hold does. */
  registerMenu?: ((handle: GanttRowMenuHandle | null) => void) | undefined;
  /** Hands the panel each editable cell's reason-tip function (F2's refusal reaches the cell by it). */
  registerCellShow?: ((cellId: string, show: (() => void) | null) => void) | undefined;
  /** Hands the panel each Swimlane cell's opener (Shift+F2 reaches the cell by it). */
  registerCellOpen?: ((cellId: string, open: (() => void) | null) => void) | undefined;
  onToggle: (id: string, collapse: boolean) => void;
  /** True when a float path is selected and this row is not on it (audit F4). */
  offFloatPath?: boolean;
  /** What the rows left out are, in words (`GanttPanelProps.dimmedLabel`). */
  dimmedLabel: string;
  /** The search match the reader is on. */
  isMatch: boolean;
}

/**
 * Should this row's own Enter/Space activation fire for this event?
 *
 * **No, when the keystroke came from a control inside the row** — and the case that forced this is
 * one React makes easy to miss: `GanttRowMenu` portals its menu to `document.body`, so in the DOM
 * it is nowhere near the row, but **React events follow the React tree**, so an item's `Enter`
 * propagates straight into this handler. The handler called `preventDefault()` unconditionally,
 * which suppressed the `<button>`'s native activation — so every menu item was dead to `Enter`, for
 * every keyboard user, however they had opened the menu. The `⋯` trigger itself was dead the same
 * way.
 *
 * Found by `e2e-gantt-editing`'s keyboard case on its first run: the menu opened and stayed open.
 * No unit test could see it — jsdom renders the portal in the same tree and the assertion under
 * test was "the menu opens" — and it is the ADR-0055 portal lesson (React events follow the React
 * tree, native listeners follow the DOM) arriving through a door nobody had checked.
 */
function rowOwnsKey(event: React.KeyboardEvent<HTMLElement>): boolean {
  const target = event.target as HTMLElement | null;
  if (target === null || target === event.currentTarget) return true;
  // Anything that handles its own activation keeps it. Deliberately a capability test rather than
  // "is this the menu?": the next control put inside a row would hit the identical wall.
  return target.closest('button,a,input,textarea,select,[role="menu"],[role="dialog"]') === null;
}

function GanttRowView({
  actionColumns,
  columns: COLUMNS,
  codeColumns,
  codeWidth,
  rowStructureFor,
  row,
  rowIndex,
  top,
  anchorIso,
  chartPx,
  pxPerDay,
  barDateSource,
  hoursPerDayFor,
  editing,
  swimlanes,
  drag,
  dependencies,
  predecessorsById,
  rowMenuContextFor,
  gridWidth,
  gridRules,
  scrollRef,
  resolveColumnWidth,
  variance,
  showVariance,
  isTabStop,
  isSelected,
  registerRef,
  onFocusRow,
  onSelect,
  onTouchSelect,
  onTouchEngaged,
  registerMenu,
  registerCellShow,
  registerCellOpen,
  onToggle,
  offFloatPath = false,
  dimmedLabel,
  isMatch,
}: GanttRowViewProps): React.ReactElement {
  const { activity, depth, hasChildren, expanded } = row;
  const geometry = barGeometry(activity, anchorIso, pxPerDay, barDateSource);
  const linkSummary =
    dependencies === undefined ? null : predecessorSummary(activity.id, predecessorsById);
  // The SAME index the sentence above reads, handed to the Predecessors column (M5-T1) rather than
  // looked up a second way — one answer to "what does this follow?", which is the rule
  // `bar-dates.ts` and `routeOrthogonal` both exist to enforce.
  const predecessorNames = predecessorsById.get(activity.id);
  const rowHasOpenCell =
    editing !== undefined && openCell(editing.state)?.activityId === activity.id;
  // A THUNK, not a built object. `buildSelectionBarContext` scans the whole plan, and this runs per
  // mounted row — measured at 40 calls per keystroke on a 2,000-activity plan (M6 performance gate).
  // The menu builds it when it opens, which removes the cost from the render path rather than
  // reducing it.
  const rowMenuContext = rowMenuContextFor ?? null;
  const badge = constraintBadge(activity);
  const milestoneLabelled =
    geometry !== null &&
    geometry.milestone &&
    barLabelMode({ chartPx, barRight: geometry.x + 12, labelChars: activity.name.length }) ===
      'name';
  const labelMode =
    geometry === null || geometry.milestone
      ? 'none'
      : barLabelMode({
          chartPx,
          barRight: geometry.x + geometry.width,
          labelChars: activity.name.length + (badge === null ? 0 : 2),
        });

  // The pointer gesture. `movable` is the object's answer AND the reader's, resolved by the same
  // function the keyboard nudge uses, so a bar a planner cannot nudge is a bar they cannot drag —
  // two affordances for one capability must not disagree about whether it exists.
  const moveGate = drag === undefined ? null : barMoveGate(activity, drag);
  // One gate per edge, from the same function the keyboard resize and the typed `Start` cell read
  // (ADR-0170 D3), so a handle is never lit where the keyboard or the cell would refuse.
  const finishGate = drag === undefined ? null : barEdgeGate(activity, drag, 'finish');
  const startGate = drag === undefined ? null : barEdgeGate(activity, drag, 'start');
  const { start: barStartIso, finish: barFinishIso } = barDatesFor(activity, barDateSource);
  const commitDrag = useCallback(
    (deltaX: number) => {
      if (drag === null || drag === undefined) return;
      const { plannedStartIso } = drag;
      if (plannedStartIso === null || barStartIso === null || geometry === null) return;
      const startDay = startDayAtChartX({
        anchorIso,
        plannedStartIso,
        pxPerDay,
        x: geometry.x + deltaX,
      });
      void drag.moveTo(
        activity.id,
        startDay,
        moveAnnouncement(
          activity.name,
          landedSpan({
            plannedStartIso,
            startIso: dateAtChartX(anchorIso, pxPerDay, geometry.x + deltaX),
            durationDays: activity.durationDays,
            isWorkingDay: drag.isWorkingDay,
          }).startIso,
        ),
      );
    },
    [
      drag,
      barStartIso,
      geometry,
      anchorIso,
      pxPerDay,
      activity.id,
      activity.name,
      activity.durationDays,
    ],
  );
  // A finger or stylus drags only what it has selected (ADR-0177 D2) — one input for all three
  // hooks, so the body and both edges arm together.
  const touchArmed = isSelected;
  // The timeline's visible span in the viewport, for edge auto-scroll while a bar is dragged. The
  // sticky grid column covers the scroller's left `gridWidth` px, so the timeline begins after it,
  // and the scrollbar is not part of what shows.
  const scrollRegion = useCallback((): DragScrollRegion | null => {
    const scroller = scrollRef.current;
    if (!scroller) return null;
    // The region is compared with pointer positions, which are screen px; the widths are layout px.
    const box = scroller.getBoundingClientRect();
    const scale = workspaceScaleOf(scroller);
    return {
      scroller,
      left: box.left + (scroller.clientLeft + gridWidth) * scale,
      right: box.left + (scroller.clientLeft + scroller.clientWidth) * scale,
    };
  }, [scrollRef, gridWidth]);
  const barDrag = useBarPointerDrag({
    enabled: moveGate?.movable === true && geometry !== null,
    touchArmed,
    onCommit: commitDrag,
    scrollRegion,
    // A drag on a bar that cannot move SAYS why, on the channel the keyboard nudge refuses on —
    // summary, started and read-only alike, so no refused gesture is silent (#431).
    onRefused: () => {
      if (moveGate?.reason) drag?.announce(moveGate.reason);
    },
  });
  const moveRefusal = moveGate !== null && !moveGate.movable ? moveGate.reason : null;
  const armed = isSelected && moveGate?.movable === true;
  // A summary draws solid unless it is critical, in which case the critical branch below wins and it
  // is an outlined bar; the forced-colours band inside it follows the same branch.
  const isStage = activity.type === 'WBS_SUMMARY';
  const solidSummaryBar = !activity.isCritical && isStage;

  /**
   * The finish-edge resize: the start is held and the duration is the WORKING days from it to
   * where the edge was dropped (`finishEdgePlacement`, ADR-0170 D2) — not the calendar days the
   * bar then covers, which made a five-day task stretched over a weekend come back two days
   * longer than it was drawn. `onTsldResize` with `durationDays` alone, ADR-0052 M3's finish-edge
   * semantic.
   */
  const commitResize = useCallback(
    (deltaX: number) => {
      if (drag === null || drag === undefined) return;
      if (geometry === null || barStartIso === null || barFinishIso === null) return;
      const { plannedStartIso } = drag;
      if (plannedStartIso === null) return;
      const columns = columnsMoved(deltaX, pxPerDay);
      if (columns === 0) return;
      const { durationDays } = finishEdgePlacement({
        plannedStartIso,
        startIso: barStartIso,
        finishIso: barFinishIso,
        columns,
        isWorkingDay: drag.isWorkingDay,
      });
      if (durationDays === activity.durationDays) return;
      void drag.resizeTo(
        activity.id,
        durationDays,
        resizeAnnouncement(activity.name, durationDays),
      );
    },
    [
      drag,
      geometry,
      barStartIso,
      barFinishIso,
      pxPerDay,
      activity.id,
      activity.name,
      activity.durationDays,
    ],
  );
  const barResize = useBarPointerDrag({
    enabled: finishGate?.resizable === true && geometry !== null && !geometry.milestone,
    touchArmed,
    onCommit: commitResize,
    scrollRegion,
  });

  /**
   * The start-edge resize (ADR-0170 D1): the start moves, the finish stays. The same workspace
   * write the diagram's start edge makes — `onTsldResize` with a `startDay` — so it writes
   * `visualStart` and a duration and **no constraint**. The start is rolled forward to a working
   * day and the duration counted in working days from it (`startEdgePlacement`), which is what
   * keeps "finish unchanged" true across a weekend; the announcement names the date that was
   * WRITTEN, not the one dropped on.
   */
  const commitResizeStart = useCallback(
    (deltaX: number) => {
      if (drag === null || drag === undefined) return;
      if (geometry === null || barStartIso === null || barFinishIso === null) return;
      const { plannedStartIso } = drag;
      if (plannedStartIso === null) return;
      const columns = columnsMoved(deltaX, pxPerDay);
      if (columns === 0) return;
      const placement = startEdgePlacement({
        plannedStartIso,
        startIso: barStartIso,
        finishIso: barFinishIso,
        columns,
        isWorkingDay: drag.isWorkingDay,
      });
      if (
        placement.startDay === daysBetween(plannedStartIso, barStartIso) &&
        placement.durationDays === activity.durationDays
      ) {
        return;
      }
      void drag.resizeStart(
        activity.id,
        placement.startDay,
        placement.durationDays,
        startEdgeAnnouncement(
          activity.name,
          formatCalendarDate(addCalendarDays(plannedStartIso, placement.startDay)),
          placement.durationDays,
        ),
      );
    },
    [
      drag,
      geometry,
      barStartIso,
      barFinishIso,
      pxPerDay,
      activity.id,
      activity.name,
      activity.durationDays,
    ],
  );
  const barResizeStart = useBarPointerDrag({
    enabled:
      startGate?.resizable === true &&
      geometry !== null &&
      !geometry.milestone &&
      geometry.width >= START_HANDLE_MIN_BAR_PX,
    touchArmed,
    onCommit: commitResizeStart,
    scrollRegion,
  });

  // The live bar while an edge is dragged: calendar columns, as `previewBarSpan` explains (the
  // write then rolls to a working day, deliberately — ADR-0170 D6). Published through the hooks'
  // rAF-throttled `deltaX`, so this adds no state of its own and no render per pointermove.
  const shown =
    geometry === null
      ? null
      : previewBarSpan({
          x: geometry.x,
          width: geometry.width,
          pxPerDay,
          finishDeltaX: barResize.deltaX,
          startDeltaX: barResizeStart.deltaX,
        });
  /** What the bar would be if it were let go now, in place of its name while it is dragged. */
  const dragNote = ((): string | null => {
    const plannedStartIso = drag?.plannedStartIso ?? null;
    if (drag === undefined || plannedStartIso === null || geometry === null) return null;
    if (barStartIso === null || barFinishIso === null) return null;
    const isWorkingDay = drag.isWorkingDay;
    const note = (startIso: string, durationDays: number): string => {
      const landed = landedSpan({ plannedStartIso, startIso, durationDays, isWorkingDay });
      const from = formatCalendarDate(landed.startIso);
      return activity.durationDays === 0
        ? from
        : `${from} to ${formatCalendarDate(landed.finishIso)}, ${String(durationDays)}d`;
    };
    if (barDrag.deltaX !== null) {
      const columns = columnsMoved(barDrag.deltaX, pxPerDay);
      if (columns === 0) return null;
      return note(
        dateAtChartX(anchorIso, pxPerDay, geometry.x + barDrag.deltaX),
        activity.durationDays,
      );
    }
    const edge = barResize.deltaX ?? barResizeStart.deltaX;
    if (edge === null) return null;
    const columns = columnsMoved(edge, pxPerDay);
    if (columns === 0) return null;
    const placed = (barResize.deltaX === null ? startEdgePlacement : finishEdgePlacement)({
      plannedStartIso,
      startIso: barStartIso,
      finishIso: barFinishIso,
      columns,
      isWorkingDay,
    });
    return note(addCalendarDays(plannedStartIso, placed.startDay), placed.durationDays);
  })();
  /** Where the bar's right-hand end is now, which is where its words start. */
  const labelLeft =
    geometry === null
      ? 0
      : (shown?.x ?? geometry.x) + (shown?.width ?? geometry.width) + (barDrag.deltaX ?? 0);
  /** Near the chart's end the dates go on the bar's other side, where they can be read. */
  const dragNoteBefore = labelLeft + DRAG_NOTE_ROOM_PX > chartPx;
  const labelGround = isSelected ? 'bg-accent' : isStage ? 'bg-canvas-stage-row' : 'bg-background';
  /**
   * **A hold, the stylus button, a right-click or the Menu key open this row's menu** (ADR-0177 D3).
   *
   * One code path with the `⋯`: the handle opens the same `GanttRowMenu`, built from the same
   * thunk. In order: leave the event to the browser when it is not ours; ignore it when a drag has
   * really begun; cancel the three hooks so no ghost or Escape listener outlives the hold; then
   * open. The selection is untouched, as it is for the `⋯`.
   */
  /** Save this cell and open the next one along that can be typed in. False when there is none that way. */
  const openBeside = (from: GanttCellKey, backwards: boolean): boolean => {
    if (editing === undefined) return false;
    const open = COLUMNS.flatMap((column) => {
      const key = GANTT_EDITABLE_COLUMNS[column.key];
      return key !== undefined && (key === from || editing.gateFor(key, activity.id).writable)
        ? [{ key, column }]
        : [];
    });
    const next = open[open.findIndex((c) => c.key === from) + (backwards ? -1 : 1)];
    if (next === undefined) return false;
    editing.commitAndOpen({
      target: { activityId: activity.id, key: next.key },
      seed: next.column.value(activity, barDateSource, hoursPerDayFor?.(activity)),
    });
    return true;
  };
  const menuRef = useRef<GanttRowMenuHandle | null>(null);
  const lastPointerType = useRef('');
  const swallowClick = useRef(false);
  const keyboardMenu = useRef(false);
  const onContextMenu = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (rowMenuContext === null) return;
    // The menu's own items and an open cell input keep the browser's menu (copy and paste is the
    // reason a text field has one). React events follow the React tree, and `GanttRowMenu` portals
    // to `document.body`, so a right-click inside it still arrives here — `rowOwnsKey`'s lesson.
    const target = event.target as HTMLElement;
    if (
      target.closest('input,textarea,select,[contenteditable="true"],[role="menu"],[role="dialog"]')
    ) {
      return;
    }
    // Whether the keyboard asked for this menu is what the row's own key handlers recorded, not
    // anything read off the event. A keyboard `contextmenu` reports `pointerType: "mouse"`, the
    // focused element's centre and `detail: 0` in Chromium — measured by the accessibility review —
    // so neither an empty pointer type nor a zero point identifies it.
    const fromKeyboard = keyboardMenu.current;
    keyboardMenu.current = false;
    // Shift+right-click is the escape hatch to the browser's menu. Shift+F10 also carries
    // `shiftKey`, which is why the keyboard is told apart first.
    if (event.shiftKey && !fromKeyboard) return;
    if (
      !fromKeyboard &&
      (barDrag.intentExceeded() || barResize.intentExceeded() || barResizeStart.intentExceeded())
    ) {
      return;
    }
    barDrag.cancel();
    barResize.cancel();
    barResizeStart.cancel();
    const row = event.currentTarget;
    const point = fromKeyboard ? rowMenuAnchor(row) : { x: event.clientX, y: event.clientY };
    if (!menuRef.current?.openAt(point, row)) return;
    event.preventDefault();
    onTouchEngaged?.();
    // A hold that opened the menu may still end in a `click` on release; it must not select.
    swallowClick.current = lastPointerType.current === 'touch' || lastPointerType.current === 'pen';
  };

  const conflictReasons = matchingConflictFlags(activity).map((flag) => flag.label);

  const ghost =
    showVariance && variance !== undefined
      ? baselineGeometry(variance, anchorIso, pxPerDay, activity.type)
      : null;

  return (
    <div
      ref={registerRef}
      role="row"
      // The row's subject, in the DOM. Added for the M0-T1 density harness, which needs the ORDER
      // the grid is currently presenting — that changes with the sort, which is shipped
      // (`:278-284`), and cannot be recovered from the API without duplicating the row model's own
      // ordering. Not harness-only scaffolding: M1's journey locators need a stable handle on a row
      // too, and `[data-toolbar-item]` is the precedent — ADR-0091 records three journeys breaking
      // because they located controls by their copy instead.
      data-activity-id={activity.id}
      // Header occupies row 1, so data rows are 1-based from 2 — and the index is the row's
      // position in the FULL set, not the rendered window, which is what makes virtualization
      // invisible to assistive technology.
      aria-rowindex={rowIndex + 2}
      aria-level={depth + 1}
      {...(hasChildren ? { 'aria-expanded': expanded === true } : {})}
      {...(isSelected ? { 'aria-selected': true } : {})}
      {...(isMatch ? { 'aria-current': 'true' as const } : {})}
      // The row's conflict reason, in the caption's own words (conflict-reason-on-object, ADR-0186
      // D2): the docked bar states it for sighted readers and the listbox option speaks it on the
      // canvas, so a screen-reader user on a flagged row hears it here too. A description, not part
      // of the row's name, and no new element in a row that may hold only cells.
      {...(conflictReasons.length > 0
        ? { 'aria-description': joinConflictReasons(conflictReasons, 'start') }
        : {})}
      tabIndex={isTabStop ? 0 : -1}
      onFocus={onFocusRow}
      // Capture, because a bar that starts a drag stops the event's propagation: a bubbling handler
      // would never learn what kind of pointer pressed, or that a new press has begun.
      onPointerDownCapture={(event) => {
        lastPointerType.current = event.pointerType;
        swallowClick.current = false;
        // A pointer press ends any keyboard request, so a stale one cannot make a later
        // Shift+right-click look like Shift+F10.
        keyboardMenu.current = false;
        if (event.pointerType === 'touch' || event.pointerType === 'pen') onTouchEngaged?.();
      }}
      onKeyDownCapture={(event) => {
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          keyboardMenu.current = true;
        }
      }}
      onClick={() => {
        if (swallowClick.current) {
          swallowClick.current = false;
          return;
        }
        onSelect?.(activity);
        onTouchSelect?.(
          lastPointerType.current === 'touch' || lastPointerType.current === 'pen'
            ? activity
            : null,
          geometry !== null && !geometry.milestone,
        );
      }}
      onContextMenu={onContextMenu}
      // Activation lives on the row rather than the grid's key handler: the row knows which
      // activity it is, and a click-only row would be unreachable by keyboard.
      onKeyDown={(event) => {
        if (!rowOwnsKey(event)) return;
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onSelect?.(activity);
        }
      }}
      className={cn(
        'border-canvas-grid-day absolute left-0 flex items-center border-b outline-none',
        'focus-visible:ring-ring focus-visible:ring-2 focus-visible:ring-inset',
        isSelected ? 'bg-accent' : isStage ? 'bg-canvas-stage-row' : 'hover:bg-muted/50',
        // De-emphasis only — the row keeps its tab stop, its `aria-rowindex` and its activation.
        // `visibility: hidden` or a native `disabled` would take it out of the tab order, which is
        // the ADR-0063 M6 defect exactly. The word in the first cell is what carries the meaning
        // for anyone who cannot see the fade (WCAG 1.4.1); opacity alone would not.
        offFloatPath && OFF_FLOAT_PATH_ROW_CLASS,
      )}
      style={{ top, height: GANTT_ROW_HEIGHT, width: gridWidth + chartPx }}
    >
      {/* The row search is on: a line above and below, over the table and the chart alike, so it is told from
          the selection by shape as well as by colour. */}
      {isMatch ? (
        <span
          aria-hidden="true"
          data-gantt-match
          className="border-ring pointer-events-none absolute inset-0 z-20 border-y-2"
        />
      ) : null}
      <GridSide
        navy={isStage && depth === 0}
        className={cn(
          'border-border sticky left-0 flex h-full shrink-0 items-center border-r',
          // An open cell's refusal is drawn below its row, over the rows after it: they are later in the
          // document, so at the same level they covered it and the planner saw a line and no reason.
          rowHasOpenCell ? 'z-20' : 'z-10',
          isSelected
            ? ['bg-accent', FORCED_SELECTED_EDGE]
            : isStage && depth > 0
              ? depth === 1
                ? 'bg-canvas-stage'
                : 'bg-canvas-stage-sub'
              : 'bg-background',
          !rowHasOpenCell && SELECT_NONE_AFTER_TOUCH,
          isStage && 'font-semibold',
        )}
        // A stage's own figures are totals of the rows below, so its band runs unbroken.
        style={isStage ? { width: gridWidth } : { width: gridWidth, ...gridRules }}
      >
        {activity.isCritical && !isStage ? (
          <span
            aria-hidden="true"
            data-critical-mark
            className="bg-destructive absolute inset-y-1 left-0 w-1 rounded-sm"
          />
        ) : null}
        {COLUMNS.map((column, i) => {
          const text = column.value(
            activity,
            barDateSource,
            hoursPerDayFor?.(activity),
            predecessorNames,
            swimlanes ? swimlaneCellLabel(swimlanes, activity.id) : null,
          );
          const cellKey = GANTT_EDITABLE_COLUMNS[column.key];
          // Keyed on the column, not on `i === 1`: the Code column is hideable, and the indent and
          // the arrow belong to the name wherever it sits.
          const isNameCell = column.key === 'name';
          const lead = isNameCell ? (
            hasChildren ? (
              <button
                type="button"
                data-gantt-disclosure=""
                // Named in ADR-0177 D4's coarse list and exempted from the 44 px sweep by this
                // attribute, never by size: a 44 px box cannot sit in a 28 px row (#215).
                data-gantt-coarse-exempt="disclosure"
                // The row already carries aria-expanded; this control is its visual affordance,
                // so it is hidden from the accessibility tree rather than announcing a second,
                // competing expanded state.
                aria-hidden="true"
                tabIndex={-1}
                onClick={(event) => {
                  event.stopPropagation();
                  // The click a touch hold ends in must neither select the row (its own handler)
                  // nor toggle it here: honour the row's swallow, and consume it.
                  if (swallowClick.current) {
                    swallowClick.current = false;
                    return;
                  }
                  onToggle(activity.id, expanded === true);
                }}
                // The name cell opens its editor on a double-click (F2 from the keyboard); two quick
                // taps on the arrow are two toggles, not a request to edit.
                onDoubleClick={(event) => event.stopPropagation()}
                className={cn(DISCLOSURE_SLOT_CLASS, 'text-muted-foreground hover:text-foreground')}
                style={{ marginLeft: depth * NAME_INDENT_PX }}
              >
                {expanded === true ? (
                  <ChevronDown className="size-3" />
                ) : (
                  <ChevronRight className="size-3" />
                )}
              </button>
            ) : (
              <span
                aria-hidden="true"
                className={DISCLOSURE_SLOT_CLASS}
                style={{ marginLeft: depth * NAME_INDENT_PX }}
              />
            )
          ) : null;
          // The Swimlane cell picks rather than types, so it is not in the editable map above. Under the
          // WBS source it is shut with the rule's own sentence; otherwise the pen's and role's verdict is
          // the one every definition cell reads (ADR-0095's per-cell write scope).
          if (column.key === 'swimlane' && editing !== undefined && swimlanes) {
            return (
              <GanttSwimlaneCell
                key={column.key}
                activityId={activity.id}
                activityName={activity.name}
                text={text}
                colIndex={i + 1}
                width={resolveColumnWidth(column)}
                gate={swimlaneCellGate(swimlanes, editing, activity.id)}
                assignment={swimlanes.source === 'MANUAL' ? swimlanes.assignment : null}
                registerShow={(show) => registerCellShow?.(`${activity.id}:swimlane`, show)}
                registerOpen={(open) => registerCellOpen?.(`${activity.id}:swimlane`, open)}
                onClosed={editing.onCellClosed}
              />
            );
          }
          // An editable cell only where BOTH are true: the host supplied an editing bundle, and this
          // column maps to one. Neither implies the other — the print surface has no bundle, and
          // `code`/`totalFloat` are engine output nobody types.
          const editable = editing !== undefined && cellKey !== undefined;

          if (editable) {
            const target = { activityId: activity.id, key: cellKey };
            const cellOpen = isCellOpen(editing.state, target);
            return (
              <GanttCell
                key={column.key}
                value={text}
                // The column AND the row, so edit mode announces what is being edited rather than
                // "edit text". `activity.name` for every column including the name one, where it is
                // the value being replaced and still the best identifier the row has.
                label={`${column.label}, ${activity.name}`}
                colIndex={i + 1}
                width={resolveColumnWidth(column)}
                align={column.align}
                gate={editing.gateFor(cellKey, activity.id)}
                editing={cellOpen}
                text={cellOpen && editing.state.status !== 'idle' ? editing.state.text : text}
                busy={cellOpen && editing.state.status === 'committing'}
                errorMessage={cellOpen ? editing.errorMessage : null}
                onBegin={() => editing.begin(target, text)}
                onChange={editing.change}
                onCommit={editing.commit}
                onLeave={editing.commitAway}
                onTab={(backwards) => openBeside(cellKey, backwards)}
                onCancel={editing.cancel}
                registerShow={(show) => registerCellShow?.(`${activity.id}:${cellKey}`, show)}
                className={column.align === 'right' ? 'text-right' : 'text-left'}
                {...(lead === null ? {} : { lead })}
              >
                {isNameCell && conflictReasons.length > 0 ? CONFLICT_MARK : null}
                <span>{text}</span>
                {offFloatPath && isNameCell ? (
                  <span className="sr-only"> ({dimmedLabel})</span>
                ) : null}
              </GanttCell>
            );
          }

          return (
            <div
              key={column.key}
              role="gridcell"
              aria-colindex={i + 1}
              className={cn(
                'shrink-0 truncate px-2 text-xs',
                column.align === 'right' ? 'text-right tabular-nums' : 'text-left',
                column.key === 'totalFloat' && activity.isCritical && 'text-destructive-text',
              )}
              style={{ width: resolveColumnWidth(column) }}
            >
              {lead}
              {isNameCell && conflictReasons.length > 0 ? CONFLICT_MARK : null}
              <span>{text}</span>
              {/* The de-emphasis in WORDS, in the name cell — the fade above is emphasis alone, and
                emphasis alone is precisely the WCAG 1.4.1 defect ADR-0055 exists about. Rendered
                `sr-only` because the sighted cue is the fade and a visible tag on every off-path
                row would drown the on-path ones it exists to pick out. */}
              {offFloatPath && isNameCell ? (
                <span className="sr-only"> ({dimmedLabel})</span>
              ) : null}
            </div>
          );
        })}
        {codeColumns.map((column, j) => (
          <div
            key={`code:${column.key}`}
            role="gridcell"
            aria-colindex={COLUMNS.length + j + 1}
            className={cn(
              'shrink-0 truncate px-2 text-left text-xs',
              column.status !== 'ready' && 'text-muted-foreground italic',
            )}
            style={{ width: codeWidth }}
          >
            {codeCellText(column, activity)}
          </div>
        ))}
        {/* The arrows' textual equivalent (spec GV-3), rendered ONCE PER ROW rather than inside a
            cell. It went into the editable-cell branch first and the test caught it: with no
            editing bundle the row takes the PLAIN branch, so the sentence existed for some readers
            and not others — one branch and not its neighbour, the defect this register keeps
            recording, found here by a test rather than by a reader.
            Row level is also the honest place: "this follows that" is a fact about the ACTIVITY,
            not about any one column, and it holds whether or not anybody has turned the arrows on.
            The SVG is `aria-hidden` (an elbow is not readable), so without this the overlay would
            be the first graphical-only carrier on a surface whose own docblock forbids that. */}
        {linkSummary === null ? null : <span className="sr-only">{linkSummary}</span>}
        {/* The row menu (M5-T3) — the dock's own roster rendered as a menu, never a third copy of
            it. `selection-duplication.structural.test.ts` asserts this file's component names no
            action literally, closing the hole ADR-0094 recorded when it noted the gate compares two
            registries and cannot see a third. */}
        {rowMenuContext === null ? null : (
          // Wrapped in a CELL, never a bare child of the row: `role="row"` may contain only
          // `gridcell`/`columnheader`/`rowheader`, and a loose `button[aria-haspopup]` is an
          // `aria-required-children` violation axe rates CRITICAL — one per rendered row, which the
          // `e2e-gantt` journey's scan caught after this shipped. The sr-only link summary above is
          // untouched: it carries no role, so it is text content rather than an unallowed child.
          <div
            role="gridcell"
            aria-colindex={COLUMNS.length + codeColumns.length + 1}
            // `justify-center`: while the workspace is scaled the trigger lays out at 32 in this 28 px
            // column (`icon-sm`, ADR-0222 D3) and overflows it evenly, rather than being squeezed.
            className="flex shrink-0 justify-center"
            style={{ width: ACTIONS_COLUMN_WIDTH }}
          >
            <GanttRowMenu
              ref={(handle) => {
                menuRef.current = handle;
                registerMenu?.(handle);
              }}
              context={() => rowMenuContext(activity)}
              activityName={activity.name}
              {...(rowStructureFor === undefined ? {} : { structure: rowStructureFor(activity) })}
            />
          </div>
        )}
        {showVariance ? (
          <div
            role="gridcell"
            aria-colindex={COLUMNS.length + codeColumns.length + actionColumns + 1}
            className={cn(
              'shrink-0 truncate px-2 text-right text-xs',
              // Direction is carried by the WORD, not the colour — "late"/"early" reads the same
              // to a colour-blind user and in a black-and-white print (WCAG 1.4.1).
              (variance?.startVarianceDays ?? 0) > 0 && 'text-destructive',
            )}
            style={{ width: VARIANCE_COLUMN_WIDTH }}
          >
            {varianceText(variance)}
          </div>
        ) : null}
      </GridSide>

      <div
        role="gridcell"
        aria-colindex={COLUMNS.length + codeColumns.length + actionColumns + (showVariance ? 2 : 1)}
        // Faded whole, bar and name and float: a paler word in the table was all that told a match apart.
        className={cn('relative h-full shrink-0', offFloatPath && 'opacity-25')}
        style={{ width: chartPx }}
      >
        {ghost === null ? null : (
          <span
            aria-hidden="true"
            data-baseline-ghost
            // Bordered as well as filled, because forced colours drops the fill.
            className="border-muted-foreground/60 bg-muted-foreground/40 absolute bottom-0.5 h-1 border"
            style={{ left: ghost.x, width: ghost.width }}
          />
        )}
        {geometry === null ? null : geometry.milestone ? (
          <>
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rotate-45',
                activity.isCritical ? 'bg-destructive' : 'bg-foreground',
                FORCED_SOLID_MARK,
              )}
              style={{ left: geometry.x }}
            />
            {milestoneLabelled ? (
              <span
                aria-hidden="true"
                data-milestone-label
                className={cn(BAR_LABEL_CLASS, labelGround)}
                style={{ left: geometry.x + 12 }}
              >
                {activity.name}
              </span>
            ) : null}
          </>
        ) : (
          <>
            {geometry.floatWidth > 0 ? (
              // Along the top of the row, with a tick where the float ends. It was centred on the
              // bar, which is where the bar's name is, so the float struck the name through. The
              // baseline ghost has the bottom of the row.
              <span
                aria-hidden="true"
                data-float-tail
                className="border-muted-foreground/60 absolute top-1 h-1 border-t border-r border-dashed"
                style={{ left: geometry.x + geometry.width, width: geometry.floatWidth }}
              />
            ) : null}
            <span
              aria-hidden="true"
              className={cn(
                'absolute top-1/2 -translate-y-1/2 overflow-hidden rounded-xs',
                solidSummaryBar ? 'h-2' : 'h-3.5',
                // Criticality is carried by BOTH a fill and an outline: colour alone would fail
                // WCAG 1.4.1, and this is the exact defect class ADR-0055 was written about.
                activity.isCritical
                  ? ['bg-destructive ring-foreground/60 ring-1 ring-inset', FORCED_HEAVY_EDGE_BAR]
                  : solidSummaryBar
                    ? ['bg-secondary', FORCED_EDGED_SOLID_BAR]
                    : ['bg-canvas-bar', FORCED_OUTLINED_BAR],
                // The armed state: a selected, movable bar is the one a finger may drag. An OUTLINE
                // (a shape, offset from the bar) plus grip marks below — never a colour change
                // alone (WCAG 1.4.1) — and an outline, not a ring, so it composes with the critical
                // bar's own ring instead of replacing it. `pan-y` lets a vertical swipe scroll and
                // costs pinch-zoom over this one bar (ADR-0177 D2); it is read at `pointerdown`.
                armed && ['outline-ring outline-2 outline-offset-1', FORCED_ARMED_OUTLINE],
                armed && 'touch-pan-y',
              )}
              data-gantt-bar={activity.isCritical ? 'critical' : isStage ? 'stage' : 'task'}
              data-bar-armed={armed ? 'true' : undefined}
              // The ghost is a TRANSFORM on the live bar, not a second element: one bar means the
              // planner is dragging the thing they grabbed, and it costs no extra node per row.
              style={{
                left: shown?.x ?? geometry.x,
                width: shown?.width ?? geometry.width,
                ...(barDrag.deltaX === null
                  ? shown?.resizing === true
                    ? { opacity: 0.75 }
                    : {}
                  : { transform: `translateX(${String(barDrag.deltaX)}px)`, opacity: 0.75 }),
                ...(moveGate?.movable === true ? { cursor: 'grab', pointerEvents: 'auto' } : {}),
                ...(moveRefusal === null ? {} : { cursor: 'not-allowed', pointerEvents: 'auto' }),
              }}
              title={moveRefusal ?? undefined}
              onPointerDown={barDrag.onPointerDown}
            >
              {geometry.progress > 0 ? (
                <span
                  className={cn(
                    'absolute inset-y-0 left-0',
                    // Blue is done. The light edge separates it from the work still to do without
                    // relying on the two hues.
                    solidSummaryBar ? 'bg-foreground/60' : 'bg-canvas-bar-done',
                    geometry.progress < 1 && 'border-background border-r',
                    // The ink of the bar it sits in, inverted: `CanvasText` on an outlined bar,
                    // `Canvas` on a solid summary. Keyed on the same branch as the bar's own
                    // form, so a critical summary (an outlined bar) gets the outlined band.
                    solidSummaryBar ? FORCED_BAND_IN_SOLID_BAR : FORCED_BAND_IN_OUTLINED_BAR,
                  )}
                  style={{ width: `${geometry.progress * 100}%` }}
                />
              ) : null}
              {/* Withheld on a bar too short to hold a handle at each end: three marks would sit on
                  its edges' own grab zones and read as noise, and the outline carries the state. */}
              {armed && geometry.width >= START_HANDLE_MIN_BAR_PX ? (
                <span
                  aria-hidden="true"
                  data-bar-grip
                  className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 gap-0.5"
                >
                  {GRIP_MARKS.map((mark) => (
                    <span
                      key={mark}
                      className={cn('bg-foreground/70 h-2 w-px', FORCED_SOLID_MARK)}
                    />
                  ))}
                </span>
              ) : null}
            </span>
            {/* **The bar's own name, and its pinned mark** (M5 legibility, B10f). Both `aria-hidden`:
                the grid cells already carry the name and the editor carries the constraint, so
                these are reinforcement rather than a second carrier — and duplicating the name into
                the accessibility tree would make every row announce it twice. Withheld when there
                is no room rather than allowed to overlap (ADR-0054's Dates rule applied to text). */}
            {dragNote !== null ? (
              <span
                aria-hidden="true"
                data-drag-dates
                className={cn(
                  BAR_LABEL_CLASS,
                  'bg-background z-10 rounded-sm tabular-nums',
                  dragNoteBefore && '-translate-x-full',
                )}
                style={{
                  left: dragNoteBefore ? labelLeft - (shown?.width ?? 0) - 6 : labelLeft + 6,
                }}
              >
                {dragNote}
              </span>
            ) : labelMode === 'name' ? (
              <span
                aria-hidden="true"
                className={cn(BAR_LABEL_CLASS, labelGround)}
                style={{ left: labelLeft + 6 }}
              >
                {badge === null ? null : (
                  <span className="text-warning-text mr-1" title={badge.label}>
                    {badge.glyph}
                  </span>
                )}
                {activity.name}
              </span>
            ) : badge === null ? null : (
              // No room for the name, but the badge still fits — a pinned bar must not lose its mark
              // just because the chart is dense, which is precisely when a planner is hunting for it.
              <span
                aria-hidden="true"
                className="text-warning-text text-micro pointer-events-none absolute top-1/2 -translate-y-1/2"
                style={{ left: geometry.x + geometry.width + 4 }}
                title={badge.label}
              >
                {badge.glyph}
              </span>
            )}
            {/* The two edge handles. Each is rendered only when its edge can be resized — never a
                lit-but-inert grab zone — which is `barEdgeGate`'s answer, the same one the keyboard
                resize and the typed `Start` cell read: no milestone, level-of-effort or summary, and
                (start edge only) nothing already started or finished, because the engine ignores a
                hand-placed start there. Eight pixels wide, straddling the edge, the smallest zone a
                pointer finds reliably without eating the neighbouring bar's. The start handle is
                withheld below two handles' width (a bar too short to hold both would hand the
                body's grab area to the left one); the typed `Start` cell is the route there, and the
                keyboard route everywhere (F2 → Start, or Shift+←/→ for the finish). Pointer-only and
                `aria-hidden`: an additional affordance, with `data-bar-edge` as the stable handle
                for a journey to find them by. */}
            {startGate?.resizable === true &&
            !geometry.milestone &&
            geometry.width >= START_HANDLE_MIN_BAR_PX ? (
              <span
                aria-hidden="true"
                data-bar-edge="start"
                className={cn(EDGE_HANDLE_CLASS, isSelected && 'touch-none')}
                style={{ left: (shown?.x ?? geometry.x) - 4 }}
                onPointerDown={barResizeStart.onPointerDown}
              />
            ) : null}
            {finishGate?.resizable === true && !geometry.milestone ? (
              <span
                aria-hidden="true"
                data-bar-edge="finish"
                className={cn(EDGE_HANDLE_CLASS, isSelected && 'touch-none')}
                style={{
                  left: (shown?.x ?? geometry.x) + (shown?.width ?? geometry.width) - 4,
                }}
                onPointerDown={barResize.onPointerDown}
              />
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export { FALLBACK_PX_PER_DAY };
