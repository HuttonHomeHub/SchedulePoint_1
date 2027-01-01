import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import {
  Prisma,
  type Activity,
  type ActivityStatus,
  type ActivityType,
  type DurationType,
  type Plan,
  type ResourceAssignment,
  type SwimlaneSource,
} from '@prisma/client';
import type { WbsNode } from '@repo/layout';
import type {
  ActivityCodeAssignment,
  ActivityCodeLaneSummary,
  PageMeta,
  ProgressWarning,
} from '@repo/types';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';

import type { Permission, Principal } from '../../common/auth/principal';
import { lockActivityRowsInIdOrder } from '../../common/db/activity-row-lock';
import { chunkIds } from '../../common/db/id-chunks';
import { assertVersionMatches } from '../../common/db/locked-version';
import { acquirePlanWriteLock } from '../../common/db/plan-advisory-lock';
import type { RequestContext } from '../../common/decorators/request-context.decorator';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../common/errors/domain-errors';
import {
  HIERARCHY_CONFLICT,
  HierarchyLifecycleService,
  type KnockOn,
} from '../../common/hierarchy/hierarchy-lifecycle.service';
import { markScheduleInputsChanged } from '../../common/schedule-inputs/mark-schedule-inputs-changed';
import {
  ACTIVITY_FIELD_CLASS,
  ASSIGNMENT_FIELD_CLASS,
  PLAN_FIELD_CLASS,
  changedInputs,
} from '../../common/schedule-inputs/schedule-input-fields';
import { formatCalendarDate, parseCalendarDate } from '../../common/validation/calendar-date';
import { BATCH_TRANSACTION_TIMEOUT_MS, PrismaService } from '../../prisma/prisma.service';
import { combineChanges, noChanges } from '../activity-history/activity-history.pending';
import { ActivityHistoryRecorder } from '../activity-history/activity-history.recorder';
import { auditActor } from '../audit/audit-actor';
import { AuditService } from '../audit/audit.service';
import { hierarchyAuditEvent } from '../audit/hierarchy-audit';
import { assertCalendarUsableBy } from '../calendars/calendar-scope.guard';
import { CalendarRepository } from '../calendars/calendar.repository';
import { loadActivityCodes } from '../codes/code-assignment.repository';
import {
  CodeSwimlaneLaneRepository,
  type CodeLaneWrite,
} from '../codes/code-swimlane-lane.repository';
import { OrganizationsService } from '../organizations/organizations.service';
import { PlanEditLockService } from '../plan-lock/plan-lock.service';
import { diffGovernanceFields } from '../plans/plan-governance-fields';
import { PlanRepository } from '../plans/plan.repository';
import { resolveTriad } from '../schedule/duration-type/resolve-triad';
import { SwimlaneRepository } from '../swimlanes/swimlane.repository';

import { ActivityCodesService } from './activity-codes.service';
import { ActivityRepository, type ActivityPatch } from './activity.repository';
import { batchRestoreAnchor } from './batch-restore-anchor';
import {
  attachDayFactors,
  daysToMinutes,
  resolveDayFactorMinutes,
  resolveSchedulingDayFactorMinutes,
  type WithDayFactor,
} from './day-factor';
import { loadDrivingCalendarMap, loadDrivingCalendarMapForRows } from './driving-calendars';
import type { BulkDeleteActivitiesDto } from './dto/bulk-delete-activities.dto';
import type { CreateActivityDto } from './dto/create-activity.dto';
import type { UpdateActivityProgressDto } from './dto/update-activity-progress.dto';
import type { UpdateActivityDto } from './dto/update-activity.dto';
import type { UpdateParentsDto } from './dto/update-parents.dto';
import type { UpdatePlacementsDto } from './dto/update-placements.dto';
import type { UpdatePositionsDto } from './dto/update-positions.dto';
import type { UpdateProgressBatchDto } from './dto/update-progress-batch.dto';
import {
  attachAssignmentCounts,
  loadResourceAssignmentCounts,
  type WithAssignmentCount,
} from './resource-assignment-counts';
import {
  attachSwimlaneLanes,
  codeLaneTypeOf,
  deriveCodeLaneBasis,
  deriveLaneBasis,
  loadCurrentCodeLanes,
  loadSwimlaneLanes,
  SWIMLANE_SOURCE_REASON,
  type CodeLaneSource,
  type LaneBasisKey,
  type WithSwimlaneLanes,
} from './swimlane-lanes';
import {
  reexpressZeroDurationDates,
  type ReexpressedDateField,
} from './zero-duration-reexpression';

const MILESTONE_TYPES: readonly ActivityType[] = ['START_MILESTONE', 'FINISH_MILESTONE'];

/**
 * What a dissolve tells the caller: the activities that were promoted, at their **new** versions.
 *
 * Returned rather than a bare 204 because the client cannot derive it. It did not know which
 * activities were the summary's children, and the write bumps each one's optimistic-lock `version`
 * — so without this, a cached copy of a promoted child is silently stale and its next save 409s
 * with no explanation. This is `docs/API.md`'s cross-resource-recompute rule applied to the WBS
 * tree, and the same shape `updateParents` already returns.
 */
export interface DissolveSummaryResult {
  promoted: { id: string; parentId: string | null; version: number }[];
  /**
   * The batch id the summary's own soft-delete was stamped with — what `restore-batch` needs to
   * bring the summary back. Without it an undo of a dissolve had nothing to key the restore on.
   */
  deleteBatchId: string;
}

/**
 * Derive an activity's status from its measurable progress so the two can never
 * contradict: a finish date (or 100%) means COMPLETE; a start date (or any
 * progress) means IN_PROGRESS; otherwise NOT_STARTED. Using the actual dates as
 * the started/finished signal — not just the percentage — lets an activity be
 * "in progress" at 0% (started but no measurable work yet).
 */
function deriveStatus(
  percentComplete: number,
  actualStart: Date | null,
  actualFinish: Date | null,
): ActivityStatus {
  if (actualFinish !== null || percentComplete >= 100) return 'COMPLETE';
  if (actualStart !== null || percentComplete > 0) return 'IN_PROGRESS';
  return 'NOT_STARTED';
}

/**
 * Business logic for activities — the leaf of the Client → Project → Plan →
 * Activity hierarchy and the atomic unit of a schedule. Create and list are
 * scoped to a parent plan (loaded active and in-org first, 404 otherwise); the
 * organisation id is copied from that parent, never from input. Item operations
 * re-resolve the org scope from the caller's own memberships (anti-IDOR) paired
 * with a permission check. This service owns only the DEFINITION (name, logic,
 * graphics) — progress (status/%/actuals) is changed via ActivitiesService's
 * progress method (B2) so a Contributor can report progress without editing
 * logic. The CPM output columns are engine-owned and never set from input.
 */
/**
 * An activity as every response carries it: its day factor, its live assignment count and the lanes
 * stored against each swimlane basis it has been placed on.
 */
export type DecoratedActivity = WithSwimlaneLanes<WithAssignmentCount<WithDayFactor<Activity>>> & {
  /** The activity's code values; absent, not empty, when its plan has no live code type (SC-2). */
  codes?: ActivityCodeAssignment[];
  /** The activity's lane per live code type; present exactly when `codes` is (SC-2). */
  codeSwimlaneLanes?: ActivityCodeLaneSummary[];
};

@Injectable()
export class ActivitiesService {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly plans: PlanRepository,
    private readonly activities: ActivityRepository,
    private readonly calendars: CalendarRepository,
    private readonly lifecycle: HierarchyLifecycleService,
    private readonly editLock: PlanEditLockService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly history: ActivityHistoryRecorder,
    private readonly swimlanes: SwimlaneRepository,
    private readonly activityCodes: ActivityCodesService,
    private readonly codeLaneRepo: CodeSwimlaneLaneRepository,
    @InjectPinoLogger(ActivitiesService.name) private readonly logger: PinoLogger,
  ) {}

  /**
   * Attach the day↔minute factor to activities being returned (ADR-0068).
   *
   * The factor is the activity's effective calendar's standard working day, so `durationDays` reads
   * back in the same unit it was written in — without it, authoring "2 days" on an 08:00-17:00
   * calendar would store the right minutes and then read back as "1". One plan lookup (skipped when
   * every row already names its own calendar) plus one calendar lookup for the whole response.
   *
   * It also attaches each zero-duration task's live `resourceAssignmentCount` (ADR-0162 decision 6),
   * from at most ONE grouped query for the whole response and none when the page holds no such task,
   * run alongside the factor lookups (spec D8, FC-9 and its remedy rung 1); every other row carries
   * `null`. This is the shared decoration every activity response passes through, which is why the
   * count is here and not in each route. The same goes for `swimlaneLanes`: one query for the whole
   * page, none when it is empty (schema-design §9).
   */
  private async withDayFactors<
    T extends {
      id: string;
      organizationId: string;
      calendarId: string | null;
      planId: string;
      type: ActivityType;
      durationMinutes: number;
    },
  >(rows: readonly T[]): Promise<WithSwimlaneLanes<WithAssignmentCount<WithDayFactor<T>>>[]> {
    const [decorated, assignmentCounts, swimlaneLanes] = await Promise.all([
      this.withDayFactorsOnly(rows),
      loadResourceAssignmentCounts(this.prisma, rows),
      loadSwimlaneLanes(this.prisma, rows),
    ]);
    return attachSwimlaneLanes(attachAssignmentCounts(decorated, assignmentCounts), swimlaneLanes);
  }

  /** The day-factor half of {@link withDayFactors}. */
  private async withDayFactorsOnly<
    T extends {
      id: string;
      organizationId: string;
      calendarId: string | null;
      planId: string;
      type: ActivityType;
    },
  >(rows: readonly T[]): Promise<WithDayFactor<T>[]> {
    const planIds = [
      ...new Set(rows.filter((row) => row.calendarId === null).map((r) => r.planId)),
    ];
    const planCalendarIds = new Map<string, string | null>(
      planIds.length === 0
        ? []
        : (await this.plans.findCalendarIds(planIds)).map((p) => [p.id, p.calendarId]),
    );
    // The driving-resource calendar for any RESOURCE_DEPENDENT row on this page (#86). Asked of the
    // rows, so a page without one costs nothing.
    const driving = await loadDrivingCalendarMapForRows(this.prisma, rows);
    return attachDayFactors(this.calendars, rows, planCalendarIds, driving);
  }

  /** {@link withDayFactors} for a single activity. */
  private async withDayFactor<
    T extends {
      id: string;
      organizationId: string;
      calendarId: string | null;
      planId: string;
      type: ActivityType;
      durationMinutes: number;
    },
  >(row: T): Promise<WithSwimlaneLanes<WithAssignmentCount<WithDayFactor<T>>>> {
    const [decorated] = await this.withDayFactors([row]);
    return decorated!;
  }

  /**
   * Validate a non-null WBS `parentId` (ADR-0038, M5-epic §24): the parent must be an ACTIVE
   * `WBS_SUMMARY` activity in the **same plan** (a cross-plan / foreign / deleted / unknown id reads as
   * 404, leaking nothing), and — when re-parenting an EXISTING activity (`selfId` set) — must not sit
   * inside `selfId`'s own subtree, which would make the WBS parent tree cyclic. Only a summary may be a
   * parent, and the tree is otherwise acyclic, so the ancestor walk terminates. Runs inside the write
   * transaction alongside the insert/update.
   *
   * **The caller MUST hold {@link acquirePlanWriteLock} for the plan.** The walk reads the parent
   * chain and then writes on the strength of what it read; without the lock, two concurrent mirror
   * re-parents (A under B, B under A) each read a chain that is still acyclic, both pass, and the
   * tree ends up cyclic — ADR-0038 invariant (a) broken by a race no optimistic `version` check can
   * catch, because each write's own row IS at the version it was read at. Same argument, and same
   * remedy, as the dependency-DAG cycle check (ADR-0021) and the resource tree (ADR-0053 §3). Take
   * the plan lock BEFORE the calendar guard's lock, so every path in this service acquires
   * plan → calendar in one order and no two of them can deadlock.
   */
  private async assertValidParent(
    tx: Prisma.TransactionClient,
    parentId: string,
    organizationId: string,
    planId: string,
    selfId: string | null,
  ): Promise<void> {
    if (selfId !== null && parentId === selfId) {
      throw new ValidationError('An activity cannot be its own WBS parent.', {
        // SELF_PARENT, not PARENT_CYCLE: `details.reason` is the field a client branches on
        // (docs/API.md), so it must not mean two different things under two different statuses.
        // This is unconditionally invalid input (422); a cycle only forms against the plan's
        // current tree and is state-dependent (409).
        reason: 'SELF_PARENT',
      });
    }
    const parent = await this.activities.findActiveByIdInOrg(parentId, organizationId, tx);
    if (!parent || parent.planId !== planId) throw new NotFoundError('Parent activity not found.');
    if (parent.type !== 'WBS_SUMMARY') {
      throw new ValidationError('A WBS parent must be a summary activity.', {
        reason: 'PARENT_NOT_SUMMARY',
      });
    }
    // Walk up the parent chain: reaching `selfId` means the new parent is inside self's subtree (cycle).
    let ancestorId: string | null = parent.parentId;
    while (ancestorId !== null) {
      if (ancestorId === selfId) {
        throw new ConflictError('The chosen parent would create a WBS cycle.', {
          reason: 'PARENT_CYCLE',
        });
      }
      const ancestor = await this.activities.findActiveByIdInOrg(ancestorId, organizationId, tx);
      ancestorId = ancestor?.parentId ?? null;
    }
  }

  /**
   * N26 (ADR-0043 / ADR-0035 §30): an external late finish may not precede an external early start when
   * BOTH are set — a self-contradictory imported window. Boundary reject (422 `EXTERNAL_FINISH_BEFORE_START`),
   * mirroring the actual finish-before-start (N06) and resume-before-suspend cross-field checks; the DB
   * CHECK `ck_activities_external_finish_after_start` is the backstop. Compares the two calendar-day
   * strings, which order lexicographically (`YYYY-MM-DD`). Either bound absent = nothing to compare.
   */
  private assertExternalDatesOrdered(
    externalEarlyStart: string | null,
    externalLateFinish: string | null,
  ): void {
    if (
      externalEarlyStart !== null &&
      externalLateFinish !== null &&
      externalLateFinish < externalEarlyStart
    ) {
      throw new ValidationError('External late finish cannot precede external early start.', {
        reason: 'EXTERNAL_FINISH_BEFORE_START',
      });
    }
  }

  /**
   * A write that would change an activity's hand-made swimlane is refused while the plan's swimlanes
   * come from its WBS (422): membership is then the WBS tree's, and the stored `swimlane_id` is kept
   * and ignored so switching back restores it. `swimlaneId` may therefore only be a value the
   * request would change, never a refusal of a no-op — a form that resends the whole row in WBS mode
   * must not be told it wrote a swimlane. The same refusal holds while the swimlanes come from a
   * code (p6-activity-codes M4): membership is the code's, so set the code instead.
   */
  private assertSwimlaneIdWritable(plan: { swimlaneSource: string }): void {
    if (plan.swimlaneSource === 'ACTIVITY_CODE') {
      throw new ValidationError(
        'This plan’s swimlanes come from a code; set the activity’s code to move it.',
        { reason: SWIMLANE_SOURCE_REASON.IS_ACTIVITY_CODE },
      );
    }
    if (plan.swimlaneSource === 'WBS') {
      throw new ValidationError(
        'This plan’s swimlanes come from its WBS; move the activity there.',
        {
          reason: SWIMLANE_SOURCE_REASON.IS_WBS,
        },
      );
    }
  }

  /**
   * The plan's swimlane source and level, read `FOR SHARE` inside the write's transaction, **after**
   * the activity row locks. A source switch is a plan-row UPDATE, so holding the share lock means a
   * write cannot land against a source that changed after the pre-transaction read. Taken after the
   * activity locks and never before them: the plan cascade holds every plan activity before it
   * stamps the plan row, so a share lock taken first would invert schema-design §5's order. (Activity
   * create holds no activity row, so it keeps its pre-transaction read rather than take this lock
   * out of order.)
   */
  private async lockPlanSwimlaneSource(
    tx: Prisma.TransactionClient,
    organizationId: string,
    planId: string,
  ): Promise<{
    swimlaneSource: SwimlaneSource;
    swimlaneWbsLevel: number | null;
    swimlaneCodeTypeId: string | null;
  }> {
    const rows = await tx.$queryRaw<
      {
        swimlaneSource: SwimlaneSource;
        swimlaneWbsLevel: number | null;
        swimlaneCodeTypeId: string | null;
      }[]
    >`
      SELECT swimlane_source::text AS "swimlaneSource", swimlane_wbs_level AS "swimlaneWbsLevel",
             swimlane_code_type_id AS "swimlaneCodeTypeId"
      FROM plans
      WHERE id = ${planId}::uuid AND organization_id = ${organizationId}::uuid
        AND deleted_at IS NULL
      FOR SHARE
    `;
    const plan = rows[0];
    if (!plan) throw new NotFoundError('Plan not found.');
    return plan;
  }

  /**
   * `FOR SHARE` the named swimlanes (active, this plan, this organisation), after the caller holds the
   * activity row locks (schema-design §5). A shortfall is a swimlane that is unknown, foreign or
   * deleted, and answers 404 without saying which — not an existence oracle.
   */
  private async lockSwimlanesForAssignment(
    tx: Prisma.TransactionClient,
    organizationId: string,
    planId: string,
    swimlaneIds: readonly string[],
  ): Promise<void> {
    const wanted = [...new Set(swimlaneIds)];
    if (wanted.length === 0) return;
    const locked = await this.swimlanes.lockActiveForShare(organizationId, planId, wanted, tx);
    if (locked.length !== wanted.length)
      throw new NotFoundError('Swimlane not found in this plan.');
  }

  async list(
    principal: Principal,
    orgSlug: string,
    planId: string,
    query: { limit: number; cursor?: string },
  ): Promise<{ items: DecoratedActivity[]; meta: PageMeta; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:read', organization.id);
    // Org-scoped cost:read (EV4a, ADR-0042) on the SAME resolved org — never `canAnywhere` (cross-tenant
    // IDOR). Threaded to the response DTO so the money expense amounts are gated per role (fail-closed).
    const canReadCost = principal.can('cost:read', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id);

    const rows = await this.activities.findManyActiveByPlan({
      organizationId: organization.id,
      planId,
      take: query.limit + 1,
      ...(query.cursor ? { cursor: query.cursor } : {}),
    });

    const hasMore = rows.length > query.limit;
    const items = hasMore ? rows.slice(0, query.limit) : rows;
    const nextCursor = hasMore ? (items[items.length - 1]?.id ?? null) : null;
    return {
      items: await this.decorateWithCodes(items, { plan }),
      meta: { nextCursor, hasMore },
      canReadCost,
    };
  }

  /**
   * {@link withDayFactors} plus the rows' code values, for the responses that carry them (the list and
   * the codes write). **One plan's rows**: the assignments are read per plan, in one statement for the
   * whole page, and `codes` is left off every row when the plan has no live code type, so such a plan
   * answers byte for byte as before (p6-activity-codes SC-2). `codeSwimlaneLanes` is present only
   * under a code swimlane source (owner decision 2026-10-30, "current code only"): the plan's source
   * is passed in, or the lanes already read in the caller's own transaction.
   */
  async decorateWithCodes(
    rows: readonly Activity[],
    lanes: { plan: CodeLaneSource } | { codeLanes: Map<string, ActivityCodeLaneSummary[]> | null },
  ): Promise<DecoratedActivity[]> {
    const first = rows[0];
    if (first === undefined) return [];
    const scope = { organizationId: first.organizationId, planId: first.planId };
    const ids = rows.map((r) => r.id);
    // The lane read needs only the plan's source, which the caller has (the list loaded the plan) or
    // read in its own transaction (the codes write), so it runs beside the other reads.
    const typeId = 'plan' in lanes ? codeLaneTypeOf(lanes.plan) : null;
    const [decorated, codes, laneMap] = await Promise.all([
      this.withDayFactors(rows),
      loadActivityCodes(this.prisma, scope, ids),
      'codeLanes' in lanes
        ? Promise.resolve(lanes.codeLanes)
        : typeId === null
          ? Promise.resolve(null)
          : loadCurrentCodeLanes(this.prisma, scope, typeId, ids),
    ]);
    if (codes === null && laneMap === null) return decorated;
    return decorated.map((row) => ({
      ...row,
      ...(codes === null ? {} : { codes: codes.get(row.id) ?? [] }),
      ...(laneMap === null ? {} : { codeSwimlaneLanes: laneMap.get(row.id) ?? [] }),
    }));
  }

  async get(
    principal: Principal,
    orgSlug: string,
    activityId: string,
  ): Promise<{ activity: DecoratedActivity; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:read', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);

    const activity = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!activity) throw new NotFoundError('Activity not found.');
    // `codes` rides the single read too, so an undo replay's row check sees what the list shows.
    const plan = await this.loadActivePlan(activity.planId, organization.id);
    const [decorated] = await this.decorateWithCodes([activity], { plan });
    if (decorated === undefined) throw new NotFoundError('Activity not found.');
    return { activity: decorated, canReadCost };
  }

  async create(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: CreateActivityDto,
  ): Promise<{ activity: DecoratedActivity; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:create', organization.id);
    // A code is an activity write (it takes `activity:update`), so creating with codes needs both.
    if (dto.codes !== undefined && dto.codes.length > 0) {
      this.assertCan(principal, 'activity:update', organization.id);
    }
    const canReadCost = principal.can('cost:read', organization.id);
    // N26 (ADR-0043 / ADR-0035 §30): an external late finish may not precede an external early start
    // when BOTH are set. Boundary reject before the insert (mirrors the actual finish-before-start and
    // resume-before-suspend cross-field checks); the DB CHECK ck_activities_external_finish_after_start
    // is the backstop.
    this.assertExternalDatesOrdered(dto.externalEarlyStart ?? null, dto.externalLateFinish ?? null);
    const plan = await this.loadActivePlan(planId, organization.id);
    // Structural write — the caller must hold the plan edit-lock (ADR-0028), 423 otherwise.
    await this.editLock.assertHoldsPen(principal, plan.id, organization.id);

    const type = dto.type ?? 'TASK';
    // A milestone is a point in time: force its duration to 0 defensively, even
    // if the client sent nothing (the DTO's cross-field validator only rejects a
    // non-zero duration that is explicitly present).
    // The activity's own calendar (ADR-0037); null/omitted inherits the plan default.
    const calendarId = dto.calendarId ?? null;
    // The WBS parent (ADR-0038); null/omitted is top-level.
    const parentId = dto.parentId ?? null;
    // Hand-made swimlane (swimlanes spec §4.6); null/omitted is "No swimlane", which writes nothing.
    const swimlaneId = dto.swimlaneId ?? null;
    if (swimlaneId !== null) this.assertSwimlaneIdWritable(plan);
    const codes = dto.codes ?? [];
    this.activityCodes.assertDistinctTypes(codes);

    try {
      const activity = await this.prisma.$transaction(async (tx) => {
        // The plan lock is the transaction's first statement on EVERY create (#520/#550): a plan delete
        // holds it across its sweep, and this insert's FK `KEY SHARE` on the plan row does not conflict
        // with the cascade's `NO KEY UPDATE`, so without it a row could commit live under a plan whose
        // sweep had already read. It also serialises the WBS parent-tree read-then-write per plan
        // (ADR-0038 invariant (a)). Taken before the calendar guard's own lock to keep this service's
        // acquisition order plan → calendar.
        await acquirePlanWriteLock(tx, plan.id);
        // The pre-transaction read may predate a delete that held the lock; re-read now that it is ours.
        // A plain read, not `FOR SHARE`, which would conflict with `markScheduleInputsChanged`'s later
        // `FOR NO KEY UPDATE` on the same row.
        const lockedPlan = await this.plans.findActiveByIdInOrg(plan.id, organization.id, tx);
        if (!lockedPlan) {
          throw new NotFoundError('Plan not found.');
        }
        // The pre-transaction refusal ran on a read a source switch may have overtaken; the switch
        // takes this lock too, so this one is final.
        if (swimlaneId !== null) this.assertSwimlaneIdWritable(lockedPlan);
        // Validate a specific calendar through THE shared scope guard before the insert
        // (ADR-0037 + ADR-0053 §2): active + in-org (404 otherwise) AND usable by this
        // activity's PROJECT — an ORG calendar anywhere, a PROJECT calendar only inside its
        // owning project (422 CALENDAR_WRONG_SCOPE). `plan.projectId` is already in hand from
        // `loadActivePlan`, so the tier check costs NO extra query.
        if (calendarId !== null) {
          await assertCalendarUsableBy(tx, this.calendars, {
            calendarId,
            organizationId: organization.id,
            projectId: plan.projectId,
            // A brand-new activity holds no calendar yet, so ANY archived calendar is a new
            // binding here and is refused (ADR-0053 §4).
            currentCalendarId: null,
          });
        }
        // Validate the WBS parent is a same-plan summary (no cycle possible on a brand-new activity).
        if (parentId !== null)
          await this.assertValidParent(tx, parentId, organization.id, plan.id, null);
        // The swimlane is locked before the row that names it exists (schema-design §5): a new row has
        // no activity lock to order after, and the share lock is what stops a concurrent delete of the
        // swimlane committing between this check and the insert.
        if (swimlaneId !== null) {
          await this.lockSwimlanesForAssignment(tx, organization.id, plan.id, [swimlaneId]);
        }
        // Minutes are the storage and engine unit (ADR-0036); days are a convenience over them, and
        // the conversion is the effective calendar's standard working day (ADR-0068) — NOT a
        // constant 1440, which on an 08:00–17:00 calendar would make "1 day" span 2.67 working
        // days. Resolved HERE, after the calendar guard, because the guard is what proves this
        // calendar is usable and takes the lock that serialises it against a delete. The DTO has
        // already refused a payload carrying both spellings, so this is one or none.
        const durationMinutes = MILESTONE_TYPES.includes(type)
          ? 0
          : (dto.durationMinutes ??
            daysToMinutes(
              dto.durationDays ?? 1,
              await resolveDayFactorMinutes(
                this.calendars,
                { activityCalendarId: calendarId, planCalendarId: plan.calendarId },
                tx,
              ),
            ));
        const created = await this.activities.create(
          {
            // Copy the organisation id from the parent plan, never from input.
            organizationId: plan.organizationId,
            planId: plan.id,
            name: dto.name,
            code: dto.code ?? null,
            description: dto.description ?? null,
            type,
            durationMinutes,
            // P6 duration type (ADR-0040); omit to take the Prisma default (FIXED_DURATION_AND_UNITS_TIME).
            // A brand-new activity has no assignments yet, so nothing to recompute at create.
            ...(dto.durationType ? { durationType: dto.durationType } : {}),
            calendarId,
            ...(parentId !== null ? { parentId } : {}),
            ...(swimlaneId !== null ? { swimlaneId } : {}),
            ...(dto.constraintType ? { constraintType: dto.constraintType } : {}),
            ...(dto.constraintDate
              ? { constraintDate: parseCalendarDate(dto.constraintDate) }
              : {}),
            // Secondary constraint (ADR-0035 §10) — drives the backward pass; paired like the primary.
            ...(dto.secondaryConstraintType
              ? { secondaryConstraintType: dto.secondaryConstraintType }
              : {}),
            ...(dto.secondaryConstraintDate
              ? { secondaryConstraintDate: parseCalendarDate(dto.secondaryConstraintDate) }
              : {}),
            // External / inter-project bounds (ADR-0043 / ADR-0035 §30): imported absolute commitments
            // stored via the same calendar-day parse as constraintDate; either/both/neither may be set.
            ...(dto.externalEarlyStart
              ? { externalEarlyStart: parseCalendarDate(dto.externalEarlyStart) }
              : {}),
            ...(dto.externalLateFinish
              ? { externalLateFinish: parseCalendarDate(dto.externalLateFinish) }
              : {}),
            // Expected-finish target (ADR-0035 §9); honoured only when the plan option is on.
            ...(dto.expectedFinish
              ? { expectedFinish: parseCalendarDate(dto.expectedFinish) }
              : {}),
            ...(dto.laneIndex !== undefined ? { laneIndex: dto.laneIndex } : {}),
            // As-Late-As-Possible (ADR-0035 §11): a display-only placement preference.
            ...(dto.scheduleAsLateAsPossible !== undefined
              ? { scheduleAsLateAsPossible: dto.scheduleAsLateAsPossible }
              : {}),
            // Visual-Planning placement input (ADR-0033): feeds only the effective-Visual pass.
            ...(dto.visualStart ? { visualStart: parseCalendarDate(dto.visualStart) } : {}),
            // Resource-levelling tie-break (ADR-0041 §1); omit to leave NULL (unset). Client-settable;
            // the engine-owned leveled_* overlay is never set from input (dark until L2).
            ...(dto.levelingPriority !== undefined
              ? { levelingPriority: dto.levelingPriority }
              : {}),
            // Earned-Value inputs (EV1, ADR-0042): passthrough only, no derivation. Omit to take the
            // parity defaults (percentCompleteType DURATION; the money/physical columns NULL). Dark
            // until the EV read (EV2b); none feed the CPM engine.
            ...(dto.percentCompleteType ? { percentCompleteType: dto.percentCompleteType } : {}),
            ...(dto.physicalPercentComplete !== undefined
              ? { physicalPercentComplete: dto.physicalPercentComplete }
              : {}),
            ...(dto.budgetedExpense !== undefined ? { budgetedExpense: dto.budgetedExpense } : {}),
            ...(dto.actualExpense !== undefined ? { actualExpense: dto.actualExpense } : {}),
            // Cost accrual (M7 rung 5, ADR-0044 §32): passthrough only; omit to take the DB default
            // (UNIFORM = the byte-identical linear PV path). Governs the EV read's PV time-phasing,
            // never a CPM date.
            ...(dto.accrualType ? { accrualType: dto.accrualType } : {}),
            createdBy: principal.userId,
            updatedBy: principal.userId,
          },
          tx,
        );
        // Codes after the insert and before the stamp, so the plan row's `FOR NO KEY UPDATE` stays as
        // short as it was (m4-record §2). Nothing is issued for a create without codes.
        await this.activityCodes.assignOnCreate(tx, organization.id, plan.id, created.id, codes);
        // A new activity is a new node in the network: always a scheduling-input change.
        await markScheduleInputsChanged(tx, organization.id, [plan.id]);
        return created;
      });
      this.logger.info(
        {
          organizationId: organization.id,
          planId: plan.id,
          activityId: activity.id,
          userId: principal.userId,
        },
        'activity created',
      );
      // With `codes`, so a client placing a bar in a code swimlane reads it back in its band; a create
      // that sent none answers as before.
      const [decorated] =
        codes.length > 0
          ? await this.decorateWithCodes([activity], { plan })
          : [await this.withDayFactor(activity)];
      return { activity: decorated, canReadCost };
    } catch (error) {
      throw this.mapWriteError(error);
    }
  }

  async update(
    principal: Principal,
    orgSlug: string,
    activityId: string,
    dto: UpdateActivityDto,
  ): Promise<{ activity: DecoratedActivity; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);

    const existing = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!existing) throw new NotFoundError('Activity not found.');
    await this.editLock.assertHoldsPen(principal, existing.planId, organization.id);

    // A constraint's type and date move together. The DTO's cross-field validator
    // can't see this when a client OMITS one side and sends the other as `null`
    // (an absent/empty property skips its own validators), so enforce it here on
    // KEY PRESENCE — otherwise a `PATCH { constraintType: null }` would clear the
    // type but leave a dangling date (or vice-versa), an invalid persisted state.
    if ((dto.constraintType !== undefined) !== (dto.constraintDate !== undefined)) {
      throw new ValidationError('constraintType and constraintDate must be updated together.', {
        reason: 'CONSTRAINT_PAIR_REQUIRED',
      });
    }
    // Same key-presence rule for the secondary pair (ADR-0035 §10).
    if (
      (dto.secondaryConstraintType !== undefined) !==
      (dto.secondaryConstraintDate !== undefined)
    ) {
      throw new ValidationError(
        'secondaryConstraintType and secondaryConstraintDate must be updated together.',
        { reason: 'CONSTRAINT_PAIR_REQUIRED' },
      );
    }

    // A type change across the finish-milestone date convention keeps a zero-duration activity's
    // instant (ADR-0162 decision 3): each stored date the request did NOT send is re-expressed one
    // calendar day. Computed here, before the N26 check below, so that check validates the values that
    // will actually be persisted rather than the pre-rewrite pair (spec S1 / E26).
    const reexpressed = reexpressZeroDurationDates(existing, dto);

    const patch: ActivityPatch = {};
    for (const [field, value] of Object.entries(reexpressed)) {
      patch[field as ReexpressedDateField] = parseCalendarDate(value);
    }
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.code !== undefined) patch.code = dto.code === '' ? null : dto.code;
    if (dto.description !== undefined) {
      patch.description = dto.description === '' ? null : dto.description;
    }
    if (dto.type !== undefined) patch.type = dto.type;
    if (dto.durationType !== undefined) patch.durationType = dto.durationType;
    // Mutually exclusive at the DTO, so at most one of these fires. `durationMinutes` is the way to
    // edit a sub-day activity without rounding it to whole days (TECH_DEBT #78). The day-denominated
    // spelling needs the effective calendar's working day (ADR-0068) and so is converted INSIDE the
    // transaction below, once the calendar this write leaves the activity on is settled.
    if (dto.durationMinutes !== undefined) patch.durationMinutes = dto.durationMinutes;
    if (dto.constraintType !== undefined) patch.constraintType = dto.constraintType;
    if (dto.constraintDate !== undefined) {
      patch.constraintDate =
        dto.constraintDate === null ? null : parseCalendarDate(dto.constraintDate);
    }
    if (dto.secondaryConstraintType !== undefined) {
      patch.secondaryConstraintType = dto.secondaryConstraintType;
    }
    if (dto.secondaryConstraintDate !== undefined) {
      patch.secondaryConstraintDate =
        dto.secondaryConstraintDate === null
          ? null
          : parseCalendarDate(dto.secondaryConstraintDate);
    }
    if (dto.laneIndex !== undefined) patch.laneIndex = dto.laneIndex;
    if (dto.scheduleAsLateAsPossible !== undefined) {
      patch.scheduleAsLateAsPossible = dto.scheduleAsLateAsPossible;
    }
    // External / inter-project bounds (ADR-0043 / ADR-0035 §30): planner-owned definition inputs; a
    // date sets the bound, null clears it. Enforce N26 on the RESOLVED effective pair (a provided value
    // overrides the stored one, null clears, omitted keeps) so a PATCH of one side is still validated
    // against the other's persisted value — mirrors how updateProgress resolves before its N06 check.
    // An omitted side resolves to its RE-EXPRESSED value when a type change moved it (ADR-0162), so
    // the pair checked is the pair persisted. The constraint pairs have no value-ordering check at the
    // API (only the key-presence pairing above), so N26 is the only check this needs to precede.
    const effectiveExternalEarlyStart =
      dto.externalEarlyStart !== undefined
        ? dto.externalEarlyStart
        : (reexpressed.externalEarlyStart ??
          (existing.externalEarlyStart ? formatCalendarDate(existing.externalEarlyStart) : null));
    const effectiveExternalLateFinish =
      dto.externalLateFinish !== undefined
        ? dto.externalLateFinish
        : (reexpressed.externalLateFinish ??
          (existing.externalLateFinish ? formatCalendarDate(existing.externalLateFinish) : null));
    this.assertExternalDatesOrdered(effectiveExternalEarlyStart, effectiveExternalLateFinish);
    if (dto.externalEarlyStart !== undefined) {
      patch.externalEarlyStart =
        dto.externalEarlyStart === null ? null : parseCalendarDate(dto.externalEarlyStart);
    }
    if (dto.externalLateFinish !== undefined) {
      patch.externalLateFinish =
        dto.externalLateFinish === null ? null : parseCalendarDate(dto.externalLateFinish);
    }
    if (dto.expectedFinish !== undefined) {
      patch.expectedFinish =
        dto.expectedFinish === null ? null : parseCalendarDate(dto.expectedFinish);
    }
    // Visual-Planning placement (ADR-0033): a date hand-places the bar; null clears it (revert to
    // computed). Planner-owned definition input — feeds only the effective-Visual pass, never the
    // pure-network pass, and never travels the progress path (it's absent from the progress DTO).
    if (dto.visualStart !== undefined) {
      patch.visualStart = dto.visualStart === null ? null : parseCalendarDate(dto.visualStart);
    }
    // Resource-levelling tie-break (ADR-0041 §1): client-settable; null clears to unset. The
    // engine-owned leveled_* overlay is never patched here (dark until L2).
    if (dto.levelingPriority !== undefined) patch.levelingPriority = dto.levelingPriority;
    // Earned-Value inputs (EV1, ADR-0042): passthrough only; percentCompleteType is never a CPM date,
    // the physical/money columns clear on an explicit null. No derivation here (that is EV2b).
    if (dto.percentCompleteType !== undefined) patch.percentCompleteType = dto.percentCompleteType;
    if (dto.physicalPercentComplete !== undefined) {
      patch.physicalPercentComplete = dto.physicalPercentComplete;
    }
    if (dto.budgetedExpense !== undefined) patch.budgetedExpense = dto.budgetedExpense;
    if (dto.actualExpense !== undefined) patch.actualExpense = dto.actualExpense;
    // Cost accrual (M7 rung 5, ADR-0044 §32): passthrough only; governs the EV read's PV time-phasing,
    // never a CPM date. No derivation here (that is the read-model's job).
    if (dto.accrualType !== undefined) patch.accrualType = dto.accrualType;
    // The activity's own calendar (ADR-0037): null clears to inherit the plan default; a specific
    // id is validated in-org under the calendar lock inside the transaction below (T4).
    const calendarId = dto.calendarId;
    if (calendarId === null) patch.calendarId = null;
    // The WBS parent (ADR-0038): null clears to top-level; a specific id is validated (same-plan
    // summary, no cycle) inside the transaction below.
    const parentId = dto.parentId;
    if (parentId === null) patch.parentId = null;
    // Hand-made swimlane membership (swimlanes spec §4.6): null clears to "No swimlane"; a specific id
    // is proven active and in this plan under `FOR SHARE` inside the transaction below. A value the
    // activity already holds is not a write, so it is neither refused in WBS mode nor stored again.
    const swimlaneId = dto.swimlaneId;
    if (swimlaneId !== undefined && swimlaneId !== existing.swimlaneId) {
      patch.swimlaneId = swimlaneId;
    }

    // Keep the milestone invariant when the type changes to (or already is) a
    // milestone: a milestone always has duration 0, regardless of what was sent.
    const effectiveType = patch.type ?? existing.type;
    if (MILESTONE_TYPES.includes(effectiveType)) patch.durationMinutes = 0;

    // A type change into or out of WBS_SUMMARY is a structural WBS-tree write too (ADR-0038,
    // `docs/TECH_DEBT.md` #396): it was previously unguarded, so `PATCH {type: 'TASK'}` on a summary
    // with a child was accepted, leaving a non-summary whose child still names it as parent. Computed
    // here (rather than inline below) so both branches read the same intent whether or not the lock
    // ends up taken for some other reason too.
    const changingOutOfSummary = existing.type === 'WBS_SUMMARY' && effectiveType !== 'WBS_SUMMARY';
    const changingIntoSummary = existing.type !== 'WBS_SUMMARY' && effectiveType === 'WBS_SUMMARY';

    try {
      await this.prisma.$transaction(async (tx) => {
        // Re-parenting: serialise the parent-tree read-then-write per plan (ADR-0038 invariant (a))
        // — see `assertValidParent`. Taken on that branch, or when this write itself changes the
        // activity's WBS_SUMMARY status (below): both are read-then-write against state a concurrent
        // re-parent or dependency create could otherwise move, under the SAME namespace those take
        // (`acquirePlanWriteLock`/`DependencyRepository.lockPlanForWrite` share one key). An ordinary
        // edit — no `parentId` in the DTO and no type change into/out of WBS_SUMMARY — must not pay
        // for a plan-wide lock. Taken FIRST, before the calendar guard's lock (order: plan → calendar).
        if (
          (parentId !== undefined && parentId !== null) ||
          changingOutOfSummary ||
          changingIntoSummary
        ) {
          await acquirePlanWriteLock(tx, existing.planId);
        }
        // Converting AWAY from WBS_SUMMARY while it still parents an active child would leave that
        // child's `parentId` pointing at a non-summary — "only a WBS_SUMMARY may be a parent"
        // (ADR-0038), the identical rule `assertValidParent` enforces from the CHILD's side (below),
        // read here from the PARENT's. Reuses its `PARENT_NOT_SUMMARY` reason rather than minting a
        // new one — the invariant violated is the same, only which end moved differs.
        if (changingOutOfSummary) {
          const childCount = await tx.activity.count({
            where: { organizationId: organization.id, parentId: activityId, deletedAt: null },
          });
          if (childCount > 0) {
            throw new ValidationError(
              `This activity has ${childCount} child ${childCount === 1 ? 'activity' : 'activities'}; move or remove ${childCount === 1 ? 'it' : 'them'} first.`,
              { reason: 'PARENT_NOT_SUMMARY' },
            );
          }
        }
        // Converting INTO WBS_SUMMARY while it still names an active dependency would leave a summary
        // carrying logic — the same 422 `DependenciesService.create()` throws when a NEW link targets
        // a summary endpoint (ADR-0035 §24 / ADR-0038). Reuses its `SUMMARY_HAS_NO_LOGIC` reason: the
        // create-time guard reads the endpoint's type before the write; this reads it after, from the
        // opposite direction (the activity already has the links, the write proposes the type).
        if (changingIntoSummary) {
          const linkCount = await tx.activityDependency.count({
            where: {
              organizationId: organization.id,
              deletedAt: null,
              OR: [{ predecessorId: activityId }, { successorId: activityId }],
            },
          });
          if (linkCount > 0) {
            throw new ValidationError(
              `A WBS summary carries no logic; this activity has ${linkCount} ${linkCount === 1 ? 'dependency' : 'dependencies'} — remove ${linkCount === 1 ? 'it' : 'them'} first.`,
              { reason: 'SUMMARY_HAS_NO_LOGIC' },
            );
          }
        }
        // Assigning a specific calendar: THE shared scope guard (ADR-0053 §2) validates active
        // + in-org (404) under the calendar advisory lock — serialised with the delete-in-use
        // guard, so no TOCTOU dangling reference — AND that the tier allows it here (422
        // CALENDAR_WRONG_SCOPE). Unlike create, the update path does not already hold the plan
        // (only its id), so the owning project is resolved LAZILY inside this branch: one extra
        // indexed read on the rare calendar-assigning PATCH, and none at all on every other
        // activity update.
        if (calendarId !== undefined && calendarId !== null) {
          const plan = await this.loadActivePlan(existing.planId, organization.id);
          await assertCalendarUsableBy(tx, this.calendars, {
            calendarId,
            organizationId: organization.id,
            projectId: plan.projectId,
            // The activity's CURRENT calendar: an edit that re-submits it is not a new binding,
            // so an activity already on an archived calendar stays editable (ADR-0053 §4).
            currentCalendarId: existing.calendarId,
          });
          patch.calendarId = calendarId;
        }
        // Re-parenting to a specific summary: validate same-plan + no cycle inside the write tx.
        if (parentId !== undefined && parentId !== null) {
          await this.assertValidParent(tx, parentId, organization.id, existing.planId, activityId);
          patch.parentId = parentId;
        }
        // A day-denominated duration converts on the calendar this write LEAVES the activity on
        // (ADR-0068 §4) — `patch.calendarId` when the same PATCH rebinds it, otherwise the stored
        // one, otherwise the plan's. Resolved here rather than above so a PATCH that changes the
        // calendar and the duration together cannot convert against the old week. The plan is read
        // only when the activity inherits and the duration is actually being edited.
        // Never for a milestone: `patch.durationMinutes` was forced to 0 above, and a milestone is a
        // point in time whatever the payload said. Converting here would undo that.
        if (dto.durationDays !== undefined && !MILESTONE_TYPES.includes(effectiveType)) {
          const activityCalendarId = patch.calendarId ?? existing.calendarId;
          const planCalendarId =
            activityCalendarId !== null
              ? null
              : (await this.loadActivePlan(existing.planId, organization.id)).calendarId;
          // The SCHEDULING rule, not the activity's own (`docs/TECH_DEBT.md` #86): a duration
          // measures the work, and a RESOURCE_DEPENDENT activity does that work on its driving
          // resource's calendar. Read inside the write transaction so the factor the planner's
          // number is converted with is the one this write sees.
          patch.durationMinutes = daysToMinutes(
            dto.durationDays,
            await resolveSchedulingDayFactorMinutes(
              this.calendars,
              {
                type: effectiveType,
                drivingCalendarId:
                  effectiveType === 'RESOURCE_DEPENDENT'
                    ? ((
                        await loadDrivingCalendarMap(tx, organization.id, existing.planId, true)
                      ).get(activityId) ?? null)
                    : null,
                activityCalendarId,
                planCalendarId,
              },
              tx,
            ),
          );
        }
        // Filing the activity in a swimlane: the activity row first, then the swimlane `FOR SHARE`
        // (schema-design §5's total order), so a swimlane deleted a moment ago cannot be assigned.
        if (patch.swimlaneId !== undefined) {
          await lockActivityRowsInIdOrder(tx, organization.id, existing.planId, [activityId]);
          // The source is re-read under a share lock, so a switch to WBS that landed after the read
          // above cannot let this membership write through.
          this.assertSwimlaneIdWritable(
            await this.lockPlanSwimlaneSource(tx, organization.id, existing.planId),
          );
          if (patch.swimlaneId !== null) {
            await this.lockSwimlanesForAssignment(tx, organization.id, existing.planId, [
              patch.swimlaneId,
            ]);
          }
        }
        // The before-values the history diffs, read INSIDE this transaction at the version the gated
        // update below requires — `existing` was read before it opened, and the diff must describe the
        // row this write actually replaced (ADR-0174 D4). A row that moved, or went, since is the
        // 409 the update raises; the read decides nothing by itself.
        const before = await tx.activity.findFirst({
          where: { id: activityId, organizationId: organization.id, deletedAt: null },
        });
        // The version-gated update hands back the row it wrote, which is the history's "after": no
        // second read. The driving-assignment recompute below never writes the activity row.
        const after = await this.activities.updateIfVersionMatches(
          activityId,
          dto.version,
          patch,
          principal.userId,
          tx,
        );
        if (!after || !before) {
          throw new ConflictError('This activity was changed elsewhere. Refresh and try again.');
        }
        // Duration-type recompute (ADR-0040 §3, editedField = DURATION): a duration edit holds the
        // (new) duration and recomputes the DEPENDENT — never DURATION itself — on the activity's
        // DRIVING assignment. Runs in THIS transaction, optimistic-locking the assignment row too, so
        // a stale version on either row rolls the whole write back (409).
        const recomputed = await this.recomputeDrivingAssignmentOnDurationEdit(
          tx,
          activityId,
          dto.durationDays !== undefined || dto.durationMinutes !== undefined,
          patch.durationMinutes,
          patch.durationType ?? existing.durationType,
          principal.userId,
        );
        // Recorded last, and in this transaction: a rolled-back write leaves no entry, and an entry
        // that cannot be written fails the write rather than leaving a gap nobody can see.
        await this.history.record(tx, {
          actorUserId: principal.userId,
          scope: 'DEFINITION',
          writes: [
            {
              activityId,
              planId: existing.planId,
              changes: combineChanges(
                this.history.activityFieldChanges(before, after),
                // The triad rewrote the driving assignment's units in the same write: one change, two
                // effects, one entry (data-model §9 item 15).
                recomputed ? this.history.assignmentChanges([recomputed]) : noChanges(),
              ),
            },
          ],
        });
        // Last, after every child write: only a value the engine reads counts, so a lane move or a
        // rename leaves the plan reading as calculated. The triad's rewrite of the driving
        // assignment is an input change when it moved the units or the rate.
        if (
          changedInputs(ACTIVITY_FIELD_CLASS, before, patch) ||
          (recomputed !== null &&
            changedInputs(ASSIGNMENT_FIELD_CLASS, recomputed.before, {
              budgetedUnits: recomputed.after.budgetedUnits.toNumber(),
              unitsPerHour: recomputed.after.unitsPerHour?.toNumber() ?? null,
            }))
        ) {
          await markScheduleInputsChanged(tx, organization.id, [existing.planId]);
        }
      });
    } catch (error) {
      throw this.mapWriteError(error);
    }

    const updated = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!updated) throw new NotFoundError('Activity not found.');
    return { activity: await this.withDayFactor(updated), canReadCost };
  }

  /**
   * The duration-type triad recompute for the ACTIVITY write path (M7 rung 4, ADR-0040 §3;
   * `editedField = DURATION`). A duration edit **holds** the new duration and recomputes the
   * dependent — which, under every duration type, is Units or Units/Time on the **driving**
   * assignment, never the duration itself (the truth table). So this reads the single driving
   * assignment and, when it carries a rate, persists the recomputed `budgetedUnits`/`unitsPerHour`
   * on it, inside the caller's transaction and optimistic-locked, so a stale assignment version
   * aborts the whole activity write (409).
   *
   * Inert (a plain duration write, byte-parity — ADR-0040 (e)) when: this is not a duration edit
   * (`durationDays` absent); the effective duration is 0 (a milestone / zero-duration activity —
   * its triad is inert); there is no driving assignment; or that assignment has no `unitsPerHour`.
   * The driving assignment is fetched in ONE indexed query via the ADR-0039 `(activity_id) WHERE
   * is_driving` partial-unique — no N+1.
   */
  private async recomputeDrivingAssignmentOnDurationEdit(
    tx: Prisma.TransactionClient,
    activityId: string,
    isDurationEdit: boolean,
    effectiveDurationMinutes: number | undefined,
    durationType: DurationType,
    userId: string,
  ): Promise<{ before: ResourceAssignment; after: ResourceAssignment } | null> {
    // Only a duration edit drives this; a milestone / zero-duration activity's triad is inert.
    // Takes a boolean rather than `durationDays` because a duration can now arrive in EITHER unit
    // (TECH_DEBT #78) — keying off the day field would have made a minutes-only edit skip the
    // recompute silently, leaving Units = Duration × Units/Time false with nothing saying so.
    if (!isDurationEdit) return null;
    if (effectiveDurationMinutes === undefined || effectiveDurationMinutes <= 0) return null;

    const driving = await tx.resourceAssignment.findFirst({
      where: { activityId, isDriving: true, deletedAt: null },
    });
    // No driving assignment, or a driving assignment with no rate ⇒ triad inert ⇒ byte-parity.
    if (!driving || driving.unitsPerHour === null) return null;

    const resolved = resolveTriad(durationType, 'DURATION', {
      durationMinutes: effectiveDurationMinutes,
      budgetedUnits: driving.budgetedUnits.toNumber(),
      unitsPerHour: driving.unitsPerHour.toNumber(),
    });
    // A DURATION edit never recomputes DURATION (the dependent is Units or Units/Time), so
    // resolveTriad is always `ok` here (the zero-rate divisor N20 is a units-driven-recompute
    // concern, unreachable on this path); guard defensively and never write on the impossible branch.
    if (!resolved.ok) return null;

    // Persist the resolved dependent on the driving assignment (the held field is unchanged).
    // Optimistic-locked on the assignment's own version: a stale row rolls the activity write back.
    const result = await tx.resourceAssignment.updateMany({
      where: { id: driving.id, version: driving.version, deletedAt: null },
      data: {
        budgetedUnits: resolved.budgetedUnits,
        unitsPerHour: resolved.unitsPerHour,
        updatedBy: userId,
        version: { increment: 1 },
      },
    });
    if (result.count === 0) {
      throw new ConflictError('The driving assignment changed elsewhere. Refresh and try again.');
    }
    // Returned for the history entry: the version gate above means `driving` is the row replaced.
    return {
      before: driving,
      after: await tx.resourceAssignment.findFirstOrThrow({
        where: { id: driving.id, deletedAt: null },
      }),
    };
  }

  /**
   * Batch lane-position write (TSLD M4): move one or more of a plan's activities to new lanes
   * in a single **all-or-nothing** transaction. Every id must be an active activity in this
   * plan+org (anti-IDOR) and still match its optimistic-lock `version`, or the whole batch is
   * rejected (409) and nothing moves — the semantics a lane drag / auto-pack needs. Layout only:
   * it sets `laneIndex` (a definition edit → `activity:update`, so `version` bumps as usual) and
   * triggers no CPM recalculation (x = time is engine-owned; y = lane is stored).
   *
   * A row may also carry `swimlane: { swimlaneId?, laneIndex }` — the activity's lane inside its
   * swimlane (swimlanes spec §4.4). The client names no basis: this derives it from the plan's source
   * and the activity's membership, and upserts one row per basis, so switching source and back finds
   * the old rows. The lock order is schema-design §5's: activity rows in id order, then the named
   * swimlanes `FOR SHARE`, then the `UPDATE`, then the lane rows. A client that places a swimlane's
   * unplaced members (materialise on write, §4.4) sends them in the same batch; this upserts what it
   * is given.
   */
  async updatePositions(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: UpdatePositionsDto,
  ): Promise<{ items: DecoratedActivity[]; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id); // 404 if the plan is foreign/deleted
    await this.editLock.assertHoldsPen(principal, planId, organization.id);

    const ids = dto.positions.map((p) => p.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError('Each activity may appear at most once in a positions batch.', {
        reason: 'DUPLICATE_POSITION_ID',
      });
    }

    const swimlaneRows = dto.positions.filter((p) => p.swimlane !== undefined);
    // Refused before any lock: both depend only on the plan's source, which the request cannot move.
    if (swimlaneRows.length > 0) {
      if (plan.swimlaneSource === 'NONE') {
        throw new ValidationError('This plan has no swimlanes to place a lane in.', {
          reason: SWIMLANE_SOURCE_REASON.IS_NONE,
        });
      }
      if (swimlaneRows.some((p) => p.swimlane?.swimlaneId !== undefined)) {
        this.assertSwimlaneIdWritable(plan);
      }
    }

    await this.prisma.$transaction(async (tx) => {
      let lanes: (LaneBasisKey & { activityId: string; laneIndex: number })[] = [];
      let codeLanes: CodeLaneWrite[] = [];
      let membershipBefore = new Map<string, string | null>();
      if (swimlaneRows.length > 0) {
        // Activity rows first, then the swimlanes (schema-design §5). The repository's own lock below
        // re-takes what is already held.
        await lockActivityRowsInIdOrder(tx, organization.id, planId, ids);
        // The pre-transaction refusals above ran on a read that a source switch may have overtaken;
        // this is the one the lanes are derived from.
        const locked = await this.lockPlanSwimlaneSource(tx, organization.id, planId);
        if (locked.swimlaneSource === 'NONE') {
          throw new ValidationError('This plan has no swimlanes to place a lane in.', {
            reason: SWIMLANE_SOURCE_REASON.IS_NONE,
          });
        }
        if (swimlaneRows.some((p) => p.swimlane?.swimlaneId !== undefined)) {
          this.assertSwimlaneIdWritable(locked);
        }
        const current = await tx.activity.findMany({
          where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
          select: { id: true, swimlaneId: true },
        });
        membershipBefore = new Map(current.map((a) => [a.id, a.swimlaneId]));
        if (ids.some((id) => !membershipBefore.has(id))) {
          throw new NotFoundError('Activity not found in this plan.');
        }
        // A kept membership that names a deleted swimlane is shown under "No swimlane" (swimlanes
        // spec US-2) and keeps its `swimlane_id` so a restore returns it; its lane belongs to that
        // basis, so the swimlane is left out of the lock below rather than failing the batch. This read
        // is advisory: a named swimlane is still locked, and that lock is what refuses a write.
        const keptIds = [
          ...new Set(
            swimlaneRows.flatMap((p) => {
              const kept = p.swimlane?.swimlaneId === undefined ? membershipBefore.get(p.id) : null;
              return kept ? [kept] : [];
            }),
          ),
        ];
        const activeKept = await this.swimlanes.findActiveIds(organization.id, planId, keptIds, tx);
        // Read without a lock: a summary reparented concurrently yields a lane written against a basis
        // that changes a moment later, which the projection reads as a mismatch (schema-design §5).
        const wbsNodes: ReadonlyMap<string, WbsNode> =
          locked.swimlaneSource === 'WBS'
            ? new Map(
                (await this.activities.findPlanWbsTree(organization.id, planId, tx)).map((n) => [
                  n.id,
                  n,
                ]),
              )
            : new Map();
        if (locked.swimlaneSource === 'ACTIVITY_CODE') {
          // Under a code source the basis is (T, the activity's live value of T), stored in
          // `code_swimlane_lanes` and nowhere else. Assignments are stable here: every assignment
          // write holds the activity row locks taken above. The liveness read is advisory, like the
          // kept-swimlane read below: a value deleted a moment later leaves a lane the diagram no
          // longer draws, which the stale-row rule absorbs. T is a live type: the source type cannot
          // be deleted (CODE_TYPE_IS_SWIMLANE_SOURCE).
          const typeId = locked.swimlaneCodeTypeId;
          if (typeId === null) {
            throw new ValidationError('This plan has no code to place a lane against.', {
              reason: SWIMLANE_SOURCE_REASON.IS_NONE,
            });
          }
          const assigned = await tx.codeValueAssignment.findMany({
            where: {
              planId,
              codeTypeId: typeId,
              activityId: { in: swimlaneRows.map((p) => p.id) },
            },
            select: { activityId: true, codeValueId: true },
          });
          const valueOf = new Map(assigned.map((a) => [a.activityId, a.codeValueId]));
          const live = await tx.codeValue.findMany({
            where: {
              organizationId: organization.id,
              codeTypeId: typeId,
              id: { in: [...new Set(valueOf.values())] },
              deletedAt: null,
            },
            select: { id: true },
          });
          const liveIds = new Set(live.map((v) => v.id));
          codeLanes = swimlaneRows.map((p) => ({
            activityId: p.id,
            laneIndex: p.swimlane!.laneIndex,
            ...deriveCodeLaneBasis(typeId, valueOf.get(p.id) ?? null, liveIds),
          }));
        } else {
          lanes = swimlaneRows.map((p) => {
            const lane = p.swimlane!;
            // The swimlane the activity is in once this write lands: the one named, `null` for none,
            // else its own (which is none when that swimlane has been deleted).
            const kept = membershipBefore.get(p.id) ?? null;
            const effective =
              lane.swimlaneId !== undefined
                ? lane.swimlaneId
                : kept !== null && activeKept.has(kept)
                  ? kept
                  : null;
            return {
              activityId: p.id,
              laneIndex: lane.laneIndex,
              ...deriveLaneBasis(locked, p.id, effective, wbsNodes),
            };
          });
          await this.lockSwimlanesForAssignment(
            tx,
            organization.id,
            planId,
            lanes.flatMap((l) => (l.swimlaneId === null ? [] : [l.swimlaneId])),
          );
        }
      }

      // One set-based UPDATE keyed by id+version and re-asserting plan/org/active scope: a stale
      // or cross-plan/tenant id simply doesn't match and isn't written. All-or-nothing is the
      // count check below — a shortfall rolls the whole (possibly partial) UPDATE back.
      const updated = await this.activities.updateLanePositions(
        organization.id,
        planId,
        dto.positions.map((p) => ({
          id: p.id,
          version: p.version,
          ...(p.laneIndex !== undefined ? { laneIndex: p.laneIndex } : {}),
          ...(p.swimlane?.swimlaneId !== undefined ? { swimlaneId: p.swimlane.swimlaneId } : {}),
        })),
        principal.userId,
        tx,
      );
      if (updated !== dto.positions.length) {
        // Only on the cold failure path do we spend a query to say WHY: an id not in this
        // plan (foreign/cross-plan/deleted → 404) vs a present-but-stale version (→ 409).
        const inPlan = new Set(
          (
            await tx.activity.findMany({
              where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
              select: { id: true },
            })
          ).map((a) => a.id),
        );
        if (ids.some((id) => !inPlan.has(id))) {
          throw new NotFoundError('Activity not found in this plan.');
        }
        throw new ConflictError(
          'This plan changed since you opened it — no lanes were moved. Refresh and try again.',
        );
      }

      if (lanes.length > 0) {
        await this.activities.upsertSwimlaneLanes(organization.id, planId, lanes, tx);
      }
      await this.codeLaneRepo.upsertMany(organization.id, planId, codeLanes, tx);

      // Only a move into another swimlane is a decision worth an entry; a lane written inside the
      // swimlane the activity is already in changes no recorded value, so it makes none, exactly as a
      // swimlane-free lane never has (CQ-4). Recorded last, in this transaction.
      const moved = swimlaneRows.filter(
        (p) =>
          p.swimlane?.swimlaneId !== undefined &&
          p.swimlane.swimlaneId !== (membershipBefore.get(p.id) ?? null),
      );
      if (moved.length > 0) {
        await this.history.record(tx, {
          actorUserId: principal.userId,
          scope: 'PLACEMENT',
          batch: {},
          writes: this.history.swimlaneWrites(
            planId,
            moved.map((p) => ({
              id: p.id,
              before: membershipBefore.get(p.id) ?? null,
              after: p.swimlane?.swimlaneId ?? null,
            })),
          ),
        });
      }
    });

    this.logger.info(
      { organizationId: organization.id, planId, userId: principal.userId, count: ids.length },
      'activity lanes repositioned',
    );

    // Return the moved rows with their fresh versions so the client can reconcile optimistic state.
    const items = await this.prisma.activity.findMany({
      where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
    });
    return { items: await this.withDayFactors(items), canReadCost };
  }

  /**
   * Batch **placement** write: move one or more of a plan's activities in time — and optionally in
   * lane — in a single **all-or-nothing** transaction. The third member of the complete-row batch
   * family, after {@link ActivitiesService.updatePositions} (lane only) and
   * {@link ActivitiesService.updateParents} (WBS membership), and built to the same shape.
   *
   * Every id must be an active activity in this plan+org (anti-IDOR) and still match its
   * optimistic-lock `version`, or the whole batch is rejected and **nothing moves**. That is the
   * point rather than a nicety: a partially-applied time shift is not a failed edit, it is a
   * plausible-looking fragnet with wrong logic — a schedule a planner would read as deliberate.
   *
   * **Structural**, like the parents batch: constraints and `visualStart` feed the CPM engine, so a
   * committed batch leaves the plan's computed dates stale until the next recalculation. It writes
   * placement fields only — a bulk move cannot reach a definition field, which the repository
   * signature enforces rather than this comment.
   *
   * A `WBS_SUMMARY` is refused (422): a summary's dates are an engine rollup of its children, so
   * there is nothing on it to place and no honest answer to what placing one would mean.
   */
  async updatePlacements(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: UpdatePlacementsDto,
  ): Promise<{ items: DecoratedActivity[]; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);
    await this.loadActivePlan(planId, organization.id); // 404 if the plan is foreign/deleted
    await this.editLock.assertHoldsPen(principal, planId, organization.id);

    const ids = dto.placements.map((p) => p.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError('Each activity may appear at most once in a placements batch.', {
        reason: 'DUPLICATE_PLACEMENT_ID',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      // Read the batch's rows once — the summary refusal and the 404-vs-409 distinction below are
      // both answered from it, and it is bounded by the batch, not by the plan.
      const existing = await tx.activity.findMany({
        where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
        // The placement columns ride on the read this route already makes, so the history's
        // before-values cost no statement (ADR-0174 D4: inside this transaction, at the versions the
        // write below requires — a row that moved since is its 409).
        select: {
          id: true,
          type: true,
          constraintType: true,
          constraintDate: true,
          visualStart: true,
          laneIndex: true,
        },
      });
      const byId = new Map(existing.map((a) => [a.id, a]));
      // 404 BEFORE the type check, so a caller naming a foreign id is told it is not here rather
      // than what type it is — the no-existence-oracle rule the rest of the module follows.
      if (ids.some((id) => !byId.has(id))) {
        throw new NotFoundError('Activity not found in this plan.');
      }
      if (existing.some((a) => a.type === 'WBS_SUMMARY')) {
        throw new ValidationError(
          'A WBS summary cannot be placed: its dates roll up from its children.',
          {
            reason: 'SUMMARY_NOT_BULK_ELIGIBLE',
          },
        );
      }

      // One set-based UPDATE keyed by id+version and re-asserting plan/org/active scope. Every id
      // was just proven present, so a shortfall here can only be a stale version.
      const updated = await this.activities.updatePlacements(
        organization.id,
        planId,
        dto.placements,
        principal.userId,
        tx,
      );
      if (updated !== dto.placements.length) {
        throw new ConflictError(
          'This plan changed since you opened it — nothing was moved. Refresh and try again.',
        );
      }
      // One entry per activity that moved, sharing a batch id; a lane-only move records nothing
      // (CQ-4). The "after" is what the UPDATE above wrote: the request's values, with an absent lane
      // meaning "leave it". Levelling's apply goes through this route (ADR-0167 D6).
      await this.history.record(tx, {
        actorUserId: principal.userId,
        scope: 'PLACEMENT',
        batch: {},
        writes: this.history.placementWrites(
          planId,
          dto.placements.map((p) => {
            // Every id was proven present above.
            const before = byId.get(p.id)!;
            return {
              id: p.id,
              before,
              after: {
                constraintType: p.constraintType,
                constraintDate:
                  p.constraintDate === null ? null : parseCalendarDate(p.constraintDate),
                visualStart: p.visualStart === null ? null : parseCalendarDate(p.visualStart),
                laneIndex: p.laneIndex ?? before.laneIndex,
              },
            };
          }),
        ),
      });
      // A lane-only batch (Arrange, the overlap resolve) changes no value the engine reads, so it
      // must not make the plan read as edited; a time shift in the batch does.
      if (
        dto.placements.some((p) =>
          // Safe: every placement id was proven present in `byId` by the throw above, in this transaction.
          changedInputs(ACTIVITY_FIELD_CLASS, byId.get(p.id)!, {
            constraintType: p.constraintType,
            constraintDate: p.constraintDate === null ? null : parseCalendarDate(p.constraintDate),
            visualStart: p.visualStart === null ? null : parseCalendarDate(p.visualStart),
          }),
        )
      ) {
        await markScheduleInputsChanged(tx, organization.id, [planId]);
      }
    });

    this.logger.info(
      { organizationId: organization.id, planId, userId: principal.userId, count: ids.length },
      'activity placements updated',
    );

    // Return the moved rows with their fresh versions so the client can reconcile optimistic state.
    const items = await this.prisma.activity.findMany({
      where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
    });
    return { items: await this.withDayFactors(items), canReadCost };
  }

  /**
   * Batch WBS membership write: file one or more of a plan's activities under a summary — or, on a
   * null `parentId`, back at the top level — in a single **all-or-nothing** transaction. Every id
   * must be an active activity in this plan+org (anti-IDOR) and still match its optimistic-lock
   * `version`, or the whole batch is rejected and nothing moves: the semantics managing a summary's
   * whole membership in one panel needs.
   *
   * Unlike the sibling lane-position write this is **structural** — `parentId` feeds the engine's
   * WBS rollup — so a committed batch leaves the plan's computed dates stale until the next
   * recalculation. It writes only `parentId` (plus the usual `version`/`updatedBy`), never a date;
   * the CPM engine is not called from here.
   *
   * **Validation is against the RESULTING tree, not the current one.** Checking each row against
   * the pre-batch state would accept `[A→B, B→A]`: read alone, each is filing under a childless
   * top-level summary, and each passes. Applied together they close a cycle. So the batch is
   * overlaid on the plan's current edges and the whole result is walked (see
   * {@link ActivitiesService.assertNoParentCycles}) — which is also cheaper than the per-row
   * ancestor walk, being one projected read plus O(n) rather than O(rows × depth) queries.
   */
  async updateParents(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: UpdateParentsDto,
    context?: RequestContext,
  ): Promise<{ items: DecoratedActivity[]; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id); // 404 if foreign/deleted
    await this.editLock.assertHoldsPen(principal, planId, organization.id);

    const rows = dto.parents.map((p) => ({ ...p, parentId: p.parentId ?? null }));
    const ids = rows.map((r) => r.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError('Each activity may appear at most once in a parents batch.', {
        reason: 'DUPLICATE_PARENT_ID',
      });
    }

    await this.prisma.$transaction(async (tx) => {
      // The parent tree's acyclicity is a read-then-write invariant (ADR-0038 (a)) — serialise it
      // per plan, exactly as the single-activity re-parent path does.
      await acquirePlanWriteLock(tx, planId);

      // ONE projected read of the plan's tree serves every check below: membership (is this id even
      // in this plan?), the summary-only-parent rule, and the resulting-tree cycle walk.
      const tree = await this.activities.findPlanWbsTree(organization.id, planId, tx);
      const byId = new Map(tree.map((a) => [a.id, a]));

      for (const row of rows) {
        // A cross-plan / foreign / deleted / unknown id reads as 404, leaking nothing.
        if (!byId.has(row.id)) throw new NotFoundError('Activity not found in this plan.');
        if (row.parentId === null) continue;
        if (row.parentId === row.id) {
          throw new ValidationError('An activity cannot be its own WBS parent.', {
            // See `assertValidParent` — 422 SELF_PARENT, distinct from the 409 PARENT_CYCLE.
            reason: 'SELF_PARENT',
          });
        }
        const parent = byId.get(row.parentId);
        if (!parent) throw new NotFoundError('Parent activity not found.');
        if (parent.type !== 'WBS_SUMMARY') {
          throw new ValidationError('A WBS parent must be a summary activity.', {
            reason: 'PARENT_NOT_SUMMARY',
          });
        }
      }

      // Overlay the batch on the plan's current edges and prove the RESULT is a forest.
      const resulting = new Map(tree.map((a) => [a.id, a.parentId]));
      for (const row of rows) resulting.set(row.id, row.parentId);
      this.assertNoParentCycles(resulting);

      // One set-based UPDATE keyed by id+version and re-asserting plan/org/active scope: a stale or
      // cross-plan/tenant id simply doesn't match and isn't written. All-or-nothing is the count
      // check below — a shortfall rolls the whole (possibly partial) UPDATE back.
      const updated = await this.activities.updateParents(
        organization.id,
        planId,
        rows,
        principal.userId,
        tx,
      );
      if (updated !== rows.length) {
        // Every id was proven present in the plan above and nothing else writes under this lock, so
        // a shortfall here can only be a version mismatch.
        throw new ConflictError(
          'This plan changed since you opened it — nothing was moved. Refresh and try again.',
        );
      }
      // The before-values are the tree read above, taken under the plan lock; the after is the
      // request. Recorded last, in this transaction, ahead of the audit row.
      await this.history.record(tx, {
        actorUserId: principal.userId,
        scope: 'PLACEMENT',
        batch: {},
        writes: this.history.parentWrites(
          planId,
          rows.map((r) => ({
            id: r.id,
            before: byId.get(r.id)?.parentId ?? null,
            after: r.parentId,
          })),
        ),
      });

      /*
       * ONE row for the batch — the reparent is the user's single act, however many activities it
       * moved. The subject is the PLAN, not an activity: there is no one activity this happened
       * to.
       *
       * `parentCount` is here and NOT in the feature spec's shape, because the shape the spec
       * gives (`{ movedCount, parentName }`, absent name = top level) is ambiguous on a case the
       * API genuinely permits: a batch may name different destinations per row, and that would
       * read as "moved to top level" — absence a reader cannot distinguish from a fact, which is
       * the defect this whole milestone exists to remove. With the count, all three cases are
       * determined: one destination named, one destination unnamed (top level), or several.
       *
       * The destination's name is read here rather than folded into `findPlanWbsTree`'s
       * projection: that read runs over every activity in the plan on every reparent, and this is
       * at most one primary-key lookup.
       */
      const destinations = new Set(rows.map((r) => r.parentId));
      const soleParentId = destinations.size === 1 ? ([...destinations][0] ?? null) : null;
      // soft-delete: any-state — labels an audit row only; the destination was validated as an
      // active parent earlier in this same transaction, under the plan lock.
      const parent =
        soleParentId === null
          ? null
          : await tx.activity.findFirst({
              where: { id: soleParentId, organizationId: organization.id },
              select: { name: true },
            });

      await this.audit.record(
        {
          action: 'activity.reparented',
          outcome: 'SUCCESS',
          organizationId: organization.id,
          subjectType: 'PLAN',
          subjectId: planId,
          subjectLabel: plan.name,
          after: {
            movedCount: rows.length,
            parentCount: destinations.size,
            ...(parent ? { parentName: parent.name } : {}),
          },
          ...auditActor(principal, context),
        },
        tx,
      );

      // A re-file that leaves every activity under the parent it had is not an edit.
      if (rows.some((r) => r.parentId !== (byId.get(r.id)?.parentId ?? null))) {
        await markScheduleInputsChanged(tx, organization.id, [planId]);
      }
    });

    this.logger.info(
      { organizationId: organization.id, planId, userId: principal.userId, count: ids.length },
      'activity WBS parents updated',
    );

    // Return the moved rows with their fresh versions so the client can reconcile optimistic state.
    const items = await this.prisma.activity.findMany({
      where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
    });
    return { items: await this.withDayFactors(items), canReadCost };
  }

  /**
   * Prove a `child → parent` map is a forest. Walks up from each node, marking nodes proven
   * cycle-free so the whole check is O(n) however deep the tree; a node reached twice within one
   * walk closes a loop. Operates on the map alone — no queries — so the caller can hand it a
   * hypothetical (post-batch) tree rather than the persisted one.
   */
  private assertNoParentCycles(parentOf: ReadonlyMap<string, string | null>): void {
    const safe = new Set<string>();
    for (const start of parentOf.keys()) {
      if (safe.has(start)) continue;
      const walked = new Set<string>();
      let node: string | null = start;
      while (node !== null && !safe.has(node)) {
        if (walked.has(node)) {
          throw new ConflictError('That would create a WBS cycle.', { reason: 'PARENT_CYCLE' });
        }
        walked.add(node);
        node = parentOf.get(node) ?? null;
      }
      for (const seen of walked) safe.add(seen);
    }
  }

  /**
   * Report progress (status / % / actual dates) — the Contributor-capable path.
   * Requires only `activity:update_progress`, so a Contributor can move progress
   * without the `activity:update` needed to change logic or definition. `status`
   * is derived, not taken from input, so it always agrees with the numbers.
   */
  async updateProgress(
    principal: Principal,
    orgSlug: string,
    activityId: string,
    dto: UpdateActivityProgressDto,
  ): Promise<{
    activity: DecoratedActivity;
    warnings: ProgressWarning[];
    canReadCost: boolean;
  }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update_progress', organization.id);
    // A Contributor can report progress but does NOT hold cost:read — so this fails closed and the
    // response echoes null for every money field (EV4a, ADR-0042): a progress reporter never sees cost.
    const canReadCost = principal.can('cost:read', organization.id);

    const existing = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!existing) throw new NotFoundError('Activity not found.');

    // The plan's data date bounds the actuals (M2, ADR-0035 §6) — load it (404s on a foreign/deleted plan).
    const plan = await this.loadActivePlan(existing.planId, organization.id);
    const { patch, warnings } = await this.progressPatch(organization.id, existing, plan, dto);

    // A transaction so the history entry commits or rolls back with the write (ADR-0174 D4); the
    // before-values are read inside it, ahead of the version-gated update they describe.
    await this.prisma.$transaction(async (tx) => {
      const before = await tx.activity.findFirst({
        where: { id: activityId, organizationId: organization.id, deletedAt: null },
      });
      const after = await this.activities.updateIfVersionMatches(
        activityId,
        dto.version,
        patch,
        principal.userId,
        tx,
      );
      if (!after || !before) {
        throw new ConflictError('This activity was changed elsewhere. Refresh and try again.');
      }
      await this.history.record(tx, {
        actorUserId: principal.userId,
        scope: 'PROGRESS',
        writes: [
          {
            activityId,
            planId: existing.planId,
            changes: this.history.activityFieldChanges(before, after),
          },
        ],
      });
      // Progress is an engine input (actuals, percent, remaining, resume); `status` and the suspend
      // date are not, and the report resends all of them, so compare by value.
      if (changedInputs(ACTIVITY_FIELD_CLASS, before, patch)) {
        await markScheduleInputsChanged(tx, organization.id, [existing.planId]);
      }
    });
    this.logger.info(
      { organizationId: organization.id, activityId, userId: principal.userId },
      'activity progress updated',
    );

    const updated = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!updated) throw new NotFoundError('Activity not found.');
    return { activity: await this.withDayFactor(updated), warnings, canReadCost };
  }

  /**
   * One progress report resolved against the stored row: the rules (ADR-0035 §6), the repairs and the
   * derived status. Shared by the single report and the weekly sheet, so the two cannot disagree.
   * `plan.plannedStart` is the data date the actuals are held to.
   */
  private async progressPatch(
    organizationId: string,
    existing: Activity,
    plan: Pick<Plan, 'plannedStart' | 'calendarId'>,
    dto: UpdateActivityProgressDto,
  ): Promise<{ patch: ActivityPatch; warnings: ProgressWarning[] }> {
    const dataDate = plan.plannedStart;
    // Resolve the effective values: a provided field overrides the stored one; an
    // omitted field keeps it. This lets us re-derive status and check the
    // date invariants against the FINAL state, not just what was sent.
    const percentComplete = dto.percentComplete ?? existing.percentComplete;
    let actualStart = this.resolveDate(dto.actualStart, existing.actualStart);
    let actualFinish = this.resolveDate(dto.actualFinish, existing.actualFinish);
    // Explicit remaining in minutes: provided overrides stored, null clears (derive), omitted keeps.
    //
    // Two spellings, mutually exclusive at the DTO. `remainingDurationMinutes` is stored as sent —
    // it is already the unit storage and the engine use, and it is the only way to state a
    // four-hour remainder, which the day field rounds to 0 (and 0 on an incomplete activity also
    // means "no work left"; surface audit F3). `remainingDurationDays` converts on the activity's
    // effective calendar (ADR-0068 §4), the same factor its duration was authored with — a
    // remaining that scaled differently from the duration it is a remainder of would make
    // "3 of 5 days done" arithmetic that does not close.
    let remainingDurationMinutes =
      dto.remainingDurationMinutes !== undefined
        ? dto.remainingDurationMinutes
        : dto.remainingDurationDays === undefined
          ? existing.remainingDurationMinutes
          : dto.remainingDurationDays === null
            ? null
            : daysToMinutes(
                dto.remainingDurationDays,
                // A remainder scales with the duration it is a remainder of, so it takes the same
                // SCHEDULING rule (#86) — otherwise "3 of 5 days done" is arithmetic that does not
                // close on a driven activity.
                await resolveSchedulingDayFactorMinutes(this.calendars, {
                  type: existing.type,
                  drivingCalendarId:
                    existing.type === 'RESOURCE_DEPENDENT'
                      ? ((
                          await loadDrivingCalendarMap(
                            this.prisma,
                            organizationId,
                            existing.planId,
                            true,
                          )
                        ).get(existing.id) ?? null)
                      : null,
                  activityCalendarId: existing.calendarId,
                  planCalendarId: plan.calendarId,
                }),
              );

    // You cannot finish what you never started, and a finish cannot precede a start (N06).
    if (actualFinish !== null && actualStart === null) {
      throw new ValidationError('An actual finish needs an actual start.', {
        reason: 'FINISH_WITHOUT_START',
        fields: ['actualFinish'],
      });
    }
    if (actualStart !== null && actualFinish !== null && actualFinish < actualStart) {
      throw new ValidationError('Actual finish cannot precede actual start.', {
        reason: 'FINISH_BEFORE_START',
        fields: ['actualFinish'],
      });
    }

    // N07 — an actual date may not be in the future beyond the data date (ADR-0035 §6): reject.
    // The details name the offending field(s) and both dates as calendar days so a client can mark
    // the field and word the refusal without parsing `message` (additive; reason and message stay).
    if (dataDate !== null) {
      const fields = (
        [
          ['actualStart', actualStart],
          ['actualFinish', actualFinish],
        ] as const
      ).filter(([, d]) => d !== null && d > dataDate);
      if (fields.length > 0) {
        const latest = fields.reduce<Date>(
          (max, [, d]) => (d !== null && d > max ? d : max),
          dataDate,
        );
        throw new ValidationError('An actual date cannot be after the plan’s data date.', {
          reason: 'ACTUAL_AFTER_DATA_DATE',
          fields: fields.map(([name]) => name),
          dataDate: formatCalendarDate(dataDate),
          latestActual: formatCalendarDate(latest),
        });
      }
    }

    // Repairs that keep the report self-consistent are surfaced to the caller as `meta.warnings`
    // (ADR-0035 §6): the write still succeeds and the resource reflects the corrected value, but the
    // client gets a machine-readable signal that a field it sent (or implied) was overridden.
    const warnings: ProgressWarning[] = [];
    // Work that is part done has started. Without a start the activity read "In progress" while its bar
    // stayed wherever it was planned, often months ahead. Taken from the plan: the day it was due to
    // start, or the data date if that is earlier. A summary's progress is not reported, so it is left.
    if (
      percentComplete > 0 &&
      actualStart === null &&
      dataDate !== null &&
      existing.type !== 'WBS_SUMMARY'
    ) {
      const planned = existing.earlyStart;
      actualStart = planned !== null && planned < dataDate ? planned : dataDate;
      warnings.push({
        code: 'PROGRESS_WITHOUT_START',
        message: 'Actual start was filled in from the plan because work has been reported.',
      });
    }
    const isComplete = actualFinish !== null || percentComplete >= 100;
    // N08 — complete without an actual finish (ADR-0035 §6): repair the finish to the data date + warn.
    if (isComplete && actualFinish === null && actualStart !== null && dataDate !== null) {
      actualFinish = dataDate;
      this.logger.warn(
        { activityId: existing.id, reason: 'N08_COMPLETE_WITHOUT_FINISH' },
        'progress repaired',
      );
      warnings.push({
        code: 'COMPLETE_WITHOUT_FINISH',
        message: 'Actual finish was set to the data date because the activity is complete.',
      });
    }
    // N18 — remaining > 0 on a complete activity (ADR-0035 §6): repair remaining to 0 + warn.
    if (isComplete && remainingDurationMinutes !== null && remainingDurationMinutes > 0) {
      remainingDurationMinutes = 0;
      this.logger.warn(
        { activityId: existing.id, reason: 'N18_REMAINING_ON_COMPLETE' },
        'progress repaired',
      );
      warnings.push({
        code: 'REMAINING_ON_COMPLETE',
        message: 'Remaining duration was set to zero because the activity is complete.',
      });
    }

    // Suspend / resume (ADR-0035 §4): resolve the pair (provided overrides stored; null clears) and
    // reject a resume before the suspend. These are NOT bounded by the data date (a resume may be in
    // the future — that pushes the remaining work out, §4).
    const suspendDate = this.resolveDate(dto.suspendDate, existing.suspendDate);
    const resumeDate = this.resolveDate(dto.resumeDate, existing.resumeDate);
    if (suspendDate !== null && resumeDate !== null && resumeDate < suspendDate) {
      throw new ValidationError('Resume date cannot precede the suspend date.', {
        reason: 'RESUME_BEFORE_SUSPEND',
        fields: ['resumeDate'],
      });
    }

    const patch: ActivityPatch = {
      percentComplete,
      actualStart,
      actualFinish,
      remainingDurationMinutes,
      suspendDate,
      resumeDate,
      status: deriveStatus(percentComplete, actualStart, actualFinish),
    };
    return { patch, warnings };
  }

  /**
   * The weekly update sheet: many reports, and optionally the data date they are held to, in one
   * transaction. All or nothing, so a week is never half reported against a date that did not move.
   *
   * Asks for no pen, because neither a single report nor the plan's own form does (ADR-0028). Moving
   * the data date needs `plan:update` as well, so a Contributor reports up to the date as it stands.
   */
  async updateProgressBatch(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: UpdateProgressBatchDto,
    context?: RequestContext,
  ): Promise<{
    items: DecoratedActivity[];
    warnings: (ProgressWarning & { activityId: string })[];
    canReadCost: boolean;
  }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:update_progress', organization.id);
    if (dto.dataDate !== undefined) this.assertCan(principal, 'plan:update', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id);
    const plannedStart =
      dto.dataDate === undefined ? plan.plannedStart : parseCalendarDate(dto.dataDate);

    const ids = dto.reports.map((report) => report.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError('Each activity may appear at most once in an update.', {
        reason: 'DUPLICATE_REPORT_ID',
      });
    }

    const warnings: (ProgressWarning & { activityId: string })[] = [];
    await this.prisma.$transaction(
      async (tx) => {
        // Activity rows before the plan's row, the order every other batch takes them in.
        await lockActivityRowsInIdOrder(tx, organization.id, planId, ids);
        if (dto.dataDate !== undefined) {
          const changed = await this.plans.updateIfVersionMatches(
            planId,
            // Paired with `dataDate` by the DTO.
            dto.planVersion!,
            { plannedStart },
            principal.userId,
            tx,
          );
          if (changed === 0) {
            throw new ConflictError('This plan was changed elsewhere. Refresh and try again.', {
              reason: 'PLAN_CHANGED',
            });
          }
          if (changedInputs(PLAN_FIELD_CLASS, plan, { plannedStart })) {
            await markScheduleInputsChanged(tx, organization.id, [planId]);
          }
          // The same record the plan's own form leaves: a data date moves everybody's work (ADR-0073).
          const moved = diffGovernanceFields({ ...plan }, { plannedStart });
          if (moved) {
            await this.audit.record(
              {
                action: 'plan.settings_changed',
                outcome: 'SUCCESS',
                organizationId: organization.id,
                subjectType: 'PLAN',
                subjectId: planId,
                subjectLabel: plan.name,
                before: moved.before,
                after: { ...moved.after, planName: plan.name },
                ...auditActor(principal, context),
              },
              tx,
            );
          }
        }

        const rows = await tx.activity.findMany({
          where: { id: { in: ids }, organizationId: organization.id, planId, deletedAt: null },
        });
        const byId = new Map(rows.map((row) => [row.id, row]));
        const writes = [];
        let inputsChanged = false;
        for (const { id, ...report } of dto.reports) {
          const before = byId.get(id);
          if (!before) throw new NotFoundError('Activity not found.');
          const resolved = await this.progressPatch(
            organization.id,
            before,
            { plannedStart, calendarId: plan.calendarId },
            report,
          ).catch((error: unknown) => {
            if (error instanceof ValidationError) {
              throw new ValidationError(error.message, {
                ...(error.details as object),
                activityId: id,
              });
            }
            throw error;
          });
          const after = await this.activities.updateIfVersionMatches(
            id,
            report.version,
            resolved.patch,
            principal.userId,
            tx,
          );
          if (!after) {
            throw new ConflictError('An activity was changed elsewhere. Refresh and try again.', {
              reason: 'STALE_VERSION',
              activityId: id,
            });
          }
          warnings.push(...resolved.warnings.map((warning) => ({ ...warning, activityId: id })));
          writes.push({
            activityId: id,
            planId,
            changes: this.history.activityFieldChanges(before, after),
          });
          inputsChanged ||= changedInputs(ACTIVITY_FIELD_CLASS, before, resolved.patch);
        }
        await this.history.record(tx, { actorUserId: principal.userId, scope: 'PROGRESS', writes });
        if (inputsChanged) await markScheduleInputsChanged(tx, organization.id, [planId]);
      },
      { timeout: BATCH_TRANSACTION_TIMEOUT_MS },
    );

    this.logger.info(
      { organizationId: organization.id, planId, userId: principal.userId, count: ids.length },
      'weekly progress updated',
    );
    const items = await this.prisma.activity.findMany({
      where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
    });
    return { items: await this.withDayFactors(items), warnings, canReadCost };
  }

  /** A provided date field (parsed, or null to clear) overrides the stored one;
   * `undefined` (omitted) keeps the existing value. */
  private resolveDate(field: string | null | undefined, existing: Date | null): Date | null {
    if (field === undefined) return existing;
    return field === null ? null : parseCalendarDate(field);
  }

  async remove(
    principal: Principal,
    orgSlug: string,
    activityId: string,
    context?: RequestContext,
    expectedVersion?: number,
  ): Promise<{ deleteBatchId: string }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:delete', organization.id);

    const existing = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!existing) throw new NotFoundError('Activity not found.');
    await this.editLock.assertHoldsPen(principal, existing.planId, organization.id);
    // Read for the audit row only, and BEFORE the transaction on purpose: the plan cannot change
    // under an activity, so there is nothing here for the cascade's own lock to protect.
    const plan = await this.plans.findActiveByIdInOrg(existing.planId, organization.id);

    // Returned OUT of the transaction so it reaches the caller (`docs/TECH_DEBT.md` #113) — the
    // shape `bulkDelete` two methods below already uses, rather than mutating an outer `let`. A cascade
    // already assigns one batch id for the whole subtree; the route answered 204 with no body, so
    // the client never learnt it and could not restore what it had just deleted. That is why
    // undoing a band copy had no redo: `restoreDeleteBatch` needs an id nobody was told.
    const deleteBatchId = await this.prisma.$transaction(async (tx) => {
      // A summary delete sweeps a subtree's activities AND links, the two tables the recalculation
      // writes, and used to do it with no plan lock (`docs/TECH_DEBT.md` #440). `bulkDelete` takes it.
      await acquirePlanWriteLock(tx, existing.planId);
      const knockOn: KnockOn = { links: [], activityIds: [] };
      const cascade = await this.lifecycle.cascadeSoftDelete(
        tx,
        'activity',
        activityId,
        principal.userId,
        undefined,
        knockOn,
        // Opt-in (`?version=`, #450): the cascade compares it against the root row its own id-order
        // lock took and before it writes, so the version deleted is the version the client read. For
        // a summary it guards the root only; its children were covered by the client's own check
        // (ADR-0176). Checked there, not here, so the root is never locked above its subtree (#500).
        expectedVersion,
      );
      // The links the delete took from SURVIVING activities are a change to those activities; the
      // deleted subject has no entry (it is in the audit log, below). Recorded last, in this
      // transaction, so a failure rolls the delete back rather than leaving a gap.
      await this.history.recordKnockOn(tx, principal.userId, knockOn, 'removed');
      // ONE row for the whole subtree, inside the cascade's own transaction. Deleting a WBS
      // summary sweeps its descendants and their links (ADR-0038); forty-one rows would bury the
      // fact that a person did one thing, so the counts ride the payload instead — taken from the
      // cascade's RETURN VALUE, so they are what happened rather than a later re-count. A failed
      // audit write rolls the delete back, which is the trade ADR-0072 chose deliberately.
      await this.audit.record(
        hierarchyAuditEvent({
          entity: 'activity',
          kind: 'deleted',
          organizationId: organization.id,
          id: activityId,
          name: existing.name,
          code: existing.code,
          type: existing.type,
          ...(plan ? { planName: plan.name } : {}),
          deleteBatchId: cascade.batchId,
          counts: cascade.counts,
          principal,
          context,
        }),
        tx,
      );
      // A deleted activity (and the links and assignments the cascade took) leaves the network a
      // different shape from the one last calculated.
      await markScheduleInputsChanged(tx, organization.id, [existing.planId]);
      return cascade.batchId;
    });
    this.logger.info(
      { organizationId: organization.id, activityId, userId: principal.userId },
      'activity deleted',
    );
    return { deleteBatchId };
  }

  /**
   * Bulk delete: soft-delete several of a plan's activities as **one act**.
   *
   * The whole design is in the batch id. Twelve separate `remove` calls would mint twelve
   * `deleteBatchId`s, so undoing the gesture would be twelve restores and — worse — a link between
   * two of the deleted activities would be endpoint-guarded back out on all but the last
   * (`restoreLinksInBatch`). One injected batch id makes the delete and its undo symmetrical, which
   * is why {@link HierarchyLifecycleService.cascadeSoftDelete} grew the parameter.
   *
   * **One audit row**, subject = the PLAN, following `activity.reparented`: a batch has no single
   * activity it happened to, and ADR-0073 C3.1's rule is one row per user action and never one per
   * swept row. `subjectType` is what distinguishes this from a single delete when reading the log —
   * `ACTIVITY` for one, `PLAN` for a batch — so no new action name is needed and the ADR-0073 C4
   * action-filter cap is untouched.
   *
   * A `WBS_SUMMARY` is refused (422). Deleting one takes its whole subtree with it (ADR-0038);
   * letting that ride along inside a forty-bar selection would make the most destructive operation
   * in the product the easiest one to trigger by accident. So a bulk delete is always leaf-only,
   * and therefore always cascade-shallow — which is what makes its undo honest.
   */
  async bulkDelete(
    principal: Principal,
    orgSlug: string,
    planId: string,
    dto: BulkDeleteActivitiesDto,
    context?: RequestContext,
  ): Promise<{ deleteBatchId: string; activityCount: number; dependencyCount: number }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:delete', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id); // 404 if foreign/deleted
    await this.editLock.assertHoldsPen(principal, planId, organization.id);

    const ids = dto.activities.map((a) => a.id);
    if (new Set(ids).size !== ids.length) {
      throw new ValidationError('Each activity may appear at most once in a bulk delete.', {
        reason: 'DUPLICATE_DELETE_ID',
      });
    }

    const batchId = randomUUID();
    const totals = await this.prisma.$transaction(
      async (tx) => {
        // Serialise against the other structural writers: a cascade reads a subtree and then writes
        // it, and this one does that N times.
        await acquirePlanWriteLock(tx, planId);

        const existing = await tx.activity.findMany({
          where: { organizationId: organization.id, planId, id: { in: ids }, deletedAt: null },
          select: { id: true, type: true, version: true },
        });
        const byId = new Map(existing.map((a) => [a.id, a]));
        // 404 before the type check and before the version check, so a foreign id is never told
        // anything about the row it named.
        if (ids.some((id) => !byId.has(id))) {
          throw new NotFoundError('Activity not found in this plan.');
        }
        if (existing.some((a) => a.type === 'WBS_SUMMARY')) {
          throw new ValidationError(
            'A WBS summary cannot be deleted in a batch: deleting one removes everything inside it.',
            { reason: 'SUMMARY_NOT_BULK_ELIGIBLE' },
          );
        }
        // All-or-nothing on the optimistic version, checked BEFORE the first sweep rather than by a
        // count shortfall afterwards: `cascadeSoftDelete` takes no version, so there is no count to
        // fall short. Under the plan lock nothing else can move these rows between here and the
        // sweep.
        if (dto.activities.some((a) => byId.get(a.id)?.version !== a.version)) {
          throw new ConflictError(
            'This plan changed since you opened it — nothing was deleted. Refresh and try again.',
          );
        }

        // **One set-wise sweep, not one per id** (`docs/TECH_DEBT.md` #109). This loop used to call
        // `cascadeSoftDelete` per activity — five statements each, so ~10,000 round trips at the
        // `@ArrayMaxSize(2000)` ceiling, every one of them holding the plan-wide advisory lock taken
        // above. Any other structural write on the plan waited for all of them, which made a large
        // bulk delete a self-service denial of service against your own collaborators.
        //
        // It is safe to batch because the guard above **refuses a `WBS_SUMMARY`**: every id here is a
        // leaf, and a leaf's subtree is itself, so the per-id subtree walk was resolving a
        // single-element set two thousand times. The lifecycle method re-asserts that rather than
        // trusting this caller.
        const knockOn: KnockOn = { links: [], activityIds: [] };
        const cascade = await this.lifecycle.cascadeSoftDeleteActivityLeaves(
          tx,
          ids,
          principal.userId,
          batchId,
          knockOn,
        );
        // Set-based: one entry per surviving activity that lost links, however many were deleted.
        await this.history.recordKnockOn(tx, principal.userId, knockOn, 'removed');
        const activityCount = cascade.activities;
        const dependencyCount = cascade.dependencies;

        // Scalars only — the redactor reduces any non-scalar to a type marker by design, which is
        // how a delete of 412 activities once recorded the batch id and not the size (ADR-0073 C3.1
        // §0.1). Counts come from the cascade's RETURN VALUE, so they are what happened.
        await this.audit.record(
          {
            action: 'activity.deleted',
            outcome: 'SUCCESS',
            organizationId: organization.id,
            subjectType: 'PLAN',
            subjectId: planId,
            subjectLabel: plan.name,
            after: {
              planName: plan.name,
              deleteBatchId: batchId,
              activityCount,
              dependencyCount,
            },
            ...auditActor(principal, context),
          },
          tx,
        );

        await markScheduleInputsChanged(tx, organization.id, [planId]);

        return { activityCount, dependencyCount };
      },
      {
        // **A deliberately batched write gets the batch ceiling** (`docs/TECH_DEBT.md` #109/#74,
        // CQ-6). The global default is 15 s, which is right for an ordinary write and wrong for a
        // 2,000-activity sweep — and before this change there was no explicit timeout anywhere in
        // `apps/api`, so every transaction in the application ran on Prisma's 5-second default.
        //
        // The override is per-call rather than a raised global on purpose: a global sized for the
        // worst case stops protecting the common one, and a P2028 on an ordinary write is a signal
        // worth keeping.
        timeout: BATCH_TRANSACTION_TIMEOUT_MS,
      },
    );

    this.logger.info(
      {
        organizationId: organization.id,
        planId,
        userId: principal.userId,
        deleteBatchId: batchId,
        count: ids.length,
      },
      'activities bulk deleted',
    );
    return { deleteBatchId: batchId, ...totals };
  }

  /**
   * Restore everything soft-deleted under one `deleteBatchId` — **id-stable, links intact**.
   *
   * ADR-0048's already-designed, long-deferred M4 restore, built now because CQ-4 was answered
   * "build it": without it, undoing a bulk delete means re-creating the activities, which mints new
   * ids, which silently drops every dependency that touched them. That is not a cosmetic loss on an
   * undo — it is a schedule with different logic than the one the planner had a moment ago, and it
   * looks deliberate.
   *
   * Implemented by handing one member of the batch to the existing
   * {@link HierarchyLifecycleService.restoreBatch}, which keys the whole restore on that row's
   * batch id. Deliberately not a second restore path: every guard the single restore has —
   * top-down parent-active, the name/code uniques, the dependency endpoint guard — applies
   * unchanged, and a parallel implementation would drift from them invisibly.
   */
  async restoreDeleteBatch(
    principal: Principal,
    orgSlug: string,
    planId: string,
    deleteBatchId: string,
    context?: RequestContext,
  ): Promise<{ items: DecoratedActivity[]; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:restore', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);
    const plan = await this.loadActivePlan(planId, organization.id); // 404 if foreign/deleted
    await this.editLock.assertHoldsPen(principal, planId, organization.id);

    // Scoped to org + plan, so a batch id from another tenant — or from a delete of a different
    // plan — reads as a batch that is not here rather than as a permission failure.
    const members = await this.prisma.activity.findMany({
      where: { organizationId: organization.id, planId, deleteBatchId, deletedAt: { not: null } },
      select: { id: true, parentId: true },
    });
    if (members.length === 0) throw new NotFoundError('Deleted batch not found in this plan.');
    const ids = members.map((m) => m.id);
    // **Not `ids[0]`** — see `batch-restore-anchor.ts`. The guard `restoreBatch` runs before it
    // restores anything asks whether the anchor's parent is active, and in a cascade batch every
    // non-root member's parent is another member of the same batch (`docs/TECH_DEBT.md` #230).
    const anchor = batchRestoreAnchor(members);
    if (anchor === undefined) throw new NotFoundError('Deleted batch not found in this plan.');
    if (anchor.viaFallback) {
      // Every member's parent is inside the batch — a cycle the acyclic parent tree (ADR-0038)
      // forbids, so this should be unreachable. The restore below will refuse with
      // `PARENT_DELETED`, which describes the symptom and names nothing; this names the batch, so
      // a corrupt one is diagnosable rather than looking like an ordinary refusal.
      this.logger.error(
        { organizationId: organization.id, planId, deleteBatchId, count: members.length },
        'delete batch has no member whose parent is outside it',
      );
    }
    const anchorId = anchor.id;

    await this.prisma.$transaction(async (tx) => {
      await acquirePlanWriteLock(tx, planId);
      // ONE call restores the whole batch: `restoreBatch` reads the anchor's `deleteBatchId` and
      // sweeps every table on it, then reactivates the links whose BOTH endpoints are live again.
      // Calling it per member would be N redundant sweeps of the same batch.
      const knockOn: KnockOn = { links: [], activityIds: [] };
      const counts = await this.lifecycle.restoreBatch(
        tx,
        'activity',
        anchorId,
        principal.userId,
        knockOn,
      );
      await this.history.recordKnockOn(tx, principal.userId, knockOn, 'restored');
      await this.audit.record(
        {
          action: 'activity.restored',
          outcome: 'SUCCESS',
          organizationId: organization.id,
          subjectType: 'PLAN',
          subjectId: planId,
          subjectLabel: plan.name,
          after: { deleteBatchId, activityCount: counts.activities },
          ...auditActor(principal, context),
        },
        tx,
      );
      await markScheduleInputsChanged(tx, organization.id, [planId]);
    });

    this.logger.info(
      {
        organizationId: organization.id,
        planId,
        userId: principal.userId,
        deleteBatchId,
        count: ids.length,
      },
      'activity delete-batch restored',
    );

    // **Chunked, because Prisma does not chunk an `in` list** (`docs/TECH_DEBT.md` #238). Above
    // ~32,767 ids the statement exceeds Postgres' bind-parameter ceiling and throws `P2035`,
    // reproduced live against a real database by the #230 M0 backend-performance review. That is
    // 16x the largest case anybody has measured (2,000 activities at 312-337 ms), and the restore
    // itself has already committed in the transaction above — so the throw would report failure for
    // a restore that had succeeded, which is the worst answer available.
    //
    // **It is slower, and that is the trade taken deliberately.** The same review measured this
    // fetch as the endpoint's dominant cost — ~168-214 ms at 2,001 rows, 8-15x the members query —
    // so splitting it into round trips adds latency at every size. Correct and slightly slower
    // beats fast and wrong above a threshold no test would ever reach.
    //
    // It cannot be re-keyed on `deleteBatchId` instead: `restoreBatch` writes `deleteBatchId: null`
    // as part of restoring (`common/hierarchy/hierarchy-lifecycle.service.ts`), so by the time this
    // runs the batch has no id left to select on. Checked rather than assumed.
    //
    // **And this is the only `{ in: ids }` in this file that needs it**, which is worth stating so
    // the next reader does not chunk six safe call sites for symmetry. The other six —
    // `updatePositions`, `updatePlacements`, `updateParents` and `bulkDelete` — read ids that came
    // from a request body, and every one of those DTOs carries `@ArrayMaxSize(2000)`, so they are
    // bounded at a quarter of the limit by the validation layer. This one's size comes from a
    // cascade, which no DTO bounds.
    const items: Awaited<ReturnType<typeof this.prisma.activity.findMany>> = [];
    for (const chunk of chunkIds(ids)) {
      items.push(
        ...(await this.prisma.activity.findMany({
          where: { organizationId: organization.id, planId, id: { in: chunk }, deletedAt: null },
        })),
      );
    }
    return { items: await this.withDayFactors(items), canReadCost };
  }

  /**
   * Dissolve a WBS summary: remove the grouping and **keep the work**. Its direct children take the
   * summary's own parent (its grandparent, or the top level), then the — now childless — summary is
   * soft-deleted through the usual cascade.
   *
   * This exists because deleting a summary is the opposite operation: `cascadeSoftDelete` takes the
   * whole subtree with it (ADR-0038), which is right when the work is genuinely cancelled and
   * catastrophic when the planner only meant to drop a level of grouping. The two are deliberately
   * separate endpoints rather than a flag, so the destructive one is never the default.
   *
   * A grandchild is untouched: it stays under its own parent, which simply moves up a level, so a
   * nested branch keeps its shape. The re-parent and the delete share ONE transaction under the
   * plan advisory lock, so a child can never be stranded between them — the count of active
   * activities falls by exactly one.
   *
   * Deliberately NOT in `HierarchyLifecycleService`: that service's contract is "a parent's removal
   * propagates to its children", and this is the precise inverse. Folding it in would put both
   * meanings behind one name.
   */
  async dissolveSummary(
    principal: Principal,
    orgSlug: string,
    activityId: string,
    context?: RequestContext,
    expectedVersion?: number,
  ): Promise<DissolveSummaryResult> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:delete', organization.id);

    const existing = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!existing) throw new NotFoundError('Activity not found.');
    // The pen is asserted BEFORE the business rule, so a caller without the lock is told that and
    // not the activity's type — the "gate first" ordering every other structural write uses.
    await this.editLock.assertHoldsPen(principal, existing.planId, organization.id);
    if (existing.type !== 'WBS_SUMMARY') {
      throw new ValidationError('Only a WBS summary can be dissolved.', {
        reason: 'NOT_A_SUMMARY',
      });
    }

    const { promoted, deleteBatchId } = await this.prisma.$transaction(async (tx) => {
      // Same lock as every other parent-tree write.
      await acquirePlanWriteLock(tx, existing.planId);

      /*
       * **Re-read the summary under the lock**, and take the children's new parent from THAT row.
       *
       * The read above happened before the lock, so between the two a concurrent `update` could
       * have re-parented this summary — and that write takes the same lock, so it is a race the
       * lock is meant to settle. Using the pre-lock `parentId` would promote the children to a
       * grandparent the summary no longer has: a silently wrong tree, produced by a transaction
       * that looks correctly serialised. A single primary-key read is the whole cost of not
       * having that bug.
       */
      const locked = await tx.activity.findFirst({
        where: { id: activityId, organizationId: organization.id, deletedAt: null },
        select: { parentId: true },
      });
      if (!locked) throw new NotFoundError('Activity not found.');

      // Children take the summary's own parent — null promotes them to the top level. Scoped to
      // org + active rows; `version` bumps so a client holding a stale copy of a promoted child
      // gets a clean 409 on its next write rather than silently overwriting the promotion.
      const rows = await tx.activity.findMany({
        where: { organizationId: organization.id, parentId: activityId, deletedAt: null },
        select: { id: true },
      });
      // The children and the summary go in as one id-ordered set, because the cascade below
      // stamps the summary next and a second, separate sorted pass would not be one total order
      // against a placement batch (`docs/TECH_DEBT.md` #492).
      const lockedRows = await lockActivityRowsInIdOrder(tx, organization.id, existing.planId, [
        activityId,
        ...rows.map((row) => row.id),
      ]);
      // Opt-in (`version` in the body, #450): redo's check-then-dissolve could otherwise promote a
      // child a colleague filed under the summary in the one round trip between the read and here.
      // Compared from the ordered lock's own rows: locking the summary on its own first held it above
      // the children it then waited for (#500). Still before the first write, so a refusal stamps
      // nothing.
      if (expectedVersion !== undefined) {
        assertVersionMatches(
          lockedRows.find((row) => row.id === activityId)?.version ?? null,
          expectedVersion,
          'activity',
          'Activity not found.',
        );
      }
      await tx.activity.updateMany({
        where: { organizationId: organization.id, parentId: activityId, deletedAt: null },
        data: {
          parentId: locked.parentId,
          updatedBy: principal.userId,
          version: { increment: 1 },
        },
      });
      // The summary is childless now, so the cascade has nothing left to take with it.
      const cascade = await this.lifecycle.cascadeSoftDelete(
        tx,
        'activity',
        activityId,
        principal.userId,
      );
      // Each promoted child's WBS parent changed, from the summary to its grandparent: one entry per
      // child, saved together. (The summary carries no logic, so the cascade removed no link whose
      // other end needs a knock-on — a summary may not be a dependency endpoint, ADR-0035 §24.)
      await this.history.record(tx, {
        actorUserId: principal.userId,
        scope: 'PLACEMENT',
        batch: { origin: 'SUMMARY_DISSOLVED' },
        writes: this.history.parentWrites(
          existing.planId,
          rows.map((r) => ({ id: r.id, before: activityId, after: locked.parentId })),
        ),
      });

      // ONE row, and deliberately NOT `activity.deleted` — a dissolve removes the grouping and
      // KEEPS the work, so recording it as a deletion would tell somebody looking for lost work
      // that a phase's forty activities went away. `promotedChildCount` is the number that makes
      // the difference legible, and it is the count of rows this transaction actually moved.
      await this.audit.record(
        {
          action: 'activity.dissolved',
          outcome: 'SUCCESS',
          organizationId: organization.id,
          subjectType: 'ACTIVITY',
          subjectId: activityId,
          subjectLabel: existing.name,
          // `deleteBatchId` joins this row to the `activity.restored` row an undo writes (#450).
          before: {
            name: existing.name,
            promotedChildCount: rows.length,
            deleteBatchId: cascade.batchId,
          },
          ...auditActor(principal, context),
        },
        tx,
      );
      // The children's WBS parent changed, which the engine's summary rollup reads.
      await markScheduleInputsChanged(tx, organization.id, [existing.planId]);

      // Re-read the promoted rows so the response carries their NEW versions. A client cannot
      // derive them: it did not know which activities were children, and `updateMany` reports only
      // a count. Without this the caller's only correct move after a dissolve is a full refetch,
      // and nothing tells it so.
      // soft-delete: any-state — re-reads the ids this transaction just selected as active and
      // updated (both guarded on `deletedAt: null`) under the plan lock, so none can be deleted.
      const promotedRows = await tx.activity.findMany({
        where: { id: { in: rows.map((r) => r.id) } },
        select: { id: true, parentId: true, version: true },
        orderBy: { id: 'asc' },
      });
      return { promoted: promotedRows, deleteBatchId: cascade.batchId };
    });

    this.logger.info(
      {
        organizationId: organization.id,
        planId: existing.planId,
        activityId,
        userId: principal.userId,
        promoted: promoted.length,
      },
      'WBS summary dissolved',
    );

    return { promoted, deleteBatchId };
  }

  async restore(
    principal: Principal,
    orgSlug: string,
    activityId: string,
    context?: RequestContext,
  ): Promise<{ activity: DecoratedActivity; canReadCost: boolean }> {
    const { organization } = await this.organizations.resolveScope(principal, orgSlug);
    this.assertCan(principal, 'activity:restore', organization.id);
    const canReadCost = principal.can('cost:read', organization.id);

    const existing = await this.activities.findByIdInOrg(activityId, organization.id);
    if (!existing) throw new NotFoundError('Activity not found.');
    await this.editLock.assertHoldsPen(principal, existing.planId, organization.id);
    if (!existing.deletedAt) return { activity: await this.withDayFactor(existing), canReadCost }; // already active — no-op

    // The lifecycle enforces the top-down invariant: restoring an activity whose
    // parent plan is still soft-deleted raises PARENT_DELETED (→ 409).
    await this.prisma.$transaction(async (tx) => {
      // The plan lock batch restore takes below, so a restore and a recalculation of the same plan
      // are serialised rather than interleaved (`docs/TECH_DEBT.md` #492).
      await acquirePlanWriteLock(tx, existing.planId);
      const knockOn: KnockOn = { links: [], activityIds: [] };
      const counts = await this.lifecycle.restoreBatch(
        tx,
        'activity',
        activityId,
        principal.userId,
        knockOn,
      );
      await this.history.recordKnockOn(tx, principal.userId, knockOn, 'restored');
      // `existing.deleteBatchId` is read before the transaction, and that is safe for the reason
      // the hierarchy producers give: `restoreBatch` re-reads the root inside the transaction and
      // throws unless it is still soft-deleted, so a stale read cannot survive to be recorded.
      await this.audit.record(
        hierarchyAuditEvent({
          entity: 'activity',
          kind: 'restored',
          organizationId: organization.id,
          id: activityId,
          name: existing.name,
          code: existing.code,
          deleteBatchId: existing.deleteBatchId,
          counts,
          principal,
          context,
        }),
        tx,
      );
      await markScheduleInputsChanged(tx, organization.id, [existing.planId]);
    });
    this.logger.info(
      { organizationId: organization.id, activityId, userId: principal.userId },
      'activity restored',
    );

    const restored = await this.activities.findActiveByIdInOrg(activityId, organization.id);
    if (!restored) throw new NotFoundError('Activity not found.');
    return { activity: await this.withDayFactor(restored), canReadCost };
  }

  /** Load the parent plan active and in the caller's org, or 404. */
  private async loadActivePlan(planId: string, organizationId: string) {
    const plan = await this.plans.findActiveByIdInOrg(planId, organizationId);
    if (!plan) throw new NotFoundError('Plan not found.');
    return plan;
  }

  /**
   * Map a Prisma unique-violation to a 409, distinguishing the two partial-unique
   * constraints an activity carries (name-per-plan vs code-per-plan) so the caller
   * knows which field to fix; else rethrow untouched.
   */
  private mapWriteError(error: unknown): unknown {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      // `meta.target` names the failing unique — the field list (e.g.
      // `['plan_id', 'code']`) on PostgreSQL, or the index name as a string.
      const target = error.meta?.target;
      const isCode = Array.isArray(target)
        ? target.includes('code')
        : typeof target === 'string' && target.includes('code');
      return isCode
        ? new ConflictError('An activity with this code already exists for this plan.', {
            reason: HIERARCHY_CONFLICT.CODE_TAKEN,
          })
        : new ConflictError('An activity with this name already exists for this plan.', {
            reason: HIERARCHY_CONFLICT.NAME_TAKEN,
          });
    }
    return error;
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
