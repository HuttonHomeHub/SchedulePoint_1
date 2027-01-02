import { DEFAULT_DAY_FACTOR_MINUTES, NEAR_CRITICAL_THRESHOLD_DAYS } from './constants';
import {
  clampBackwardFinish,
  clampExternalBackwardFinish,
  clampExternalForwardStart,
  clampForwardStart,
  clampSecondaryBackwardFinish,
  isLoe,
  isMandatory,
  isMilestone,
  isSummary,
  isZeroSpan,
} from './constraints';
import { backwardUpperBound, forwardLowerBound } from './edge-bounds';
import { buildGraph } from './graph';
import {
  advanceWorking,
  finishMilestoneReportedDate,
  offsetFromDataDate,
  rollBackwardToWorking,
  rollForwardToWorking,
  startDateInstant,
  workingIndexDate,
} from './instants';
import {
  nextCalendarDay,
  remainingHonoursPredecessor,
  resolveProgress,
  type ProgressMode,
  type ResolvedProgress,
} from './progress';
import type { VisualConflictReason } from './types';
import type {
  CriticalPathDefinition,
  EngineActivity,
  EngineEdge,
  EngineEdgeResult,
  EngineResult,
  EngineSummary,
  TotalFloatMode,
} from './types';
import {
  absMinutesToInstant,
  instantToAbsMinutes,
  type WorkingTimeCalendar,
} from './working-time-calendar';

/** Inputs the CPM pass needs beyond the network itself. */
export interface ComputeOptions {
  /** The data date (`Plan.plannedStart`, `YYYY-MM-DD`) — the schedule's earliest instant. */
  dataDate: string;
  /**
   * The **plan** working-time calendar (ADR-0036/ADR-0037). Every activity that does not carry
   * its own `calendar` inherits this one — the byte-identical default path. Positions are
   * absolute working-instants, so each activity advances on **its own** calendar.
   */
  calendar: WorkingTimeCalendar;
  /**
   * The out-of-sequence recalc mode (M2, ADR-0035 §1). Governs how an **in-progress** activity's
   * remaining work treats predecessor logic; the three modes coincide on an unprogressed network.
   * Defaults to `RETAINED_LOGIC` (the P6 default, behaviour-preserving).
   */
  progressMode?: ProgressMode;
  /**
   * Expected-finish scheduling option (M4, ADR-0035 §9). When true, any **incomplete** activity that
   * carries an {@link EngineActivity.expectedFinish} has its remaining work recomputed so its early
   * finish lands on that date (floored at the start). Off (the default) ⇒ expected finishes are
   * ignored and the schedule is byte-identical to the pure-progress path.
   */
  useExpectedFinishDates?: boolean;
  /**
   * How criticality is decided (M6-F2, ADR-0035 §17–§20). `TOTAL_FLOAT` (the default) marks an
   * activity critical when its total float ≤ {@link criticalFloatThresholdMinutes}; `LONGEST_PATH`
   * marks the driving chain back from the latest-finishing activities. Off/absent ⇒ `TOTAL_FLOAT`,
   * byte-identical to the pre-M6 path.
   */
  criticalDefinition?: CriticalPathDefinition;
  /**
   * The total-float threshold (working **minutes**) at/below which an activity is critical under the
   * `TOTAL_FLOAT` definition (ADR-0035 §17). Defaults to 0 (P6/behaviour-preserving); a positive value
   * widens the critical band (e.g. treat ≤ 1 day of float as critical). Ignored under `LONGEST_PATH`.
   */
  criticalFloatThresholdMinutes?: number;
  /**
   * How total float is measured (M6-F3, ADR-0035 §18): `FINISH` (late−early finish, the default),
   * `START` (late−early start), or `SMALLEST` (the lesser). Off/absent ⇒ `FINISH`, byte-identical to
   * the pre-M6 path. Diverges from `FINISH` only on mixed calendars / progressed activities.
   */
  totalFloatMode?: TotalFloatMode;
  /**
   * Make open-ended activities critical (M6-F4, ADR-0035 §20). When true, every **open end** — an
   * activity with no predecessors OR no successors (a dangling either end, e.g. the fixture's
   * A9500/A3900/A12700) — is flagged critical, **OR-ed** with the active definition (so it never drops
   * an already-critical member). Off (the default) ⇒ byte-identical to the pre-M6 path (P6 default off).
   */
  makeOpenEndsCritical?: boolean;
  /**
   * Ignore external / inter-project relationships (ADR-0043, ADR-0035 §30.4). When true, every
   * activity's {@link EngineActivity.externalEarlyStart} and {@link EngineActivity.externalLateFinish}
   * bound is dropped — the plan schedules on its own internal logic/constraints alone (the P6 "ignore
   * relationships to/from other projects" toggle). Off (the default) ⇒ external bounds apply; a plan
   * with no external data is byte-identical either way.
   */
  ignoreExternalRelationships?: boolean;
}

/**
 * An activity with any actual is drawn — and passes on to its successors — where Pass 1 puts it
 * (M-P; #421). `actualStartInst` and a COMPLETE status are derived independently
 * (`progress.ts:84-86`), so a finish with no start still counts.
 */
function isFrozenByActuals(progress: ResolvedProgress): boolean {
  return progress.actualStartInst !== null || progress.status === 'COMPLETE';
}

/** The engine's full result: per-activity schedule, per-edge driving flags, plan roll-up. */
export interface EngineOutput {
  results: EngineResult[];
  edges: EngineEdgeResult[];
  summary: EngineSummary;
}

/**
 * Run the planned CPM forward/backward pass over a plan's network on the **absolute
 * working-instant** axis (ADR-0037) and map to inclusive calendar dates (ADR-0023).
 *
 * Positions are minutes-from-epoch, so activities on **different calendars** are comparable in
 * one frame: each activity advances its own start→finish on its own `calendar` (falling back to
 * the plan calendar), and its float and dates are measured on that calendar. When every activity
 * inherits the plan calendar this is a monotone relabelling of the old plan-offset arithmetic, so
 * the golden suite is byte-identical (the ADR-0037 parity gate). Only when writing the exposed
 * offsets do we project back to a common plan-calendar frame; float stays on the activity's own
 * calendar (ADR-0037 §4, P6/ADR-0035).
 *
 * Moderate constraints (SNET/SNLT/FNET/FNLT/MSO/MFO) clamp the passes; the two `MANDATORY_*` kinds
 * are parked as MSO/MFO and counted. A constraint logic cannot satisfy surfaces as **negative
 * total float** (and criticality), never an error.
 *
 * @throws {ScheduleGraphNotADagError} via {@link buildGraph} if the graph cycles.
 */
export function computeSchedule(
  activities: readonly EngineActivity[],
  edges: readonly EngineEdge[],
  options: ComputeOptions,
): EngineOutput {
  const { dataDate, calendar: planCalendar } = options;
  const progressMode: ProgressMode = options.progressMode ?? 'RETAINED_LOGIC';
  const useExpectedFinishDates = options.useExpectedFinishDates ?? false;
  const criticalDefinition: CriticalPathDefinition = options.criticalDefinition ?? 'TOTAL_FLOAT';
  const criticalThreshold = options.criticalFloatThresholdMinutes ?? 0;
  const totalFloatMode: TotalFloatMode = options.totalFloatMode ?? 'FINISH';
  const makeOpenEndsCritical = options.makeOpenEndsCritical ?? false;
  const ignoreExternalRelationships = options.ignoreExternalRelationships ?? false;
  // How many in-progress activities had their remaining work resized to an expected finish (§9).
  let expectedFinishAppliedCount = 0;
  const graph = buildGraph(activities, edges);
  const dataDateAbs = instantToAbsMinutes(dataDate);
  const calendarOf = (activity: EngineActivity): WorkingTimeCalendar =>
    activity.calendar ?? planCalendar;

  // Classify each activity's progress once (M2, ADR-0035 §1–§2), resolving its actuals to instants
  // on its own calendar. An all-NOT_STARTED plan leaves every branch below on the ordinary planned
  // path — a byte-identical relabelling of the pre-M2 arithmetic (the golden-suite parity gate).
  const progressOf = new Map<string, ResolvedProgress>();
  for (const activity of activities) {
    progressOf.set(activity.id, resolveProgress(activity, calendarOf(activity), dataDateAbs));
  }

  // Forward pass (topological order): earliest start/finish INSTANTS. `earlyStart` is the post-gap
  // beginning of the activity's first working minute; `earlyFinish` is the exclusive end boundary
  // after its last working minute (= the start, for a zero-duration milestone). A **complete**
  // activity is frozen on its actuals; an **in-progress** one keeps its frozen actual start while
  // its remaining work reschedules forward from the data date (ADR-0035 §1–§2).
  const earlyStart = new Map<string, number>();
  const earlyFinish = new Map<string, number>();
  // The duration the BACKWARD pass should use per activity: the original duration, except an
  // Expected-Finish-resized activity (§9), whose effective span is its recomputed remaining — so its
  // late dates stay consistent with its early dates. Byte-identical (= original) for every other case.
  const effectiveDurationById = new Map<string, number>();
  // Mandatory produce-and-flag (ADR-0035 §7): true when a MANDATORY_* pin forced the start earlier
  // than the network-earliest (a stronger logic bound) — the schedule is produced, the violation flagged.
  const constraintViolated = new Map<string, boolean>();
  // External-driven (ADR-0043, ADR-0035 §30): true when an external early-start or late-finish bound was
  // this activity's binding bound. Empty on the no-external path (parity). Set in both passes below.
  const externalDriven = new Map<string, boolean>();
  for (const id of graph.order) {
    const activity = graph.activities.get(id)!;
    const cal = calendarOf(activity);
    const duration = activity.durationMinutes;
    const progress = progressOf.get(id)!;
    if (progress.status === 'COMPLETE') {
      // Frozen: neither logic nor the data date moves a completed activity (§1). Successors gate
      // off its actual finish.
      const start = progress.actualStartInst ?? progress.actualFinishInst!;
      earlyStart.set(id, start);
      earlyFinish.set(id, progress.actualFinishInst!);
      continue;
    }
    const inProgress = progress.status === 'IN_PROGRESS';
    let lower = dataDateAbs; // the data date floors any (remaining) work — never before it (§2)
    // The latest link bound that reached this activity, or -Infinity when none did. It is what tells a
    // milestone DRIVEN to exactly the data date from one nothing drives (#539, ADR-0207 D1).
    let linkBound = Number.NEGATIVE_INFINITY;
    for (const edge of graph.incoming.get(id)!) {
      // A Level-of-Effort predecessor never drives or bounds its successor (ADR-0035 §21): the LOE is
      // a hammock that spans its neighbours, so its own (derived) dates carry no logic downstream.
      if (isLoe(graph.activities.get(edge.predecessorId)!.type)) continue;
      // For an IN-PROGRESS activity's remaining work, the recalc mode decides whether this
      // predecessor's tie still holds (ADR-0035 §1): Retained Logic keeps all; Progress Override
      // drops incomplete predecessors; Actual Dates drops all. A not-started activity always
      // follows full logic (this skip never applies to it).
      if (
        inProgress &&
        !remainingHonoursPredecessor(progressMode, progressOf.get(edge.predecessorId)!.status)
      ) {
        continue;
      }
      const predStart = earlyStart.get(edge.predecessorId)!;
      const predFinish = earlyFinish.get(edge.predecessorId)!;
      const bound = forwardLowerBound(edge, predStart, predFinish, cal, duration, planCalendar);
      if (bound > linkBound) linkBound = bound;
      if (bound > lower) lower = bound;
    }
    // Suspend/resume (§4): a resume date floors the remaining at max(data date, resume date), so a
    // resume AFTER the data date pushes the remaining work out to it. Applies to all recalc modes.
    if (inProgress && progress.resumeInst !== null && progress.resumeInst > lower) {
      lower = progress.resumeInst;
    }
    // Actual Dates additionally floors the remaining at the actual start — max(data date, actual
    // start) — so a FUTURE actual start schedules its remaining from that date (ADR-0035 §1/§6).
    // Under N07 (no actual after the data date) the actual start ≤ the data date, so this is a no-op
    // and Actual Dates coincides with Progress Override for past-dated actuals.
    if (inProgress && progressMode === 'ACTUAL_DATES' && progress.actualStartInst! > lower) {
      lower = progress.actualStartInst!;
    }
    // A mandatory pin that drives the start EARLIER than logic wants (predecessors) breaks the
    // relationship — flag it (ADR-0035 §7). A pin later than logic just delays (no broken edge).
    const logicLower = lower;
    // External early start (ADR-0043 §30.1): fold the imported bound in BEFORE the constraint clamp so a
    // soft SNET-shaped bound composes (max) while a hard pin (MSO/MFO/MANDATORY) still overrides it
    // (§30.3). Absent / ignore-external ⇒ a no-op, so `withExternal === logicLower` and the mandatory
    // check and every downstream value are byte-identical (the parity gate).
    const withExternal = clampExternalForwardStart(
      activity,
      lower,
      cal,
      dataDateAbs,
      ignoreExternalRelationships,
    );
    lower = clampForwardStart(activity, withExternal, cal, dataDateAbs);
    if (isMandatory(activity.constraintType) && lower < logicLower) {
      constraintViolated.set(id, true);
    }
    // External-driven (§30): the external bound raised the start above pure logic AND survived the
    // constraint clamp (no hard pin discarded it) — observability only, it moved no date logic didn't.
    if (withExternal > logicLower && lower === withExternal) externalDriven.set(id, true);
    // A zero-span activity keeps the instant its logic gives it (#539, ADR-0207 D1) rather than snapping
    // onto its own calendar, so a milestone between calendars is transparent: `A → M → B` gives B what
    // `A → B` gives it. The one exception is the data date FLOOR with nothing driving the activity, which
    // still rolls onto its own calendar so a free-standing milestone does not move. A link that reaches
    // the data date exactly is a driver, and its instant wins.
    const workStart =
      isZeroSpan(activity) && (lower !== dataDateAbs || linkBound >= dataDateAbs)
        ? lower
        : rollForwardToWorking(cal, lower);
    // Expected Finish (§9): with the plan option on, RECOMPUTE the work remaining from `workStart` so
    // the early finish lands on the target date (its working-end boundary, like an actual finish),
    // floored at `workStart` — a target on/before the start collapses it to zero, never negative. It
    // applies to any INCOMPLETE activity: an in-progress one's remaining, and a NOT-started one's full
    // duration (the ADR-0035 §9 example A6200 is not-started). Off/absent ⇒ the ordinary work stands.
    const efResizedMinutes =
      useExpectedFinishDates && activity.expectedFinish != null && duration > 0
        ? Math.max(
            0,
            cal.workingTimeBetween(
              absMinutesToInstant(workStart),
              absMinutesToInstant(
                rollBackwardToWorking(
                  cal,
                  dataDateAbs,
                  instantToAbsMinutes(nextCalendarDay(activity.expectedFinish)),
                ),
              ),
            ),
          )
        : null;
    if (efResizedMinutes !== null) expectedFinishAppliedCount += 1;
    // The backward pass uses the resized span for an EF activity so its late dates match its early ones.
    effectiveDurationById.set(id, efResizedMinutes ?? duration);
    if (inProgress) {
      // Frozen actual start; the REMAINING work reschedules forward from the ties retained by the
      // recalc mode, floored at the data date (§2) — `workStart` above. Expected Finish overrides
      // the pure-progress remaining when set.
      earlyStart.set(id, progress.actualStartInst!);
      const remaining = efResizedMinutes ?? progress.remainingMinutes;
      earlyFinish.set(id, remaining === 0 ? workStart : advanceWorking(cal, workStart, remaining));
    } else {
      // NOT_STARTED — the ordinary planned path (byte-identical to the pre-M2 engine), unless an
      // expected finish resizes the full duration.
      earlyStart.set(id, workStart);
      const work = efResizedMinutes ?? duration;
      earlyFinish.set(id, work === 0 ? workStart : advanceWorking(cal, workStart, work));
    }
  }

  // Pass 2 — effective-Visual (ADR-0033, forward-only). Independent of the pure passes: it reads
  // `earlyStart` (for the drift baseline) and, for a progressed activity, Pass 1's instants (#421,
  // `docs/specs/progressed-predecessor-visual/`), and never writes back, so `early*`/`late*`/float
  // stay a pure function of the network (golden-suite parity). Each activity's DISPLAY start is its
  // hand-placed `visualStart` when set — honoured exactly, even if infeasible (stay-and-flag) — else
  // its logic-earliest. Successors are pushed from the FEASIBLE finish, so a conflicted bar never
  // implies an impossible downstream sequence. All on the activity's own calendar (ADR-0037).
  const visualDisplayStart = new Map<string, number>();
  const visualPropStart = new Map<string, number>();
  const visualPropFinish = new Map<string, number>();
  const visualConflictMap = new Map<string, boolean>();
  const visualDriftMap = new Map<string, number | null>();
  for (const id of graph.order) {
    const activity = graph.activities.get(id)!;
    const cal = calendarOf(activity);
    const duration = activity.durationMinutes;
    let logicBound = dataDateAbs;
    let pass2LinkBound = Number.NEGATIVE_INFINITY; // as Pass 1's `linkBound`
    for (const edge of graph.incoming.get(id)!) {
      // An LOE predecessor never pushes its successor in the effective-Visual pass either (§21).
      if (isLoe(graph.activities.get(edge.predecessorId)!.type)) continue;
      const predPs = visualPropStart.get(edge.predecessorId)!;
      const predPf = visualPropFinish.get(edge.predecessorId)!;
      const bound = forwardLowerBound(edge, predPs, predPf, cal, duration, planCalendar);
      if (bound > pass2LinkBound) pass2LinkBound = bound;
      if (bound > logicBound) logicBound = bound;
    }
    const clampedEarliest = clampForwardStart(
      activity,
      // The effective-Visual logic-earliest respects the external early start too (§30.1), so a bar's
      // pushed baseline reflects an imported commitment — consistent with the pure pass. No-op absent.
      clampExternalForwardStart(
        activity,
        logicBound,
        cal,
        dataDateAbs,
        ignoreExternalRelationships,
      ),
      cal,
      dataDateAbs,
    );
    // The same rule as Pass 1: a zero-span activity keeps its logic instant, bar the undriven data date.
    const logicEarliest =
      isZeroSpan(activity) && (clampedEarliest !== dataDateAbs || pass2LinkBound >= dataDateAbs)
        ? clampedEarliest
        : rollForwardToWorking(cal, clampedEarliest);
    // A finish milestone's placement means the END of its day (#381): dropped on its predecessor's
    // last day, it sits exactly where logic puts it rather than a day early. `startDateInstant` is
    // the one reader of "a date given for a start", shared with `planLevellingApplication`, so the
    // apply and this pass cannot disagree about what a placement date means.
    const placed =
      activity.visualStart == null
        ? null
        : startDateInstant(cal, activity.visualStart, activity.type);
    const display = placed ?? logicEarliest;
    const prop = placed !== null ? Math.max(placed, logicEarliest) : logicEarliest;
    visualDisplayStart.set(id, display);
    // What this activity passes to its successors (#421, ADR-0148 amendment 1). Reported progress
    // is inert against a placement, so a progressed activity passes on Pass 1's instants — the ones
    // its own bar is drawn on (`isFrozenByActuals`). A not-started one passes its placed start plus
    // Pass 1's span, so Expected Finish's resize reaches the successor as it reaches the bar.
    if (isFrozenByActuals(progressOf.get(id)!)) {
      visualPropStart.set(id, earlyStart.get(id)!);
      visualPropFinish.set(id, earlyFinish.get(id)!);
    } else {
      const span = effectiveDurationById.get(id)!;
      visualPropStart.set(id, prop);
      visualPropFinish.set(id, span === 0 ? prop : advanceWorking(cal, prop, span));
    }
    // Conflict = a placement earlier than logic/lower-bound constraints allow (stay-and-flag).
    visualConflictMap.set(id, placed !== null && placed < logicEarliest);
    // Drift = placement − pure-network early start, measured on the activity's own calendar.
    visualDriftMap.set(
      id,
      placed !== null ? offsetFromDataDate(cal, earlyStart.get(id)!, placed) : null,
    );
  }

  // Driving edges (M3): an incoming edge drives its successor when its forward bound is exactly the
  // successor's early start. Reads only the forward-pass maps, so it never changes the dates.
  const edgeResults: EngineEdgeResult[] = [];
  for (const id of graph.order) {
    const successor = graph.activities.get(id)!;
    const cal = calendarOf(successor);
    const successorStart = earlyStart.get(id)!;
    const successorDuration = successor.durationMinutes;
    const successorIsLoe = isLoe(successor.type);
    for (const edge of graph.incoming.get(id)!) {
      // An edge that touches a Level-of-Effort activity is never a driver (§21): an LOE never drives a
      // successor, and its own dates are derived from the span (below) rather than from these bounds, so
      // a bound check against them would be meaningless. Force non-driving on either side.
      if (successorIsLoe || isLoe(graph.activities.get(edge.predecessorId)!.type)) {
        edgeResults.push({ edgeId: edge.id, isDriving: false });
        continue;
      }
      const predStart = earlyStart.get(edge.predecessorId)!;
      const predFinish = earlyFinish.get(edge.predecessorId)!;
      const bound = forwardLowerBound(
        edge,
        predStart,
        predFinish,
        cal,
        successorDuration,
        planCalendar,
      );
      // The bound drives when, rolled onto the successor's calendar, it is exactly its early start.
      edgeResults.push({
        edgeId: edge.id,
        // A zero-span successor keeps an instant that may sit in its calendar's non-working time (D1), so
        // both sides are read at the position they have on its calendar: a link and a constraint that
        // fall in the same gap are the same position, as they were when the successor was rolled. For
        // any other successor the start is a working minute already and this is the old test.
        isDriving: rollForwardToWorking(cal, bound) === rollForwardToWorking(cal, successorStart),
      });
    }
  }

  // Project finish is the latest early-finish INSTANT across the whole plan. A Level-of-Effort activity
  // is excluded (§21): its finish is derived from its FF-successor (a real activity already in this max),
  // so it can never extend the project end — and it must never drive it. A WBS-summary is excluded the
  // same way (§24): its finish is rolled up from its branch (real activities already in this max), so it
  // can never define the project end either.
  let projectFinishInstant: number | null = null;
  for (const id of graph.order) {
    const type = graph.activities.get(id)!.type;
    if (isLoe(type) || isSummary(type)) continue;
    const ef = earlyFinish.get(id)!;
    if (projectFinishInstant === null || ef > projectFinishInstant) projectFinishInstant = ef;
  }

  // Longest-Path critical set (M6-F2, ADR-0035 §17–§20). Only built when the plan selects LONGEST_PATH.
  // Seed every activity whose early finish IS the project finish (the latest-finishing activities — the
  // true "finish drivers", including open ends that end last), then walk BACKWARD over the M3 driving
  // edges. This is the contiguous chain of binding ties, which is why an open-ended, hugely-negative-
  // float activity that no driving chain reaches is NOT on it (scenario S07's A12700), though it is
  // critical under `TOTAL_FLOAT ≤ 0`. Reuses the per-edge driving flags — no extra pass over the dates.
  const onLongestPath = new Set<string>();
  if (criticalDefinition === 'LONGEST_PATH' && projectFinishInstant !== null) {
    const drivingById = new Map<string, boolean>(edgeResults.map((e) => [e.edgeId, e.isDriving]));
    const stack: string[] = [];
    for (const id of graph.order) {
      // An LOE is never on the longest path (§21): skip it as a seed. Its incoming/outgoing edges are
      // all non-driving (above), so the backward walk never traverses one either. A WBS-summary is
      // never on the longest path (§24) and carries no edges at all, so it is skipped the same way.
      const type = graph.activities.get(id)!.type;
      if (isLoe(type) || isSummary(type)) continue;
      if (earlyFinish.get(id) === projectFinishInstant && !onLongestPath.has(id)) {
        onLongestPath.add(id);
        stack.push(id);
      }
    }
    while (stack.length > 0) {
      const id = stack.pop()!;
      for (const edge of graph.incoming.get(id)!) {
        if (drivingById.get(edge.id) === true && !onLongestPath.has(edge.predecessorId)) {
          onLongestPath.add(edge.predecessorId);
          stack.push(edge.predecessorId);
        }
      }
    }
  }

  // Backward pass (reverse topological order): latest finish/start INSTANTS. Open ends (no
  // successors) are seeded from the project finish. `lateFinish` is rolled back to the activity's
  // own working end boundary; `lateStart` is its own duration back from there.
  const lateStart = new Map<string, number>();
  const lateFinish = new Map<string, number>();
  const projectFinish = projectFinishInstant ?? dataDateAbs;
  for (let i = graph.order.length - 1; i >= 0; i -= 1) {
    const id = graph.order[i]!;
    const activity = graph.activities.get(id)!;
    const cal = calendarOf(activity);
    const progress = progressOf.get(id)!;
    if (progress.status === 'COMPLETE') {
      // Frozen: a completed activity's late dates are its actuals — it carries zero float (§1).
      lateFinish.set(id, progress.actualFinishInst!);
      lateStart.set(id, progress.actualStartInst ?? progress.actualFinishInst!);
      continue;
    }
    // The Expected-Finish-resized span for an EF activity, else the original duration (§9). Keeps an
    // EF activity's late dates consistent with its early dates; byte-identical for every other case.
    const duration = effectiveDurationById.get(id) ?? activity.durationMinutes;
    let upper = projectFinish;
    for (const edge of graph.outgoing.get(id)!) {
      // A Level-of-Effort successor never constrains its predecessor's late finish (§21): the LOE hangs
      // off this activity, it does not pull it back. (The LOE's own late dates are derived below.)
      if (isLoe(graph.activities.get(edge.successorId)!.type)) continue;
      const succLs = lateStart.get(edge.successorId)!;
      const succLf = lateFinish.get(edge.successorId)!;
      const bound = backwardUpperBound(edge, succLs, succLf, cal, duration, planCalendar);
      if (bound < upper) upper = bound;
    }
    const logicUpper = upper;
    // External late finish (ADR-0043 §30.2): fold the imported downstream bound in BEFORE the constraint
    // clamps so a soft FNLT-shaped bound composes (min) while a hard pin still overrides it (§30.3).
    // Absent / ignore-external ⇒ a no-op (`withExternalUpper === logicUpper`), so the parity path is
    // byte-identical.
    const withExternalUpper = clampExternalBackwardFinish(
      activity,
      upper,
      cal,
      dataDateAbs,
      ignoreExternalRelationships,
    );
    upper = clampBackwardFinish(activity, withExternalUpper, cal, dataDateAbs);
    // The secondary constraint (ADR-0035 §10) drives the backward pass on top of the primary — a
    // no-op unless a secondary is set (the byte-identical single-constraint path).
    upper = clampSecondaryBackwardFinish(activity, upper, cal, dataDateAbs);
    // External-driven (§30): the external late finish tightened the bound below pure logic AND survived
    // the constraint clamps (no hard pin discarded it). OR-ed with the forward-pass flag.
    if (withExternalUpper < logicUpper && upper === withExternalUpper) externalDriven.set(id, true);
    // The mirror of the forward pass (D1): a zero-span activity keeps the upper bound its logic gives it.
    let finish = isZeroSpan(activity) ? upper : rollBackwardToWorking(cal, dataDateAbs, upper);
    if (progress.status === 'IN_PROGRESS') {
      // The remaining work can't be scheduled to finish before its own early finish; the started
      // portion pins the late start at the actual start. Float is then measured on the finish side
      // (below), i.e. on the remaining work.
      const ef = earlyFinish.get(id)!;
      if (finish < ef) finish = ef;
      lateFinish.set(id, finish);
      lateStart.set(id, progress.actualStartInst!);
    } else {
      lateFinish.set(id, finish);
      lateStart.set(id, duration === 0 ? finish : advanceWorking(cal, finish, -duration));
    }
  }

  // LOE derivation pass (ADR-0035 §21). A Level-of-Effort activity's dates are DERIVED from its span —
  // the earliest of its SS-predecessors' starts to the latest of its FF-successors' finishes — rather
  // than from an input duration. Because an LOE never drove or bounded any of those neighbours (the
  // exclusions above), their early dates are already final; we read them here and OVERWRITE the LOE's
  // own early/late maps. Late is pinned to early, so the LOE carries a non-negative 0 float and never
  // inherits a downstream FNLT's negative float. Runs in topological order so a chained LOE resolves
  // after its drivers. `loeNoSpan` records the N12 case (surfaced in a later slice). No LOE ⇒ this loop
  // is empty and every prior map is untouched (the golden-suite parity gate).
  const loeNoSpan = new Map<string, boolean>();
  /** An LOE's span over its neighbours' instants: Pass 1's for the network, the drawn ones for the bar. */
  const loeSpan = (
    id: string,
    starts: ReadonlyMap<string, number>,
    finishes: ReadonlyMap<string, number>,
  ): { start: number; finish: number; noSpan: boolean } => {
    const activity = graph.activities.get(id)!;
    const cal = calendarOf(activity);
    const duration = activity.durationMinutes;
    // Start = the earliest SS-predecessor start (the widest hammock cover); no SS predecessor ⇒ no span.
    let startBound: number | null = null;
    for (const edge of graph.incoming.get(id)!) {
      if (edge.type !== 'SS') continue;
      const predStart = starts.get(edge.predecessorId)!;
      const predFinish = finishes.get(edge.predecessorId)!;
      const bound = forwardLowerBound(edge, predStart, predFinish, cal, duration, planCalendar);
      if (startBound === null || bound < startBound) startBound = bound;
    }
    // Finish = the latest FF-successor finish; no FF successor ⇒ no span.
    let finishBound: number | null = null;
    for (const edge of graph.outgoing.get(id)!) {
      if (edge.type !== 'FF') continue;
      const succStart = starts.get(edge.successorId)!;
      const succFinish = finishes.get(edge.successorId)!;
      const bound = backwardUpperBound(edge, succStart, succFinish, cal, duration, planCalendar);
      if (finishBound === null || bound > finishBound) finishBound = bound;
    }
    // N12 (ADR-0035 §21): an LOE missing either span end has no resolvable duration. Produce a defined
    // fallback — start at its SS end if present else the data date; zero length when the finish is
    // unknown — and flag it, never rejecting or crashing. The flag is surfaced in a later slice (F2).
    const start = rollForwardToWorking(cal, startBound ?? dataDateAbs);
    const finish =
      finishBound === null
        ? start
        : Math.max(start, rollBackwardToWorking(cal, dataDateAbs, finishBound));
    return { start, finish, noSpan: startBound === null || finishBound === null };
  };
  for (const id of graph.order) {
    if (!isLoe(graph.activities.get(id)!.type)) continue;
    const { start, finish, noSpan } = loeSpan(id, earlyStart, earlyFinish);
    loeNoSpan.set(id, noSpan);
    earlyStart.set(id, start);
    earlyFinish.set(id, finish);
    lateStart.set(id, start);
    lateFinish.set(id, finish);
  }

  // WBS-summary rollup pass (ADR-0035 §24). A `WBS_SUMMARY` activity carries no logic (it has no
  // incoming/outgoing edges) and its dates are DERIVED from its branch: the earliest early-start to the
  // latest early-finish over its DIRECT children in the `parentId` containment tree. It is never
  // critical, never driving, never on the longest path and never defines the project finish (the
  // exclusions above), so nothing here can feed back into another activity's schedule. Runs AFTER the
  // LOE derivation pass so an LOE child already carries its final derived dates. Summaries are processed
  // **deepest-first** (by `parentId`-chain depth, descending) so a nested summary's children — including
  // child summaries — resolve before it; late is pinned to the rolled-up early instants, giving a
  // by-convention 0 float. An EMPTY summary (no children) collapses to the data date (the defined empty
  // convention). No summary ⇒ this loop is empty and every prior map is untouched (the parity gate).
  const summaryIds = graph.order.filter((id) => isSummary(graph.activities.get(id)!.type));
  // A childless summary's collapse to the data date is a placement, not a span, so it states no duration.
  const emptySummaries = new Set<string>();
  const childrenByParent = new Map<string, string[]>();
  /** Summaries deepest-first, so a nested one is resolved before the one that holds it. */
  let orderedSummaries: string[] = [];
  /** A summary's span over its children's instants, on its own calendar's working boundaries. */
  const summarySpan = (
    id: string,
    starts: ReadonlyMap<string, number>,
    finishes: ReadonlyMap<string, number>,
  ): { start: number; finish: number } => {
    const cal = calendarOf(graph.activities.get(id)!);
    const children = childrenByParent.get(id) ?? [];
    // Empty summary (§24): collapse to the data date — a defined zero-length point, never NaN.
    let from = children.length === 0 ? dataDateAbs : Infinity;
    let to = children.length === 0 ? dataDateAbs : -Infinity;
    for (const childId of children) {
      from = Math.min(from, starts.get(childId)!);
      to = Math.max(to, finishes.get(childId)!);
    }
    const start = rollForwardToWorking(cal, from);
    const finish =
      to <= start ? start : Math.max(start, rollBackwardToWorking(cal, dataDateAbs, to));
    return { start, finish };
  };
  if (summaryIds.length > 0) {
    for (const id of graph.order) {
      const parentId = graph.activities.get(id)!.parentId;
      if (parentId === undefined || parentId === null) continue;
      const siblings = childrenByParent.get(parentId);
      if (siblings) siblings.push(id);
      else childrenByParent.set(parentId, [id]);
    }
    // Depth = the length of the `parentId` chain up to a top-level node; deepest-first ordering makes a
    // nested summary resolve after (below) its child summaries, so a parent reads finalised child dates.
    const depthOf = (id: string): number => {
      let depth = 0;
      let cursor: string | null | undefined = graph.activities.get(id)!.parentId;
      // A guard cap (≤ node count) keeps a malformed `parentId` cycle from spinning forever.
      while (cursor !== undefined && cursor !== null && depth <= graph.order.length) {
        depth += 1;
        cursor = graph.activities.get(cursor)?.parentId;
      }
      return depth;
    };
    orderedSummaries = [...summaryIds].sort((a, b) => depthOf(b) - depthOf(a));
    for (const id of orderedSummaries) {
      if ((childrenByParent.get(id) ?? []).length === 0) emptySummaries.add(id);
      // Rolled like the LOE pass, then late is pinned to early so the summary carries a by-convention
      // 0 float and inherits no downstream negative.
      const { start, finish } = summarySpan(id, earlyStart, earlyFinish);
      earlyStart.set(id, start);
      earlyFinish.set(id, finish);
      lateStart.set(id, start);
      lateFinish.set(id, finish);
    }
  }

  /**
   * **Where a derived bar is DRAWN** (app review area 3, finding 6). An LOE or a summary nobody has placed
   * spans what its neighbours or children span on the diagram, so it is derived again over the instants
   * their bars occupy. Read from Pass 1 it stopped where the network would have put them: a level of
   * effort to an activity placed at the end of the month ended in its first week.
   *
   * Presentation only, like the rest of Pass 2: float, criticality and the early and late dates above are
   * untouched, and where nothing is placed the drawn instants are Pass 1's and so is the answer.
   */
  const drawnSpans = new Map<string, { start: number; finish: number }>();
  const isDerived = (id: string): boolean => {
    const activity = graph.activities.get(id)!;
    return (isLoe(activity.type) || isSummary(activity.type)) && activity.visualStart == null;
  };
  if (graph.order.some(isDerived)) {
    const starts = new Map<string, number>();
    const finishes = new Map<string, number>();
    for (const id of graph.order) {
      const cal = calendarOf(graph.activities.get(id)!);
      const es = earlyStart.get(id)!;
      const ef = earlyFinish.get(id)!;
      const display = visualDisplayStart.get(id)!;
      if (isDerived(id) || isFrozenByActuals(progressOf.get(id)!) || display === es) {
        starts.set(id, es);
        finishes.set(id, ef);
        continue;
      }
      const span =
        offsetFromDataDate(cal, dataDateAbs, ef) - offsetFromDataDate(cal, dataDateAbs, es);
      starts.set(id, display);
      finishes.set(id, span === 0 ? display : advanceWorking(cal, display, span));
    }
    const settle = (id: string, span: { start: number; finish: number }): void => {
      const { start, finish } = span;
      drawnSpans.set(id, { start, finish });
      starts.set(id, start);
      finishes.set(id, finish);
    };
    for (const id of graph.order) {
      if (isLoe(graph.activities.get(id)!.type) && isDerived(id))
        settle(id, loeSpan(id, starts, finishes));
    }
    for (const id of orderedSummaries) {
      if (isDerived(id)) settle(id, summarySpan(id, starts, finishes));
    }
  }

  // Map instants to inclusive dates, compute float (on the activity's own calendar) and
  // criticality, roll up. The exposed *Offset fields project onto the common **plan** calendar
  // frame (byte-identical to the old offsets on the all-inherit path); float uses the activity's
  // own calendar (ADR-0037 §4).
  const results: EngineResult[] = [];
  let criticalCount = 0;
  let nearCriticalCount = 0;
  let constraintViolationCount = 0;
  let constraintWarningCount = 0;
  let loeNoSpanCount = 0;
  let resourceDriverMissingCount = 0;
  let externalDrivenCount = 0;
  let maxInclusiveFinishInstant: number | null = null;
  let projectFinishDate: string | null = null;
  for (const id of graph.order) {
    const activity = graph.activities.get(id)!;
    const cal = calendarOf(activity);
    const duration = activity.durationMinutes;
    const activityIsLoe = isLoe(activity.type);
    const activityIsSummary = isSummary(activity.type);
    const progress = progressOf.get(id)!;
    if (constraintViolated.get(id)) constraintViolationCount += 1;
    if (loeNoSpan.get(id)) loeNoSpanCount += 1;
    // Resource-dependent driver-missing (ADR-0035 §23 / ADR-0039): the service sets this on a
    // RESOURCE_DEPENDENT activity with no driving assignment; the engine carries it and counts it
    // (produce-and-flag). Always false otherwise, so the byte-identical path is unchanged.
    if (activity.resourceDriverMissing) resourceDriverMissingCount += 1;
    // N15 (ADR-0035 §12): a Start-No-Earlier-Than whose date is before the data date is honoured but
    // cannot pull work before it — a WARNING (not a violation), derived purely from the inputs.
    if (
      activity.constraintType === 'SNET' &&
      activity.constraintDate !== undefined &&
      activity.constraintDate !== null &&
      activity.constraintDate < dataDate
    ) {
      constraintWarningCount += 1;
    }
    // N25 (ADR-0043, ADR-0035 §30): an external early start dated before the data date is honoured but
    // clamped to the data-date floor — the same "date before the data date" warning class as N15. Skipped
    // when external is ignored (the bound isn't applied) or absent (the byte-identical path).
    if (
      !ignoreExternalRelationships &&
      activity.externalEarlyStart != null &&
      activity.externalEarlyStart < dataDate
    ) {
      constraintWarningCount += 1;
    }
    if (externalDriven.get(id)) externalDrivenCount += 1;
    const esInst = earlyStart.get(id)!;
    const efInst = earlyFinish.get(id)!;
    const lsInst = lateStart.get(id)!;
    const lfInst = lateFinish.get(id)!;

    // Float is the working time between the early and late positions on the activity's OWN calendar
    // (P6). Both the finish-side (LF−EF) and start-side (LS−ES) spans are computed; the plan's
    // `totalFloatMode` (M6-F3, ADR-0035 §18) selects which is exposed as `totalFloat`. `FINISH` (the
    // default) matches the pre-M6 value — and, for a progressed activity, reflects the remaining work
    // (its start-side span collapses on the frozen actual start). On the all-inherit, unprogressed
    // path the two spans are equal, so every mode is byte-identical to the pre-M2 `lateStart − earlyStart`.
    const finishFloat = cal.workingTimeBetween(
      absMinutesToInstant(efInst),
      absMinutesToInstant(lfInst),
    );
    const startFloat = cal.workingTimeBetween(
      absMinutesToInstant(esInst),
      absMinutesToInstant(lsInst),
    );
    const totalFloat =
      totalFloatMode === 'START'
        ? startFloat
        : totalFloatMode === 'SMALLEST'
          ? Math.min(startFloat, finishFloat)
          : finishFloat;
    // Criticality by the plan's definition (M6-F2): the driving chain (LONGEST_PATH) or total float ≤
    // the threshold (TOTAL_FLOAT, default; threshold 0 ⇒ byte-identical to the pre-M6 `totalFloat <= 0`).
    const byDefinition =
      criticalDefinition === 'LONGEST_PATH'
        ? onLongestPath.has(id)
        : totalFloat <= criticalThreshold;
    // Make-open-ends-critical (M6-F4): OR an open end (no predecessors or no successors) into the
    // definition when the option is on — never dropping an already-critical member. Off ⇒ unchanged.
    const isOpenEnd = graph.incoming.get(id)!.length === 0 || graph.outgoing.get(id)!.length === 0;
    // A Level-of-Effort activity is NEVER critical (ADR-0035 §21), even though its pinned late = early
    // gives it total float 0 (which would otherwise satisfy `TOTAL_FLOAT ≤ 0`) and it is often an open
    // end. The guard overrides both the definition and the make-open-ends option. A WBS-summary is never
    // critical either (§24) — its pinned late = early gives it total float 0, and having no edges it is
    // always an open end, so the guard overrides both here as well.
    //
    // **Finished work is never critical** (2027-01-01, the owner's choice). It cannot delay anything any
    // more, but its late dates are its actual ones, so its float is 0 and every completed activity was
    // marked and counted as critical.
    const isFinished = progressOf.get(id)!.status === 'COMPLETE';
    const isCritical =
      !activityIsLoe &&
      !activityIsSummary &&
      !isFinished &&
      (byDefinition || (makeOpenEndsCritical && isOpenEnd));
    // Near-critical stays total-float-based and never overlaps critical: a positive-but-small float that
    // is not already flagged critical. On the default path (threshold 0) this equals the old predicate.
    // The band is five working days of the activity's OWN calendar (#522): the float above is working
    // minutes on that calendar, so the day it is counted in is that calendar's, not a fixed 1,440.
    const nearCriticalThresholdMinutes =
      NEAR_CRITICAL_THRESHOLD_DAYS * (activity.dayFactorMinutes ?? DEFAULT_DAY_FACTOR_MINUTES);
    const isNearCritical =
      !isCritical && totalFloat > 0 && totalFloat <= nearCriticalThresholdMinutes;
    if (isCritical) criticalCount += 1;
    if (isNearCritical) nearCriticalCount += 1;

    // Free float (M6-F1, ADR-0035 §17–§20): how far the activity can slip its finish without delaying the
    // EARLY start of ANY successor. For each outgoing edge, `backwardUpperBound` seeded with the
    // SUCCESSOR'S EARLY dates (rather than its late dates) yields the finish instant beyond which this
    // activity would push that successor's early start; the tightest such gap — working time on the
    // activity's OWN calendar (P6/ADR-0037 §4) — is the free float. An OPEN END (no successors) can
    // slip up to its total float, so it takes that (the standard tail identity FF = TF). Free float
    // can never exceed total float (a universal CPM identity), so the result is capped at it.
    const effDurationForFF = effectiveDurationById.get(id) ?? duration;
    const outgoing = graph.outgoing.get(id)!;
    let freeFloat: number;
    if (activityIsLoe || activityIsSummary) {
      // A Level-of-Effort activity carries no float of its own (ADR-0035 §21): its span is pinned to its
      // neighbours, so it can slip by nothing — free float is 0, never the negative value the raw
      // FF-successor gap math would give for a hammock that ends at its latest (not tightest) successor.
      // A WBS-summary is the same (§24): its span is rolled up from its branch and it has no successors,
      // so its free float is 0 by convention rather than the tail identity FF = TF an open end would give.
      freeFloat = 0;
    } else if (outgoing.length === 0) {
      freeFloat = totalFloat;
    } else {
      let minGap = Infinity;
      for (const edge of outgoing) {
        const succEs = earlyStart.get(edge.successorId)!;
        const succEf = earlyFinish.get(edge.successorId)!;
        const bound = backwardUpperBound(edge, succEs, succEf, cal, effDurationForFF, planCalendar);
        const gap = cal.workingTimeBetween(absMinutesToInstant(efInst), absMinutesToInstant(bound));
        if (gap < minGap) minGap = gap;
      }
      freeFloat = Math.min(minGap, totalFloat);
    }
    // ALAP zero-free-float refinement (M6-F5, ADR-0035 §11). A flagged As-Late-As-Possible activity is
    // DISPLAYED as late as its successors allow — its effective placement consumes its free float, so at
    // that placement free float is 0. This is display-only: `early*`/`late*`/`totalFloat` stay a pure
    // function of the network (the placement start is `earlyStart + freeFloat`; an open end, with no
    // successors, falls back to its late dates per §11). Reporting `freeFloat = 0` is the machine-readable
    // signal of that placement.
    if (activity.scheduleAsLateAsPossible) freeFloat = 0;

    // Own-calendar offsets (for the inclusive-date mapping) and plan-frame offsets (exposed).
    const esOwn = offsetFromDataDate(cal, dataDateAbs, esInst);
    const efOwn = offsetFromDataDate(cal, dataDateAbs, efInst);
    const lsOwn = offsetFromDataDate(cal, dataDateAbs, lsInst);
    const lfOwn = offsetFromDataDate(cal, dataDateAbs, lfInst);
    // Point-like ⇒ finish maps to the start day (a milestone or a zero-length span). For a normal
    // activity this is exactly `duration === 0` (byte-identical); a Level-of-Effort activity has a
    // DERIVED span, so its point-ness is read from the computed instants (a no-span LOE collapses to
    // its start), not its always-zero input duration. A WBS-summary likewise has a DERIVED (rolled-up)
    // span — read from the instants — so an empty summary collapsed to the data date reads as point-like.
    const pointLike = activityIsLoe || activityIsSummary ? efInst === esInst : duration === 0;
    const inclusiveFinishOwn = pointLike ? esOwn : efOwn - 1;
    const inclusiveLateFinishOwn = pointLike ? lsOwn : lfOwn - 1;
    const drawnSpan = drawnSpans.get(id);
    const vDisplayInst = drawnSpan?.start ?? visualDisplayStart.get(id)!;
    /**
     * **An unplaced `WBS_SUMMARY` displays over what it holds** (M-P): `drawnSpans`, above.
     *
     * A summary carries no logic — it is never a dependency endpoint (ADR-0038) — so Pass 2's
     * forward walk has no incoming edge that could reach it and its `logicEarliest` is the bare data
     * date for every summary in every plan. The span is rolled up from the children BELOW Pass 2,
     * which is why it is read here and not at the `display` decision.
     *
     * Reading `vDisplayOwn` rendered a summary at the data date whatever its children did. That is
     * **invisible to a fixture whose children start ON the data date**, which is how FC-11's first
     * draft passed against it — the case was written, it went green, and only a probe with a
     * late-starting child showed the summary sitting five days left of its own subtree (ADR-0093's
     * "a green result that cannot tell correct from nothing-to-test").
     *
     * A PLACED summary still honours its placement: this is the resting state, not a ruling on
     * whether a summary may be placed at all, which is ADR-0063's question and not this pass's.
     */
    const vDisplayOwn = offsetFromDataDate(cal, dataDateAbs, vDisplayInst);
    /**
     * **The placed bar's LENGTH is Pass 1's length, and it is read the way Pass 1 reads it** (M-P,
     * `docs/specs/one-planning-surface/`).
     *
     * This was `duration === 0 ? vDisplayOwn : vDisplayOwn + duration - 1` — the INPUT duration,
     * which is right for a plain unprogressed task and wrong for every activity whose span is
     * derived. An LOE and a `WBS_SUMMARY` both carry an always-zero input duration (ADR-0035
     * §21/§24), so the old expression collapsed each of them to a **point** wherever the placed
     * basis was read, while Pass 1 rendered their full rolled-up span two lines above. An
     * in-progress activity diverged the other way: Pass 1 schedules the REMAINING work, so its bar
     * is shorter than `duration`, and the placed basis drew it at full length.
     *
     * Reusing `pointLike` rather than restating it is the point. That rule is **type-dependent**
     * (`activityIsLoe || activityIsSummary ? efInst === esInst : duration === 0`) and a re-derived
     * copy collapses a zero-duration TASK, which is a task and not a milestone (ADR-0035 §22). With
     * `pointLike` shared and the span taken from the same instants, substituting `esOwn` for
     * `vDisplayOwn` reproduces `inclusiveFinishOwn` **exactly** — so an unplaced activity is
     * byte-identical to Pass 1 by construction rather than by coincidence, which is FC-11's bar.
     */
    const vSpanOwn = drawnSpan
      ? offsetFromDataDate(cal, dataDateAbs, drawnSpan.finish) - vDisplayOwn
      : efOwn - esOwn;
    const vPointLike = drawnSpan ? drawnSpan.finish === drawnSpan.start : pointLike;
    const vInclusiveFinishOwn = vPointLike ? vDisplayOwn : vDisplayOwn + vSpanOwn - 1;
    /**
     * **Why the placement conflicts — the upper bound, which the shipped flag never covered** (M-D,
     * `docs/specs/one-planning-surface/m-d/upper-bound.md`).
     *
     * `visualConflictMap` holds Pass 2's own question: is the placement EARLIER than logic allows?
     * Nothing asked the other side, so a bar placed past an explicit `SNLT`/`FNLT`/`MSO`/`MFO`
     * ceiling reported `visualConflict: false` — measured, on all four.
     *
     * **Derived here and not in Pass 2**, because Pass 2 runs ABOVE the backward pass and no
     * constraint-clamped bound exists where the placement is decided. Same ordering trap the
     * summary rollup hit at M-P.
     *
     * **The ceiling is the EXISTING clamps with a sentinel logic bound, not a second backward
     * pass** (SQ-e stands). Handing them `MAX_SAFE_INTEGER` makes each kind answer with its own
     * bound and nothing else: `SNLT`/`FNLT` return the constraint, `MSO`/`MFO` return their pin
     * (they ignore the logic bound by design), and `SNET`/`FNET`/absent return the sentinel
     * unchanged — which is how "there is no ceiling" is spelled.
     */
    const NO_CEILING = Number.MAX_SAFE_INTEGER;
    const constraintCeiling = clampSecondaryBackwardFinish(
      activity,
      clampBackwardFinish(activity, NO_CEILING, cal, dataDateAbs),
      cal,
      dataDateAbs,
    );
    // The placed bar's own finish instant, spanned the way the bar is drawn (M-P's derived span) so
    // the comparison is about the picture rather than about an input the bar may not use.
    const vPlacedFinishInst =
      drawnSpan?.finish ??
      (vSpanOwn === 0 ? vDisplayInst : advanceWorking(cal, vDisplayInst, vSpanOwn));
    // **No explicit "is there a ceiling?" test, and that is measured rather than an oversight.** A
    // `constraintCeiling !== NO_CEILING` conjunct was written here first and a mutation sweep showed
    // it cannot fail: the sentinel is `MAX_SAFE_INTEGER`, so `vPlacedFinishInst > constraintCeiling`
    // is already false wherever no constraint supplied one. An untestable guard is worse than none —
    // it reads as protection and pins nothing.
    const visualConflictReason: VisualConflictReason = visualConflictMap.get(id)
      ? 'EARLIER_THAN_LOGIC'
      : activity.visualStart != null && vPlacedFinishInst > constraintCeiling
        ? 'LATER_THAN_BOUND'
        : null;

    // A frozen actual endpoint (M2) displays its actual date VERBATIM: the data-date-anchored offset
    // mapping is lossy for instants BEFORE the data date (a completed/started activity in the past —
    // a non-working gap between the actual and the data date collapses to zero working-minutes), and
    // "actuals never move" (ADR-0035 §1). Computed endpoints (≥ the data date) use the normal mapping.
    const started = progress.actualStartInst !== null;
    const isComplete = progress.status === 'COMPLETE';
    /**
     * **A finish milestone is reported on the day it closes** (#381; amends ADR-0023 §4; #539,
     * ADR-0207 D3). It sits on the boundary its predecessor finishes at, which is the start of the NEXT
     * working minute, and ADR-0023 dated a zero-duration node by that minute's day — so it read the day
     * after (after a Friday finish, the Monday). P6 and NetPoint print the predecessor's last day, and
     * so does a task's finish here. Only the reported day moves: the instant, the float and every
     * successor are unchanged. A start milestone keeps its start's day, which is already right.
     *
     * The day is read from the INSTANT, not the working-minute offset (#539): the offset cannot tell
     * Friday 16:00 from the Sunday 19:00 that weekend work ended at, so a milestone kept at the latter
     * read Friday. `dayOf` is that choice for one instant; every other type reads its own offset.
     */
    const dayOf = (inst: number, ownOffset: number): string =>
      activity.type === 'FINISH_MILESTONE'
        ? finishMilestoneReportedDate(cal, dataDate, dataDateAbs, inst)
        : workingIndexDate(cal, dataDate, ownOffset);
    // A finish milestone the planner placed reads back the day they typed (#539, ADR-0207 D2): its
    // instant is the end of that day, which on a Sunday is the Monday opening and would read Friday.
    const placedDayOf = (inst: number, ownOffset: number): string =>
      activity.type === 'FINISH_MILESTONE' &&
      activity.visualStart != null &&
      activity.visualStart.length === 10
        ? activity.visualStart
        : dayOf(inst, ownOffset);
    const earlyStartDate = started ? activity.actualStart! : dayOf(esInst, esOwn);
    const earlyFinishDate = isComplete ? activity.actualFinish! : dayOf(esInst, inclusiveFinishOwn);
    // A milestone with no negative float sits where its early position is on its own calendar, so a
    // late date earlier than the early one would claim float it does not have: its late dates are
    // never read before the early date (a finish milestone after weekend work, whose late instant is
    // the Monday opening the work leads to, reads the Sunday it closes).
    const lateDayOf = (inst: number, ownOffset: number): string => {
      const day = dayOf(inst, ownOffset);
      return activity.type === 'FINISH_MILESTONE' && finishFloat >= 0 && day < earlyStartDate
        ? earlyStartDate
        : day;
    };
    const lateStartDate = started ? activity.actualStart! : lateDayOf(lsInst, lsOwn);
    const lateFinishDate = isComplete
      ? activity.actualFinish!
      : lateDayOf(lsInst, inclusiveLateFinishOwn);
    // Pass 2 defers to Pass 1 wherever an actual froze an endpoint (M-P) — see the two
    // `visualEffective*` fields below for why this is one predicate and not two.
    const frozenByActuals = isFrozenByActuals(progress);

    // Project finish = the latest inclusive finish INSTANT, displayed on its own calendar. A task's
    // last occupied minute is `efInst − 1` (one real minute before its exclusive end boundary); a
    // milestone TYPE occupies its start instant. This keeps a finish milestone pinned one boundary
    // past a task that ends at the same instant winning the max. Keyed off the milestone **type**, not
    // `duration === 0` (ADR-0035 §22): a zero-duration TASK is a task here, so it loses the tie-break
    // to a finish milestone at the same instant (and `esInst === efInst` for it, so `efInst − 1` is
    // its own last minute).
    // A zero-span activity now keeps its logic instant (#539), but the project finish DATE is still
    // decided among them at the position each was ranked at before: rolled onto its own calendar. That
    // is what keeps the tie-breaks above (a finish milestone beats a zero-duration task at the same
    // instant, which beats a task ending there) exactly as they were on a single calendar.
    const rankInst = (inst: number): number =>
      isZeroSpan(activity) ? rollForwardToWorking(cal, inst) : inst;
    const inclusiveFinishInstant = isMilestone(activity.type)
      ? rankInst(esInst)
      : rankInst(efInst) - 1;
    // A Level-of-Effort activity never defines the project finish DATE either (§21) — consistent with
    // its exclusion from `projectFinishInstant` above; its span mirrors a real successor that is already
    // in this max. A WBS-summary is excluded the same way (§24): its rolled-up finish mirrors a real
    // branch member already in this max, so it can never define the project finish date.
    if (
      !activityIsLoe &&
      !activityIsSummary &&
      (maxInclusiveFinishInstant === null || inclusiveFinishInstant > maxInclusiveFinishInstant)
    ) {
      maxInclusiveFinishInstant = inclusiveFinishInstant;
      projectFinishDate = earlyFinishDate;
    }

    // The instants the drawn bar occupies — the SAME ones `visualEffectiveStart/Finish` are dated from,
    // so an offset and its date cannot disagree (#413). A bar frozen by actuals is drawn on Pass 1's span;
    // every other bar on Pass 2's, a derived one's being the span of what it covers as drawn.
    const drawnOnPass1 = frozenByActuals;
    const placedStartInst = drawnOnPass1 ? esInst : vDisplayInst;
    const placedFinishInst = drawnOnPass1 ? efInst : vPlacedFinishInst;

    // The rolled instants the passes stored (post rollForward/Math.max), so the figure is the length of the
    // drawn span; absent for any other type so a plan with neither is byte-identical (the parity gate).
    const derivedSpan =
      (activityIsLoe && !loeNoSpan.get(id)) || (activityIsSummary && !emptySummaries.has(id));

    results.push({
      activityId: id,
      earlyStartOffset: offsetFromDataDate(planCalendar, dataDateAbs, esInst),
      earlyFinishOffset: offsetFromDataDate(planCalendar, dataDateAbs, efInst),
      placedStartOffset: offsetFromDataDate(planCalendar, dataDateAbs, placedStartInst),
      placedFinishOffset: offsetFromDataDate(planCalendar, dataDateAbs, placedFinishInst),
      // Pass 2's own pass-on, exposed rather than re-derived by levelling (in memory only).
      passOnStartInstant: visualPropStart.get(id)!,
      passOnFinishInstant: visualPropFinish.get(id)!,
      // The instants the stored placed and late dates are dated from, exposed so a plan can keep them
      // beside the dates (ADR-0212 D1). The same four values the offsets below are projected from.
      placedStartInstant: placedStartInst,
      placedFinishInstant: placedFinishInst,
      lateStartInstant: lsInst,
      lateFinishInstant: lfInst,
      lateStartOffset: offsetFromDataDate(planCalendar, dataDateAbs, lsInst),
      lateFinishOffset: offsetFromDataDate(planCalendar, dataDateAbs, lfInst),
      totalFloat,
      freeFloat,
      isCritical,
      isNearCritical,
      constraintViolated: constraintViolated.get(id) ?? false,
      // External-driven (§30) is present only when true — absent on the no-external path (parity),
      // mirroring the optional levelling-overlay fields below.
      ...(externalDriven.get(id) ? { externalDriven: true } : {}),
      ...(derivedSpan
        ? {
            derivedDurationMinutes: cal.workingTimeBetween(
              absMinutesToInstant(drawnSpan?.start ?? esInst),
              absMinutesToInstant(drawnSpan?.finish ?? efInst),
            ),
          }
        : {}),
      loeNoSpan: loeNoSpan.get(id) ?? false,
      resourceDriverMissing: activity.resourceDriverMissing ?? false,
      earlyStart: earlyStartDate,
      earlyFinish: earlyFinishDate,
      lateStart: lateStartDate,
      lateFinish: lateFinishDate,
      /**
       * **An activity carrying ANY actual renders where Pass 1 renders it** (M-P; ADR-0035 §1,
       * "actuals never move"). One rule, deliberately, rather than three branches shadowing Pass 1's
       * three: a placement is **inert against a reported actual**, so the honest expression is "defer
       * to Pass 1", not "re-derive what Pass 1 derived".
       *
       * Pass 1 has had those branches since M2 and Pass 2 had **none** of them, so a progressed
       * activity rendered in two places at once — its early bar on its actuals, its placed bar on the
       * data-date-anchored offset mapping, which is lossy for any instant BEFORE the data date. The
       * epic's spec §1.2 claimed "Early is Visual's resting state" and cited a fixture of five plain
       * unprogressed tasks: true of that fixture, false of any plan anybody has reported progress on.
       *
       * `started || isComplete` rather than `started` alone, because `resolveProgress` derives the
       * two **independently** (`progress.ts:84-86`) — an activity with an `actualFinish` and no
       * `actualStart` is COMPLETE with `actualStartInst === null`, and Pass 1 then takes its start
       * from the computed mapping and its finish from the actual. That shape is refused at the public
       * boundary (N06 `FINISH_WITHOUT_START`) and reachable here, which is the level the parity
       * condition is judged at. Its Pass 1 start can land AFTER its finish; parity means reproducing
       * that, not quietly improving on it.
       *
       * A placed AND started activity is a real combination and the actual wins — a reader will
       * assume it goes the other way, so `compute.visual.spec.ts` asserts it.
       */
      visualEffectiveStart: frozenByActuals
        ? earlyStartDate
        : placedDayOf(vDisplayInst, vDisplayOwn),
      visualEffectiveFinish: frozenByActuals
        ? earlyFinishDate
        : placedDayOf(vDisplayInst, vInclusiveFinishOwn),
      // Two-sided now (M-D): the flag fires for a placement earlier than logic allows AND for one
      // past an explicit ceiling. A plan with a breaching placement newly reports a conflict and
      // newly appears in the ADR-0094 cycle — a deliberate change to a shipped flag, which is what
      // this milestone's "two-sided conflict" means.
      visualConflict: visualConflictReason !== null,
      visualConflictReason,
      visualDriftMinutes: visualDriftMap.get(id)!,
      // Remaining float (M-D): the room a placement has NOT already spent. Subtracted in minutes
      // and converted once at the write boundary — see the field's docblock for why a client
      // subtracting the two day columns gets a different, wrong answer.
      remainingFloatMinutes: totalFloat - (visualDriftMap.get(id) ?? 0),
    });
  }

  const summary: EngineSummary = {
    activityCount: results.length,
    criticalCount,
    nearCriticalCount,
    constraintViolationCount,
    constraintWarningCount,
    loeNoSpanCount,
    resourceDriverMissingCount,
    // External-driven count (§30) is present only when non-zero — absent (⇔ 0) on the no-external path
    // so existing summary snapshots stay byte-identical.
    ...(externalDrivenCount > 0 ? { externalDrivenCount } : {}),
    expectedFinishAppliedCount,
    projectFinishOffset:
      projectFinishInstant === null
        ? null
        : offsetFromDataDate(planCalendar, dataDateAbs, projectFinishInstant),
    projectFinish: projectFinishDate,
  };

  return { results, edges: edgeResults, summary };
}
