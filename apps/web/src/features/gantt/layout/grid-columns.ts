import type { ActivitySummary, BaselineVarianceRow } from '@repo/types';

import type { GanttColumnKey } from '../model/gantt-view-state';

// From the domain module that owns the activity, the established shape here — `row-model.ts` already
// reaches into `@/features/wbs` for `deriveWbsGroups`, whose docblock calls itself "the ONE
// definition" consumed by both the Gantt and the canvas band. A second duration read-out is exactly
// the drift `bar-dates.ts` was created to end, one field along: this formatter already carries
// ADR-0070 M4's rule that a whole-day value prints the row's OWN `durationDays` rather than
// re-deriving it, and a fresh implementation would have re-learnt that by shipping `0 d`.
import { formatDurationCell } from '@/features/activities/model/duration-field';
import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { formatCalendarDate } from '@/lib/format-date';

/**
 * What the Gantt's identity/date grid says, for every surface that renders one.
 *
 * Shared between the on-screen panel and the print document so there is exactly ONE answer to
 * "what does the Start cell read?". Two copies would drift, and the printed programme is the
 * artefact people take into a meeting and hold the project to.
 *
 * Widths are per-surface (paper and a scrolling viewport want different ones), so they live with
 * their surface; only the semantics live here.
 */
export interface GanttColumn {
  key: GanttColumnKey;
  label: string;
  align?: 'right';
  /**
   * Whether the header offers this column as a sort.
   *
   * Absent means **yes** — every column predating ADR-0095 M5-T1 is sortable, and defaulting the
   * other way would have silently removed six sorts. `predecessors` is the first that is not: the
   * comparator is `GanttSortKey`-typed and a predecessor LIST has no order a planner would mean by
   * "sort by it". Declared rather than inferred from the key's type, because the two would drift
   * the moment a non-sortable column happened to share a name with a sort key.
   */
  sortable?: false;
  /**
   * The column exists only while the plan has swimlanes to show (swimlanes M4-T2), so the grid, the
   * `View ▾` chooser and the width arithmetic all skip it otherwise — and the printed programme
   * always does, which carries the standard columns. Absent means offered everywhere.
   */
  swimlanesOnly?: true;
  /**
   * The cell's text for an activity — also the accessible content, never derived from the bar.
   *
   * `source` is the same {@link BarDateSource} the bars are drawn from (ADR-0033), defaulting to
   * `early` so every EARLY-mode plan and every existing caller is unchanged. It is a **parameter
   * rather than a second date lookup** because the cells are the accessible carrier: this docblock
   * has always said the bar is decorative reinforcement, and until 2026-08-17 a VISUAL plan's Start
   * cell printed January beside a bar drawn in February — the contradiction visible on one screen
   * (`docs/TECH_DEBT.md` #135).
   */
  value: (
    activity: ActivitySummary,
    source?: BarDateSource,
    hoursPerDay?: number,
    predecessorNames?: readonly string[],
    swimlaneLabel?: string | null,
  ) => string;
}

/**
 * Every visual encoding on the chart has a text equivalent here. A screen-reader user reads dates
 * and float from these cells; the bar is decorative reinforcement, not the only carrier (spec
 * GV-3). That is what makes a bar chart usable without sight of it — and what makes the printed
 * version legible in black and white.
 */
export const GANTT_COLUMNS: readonly GanttColumn[] = [
  { key: 'code', label: 'Code', value: (a) => a.code ?? '—' },
  { key: 'name', label: 'Activity', value: (a) => a.name },
  {
    key: 'duration',
    label: 'Duration',
    align: 'right',
    /**
     * The field this epic centres on (spec F6), and the Gantt had no column for it at all — a
     * planner comparing two bars had to open each activity to learn which was longer.
     *
     * `hoursPerDay` is the activity's own calendar factor (ADR-0068), resolved by the HOST and
     * passed down, never looked up here: a pure column module has no business fetching calendars,
     * and ADR-0089 D2b makes host-resolution the rule for a cross-scope fact. Absent, the read-out
     * degrades to whole working days, which is also the not-yet-loaded state (ADR-0070).
     *
     * A milestone reads an em dash, not `0 d`. It genuinely has no duration, and ADR-0070 M4
     * records `0 d` being printed for real sub-day work — so the two states looked identical on the
     * one screen listing a plan's work. Printing `0 d` here would re-create that on a second screen.
     *
     * **A WBS summary and a Level-of-Effort read the duration the engine derived from their span**
     * (ADR-0197, closing `docs/TECH_DEBT.md` #375), not the stored one: that is `0` — the XER
     * importer writes it and recalculation never writes it back — so `0 d` beside an eleven-month
     * summary bar was a false statement. Where the engine has written none (an empty summary, an LOE
     * with no span, a plan not yet recalculated) the cell is an em dash. `formatDurationCell` owns
     * the rule; this print and screen column both read it through here.
     */
    value: (a, _source, hoursPerDay) => formatDurationCell(a, hoursPerDay),
  },
  {
    key: 'earlyStart',
    label: 'Start',
    value: (a, source) => {
      const { start } = barDatesFor(a, source);
      return start === null ? '—' : formatCalendarDate(start);
    },
  },
  {
    key: 'earlyFinish',
    label: 'Finish',
    value: (a, source) => {
      const { finish } = barDatesFor(a, source);
      return finish === null ? '—' : formatCalendarDate(finish);
    },
  },
  {
    key: 'progress',
    label: 'Done',
    align: 'right',
    value: (a) => `${String(a.percentComplete)}%`,
  },
  {
    // **`Float left`, reading `remainingFloat`** (M-E-T7). The bars in this grid are drawn on the
    // chosen basis, so the float that matches the picture is the slack left from where the bar IS
    // — not from where the network would have put it. The label changes in the same commit as the
    // field: a column headed `Float` that quietly starts measuring from a different origin is
    // unnoticeable, because the number is plausible either way. Total float is still exact and
    // still labelled as total on the editor's context strip.
    //
    // The `key` stays `totalFloat` so the persisted column choice in a planner's URL survives
    // (`gantt-view-state.ts`) — renaming it would silently drop the column for anyone holding a
    // bookmark, which is a worse trade than a key that no longer matches its label.
    key: 'totalFloat',
    label: 'Float left',
    align: 'right',
    value: (a) => (a.remainingFloat === null ? '—' : `${a.remainingFloat}d`),
  },
  {
    key: 'predecessors',
    label: 'Predecessors',
    sortable: false,
    /**
     * The logic, as text in the grid (M5-T1).
     *
     * The same fact the row's `sr-only` sentence carries and the arrows draw — from the SAME
     * `predecessorNamesBySuccessor` index, passed in rather than recomputed, because a second
     * answer to "what does this follow?" is the drift `bar-dates.ts` and `routeOrthogonal` were
     * both created to end. Here it is visible rather than screen-reader-only, which is the point:
     * a printed programme carrying its own logic needs no second document beside it.
     *
     * Off by default (`DEFAULT_HIDDEN_COLUMNS`) — it is the widest column, and a chart that grew
     * one overnight for every existing plan is a change nobody asked for.
     */
    value: (_a, _source, _hoursPerDay, predecessorNames) =>
      predecessorNames === undefined || predecessorNames.length === 0
        ? '—'
        : predecessorNames.join(', '),
  },
  {
    key: 'swimlane',
    label: 'Swimlane',
    sortable: false,
    swimlanesOnly: true,
    /**
     * The swimlane the activity is filed in, resolved by the HOST and passed in (swimlanes M4-T2):
     * membership is the plan's swimlane list plus the source, and a pure column module has no business
     * reading either. An em dash means none, as the Parent column and the table's Swimlane read.
     */
    value: (_a, _source, _hoursPerDay, _predecessorNames, swimlaneLabel) => swimlaneLabel ?? '—',
  },
];

/**
 * The variance readout, shown only when a baseline is active. Signed and unit-suffixed so the
 * direction is unambiguous in text — a ghost bar alone says "different", not "later" (spec GV-3:
 * every visual encoding needs a text equivalent).
 *
 * It measures the **start** and nothing else, so zero reads `0d`, a number under the "Start vs
 * baseline" header, and not "On plan": that read as a verdict on the whole activity, and an activity
 * that started on time and overran said it too (`docs/TECH_DEBT.md` #591).
 */
export function varianceText(row: BaselineVarianceRow | undefined): string {
  // No row at all is NOT the same fact as "added since the baseline". The API returns a row per
  // activity when a baseline is active, so an absent one means we were not told — and claiming
  // "New" for it would invent a comparison we do not have.
  if (row === undefined) return '—';
  if (!row.inBaseline) return 'New';
  const days = row.startVarianceDays;
  if (days === null) return '—';
  if (days === 0) return '0d';
  return days > 0 ? `+${days}d late` : `${Math.abs(days)}d early`;
}

/**
 * The text one **editable cell** currently reads, keyed by its cell key rather than its column.
 *
 * There is exactly one answer to "what does this cell say", and both the seed (when a planner opens
 * a cell) and the reseed (when the row changes underneath an untouched one) have to use it. Two
 * spellings would produce a cell that opens showing one value and silently swaps to another the
 * first time the plan recalculates — which is the ADR-0065 `routeOrthogonal` argument at its
 * smallest and nastiest, because the swap only happens on a timer.
 *
 * Returns `null` for a key with no column, so a caller cannot accidentally seed from nothing.
 */
export function ganttCellText(
  key: string,
  activity: ActivitySummary,
  source: BarDateSource | undefined,
  hoursPerDay: number | undefined,
  predecessorNames?: readonly string[],
): string | null {
  const column = GANTT_COLUMNS.find((c) => c.key === key);
  if (column === undefined) return null;
  return column.value(activity, source, hoursPerDay, predecessorNames);
}

/**
 * Each column's label, keyed — for surfaces that name a column without drawing it (the `View ▾`
 * chooser, M5-T1).
 *
 * **Derived from {@link GANTT_COLUMNS}, never a second list.** A hand-written record here would be
 * a second vocabulary for the same six things, and the chooser would go on saying "Float" for a
 * column the grid had renamed — the exact drift this module was extracted to end for cell text.
 */
/**
 * Keyed by {@link GanttColumnKey}, not by `string`.
 *
 * With a `string` key a lookup by a real column key could silently return `undefined` and the
 * chooser would render a blank checkbox label — and nothing would fail, because `string` accepts
 * every key including the ones no column has. The narrow type makes "every column has a label" a
 * compile-time fact instead of a property of `GANTT_COLUMNS` that happens to hold today.
 */
export const GANTT_COLUMN_LABELS: Readonly<Record<GanttColumnKey, string>> = Object.fromEntries(
  GANTT_COLUMNS.map((c) => [c.key, c.label]),
) as Readonly<Record<GanttColumnKey, string>>;
