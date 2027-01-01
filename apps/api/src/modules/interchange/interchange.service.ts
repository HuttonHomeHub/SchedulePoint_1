import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  containsCycle,
  foldSwimlaneName,
  importSchedule,
  isSwimlaneName,
  leaveOutCalendarsOnlyMatchedResourcesHold,
  resourceOnlyCalendarKeys,
  type ImportCalendarScope,
  type ImportGraph,
  type InterchangeReport,
  type ReportFinding,
  type ResourceCollision,
  type ResourceCollisionResolution,
  type RestoreLayout,
} from '@repo/interchange';
import {
  drawnSpanDays,
  finishMilestoneDayShift,
  packAroundCarried,
  packLanes,
  type PackItem,
} from '@repo/layout';
import { SWIMLANE_LIMIT } from '@repo/types';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import type { Permission, Principal } from '../../common/auth/principal';
import { acquireCalendarWriteLock } from '../../common/db/calendar-advisory-lock';
import { lockActiveProjectChainForShare } from '../../common/db/hierarchy-row-lock';
import type { RequestContext } from '../../common/decorators/request-context.decorator';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../common/errors/domain-errors';
import { parseCalendarDate } from '../../common/validation/calendar-date';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityRepository } from '../activities/activity.repository';
import { auditActor } from '../audit/audit-actor';
import { AuditService } from '../audit/audit.service';
import {
  CalendarRepository,
  type ImportCalendarBatchInput,
  type ReuseCandidateHeader,
} from '../calendars/calendar.repository';
import { resolveHoursPerDayMinutes } from '../calendars/hours-per-day';
import { DependencyRepository } from '../dependencies/dependency.repository';
import { NoteRepository } from '../notes/note.repository';
import { OrganizationsService } from '../organizations/organizations.service';
import { PlanEditLockService } from '../plan-lock/plan-lock.service';
import { isPlanNameConflict, planNameTakenError } from '../plans/plan-name-conflict';
import { PlanRepository } from '../plans/plan.repository';
import { ProjectRepository } from '../projects/project.repository';
import { ResourceAssignmentRepository } from '../resources/resource-assignment.repository';
import { ResourceRepository } from '../resources/resource.repository';
import { ScheduleService } from '../schedule/schedule.service';
import { SwimlaneRepository } from '../swimlanes/swimlane.repository';

import {
  calendarIdentityKey,
  identityAggregate,
  identityKeysFromFlatRows,
  sameAggregate,
  type IdentityAggregate,
} from './calendar-identity';
import {
  resolveCalendarReuse,
  type CalendarResolution,
  type ReuseCandidate,
  type SourceCalendar,
} from './calendar-reuse';
import { firstFreeImportedName, importedNameProbePrefix } from './imported-name';
import { INTERCHANGE_IMPORT } from './interchange-permissions';
import { INTERCHANGE_MAX_UPLOAD_BYTES } from './interchange.constants';
import { describeMatchedResources, libraryCalendarIdsToRead } from './matched-resources';
import {
  describeCodeMatchRateDifference,
  matchImportResources,
  type ResourceMatch,
} from './resource-match';
import { withPlannerLabels } from './report-labels';
import type { UploadedInterchangeFile } from './uploaded-file';

export { importedNameProbePrefix };

/** Machine-readable reasons carried in an interchange {@link ValidationError}'s `details.reason`. */
export const INTERCHANGE_ERROR = {
  /** No multipart file was provided on the upload. */
  NO_FILE: 'NO_FILE',
  /** The uploaded bytes are not a parseable schedule file (not XER / malformed / no project). */
  UNPARSEABLE_FILE: 'UNPARSEABLE_FILE',
  /** A commit graph is internally inconsistent (unresolvable key). Should be unreachable — the pure
   * pipeline guarantees resolvable endpoints/calendars — so this is a defensive backstop, never a
   * normal user path. */
  INCONSISTENT_GRAPH: 'INCONSISTENT_GRAPH',
  /**
   * The file names a resource whose name the organisation library already holds, and the commit did
   * not say what to do about it. The dry-run reports every one of these (`report.resourceCollisions`)
   * so the planner can answer before committing; this is what a commit that skipped that step gets.
   *
   * It exists because the alternative was worse in both directions. Reusing the existing row on a
   * name match alone discards the file's rate and calendar for a crew that may not be the same crew;
   * creating a second row splits one crew's demand across two rows that each look half-loaded, which
   * levelling and over-allocation then believe. Neither is a default worth guessing.
   */
  UNRESOLVED_RESOURCE_COLLISIONS: 'UNRESOLVED_RESOURCE_COLLISIONS',
} as const;

/** Caller-supplied import options (the optional multipart body fields). */
export interface InterchangeImportOptions {
  /**
   * Where a source **global** calendar (P6 `CA_Base`) should land (ADR-0053 §5): `PROJECT` (the default)
   * keeps a foreign file out of the shared organisation library; `ORG` is the deliberate opt-in for a
   * planner importing their enterprise calendar set. Everything else is unaffected — a project calendar
   * always lands in the target project, and a calendar an imported resource holds is always forced to
   * `ORG` (a resource is org-global, so it can hold nothing else).
   */
  readonly globalCalendarScope?: ImportCalendarScope;
  /**
   * What to do about each resource-name collision the dry-run reported, keyed by the import graph's
   * `resourceKey`. A key that is not in this map and does not collide is unaffected; a collision with
   * no entry fails the commit with `UNRESOLVED_RESOURCE_COLLISIONS` rather than being guessed.
   */
  readonly resourceResolutions?: Readonly<Record<string, ResourceCollisionResolution>>;
  /**
   * Whether a SchedulePoint XER's own layout is restored (layout-interchange). Omitted = `RESTORE`;
   * `IGNORE` makes the import take a foreign file's path exactly, with the omission reported.
   */
  readonly restoreLayout?: RestoreLayout;
  /** The name to give the plan. Omitted = the file's own, refused if the project already has it. */
  readonly planName?: string;
}

/** The plan-name ceiling the plans API enforces (`CreatePlanDto`), honoured by the importer. */
const PLAN_NAME_MAX_LENGTH = 200;

/** How many variants of a taken plan name the dry-run looks for before leaving it to the planner. */
const PLAN_NAME_TRIES = 50;

/**
 * How an import treats a calendar the target tier already holds (ADR-0208, amending ADR-0053 §5): it
 * REUSES one only when it is identical in working time and carries the file's name or the importer's
 * own `(imported …)` variant of it. Anything else is created under a free, suffixed name, because two
 * calendars can share a name and have different working weeks, and binding the wrong one would
 * silently reschedule every imported activity. The suffix rule itself lives in `imported-name.ts`.
 */
/** The calendar-name ceiling the calendars API enforces (`CreateCalendarDto`), honoured by the importer. */
const CALENDAR_NAME_MAX_LENGTH = 120;

/** The resource-name ceiling the resources API enforces (`CreateResourceDto`), honoured by the importer. */
const RESOURCE_NAME_MAX_LENGTH = 200;

/**
 * Business logic for schedule interchange (ADR-0050, C2). This is the thin persisting layer's brain: it
 * resolves the org scope from the caller's own memberships (anti-IDOR), pairs it with the
 * `interchange:import` capability check, and asserts the **target project** belongs to that org before
 * doing any work. It then hands the untrusted bytes to the pure, engine-free `@repo/interchange`
 * pipeline (`importXer`).
 *
 * Two entry points:
 * - **{@link dryRun}** — stateless: parse → map → validate/repair → report, with **no database write**.
 * - **{@link commit}** — persist the parsed graph as a new plan (calendars + activities + dependencies)
 *   in **one transaction** via the existing repositories, then **recalculate** the new plan and return
 *   `{ planId, report }`.
 *
 * A parseable file (even one that needed repairs — the repairs are named in the report) yields a report;
 * a structurally-impossible file (not XER / malformed / no project) is a user-safe rejection.
 */
@Injectable()
export class InterchangeService {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly projects: ProjectRepository,
    private readonly plans: PlanRepository,
    private readonly calendars: CalendarRepository,
    private readonly activities: ActivityRepository,
    private readonly dependencies: DependencyRepository,
    private readonly resources: ResourceRepository,
    private readonly assignments: ResourceAssignmentRepository,
    private readonly swimlanes: SwimlaneRepository,
    private readonly notes: NoteRepository,
    private readonly schedule: ScheduleService,
    private readonly editLock: PlanEditLockService,
    private readonly audit: AuditService,
    private readonly prisma: PrismaService,
    @InjectPinoLogger(InterchangeService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Parse an uploaded file against a target project and return the pre-commit interchange report.
   * Nothing is persisted. Throws {@link ForbiddenError} (403) without the capability, {@link NotFoundError}
   * (404) when the org/project is not the caller's (anti-IDOR), and {@link ValidationError} (422) when no
   * file is supplied or the bytes are not a parseable schedule file.
   */
  async dryRun(
    principal: Principal,
    orgSlug: string,
    projectId: string,
    file: UploadedInterchangeFile | undefined,
    options: InterchangeImportOptions = {},
  ): Promise<InterchangeReport> {
    const { organization, project } = await this.resolveTarget(principal, orgSlug, projectId);
    const parsed = this.parse(file, organization.id, projectId, principal, options);

    // A name the planner typed is refused here if it is taken, with the same 409 the hand-made path
    // gives. The FILE's own name being taken is not an error: the same programme comes back every month,
    // so the report offers a free variant and the planner confirms or changes it.
    const fileName = parsed.graph.plan.name;
    if (options.planName !== undefined && (await this.isPlanNameTaken(project.id, fileName))) {
      throw planNameTakenError();
    }
    const planName =
      options.planName ??
      (await this.freePlanName(project.id, fileName.slice(0, PLAN_NAME_MAX_LENGTH)));

    // Decide the resource matches first (ADR-0208 D7): a calendar only matched resources would hold is
    // not created, so the REVIEWED report must already say so. An unanswered collision counts as an
    // insert here (the commit, which has the answer, decides). The same read also yields the
    // collisions below, so the dry-run reads the library once.
    const { graph, report, match } = await this.matchAgainstLibrary(
      this.prisma,
      project,
      parsed.graph,
      parsed.report,
      options.resourceResolutions ?? {},
    );

    // Resolve the calendars the target tiers already hold, so the REVIEWED report already names any
    // reuse or suffix-disambiguation the commit will apply (ADR-0208, ADR-0053 §5). Read-only, outside
    // any transaction, and the very function the commit calls — which re-resolves under its locks, the
    // authoritative pass.
    const { findings } = await this.resolveImportCalendars(this.prisma, project, graph);
    report.repairs.push(...findings);

    // Resource-name collisions are a QUESTION, not a finding, so they ride their own field — see
    // `ResourceCollision`. Reported here so the planner answers before committing rather than
    // discovering it as a conflict at the one moment the whole graph is about to be written.
    const resourceCollisions = match.collisions;
    if (resourceCollisions.length > 0) report.resourceCollisions = resourceCollisions;
    report.planName = planName;

    this.logger.info(
      {
        organizationId: organization.id,
        projectId: project.id,
        userId: principal.userId,
        detectedFormat: report.detectedFormat,
        mapped: report.mapped,
        approximations: report.approximations.length,
        repairs: report.repairs.length,
        drops: report.drops.length,
        resourceCollisions: resourceCollisions.length,
        calendarsSkipped: parsed.graph.calendars.length - graph.calendars.length,
      },
      'interchange dry-run parsed a file',
    );
    return withPlannerLabels(report, parsed.graph);
  }

  private isPlanNameTaken(projectId: string, name: string): Promise<boolean> {
    return this.plans.existsActiveNameInProject(projectId, name, this.prisma);
  }

  /** `name`, or the first `<name> (imported <date>)` the project does not have. */
  private async freePlanName(projectId: string, name: string): Promise<string> {
    const today = new Date().toISOString().slice(0, 10);
    const taken = new Set<string>();
    // One lookup per name already taken. Past the limit the last one tried is offered, and the commit
    // refuses it as it would any taken name: a planner can still type their own.
    let candidate = name;
    for (let tries = 0; tries < PLAN_NAME_TRIES; tries += 1) {
      candidate = firstFreeImportedName(name, taken, today, PLAN_NAME_MAX_LENGTH) ?? name;
      if (!(await this.isPlanNameTaken(projectId, candidate))) return candidate;
      taken.add(candidate);
    }
    return candidate;
  }

  /**
   * **Commit** an uploaded file as a new plan in the target project (ADR-0050, C2, Task 1.5). Re-parses
   * the re-uploaded bytes (stateless — `importXer` is pure + deterministic, so the graph equals the one
   * the planner reviewed on the dry-run), then persists it and returns `{ planId, report }`.
   *
   * **Atomicity (ADR-0022-style single transaction):** the whole graph — calendars (+ exceptions), the
   * plan, activities and dependencies — is created in **one interactive `$transaction`** via the existing
   * repositories (the same composition each domain service uses; the repositories accept an injected `tx`).
   * Any failure inside it — a duplicate plan name / calendar name / activity code, a duplicate or cyclic
   * dependency, a DB CHECK — rolls the whole transaction back, so **nothing is created**. The graph is
   * already acyclic + de-duped (Task 1.3), but the dependency cycle guard (`wouldCreateCycle`) and the DB
   * uniqueness constraints still run as defence-in-depth.
   *
   * After the graph is committed, the new plan is **recalculated** (ScheduleService, its own ADR-0022
   * transaction — the engine is only invoked, never modified). Because that recalc runs in a separate
   * transaction, a recalc failure is compensated by a best-effort cleanup that hard-deletes the
   * just-created (and not-yet-surfaced) rows, preserving the "nothing is created on failure" contract.
   */
  async commit(
    principal: Principal,
    orgSlug: string,
    projectId: string,
    file: UploadedInterchangeFile | undefined,
    options: InterchangeImportOptions = {},
    context?: RequestContext,
  ): Promise<{ planId: string; report: InterchangeReport }> {
    const { organization, project } = await this.resolveTarget(principal, orgSlug, projectId);
    const { graph, report: parsedReport } = this.parse(
      file,
      organization.id,
      projectId,
      principal,
      options,
    );

    // The calendars this import expects to REUSE (ADR-0208 D3), found before the transaction so they
    // can be locked first. Every other path that holds a calendar and an ancestor takes the calendar
    // lock BEFORE the ancestors (`CalendarsService.restore`, `HierarchyLifecycleService`), so the
    // import must too, or it deadlocks against a calendar restore. A candidate that appears after this
    // read is unlocked and therefore not reused: the safe direction is a copy.
    const predicted = await this.resolveImportCalendars(this.prisma, project, graph);
    const lockedCalendarIds = [...predicted.resolutions.values()]
      .flatMap((resolution) => (resolution.kind === 'reuse' ? [resolution.id] : []))
      .sort();

    // Phase 1 — persist the whole graph atomically via the existing repositories (each accepts `tx`),
    // mirroring how the domain services compose repository writes inside a single `$transaction`.
    const persistStarted = performance.now();
    const {
      planId,
      createdCalendarIds,
      reusedCalendarCount,
      createdResourceIds,
      unarchivedResources,
      calendarFindings,
      resourceFindings,
      swimlaneFindings,
      report,
      calendarsSkipped,
    } = await this.prisma.$transaction(async (tx) => {
      // The read in `resolveTarget` is the 404 and the organisation check; this lock is the
      // guarantee. The calendars and plan inserted below take only `FOR KEY SHARE` on the project,
      // which a delete does not conflict with, so without it the import can land under a project
      // being deleted (`docs/TECH_DEBT.md` #531, the same race as `PlansService.create`).
      //
      // Calendar ADVISORY locks first, in id order, then the ancestors (see `lockedCalendarIds`):
      // the order every other path takes, and the advisory lock is what a calendar delete and a tier
      // move wait on. The calendar ROWS are locked `FOR SHARE` only AFTER the chain. A project or
      // client delete holds the project row `FOR NO KEY UPDATE` and then updates the project's
      // calendars, so an import holding a calendar row while it waited for the project would close a
      // cycle with it (`40P01`, ADR-0208 D3). The row lock is what a version-gated content edit waits
      // on, since content edits take no advisory lock (ADR-0208 R2).
      for (const calendarId of lockedCalendarIds) await acquireCalendarWriteLock(tx, calendarId);
      const active = await lockActiveProjectChainForShare(tx, {
        clientId: project.clientId,
        projectId: project.id,
      });
      if (!active) throw new NotFoundError('Project not found.');
      await this.calendars.lockActiveForShare(lockedCalendarIds, tx);

      // The resource matches are decided HERE, inside the transaction and before any calendar is
      // resolved, from a library read taken under the same locks: this pass is authoritative, and the
      // dry-run's is a preview (ADR-0208 D7). The lock prediction above ran on the full graph, so it
      // may have locked a candidate for a calendar that is left out: a superset, which is harmless.
      const decided = await this.matchAgainstLibrary(
        tx,
        project,
        graph,
        parsedReport,
        options.resourceResolutions ?? {},
      );
      // The unanswered-collision refusal comes first, as it did when this ran after the calendars.
      this.assertCollisionsAnswered(decided.match);
      const persisted = await this.persistGraph(
        tx,
        principal,
        project,
        decided.graph,
        options,
        lockedCalendarIds,
        decided.match,
      );
      return { ...persisted, report: decided.report, calendarsSkipped: decided.leftOut.length };
    });

    // Calendars matched to an existing one, and names the target tier already held (ADR-0208, ADR-0053 §5).
    report.repairs.push(...calendarFindings);

    // The resource-name collisions the planner answered, and which way. Recorded so the post-commit
    // report says what the answers actually did — "reuse" silently dropped the file's own rate and
    // calendar for that resource, and "separate copy" created a row under a different name.
    report.repairs.push(...resourceFindings);
    report.repairs.push(...swimlaneFindings);

    // CQ-4 (ADR-0053 §4): a source row that matched an ARCHIVED library row is matched and the row
    // auto-unarchived — never silently. Recorded as a `repair` finding, the ADR-0050 class for "a
    // structural fix that kept the graph valid": without it the import would create assignments to
    // an archived resource, which the RESOURCE_ARCHIVED rule forbids everywhere else. Pushed onto
    // the report the caller receives, so the post-commit report is honest about a change the
    // importer made to shared tenant state it did not create.
    for (const resource of unarchivedResources) {
      report.repairs.push({
        kind: 'repair',
        entity: 'resource',
        sourceRef: resource.code ?? resource.name,
        detail: `matched the archived resource “${resource.name}” and unarchived it`,
        reason:
          'An archived resource keeps its name and code, so a matching import row would otherwise ' +
          'collide with it; leaving it archived would create assignments to an archived resource.',
      });
    }

    this.logger.info(
      {
        organizationId: organization.id,
        projectId: project.id,
        planId,
        userId: principal.userId,
        // FILE counts: `calendars` is what the file held, so calendars written = calendars - reused -
        // skipped (ADR-0208 D7). Kept as file counts so the log contract does not change.
        calendars: graph.calendars.length,
        calendarsReused: reusedCalendarCount,
        calendarsSkipped,
        activities: graph.activities.length,
        dependencies: graph.dependencies.length,
        resources: graph.resources.length,
        assignments: graph.assignments.length,
        // A count, never a body: a note is a customer's own words.
        notes: graph.notes?.length ?? 0,
        // The transaction's whole wall time, so the note volume's cost against the 15 s budget shows in
        // production and not only in the one measurement the spec records.
        persistMs: Math.round(performance.now() - persistStarted),
      },
      'interchange commit persisted a plan',
    );

    // Phase 2 — recalculate the new plan (ADR-0022; ScheduleService owns its own transaction + engine).
    // Recalc is a pen-gated plan mutation (ADR-0028): under PLAN_EDIT_LOCK_ENFORCED it asserts the caller
    // holds the plan's edit-lock. The importer just created this plan in-request, so no one else can hold
    // its pen — take it (uncontended) for the importer, recalc, then release so the plan is left unlocked
    // for whoever opens it. (With enforcement off, assertHoldsPen is inert and this is a harmless no-op.)
    // A recalc failure on a freshly-created, valid, acyclic graph is not expected, but honour the
    // "nothing is created on failure" contract by compensating: hard-delete the just-created rows (which
    // no caller has seen — the id is returned only on success), then rethrow.
    await this.editLock.acquire(principal, orgSlug, planId, false);
    try {
      await this.schedule.recalculate(principal, orgSlug, planId);
    } catch (error) {
      await this.editLock.release(principal, orgSlug, planId).catch(() => undefined);
      await this.compensate(planId, createdCalendarIds, createdResourceIds);
      this.logger.error(
        {
          organizationId: organization.id,
          projectId: project.id,
          planId,
          userId: principal.userId,
        },
        'interchange commit recalculation failed — created plan rolled back',
      );
      throw error;
    }

    // The provenance row (ADR-0073 C3.4, family G), written HERE and not inside phase 1.
    //
    // The implementation plan said "inside the commit transaction", and that is wrong for this
    // producer specifically. `audit_events` is append-only in the database (ADR-0072) — the
    // application role cannot delete a row it wrote. Phase 2's compensation HARD-DELETES the plan
    // when the recalculation fails, so a row written in phase 1 would outlive its subject and
    // permanently assert an import of a plan that does not exist and never did. Every other
    // producer in C3 can sit in its write's transaction because a rollback removes both; this one
    // cannot, because only one of the two is retractable.
    //
    // So it is written at the point of no return: after phase 2 has made the import durable, and
    // before phase 3, which is best-effort and cannot un-import anything. The residual risk is the
    // opposite one — this write failing after a successful import, leaving no row. That is
    // silence rather than a false claim, which is the right way round for an audit log.
    //
    // Which is why this is `recordBestEffort` and not `record`. The first version called `record`,
    // whose whole contract is to fail its caller — and with the plan already durably created, that
    // would have turned a successful import into a 500, inviting a retry that creates a SECOND
    // plan, and skipped both the lane packing and the pen release on the way out. The paragraph
    // above described the right trade and the call underneath it made the opposite one.
    await this.audit.recordBestEffort({
      action: 'interchange.imported',
      outcome: 'SUCCESS',
      organizationId: organization.id,
      subjectType: 'PLAN',
      subjectId: planId,
      subjectLabel: graph.plan.name,
      after: {
        planName: graph.plan.name,
        format: report.detectedFormat,
        // The reader's whole route back to the file. Display-only here as everywhere else — it is
        // never a path, and the upload itself is not retained.
        sourceFilename: report.sourceFilename,
        activityCount: graph.activities.length,
        dependencyCount: graph.dependencies.length,
        // A FILE count, unchanged in meaning: calendars written = calendarCount - calendarsReused -
        // calendarsSkipped (ADR-0208 D7).
        calendarCount: graph.calendars.length,
        // How many of those were an existing calendar rather than a new one (ADR-0208 D4).
        calendarsReused: reusedCalendarCount,
        // How many were left out because only matched library resources held them (ADR-0208 D7).
        calendarsSkipped,
        resourceCount: graph.resources.length,
        // How many notes the import wrote. Individual notes earn no event (plan content, ADR-0073).
        noteCount: graph.notes?.length ?? 0,
        // Scalar, deliberately: the report is a document, and `normalise()` would reduce it to a
        // type marker anyway. A count says "this import was not clean, go and read the report"
        // without pretending the row IS the report.
        findingCount: report.approximations.length + report.repairs.length + report.drops.length,
      },
      ...auditActor(principal, context),
    });

    // Phase 3 — lay the imported programme out in lanes (ADR-0069).
    //
    // Deliberately AFTER the recalc, because the packer needs computed dates: it packs by time, and
    // before phase 2 an imported activity has none. Deliberately INSIDE the pen window, because
    // writing `lane_index` is an ordinary plan mutation and takes the same gate every other one does.
    //
    // Best-effort by design, and the asymmetry with phase 2 is the point. A recalc failure means the
    // plan's dates are wrong, so the import is rolled back; a layout failure means the plan is
    // correct but arranged badly, which a planner fixes with one press of Auto-arrange. Rolling back
    // a valid import over cosmetics would be the worse trade.
    //
    // A SchedulePoint XER may have carried rows (layout-interchange, spec §4.7); phase 3 then keeps
    // them and places only what the file left without one.
    const carriedCodes = new Set(
      graph.activities.filter((a) => a.laneIndex != null).map((a) => a.code),
    );
    let carriedOverlaps = 0;
    try {
      const laid = await this.packImportedLanes(principal, organization.id, planId, carriedCodes);
      carriedOverlaps = laid.carriedOverlaps;
    } catch (error) {
      this.logger.warn(
        {
          organizationId: organization.id,
          planId,
          mode: carriedCodes.size === 0 ? 'packed' : 'carried-or-partial',
          err: error,
        },
        'interchange commit could not lay out lanes — plan kept, lanes left as imported',
      );
    }

    // Phase 3c — lay each swimlane's members out in the lanes inside it (swimlanes M4-T4). Best effort
    // for the same reason as phase 3: the plan is correct without it, because a member with no stored
    // lane is placed on read (`deriveSwimlaneLanes`), so a failure here costs only the saved picture.
    const carriedSwimlaneLanes = new Map<string, number>();
    for (const activity of graph.activities) {
      if (activity.swimlaneKey != null && activity.swimlaneLane != null) {
        carriedSwimlaneLanes.set(activity.code, activity.swimlaneLane);
      }
    }
    let swimlaneOverlaps = 0;
    if ((graph.swimlanes?.length ?? 0) > 0) {
      try {
        swimlaneOverlaps = (
          await this.packImportedSwimlaneLanes(
            organization.id,
            planId,
            carriedSwimlaneLanes,
            principal.userId,
          )
        ).carriedOverlaps;
      } catch (error) {
        this.logger.warn(
          { organizationId: organization.id, planId, err: error },
          'interchange commit could not lay out swimlane lanes — plan kept, lanes derived on read',
        );
      }
    }
    if (swimlaneOverlaps > 0) {
      report.approximations.push({
        kind: 'approximation',
        entity: 'activity',
        sourceRef: null,
        detail: `${String(swimlaneOverlaps)} activit${swimlaneOverlaps === 1 ? 'y overlaps' : 'ies overlap'} another in ${swimlaneOverlaps === 1 ? 'its' : 'their'} lane inside a swimlane — Arrange can lay them out again`,
        reason: 'the lanes inside swimlanes were kept as the file carried them',
      });
    }

    // Phase 3b — say where the restored picture and the plan now disagree (spec §4.7, M2-T6). Best
    // effort for the same reason as phase 3: the import is durable and correct, so a failed read omits
    // two sentences rather than failing a plan that exists.
    if (report.mapped.placements !== undefined || carriedCodes.size > 0) {
      try {
        report.approximations.push(
          ...(await this.restoredLayoutFindings(organization.id, planId, carriedOverlaps)),
        );
      } catch (error) {
        this.logger.warn(
          { organizationId: organization.id, planId, err: error },
          'interchange commit could not read back the restored layout — findings omitted',
        );
      }
    }

    // Release the pen so the imported plan opens unlocked for whoever navigates to it.
    await this.editLock.release(principal, orgSlug, planId).catch(() => undefined);

    this.logger.info(
      { organizationId: organization.id, projectId: project.id, planId, userId: principal.userId },
      'interchange commit succeeded',
    );
    return { planId, report: withPlannerLabels(report, graph) };
  }

  /**
   * Persist one import graph as a new plan inside the caller's transaction. Ids for the client-assignable
   * (`@default(uuid(7))`) rows are **pre-generated in memory** and the source `key` → id maps built up
   * front, so every foreign key resolves before any DB write and the whole graph lands in a handful of
   * **batched `createMany`s** (constant statement count, independent of graph size) — sidestepping the
   * per-row-insert loop that risked the interactive-transaction timeout (`TRANSACTION_TIMEOUT_MS`, 15 s) at the import ceiling
   * (ADR-0050 B3). Order stays FK-safe: calendars (+ shifts/exceptions/windows) → plan → activities →
   * dependencies:
   * - **Calendars** first, materialising each source-derived `key` → the pre-generated id, so the plan
   *   default and per-activity calendars resolve. Each calendar's intraday shift windows are approximated
   *   to the calendar module's weekday-mask contract (a weekday is worked iff it has ≥1 window — richer
   *   shift calendars are not API-modelled in M1); each exception maps to a whole-day working/non-working
   *   day. All inserted by {@link CalendarRepository.createManyForImport} in one batch per table.
   * - The **plan** (a single insert), with `plannedStart` = the source data date and its default calendar
   *   resolved.
   * - **Activities**, resolving each activity's `calendarKey` → id and assigning a **deterministic
   *   `laneIndex`** — the row a SchedulePoint XER carried, else its 0-based position in the graph's
   *   activity list (source order), which phase 3 then packs — all in one batch.
   * - **Dependencies**, resolving `predecessorKey` / `successorKey` → activity ids, in one batch. The
   *   graph is already acyclic + de-duped (Task 1.3); a **single whole-graph `containsCycle` check**
   *   re-asserts the DAG invariant (ADR-0021) ONCE up front (replacing the old O(E²) per-row
   *   `wouldCreateCycle` loop), and the DB partial-unique constraint still backstops duplicates.
   *
   * M2 (ADR-0038/0039/0040) extends the same batched shape: activities also carry WBS parentage,
   * constraint slots and progress; the org-scoped resource library is **resolved-or-created** (existing
   * active org resources are reused, only new ones inserted); and assignments join activities↔resources
   * — all still a handful of `createMany`s.
   *
   * Returns the new plan id, the created calendar ids, and the **newly-created** resource ids (both id
   * lists feed the phase-2 recalc-failure compensation; a reused resource is never ours to delete).
   */
  private async persistGraph(
    tx: Prisma.TransactionClient,
    principal: Principal,
    project: { id: string; organizationId: string },
    graph: ImportGraph,
    options: InterchangeImportOptions,
    lockedCalendarIds: readonly string[],
    match: ResourceMatch,
  ): Promise<{
    planId: string;
    /** Calendars this import INSERTED — the only ones compensation may hard-delete (ADR-0208 D3). */
    createdCalendarIds: string[];
    /** Calendars an existing one stood in for; none of them is ours to delete. */
    reusedCalendarCount: number;
    createdResourceIds: string[];
    /** Archived library resources this import matched and auto-unarchived (CQ-4, ADR-0053 §4). */
    unarchivedResources: { id: string; name: string; code: string | null }[];
    /** Calendars matched to an existing one, and names the tier already held (ADR-0208, ADR-0053 §5). */
    calendarFindings: ReportFinding[];
    /** Resource-name collisions the planner answered, and how — one `repair` finding each. */
    resourceFindings: ReportFinding[];
    /** Swimlane names the persisting layer refused after the reader had passed them (normally none). */
    swimlaneFindings: ReportFinding[];
  }> {
    const stamp = { createdBy: principal.userId, updatedBy: principal.userId };
    const organizationId = project.organizationId;

    // Defence-in-depth: the pure pipeline already guarantees an acyclic graph (Task 1.3). Re-assert the
    // DAG invariant (ADR-0021) with ONE whole-graph check over the import keys — O(V+E) once, not the
    // old O(E²) per-row loop. Unreachable on the normal path; if a cycle slipped through, reject so the
    // whole transaction rolls back and nothing is created.
    if (containsCycle(graph.dependencies)) {
      throw new ConflictError('The imported schedule contains a dependency cycle.', {
        reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
      });
    }

    // 1. Pre-generate calendar (+ exception) ids and map source key → id, then batch-insert.
    //
    // TIER (ADR-0053 §5): each calendar lands where the pure mapper decided — `PROJECT`, pinned to the
    // import's TARGET PROJECT (the default, so a foreign file no longer writes shared tenant state and
    // its calendars are deleted with the project), or `ORG` for the shared library.
    //
    // REUSE (ADR-0208): a calendar identical to one the tier already holds (and carrying the file's
    // name lineage) is bound rather than copied. Only the locked candidates are eligible, so what is
    // bound is what was just re-read under its lock. A reused id goes into `calendarIdByKey` and
    // nowhere else: it is never inserted and never on `createdCalendarIds`, which compensation
    // hard-deletes.
    const { resolutions: calendarResolutions, findings: calendarFindings } =
      await this.resolveImportCalendars(tx, project, graph, lockedCalendarIds);
    const calendarIdByKey = new Map<string, string>();
    const calendarScopeByKey = new Map<string, ImportCalendarScope>();
    const createdCalendarIds: string[] = [];
    const calendarInputs: ImportCalendarBatchInput[] = [];
    let reusedCalendarCount = 0;
    for (const calendar of graph.calendars) {
      calendarScopeByKey.set(calendar.key, calendar.scope);
      const resolution = calendarResolutions.get(calendar.key);
      if (resolution === undefined) {
        throw new ConflictError('The imported schedule names a calendar that was not resolved.', {
          reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
        });
      }
      if (resolution.kind === 'reuse') {
        calendarIdByKey.set(calendar.key, resolution.id);
        reusedCalendarCount += 1;
        continue;
      }
      const id = randomUUID();
      calendarIdByKey.set(calendar.key, id);
      createdCalendarIds.push(id);
      const shape = this.calendarWriteShape(calendar);
      calendarInputs.push({
        id,
        organizationId,
        name: resolution.name,
        scope: calendar.scope,
        // The CHECK partner of `scope`: a PROJECT calendar belongs to the import's target project, an
        // ORG one to no project at all (ck_calendars_scope_parent, ADR-0053 §1).
        projectId: calendar.scope === 'PROJECT' ? project.id : null,
        shifts: shape.shifts,
        hoursPerDayMinutes: shape.hoursPerDayMinutes,
        exceptions: shape.exceptions.map((exception) => ({
          id: randomUUID(),
          date: exception.startDate,
          windows: exception.windows,
          label: exception.label,
        })),
        ...stamp,
      });
    }
    await this.calendars.createManyForImport(calendarInputs, tx);

    // 2. The plan (single insert), with its default calendar resolved from the graph's default key.
    const defaultCalendarId = this.resolveCalendarId(
      graph.plan.defaultCalendarKey,
      calendarIdByKey,
    );
    const plan = await this.plans
      .create(
        {
          organizationId,
          projectId: project.id,
          name: graph.plan.name,
          description: null,
          // The mandatory CPM data date (ADR-0033): the source data date → `plannedStart`.
          plannedStart: parseCalendarDate(graph.plan.dataDate),
          ...(defaultCalendarId ? { calendarId: defaultCalendarId } : {}),
          // Restored from a SchedulePoint XER (swimlanes M4-T4); the pair satisfies
          // `ck_plans_swimlane_source_level` because the reader only produces a WBS source with a level.
          ...(graph.plan.swimlaneSource === undefined
            ? {}
            : {
                swimlaneSource: graph.plan.swimlaneSource,
                swimlaneWbsLevel: graph.plan.swimlaneWbsLevel ?? null,
              }),
          ...stamp,
        },
        tx,
      )
      .catch((error: unknown) => {
        // This insert only: the dry-run probe cannot see a plan created between preview and commit.
        // The plan's only unique besides its id is the per-project name, so a P2002 here is that.
        throw isPlanNameConflict(error) ? planNameTakenError() : error;
      });

    // 3. Pre-generate an id for EVERY activity — including WBS_SUMMARY nodes (ADR-0038) — up front so
    // both the dependency endpoints and the WBS self-FK (`parentKey`) resolve from one map regardless of
    // source order. All activities land in a SINGLE `createMany`, so the parent self-FK is validated at
    // statement end: a child row may be inserted before its WBS_SUMMARY parent without a transient FK
    // violation, so no parent-before-child ordering is required.
    const activityIdByKey = new Map<string, string>();
    for (const activity of graph.activities) {
      activityIdByKey.set(activity.key, randomUUID());
    }

    // 3a. The swimlanes, before the activities that name them (`activities.swimlane_id` is a composite
    // FK). The reader has already shaped each name to `ck_swimlanes_name_shape` and de-duplicated them
    // ignoring case, because one `23505` on `uq_swimlanes_plan_name` would roll back the whole import.
    // `position` is the file's order. The rows go in one batch, like everything else here.
    //
    // **Defence in depth.** The reader already guarantees this, but the cost of being wrong is the whole
    // import, so the same predicate and fold are applied again here, to whatever graph arrives: a name
    // the database could refuse (`23514`) or call equal to an earlier one (`23505`) is left out, its
    // members stay unassigned, and one `repair` finding says so. A savepoint-and-retry per row would
    // also survive a mismatch nobody predicted, but it would make the batch a loop inside the
    // transaction the batching exists to avoid, so it is deliberately not built; the database sweep in
    // `layout-interchange.e2e-spec.ts` is what keeps these two predicates honest instead.
    const swimlaneIdByKey = new Map<string, string>();
    const swimlaneRows: Prisma.SwimlaneCreateManyInput[] = [];
    const seenNames = new Set<string>();
    let refusedSwimlanes = 0;
    for (const swimlane of graph.swimlanes ?? []) {
      const folded = foldSwimlaneName(swimlane.name);
      if (
        !isSwimlaneName(swimlane.name) ||
        seenNames.has(folded) ||
        swimlaneRows.length >= SWIMLANE_LIMIT
      ) {
        refusedSwimlanes += 1;
        continue;
      }
      seenNames.add(folded);
      const id = randomUUID();
      swimlaneIdByKey.set(swimlane.key, id);
      swimlaneRows.push({
        id,
        organizationId,
        planId: plan.id,
        name: swimlane.name,
        position: swimlaneRows.length,
        ...stamp,
      });
    }
    await this.swimlanes.createManyForImport(swimlaneRows, tx);
    const swimlaneFindings: ReportFinding[] =
      refusedSwimlanes === 0
        ? []
        : [
            {
              kind: 'repair',
              entity: 'activity',
              sourceRef: null,
              detail: `${String(refusedSwimlanes)} swimlane name(s) could not be created and their activities were left in no swimlane`,
              reason: 'a swimlane name must be 1 to 80 characters and not repeat another',
            },
          ];
    // Map source key → id (deterministic lane per source order), batch-insert. The pure pipeline already
    // guaranteed WBS/constraint/progress consistency (acyclic same-plan tree, paired constraints,
    // deriveStatus/N08/N18/resume≥suspend), so every field is written verbatim.
    const activityRows: Prisma.ActivityCreateManyInput[] = graph.activities.map(
      (activity, laneIndex) => {
        const progress = activity.progress;
        return {
          id: this.resolveActivityId(activity.key, activityIdByKey),
          organizationId,
          planId: plan.id,
          code: activity.code,
          name: activity.name,
          // Now incl. WBS_SUMMARY / RESOURCE_DEPENDENT (M2, ADR-0038/0039).
          type: activity.type,
          // Durations arrive as working-minutes (ADR-0036); a milestone/summary is 0 (already normalised).
          durationMinutes: activity.durationMinutes,
          calendarId: this.resolveCalendarId(activity.calendarKey, calendarIdByKey),
          // WBS parent (ADR-0038): another in-graph activity's id (a WBS_SUMMARY), or null for top-level.
          parentId:
            activity.parentKey === null
              ? null
              : this.resolveActivityId(activity.parentKey, activityIdByKey),
          // The row a SchedulePoint XER carried, else the source position — phase 3 packs every row
          // that was not carried (layout-interchange, spec §4.7).
          laneIndex: activity.laneIndex ?? laneIndex,
          // Hand-made membership a SchedulePoint XER carried (swimlanes M4-T4). A key naming no
          // swimlane is impossible from the mapper; if it ever happened the activity is simply unassigned.
          ...(activity.swimlaneKey == null || activity.type === 'WBS_SUMMARY'
            ? {}
            : { swimlaneId: swimlaneIdByKey.get(activity.swimlaneKey) ?? null }),
          // The hand-placement a SchedulePoint XER carried (ADR-0148), written verbatim: the engine
          // decides what Pass 2 does with it, as it does for one a planner dragged.
          // Never on a WBS summary, whose dates are a rollup (ADR-0038): the reader already discards
          // one, and this is the write path's own backstop, since nothing between here and the table
          // re-checks it the way the PATCH route does.
          ...(activity.visualStart == null || activity.type === 'WBS_SUMMARY'
            ? {}
            : { visualStart: this.toDateOrNull(activity.visualStart) }),
          // Constraints (ADR-0035 §7–§12): primary + secondary type/date pairs + the ALAP flag.
          constraintType: activity.constraintType,
          constraintDate: this.toDateOrNull(activity.constraintDate),
          secondaryConstraintType: activity.secondaryConstraintType,
          secondaryConstraintDate: this.toDateOrNull(activity.secondaryConstraintDate),
          scheduleAsLateAsPossible: activity.scheduleAsLateAsPossible,
          // Progress (ADR-0035 §6): written verbatim when present; an un-progressed activity keeps the
          // column defaults (NOT_STARTED / 0 / nulls).
          ...(progress
            ? {
                status: progress.status,
                percentComplete: progress.percentComplete,
                percentCompleteType: progress.percentCompleteType,
                physicalPercentComplete: progress.physicalPercentComplete,
                actualStart: this.toDateOrNull(progress.actualStart),
                actualFinish: this.toDateOrNull(progress.actualFinish),
                remainingDurationMinutes: progress.remainingDurationMinutes,
                suspendDate: this.toDateOrNull(progress.suspendDate),
                resumeDate: this.toDateOrNull(progress.resumeDate),
                expectedFinish: this.toDateOrNull(progress.expectedFinish),
              }
            : {}),
          ...stamp,
        };
      },
    );
    await this.activities.createMany(activityRows, tx);

    // 4. Dependencies, resolving endpoints to ids, batch-insert (cycle already asserted once above).
    const dependencyRows: Prisma.ActivityDependencyCreateManyInput[] = graph.dependencies.map(
      (dependency) => {
        const predecessorId = activityIdByKey.get(dependency.predecessorKey);
        const successorId = activityIdByKey.get(dependency.successorKey);
        if (!predecessorId || !successorId) {
          // Defensive: the pure pipeline guarantees every endpoint resolves. If it somehow does not,
          // fail loud so the whole transaction rolls back rather than silently dropping an edge.
          throw new ValidationError('The imported schedule references an unknown activity.', {
            reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
          });
        }
        return {
          organizationId,
          planId: plan.id,
          predecessorId,
          successorId,
          type: dependency.type,
          lagMinutes: dependency.lagMinutes,
          ...stamp,
        };
      },
    );
    await this.dependencies.createMany(dependencyRows, tx);

    // 4a. Activity notes (ADR-0046), one batch, after the activities they belong to. The importer is the
    // author — `created_by` is what the author-only edit rule reads, and a null would leave a note nobody
    // could ever change. A thread sorts newest first by `created_at, id` and the ids are random, so
    // without distinct timestamps the imported order would be arbitrary: each note is stamped one
    // millisecond after the one before it, in source order. An endpoint that does not resolve fails loud
    // and rolls the whole import back, as a dependency's does.
    const notesAt = Date.now();
    const noteRows: Prisma.NoteCreateManyInput[] = (graph.notes ?? []).map((note, index) => ({
      id: randomUUID(),
      organizationId,
      entityType: 'ACTIVITY',
      planId: plan.id,
      activityId: this.resolveActivityId(note.activityKey, activityIdByKey),
      body: note.body,
      createdAt: new Date(notesAt + index),
      ...stamp,
    }));
    await this.notes.createManyForImport(noteRows, tx);

    // 5. Resources — RESOLVE-OR-CREATE, org-scoped (ADR-0039). Resources are an org-scoped LIBRARY the
    // target org may already hold: the active partial-uniques (uq_resources_org_name / uq_resources_org_code)
    // make a blind insert of an already-present resource throw P2002 and abort the whole import. So for
    // each import resource, reuse an existing ACTIVE org resource matched by `code` (when the import
    // carries a code) else by `name`; only the genuinely-new ones are batch-inserted. The full
    // resourceKey → id map (reused + new) resolves the assignments below; only the NEW ids are returned
    // for compensation (a reused row predates this import and is never ours to delete).
    const resourceIdByKey = new Map<string, string>();
    const createdResourceIds: string[] = [];
    const newResourceRows: Prisma.ResourceCreateManyInput[] = [];
    // Every decision (insert, or match to a library row / an earlier row of this file) was made by the
    // pure matcher before any calendar was resolved (`matchAgainstLibrary`), from ONE indexed query
    // rather than a per-resource findFirst: an N+1 inside the commit transaction would serialise a
    // round-trip per resource against the interactive-transaction budget. So this method does no
    // matching of its own and the dry-run asks the same questions.
    //
    // An ARCHIVED row is still an ACTIVE row (archive is orthogonal to soft delete, ADR-0053 §4),
    // so the library read already matched archived resources — and it must: an archived
    // row keeps its name and code (the partial uniques are predicated on `deleted_at` alone), so
    // refusing to match would hard-fail the import on a P2002 it could never resolve. CQ-4's
    // answer is therefore MATCH + AUTO-UNARCHIVE + REPORT: leaving it archived would have the
    // import create assignments to an archived resource, contradicting the RESOURCE_ARCHIVED rule
    // that the very same commit enforces everywhere else.
    const resourceFindings: ReportFinding[] = [];

    // The planner's answers from the dry-run, and the free copy-names a `CREATE_COPY` will need. Both
    // are prepared BEFORE the loop so the loop itself does no I/O — the rest of `persistGraph` is
    // batched for exactly that reason (the interactive-transaction budget).
    const resolutions = options.resourceResolutions ?? {};
    const { collisions } = match;
    const copyNameByKey = await this.resolveImportResourceCopyNames(
      tx,
      organizationId,
      collisions.filter((c) => resolutions[c.resourceKey] === 'CREATE_COPY'),
    );
    const unarchivedResources = match.unarchive;

    for (const resource of graph.resources) {
      const decision = match.decisions.get(resource.key)!;
      if (decision.kind === 'match') {
        // `file` points at an earlier source row, whose id (library or minted) is already mapped.
        const matchedId =
          decision.via === 'file' ? resourceIdByKey.get(decision.fileKey!)! : decision.libraryId!;
        resourceIdByKey.set(resource.key, matchedId);
        if (decision.via === 'answer') {
          resourceFindings.push({
            kind: 'repair',
            entity: 'resource',
            sourceRef: resource.code ?? resource.key,
            detail: `resource “${resource.name}” was matched to the existing library resource`,
            reason:
              'you chose to reuse the existing resource, so the file’s own rate and calendar for ' +
              'it were not imported',
          });
        } else if (decision.via === 'code') {
          const difference = describeCodeMatchRateDifference(
            resource,
            match.libraryById.get(decision.libraryId!)!,
          );
          if (difference !== null) {
            resourceFindings.push({
              kind: 'repair',
              entity: 'resource',
              sourceRef: resource.code ?? resource.key,
              ...difference,
            });
          }
        }
        continue;
      }

      let name = resource.name;
      if (decision.copy) {
        // CREATE_COPY — a new row under a name the org-unique will accept.
        name = copyNameByKey.get(resource.key) ?? resource.name;
        resourceFindings.push({
          kind: 'repair',
          entity: 'resource',
          sourceRef: resource.code ?? resource.key,
          detail: `resource “${resource.name}” was created as “${name}”`,
          reason:
            'a resource of that name already exists here and you chose to import a separate copy; ' +
            'the library name is unique per organisation, so the copy was renamed',
        });
      }

      const id = randomUUID();
      resourceIdByKey.set(resource.key, id);
      createdResourceIds.push(id);
      // A resource is ORG-GLOBAL, so it may only hold an ORG calendar (ADR-0053 §2 — the
      // `assertCalendarUsableBy` seam rejects anything else with RESOURCE_REQUIRES_ORG_CALENDAR). The
      // mapper guarantees this by forcing every resource-held calendar to ORG; re-assert it here so a
      // regression FAILS THE TRANSACTION (nothing created) rather than quietly writing a row the rest
      // of the domain would refuse — the import must never be the one path that bypasses the tier.
      this.assertResourceCalendarIsOrgScoped(resource.calendarKey, calendarScopeByKey);
      newResourceRows.push({
        id,
        organizationId,
        // `name`, not `resource.name`: a CREATE_COPY answer renamed it above so the org-unique accepts it.
        name,
        code: resource.code,
        kind: resource.kind,
        // A resource's own calendar (ADR-0039): resolve its graph key → created calendar id, null if none.
        calendarId: this.resolveCalendarId(resource.calendarKey, calendarIdByKey),
        costPerUnit: resource.costPerUnit,
        maxUnitsPerHour: resource.maxUnitsPerHour,
        ...stamp,
      });
    }
    await this.resources.createManyForImport(newResourceRows, tx);

    // Auto-unarchive every matched archived resource, in ONE batched update inside the same
    // transaction — so either the whole graph and the unarchives land, or neither does. The
    // version is bumped like any other write; this is deliberately NOT version-gated, because the
    // importer never read a version to gate on and an import must not fail on a concurrent edit
    // to an unrelated library row.
    if (unarchivedResources.length > 0) {
      await this.resources.unarchiveManyForImport(
        { ids: unarchivedResources.map((r) => r.id), organizationId },
        principal.userId,
        tx,
      );
    }

    // 6. Assignments (ADR-0039/0040) — resolve activityKey → activity id and resourceKey → resource id,
    // one batched insert. The pure pipeline already guaranteed ≤1 driver/activity, MATERIAL-never-driving
    // and (activity, resource) dedupe, so the partial-uniques won't fire; `curveType` defaults to UNIFORM.
    const assignmentRows: Prisma.ResourceAssignmentCreateManyInput[] = graph.assignments.map(
      (assignment) => ({
        id: randomUUID(),
        organizationId,
        activityId: this.resolveActivityId(assignment.activityKey, activityIdByKey),
        resourceId: this.resolveResourceId(assignment.resourceKey, resourceIdByKey),
        budgetedUnits: assignment.budgetedUnits,
        unitsPerHour: assignment.unitsPerHour,
        isDriving: assignment.isDriving,
        actualUnits: assignment.actualUnits,
        // Always 0 today — no parser reads a join lag (ADR-0071 §5) — but written from the graph
        // rather than left to the column default, so the day a parser does read one it arrives here
        // with no second change needed and no seam left silently ignoring it.
        lagMinutes: assignment.lagMinutes,
        ...stamp,
      }),
    );
    await this.assignments.createManyForImport(assignmentRows, tx);

    return {
      planId: plan.id,
      createdCalendarIds,
      reusedCalendarCount,
      createdResourceIds,
      unarchivedResources,
      calendarFindings,
      resourceFindings,
      swimlaneFindings,
    };
  }

  /**
   * Decide which source resources the import matches to the library, then leave out the calendars only
   * those matched resources hold (ADR-0208 D7, `docs/TECH_DEBT.md` #554). Shared by the dry-run and the
   * commit, so the reviewed report and the persisted result come from one function (the
   * `resolveImportCalendars` precedent).
   *
   * Identity is **code first**: a source resource whose `code` matches a library row is that row, and
   * reusing it needs no question — a code is an identifier, and matching one is not a guess. The
   * collision case is narrower: the code matches nothing (or the file has none) while the **name** is
   * already taken. That is genuinely ambiguous — a "Supervisor" on a 4-day specialist calendar is not
   * necessarily your "Supervisor" — and it is exactly the shape the org-unique `uq_resources_org_name`
   * refuses at insert, so the planner's answer decides.
   *
   * Archived rows count. Archive is orthogonal to soft delete (ADR-0053 §4), so an archived row still
   * holds its name against the unique index; omitting it here would report no collision and then fail
   * the commit anyway.
   *
   * One indexed query for the library, plus (only when some calendar is a candidate to leave out, and
   * some matched holder keeps a stored calendar) the content read ADR-0208 already uses. A matched
   * resource's calendar is never written: this only reads it, to say whether the file's differs.
   */
  private async matchAgainstLibrary(
    db: Prisma.TransactionClient,
    project: { id: string; organizationId: string },
    graph: ImportGraph,
    report: InterchangeReport,
    resolutions: Readonly<Record<string, ResourceCollisionResolution>>,
  ): Promise<{
    graph: ImportGraph;
    report: InterchangeReport;
    match: ResourceMatch;
    leftOut: readonly string[];
  }> {
    const codes = graph.resources.map((r) => r.code).filter((c): c is string => c !== null);
    const names = graph.resources.map((r) => r.name);
    const stored =
      graph.resources.length === 0
        ? []
        : await db.resource.findMany({
            where: {
              organizationId: project.organizationId,
              deletedAt: null,
              OR: [...(codes.length > 0 ? [{ code: { in: codes } }] : []), { name: { in: names } }],
            },
            // `archivedAt` rides along so the CQ-4 unarchive-and-report path needs no second query;
            // `calendarId` so the file's calendar can be compared with the one the match keeps.
            select: {
              id: true,
              code: true,
              name: true,
              archivedAt: true,
              calendarId: true,
              costPerUnit: true,
              maxUnitsPerHour: true,
            },
          });
    const library = stored.map((row) => ({
      ...row,
      // Decimal(18, 4) is exact in a double at this magnitude, and the file's figures are numbers.
      costPerUnit: row.costPerUnit?.toNumber() ?? null,
      maxUnitsPerHour: row.maxUnitsPerHour?.toNumber() ?? null,
    }));
    const match = matchImportResources(graph, library, resolutions);

    const candidates = resourceOnlyCalendarKeys(graph);
    if (candidates.size === 0) return { graph, report, match, leftOut: [] };

    const sourceKeys = new Map(
      graph.calendars.map((calendar) => [
        calendar.key,
        calendarIdentityKey(this.calendarWriteShape(calendar)),
      ]),
    );
    const keptKeys = new Map<string, string>();
    const calendarIds = libraryCalendarIdsToRead(graph, library, match, candidates);
    if (calendarIds.length > 0) {
      // The same two reads ADR-0208's reuse uses, so "the same" means what it means there. A calendar
      // since archived or deleted is not returned, and so counts as different.
      const headers = await this.calendars.findReuseCandidatesByIds(
        calendarIds,
        { organizationId: project.organizationId, projectId: project.id },
        db,
      );
      const content = await this.calendars.loadReuseContent(
        headers.map((header) => header.id),
        db,
      );
      const keys = identityKeysFromFlatRows(
        new Map(headers.map((header) => [header.id, header.hoursPerDayMinutes])),
        content,
      );
      for (const [id, key] of keys) keptKeys.set(id, key);
    }

    const matched = describeMatchedResources(graph, library, match, candidates, keptKeys, (key) =>
      sourceKeys.get(key),
    );
    return { ...leaveOutCalendarsOnlyMatchedResourcesHold(graph, report, matched), match };
  }

  /**
   * Fail the WHOLE import rather than guess. Reuse silently discards the file's rate and calendar for a
   * crew that may not be the same crew; a silent duplicate splits one crew's demand across two rows that
   * levelling, over-allocation and Earned Value all believe. The dry-run named every one of these; this
   * is the path a commit that skipped it takes.
   */
  private assertCollisionsAnswered(match: ResourceMatch): void {
    const { unresolved } = match;
    if (unresolved.length === 0) return;
    throw new ValidationError(
      unresolved.length === 1
        ? `The resource “${unresolved[0]!.name}” already exists in this organisation. Choose whether to reuse it or import a separate copy.`
        : `${unresolved.length} imported resources already exist in this organisation. Choose whether to reuse each one or import a separate copy.`,
      { reason: INTERCHANGE_ERROR.UNRESOLVED_RESOURCE_COLLISIONS, collisions: unresolved },
    );
  }

  /**
   * A free name for each `CREATE_COPY` answer — the name the copy is actually created under.
   *
   * The probe is by PREFIX, not by the base names, because the case that matters is the same file
   * imported twice on the same day: the base name is taken by the library AND the first candidate is
   * taken by the previous copy. Probing base names alone would return a candidate that already exists
   * and abort the whole transaction on a `P2002` the import could never resolve.
   */
  private async resolveImportResourceCopyNames(
    db: Prisma.TransactionClient,
    organizationId: string,
    copies: readonly ResourceCollision[],
  ): Promise<Map<string, string>> {
    const nameByKey = new Map<string, string>();
    if (copies.length === 0) return nameByKey;
    const taken = await this.resources.findTakenNamesWithPrefixes(
      {
        organizationId,
        prefixes: [
          ...new Set(copies.map((c) => importedNameProbePrefix(c.name, RESOURCE_NAME_MAX_LENGTH))),
        ],
      },
      db,
    );
    const today = new Date().toISOString().slice(0, 10);
    for (const copy of copies) {
      const name = this.disambiguateImportedName(copy.name, taken, today, RESOURCE_NAME_MAX_LENGTH);
      taken.add(name); // claim it, so two copies of one name get different variants
      nameByKey.set(copy.resourceKey, name);
    }
    return nameByKey;
  }

  /**
   * Decide, for each calendar in the file, whether the import REUSES an existing one or CREATES its
   * own under a free name (ADR-0208, amending ADR-0053 §5). Shared by the dry-run and the commit, so
   * the reviewed report and the persisted result come from one function (the
   * `findResourceCollisions` precedent).
   *
   * A source reuses a calendar only when the stored rows equal what the import would write for it
   * (`calendarIdentityKey`) AND the name is the file's or the importer's own `(imported …)` variant of
   * it. That is the whole of what ADR-0053 §5's never-reuse rule was protecting: a NAME match can
   * change working time, an identity match cannot. Anything else is created, suffixed against the
   * names the tier already holds — per tier, because uniqueness is per tier (`uq_calendars_org_name`,
   * `uq_calendars_project_name`) — and archived rows still hold their name, so they block it.
   *
   * `lockedIds` is the commit's second pass: the candidates it has advisory-locked and re-reads under
   * the lock. Absent, candidates are found by name lineage (the dry-run, and the commit's prediction).
   * One indexed query per tier present in the graph for names, one for candidates.
   */
  private async resolveImportCalendars(
    db: Prisma.TransactionClient,
    project: { id: string; organizationId: string },
    graph: ImportGraph,
    lockedIds?: readonly string[],
  ): Promise<{ resolutions: Map<string, CalendarResolution>; findings: ReportFinding[] }> {
    const resolutions = new Map<string, CalendarResolution>();
    const findings: ReportFinding[] = [];
    if (graph.calendars.length === 0) return { resolutions, findings };

    const sources: SourceCalendar[] = [];
    const sourceAggregates = new Map<string, IdentityAggregate>();
    for (const calendar of graph.calendars) {
      const shape = this.calendarWriteShape(calendar);
      sources.push({
        key: calendar.key,
        name: calendar.name,
        scope: calendar.scope,
        identityKey: calendarIdentityKey(shape),
      });
      sourceAggregates.set(calendar.key, identityAggregate(shape));
    }

    // The names already taken, per tier — by prefix, so a variant an earlier import of the same day
    // created is seen (as for resources).
    const takenByScope = new Map<ImportCalendarScope, Set<string>>();
    const candidatesByScope = new Map<ImportCalendarScope, ReuseCandidate[]>();
    const headerById = new Map<string, ReuseCandidateHeader>();
    const lockedHeaders =
      lockedIds === undefined
        ? undefined
        : await this.calendars.findReuseCandidatesByIds(
            lockedIds,
            { organizationId: project.organizationId, projectId: project.id },
            db,
          );
    for (const scope of ['ORG', 'PROJECT'] as const) {
      const names = graph.calendars.filter((c) => c.scope === scope).map((c) => c.name);
      if (names.length === 0) continue;
      const where = {
        organizationId: project.organizationId,
        scope,
        projectId: scope === 'PROJECT' ? project.id : null,
        prefixes: [
          ...new Set(names.map((n) => importedNameProbePrefix(n, CALENDAR_NAME_MAX_LENGTH))),
        ],
      };
      takenByScope.set(scope, await this.calendars.findTakenNamesWithPrefixes(where, db));
      const headers = lockedHeaders ?? (await this.calendars.findReuseCandidates(where, db));
      for (const header of headers) headerById.set(header.id, header);
      // Load-bearing: the locked pass reads candidates by id across BOTH tiers, so without this filter
      // an ORG calendar could be offered to a PROJECT source (and the reverse).
      candidatesByScope.set(
        scope,
        headers.filter((header) => header.scope === scope),
      );
    }

    // Content is read lazily and only for headers the aggregate rule has not already excluded
    // (`couldMatch`), in preference order, a chunk at a time (see `resolveCalendarReuse`).
    const resolved = await resolveCalendarReuse({
      calendars: sources,
      candidatesByScope,
      couldMatch: (source, candidate) => {
        const aggregate = sourceAggregates.get(source.key);
        const header = headerById.get(candidate.id);
        return aggregate !== undefined && header !== undefined && sameAggregate(aggregate, header);
      },
      loadKeys: async (ids) => {
        const content = await this.calendars.loadReuseContent(ids, db);
        return identityKeysFromFlatRows(
          new Map(ids.map((id) => [id, headerById.get(id)?.hoursPerDayMinutes ?? 0])),
          content,
        );
      },
      takenByScope,
      today: new Date().toISOString().slice(0, 10),
      maxNameLength: CALENDAR_NAME_MAX_LENGTH,
      onNoFreeName: () => {
        // Unreachable (the loop tries more variants than there are taken names); fail loud rather
        // than insert a name that would abort the whole transaction on the unique index.
        throw new ConflictError('Could not find a free name for an imported record.', {
          reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
        });
      },
    });

    for (const calendar of graph.calendars) {
      const resolution = resolved.get(calendar.key);
      if (resolution === undefined) continue;
      resolutions.set(calendar.key, resolution);
      if (resolution.kind === 'reuse') {
        findings.push({
          kind: 'repair',
          entity: 'calendar',
          sourceRef: calendar.key,
          detail: `calendar “${calendar.name}” was matched to the existing calendar “${resolution.existingName}”`,
          reason:
            'it has the same working week, exceptions and hours per day, so a copy would differ ' +
            'only in its name',
        });
      } else if (resolution.name !== calendar.name) {
        findings.push({
          kind: 'repair',
          entity: 'calendar',
          sourceRef: calendar.key,
          detail: `calendar “${calendar.name}” was created as “${resolution.name}”`,
          reason:
            'a calendar of that name already exists here and could not be reused: an import reuses ' +
            'only an active calendar with the same working week, exceptions and hours per day, ' +
            'because two calendars sharing a name can have different working weeks',
        });
      }
    }
    return { resolutions, findings };
  }

  /**
   * What the import writes for one source calendar: the single definition shared by the insert and
   * by the identity comparison, so "identical" is judged against the rows a copy would actually hold
   * (ADR-0208 D1). Exceptions are single-day (the mapper's shape), dated through `parseCalendarDate`.
   */
  private calendarWriteShape(calendar: ImportGraph['calendars'][number]): {
    hoursPerDayMinutes: number;
    shifts: ImportCalendarBatchInput['shifts'];
    exceptions: {
      startDate: Date;
      endDate: Date;
      label: string | null;
      windows: ImportCalendarBatchInput['exceptions'][number]['windows'];
    }[];
  } {
    return {
      // The file's own standard working day (P6 `day_hr_cnt`, ADR-0068), falling back to the
      // derivation from the pattern just written. Resolved through the SAME helper the calendars
      // API uses, so an imported calendar and a hand-authored one cannot disagree about the factor.
      hoursPerDayMinutes: resolveHoursPerDayMinutes({
        ...(calendar.hoursPerDay === undefined ? {} : { hoursPerDay: calendar.hoursPerDay }),
        shifts: calendar.shifts,
      }),
      // The file's own weekly periods, verbatim — no longer flattened to a weekday mask.
      shifts: calendar.shifts,
      exceptions: calendar.exceptions.map((exception) => {
        // The mapper emits single-day exceptions (startDate == endDate).
        const date = parseCalendarDate(exception.startDate);
        return {
          startDate: date,
          endDate: date,
          label: exception.label,
          windows: exception.windows,
        };
      }),
    };
  }

  /**
   * The resource `CREATE_COPY` path's free name (`firstFreeImportedName`), failing loud rather than
   * inserting a name that would abort the whole transaction on the unique index.
   */
  private disambiguateImportedName(
    name: string,
    taken: ReadonlySet<string>,
    today: string,
    maxLength: number,
  ): string {
    const free = firstFreeImportedName(name, taken, today, maxLength);
    if (free !== null) return free;
    // Unreachable (the loop tries more variants than there are taken names).
    throw new ConflictError('Could not find a free name for an imported record.', {
      reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
    });
  }

  /**
   * Defence-in-depth for the ADR-0053 §2 resource rule: a resource may only hold an ORG calendar. The
   * pure mapper forces every resource-held calendar to ORG, so this can only fire on a regression —
   * and when it does, it must roll the whole transaction back rather than create a resource bound to a
   * project calendar (a row `assertCalendarUsableBy` would refuse at every other seam).
   */
  private assertResourceCalendarIsOrgScoped(
    calendarKey: string | null,
    calendarScopeByKey: ReadonlyMap<string, ImportCalendarScope>,
  ): void {
    if (calendarKey === null) return;
    if (calendarScopeByKey.get(calendarKey) === 'ORG') return;
    throw new ValidationError(
      'An imported resource references a project-scoped calendar, which a resource cannot hold.',
      { reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH },
    );
  }

  /**
   * Best-effort compensation for a phase-2 recalc failure (a failure after the graph transaction has
   * committed). Hard-deletes the just-created rows — which no caller has observed (the plan id is only
   * returned on success) — in FK-safe order so the "nothing is created on failure" contract holds. This
   * is cleanup of our own brand-new, not-yet-surfaced data, never a user-facing delete.
   */
  /**
   * Lay the freshly-imported plan out in lanes, using the SAME packer the canvas's Auto-arrange uses
   * (`packLanes`, `@repo/layout`).
   *
   * **The defect this closes.** An import assigned `laneIndex` = the activity's position in the
   * source file, so a 500-activity programme opened as 500 lanes holding one bar each. Nothing was
   * wrong with the data; the picture was simply unreadable, on the one screen that forms a planner's
   * first impression of a schedule they have just brought over from P6.
   *
   * **Why the shared packer rather than a server-side one.** A second implementation would agree
   * with the canvas on the day it was written and drift afterwards, and the drift would be invisible
   * — each diagram looks plausible alone, and only someone comparing an imported plan against the
   * same plan after pressing Auto-arrange would ever see them disagree. Sharing it also means the
   * predecessor hint (which keeps a logic line from running twelve lanes up the screen and back
   * down) applies to imports for free, which is the shape a programme most needs it in.
   *
   * Activities with no computed dates are **skipped, not packed into lane 0**: an uncalculated
   * activity is not drawn, so it has no span to pack, and collapsing them all into one lane would
   * invent an overlap the moment they gained dates.
   */
  private async packImportedLanes(
    principal: Principal,
    organizationId: string,
    planId: string,
    carriedCodes: ReadonlySet<string>,
  ): Promise<{ carriedOverlaps: number }> {
    const [activities, dependencies] = await Promise.all([
      this.activities.findLayoutRowsForPlan(organizationId, planId),
      this.dependencies.findEdgesForPlan(organizationId, planId),
    ]);

    const { idOfCode, codeOfId, drawn } = layoutInputsOf(activities);
    const items = drawn.map(({ key, span, activity }) => ({
      id: key,
      ...span,
      laneIndex: activity.laneIndex,
      carried: activity.code !== null && carriedCodes.has(activity.code),
    }));
    if (items.length === 0) return { carriedOverlaps: 0 };

    // The three modes (spec §4.7). `packed`: nothing carried a row — pack everything, as a foreign file
    // always has been. `carried`: every drawn activity did — write nothing. `partial`: carried rows are
    // fixed obstacles and only the rest are placed. Carried rows are never moved in either (FC-3), and
    // an overlap among them is counted, not resolved: at import there is no "before" to compare with.
    const carried = items.filter((item) => item.carried);
    const movers = items.filter((item) => !item.carried);
    const mode = carried.length === 0 ? 'packed' : movers.length === 0 ? 'carried' : 'partial';
    const carriedOverlaps = countOverlapping(carried);
    if (mode === 'carried') {
      this.logger.info(
        { organizationId, planId, mode, activities: items.length, carriedOverlaps },
        'interchange commit kept the carried lanes',
      );
      return { carriedOverlaps };
    }

    const predecessorsOf = new Map<string, string[]>();
    for (const edge of dependencies) {
      const successor = codeOfId.get(edge.successorId);
      const predecessor = codeOfId.get(edge.predecessorId);
      if (successor === undefined || predecessor === undefined) continue;
      const existing = predecessorsOf.get(successor);
      if (existing === undefined) predecessorsOf.set(successor, [predecessor]);
      else existing.push(predecessor);
    }
    // The edges arrive in UUIDv7 order too, and the packer's predecessor hint reads each list in
    // order — so the lists are sorted, or the hint is a second source of chance (M1).
    for (const list of predecessorsOf.values()) list.sort();

    const versionOf = new Map(activities.map((a) => [a.id, a.version] as const));
    const changes =
      mode === 'packed'
        ? packLanes(items, predecessorsOf)
        : packAroundCarried(carried, movers, predecessorsOf);
    const positions = changes.flatMap((change) => {
      const id = idOfCode.get(change.id);
      const version = id === undefined ? undefined : versionOf.get(id);
      return id === undefined || version === undefined ? [] : [{ ...change, id, version }];
    });
    if (positions.length === 0) return { carriedOverlaps };

    await this.prisma.$transaction(async (tx) => {
      const moved = await this.activities.updateLanePositions(
        organizationId,
        planId,
        positions,
        principal.userId,
        tx,
      );
      // Same all-or-nothing rule the positions endpoint uses: a partial move is a half-laid-out
      // diagram, which is harder to read than the source order it replaced.
      if (moved !== positions.length) {
        throw new Error(
          `lane layout wrote ${String(moved)} of ${String(positions.length)} rows — rolled back`,
        );
      }
    });

    this.logger.info(
      { organizationId, planId, mode, activities: items.length, moved: positions.length },
      'interchange commit laid out lanes',
    );
    return { carriedOverlaps };
  }

  /**
   * Lay the freshly-imported plan's swimlane members out inside their swimlanes (swimlanes M4-T4),
   * through the same packers the diagram uses and the swimlane partition M0 gave them: a bar competes
   * for a lane only with the bars of its own swimlane, and the numbers are local to the swimlane.
   *
   * - A swimlane none of whose members carried a lane is packed whole (`packLanes` with the partition).
   * - A swimlane some members carried is packed around them (`packAroundCarried`): carried lanes are
   *   fixed obstacles and never move, and an overlap among them is counted, not resolved (the same rule
   *   as the swimlane-free phase).
   *
   * Every drawn member gets a stored lane, written against the SWIMLANE basis in one statement, so the
   * picture does not depend on a later recalculation. Non-members get none: their "No swimlane" lane is
   * derived on read, which is exactly what an absent row means (schema-design 3.5). Members with no
   * computed dates are not drawn and are left to the same derivation.
   *
   * The plan is the importer's own, still held under its pen and unseen by anyone else, so the rows
   * need no activity-row locks and no version bump.
   */
  private async packImportedSwimlaneLanes(
    organizationId: string,
    planId: string,
    carriedLanes: ReadonlyMap<string, number>,
    userId: string,
  ): Promise<{ carriedOverlaps: number }> {
    const [activities, dependencies] = await Promise.all([
      this.activities.findLayoutRowsForPlan(organizationId, planId),
      this.dependencies.findEdgesForPlan(organizationId, planId),
    ]);
    const { codeOfId, drawn } = layoutInputsOf(activities);

    const members = drawn.filter(({ activity }) => activity.swimlaneId !== null);
    if (members.length === 0) return { carriedOverlaps: 0 };
    const swimlaneOf = new Map(
      members.map(({ key, activity }) => [key, activity.swimlaneId ?? '']),
    );

    const predecessorsOf = new Map<string, string[]>();
    for (const edge of dependencies) {
      const successor = codeOfId.get(edge.successorId);
      const predecessor = codeOfId.get(edge.predecessorId);
      if (successor === undefined || predecessor === undefined) continue;
      const existing = predecessorsOf.get(successor);
      if (existing === undefined) predecessorsOf.set(successor, [predecessor]);
      else existing.push(predecessor);
    }
    // Sorted, because the edges arrive in UUIDv7 order and the packer's hint reads each list in order.
    for (const list of predecessorsOf.values()) list.sort();

    // `laneIndex` here is the lane inside the swimlane. -1 for a bar not yet placed, so the packers
    // report every one of them as a change.
    const groups = new Map<string, { carried: PackItem[]; movers: PackItem[] }>();
    for (const { key, span, activity } of members) {
      const swimlaneId = swimlaneOf.get(key) ?? '';
      const code = activity.code;
      const carriedLane = code === null ? undefined : carriedLanes.get(code);
      const group = groups.get(swimlaneId) ?? { carried: [], movers: [] };
      if (carriedLane === undefined) group.movers.push({ id: key, ...span, laneIndex: -1 });
      else group.carried.push({ id: key, ...span, laneIndex: carriedLane });
      groups.set(swimlaneId, group);
    }

    const laneOf = new Map<string, number>();
    const wholeSwimlanes: PackItem[] = [];
    let carriedOverlaps = 0;
    for (const group of groups.values()) {
      for (const item of group.carried) laneOf.set(item.id, item.laneIndex);
      carriedOverlaps += countOverlapping(group.carried);
      if (group.carried.length === 0) wholeSwimlanes.push(...group.movers);
      else {
        for (const change of packAroundCarried(group.carried, group.movers, predecessorsOf)) {
          laneOf.set(change.id, change.laneIndex);
        }
      }
    }
    for (const change of packLanes(wholeSwimlanes, predecessorsOf, swimlaneOf)) {
      laneOf.set(change.id, change.laneIndex);
    }

    const idOfKey = new Map(members.map(({ key, activity }) => [key, activity.id]));
    const rows = [...laneOf].flatMap(([key, laneIndex]) => {
      const activityId = idOfKey.get(key);
      const swimlaneId = swimlaneOf.get(key);
      return activityId === undefined || swimlaneId === undefined
        ? []
        : [
            {
              activityId,
              basis: 'SWIMLANE' as const,
              swimlaneId,
              summaryActivityId: null,
              wbsLevel: null,
              laneIndex,
            },
          ];
    });
    await this.prisma.$transaction(async (tx) => {
      await this.activities.upsertSwimlaneLanes(organizationId, planId, rows, tx);
    });

    this.logger.info(
      { organizationId, planId, userId, members: members.length, carriedOverlaps },
      'interchange commit laid out swimlane lanes',
    );
    return { carriedOverlaps };
  }

  /**
   * The two sentences a restored layout can owe the planner (spec §4.7, M2-T6): placements the
   * recalculated logic no longer allows, and carried rows whose bars now overlap. Each is a count, at
   * most one finding apiece, and neither is an error — the planner decides, and Arrange offers the fix.
   *
   * A fresh import's only `visual_start` values are the ones the file carried, so counting every
   * placed activity with a conflict reason counts exactly the restored placements that conflict.
   */
  private async restoredLayoutFindings(
    organizationId: string,
    planId: string,
    carriedOverlaps: number,
  ): Promise<ReportFinding[]> {
    const conflicted = await this.prisma.activity.count({
      where: {
        organizationId,
        planId,
        deletedAt: null,
        visualStart: { not: null },
        visualConflictReason: { not: null },
      },
    });
    const findings: ReportFinding[] = [];
    if (conflicted > 0) {
      findings.push({
        kind: 'approximation',
        entity: 'activity',
        sourceRef: null,
        detail: `${String(conflicted)} restored placed start${conflicted === 1 ? ' is' : 's are'} no longer allowed by the logic and ${conflicted === 1 ? 'is' : 'are'} flagged on the diagram`,
        reason:
          'the placement was kept as the file carried it; the plan was recalculated after import',
      });
    }
    if (carriedOverlaps > 0) {
      findings.push({
        kind: 'approximation',
        entity: 'activity',
        sourceRef: null,
        detail: `${String(carriedOverlaps)} activit${carriedOverlaps === 1 ? 'y overlaps' : 'ies overlap'} another in ${carriedOverlaps === 1 ? 'its' : 'their'} lane — Arrange can lay them out again`,
        reason: 'the lanes were kept as the file carried them',
      });
    }
    return findings;
  }

  /**
   * soft-delete: any-state — removes the plan, calendars and resources THIS import created moments
   * ago, which nobody has seen, so there is no deleted state to respect and it must remove every
   * row it made (see "nothing is created on failure"; the one hard-delete path beside ADR-0096).
   */
  private async compensate(
    planId: string,
    calendarIds: string[],
    resourceIds: string[],
  ): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      // Children before parents, resources before their calendars, and the plan before its calendars
      // (assignment → activity/resource, plan/activity/resource → calendar are all RESTRICT).
      // Assignments reference both activities and (import-created) resources, so they go first.
      await tx.resourceAssignment.deleteMany({ where: { activity: { planId } } });
      await tx.activityDependency.deleteMany({ where: { planId } });
      // History is RESTRICT into activities (ADR-0174 D8). An import records none, so this is a
      // no-op today; it is named so the day an import path records, the rollback does not 23503.
      await tx.activityHistoryEntry.deleteMany({ where: { activity: { planId } } });
      // Swimlane rows are RESTRICT into activities and swimlanes; no import writes either yet, and
      // they are named for the same reason as history. Lanes before activities, swimlanes after
      // them (activities.swimlane_id is RESTRICT) and before the plan.
      await tx.activitySwimlaneLane.deleteMany({ where: { activity: { planId } } });
      // The P6 activity codes (database-design §8.4). Unlike the swimlane lines above these run on
      // every failed import of a file that carried codes, and they are RESTRICT into activities,
      // code values and code types: lanes and assignments first, by the plan id both carry.
      await tx.codeSwimlaneLane.deleteMany({ where: { planId } });
      await tx.codeValueAssignment.deleteMany({ where: { planId } });
      // Notes are RESTRICT into activities and the plan, so they go first or this raises 23503 and
      // leaves a half-imported plan behind.
      await tx.note.deleteMany({ where: { planId } });
      await tx.activity.deleteMany({ where: { planId } });
      await tx.swimlane.deleteMany({ where: { planId } });
      // The plan's swimlane pointer and its code types are a RESTRICT cycle, so the pointer is cleared
      // before the types go (the source with it: ck_plans_swimlane_source_level refuses ACTIVITY_CODE
      // with no type). Values, then types, then the plan below.
      await tx.plan.updateMany({
        where: { id: planId, swimlaneCodeTypeId: { not: null } },
        data: { swimlaneSource: 'NONE', swimlaneCodeTypeId: null },
      });
      await tx.codeValue.deleteMany({ where: { codeType: { planId } } });
      await tx.codeType.deleteMany({ where: { planId } });
      // The pen we took for the recalc is released best-effort before this runs; clear any residual
      // lock row too so the plan delete can't FK-fail on plan_lock.
      await tx.planLock.deleteMany({ where: { planId } });
      await tx.plan.deleteMany({ where: { id: planId } });
      // Only the resources THIS import created (never a reused pre-existing one) — before the calendars
      // they may reference.
      if (resourceIds.length > 0) {
        await tx.resource.deleteMany({ where: { id: { in: resourceIds } } });
      }
      if (calendarIds.length > 0) {
        await tx.calendarExceptionWindow.deleteMany({
          where: { exception: { calendarId: { in: calendarIds } } },
        });
        await tx.calendarException.deleteMany({ where: { calendarId: { in: calendarIds } } });
        await tx.calendarShift.deleteMany({ where: { calendarId: { in: calendarIds } } });
        await tx.calendar.deleteMany({ where: { id: { in: calendarIds } } });
      }
    });
  }

  /**
   * Resolve the org scope from the caller's memberships (anti-IDOR), assert `interchange:import`, and load
   * the target project active + in that org. Shared by dry-run and commit so both enforce the exact same
   * authorisation + scoping before touching the file.
   */
  private async resolveTarget(
    principal: Principal,
    orgSlug: string,
    projectId: string,
  ): Promise<{
    organization: { id: string };
    project: { id: string; organizationId: string; clientId: string };
  }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, INTERCHANGE_IMPORT, organization.id);

    // Anti-IDOR: the target project must be an active project in the caller's resolved org.
    const project = await this.projects.findActiveByIdInOrg(projectId, organization.id);
    if (!project) throw new NotFoundError('Project not found.');
    return { organization, project };
  }

  /**
   * Validate a file was supplied and hand its untrusted bytes to the pure `importXer` pipeline. Returns
   * the parsed graph + report on success; throws 422 `NO_FILE` when no file is supplied and 422
   * `UNPARSEABLE_FILE` when the bytes are not a parseable schedule file. The byte cap is enforced at the
   * HTTP boundary (the multipart interceptor's `fileSize` limit → 413) and passed here as defence-in-depth.
   */
  private parse(
    file: UploadedInterchangeFile | undefined,
    organizationId: string,
    projectId: string,
    principal: Principal,
    options: InterchangeImportOptions = {},
  ): { graph: ImportGraph; report: InterchangeReport } {
    if (!file || file.buffer.length === 0) {
      throw new ValidationError('No file was uploaded.', { reason: INTERCHANGE_ERROR.NO_FILE });
    }

    const result = importSchedule({
      content: new Uint8Array(file.buffer),
      filename: file.originalname,
      maxBytes: INTERCHANGE_MAX_UPLOAD_BYTES,
      // The pure mapper decides each calendar's TIER; this is the caller's one lever over it (ADR-0053 §5).
      ...(options.globalCalendarScope === undefined
        ? {}
        : { globalCalendarScope: options.globalCalendarScope }),
      ...(options.restoreLayout === undefined ? {} : { restoreLayout: options.restoreLayout }),
    });

    if (!result.ok) {
      // A structural impossibility (not a recognised XER/MSPDI / malformed / no project). The pure
      // pipeline's code/message
      // are already user-safe (no internals / stack). Surface them as a 422 without leaking the stage.
      this.logger.warn(
        {
          organizationId,
          projectId,
          userId: principal.userId,
          stage: result.error.stage,
          code: result.error.code,
        },
        'interchange rejected an unparseable file',
      );
      throw new ValidationError(result.error.message, {
        reason: INTERCHANGE_ERROR.UNPARSEABLE_FILE,
        code: result.error.code,
      });
    }
    const graph =
      options.planName === undefined
        ? result.graph
        : { ...result.graph, plan: { ...result.graph.plan, name: options.planName } };
    return { graph, report: result.report };
  }

  /** Parse an optional `YYYY-MM-DD` graph date to a UTC-midnight `Date`; a null stays null. */
  private toDateOrNull(value: string | null): Date | null {
    return value === null ? null : parseCalendarDate(value);
  }

  /**
   * Resolve an activity import `key` (a dependency endpoint, WBS parent, or the activity's own key) to
   * its pre-generated id. The pure pipeline guarantees every referenced key resolves; a miss is a
   * defensive backstop that fails loud so the whole transaction rolls back.
   */
  private resolveActivityId(key: string, activityIdByKey: Map<string, string>): string {
    const id = activityIdByKey.get(key);
    if (!id) {
      throw new ValidationError('The imported schedule references an unknown activity.', {
        reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
      });
    }
    return id;
  }

  /**
   * Resolve a resource import `key` (an assignment endpoint) to its reused-or-created id. The pure
   * pipeline guarantees every assignment's resource resolves; a miss is a defensive backstop.
   */
  private resolveResourceId(key: string, resourceIdByKey: Map<string, string>): string {
    const id = resourceIdByKey.get(key);
    if (!id) {
      throw new ValidationError('The imported schedule references an unknown resource.', {
        reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
      });
    }
    return id;
  }

  /** Resolve an optional calendar `key` to its created id; a null key inherits (no calendar). */
  private resolveCalendarId(
    key: string | null,
    calendarIdByKey: Map<string, string>,
  ): string | null {
    if (key === null) return null;
    const id = calendarIdByKey.get(key);
    if (!id) {
      // Defensive: the graph guarantees every referenced calendar key exists.
      throw new ValidationError('The imported schedule references an unknown calendar.', {
        reason: INTERCHANGE_ERROR.INCONSISTENT_GRAPH,
      });
    }
    return id;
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

/** The columns of a plan's activity that the importer's layout phases read. */
interface LayoutRow {
  id: string;
  code: string | null;
  type: string;
  laneIndex: number;
  swimlaneId: string | null;
  visualEffectiveStart: Date | null;
  visualEffectiveFinish: Date | null;
}

/**
 * What the lane-packing phases share: each activity's packer key and its DRAWN span.
 *
 * **Keyed by CODE, not id** (layout-interchange M1). The packer breaks every tie on its item's `id`
 * (`pack-lanes.ts`), and ids are UUIDv7 minted during this import, whose random bits decide those ties
 * - one file imported seven times packed seven different ways
 * (`docs/specs/layout-interchange/m0-measurement.md`, M0-T4). A code is unique within a plan and comes
 * from the file, so the same file now lays out the same way every time. An import always sets a code
 * (the XER `task_code`; the MSPDI fallback is its UID); a row without one keeps its id as the key, in a
 * separate namespace so it can never collide with a code.
 *
 * **The DRAWN span, not the early one** (M1). The canvas draws a bar at its visual-effective dates, a
 * finish milestone at the end of its day; packing on the early dates let an import open with bars
 * overlapping in their rows on the first screen (M0-T4). `drawnSpanDays` is the rule the web draws
 * with, shared through `@repo/layout` so the two cannot disagree. An activity with no computed dates
 * is not drawn and is left out.
 */
function layoutInputsOf(activities: readonly LayoutRow[]): {
  idOfCode: Map<string, string>;
  codeOfId: Map<string, string>;
  drawn: { key: string; span: { startDay: number; endDay: number }; activity: LayoutRow }[];
} {
  // Day offsets about an arbitrary but FIXED origin. The packer only ever compares offsets to each
  // other, so the origin cancels - what matters is that both ends of every span use the same one.
  const DAY_MS = 86_400_000;
  const dayOf = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / DAY_MS);
  const isoOf = (date: Date | null): string | null =>
    date === null ? null : date.toISOString().slice(0, 10);
  const keyOf = (a: { id: string; code: string | null }): string =>
    a.code === null ? `id:${a.id}` : `code:${a.code}`;

  const drawn = activities.flatMap((activity) => {
    if (activity.visualEffectiveFinish === null) return [];
    const drawnSpan = drawnSpanDays(
      {
        type: activity.type,
        start: isoOf(activity.visualEffectiveStart),
        finish: isoOf(activity.visualEffectiveFinish),
      },
      dayOf,
    );
    if (drawnSpan === null) return [];
    // A finish milestone sits at the END of its day, exactly where the bar before it stops, so the two
    // could share a row by the days alone: the milestone was then hidden under the bar's end, and the
    // diagram, which compares dates, opened with an overlap warning. It takes its own day as well.
    const span = {
      startDay: drawnSpan.startDay - finishMilestoneDayShift(activity.type),
      endDay: drawnSpan.endDay,
    };
    return [{ key: keyOf(activity), span, activity }];
  });
  return {
    idOfCode: new Map(activities.map((a) => [keyOf(a), a.id] as const)),
    codeOfId: new Map(activities.map((a) => [a.id, keyOf(a)] as const)),
    drawn,
  };
}

/**
 * How many of `items` overlap another item in the same row, on the inclusive-finish convention the
 * packer uses (two bars share a row iff one finishes strictly before the other starts).
 */
function countOverlapping(
  items: readonly { id: string; startDay: number; endDay: number; laneIndex: number }[],
): number {
  const byLane = new Map<number, (typeof items)[number][]>();
  for (const item of items) {
    const lane = byLane.get(item.laneIndex);
    if (lane) lane.push(item);
    else byLane.set(item.laneIndex, [item]);
  }
  const overlapping = new Set<string>();
  for (const row of byLane.values()) {
    const sorted = [...row].sort((a, b) => a.startDay - b.startDay);
    let reach: (typeof items)[number] | undefined;
    for (const item of sorted) {
      if (reach !== undefined && item.startDay <= reach.endDay) {
        overlapping.add(item.id).add(reach.id);
      }
      if (reach === undefined || item.endDay > reach.endDay) reach = item;
    }
  }
  return overlapping.size;
}
