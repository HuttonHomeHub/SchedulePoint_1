import type {
  ActivitySummary,
  BaselineVarianceRow,
  DependencySummary,
  VarianceBasis,
} from '@repo/types';

import './GanttPrintSurface.css';

import { barLabelMode, constraintBadge } from '../layout/bar-annotations';
import { barGeometry, baselineGeometry, chartAnchor, fitPxPerDay } from '../layout/bar-geometry';
import { shownColumns } from '../layout/column-widths';
import { varianceText, type GanttColumn } from '../layout/grid-columns';
import { predecessorNamesBySuccessor } from '../layout/link-paths';
import {
  fitPrintCodeColumns,
  omittedCodesSentence,
  PRINT_CODE_COLUMN_WIDTH,
} from '../layout/print-code-fit';
import {
  buildRows,
  rowId,
  rowsDateSpan,
  DEFAULT_GANTT_SORT,
  type GanttActivityRow,
  type GanttBucketRow,
} from '../layout/row-model';
import { buildRulerTicks, buildWeekTicks } from '../layout/ruler-ticks';
import type { GanttColumnKey } from '../model/gantt-view-state';

import { daysBetween } from '@/features/tsld/render/working-time';
import type { BarDateSource } from '@/lib/bar-dates';
import { codeCellText, type CodeColumn } from '@/lib/code-columns';
import { mountPrintDocument, type PrintDocumentDeps } from '@/lib/print-document';

/**
 * The **printed programme** — the Gantt as a paper document (ADR-0059 M4).
 *
 * Three things make this a separate surface rather than a print stylesheet over the live panel:
 *
 * 1. **Nothing is virtualized.** The panel keeps ~40 rows in the DOM; printing that would emit a
 *    programme silently truncated to a scroll position. Here every row is rendered.
 * 2. **The scale fits the page**, not the viewport ({@link fitPxPerDay}). A sheet of paper cannot
 *    be panned, so a printed chart showing a window of the plan would be a document that quietly
 *    omits work.
 * 3. **It is a real `<table>`.** Browsers repeat a `<thead>` on every printed page natively — which
 *    is how the column headings and the time ruler come back at the top of page four, without a
 *    line of pagination code.
 *
 * Colours are forced light and hard-coded, the documented print exception (see the companion CSS):
 * a `@media print` sheet cannot read a runtime token, and paper wants dark ink on white whatever
 * theme the app is in.
 */

/**
 * Total document width in CSS pixels. Sized for A4/Letter **landscape** at 96 dpi inside the 12 mm
 * margins the stylesheet sets (297 mm − 24 mm ≈ 1032 px), with room to spare so a slightly
 * different paper size does not clip the last column.
 */
export const PRINT_DOCUMENT_WIDTH = 980;

/** Print row height. Tighter than the screen's 32 px — more of the programme per sheet. */
const PRINT_ROW_HEIGHT = 20;

/** Height of the ruler band inside the repeating table header. */
const PRINT_RULER_HEIGHT = 26;

/** Room a month's name needs on paper; one that would run off the page is left off. */
const PRINT_MONTH_LABEL_WIDTH = 42;

/** Print column widths, keyed to the shared `GANTT_COLUMNS` semantics. */
const PRINT_COLUMN_WIDTHS: Record<string, number> = {
  code: 60,
  name: 180,
  earlyStart: 72,
  earlyFinish: 72,
  progress: 40,
  totalFloat: 44,
  /**
   * **Wider than the 72 px default, because it is the widest column and it is a LIST.**
   *
   * It had no entry here at all while it printed an em dash on every row (`docs/TECH_DEBT.md`
   * #217), so the fallback was never wrong about anything. The first photograph after the names
   * arrived showed `Site setup & h…` and `Excavate to fo…` — a column made to carry the
   * programme's logic, truncating it. 132 px holds two short names or one long one; beyond that it
   * truncates honestly, and the chart pays for every pixel taken (`chartPx = PRINT_DOCUMENT_WIDTH
   * - gridWidth`), which is why it is not wider still.
   */
  predecessors: 132,
};

const PRINT_VARIANCE_WIDTH = 66;

const printColumnWidth = (key: string): number => PRINT_COLUMN_WIDTHS[key] ?? 72;

export interface GanttPrintSurfaceProps {
  /** The document title — the plan name. */
  title: string;
  /** The subtitle line — the "as of" data date. */
  subtitle: string;
  activities: readonly ActivitySummary[];
  varianceByActivityId?: ReadonlyMap<string, BaselineVarianceRow> | undefined;
  /**
   * Which dates the variance figures compare (`placement-baseline-variance`, amending
   * ADR-0025, US-2) — undefined when `varianceByActivityId` is absent/empty (nothing is
   * printed to name), and otherwise the active baseline's `meta.basis`. Paper has no
   * tooltip, so the legend states it in words rather than leaving a reader to assume early
   * dates.
   */
  varianceBasis?: VarianceBasis | null | undefined;
  /**
   * Which persisted dates draw each bar (ADR-0033) — the same value the live panel gets. A printed
   * programme is the artefact that leaves the building and gets read in a progress meeting, so it
   * drawing a VISUAL plan from the early columns is the worse half of `docs/TECH_DEBT.md` #135:
   * nobody in that room can compare it against the diagram.
   */
  barDateSource?: BarDateSource;
  /** The plan's data date, drawn down the chart. */
  dataDateIso?: string | null | undefined;
  /** The activity's working-hours factor for the Duration column — host-resolved, as on screen. */
  hoursPerDayFor?: (activity: ActivitySummary) => number | undefined;
  /**
   * The columns to print, already filtered — **required, with no default**.
   *
   * Paper follows the reader's column choice, which is the ADR-0103 / `docs/TECH_DEBT.md` #167 rule
   * for the exported diagram applied one artefact along: the deliverable is MY document, not a
   * fixed one. It matters most for `predecessors`, which the screen hides by default precisely
   * because it is the widest column — so a paper document that printed it regardless would grow a
   * column of names overnight for every existing plan, which is the change that column's own
   * docblock says nobody asked for.
   *
   * **Required rather than defaulted, and that is the lesson of the defect below.** Either default
   * is wrong for somebody, and a silently-omitted optional parameter is exactly how the
   * `predecessorNames` bug shipped. The compiler now makes a caller say what the reader chose —
   * the ADR-0070 `hoursPerDay` pattern, for the same reason.
   */
  columns: readonly GanttColumn[];
  /**
   * The plan's dependency edges — **required**, and the fix for `docs/TECH_DEBT.md` #217.
   *
   * The `predecessors` column's `value` takes a fourth argument and this file passed three, so
   * `predecessorNames` was `undefined` and every printed row read `—`: paper asserted, in a column
   * of its own, that a linked programme has no logic. It typechecked because the parameter is
   * optional, and it survived because nothing had ever photographed the printed programme.
   *
   * Derived here through the SAME `predecessorNamesBySuccessor` the panel uses, so screen and paper
   * cannot answer "what does this follow?" differently — the one-implementation argument
   * `link-paths.ts` and `bar-dates.ts` were both created to settle.
   */
  dependencies: readonly DependencySummary[];
  /**
   * The code columns the reader has switched on, **resolved to names** and in on-screen order —
   * **required, with no default**, for the reason `columns` and `dependencies` are (#135, #217): an
   * optional input is how a threaded-but-dead column ships. The surface prints as many as leave the
   * chart {@link PRINT_CHART_MIN} px and names the rest on one line under it (`print-code-fit.ts`).
   *
   * Every column here is `ready`: paper never carries "Loading…", "Unavailable" or an id, and the
   * toolbar refuses to print rather than pass a column whose values it could not load.
   */
  codeColumns: readonly CodeColumn[];
}

export function GanttPrintSurface({
  title,
  subtitle,
  activities,
  barDateSource,
  dataDateIso,
  hoursPerDayFor,
  varianceByActivityId,
  varianceBasis,
  columns,
  dependencies,
  codeColumns,
}: GanttPrintSurfaceProps): React.ReactElement {
  // Printing is a snapshot, so the document takes the default order rather than whatever the
  // on-screen grid happened to be sorted by: a WBS-ordered programme is what a progress meeting
  // reads, and it is reproducible between two people printing the same plan.
  // The bucket prints too (WBS improvements M3). A programme whose grouping differs from the
  // screen it was printed from is the kind of divergence a progress meeting discovers out loud;
  // the collapse set is empty here, so every member prints under it.
  // Built once for the document, never per row — the measured reason in
  // `predecessorNamesBySuccessor`'s own docblock, where filtering per row cost 128,000 comparisons
  // a render. A printed programme renders every row rather than ~40, so the shape matters more here
  // than on the screen that found it.
  const predecessorNames = predecessorNamesBySuccessor(dependencies);
  const rows = buildRows(activities, DEFAULT_GANTT_SORT, new Set(), {
    unassignedBucket: true,
    barDateSource,
  });
  const span = rowsDateSpan(rows, barDateSource);

  const showVariance = varianceByActivityId !== undefined && varianceByActivityId.size > 0;
  // Names which dates the ghost bar and the "Start vs baseline" column compare
  // (`placement-baseline-variance`, US-2) — only worth stating when variance is actually
  // printed, and only when the caller knows the answer (an absent `basis`, an older API
  // image mid rolling-update, ADR-0047, says nothing rather than guessing).
  const basisSuffix = showVariance && varianceBasis === 'PLACED' ? ' (placed dates)' : '';
  const standardWidth = columns.reduce((sum, c) => sum + printColumnWidth(c.key), 0);
  const varianceWidth = showVariance ? PRINT_VARIANCE_WIDTH : 0;
  const { printed: printedCodes, omitted: omittedCodes } = fitPrintCodeColumns(
    PRINT_DOCUMENT_WIDTH,
    standardWidth,
    varianceWidth,
    codeColumns,
  );
  const omittedSentence = omittedCodesSentence(omittedCodes.map((c) => c.label));
  const gridWidth = standardWidth + printedCodes.length * PRINT_CODE_COLUMN_WIDTH + varianceWidth;
  const chartPx = PRINT_DOCUMENT_WIDTH - gridWidth;

  const anchor = span === null ? null : chartAnchor(span);
  const pxPerDay = span === null ? 0 : fitPxPerDay(span, chartPx);
  const ticks = anchor === null ? [] : buildRulerTicks(anchor, chartPx, pxPerDay);
  const weeks = anchor === null ? [] : buildWeekTicks(anchor, chartPx, pxPerDay);
  // One line per named month through every row, as on screen.
  const gridlines = ticks.filter((tick) => tick.major && tick.label !== '').map((tick) => tick.x);
  const dataDateOffset =
    anchor === null || dataDateIso === null || dataDateIso === undefined
      ? null
      : daysBetween(anchor, dataDateIso) * pxPerDay;
  const dataDateX =
    dataDateOffset !== null && dataDateOffset >= 0 && dataDateOffset <= chartPx
      ? dataDateOffset
      : null;

  return (
    <div className="gantt-print-root" data-testid="gantt-print-surface">
      <h1 className="gantt-print-title">{title}</h1>
      <p className="gantt-print-subtitle">{subtitle}</p>

      {anchor === null ? (
        // Rows may exist, but with no computed dates there is no chart to draw. Saying so beats
        // printing an empty grid that reads as "the plan is empty".
        <p className="gantt-print-empty">
          {rows.length === 0
            ? 'This plan has no activities.'
            : 'This plan has not been calculated, so it has no dates to chart.'}
        </p>
      ) : (
        <>
          <table className="gantt-print-table" style={{ width: PRINT_DOCUMENT_WIDTH }}>
            {/* `thead` is what makes pagination free: browsers repeat it on every printed page, so
                page four still says which column is Finish and where March is. */}
            <thead>
              <tr>
                {columns.map((column) => (
                  <th
                    key={column.key}
                    scope="col"
                    className={column.align === 'right' ? 'gantt-print-right' : undefined}
                    style={{ width: printColumnWidth(column.key) }}
                  >
                    {column.label}
                  </th>
                ))}
                {printedCodes.map((column) => (
                  <th
                    key={`code:${column.key}`}
                    scope="col"
                    // Inline like the standard columns' widths: `fitPrintCodeColumns` counted exactly this
                    // many pixels per code column when it decided how many fit.
                    style={{ width: PRINT_CODE_COLUMN_WIDTH }}
                  >
                    {column.label}
                  </th>
                ))}
                {showVariance ? (
                  <th
                    scope="col"
                    className="gantt-print-right"
                    style={{ width: PRINT_VARIANCE_WIDTH }}
                  >
                    Start vs baseline
                  </th>
                ) : null}
                <th scope="col" style={{ width: chartPx }}>
                  <div className="gantt-print-ruler" style={{ height: PRINT_RULER_HEIGHT }}>
                    {ticks.map((tick) => (
                      <span
                        key={`${tick.major ? 'm' : 'd'}-${tick.x}`}
                        className={
                          tick.major && tick.label !== ''
                            ? 'gantt-print-tick-major'
                            : 'gantt-print-tick-day'
                        }
                        style={{ left: tick.x }}
                      >
                        {tick.label !== '' && tick.x + PRINT_MONTH_LABEL_WIDTH <= chartPx ? (
                          <span className="gantt-print-tick-label">{tick.label}</span>
                        ) : null}
                      </span>
                    ))}
                    {weeks.map((week) => (
                      <span
                        key={`w-${week.x}`}
                        className="gantt-print-tick-week"
                        style={{ left: week.x }}
                      >
                        {week.label}
                      </span>
                    ))}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) =>
                row.kind === 'bucket' ? (
                  <PrintBucketRow
                    key={rowId(row)}
                    row={row}
                    chartPx={chartPx}
                    showVariance={showVariance}
                    columnCount={columns.length + printedCodes.length}
                  />
                ) : (
                  <PrintRow
                    key={rowId(row)}
                    row={row}
                    anchorIso={anchor}
                    pxPerDay={pxPerDay}
                    barDateSource={barDateSource}
                    hoursPerDayFor={hoursPerDayFor}
                    chartPx={chartPx}
                    gridlines={gridlines}
                    dataDateX={dataDateX}
                    variance={varianceByActivityId?.get(rowId(row))}
                    showVariance={showVariance}
                    columns={columns}
                    codeColumns={printedCodes}
                    predecessorNames={predecessorNames}
                  />
                ),
              )}
            </tbody>
          </table>

          {/* On paper, colour may not survive at all. The legend names what each mark means so a
              black-and-white photocopy is still readable (WCAG 1.4.1 in spirit — the printed page
              has no hover, no tooltip and no fallback). */}
          <p className="gantt-print-legend">
            <span className="gantt-print-swatch gantt-print-bar" /> To do
            <span className="gantt-print-swatch gantt-print-bar">
              <span className="gantt-print-progress" style={{ width: '100%' }} />
            </span>{' '}
            Done
            <span className="gantt-print-swatch gantt-print-bar gantt-print-critical" /> Critical
            <span className="gantt-print-swatch gantt-print-ghost" /> Baseline{basisSuffix}
            <span className="gantt-print-swatch gantt-print-diamond" /> Milestone
          </p>
          {omittedSentence === null ? null : (
            <p className="gantt-print-omitted">{omittedSentence}</p>
          )}
        </>
      )}
    </div>
  );
}

interface PrintRowProps {
  row: GanttActivityRow;
  anchorIso: string;
  pxPerDay: number;
  barDateSource: BarDateSource | undefined;
  hoursPerDayFor: ((activity: ActivitySummary) => number | undefined) | undefined;
  chartPx: number;
  /** Where the month lines and the data date cross the row, in chart pixels. */
  gridlines: readonly number[];
  dataDateX: number | null;
  variance: BaselineVarianceRow | undefined;
  showVariance: boolean;
  columns: readonly GanttColumn[];
  codeColumns: readonly CodeColumn[];
  predecessorNames: ReadonlyMap<string, readonly string[]>;
}

function PrintRow({
  row,
  anchorIso,
  pxPerDay,
  barDateSource,
  hoursPerDayFor,
  chartPx,
  gridlines,
  dataDateX,
  variance,
  showVariance,
  columns,
  codeColumns,
  predecessorNames,
}: PrintRowProps): React.ReactElement {
  const { activity, depth } = row;
  const isStage = activity.type === 'WBS_SUMMARY';
  const geometry = barGeometry(activity, anchorIso, pxPerDay, barDateSource);
  // The same annotations the screen draws (M5 legibility). The spec calls bar labels "the largest
  // single legibility win in a PRINTED programme" — a chart whose bars are anonymous sends the
  // reader's eye back across the page to the grid for every one — so this is the surface they were
  // adopted for, and rendering them on screen and not here would have missed the point.
  const badge = constraintBadge(activity);
  const labelMode =
    geometry === null || geometry.milestone
      ? 'none'
      : barLabelMode({
          chartPx,
          barRight: geometry.x + geometry.width,
          labelChars: activity.name.length + (badge === null ? 0 : 2),
        });
  const ghost =
    showVariance && variance !== undefined
      ? baselineGeometry(variance, anchorIso, pxPerDay, activity.type)
      : null;

  return (
    <tr
      style={{ height: PRINT_ROW_HEIGHT }}
      className={
        isStage
          ? depth === 0
            ? 'gantt-print-stage-top'
            : 'gantt-print-stage'
          : activity.isCritical
            ? 'gantt-print-critical-row'
            : undefined
      }
    >
      {columns.map((column) => (
        <td
          key={column.key}
          className={column.align === 'right' ? 'gantt-print-right' : undefined}
          // The name carries the indent, as on screen. On the narrow Code column it cut the codes short.
          style={column.key === 'name' ? { paddingLeft: 4 + depth * 10 } : undefined}
        >
          <span className={isStage ? 'gantt-print-summary' : undefined}>
            {column.value(
              activity,
              barDateSource,
              hoursPerDayFor?.(activity),
              predecessorNames.get(activity.id),
            )}
          </span>
        </td>
      ))}
      {codeColumns.map((column) => (
        <td key={`code:${column.key}`}>
          <span className={isStage ? 'gantt-print-summary' : undefined}>
            {codeCellText(column, activity)}
          </span>
        </td>
      ))}
      {showVariance ? <td className="gantt-print-right">{varianceText(variance)}</td> : null}
      <td className="gantt-print-chart" style={{ width: chartPx }}>
        {gridlines.map((x) => (
          <span key={x} className="gantt-print-gridline" style={{ left: x }} />
        ))}
        {dataDateX === null ? null : (
          <span className="gantt-print-data-date" style={{ left: dataDateX }} />
        )}
        {ghost === null ? null : (
          <span className="gantt-print-ghost" style={{ left: ghost.x, width: ghost.width }} />
        )}
        {geometry === null ? null : geometry.milestone ? (
          <>
            <span
              className={
                activity.isCritical
                  ? 'gantt-print-diamond gantt-print-diamond-critical'
                  : 'gantt-print-diamond'
              }
              style={{ left: geometry.x }}
            />
            {barLabelMode({
              chartPx,
              barRight: geometry.x + 7,
              labelChars: activity.name.length,
            }) === 'name' ? (
              <span className="gantt-print-bar-label" style={{ left: geometry.x + 7 }}>
                {activity.name}
              </span>
            ) : null}
          </>
        ) : (
          <>
            {geometry.floatWidth > 0 ? (
              <span
                className="gantt-print-float"
                style={{ left: geometry.x + geometry.width, width: geometry.floatWidth }}
              />
            ) : null}
            <span
              className={[
                'gantt-print-bar',
                activity.isCritical ? 'gantt-print-critical' : '',
                isStage && !activity.isCritical ? 'gantt-print-summary-bar' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              style={{ left: geometry.x, width: geometry.width }}
            >
              {geometry.progress > 0 ? (
                <span
                  className="gantt-print-progress"
                  style={{ width: `${geometry.progress * 100}%` }}
                />
              ) : null}
            </span>
            {labelMode === 'name' ? (
              <span
                className="gantt-print-bar-label"
                style={{ left: geometry.x + geometry.width + 6 }}
              >
                {badge === null ? null : <span className="gantt-print-badge">{badge.glyph} </span>}
                {activity.name}
              </span>
            ) : badge === null ? null : (
              <span
                className="gantt-print-badge gantt-print-bar-label"
                style={{ left: geometry.x + geometry.width + 4 }}
              >
                {badge.glyph}
              </span>
            )}
          </>
        )}
      </td>
    </tr>
  );
}

export interface PrintGanttInput {
  /** The plan name (the print document title). */
  title: string;
  /** The subtitle line (e.g. "As of 2026-07-20"). */
  subtitle: string;
  activities: readonly ActivitySummary[];
  varianceByActivityId?: ReadonlyMap<string, BaselineVarianceRow> | undefined;
  /**
   * Which dates the variance figures compare (`placement-baseline-variance`, US-2) — the
   * active baseline's `meta.basis`, so the legend can name it alongside the ghost swatch.
   */
  varianceBasis?: VarianceBasis | null | undefined;
  /**
   * Which persisted dates the bars are drawn from (ADR-0033).
   *
   * **This was the half TECH_DEBT #135's fix missed.** `GanttPrintSurface` gained the prop and this
   * input type did not, so the only production caller could not pass it and never did — the props
   * were threaded and dead, while the commit that added them cited the printed programme as the
   * reason ("nobody in a progress meeting can check it against the diagram"). Found by the M6
   * test-engineering gate; an ADR-0076 Class 3 claim in my own commit message, which said the
   * source was threaded through the print surface when only its signature was.
   */
  barDateSource?: BarDateSource | undefined;
  dataDateIso?: string | null | undefined;
  /** The Duration column's per-activity day factor (ADR-0068), for the same reason. */
  hoursPerDayFor?: ((activity: ActivitySummary) => number | undefined) | undefined;
  /**
   * The columns the reader has switched OFF — **required**, and this is the seam where paper is
   * told what they chose. The filtering happens here rather than in the surface so the policy has
   * exactly one home.
   *
   * The two fields below are required while every other field on this type is optional, and that
   * asymmetry is deliberate. Read `barDateSource`'s docblock above: props threaded onto the surface
   * while this input type stayed silent is how #135's fix went dead, and `dependencies` is the SAME
   * failure a second time in the same file (#217) — the surface's `predecessors` column has taken a
   * fourth argument since it shipped and this entry point never had one to give it. Optional is what
   * both defects have in common, so these are not.
   */
  hiddenColumns: ReadonlySet<GanttColumnKey>;
  /** The plan's dependency edges, so the Predecessors column has something to print (#217). */
  dependencies: readonly DependencySummary[];
  /**
   * The switched-on code columns with their values already resolved — **required**, the third field
   * on this type that is, for the reason above. Resolving them is the caller's (it awaits the values
   * and refuses to print when a type cannot be loaded); this entry point only prints what it is given.
   */
  codeColumns: readonly CodeColumn[];
}

/**
 * Mount the printed programme, open the print dialog, and tear it down again — the shared
 * {@link mountPrintDocument} lifecycle. Synchronous: unlike the diagram path there is no image to
 * rasterise first, because a DOM Gantt is already printable. (The code columns' names are awaited
 * before this is called, never inside it.)
 */
export function printGanttSchedule(input: PrintGanttInput, deps: PrintDocumentDeps = {}): void {
  mountPrintDocument(
    <GanttPrintSurface
      title={input.title}
      subtitle={input.subtitle}
      activities={input.activities}
      columns={shownColumns(input.hiddenColumns)}
      dependencies={input.dependencies}
      codeColumns={input.codeColumns}
      {...(input.varianceByActivityId ? { varianceByActivityId: input.varianceByActivityId } : {})}
      {...(input.varianceBasis !== undefined ? { varianceBasis: input.varianceBasis } : {})}
      {...(input.barDateSource ? { barDateSource: input.barDateSource } : {})}
      dataDateIso={input.dataDateIso}
      {...(input.hoursPerDayFor ? { hoursPerDayFor: input.hoursPerDayFor } : {})}
    />,
    deps,
  );
}

/**
 * The derived **Unassigned** grouping line on paper. No bar: the printed programme reads across a
 * fitted page and a bracket for a group that has no dates of its own would compete with the bars
 * that do. The label and its count are what a reader needs — that this work exists and is not
 * filed.
 */
function PrintBucketRow({
  row,
  chartPx,
  showVariance,
  columnCount,
}: {
  row: GanttBucketRow;
  chartPx: number;
  showVariance: boolean;
  columnCount: number;
}): React.ReactElement {
  return (
    <tr style={{ height: PRINT_ROW_HEIGHT }}>
      <td colSpan={columnCount + (showVariance ? 1 : 0)} style={{ paddingLeft: 4 }}>
        <span className="gantt-print-summary">
          {row.label} ({row.count})
        </span>
      </td>
      <td className="gantt-print-chart" style={{ width: chartPx }} />
    </tr>
  );
}
