import { csvCell } from '@repo/interchange';
import { ACTIVITY_TYPE_LABELS, type ActivitySummary } from '@repo/types';

import { ACTIVITY_STATUS_LABELS } from '@/lib/activity-status-labels';
import { barDatesFor, type BarDateSource } from '@/lib/bar-dates';
import { CONSTRAINT_TYPE_LABELS } from '@/lib/constraint-format';
import { formatMoney } from '@/lib/format-money';
import { statedDuration } from '@/lib/stated-duration';

/**
 * The pure, DOM-free **Schedule CSV** serialiser for the TSLD export deliverables (spec
 * `docs/specs/export-print/`). Like `render/lenses.ts` it has no canvas,
 * React or data-fetching dependency — it only projects the already-shipped `ActivitySummary` columns
 * the activities table consumes into an Excel-friendly, injection-safe CSV, so it is exhaustively
 * unit-tested. `use-tsld-toolbar-context` wires it into `downloadBlob` + the announcer.
 *
 * `Start`/`Finish` read `lib/bar-dates.ts`'s own placed-basis derivation (`docs/TECH_DEBT.md` #357)
 * — the same picker the canvas and the Gantt read — rather than restating its rule; the labelled
 * `Early start`/`Early finish` columns are kept unchanged for the analyses.
 *
 * Format contract (§2 Validation / §Success criteria): one header row + one row per activity in the
 * activities-table column order; ISO `YYYY-MM-DD` dates; integer floats/durations; booleans `Yes`/`No`;
 * `null` → blank cell; money via `lib/format-money` (blank when the API projected `null` — cost fields
 * are already `null` for non-`cost:read` callers, so the CSV cannot leak them); **RFC-4180** quoting;
 * an **OWASP formula-injection** guard on every cell; and a leading **UTF-8 BOM** so Excel reads UTF-8.
 */

/** Which activity set the export covers (CQ-3): the whole plan, or just the lens-narrowed subset. */
export type ExportScope = 'all' | 'matching';

/** The leading UTF-8 byte-order mark — Excel reads a `.csv` as UTF-8 only when it is present, so
 * non-ASCII activity names don't mojibake (§Success criteria). */
export const CSV_BOM = '\uFEFF';

/** RFC-4180 uses CRLF line endings between records. */
const CSV_NEWLINE = '\r\n';

/** The context a column cell may read beyond the activity itself — the client-side WBS-parent resolver
 * (the parent activity's code/name, looked up from `parentId` by the caller who holds the full list). */
export interface CsvCellContext {
  resolveWbsParent: (parentId: string | null) => string;
}

/** One CSV column: a header plus a pure projection of an activity (and the shared {@link CsvCellContext})
 * to a raw string cell (pre-quoting). */
export interface ScheduleColumn {
  header: string;
  /** The cell is a number the app made, never typed text, so a leading minus is a sign and not a formula. */
  numeric?: true;
  cell: (activity: ActivitySummary, ctx: CsvCellContext) => string;
}

/** An engine-owned integer (float / duration) as a string, or blank when it is `null` (uncalculated). */
function intCell(value: number | null): string {
  return value === null ? '' : String(value);
}

/** An ISO date as-is (already `YYYY-MM-DD`), or blank when it is `null` (uncalculated / unset). */
function dateCell(value: string | null): string {
  return value ?? '';
}

/**
 * **The basis the `Start`/`Finish` columns read** (`docs/TECH_DEBT.md` #357).
 *
 * Since the scheduling-mode collapse (ADR-0148) every bar on the canvas is drawn from
 * `visualEffective*` — `lib/bar-dates.ts`'s `'visual'` source, the same one `barDateSourceFor`
 * resolves to whenever the read-only Late-start overlay is off. The CSV has no overlay toggle to
 * read, and "the dates the canvas draws" is a statement about the plan as PLACED, not about an
 * analysis overlay — so the export fixes on `'visual'` rather than threading a toggle state through
 * a pure, DOM-free serialiser. `Early start`/`Early finish` are kept unchanged, reading `'early'`
 * exactly as before (`earlyStart`/`earlyFinish` directly) — the network basis `bar-dates.ts` reserves
 * for the analyses (DCMA, float paths, baseline variance), never the placed picture.
 */
const CSV_BAR_DATE_SOURCE: BarDateSource = 'visual';

/** A conditionally-projected money amount (minor units): blank when `null` (unset OR the caller lacked
 * `cost:read`, so nothing leaks), else the plain grouped-decimal `format-money` rendering. */
function moneyCell(minorUnits: number | null): string {
  return minorUnits === null ? '' : formatMoney(minorUnits, null);
}

/**
 * The Schedule CSV columns. This is a deliberate **planner/QS-oriented superset** of the responsive
 * `ActivitiesTable.tsx` column set — NOT sourced from it and NOT kept in parity: the table folds or
 * omits columns for on-screen density, whereas the CSV adds the fields a spreadsheet consumer wants
 * regardless (Status, Free float, the Constraint type/date split, the WBS parent, and Budgeted/Actual
 * expense). Treat the two column sets as independent by design — do not "re-sync" the CSV to the table.
 * Each cell is a pure projection of a shipped `ActivitySummary` field. Only the WBS-parent column reads
 * the {@link CsvCellContext}; the rest take one argument (fewer-param functions assign cleanly to the
 * two-param `cell` type).
 *
 * **`Start`/`Finish` carry the placed basis; `Early start`/`Early finish` stay the network basis**
 * (`docs/TECH_DEBT.md` #357). They are two different questions — "where is this bar drawn" against
 * "what does the network say is earliest" — and both are kept: a planner who exports to hand a
 * programme upward wants the first, and the analysis columns already in this file (Total float,
 * Late start/finish, Critical) are all read on the second. `Start`/`Finish` lead the date columns
 * because they are the ones matching the diagram a reader just looked at.
 */
export const SCHEDULE_COLUMNS: readonly ScheduleColumn[] = [
  { header: 'Code', cell: (a) => a.code ?? '' },
  { header: 'Name', cell: (a) => a.name },
  { header: 'Type', cell: (a) => ACTIVITY_TYPE_LABELS[a.type] },
  {
    // A summary's and a level-of-effort's stored duration is `0`, which is not their length; they state
    // the engine-derived span, blank where the engine wrote none (ADR-0197, the column's own
    // uncalculated convention above). Every other type keeps the stored figure.
    header: 'Duration (days)',
    numeric: true,
    cell: (a) => {
      const stated = statedDuration(a);
      return stated === null ? '' : String(stated.durationDays);
    },
  },
  { header: 'Status', cell: (a) => ACTIVITY_STATUS_LABELS[a.status] },
  { header: '% complete', numeric: true, cell: (a) => String(a.percentComplete) },
  { header: 'Start', cell: (a) => dateCell(barDatesFor(a, CSV_BAR_DATE_SOURCE).start) },
  { header: 'Finish', cell: (a) => dateCell(barDatesFor(a, CSV_BAR_DATE_SOURCE).finish) },
  { header: 'Early start', cell: (a) => dateCell(a.earlyStart) },
  { header: 'Early finish', cell: (a) => dateCell(a.earlyFinish) },
  { header: 'Late start', cell: (a) => dateCell(a.lateStart) },
  { header: 'Late finish', cell: (a) => dateCell(a.lateFinish) },
  { header: 'Total float', numeric: true, cell: (a) => intCell(a.totalFloat) },
  { header: 'Free float', numeric: true, cell: (a) => intCell(a.freeFloat) },
  { header: 'Critical', cell: (a) => (a.isCritical ? 'Yes' : 'No') },
  {
    header: 'Constraint type',
    cell: (a) => (a.constraintType ? CONSTRAINT_TYPE_LABELS[a.constraintType] : ''),
  },
  { header: 'Constraint date', cell: (a) => dateCell(a.constraintDate) },
  { header: 'WBS parent', cell: (a, ctx) => ctx.resolveWbsParent(a.parentId) },
  { header: 'Budgeted expense', numeric: true, cell: (a) => moneyCell(a.budgetedExpense) },
  { header: 'Actual expense', numeric: true, cell: (a) => moneyCell(a.actualExpense) },
];

/** Join one row's raw cells into an RFC-4180 record (each cell neutralised + quoted). */
function csvRow(cells: readonly string[]): string {
  return cells.map(csvCell).join(',');
}

const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/;

/**
 * Programme order: each WBS summary followed by what it holds, and within one, by start, then finish,
 * then code. The list arrives in no order a reader would recognise, and the file kept it.
 */
export function inProgrammeOrder(activities: readonly ActivitySummary[]): ActivitySummary[] {
  const ids = new Set(activities.map((a) => a.id));
  const childrenOf = new Map<string | null, ActivitySummary[]>();
  for (const activity of activities) {
    const parent =
      activity.parentId !== null && ids.has(activity.parentId) ? activity.parentId : null;
    const list = childrenOf.get(parent);
    if (list === undefined) childrenOf.set(parent, [activity]);
    else list.push(activity);
  }
  // An undated activity goes last among its siblings, not first.
  const key = (a: ActivitySummary): string => {
    const { start, finish } = barDatesFor(a, CSV_BAR_DATE_SOURCE);
    return `${start ?? '9999'}|${finish ?? '9999'}|${a.code ?? ''}|${a.id}`;
  };
  const ordered: ActivitySummary[] = [];
  const visit = (parent: string | null): void => {
    const keyed = (childrenOf.get(parent) ?? []).map((a) => [key(a), a] as const);
    keyed.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    for (const [, activity] of keyed) {
      ordered.push(activity);
      visit(activity.id);
    }
  };
  visit(null);
  return ordered;
}

/**
 * Build the Schedule CSV string for a plan's activities. When `scope` is `'matching'` and an `isMatching`
 * predicate is supplied, only the matching (lens-narrowed) activities are written (CQ-3); otherwise every
 * activity is. `resolveWbsParent` resolves the WBS-parent column client-side from the caller's full list.
 * The result leads with the UTF-8 BOM and uses CRLF records — ready to hand straight to a `text/csv` blob.
 */
export function buildScheduleCsv(
  activities: readonly ActivitySummary[],
  options: {
    scope: ExportScope;
    resolveWbsParent: (parentId: string | null) => string;
    /** Predicate marking the lens-narrowed subset; consulted only when `scope` is `'matching'`. */
    isMatching?: ((activity: ActivitySummary) => boolean) | undefined;
  },
): string {
  const { scope, resolveWbsParent, isMatching } = options;
  const rows =
    scope === 'matching' && isMatching
      ? inProgrammeOrder(activities).filter((a) => isMatching(a))
      : inProgrammeOrder(activities);
  const ctx: CsvCellContext = { resolveWbsParent };

  const lines: string[] = [csvRow(SCHEDULE_COLUMNS.map((column) => column.header))];
  for (const activity of rows) {
    lines.push(
      SCHEDULE_COLUMNS.map((column) => {
        const value = column.cell(activity, ctx);
        // The formula guard puts an apostrophe before a minus, which turned negative float into text a
        // spreadsheet could not add up. Only a plain number is let past it.
        return column.numeric === true && PLAIN_NUMBER.test(value) ? value : csvCell(value);
      }).join(','),
    );
  }
  return CSV_BOM + lines.join(CSV_NEWLINE);
}
