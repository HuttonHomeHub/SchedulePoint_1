import { Injectable } from '@nestjs/common';
import type { Activity, Plan } from '@prisma/client';
import {
  exportSchedule,
  MAX_NOTES,
  type ExportFormat,
  type ExportGraph,
  type InterchangeReport,
} from '@repo/interchange';
import { SWIMLANE_LIMIT } from '@repo/types';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import type { Permission, Principal } from '../../common/auth/principal';
import { ForbiddenError, NotFoundError, ValidationError } from '../../common/errors/domain-errors';
import { formatCalendarDate } from '../../common/validation/calendar-date';
import { ActivityRepository } from '../activities/activity.repository';
import { CalendarRepository, type CalendarWithExceptions } from '../calendars/calendar.repository';
import { MINUTES_PER_HOUR } from '../calendars/hours-per-day';
import { CodeTypeRepository } from '../codes/code-type.repository';
import { DependencyRepository, type ExportEdge } from '../dependencies/dependency.repository';
import { NoteRepository } from '../notes/note.repository';
import { OrganizationsService } from '../organizations/organizations.service';
import { PlanRepository } from '../plans/plan.repository';
import { ResourceAssignmentRepository } from '../resources/resource-assignment.repository';
import { ResourceRepository } from '../resources/resource.repository';
import { SwimlaneRepository } from '../swimlanes/swimlane.repository';

import { INTERCHANGE_EXPORT } from './interchange-permissions';
import { EXPORT_NOTES_MAX_BYTES } from './interchange.constants';
import { withPlannerLabels } from './report-labels';

/** Machine-readable reasons carried in an export {@link ValidationError}'s `details.reason`. */
export const EXPORT_ERROR = {
  /** The requested `format` is not one this milestone can export (M4b serialises XER + MSPDI). */
  UNSUPPORTED_FORMAT: 'EXPORT_UNSUPPORTED_FORMAT',
  /** The plan is past the shared graph-size ceiling (mirrors the import limit). */
  TOO_LARGE: 'EXPORT_TOO_LARGE',
  /** The assembled graph is internally inconsistent. Unreachable for trusted domain data — a defensive
   * backstop that mirrors the import `INCONSISTENT_GRAPH` handling. */
  INCONSISTENT_GRAPH: 'EXPORT_INCONSISTENT_GRAPH',
} as const;

/** The interchange formats M4b can serialise, each with the file extension + MIME its download uses. */
const SUPPORTED_FORMATS: Readonly<
  Record<ExportFormat, { extension: string; contentType: string }>
> = {
  // P6 XER is tab-delimited text with no registered media type → the safe binary-download default.
  xer: { extension: 'xer', contentType: 'application/octet-stream' },
  // MSPDI is XML → the correct, descriptive media type.
  mspdi: { extension: 'xml', contentType: 'application/xml' },
};

/** Narrow an untrusted `format` string to a supported {@link ExportFormat}, or `undefined`. */
function toExportFormat(format: string): ExportFormat | undefined {
  return Object.hasOwn(SUPPORTED_FORMATS, format) ? (format as ExportFormat) : undefined;
}

/** The result of a successful export: the file bytes, a safe download filename, MIME, and the honest report. */
export interface ExportResult {
  readonly bytes: Uint8Array;
  readonly filename: string;
  readonly contentType: string;
  readonly report: InterchangeReport;
}

/**
 * The **read-side of schedule interchange** (ADR-0050 M4a): a thin, READ-ONLY NestJS surface over the pure
 * `@repo/interchange` exporter. It is the mirror of {@link InterchangeService} on the write side, deliberately
 * kept in its own service so the read path (no transaction, no engine, no persistence) never entangles with
 * the transactional import.
 *
 * {@link exportPlan} resolves the org from the caller's own memberships (anti-IDOR), asserts the
 * `interchange:export` capability (held by every member — export reads on-screen-readable schedule data),
 * scopes the target plan to that org (anti-IDOR), reads the plan's **core network** (plan + calendars +
 * activities + dependencies, plus the resources/assignments the exporter reports as out-of-M4a-scope drops)
 * into an {@link ExportGraph}, and hands it to the pure `exportXer`. Nothing is written — the CPM engine and
 * the recalc parity golden suite are untouched.
 */
@Injectable()
export class ExportService {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly plans: PlanRepository,
    private readonly calendars: CalendarRepository,
    private readonly activities: ActivityRepository,
    private readonly dependencies: DependencyRepository,
    private readonly resources: ResourceRepository,
    private readonly assignments: ResourceAssignmentRepository,
    private readonly swimlanes: SwimlaneRepository,
    private readonly notes: NoteRepository,
    private readonly codeTypes: CodeTypeRepository,
    @InjectPinoLogger(ExportService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Export a plan as a foreign schedule file. Throws {@link ValidationError} (422 `EXPORT_UNSUPPORTED_FORMAT`)
   * for an unsupported format, {@link NotFoundError} (404) when the org/plan is not the caller's (anti-IDOR),
   * {@link ForbiddenError} (403) without the capability, and {@link ValidationError} (422) when the pure
   * exporter rejects the assembled graph (size ceiling / defensive inconsistency backstop).
   */
  async exportPlan(
    principal: Principal,
    orgSlug: string,
    planId: string,
    format: string,
  ): Promise<ExportResult> {
    // XER + MSPDI for M4b. Reject an unknown format before any read (a cheap, side-effect-free guard).
    const exportFormat = toExportFormat(format);
    if (exportFormat === undefined) {
      throw new ValidationError(
        `Unsupported export format "${format}". Supported formats: "xer", "mspdi".`,
        { reason: EXPORT_ERROR.UNSUPPORTED_FORMAT },
      );
    }

    // Org scope from the caller's OWN memberships (anti-IDOR: a non-member 404s the org).
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, INTERCHANGE_EXPORT, organization.id);

    // Anti-IDOR: the target plan must be an active plan in the caller's resolved org.
    const plan = await this.plans.findActiveByIdInOrg(planId, organization.id);
    if (!plan) throw new NotFoundError('Plan not found.');

    const graph = await this.readGraph(organization.id, plan);

    const result = exportSchedule({ graph, format: exportFormat });
    if (!result.ok) {
      // The graph is assembled from trusted domain rows, so a reject is either the shared size ceiling
      // (a real, user-safe "too large") or the defensive schema backstop (should be unreachable).
      this.logger.warn(
        {
          organizationId: organization.id,
          planId,
          userId: principal.userId,
          stage: result.error.stage,
          code: result.error.code,
        },
        'interchange export rejected the assembled graph',
      );
      throw new ValidationError(result.error.message, {
        reason:
          result.error.stage === 'limit' ? EXPORT_ERROR.TOO_LARGE : EXPORT_ERROR.INCONSISTENT_GRAPH,
        code: result.error.code,
      });
    }

    const spec = SUPPORTED_FORMATS[exportFormat];
    const filename = `${slugify(plan.name)}.${spec.extension}`;
    this.logger.info(
      {
        organizationId: organization.id,
        planId,
        userId: principal.userId,
        format,
        mapped: result.report.mapped,
        approximations: result.report.approximations.length,
        repairs: result.report.repairs.length,
        drops: result.report.drops.length,
      },
      'interchange export produced a file',
    );
    return {
      bytes: result.bytes,
      filename,
      contentType: spec.contentType,
      report: withPlannerLabels(result.report, graph),
    };
  }

  /**
   * Read a plan's core network into an {@link ExportGraph} — the mirror of the import commit's
   * {@link InterchangeService.persistGraph}. Every read is org-scoped and excludes soft-deletes, and every
   * cross-reference (default calendar, activity/resource calendar, WBS parent, dependency endpoints,
   * assignment endpoints) resolves by domain id, so the exporter needs no database access. Calendars are
   * loaded by the id SET the plan actually uses (plan default + each activity's + each resource's own),
   * batched — never a query-per-calendar. Resources/assignments are read too so the exporter reports them
   * as out-of-M4a-scope drops honestly (their counts feed `report.drops`); constraints, progress and WBS
   * parentage are read from the same activity rows for the same reason.
   */
  private async readGraph(organizationId: string, plan: Plan): Promise<ExportGraph> {
    const [
      activityRows,
      dependencyRows,
      assignmentRows,
      swimlaneRows,
      laneRows,
      noteRows,
      planNotes,
      codeTypeCount,
      swimlaneCodeType,
    ] = await Promise.all([
      this.activities.findAllActiveByPlan(organizationId, plan.id),
      this.dependencies.findAllActiveByPlan(organizationId, plan.id),
      this.assignments.findManyActiveByPlan(organizationId, plan.id),
      // The cap is the swimlanes module's own, so one page is the whole list (it is the default page).
      this.swimlanes.findManyActiveByPlan({
        organizationId,
        planId: plan.id,
        take: SWIMLANE_LIMIT,
      }),
      this.activities.findSwimlaneLanesForPlan(organizationId, plan.id),
      // Bounded in rows and bytes, and paged: a plan cannot make one export hold unbounded text.
      this.notes.findActiveActivityNotesForExport(organizationId, plan.id, {
        maxNotes: MAX_NOTES,
        maxBytes: EXPORT_NOTES_MAX_BYTES,
      }),
      // Plan notes have no field in either format; they are only counted for the report.
      this.notes.countActiveForPlan(organizationId, plan.id, 'PLAN'),
      // No export writes P6 activity codes yet (ADR-0210 D13); they are counted so the report says so.
      this.codeTypes.countActive(organizationId, plan.id),
      plan.swimlaneSource === 'ACTIVITY_CODE' && plan.swimlaneCodeTypeId !== null
        ? this.codeTypes.findActiveInPlan(plan.swimlaneCodeTypeId, plan.id, organizationId)
        : Promise.resolve(null),
    ]);

    if (swimlaneRows.length >= SWIMLANE_LIMIT) {
      // The read is capped at the swimlanes module's own limit, as the import side's is; reaching it
      // means the list may be the whole plan or a clip of it, and the file is written from what was read.
      this.logger.warn(
        { organizationId, planId: plan.id, limit: SWIMLANE_LIMIT },
        'interchange export read the swimlane limit; the swimlane list may be clipped',
      );
    }

    // Membership as the member screen draws it: a swimlane that has been deleted is not one, so its
    // members are in "No swimlane" (their kept id is only for a restore). The lane is the one stored
    // against the SWIMLANE basis of the swimlane they are in - a row for another swimlane is stale.
    const activeSwimlaneIds = new Set(swimlaneRows.map((s) => s.id));
    const laneOf = new Map(
      laneRows.map((l) => [`${l.activityId}|${l.swimlaneId ?? ''}`, l.laneIndex] as const),
    );

    // Resolve only the resources this plan's assignments reference (batched, org-scoped).
    const resourceIds = [...new Set(assignmentRows.map((a) => a.resourceId))];
    const resourceRows = await this.resources.findActiveByIdsInOrg(resourceIds, organizationId);

    // The calendar id SET the plan uses: its default + every activity's own + every resource's own.
    const calendarIdSet = new Set<string>();
    if (plan.calendarId !== null) calendarIdSet.add(plan.calendarId);
    for (const a of activityRows) if (a.calendarId !== null) calendarIdSet.add(a.calendarId);
    for (const r of resourceRows) if (r.calendarId !== null) calendarIdSet.add(r.calendarId);
    const calendarRows = await this.calendars.findActiveDetailByIdsInOrg(
      [...calendarIdSet],
      organizationId,
    );

    // The ids actually LOADED (a soft-deleted calendar/activity referenced by another row is not in the
    // graph) — so a dangling reference is coerced to null rather than emitted as an unresolvable key.
    const loadedCalendarIds = new Set(calendarRows.map((c) => c.id));
    const activityIds = new Set(activityRows.map((a) => a.id));

    // Notes of the activities in this graph only, in the order read. A note whose activity is not in the
    // graph (soft-deleted) is not exported and not counted as left out: it is deleted. Past the ceiling
    // the rest is counted, so the report says how many were left out rather than truncating silently.
    const exportNotes = noteRows.notes.filter((n) => activityIds.has(n.activityId));
    const unwrittenNotes = noteRows.truncated
      ? Math.max(
          0,
          (await this.notes.countActiveForPlan(organizationId, plan.id, 'ACTIVITY')) -
            exportNotes.length,
        )
      : 0;

    const calendarKeyOrNull = (id: string | null): string | null =>
      id !== null && loadedCalendarIds.has(id) ? id : null;

    return {
      plan: {
        name: plan.name,
        dataDate: formatCalendarDate(plan.plannedStart),
        defaultCalendarKey: calendarKeyOrNull(plan.calendarId),
        // Where the plan's swimlanes come from; the pure mapper decides whether and how to write them.
        // The XER/MSPDI layout fields have no form for an ACTIVITY_CODE source (ADR-0156's amendment); it
        // travels as NONE until the codes export (p6-activity-codes M6) gives it one, and the report names
        // the code through `swimlaneCodeName` (ADR-0210).
        swimlaneSource: plan.swimlaneSource === 'ACTIVITY_CODE' ? 'NONE' : plan.swimlaneSource,
        swimlaneWbsLevel: plan.swimlaneWbsLevel,
      },
      swimlanes: swimlaneRows.map((s) => ({ key: s.id, name: s.name })),
      ...(exportNotes.length === 0
        ? {}
        : {
            notes: exportNotes.map((n) => ({ activityKey: n.activityId, body: n.body })),
          }),
      ...(planNotes === 0 ? {} : { planNoteCount: planNotes }),
      ...(codeTypeCount === 0 ? {} : { codeTypeCount }),
      ...(swimlaneCodeType === null ? {} : { swimlaneCodeName: swimlaneCodeType.name }),
      ...(unwrittenNotes === 0 ? {} : { unwrittenNoteCount: unwrittenNotes }),
      calendars: calendarRows.map((c) => this.toExportCalendar(c)),
      activities: activityRows.map((a) => ({
        key: a.id,
        // task_code is mandatory in P6 and the export schema; an activity created directly may carry no
        // code, so fall back to its id (stable, unique) rather than fail the whole export.
        code: a.code !== null && a.code.length > 0 ? a.code : a.id,
        name: a.name,
        type: toExportActivityType(a.type),
        durationMinutes: a.durationMinutes,
        // The engine-derived span of a summary or LOE (ADR-0197), for the one format that states it. The
        // mapper gates on type and on the format, so a stale value on another type is never emitted.
        derivedDurationMinutes: a.derivedDurationMinutes,
        // What the engine worked out, so another tool can draw the plan without scheduling it. Null on a
        // plan that has never been calculated.
        computed:
          a.earlyStart === null || a.earlyFinish === null
            ? null
            : {
                earlyStart: formatCalendarDate(a.earlyStart),
                earlyFinish: formatCalendarDate(a.earlyFinish),
                lateStart: dateOrNull(a.lateStart),
                lateFinish: dateOrNull(a.lateFinish),
                totalFloatMinutes: a.totalFloatMinutes,
              },
        calendarKey: calendarKeyOrNull(a.calendarId),
        // A WBS parent is always a same-plan active activity (the cascade soft-deletes the subtree), so it
        // is in the graph; null out defensively if the referenced row is somehow absent.
        parentKey: a.parentId !== null && activityIds.has(a.parentId) ? a.parentId : null,
        constraintType: a.constraintType,
        constraintDate: dateOrNull(a.constraintDate),
        secondaryConstraintType: a.secondaryConstraintType,
        secondaryConstraintDate: dateOrNull(a.secondaryConstraintDate),
        scheduleAsLateAsPossible: a.scheduleAsLateAsPossible,
        progress: this.toExportProgress(a),
        // The planner's hand-placement. It reaches the graph so the pure mapper can COUNT what the
        // file will not carry — no serialiser reads it (one-planning-surface M-G). Without this the
        // drop report could not be truthful about whether anything was lost, which is the half a
        // bare "not supported" comment would have skipped.
        visualStart: dateOrNull(a.visualStart),
        // The row the bar sits in. With `visualStart`, what a SchedulePoint XER carries back
        // (layout-interchange M3); every other format ignores it.
        laneIndex: a.laneIndex,
        ...(a.swimlaneId !== null && activeSwimlaneIds.has(a.swimlaneId)
          ? {
              swimlaneKey: a.swimlaneId,
              swimlaneLane: laneOf.get(`${a.id}|${a.swimlaneId}`) ?? null,
            }
          : {}),
      })),
      dependencies: dependencyRows.map((d: ExportEdge) => ({
        key: d.id,
        predecessorKey: d.predecessorId,
        successorKey: d.successorId,
        type: d.type,
        lagMinutes: d.lagMinutes,
      })),
      resources: resourceRows
        // A GROUP is a grouping node, not a resource (ADR-0053 §3): it can never be assigned, so it
        // can never be in this set (these rows are resolved FROM the plan's assignments). The filter
        // is a fail-closed type narrowing rather than a cast — the canonical interchange model
        // deliberately has no GROUP kind, and if one ever did reach here it must be DROPPED from the
        // export, never emitted as a phantom resource.
        .filter(
          (r): r is typeof r & { kind: Exclude<typeof r.kind, 'GROUP'> } => r.kind !== 'GROUP',
        )
        .map((r) => ({
          key: r.id,
          name: r.name,
          code: r.code,
          kind: r.kind,
          calendarKey: calendarKeyOrNull(r.calendarId),
          costPerUnit: decimalOrNull(r.costPerUnit),
          maxUnitsPerHour: decimalOrNull(r.maxUnitsPerHour),
        })),
      assignments: assignmentRows.map((a) => ({
        key: a.id,
        activityKey: a.activityId,
        resourceKey: a.resourceId,
        budgetedUnits: decimalToNumber(a.budgetedUnits),
        unitsPerHour: decimalOrNull(a.unitsPerHour),
        isDriving: a.isDriving,
        actualUnits: decimalToNumber(a.actualUnits),
        // Carried so the pure mapper can tell whether this export is about to lose a real value
        // (ADR-0071 §5). Neither serialiser writes it; the report says so, and can only say so
        // truthfully if the number reaches it.
        lagMinutes: a.lagMinutes,
      })),
    };
  }

  /** Map a stored calendar (weekday-minute shift rows + dated exception ranges) to an export calendar. */
  private toExportCalendar(calendar: CalendarWithExceptions): ExportGraph['calendars'][number] {
    return {
      key: calendar.id,
      name: calendar.name,
      // The stored tier (ADR-0053 §5). The pure exporter turns it — plus whether a resource holds the
      // calendar — into the file's own type field (P6 `clndr_type`), so an export→import round trip
      // preserves the tier instead of flattening every calendar into the receiving org's library.
      scope: calendar.scope,
      // The standard working day (ADR-0068) — the exporter writes it as P6's `day_hr_cnt`, so a
      // round trip re-reads durations in days at the length this calendar actually means by a day.
      hoursPerDay: calendar.hoursPerDayMinutes / MINUTES_PER_HOUR,
      shifts: calendar.shifts.map((s) => ({
        weekday: s.weekday,
        startMinute: s.startMinute,
        endMinute: s.endMinute,
      })),
      exceptions: calendar.exceptions.map((e) => ({
        startDate: formatCalendarDate(e.startDate),
        endDate: formatCalendarDate(e.endDate),
        label: e.label,
        windows: e.windows.map((w) => ({ startMinute: w.startMinute, endMinute: w.endMinute })),
      })),
    };
  }

  /**
   * Build the export progress object for a progressed activity, or null for an un-progressed one — mirroring
   * the import graph's `progress: null` for a NOT_STARTED activity with no actuals. An activity is treated
   * as progressed iff any progress signal is present (status moved, %-complete, an actual/remaining/
   * suspend/resume/expected date), so the exporter's drop count reflects real progress only.
   */
  private toExportProgress(a: Activity): ExportGraph['activities'][number]['progress'] {
    const hasProgress =
      a.status !== 'NOT_STARTED' ||
      a.percentComplete !== 0 ||
      a.actualStart !== null ||
      a.actualFinish !== null ||
      a.remainingDurationMinutes !== null ||
      a.suspendDate !== null ||
      a.resumeDate !== null ||
      a.expectedFinish !== null;
    if (!hasProgress) return null;
    return {
      status: a.status,
      percentComplete: a.percentComplete,
      percentCompleteType: a.percentCompleteType,
      physicalPercentComplete: a.physicalPercentComplete,
      actualStart: dateOrNull(a.actualStart),
      actualFinish: dateOrNull(a.actualFinish),
      remainingDurationMinutes: a.remainingDurationMinutes,
      suspendDate: dateOrNull(a.suspendDate),
      resumeDate: dateOrNull(a.resumeDate),
      expectedFinish: dateOrNull(a.expectedFinish),
    };
  }

  private assertCan(principal: Principal, permission: Permission, organizationId: string): void {
    if (!principal.can(permission, organizationId)) {
      this.logger.warn(
        { userId: principal.userId, permission, organizationId },
        'authorisation denied',
      );
      throw new ForbiddenError('You do not have permission to perform this action.');
    }
  }
}

/** Prisma `@db.Date` → a `YYYY-MM-DD` string, or null. */
function dateOrNull(value: Date | null): string | null {
  return value === null ? null : formatCalendarDate(value);
}

/** A Prisma `Decimal` (which exposes `toNumber`) → a JS number. */
function decimalToNumber(value: { toNumber(): number }): number {
  return value.toNumber();
}

/** A nullable Prisma `Decimal` → a JS number, or null. */
function decimalOrNull(value: { toNumber(): number } | null): number | null {
  return value === null ? null : value.toNumber();
}

/**
 * Map a stored `ActivityType` to the export-graph vocabulary.
 *
 * **`LEVEL_OF_EFFORT` passes through.** It used to be coerced to `TASK` here, justified by a docblock
 * saying that "matches how the import adapter coerces the same two kinds" — which stopped being true
 * when the importer was fixed. XER has `TT_LOE`, `xer-adapter.ts` reads it and `xer-emit.ts` emits it;
 * only this function stood in the way. The result was that exporting a plan and re-importing it turned
 * every LOE into a task: the *same defect* that motivated ADR-0066, alive on the other side, kept
 * alive by a comment describing behaviour that had already been corrected. Found by the M5.4
 * round-trip diff, which is the only thing in the repository that looks at both directions at once.
 *
 * `HAMMOCK` really is coerced: neither format has an equivalent and the emitter has no mapping for it,
 * so `TASK` is the honest nearest kind. ADR-0050's rule applies — the approximation is recorded in the
 * mapping contract rather than left for a reader to discover.
 */
function toExportActivityType(type: Activity['type']): ExportGraph['activities'][number]['type'] {
  switch (type) {
    case 'START_MILESTONE':
    case 'FINISH_MILESTONE':
    case 'WBS_SUMMARY':
    case 'RESOURCE_DEPENDENT':
    case 'LEVEL_OF_EFFORT':
      return type;
    case 'TASK':
    case 'HAMMOCK':
    default:
      return 'TASK';
  }
}

/**
 * Derive a safe download filename stem from the plan name: lowercase, non-alphanumerics → `-`, collapsed
 * repeats, trimmed, with a `plan` fallback for an empty result. NEVER built from client input — the plan
 * name is trusted domain data, but slugifying still guards the `Content-Disposition` header.
 */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug.length > 0 ? slug : 'plan';
}
