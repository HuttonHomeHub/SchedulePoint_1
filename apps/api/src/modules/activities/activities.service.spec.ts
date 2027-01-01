import {
  Prisma,
  type Activity,
  type ActivityType,
  type ConstraintType,
  type Plan,
} from '@prisma/client';
import type { PinoLogger } from 'nestjs-pino';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Principal, type Permission } from '../../common/auth/principal';
import {
  ConflictError,
  ForbiddenError,
  LockedError,
  NotFoundError,
  ValidationError,
} from '../../common/errors/domain-errors';
import type { HierarchyLifecycleService } from '../../common/hierarchy/hierarchy-lifecycle.service';
import type { PrismaService } from '../../prisma/prisma.service';
import { noChanges } from '../activity-history/activity-history.pending';
import type { ActivityHistoryRecorder } from '../activity-history/activity-history.recorder';
import type { AuditService } from '../audit/audit.service';
import type { CalendarRepository } from '../calendars/calendar.repository';
import type { OrganizationsService } from '../organizations/organizations.service';
import type { PlanEditLockService } from '../plan-lock/plan-lock.service';
import type { PlanRepository } from '../plans/plan.repository';
import type { SwimlaneRepository } from '../swimlanes/swimlane.repository';

import { ActivitiesService } from './activities.service';
import type { ActivityCodesService } from './activity-codes.service';
import type { ActivityRepository } from './activity.repository';
import { ActivityResponseDto } from './dto/activity-response.dto';

const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const PLAN_ID = 'plan-1';
const ACTIVITY_ID = 'act-1';

function plan(overrides: Partial<Plan> = {}): Plan {
  return {
    id: PLAN_ID,
    organizationId: ORG_ID,
    swimlaneSource: 'NONE',
    swimlaneWbsLevel: null,
    swimlaneCodeTypeId: null,
    projectId: 'project-1',
    name: 'Baseline',
    description: null,
    status: 'DRAFT',
    // Data date late enough that the progress tests' 2026 actuals are all on/before it (M2 N07).
    plannedStart: new Date('2026-12-31T00:00:00.000Z'),
    calendarId: null,
    progressRecalcMode: 'RETAINED_LOGIC',
    useExpectedFinishDates: false,
    criticalPathDefinition: 'TOTAL_FLOAT',
    criticalFloatThresholdMinutes: 0,
    totalFloatMode: 'FINISH',
    makeOpenEndsCritical: false,
    levelResources: false,
    levelWithinFloatOnly: false,
    ignoreExternalRelationships: false,
    scheduleComputedAt: null,
    // ADR-0125 mirrors: null = the rule that produced this plan's persisted criticality is
    // unknown, which is what a never-recalculated fixture plan should say.
    scheduleCriticalPathDefinition: null,
    scheduleCriticalFloatThresholdMinutes: null,
    scheduleTotalFloatMode: null,
    scheduleMakeOpenEndsCritical: null,
    scheduleInputsChangedAt: new Date('2026-01-01T00:00:00Z'),
    scheduleInstantsComputedAt: null,
    eacMethod: 'CPI',
    currencyCode: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: USER_ID,
    updatedBy: USER_ID,
    deletedAt: null,
    deleteBatchId: null,
    ...overrides,
  };
}

function activity(overrides: Partial<Activity> = {}): Activity {
  return {
    id: ACTIVITY_ID,
    organizationId: ORG_ID,
    swimlaneId: null,
    planId: PLAN_ID,
    code: null,
    name: 'Excavate',
    description: null,
    type: 'TASK',
    // Stored in working-minutes now (ADR-0036): 5 working days = 5 × 1440.
    durationMinutes: 5 * 1440,
    calendarId: null,
    constraintType: null,
    constraintDate: null,
    secondaryConstraintType: null,
    secondaryConstraintDate: null,
    externalEarlyStart: null,
    externalLateFinish: null,
    laneIndex: 0,
    scheduleAsLateAsPossible: false,
    status: 'NOT_STARTED',
    percentComplete: 0,
    actualStart: null,
    actualFinish: null,
    earlyStart: null,
    earlyFinish: null,
    lateStart: null,
    lateFinish: null,
    totalFloat: null,
    totalFloatMinutes: null,
    freeFloat: null,
    isCritical: false,
    isNearCritical: false,
    constraintViolated: false,
    externalDriven: false,
    loeNoSpan: false,
    resourceDriverMissing: false,
    durationType: 'FIXED_DURATION_AND_UNITS_TIME',
    percentCompleteType: 'DURATION',
    physicalPercentComplete: null,
    accrualType: 'UNIFORM',
    budgetedExpense: null,
    actualExpense: null,
    parentId: null,
    visualStart: null,
    visualEffectiveStart: null,
    visualEffectiveFinish: null,
    visualConflict: false,
    // one-planning-surface M-D. NULL here is the ONLY value consistent with the `false` above:
    // ck_activities_visual_conflict_matches_reason refuses a row where the flag and the reason
    // disagree, so a fixture pairing them differently would describe a state the database refuses.
    visualConflictReason: null,
    visualDriftDays: null,
    // one-planning-surface M-A: the column exists; M-D computes it. NULL = not yet calculated.
    remainingFloat: null,
    levelingPriority: null,
    leveledStart: null,
    leveledFinish: null,
    levelingDelayMinutes: null,
    levelingWindowExceeded: false,
    selfOverAllocated: false,
    derivedDurationMinutes: null,
    visualEffectiveStartInstant: null,
    visualEffectiveFinishInstant: null,
    lateStartInstant: null,
    lateFinishInstant: null,
    remainingDurationMinutes: null,
    suspendDate: null,
    resumeDate: null,
    expectedFinish: null,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: USER_ID,
    updatedBy: USER_ID,
    deletedAt: null,
    deleteBatchId: null,
    ...overrides,
  };
}

function uniqueViolation(): Prisma.PrismaClientKnownRequestError {
  return new Prisma.PrismaClientKnownRequestError('unique', { code: 'P2002', clientVersion: '6' });
}

function principalWith(permissions: Permission[]): Principal {
  return new Principal(USER_ID, [{ organizationId: ORG_ID, role: 'PLANNER', permissions }]);
}

const ALL: Permission[] = [
  'activity:read',
  'activity:create',
  'activity:update',
  'activity:delete',
  'activity:restore',
];

describe('ActivitiesService', () => {
  let organizations: { resolveScope: ReturnType<typeof vi.fn> };
  let plans: {
    findActiveByIdInOrg: ReturnType<typeof vi.fn>;
    findCalendarIds: ReturnType<typeof vi.fn>;
  };
  let activities: {
    create: ReturnType<typeof vi.fn>;
    findActiveByIdInOrg: ReturnType<typeof vi.fn>;
    findByIdInOrg: ReturnType<typeof vi.fn>;
    findManyActiveByPlan: ReturnType<typeof vi.fn>;
    updateIfVersionMatches: ReturnType<typeof vi.fn>;
    findPlanWbsTree: ReturnType<typeof vi.fn>;
    updateParents: ReturnType<typeof vi.fn>;
    updatePlacements: ReturnType<typeof vi.fn>;
    updateLanePositions: ReturnType<typeof vi.fn>;
    upsertSwimlaneLanes: ReturnType<typeof vi.fn>;
  };
  let swimlanes: {
    lockActiveForShare: ReturnType<typeof vi.fn>;
    findActiveIds: ReturnType<typeof vi.fn>;
  };
  let swimlaneWrites: ReturnType<typeof vi.fn>;
  let lifecycle: {
    cascadeSoftDelete: ReturnType<typeof vi.fn>;
    cascadeSoftDeleteActivityLeaves: ReturnType<typeof vi.fn>;
    restoreBatch: ReturnType<typeof vi.fn>;
  };
  let calendars: {
    findActiveByIdInOrg: ReturnType<typeof vi.fn>;
    findHoursPerDayMinutes: ReturnType<typeof vi.fn>;
  };
  let prisma: {
    $transaction: ReturnType<typeof vi.fn>;
    activity: { findMany: ReturnType<typeof vi.fn> };
    resourceAssignment: { groupBy: ReturnType<typeof vi.fn> };
    activitySwimlaneLane: { findMany: ReturnType<typeof vi.fn> };
    codeType: { findFirst: ReturnType<typeof vi.fn> };
    $queryRaw: ReturnType<typeof vi.fn>;
  };
  // Driving-assignment access on the tx client (ADR-0040 activity-path recompute). Default: no
  // driving assignment, so the triad is inert and every prior activity test stays byte-identical.
  let txDrivingFindFirst: ReturnType<typeof vi.fn>;
  let txDrivingUpdateMany: ReturnType<typeof vi.fn>;
  // The destination summary's name, read inside the reparent transaction for the audit row
  // (ADR-0073 C3.1). Named so a test can assert the batch looked one up at all.
  let txParentFindFirst: ReturnType<typeof vi.fn>;
  // The in-transaction membership read the batch placement / bulk-delete paths do before writing —
  // hoisted so a test can put a summary, a stale version or a ghost id in front of them.
  let txActivityFindMany: ReturnType<typeof vi.fn>;
  // The type-change WBS guards (ADR-0038, `docs/TECH_DEBT.md` #396): a live child count on the way
  // OUT of WBS_SUMMARY, a live dependency-endpoint count on the way IN. Default: zero, so an
  // ordinary type change stays uncounted-and-unrefused.
  let txActivityCount: ReturnType<typeof vi.fn>;
  let txDependencyCount: ReturnType<typeof vi.fn>;
  // Hoisted so a test can assert WHICH advisory locks a write path took. Both the plan write lock
  // (ADR-0038 parent-tree serialisation) and the calendar scope guard's lock go through
  // `tx.$executeRaw` as tagged templates, distinguishable by their namespace argument.
  let txExecuteRaw: ReturnType<typeof vi.fn>;
  let txQueryRaw: ReturnType<typeof vi.fn>;
  // Hoisted so a test can make the pen refuse (423) and assert the write path stops there.
  let penGuard: { assertHoldsPen: ReturnType<typeof vi.fn> };
  let service: ActivitiesService;

  /** The namespaces passed to `pg_advisory_xact_lock`, in acquisition order. */
  const locksTaken = (): string[] =>
    txExecuteRaw.mock.calls
      .filter((call) => String(call[0]).includes('pg_advisory_xact_lock'))
      .map((call) => String(call[1]))
      .filter((ns) => ns !== 'undefined');

  /**
   * The plan-id lists the scheduling-input stamp was called with (`markScheduleInputsChanged`: its
   * parameters are the organisation, then the ids). Empty means the write left the plan reading as
   * calculated.
   */
  const stampedPlanIds = (): string[][] =>
    txExecuteRaw.mock.calls
      .filter((call) => String(call[0]).includes('schedule_inputs_changed_at'))
      .map((call) => call[2] as string[]);

  beforeEach(() => {
    organizations = {
      resolveScope: vi.fn().mockResolvedValue({ organization: { id: ORG_ID }, role: 'PLANNER' }),
    };
    plans = {
      findActiveByIdInOrg: vi.fn().mockResolvedValue(plan()),
      // The plan-calendar half of an activity's effective calendar (ADR-0037/0068). Default: none,
      // so an activity that inherits falls back to the 24-hour constant and every existing
      // assertion here reads exactly the arithmetic it always did.
      findCalendarIds: vi.fn().mockResolvedValue([]),
    };
    activities = {
      create: vi.fn(),
      findActiveByIdInOrg: vi.fn(),
      findByIdInOrg: vi.fn(),
      findManyActiveByPlan: vi.fn(),
      updateIfVersionMatches: vi.fn().mockResolvedValue({}),
      findPlanWbsTree: vi.fn().mockResolvedValue([]),
      updateParents: vi.fn(),
      updatePlacements: vi.fn(),
      updateLanePositions: vi.fn(),
      upsertSwimlaneLanes: vi.fn().mockResolvedValue(undefined),
    };
    // Default: every swimlane asked for is active in the plan; a test empties it to refuse one.
    swimlanes = {
      lockActiveForShare: vi
        .fn()
        .mockImplementation((_org: string, _plan: string, ids: string[]) => Promise.resolve(ids)),
      findActiveIds: vi
        .fn()
        .mockImplementation((_org: string, _plan: string, ids: string[]) =>
          Promise.resolve(new Set(ids)),
        ),
    };
    lifecycle = {
      cascadeSoftDelete: vi.fn().mockResolvedValue({ batchId: 'b1', counts: {} }),
      cascadeSoftDeleteActivityLeaves: vi
        .fn()
        .mockResolvedValue({ activities: 0, dependencies: 0 }),
      restoreBatch: vi.fn().mockResolvedValue({}),
    };
    // The tx carries `$executeRaw` for the calendar advisory lock (ADR-0037 validation path) and the
    // `resourceAssignment` model for the ADR-0040 driving-assignment recompute. Default: no driver.
    txDrivingFindFirst = vi.fn().mockResolvedValue(null);
    txDrivingUpdateMany = vi.fn().mockResolvedValue({ count: 1 });
    txExecuteRaw = vi.fn();
    // The id-order activity lock returns rows nobody reads; the plan's source, read under a share
    // lock, answers with whatever the plan mock currently holds.
    txQueryRaw = vi.fn((strings: TemplateStringsArray) =>
      strings.join(' ').includes('FROM plans')
        ? (plans.findActiveByIdInOrg as () => Promise<Plan>)().then((p: Plan) => [p])
        : Promise.resolve([]),
    );
    txParentFindFirst = vi.fn().mockResolvedValue({ name: 'Phase 1' });
    txActivityFindMany = vi.fn().mockResolvedValue([]);
    txActivityCount = vi.fn().mockResolvedValue(0);
    txDependencyCount = vi.fn().mockResolvedValue(0);
    prisma = {
      // The post-transaction re-read of the rows a batch write moved.
      activity: { findMany: vi.fn().mockResolvedValue([]) },
      // `resourceAssignmentCount` (ADR-0162 decision 6). Default: no live assignment anywhere.
      resourceAssignment: { groupBy: vi.fn().mockResolvedValue([]) },
      // The lanes stored per swimlane basis, loaded once per response page. Default: none placed.
      activitySwimlaneLane: { findMany: vi.fn().mockResolvedValue([]) },
      // The codes of a response page (p6-activity-codes): the plan has no live code type, so the
      // response carries no `codes` key and the assignments read finds nothing.
      codeType: { findFirst: vi.fn().mockResolvedValue(null) },
      $queryRaw: vi.fn().mockResolvedValue([]),
      $transaction: vi.fn((cb: (tx: unknown) => unknown) =>
        cb({
          $executeRaw: txExecuteRaw,
          // The id-order activity row lock the swimlane paths take before the swimlane lock.
          $queryRaw: txQueryRaw,
          activity: {
            findFirst: txParentFindFirst,
            // The history diff's after-read (ADR-0174); the stub recorder below ignores its value.
            findFirstOrThrow: vi.fn().mockResolvedValue({}),
            findMany: txActivityFindMany,
            count: txActivityCount,
          },
          activityDependency: { count: txDependencyCount },
          resourceAssignment: {
            findFirst: txDrivingFindFirst,
            findFirstOrThrow: vi.fn().mockResolvedValue({}),
            updateMany: txDrivingUpdateMany,
          },
        }),
      ),
    };
    penGuard = { assertHoldsPen: vi.fn().mockResolvedValue(undefined) };
    const editLock = penGuard;
    // Activity calendars are validated in-org via this repo (ADR-0037); default: id resolves.
    // An ORG-tier calendar is usable by any activity in the org (ADR-0053 §2); the
    // wrong-project reject path is covered by the guard's own truth-table spec and e2e.
    calendars = {
      findActiveByIdInOrg: vi
        .fn()
        .mockResolvedValue({ id: 'cal-1', scope: 'ORG', projectId: null, archivedAt: null }),
      // The day↔minute factor (ADR-0068). Default: an empty map, so every lookup falls back to the
      // 24-hour constant and these specs assert exactly the arithmetic they always did.
      findHoursPerDayMinutes: vi.fn().mockResolvedValue(new Map()),
    };
    const logger = { info: vi.fn(), warn: vi.fn() } as unknown as PinoLogger;
    // The audit producers (ADR-0073 C3.1) are proven end to end against a real table by
    // `audit-coverage.e2e-spec.ts` — a fake here could only assert that a fake was called. This
    // stub exists so the unit specs can keep asserting the scheduling behaviour they were written
    // for.
    const audit = { record: vi.fn().mockResolvedValue(undefined) };
    // The history recorder is proven against a real table by `activity-history.e2e-spec.ts`; the
    // unit specs only need it to be callable inside the transaction.
    swimlaneWrites = vi.fn().mockReturnValue([]);
    const history = {
      record: vi.fn().mockResolvedValue(undefined),
      activityFieldChanges: vi.fn().mockReturnValue(noChanges()),
      assignmentChanges: vi.fn().mockReturnValue(noChanges()),
      // The batch builders and the knock-on: nothing to record in a unit spec.
      placementWrites: vi.fn().mockReturnValue([]),
      parentWrites: vi.fn().mockReturnValue([]),
      swimlaneWrites,
      recordKnockOn: vi.fn().mockResolvedValue(undefined),
    };
    service = new ActivitiesService(
      organizations as unknown as OrganizationsService,
      plans as unknown as PlanRepository,
      activities as unknown as ActivityRepository,
      calendars as unknown as CalendarRepository,
      lifecycle as unknown as HierarchyLifecycleService,
      editLock as unknown as PlanEditLockService,
      prisma as unknown as PrismaService,
      audit as unknown as AuditService,
      history as unknown as ActivityHistoryRecorder,
      swimlanes as unknown as SwimlaneRepository,
      // Codes on create and code lanes are proven against a real database by the codes e2e specs.
      {
        assertDistinctTypes: vi.fn(),
        assignOnCreate: vi.fn().mockResolvedValue(undefined),
      } as unknown as ActivityCodesService,
      { upsertMany: vi.fn().mockResolvedValue(undefined) },
      logger,
    );
  });

  describe('create', () => {
    it('creates an activity under an active parent plan, copying its org id', async () => {
      activities.create.mockResolvedValue(activity());
      const result = await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'Excavate',
      });
      expect(result.activity.id).toBe(ACTIVITY_ID);
      expect(activities.create).toHaveBeenCalledWith(
        expect.objectContaining({ organizationId: ORG_ID, planId: PLAN_ID, name: 'Excavate' }),
        expect.anything(), // the transaction client (calendar validation is serialised inside it)
      );
    });

    it('validates a specific calendar in-org and threads it into the insert (M5, ADR-0037)', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'Cure',
        calendarId: 'cal-1',
      });
      expect(calendars.findActiveByIdInOrg).toHaveBeenCalledWith(
        'cal-1',
        ORG_ID,
        expect.anything(),
      );
      expect(activities.create).toHaveBeenCalledWith(
        expect.objectContaining({ calendarId: 'cal-1' }),
        expect.anything(),
      );
    });

    it('rejects a foreign/unknown activity calendar with 404 before the insert (M5)', async () => {
      calendars.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'Cure', calendarId: 'cal-x' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    it('threads a valid same-plan WBS_SUMMARY parent into the insert (ADR-0038)', async () => {
      activities.create.mockResolvedValue(activity());
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({ id: 'sum-1', type: 'WBS_SUMMARY', parentId: null }),
      );
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'Task',
        parentId: 'sum-1',
      });
      expect(activities.create).toHaveBeenCalledWith(
        expect.objectContaining({ parentId: 'sum-1' }),
        expect.anything(),
      );
    });

    it('threads Earned-Value inputs into the insert (EV1, ADR-0042 — passthrough)', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'Fit-out',
        percentCompleteType: 'PHYSICAL',
        physicalPercentComplete: 40,
        budgetedExpense: 150000,
        actualExpense: 60000,
      });
      expect(activities.create).toHaveBeenCalledWith(
        expect.objectContaining({
          percentCompleteType: 'PHYSICAL',
          physicalPercentComplete: 40,
          budgetedExpense: 150000,
          actualExpense: 60000,
        }),
        expect.anything(),
      );
    });

    it('rejects a non-summary WBS parent with a 422 before the insert (PARENT_NOT_SUMMARY)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ id: 't-1', type: 'TASK' }));
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'X', parentId: 't-1' }),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    it('rejects an unknown / cross-plan WBS parent with a 404', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'X', parentId: 'ghost' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    // ADR-0038 invariant (a): the parent-tree cycle walk is a read-then-write and MUST be
    // serialised per plan, or two concurrent mirror re-parents both pass a still-acyclic read.
    it('takes the plan write lock when creating UNDER a WBS parent', async () => {
      activities.create.mockResolvedValue(activity());
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({ id: 'sum-1', type: 'WBS_SUMMARY', parentId: null }),
      );
      await service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'T', parentId: 'sum-1' });
      expect(locksTaken()).toContain('dependency-plan');
    });

    // #520/#550: the insert's FK `KEY SHARE` does not conflict with a plan delete's `NO KEY UPDATE`,
    // so only the plan lock keeps a top-level row from committing under a plan being swept.
    it('takes the plan lock on a top-level create too', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'T' });
      expect(locksTaken()).toContain('dependency-plan');
    });

    it('is a 404 that inserts nothing when the plan is gone once the lock is held', async () => {
      plans.findActiveByIdInOrg.mockResolvedValueOnce(plan()).mockResolvedValueOnce(null);
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'T' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    // One acquisition order across this service (plan → calendar) is what makes two concurrent
    // writes unable to deadlock against each other.
    it('takes the plan lock BEFORE the calendar lock when a create sets both', async () => {
      activities.create.mockResolvedValue(activity());
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({ id: 'sum-1', type: 'WBS_SUMMARY', parentId: null }),
      );
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'T',
        parentId: 'sum-1',
        calendarId: 'cal-1',
      });
      expect(locksTaken()).toEqual(['dependency-plan', 'calendar-assign']);
    });

    it('flags the plan as edited: a new activity is always a scheduling-input change', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'A' });
      expect(stampedPlanIds()).toEqual([[PLAN_ID]]);
    });

    it('defaults type to TASK and duration to 1 when omitted', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'A' });
      const arg = activities.create.mock.calls[0]?.[0] as { type: string; durationMinutes: number };
      expect(arg.type).toBe('TASK');
      // Public default of 1 working day is stored as 1440 working-minutes (ADR-0036).
      expect(arg.durationMinutes).toBe(1440);
    });

    /**
     * ADR-0068. Before the calendar carried an hours-per-day, "1 day" was 1440 working minutes on
     * every calendar — so on an 08:00-17:00 week (540 a day) it spanned 2.67 working days. The
     * factor comes from the activity's EFFECTIVE calendar, resolved inside the write transaction.
     */
    it('converts durationDays on the activity calendar’s working day, not a constant', async () => {
      calendars.findHoursPerDayMinutes.mockResolvedValue(new Map([['cal-1', 540]]));
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'A',
        durationDays: 2,
        calendarId: 'cal-1',
      });
      const arg = activities.create.mock.calls[0]?.[0] as { durationMinutes: number };
      expect(arg.durationMinutes).toBe(1080);
    });

    /**
     * The write and the read must use the SAME factor. With only the write converted, authoring
     * "2 days" on an 08:00-17:00 calendar would store the right minutes and read back as "1" — a
     * form that shows a different number from the one just saved.
     */
    it('reads a duration back in the unit it was written in', async () => {
      calendars.findHoursPerDayMinutes.mockResolvedValue(new Map([['cal-1', 540]]));
      activities.create.mockResolvedValue({
        ...activity(),
        durationMinutes: 1080,
        calendarId: 'cal-1',
      });
      const { activity: created } = await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'A',
        durationDays: 2,
        calendarId: 'cal-1',
      });
      expect(created.dayFactorMinutes).toBe(540);
      expect(ActivityResponseDto.from(created, true).durationDays).toBe(2);
    });

    it('takes durationMinutes literally — the factor is a days-only convenience', async () => {
      calendars.findHoursPerDayMinutes.mockResolvedValue(new Map([['cal-1', 540]]));
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'A',
        durationMinutes: 240,
        calendarId: 'cal-1',
      });
      const arg = activities.create.mock.calls[0]?.[0] as { durationMinutes: number };
      expect(arg.durationMinutes).toBe(240);
    });

    it('forces a milestone duration to 0 even if a non-zero value slips through', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'M',
        type: 'START_MILESTONE',
        durationDays: 3,
      });
      const arg = activities.create.mock.calls[0]?.[0] as { durationMinutes: number };
      expect(arg.durationMinutes).toBe(0);
    });

    it('converts a constraintDate (YYYY-MM-DD) to a UTC-midnight Date', async () => {
      activities.create.mockResolvedValue(activity());
      await service.create(principalWith(ALL), 'acme', PLAN_ID, {
        name: 'A',
        constraintType: 'SNET',
        constraintDate: '2026-05-01',
      });
      const arg = activities.create.mock.calls[0]?.[0] as {
        constraintType: string;
        constraintDate: Date;
      };
      expect(arg.constraintType).toBe('SNET');
      expect(arg.constraintDate.toISOString()).toBe('2026-05-01T00:00:00.000Z');
    });

    it('404s when the parent plan is missing/deleted (and does not create)', async () => {
      plans.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'X' }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    it('forbids a caller without activity:create', async () => {
      await expect(
        service.create(principalWith(['activity:read']), 'acme', PLAN_ID, { name: 'X' }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(activities.create).not.toHaveBeenCalled();
    });

    it('maps a duplicate name/code to a 409', async () => {
      activities.create.mockRejectedValue(uniqueViolation());
      await expect(
        service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'Excavate' }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('list', () => {
    it('404s when the parent plan is missing/deleted', async () => {
      plans.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.list(principalWith(ALL), 'acme', PLAN_ID, { limit: 20 }),
      ).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.findManyActiveByPlan).not.toHaveBeenCalled();
    });

    it('reports the next cursor when a full page + 1 comes back', async () => {
      activities.findManyActiveByPlan.mockResolvedValue([
        activity({ id: 'a' }),
        activity({ id: 'b' }),
        activity({ id: 'c' }),
      ]);
      const { items, meta } = await service.list(principalWith(ALL), 'acme', PLAN_ID, { limit: 2 });
      expect(items).toHaveLength(2);
      expect(meta).toEqual({ nextCursor: 'b', hasMore: true });
    });
  });

  /**
   * FC-9 (d): an activity read issues at most ONE more query than before, never one per row
   * (ADR-0162 decision 6, remedy rung 1). The count is asked only of zero-duration tasks, so a page
   * without one costs nothing, and a page made entirely of them costs one grouped query.
   */
  describe('resourceAssignmentCount (FC-9 (d))', () => {
    const zeroTasks = (n: number) =>
      Array.from({ length: n }, (_, i) => activity({ id: `z${i}`, durationMinutes: 0 }));

    it('a 100-row page of zero-duration tasks issues exactly one grouped query', async () => {
      activities.findManyActiveByPlan.mockResolvedValue(zeroTasks(100));
      prisma.resourceAssignment.groupBy.mockResolvedValue([
        { activityId: 'z7', _count: { _all: 2 } },
      ]);
      const { items } = await service.list(principalWith(ALL), 'acme', PLAN_ID, { limit: 100 });
      expect(prisma.resourceAssignment.groupBy).toHaveBeenCalledTimes(1);
      expect(items).toHaveLength(100);
      expect(items.find((a) => a.id === 'z7')?.resourceAssignmentCount).toBe(2);
      expect(items.find((a) => a.id === 'z8')?.resourceAssignmentCount).toBe(0);
    });

    it('a 100-row page with no zero-duration task issues none, and every row is null', async () => {
      activities.findManyActiveByPlan.mockResolvedValue(
        Array.from({ length: 100 }, (_, i) => activity({ id: `t${i}` })),
      );
      const { items } = await service.list(principalWith(ALL), 'acme', PLAN_ID, { limit: 100 });
      expect(prisma.resourceAssignment.groupBy).not.toHaveBeenCalled();
      expect(items.every((a) => a.resourceAssignmentCount === null)).toBe(true);
    });

    it('a one-row get of a zero-duration task issues exactly one grouped query', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ durationMinutes: 0 }));
      prisma.resourceAssignment.groupBy.mockResolvedValue([
        { activityId: ACTIVITY_ID, _count: { _all: 1 } },
      ]);
      const { activity: got } = await service.get(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(prisma.resourceAssignment.groupBy).toHaveBeenCalledTimes(1);
      expect(got.resourceAssignmentCount).toBe(1);
    });
  });

  // EV4a (ADR-0042): the money expense amounts are conditionally included only for a `cost:read`
  // caller (Planner/Org Admin), org-scoped and fail-closed. `ALL` above has no cost:read.
  describe('cost:read gating (EV4a)', () => {
    const withCost = activity({ budgetedExpense: 150000n, actualExpense: 60000n });

    it('a Planner/Org-Admin (cost:read) read exposes the real expense amounts (get + list)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(withCost);
      const got = await service.get(principalWith([...ALL, 'cost:read']), 'acme', ACTIVITY_ID);
      expect(got.canReadCost).toBe(true);
      const dto = ActivityResponseDto.from(got.activity, got.canReadCost);
      expect(dto.budgetedExpense).toBe(150000);
      expect(dto.actualExpense).toBe(60000);

      activities.findManyActiveByPlan.mockResolvedValue([withCost]);
      const listed = await service.list(principalWith([...ALL, 'cost:read']), 'acme', PLAN_ID, {
        limit: 20,
      });
      expect(listed.canReadCost).toBe(true);
      expect(ActivityResponseDto.from(listed.items[0]!, listed.canReadCost).budgetedExpense).toBe(
        150000,
      );
    });

    it('a Viewer/Contributor (no cost:read) read returns null for BOTH expense fields (fail-closed)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(withCost);
      const got = await service.get(principalWith(['activity:read']), 'acme', ACTIVITY_ID);
      expect(got.canReadCost).toBe(false);
      const dto = ActivityResponseDto.from(got.activity, got.canReadCost);
      expect(dto.budgetedExpense).toBeNull();
      expect(dto.actualExpense).toBeNull();
    });

    it('a Contributor reporting progress never sees cost (updateProgress fails closed)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(withCost);
      plans.findActiveByIdInOrg.mockResolvedValue(plan());
      activities.updateIfVersionMatches.mockResolvedValue({});
      // A Contributor holds activity:update_progress but NOT cost:read.
      const res = await service.updateProgress(
        principalWith(['activity:update_progress']),
        'acme',
        ACTIVITY_ID,
        { percentComplete: 50, version: 1 },
      );
      expect(res.canReadCost).toBe(false);
      expect(ActivityResponseDto.from(res.activity, res.canReadCost).budgetedExpense).toBeNull();
    });
  });

  describe('update', () => {
    // The overview's "edited since it was calculated" is a scheduling-input claim: a lane move is
    // the original false positive, a duration the case it must keep.
    it('does not flag the plan for a lane-only edit, a rename or a cost field', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
        laneIndex: 3,
        name: 'Renamed',
        budgetedExpense: 100,
        version: 1,
      });
      expect(stampedPlanIds()).toEqual([]);
    });

    it('flags the plan for a duration edit, once, naming the activity’s plan', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
        durationMinutes: 2880,
        version: 1,
      });
      expect(stampedPlanIds()).toEqual([[PLAN_ID]]);
    });

    it('clears code/description on an empty string and constraint on null', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      activities.updateIfVersionMatches.mockResolvedValue({});
      await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
        code: '',
        description: '',
        constraintType: null,
        constraintDate: null,
        version: 1,
      });
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        code: string | null;
        description: string | null;
        constraintType: unknown;
        constraintDate: Date | null;
      };
      expect(patch.code).toBeNull();
      expect(patch.description).toBeNull();
      expect(patch.constraintType).toBeNull();
      expect(patch.constraintDate).toBeNull();
    });

    it('patches Earned-Value inputs and clears the nullable ones on null (EV1, ADR-0042)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      activities.updateIfVersionMatches.mockResolvedValue({});
      await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
        percentCompleteType: 'UNITS',
        physicalPercentComplete: null,
        budgetedExpense: 250000,
        actualExpense: null,
        version: 1,
      });
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        percentCompleteType: string;
        physicalPercentComplete: number | null;
        budgetedExpense: number | null;
        actualExpense: number | null;
      };
      expect(patch.percentCompleteType).toBe('UNITS');
      expect(patch.physicalPercentComplete).toBeNull();
      expect(patch.budgetedExpense).toBe(250000);
      expect(patch.actualExpense).toBeNull();
    });

    it('coerces duration to 0 when the type is changed to a milestone', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      activities.updateIfVersionMatches.mockResolvedValue({});
      await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
        type: 'FINISH_MILESTONE',
        version: 1,
      });
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        durationMinutes: number;
      };
      expect(patch.durationMinutes).toBe(0);
    });

    it('422s a partial constraint update (one side omitted) without touching the row', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await expect(
        service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          constraintType: null,
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
    });

    it('409s on a stale version', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      activities.updateIfVersionMatches.mockResolvedValue(null);
      await expect(
        service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { version: 1 }),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('404s when the activity is missing', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { name: 'New', version: 1 }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    // ADR-0038 invariant (a). The re-parent path reads the ancestor chain and then writes on the
    // strength of it; optimistic `version` cannot catch the mirror race (each row IS at the
    // version it was read at), so the plan advisory lock is the only thing serialising it.
    describe('WBS re-parent serialisation (ADR-0038 invariant (a))', () => {
      /**
       * First lookup resolves the activity being edited, the second its new parent; the trailing
       * default covers the post-transaction re-read of the updated row.
       */
      function existingThenParent() {
        activities.findActiveByIdInOrg
          .mockResolvedValueOnce(activity())
          .mockResolvedValueOnce(activity({ id: 'sum-1', type: 'WBS_SUMMARY', parentId: null }))
          .mockResolvedValue(activity({ parentId: 'sum-1' }));
        activities.updateIfVersionMatches.mockResolvedValue({});
      }

      it('takes the plan write lock when re-parenting to a summary', async () => {
        existingThenParent();
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          parentId: 'sum-1',
          version: 1,
        });
        expect(locksTaken()).toContain('dependency-plan');
      });

      it('takes NO plan lock on an ordinary edit that omits parentId', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { name: 'New', version: 1 });
        expect(locksTaken()).not.toContain('dependency-plan');
      });

      // Clearing to top-level cannot create a cycle — there is no chain to walk — so it does not
      // pay for the lock either.
      it('takes NO plan lock when clearing the parent to top level', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          parentId: null,
          version: 1,
        });
        expect(locksTaken()).not.toContain('dependency-plan');
      });

      it('takes the plan lock BEFORE the calendar lock when an update sets both', async () => {
        existingThenParent();
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          parentId: 'sum-1',
          calendarId: 'cal-1',
          version: 1,
        });
        expect(locksTaken()).toEqual(['dependency-plan', 'calendar-assign']);
      });
    });

    // A type change into or out of WBS_SUMMARY is a structural WBS-tree write too (ADR-0038,
    // `docs/TECH_DEBT.md` #396) — unguarded before this fix, so `PATCH {type: 'TASK'}` on a summary
    // with a child was silently accepted (the E29 e2e characterisation, now flipped to an
    // acceptance test).
    describe('WBS_SUMMARY type-change guard (ADR-0038)', () => {
      it('422s a change AWAY from WBS_SUMMARY that still has an active child (PARENT_NOT_SUMMARY)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(
          activity({ type: 'WBS_SUMMARY', parentId: null }),
        );
        txActivityCount.mockResolvedValue(3);
        const error: unknown = await service
          .update(principalWith(ALL), 'acme', ACTIVITY_ID, { type: 'TASK', version: 1 })
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as Error).message).toContain('3');
        expect(error).toMatchObject({ details: { reason: 'PARENT_NOT_SUMMARY' } });
        expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
        // Counted against THIS activity as parent, scoped to the org, non-deleted only.
        expect(txActivityCount).toHaveBeenCalledWith({
          where: { organizationId: ORG_ID, parentId: ACTIVITY_ID, deletedAt: null },
        });
      });

      it('422s a change INTO WBS_SUMMARY that still names an active dependency (SUMMARY_HAS_NO_LOGIC)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
        txDependencyCount.mockResolvedValue(2);
        const error: unknown = await service
          .update(principalWith(ALL), 'acme', ACTIVITY_ID, { type: 'WBS_SUMMARY', version: 1 })
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValidationError);
        expect((error as Error).message).toContain('2');
        expect(error).toMatchObject({ details: { reason: 'SUMMARY_HAS_NO_LOGIC' } });
        expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
        expect(txDependencyCount).toHaveBeenCalledWith({
          where: {
            organizationId: ORG_ID,
            deletedAt: null,
            OR: [{ predecessorId: ACTIVITY_ID }, { successorId: ACTIVITY_ID }],
          },
        });
      });

      it('accepts a change AWAY from WBS_SUMMARY when it has no active children', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(
          activity({ type: 'WBS_SUMMARY', parentId: null }),
        );
        activities.updateIfVersionMatches.mockResolvedValue({});
        txActivityCount.mockResolvedValue(0);
        await expect(
          service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { type: 'TASK', version: 1 }),
        ).resolves.toBeDefined();
        expect(activities.updateIfVersionMatches).toHaveBeenCalled();
      });

      it('accepts a change INTO WBS_SUMMARY when it has no active dependencies', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDependencyCount.mockResolvedValue(0);
        await expect(
          service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
            type: 'WBS_SUMMARY',
            version: 1,
          }),
        ).resolves.toBeDefined();
        expect(activities.updateIfVersionMatches).toHaveBeenCalled();
      });

      it('runs neither count when type is unchanged', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
        activities.updateIfVersionMatches.mockResolvedValue({});
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { name: 'New', version: 1 });
        expect(txActivityCount).not.toHaveBeenCalled();
        expect(txDependencyCount).not.toHaveBeenCalled();
      });

      it('takes the plan write lock for a type change away from WBS_SUMMARY', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(
          activity({ type: 'WBS_SUMMARY', parentId: null }),
        );
        activities.updateIfVersionMatches.mockResolvedValue({});
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { type: 'TASK', version: 1 });
        expect(locksTaken()).toContain('dependency-plan');
      });

      it('takes the plan write lock for a type change into WBS_SUMMARY', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
        activities.updateIfVersionMatches.mockResolvedValue({});
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          type: 'WBS_SUMMARY',
          version: 1,
        });
        expect(locksTaken()).toContain('dependency-plan');
      });
    });

    // Duration-type triad recompute on the ACTIVITY write path (M7 rung 4, ADR-0040 §3).
    // editedField = DURATION: the duration is held; the dependent (Units or Units/Time, per the
    // truth table) recomputes on the DRIVING assignment. `D` = durationMinutes / 60 working hours.
    describe('duration-type recompute (ADR-0040)', () => {
      /** A driving assignment row as the tx sees it (Decimal columns), with a rate by default. */
      function driving(overrides: Record<string, unknown> = {}) {
        return {
          id: 'asg-1',
          budgetedUnits: new Prisma.Decimal(40),
          unitsPerHour: new Prisma.Decimal(4),
          version: 1,
          ...overrides,
        };
      }

      it('recomputes the driving assignment’s UNITS on a duration edit (default FIXED_DURATION_AND_UNITS_TIME)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(
          activity({ durationType: 'FIXED_DURATION_AND_UNITS_TIME' }),
        );
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDrivingFindFirst.mockResolvedValue(driving({ unitsPerHour: new Prisma.Decimal(4) }));

        // 10 working days → 14 400 min → D = 240 h; U := D × R = 240 × 4 = 960 (duration held).
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          durationDays: 10,
          version: 1,
        });

        // The activity's own duration is the (held) edited value; the engine reads it unchanged.
        const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
          durationMinutes: number;
        };
        expect(patch.durationMinutes).toBe(10 * 1440);
        // The dependent (Units) is recomputed and persisted on the assignment row, optimistic-locked.
        expect(txDrivingUpdateMany).toHaveBeenCalledWith(
          expect.objectContaining({
            where: { id: 'asg-1', version: 1, deletedAt: null },
            data: expect.objectContaining({ budgetedUnits: 960, unitsPerHour: 4 }),
          }),
        );
      });

      it('recomputes the driving assignment’s RATE on a duration edit for a FIXED_UNITS activity', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ durationType: 'FIXED_UNITS' }));
        activities.updateIfVersionMatches.mockResolvedValue({});
        // U = 300 held; edit duration to 10 d → D = 240 h; R := U / D = 300 / 240 = 1.25.
        txDrivingFindFirst.mockResolvedValue(
          driving({ budgetedUnits: new Prisma.Decimal(300), unitsPerHour: new Prisma.Decimal(30) }),
        );

        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          durationDays: 10,
          version: 1,
        });

        expect(txDrivingUpdateMany).toHaveBeenCalledWith(
          expect.objectContaining({
            data: expect.objectContaining({ budgetedUnits: 300, unitsPerHour: 1.25 }),
          }),
        );
      });

      it('leaves the assignment untouched when there is no driving assignment (parity)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDrivingFindFirst.mockResolvedValue(null); // no driver

        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          durationDays: 3,
          version: 1,
        });

        const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
          durationMinutes: number;
        };
        expect(patch.durationMinutes).toBe(3 * 1440);
        expect(txDrivingUpdateMany).not.toHaveBeenCalled();
      });

      it('leaves the assignment untouched when the driving assignment has no rate (parity)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDrivingFindFirst.mockResolvedValue(driving({ unitsPerHour: null }));

        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          durationDays: 3,
          version: 1,
        });

        expect(txDrivingUpdateMany).not.toHaveBeenCalled();
      });

      it('does NOT recompute when only the durationType is set (US-1 — no duration edit)', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});

        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          durationType: 'FIXED_UNITS',
          version: 1,
        });

        // The type is persisted, but with no durationDays the driving assignment is never even read.
        const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
          durationType: string;
        };
        expect(patch.durationType).toBe('FIXED_UNITS');
        expect(txDrivingFindFirst).not.toHaveBeenCalled();
        expect(txDrivingUpdateMany).not.toHaveBeenCalled();
      });

      it('does NOT recompute when the edit makes the activity a (zero-duration) milestone', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDrivingFindFirst.mockResolvedValue(driving());

        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          type: 'FINISH_MILESTONE',
          durationDays: 0,
          version: 1,
        });

        expect(txDrivingUpdateMany).not.toHaveBeenCalled();
      });

      it('409s (rolling the whole write back) on a stale driving-assignment version', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(
          activity({ durationType: 'FIXED_DURATION_AND_UNITS_TIME' }),
        );
        activities.updateIfVersionMatches.mockResolvedValue({});
        txDrivingFindFirst.mockResolvedValue(driving());
        txDrivingUpdateMany.mockResolvedValue({ count: 0 }); // stale assignment version

        await expect(
          service.update(principalWith(ALL), 'acme', ACTIVITY_ID, { durationDays: 10, version: 1 }),
        ).rejects.toBeInstanceOf(ConflictError);
      });
    });
  });

  describe('updateParents (batch WBS membership)', () => {
    /** A node as `findPlanWbsTree` projects it. */
    const node = (id: string, parentId: string | null = null, type: ActivityType = 'TASK') => ({
      id,
      parentId,
      type,
    });
    /** A plan with two top-level summaries and two unfiled tasks. */
    const flatPlan = () => [
      node('s1', null, 'WBS_SUMMARY'),
      node('s2', null, 'WBS_SUMMARY'),
      node('t1'),
      node('t2'),
    ];
    const call = (parents: { id: string; parentId: string | null; version: number }[]) =>
      service.updateParents(principalWith(ALL), 'acme', PLAN_ID, { parents });

    beforeEach(() => {
      activities.findPlanWbsTree.mockResolvedValue(flatPlan());
    });

    it('files several activities under a summary in one write', async () => {
      activities.updateParents.mockResolvedValue(2);
      await call([
        { id: 't1', parentId: 's1', version: 1 },
        { id: 't2', parentId: 's1', version: 1 },
      ]);
      expect(activities.updateParents).toHaveBeenCalledWith(
        ORG_ID,
        PLAN_ID,
        [
          { id: 't1', parentId: 's1', version: 1 },
          { id: 't2', parentId: 's1', version: 1 },
        ],
        expect.any(String),
        expect.anything(),
      );
    });

    it('clears a member to the top level on a null parentId', async () => {
      activities.findPlanWbsTree.mockResolvedValue([
        node('s1', null, 'WBS_SUMMARY'),
        node('t1', 's1'),
      ]);
      activities.updateParents.mockResolvedValue(1);
      await call([{ id: 't1', parentId: null, version: 1 }]);
      expect(activities.updateParents).toHaveBeenCalledWith(
        ORG_ID,
        PLAN_ID,
        [{ id: 't1', parentId: null, version: 1 }],
        expect.any(String),
        expect.anything(),
      );
    });

    it('takes the plan write lock (ADR-0038 invariant (a))', async () => {
      activities.updateParents.mockResolvedValue(1);
      await call([{ id: 't1', parentId: 's1', version: 1 }]);
      expect(locksTaken()).toContain('dependency-plan');
    });

    it('422s a duplicate id without writing (DUPLICATE_PARENT_ID)', async () => {
      await expect(
        call([
          { id: 't1', parentId: 's1', version: 1 },
          { id: 't1', parentId: 's2', version: 1 },
        ]),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('404s an id that is not in this plan (anti-IDOR)', async () => {
      await expect(call([{ id: 'ghost', parentId: 's1', version: 1 }])).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('404s a parent that is not in this plan', async () => {
      await expect(call([{ id: 't1', parentId: 'ghost', version: 1 }])).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('422s a non-summary parent (PARENT_NOT_SUMMARY)', async () => {
      await expect(call([{ id: 't1', parentId: 't2', version: 1 }])).rejects.toBeInstanceOf(
        ValidationError,
      );
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('422s an activity filed under itself (PARENT_CYCLE)', async () => {
      await expect(call([{ id: 's1', parentId: 's1', version: 1 }])).rejects.toBeInstanceOf(
        ValidationError,
      );
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    // The reason validation runs against the RESULTING tree rather than the current one. Read row
    // by row against the pre-batch state, BOTH of these are legal — each files a childless
    // top-level summary under another childless top-level summary. Applied together they close a
    // loop, and a per-row check would have written it.
    it('409s a batch that is cycle-free row by row but cyclic as a whole', async () => {
      await expect(
        call([
          { id: 's1', parentId: 's2', version: 1 },
          { id: 's2', parentId: 's1', version: 1 },
        ]),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('409s a batch that closes a loop through an EXISTING edge', async () => {
      // s2 already sits under s1, so filing s1 under s2 closes s1 → s2 → s1.
      activities.findPlanWbsTree.mockResolvedValue([
        node('s1', null, 'WBS_SUMMARY'),
        node('s2', 's1', 'WBS_SUMMARY'),
      ]);
      await expect(call([{ id: 's1', parentId: 's2', version: 1 }])).rejects.toBeInstanceOf(
        ConflictError,
      );
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('accepts deep nesting that is legal (no false cycle from a long chain)', async () => {
      activities.findPlanWbsTree.mockResolvedValue([
        node('s1', null, 'WBS_SUMMARY'),
        node('s2', 's1', 'WBS_SUMMARY'),
        node('s3', 's2', 'WBS_SUMMARY'),
        node('t1'),
      ]);
      activities.updateParents.mockResolvedValue(1);
      await expect(call([{ id: 't1', parentId: 's3', version: 1 }])).resolves.toBeDefined();
    });

    it('409s and writes nothing when a row carries a stale version', async () => {
      activities.updateParents.mockResolvedValue(1); // one row short of the batch
      await expect(
        call([
          { id: 't1', parentId: 's1', version: 1 },
          { id: 't2', parentId: 's1', version: 9 },
        ]),
      ).rejects.toBeInstanceOf(ConflictError);
    });

    it('refuses without the pen (423), before any read or write', async () => {
      const locked = new LockedError('nope', { reason: 'PLAN_EDIT_LOCK_REQUIRED', holder: null });
      penGuard.assertHoldsPen.mockRejectedValue(locked);
      await expect(call([{ id: 't1', parentId: 's1', version: 1 }])).rejects.toBe(locked);
      expect(activities.findPlanWbsTree).not.toHaveBeenCalled();
      expect(activities.updateParents).not.toHaveBeenCalled();
    });

    it('403s a principal without activity:update', async () => {
      await expect(
        service.updateParents(principalWith([]), 'acme', PLAN_ID, {
          parents: [{ id: 't1', parentId: 's1', version: 1 }],
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(activities.updateParents).not.toHaveBeenCalled();
    });
  });

  describe('dissolveSummary', () => {
    /** The tx client's `activity.updateMany`, used to promote the children. */
    let txUpdateMany: ReturnType<typeof vi.fn>;
    /** The tx client's `findFirst` — the summary RE-READ under the lock (the M6 perf finding). */
    let txFindFirst: ReturnType<typeof vi.fn>;
    /** The tx client's `findMany` — the children before, and the promoted rows after. */
    let txFindMany: ReturnType<typeof vi.fn>;

    /** The id-order row lock (`lockActivityRowsInIdOrder`), a raw `SELECT … FOR NO KEY UPDATE`. */
    let txQueryRaw: ReturnType<typeof vi.fn>;

    beforeEach(() => {
      txQueryRaw = vi.fn().mockResolvedValue([]);
      txUpdateMany = vi.fn().mockResolvedValue({ count: 0 });
      txFindFirst = vi.fn().mockResolvedValue({ parentId: null });
      txFindMany = vi.fn().mockResolvedValue([]);
      prisma.$transaction.mockImplementation((cb: (tx: unknown) => unknown) =>
        cb({
          $executeRaw: txExecuteRaw,
          $queryRaw: txQueryRaw,
          activity: {
            updateMany: txUpdateMany,
            findFirst: txFindFirst,
            findMany: txFindMany,
          },
        }),
      );
    });

    it('locks the summary and its children in id order before promoting them (#492)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      txFindMany.mockResolvedValue([{ id: 'child-1' }]);
      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);

      expect(txQueryRaw).toHaveBeenCalledTimes(1);
      expect(txQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
        txUpdateMany.mock.invocationCallOrder[0] ?? Infinity,
      );
    });

    const summary = (over: Partial<Activity> = {}) =>
      activity({ id: ACTIVITY_ID, type: 'WBS_SUMMARY', parentId: null, ...over });

    describe('an opt-in version (#500)', () => {
      const dissolveAt = (version: number) =>
        service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID, undefined, version);

      it('is compared from the ordered lock’s rows, and nothing else locks the summary', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(summary());
        txFindMany.mockResolvedValue([{ id: 'child-1' }]);
        txQueryRaw.mockResolvedValue([
          { id: 'child-1', version: 2 },
          { id: ACTIVITY_ID, version: 3 },
        ]);
        await dissolveAt(3);
        // One raw statement: the id-order lock. A second would be the early single-row lock back.
        expect(txQueryRaw).toHaveBeenCalledTimes(1);
        expect(txUpdateMany).toHaveBeenCalledTimes(1);
      });

      it('finds the summary among the locked rows wherever it sits in them', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(summary());
        txFindMany.mockResolvedValue([{ id: 'child-1' }, { id: 'child-2' }]);
        txQueryRaw.mockResolvedValue([
          { id: 'child-1', version: 9 },
          { id: ACTIVITY_ID, version: 3 },
          { id: 'child-2', version: 9 },
        ]);
        await dissolveAt(3);
        expect(txUpdateMany).toHaveBeenCalledTimes(1);
      });

      it('answers 409 STALE_VERSION and promotes nothing when the summary moved', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(summary());
        txQueryRaw.mockResolvedValue([{ id: ACTIVITY_ID, version: 4 }]);
        await expect(dissolveAt(3)).rejects.toMatchObject({ details: { reason: 'STALE_VERSION' } });
        expect(txUpdateMany).not.toHaveBeenCalled();
        expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
      });

      it('answers 404 when the ordered lock found no summary row', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(summary());
        txQueryRaw.mockResolvedValue([]);
        await expect(dissolveAt(3)).rejects.toBeInstanceOf(NotFoundError);
        expect(txUpdateMany).not.toHaveBeenCalled();
      });

      it('checks nothing without a version, even when the lock returned no summary row', async () => {
        activities.findActiveByIdInOrg.mockResolvedValue(summary());
        txQueryRaw.mockResolvedValue([]);
        await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);
        expect(txUpdateMany).toHaveBeenCalledTimes(1);
      });
    });

    it('promotes the direct children to the summary’s own parent, then deletes it', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary({ parentId: 'grandparent' }));
      txFindFirst.mockResolvedValue({ parentId: 'grandparent' });
      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);

      expect(txUpdateMany).toHaveBeenCalledWith({
        where: { organizationId: ORG_ID, parentId: ACTIVITY_ID, deletedAt: null },
        data: expect.objectContaining({ parentId: 'grandparent' }),
      });
      expect(lifecycle.cascadeSoftDelete).toHaveBeenCalledWith(
        expect.anything(),
        'activity',
        ACTIVITY_ID,
        USER_ID,
      );
    });

    it('promotes children to the top level when the summary is top-level', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary({ parentId: null }));
      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(txUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({ data: expect.objectContaining({ parentId: null }) }),
      );
    });

    /**
     * **The M6 backend-performance finding.** The summary is read once BEFORE the lock (to check
     * its type and find its plan), and the children's new parent must come from a read taken
     * AFTER it. Between the two, a concurrent `update` — which takes the same lock, so this is
     * precisely the race the lock exists to settle — can re-parent the summary; using the pre-lock
     * value would file the children under a grandparent it no longer has. A silently wrong tree,
     * produced by a transaction that looks correctly serialised.
     */
    it('takes the children’s new parent from the RE-READ under the lock, not the pre-lock read', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary({ parentId: 'stale-grandparent' }));
      // Someone re-parented the summary in the window before the lock was taken.
      txFindFirst.mockResolvedValue({ parentId: 'fresh-grandparent' });

      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);

      expect(txUpdateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({ parentId: 'fresh-grandparent' }),
        }),
      );
    });

    it('404s when the summary vanished between the pre-lock read and the lock', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      txFindFirst.mockResolvedValue(null);
      await expect(
        service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    /**
     * The caller could not have predicted which rows moved — it did not know the summary's
     * children — and each one's `version` was bumped, so a cached copy is now stale. Returning
     * them is what stops the next save 409-ing for a reason the user did not cause.
     */
    it('returns the promoted rows at their new versions', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      txFindMany.mockResolvedValueOnce([{ id: 'c1' }, { id: 'c2' }]).mockResolvedValueOnce([
        { id: 'c1', parentId: null, version: 3 },
        { id: 'c2', parentId: null, version: 8 },
      ]);

      const result = await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);

      expect(result.promoted).toEqual([
        { id: 'c1', parentId: null, version: 3 },
        { id: 'c2', parentId: null, version: 8 },
      ]);
    });

    it('returns the batch id the summary’s soft-delete was stamped with', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      lifecycle.cascadeSoftDelete.mockResolvedValue({ batchId: 'batch-dissolve', counts: {} });

      const result = await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);

      expect(result.deleteBatchId).toBe('batch-dissolve');
    });

    // A promoted child's row changed, so a client holding the old copy must not be able to write
    // over the promotion — it gets a 409 on its next attempt instead.
    it('bumps the promoted children’s versions', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);
      const data = txUpdateMany.mock.calls[0]?.[0].data as { version: unknown };
      expect(data.version).toEqual({ increment: 1 });
    });

    it('takes the plan write lock, and does both writes in ONE transaction', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      await service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(locksTaken()).toContain('dependency-plan');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('handles a childless summary (nothing to promote, still deleted)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      txUpdateMany.mockResolvedValue({ count: 0 });
      await expect(
        service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID),
      ).resolves.toEqual({ promoted: [], deleteBatchId: 'b1' });
      expect(lifecycle.cascadeSoftDelete).toHaveBeenCalled();
    });

    it('422s a non-summary activity without deleting it (NOT_A_SUMMARY)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
      await expect(
        service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
    });

    /**
     * Gate first: a caller without the pen is told THAT, not the activity's type. The security
     * review's ordering nit, and the ordering every other structural write already uses.
     */
    it('asserts the pen BEFORE the type check', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ type: 'TASK' }));
      const locked = new LockedError('nope', { reason: 'PLAN_EDIT_LOCK_REQUIRED', holder: null });
      penGuard.assertHoldsPen.mockRejectedValue(locked);
      await expect(service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID)).rejects.toBe(
        locked,
      );
    });

    it('404s a missing activity', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(
        service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('refuses without the pen (423), before any write', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(summary());
      const locked = new LockedError('nope', { reason: 'PLAN_EDIT_LOCK_REQUIRED', holder: null });
      penGuard.assertHoldsPen.mockRejectedValue(locked);
      await expect(service.dissolveSummary(principalWith(ALL), 'acme', ACTIVITY_ID)).rejects.toBe(
        locked,
      );
      expect(prisma.$transaction).not.toHaveBeenCalled();
    });

    it('403s a principal without activity:delete', async () => {
      await expect(
        service.dissolveSummary(principalWith([]), 'acme', ACTIVITY_ID),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('updateProgress', () => {
    const PROGRESS: Permission[] = ['activity:update_progress'];

    it('derives IN_PROGRESS from a partial percentage', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ percentComplete: 0 }));
      activities.updateIfVersionMatches.mockResolvedValue({});
      await service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
        percentComplete: 40,
        version: 1,
      });
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        status: string;
        percentComplete: number;
      };
      expect(patch.status).toBe('IN_PROGRESS');
      expect(patch.percentComplete).toBe(40);
    });

    it('derives COMPLETE from 100% and IN_PROGRESS from a start date at 0%', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});

      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
        percentComplete: 100,
        actualStart: '2026-05-01',
        actualFinish: '2026-06-01',
        version: 1,
      });
      expect(
        (activities.updateIfVersionMatches.mock.calls[0]?.[2] as { status: string }).status,
      ).toBe('COMPLETE');

      // Started but 0% → IN_PROGRESS (the actual-start signal, not just the %).
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ percentComplete: 0 }));
      await service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
        actualStart: '2026-05-01',
        version: 1,
      });
      expect(
        (activities.updateIfVersionMatches.mock.calls[1]?.[2] as { status: string }).status,
      ).toBe('IN_PROGRESS');
    });

    it('rejects a finish without a start, and a finish before the start', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualFinish: '2026-06-01',
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualStart: '2026-06-01',
          actualFinish: '2026-05-01',
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ValidationError);
      expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
    });

    it('rejects an actual date after the data date (M2 N07)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      // Data date is 2026-12-31; an actual start in 2027 is in the future.
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualStart: '2027-03-01',
          version: 1,
        }),
      ).rejects.toMatchObject({ details: { reason: 'ACTUAL_AFTER_DATA_DATE' } });
      expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
    });

    it('names the field and both dates when an actual is after the data date', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      const refusal = (dto: object) =>
        service
          .updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, { ...dto, version: 1 })
          .then(
            () => null,
            (e: { message: string; details: unknown }) => e,
          );

      // Start only, finish only and both: `fields` lists start first, then finish.
      const startOnly = await refusal({ actualStart: '2027-03-01' });
      expect(startOnly?.details).toEqual({
        reason: 'ACTUAL_AFTER_DATA_DATE',
        fields: ['actualStart'],
        dataDate: '2026-12-31',
        latestActual: '2027-03-01',
      });
      // The message is a contract of its own: kept verbatim beside the new keys.
      expect(startOnly?.message).toBe('An actual date cannot be after the plan’s data date.');
      expect(
        (await refusal({ actualStart: '2026-05-01', actualFinish: '2027-02-01' }))?.details,
      ).toEqual({
        reason: 'ACTUAL_AFTER_DATA_DATE',
        fields: ['actualFinish'],
        dataDate: '2026-12-31',
        latestActual: '2027-02-01',
      });
      expect(
        (await refusal({ actualStart: '2027-01-15', actualFinish: '2027-03-01' }))?.details,
      ).toEqual({
        reason: 'ACTUAL_AFTER_DATA_DATE',
        fields: ['actualStart', 'actualFinish'],
        dataDate: '2026-12-31',
        latestActual: '2027-03-01',
      });
    });

    it('names a stored value the request did not send, and only the offenders', async () => {
      // The data date moved back after these actuals were stored: the request sends neither.
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({
          actualStart: new Date('2026-05-01T00:00:00.000Z'),
          actualFinish: new Date('2027-02-01T00:00:00.000Z'),
        }),
      );
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          percentComplete: 50,
          version: 1,
        }),
      ).rejects.toMatchObject({
        details: {
          reason: 'ACTUAL_AFTER_DATA_DATE',
          fields: ['actualFinish'],
          latestActual: '2027-02-01',
        },
      });

      // Clearing the start leaves the stored finish orphaned: the field at fault is the finish.
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({
          actualStart: new Date('2026-05-01T00:00:00.000Z'),
          actualFinish: new Date('2026-06-01T00:00:00.000Z'),
        }),
      );
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualStart: null,
          version: 1,
        }),
      ).rejects.toMatchObject({
        details: { reason: 'FINISH_WITHOUT_START', fields: ['actualFinish'] },
      });
      expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
    });

    it('accepts an actual dated exactly on the data date', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualStart: '2026-12-31',
          version: 1,
        }),
      ).resolves.toBeDefined();
    });

    it('names the field on the N06 and resume refusals', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualFinish: '2026-06-01',
          version: 1,
        }),
      ).rejects.toMatchObject({
        details: { reason: 'FINISH_WITHOUT_START', fields: ['actualFinish'] },
      });
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          actualStart: '2026-06-01',
          actualFinish: '2026-05-01',
          version: 1,
        }),
      ).rejects.toMatchObject({
        details: { reason: 'FINISH_BEFORE_START', fields: ['actualFinish'] },
      });
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          suspendDate: '2026-06-01',
          resumeDate: '2026-05-01',
          version: 1,
        }),
      ).rejects.toMatchObject({
        details: { reason: 'RESUME_BEFORE_SUSPEND', fields: ['resumeDate'] },
      });
    });

    it.each([
      ['the day it was due to start', '2026-03-02', '2026-03-02'],
      ['the data date when it was due later', '2027-02-01', '2026-12-31'],
      ['the data date when it has no dates yet', null, '2026-12-31'],
    ])('fills in the start of part-done work from %s', async (_name, early, expected) => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      activities.findActiveByIdInOrg.mockResolvedValue(
        activity({ earlyStart: early === null ? null : new Date(`${early}T00:00:00.000Z`) }),
      );
      const { warnings } = await service.updateProgress(
        principalWith(PROGRESS),
        'acme',
        ACTIVITY_ID,
        { percentComplete: 30, version: 1 },
      );
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as { actualStart: Date };
      expect(patch.actualStart.toISOString().slice(0, 10)).toBe(expected);
      expect(warnings).toEqual([
        { code: 'PROGRESS_WITHOUT_START', message: expect.any(String) as string },
      ]);
    });

    it('leaves the start of untouched work and of a summary empty', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      for (const [row, percentComplete] of [
        [activity(), 0],
        [activity({ type: 'WBS_SUMMARY' }), 30],
      ] as const) {
        activities.findActiveByIdInOrg.mockResolvedValue(row);
        const { warnings } = await service.updateProgress(
          principalWith(PROGRESS),
          'acme',
          ACTIVITY_ID,
          { percentComplete, version: 1 },
        );
        expect(warnings).toEqual([]);
      }
    });

    it('repairs a complete activity with no actual finish to the data date (M2 N08)', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      const { warnings } = await service.updateProgress(
        principalWith(PROGRESS),
        'acme',
        ACTIVITY_ID,
        {
          percentComplete: 100,
          actualStart: '2026-05-01',
          version: 1, // no actualFinish, but 100% ⇒ complete
        },
      );
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        actualFinish: Date;
        status: string;
      };
      expect(patch.status).toBe('COMPLETE');
      expect(patch.actualFinish.toISOString()).toBe('2026-12-31T00:00:00.000Z'); // repaired to data date
      // The repair is surfaced to the caller as a machine-readable warning (ADR-0035 §6).
      expect(warnings).toEqual([
        { code: 'COMPLETE_WITHOUT_FINISH', message: expect.any(String) as string },
      ]);
    });

    it('repairs remaining > 0 on a complete activity to 0 (M2 N18)', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      const { warnings } = await service.updateProgress(
        principalWith(PROGRESS),
        'acme',
        ACTIVITY_ID,
        {
          percentComplete: 100,
          actualStart: '2026-05-01',
          actualFinish: '2026-06-01',
          remainingDurationDays: 3, // contradicts completeness → repaired to 0
          version: 1,
        },
      );
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        remainingDurationMinutes: number;
      };
      expect(patch.remainingDurationMinutes).toBe(0);
      expect(warnings).toEqual([
        { code: 'REMAINING_ON_COMPLETE', message: expect.any(String) as string },
      ]);
    });

    it('converts remaining days to stored minutes for an in-progress activity (M2), no warnings', async () => {
      activities.updateIfVersionMatches.mockResolvedValue({});
      activities.findActiveByIdInOrg.mockResolvedValue(activity({ percentComplete: 0 }));
      const { warnings } = await service.updateProgress(
        principalWith(PROGRESS),
        'acme',
        ACTIVITY_ID,
        {
          actualStart: '2026-05-01',
          remainingDurationDays: 2,
          version: 1,
        },
      );
      const patch = activities.updateIfVersionMatches.mock.calls[0]?.[2] as {
        remainingDurationMinutes: number;
      };
      expect(patch.remainingDurationMinutes).toBe(2 * 1440);
      // An ordinary in-progress report repairs nothing.
      expect(warnings).toEqual([]);
    });

    it('forbids a caller without activity:update_progress', async () => {
      await expect(
        service.updateProgress(principalWith(['activity:read']), 'acme', ACTIVITY_ID, {
          percentComplete: 10,
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
      expect(activities.findActiveByIdInOrg).not.toHaveBeenCalled();
    });

    it('409s on a stale version', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      activities.updateIfVersionMatches.mockResolvedValue(null);
      await expect(
        service.updateProgress(principalWith(PROGRESS), 'acme', ACTIVITY_ID, {
          percentComplete: 50,
          version: 1,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });

  describe('remove', () => {
    it('flags the plan: a deleted activity is a change the old read could not see', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.remove(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(stampedPlanIds()).toEqual([[PLAN_ID]]);
    });

    it('soft-deletes an existing activity', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.remove(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(lifecycle.cascadeSoftDelete).toHaveBeenCalledWith(
        expect.anything(),
        'activity',
        ACTIVITY_ID,
        USER_ID,
        undefined,
        expect.anything(), // the knock-on collector (ADR-0174)
        undefined, // no `?version=`: the cascade checks nothing
      );
    });

    it('hands an opt-in `?version=` to the cascade, which checks it after its ordered lock (#500)', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      await service.remove(principalWith(ALL), 'acme', ACTIVITY_ID, undefined, 7);
      expect(lifecycle.cascadeSoftDelete).toHaveBeenCalledWith(
        expect.anything(),
        'activity',
        ACTIVITY_ID,
        USER_ID,
        undefined,
        expect.anything(),
        7,
      );
    });

    /**
     * The #113 contract at the unit layer. It was proven only by the DB-gated e2e, so on a machine
     * without Postgres — and in the fast suite everyone actually runs — nothing said the id reaches
     * the caller at all. It is the cascade's OWN batch id, not a fresh one: that is what makes
     * `restore-batch` bring back exactly the rows this delete swept, including a summary's subtree.
     */
    it('returns the cascade’s delete batch id, so the caller can restore what it deleted', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      const result = await service.remove(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(result).toEqual({ deleteBatchId: 'b1' });
    });

    it('404s (and does not delete) when the activity is missing', async () => {
      activities.findActiveByIdInOrg.mockResolvedValue(null);
      await expect(service.remove(principalWith(ALL), 'acme', ACTIVITY_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
    });
  });

  /**
   * The batch operations a canvas multi-select needs (`docs/specs/canvas-multi-select/` M1).
   *
   * These assert the **guard ordering** and the **no-write-on-refusal** property, which is what a
   * unit spec can prove and an e2e cannot cheaply: that a refused batch never reached the writer at
   * all, rather than reaching it and being rolled back. The behaviour against a real Postgres —
   * all-or-nothing, the shared batch id, the single audit row — is `activity-batch-ops.e2e-spec.ts`.
   */
  describe('updatePlacements (batch placement write)', () => {
    const row = (
      id: string,
      version = 1,
      placed: { constraintType?: ConstraintType; constraintDate?: string; laneIndex?: number } = {},
    ) => ({
      id,
      version,
      constraintType: placed.constraintType ?? null,
      constraintDate: placed.constraintDate ?? (null as string | null),
      visualStart: null,
      laneIndex: placed.laneIndex ?? (null as number | null),
    });
    const call = (placements: ReturnType<typeof row>[]) =>
      service.updatePlacements(principalWith(ALL), 'acme', PLAN_ID, { placements });

    it('writes the batch through the repository when every id is in the plan', async () => {
      txActivityFindMany.mockResolvedValue([{ id: 'a', type: 'TASK', version: 1 }]);
      activities.updatePlacements.mockResolvedValue(1);
      await call([row('a')]);
      expect(activities.updatePlacements).toHaveBeenCalledWith(
        ORG_ID,
        PLAN_ID,
        [row('a')],
        USER_ID,
        expect.anything(),
      );
    });

    it('does not flag the plan for a lane-only batch (Arrange, the overlap resolve)', async () => {
      txActivityFindMany.mockResolvedValue([
        {
          id: 'a',
          type: 'TASK',
          constraintType: null,
          constraintDate: null,
          visualStart: null,
          laneIndex: 0,
        },
      ]);
      activities.updatePlacements.mockResolvedValue(1);
      await call([row('a', 1, { laneIndex: 4 })]);
      expect(stampedPlanIds()).toEqual([]);
    });

    it('flags the plan when a placement moves a constraint', async () => {
      txActivityFindMany.mockResolvedValue([
        {
          id: 'a',
          type: 'TASK',
          constraintType: null,
          constraintDate: null,
          visualStart: null,
          laneIndex: 0,
        },
      ]);
      activities.updatePlacements.mockResolvedValue(1);
      await call([row('a', 1, { constraintType: 'SNET', constraintDate: '2026-02-01' })]);
      expect(stampedPlanIds()).toEqual([[PLAN_ID]]);
    });

    it('422s a duplicate id without writing (DUPLICATE_PLACEMENT_ID)', async () => {
      await expect(call([row('a'), row('a')])).rejects.toBeInstanceOf(ValidationError);
      expect(activities.updatePlacements).not.toHaveBeenCalled();
    });

    it('404s an id that is not in this plan, and does not write (anti-IDOR)', async () => {
      txActivityFindMany.mockResolvedValue([]);
      await expect(call([row('ghost')])).rejects.toBeInstanceOf(NotFoundError);
      expect(activities.updatePlacements).not.toHaveBeenCalled();
    });

    it('404s a foreign id BEFORE it can learn the type of anything', async () => {
      // The ordering matters: telling a caller "that is a summary" about an id they cannot see
      // would answer "does this activity exist" — the existence oracle the module avoids.
      txActivityFindMany.mockResolvedValue([{ id: 'a', type: 'WBS_SUMMARY', version: 1 }]);
      await expect(call([row('a'), row('ghost')])).rejects.toBeInstanceOf(NotFoundError);
    });

    it('422s a WBS summary without writing (SUMMARY_NOT_BULK_ELIGIBLE)', async () => {
      txActivityFindMany.mockResolvedValue([{ id: 's', type: 'WBS_SUMMARY', version: 1 }]);
      await expect(call([row('s')])).rejects.toBeInstanceOf(ValidationError);
      expect(activities.updatePlacements).not.toHaveBeenCalled();
    });

    it('409s when the set-based write moves fewer rows than the batch names', async () => {
      txActivityFindMany.mockResolvedValue([
        { id: 'a', type: 'TASK', version: 1 },
        { id: 'b', type: 'TASK', version: 1 },
      ]);
      activities.updatePlacements.mockResolvedValue(1); // one stale
      await expect(call([row('a'), row('b')])).rejects.toBeInstanceOf(ConflictError);
    });

    it('423s without the pen, before any read or write', async () => {
      penGuard.assertHoldsPen.mockRejectedValue(new LockedError('no pen'));
      await expect(call([row('a')])).rejects.toBeInstanceOf(LockedError);
      expect(txActivityFindMany).not.toHaveBeenCalled();
      expect(activities.updatePlacements).not.toHaveBeenCalled();
    });

    it('403s a principal without activity:update', async () => {
      await expect(
        service.updatePlacements(principalWith([]), 'acme', PLAN_ID, { placements: [row('a')] }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('bulkDelete', () => {
    const ref = (id: string, version = 1) => ({ id, version });
    const call = (activitiesToDelete: ReturnType<typeof ref>[]) =>
      service.bulkDelete(principalWith(ALL), 'acme', PLAN_ID, { activities: activitiesToDelete });

    it('sweeps every row under ONE injected batch id, in ONE set-wise call', async () => {
      // The invariant is unchanged and is now **structural**: one call takes one batch id, so N
      // minted ids — which would make the undo restore a single activity, silently — is no longer
      // a thing the code could do. What the assertion had to change to is the count, and that is
      // the point of `docs/TECH_DEBT.md` #109: the loop issued five statements per id under the
      // plan-wide advisory lock, ~10,000 at the 2,000 cap.
      txActivityFindMany.mockResolvedValue([
        { id: 'a', type: 'TASK', version: 1 },
        { id: 'b', type: 'TASK', version: 1 },
      ]);
      lifecycle.cascadeSoftDeleteActivityLeaves.mockResolvedValue({
        activities: 2,
        dependencies: 0,
      });
      const result = await call([ref('a'), ref('b')]);

      expect(lifecycle.cascadeSoftDeleteActivityLeaves).toHaveBeenCalledTimes(1);
      // The per-id path must not be reached at all — a fallback that quietly kept looping would
      // pass a count assertion and lose the whole benefit.
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
      const [, ids, , injected] = lifecycle.cascadeSoftDeleteActivityLeaves.mock.calls[0] as [
        unknown,
        readonly string[],
        string,
        string,
      ];
      expect([...ids]).toEqual(['a', 'b']);
      expect(injected).toBe(result.deleteBatchId);
      expect(result).toMatchObject({ activityCount: 2, dependencyCount: 0 });
    });

    it('takes the plan write lock', async () => {
      txActivityFindMany.mockResolvedValue([{ id: 'a', type: 'TASK', version: 1 }]);
      lifecycle.cascadeSoftDeleteActivityLeaves.mockResolvedValue({
        activities: 1,
        dependencies: 0,
      });
      await call([ref('a')]);
      expect(locksTaken()).toContain('dependency-plan');
    });

    it('409s a stale version without deleting anything', async () => {
      txActivityFindMany.mockResolvedValue([{ id: 'a', type: 'TASK', version: 7 }]);
      await expect(call([ref('a', 1)])).rejects.toBeInstanceOf(ConflictError);
      expect(lifecycle.cascadeSoftDeleteActivityLeaves).not.toHaveBeenCalled();
    });

    it('422s a WBS summary without deleting anything', async () => {
      txActivityFindMany.mockResolvedValue([
        { id: 'a', type: 'TASK', version: 1 },
        { id: 's', type: 'WBS_SUMMARY', version: 1 },
      ]);
      await expect(call([ref('a'), ref('s')])).rejects.toBeInstanceOf(ValidationError);
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
    });

    it('422s a duplicate id without deleting anything', async () => {
      await expect(call([ref('a'), ref('a')])).rejects.toBeInstanceOf(ValidationError);
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
    });

    it('404s an id not in this plan without deleting anything', async () => {
      txActivityFindMany.mockResolvedValue([]);
      await expect(call([ref('ghost')])).rejects.toBeInstanceOf(NotFoundError);
      expect(lifecycle.cascadeSoftDelete).not.toHaveBeenCalled();
    });

    it('423s without the pen, before the transaction opens', async () => {
      penGuard.assertHoldsPen.mockRejectedValue(new LockedError('no pen'));
      await expect(call([ref('a')])).rejects.toBeInstanceOf(LockedError);
      expect(txActivityFindMany).not.toHaveBeenCalled();
    });

    it('403s a principal without activity:delete', async () => {
      await expect(
        service.bulkDelete(principalWith([]), 'acme', PLAN_ID, { activities: [ref('a')] }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('restoreDeleteBatch', () => {
    const BATCH = 'batch-1';
    const call = () => service.restoreDeleteBatch(principalWith(ALL), 'acme', PLAN_ID, BATCH);

    it('restores the whole batch with ONE lifecycle call, anchored on any member', async () => {
      // Not one call per member: `restoreBatch` sweeps every table by the anchor's batch id, so N
      // calls would be N redundant sweeps of rows the first one already brought back.
      prisma.activity.findMany.mockResolvedValue([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
      await call();
      expect(lifecycle.restoreBatch).toHaveBeenCalledTimes(1);
      expect(lifecycle.restoreBatch).toHaveBeenCalledWith(
        expect.anything(),
        'activity',
        'a',
        USER_ID,
        expect.anything(), // the knock-on collector (ADR-0174)
      );
    });

    it('404s a batch id no deleted row in this plan carries', async () => {
      prisma.activity.findMany.mockResolvedValue([]);
      await expect(call()).rejects.toBeInstanceOf(NotFoundError);
      expect(lifecycle.restoreBatch).not.toHaveBeenCalled();
    });

    it('423s without the pen, before it looks the batch up', async () => {
      penGuard.assertHoldsPen.mockRejectedValue(new LockedError('no pen'));
      await expect(call()).rejects.toBeInstanceOf(LockedError);
      expect(prisma.activity.findMany).not.toHaveBeenCalled();
    });

    it('403s a principal without activity:restore', async () => {
      await expect(
        service.restoreDeleteBatch(principalWith([]), 'acme', PLAN_ID, BATCH),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  describe('restore', () => {
    it('restores a soft-deleted activity', async () => {
      activities.findByIdInOrg.mockResolvedValue(activity({ deletedAt: new Date() }));
      activities.findActiveByIdInOrg.mockResolvedValue(activity());
      const result = await service.restore(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(lifecycle.restoreBatch).toHaveBeenCalledWith(
        expect.anything(),
        'activity',
        ACTIVITY_ID,
        USER_ID,
        expect.anything(), // the knock-on collector (ADR-0174)
      );
      expect(result.activity.id).toBe(ACTIVITY_ID);
    });

    it('is a no-op when the activity is already active', async () => {
      activities.findByIdInOrg.mockResolvedValue(activity({ deletedAt: null }));
      await service.restore(principalWith(ALL), 'acme', ACTIVITY_ID);
      expect(lifecycle.restoreBatch).not.toHaveBeenCalled();
    });

    it('404s when the activity is unknown in this org', async () => {
      activities.findByIdInOrg.mockResolvedValue(null);
      await expect(service.restore(principalWith(ALL), 'acme', ACTIVITY_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    });
  });

  describe('swimlanes', () => {
    const SWIMLANE_A = 'swim-a';
    const SWIMLANE_B = 'swim-b';
    const reasonOf = (error: unknown): unknown => (error as ValidationError).details;

    describe('create and update', () => {
      it('files a new activity in a swimlane it share-locked first', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        activities.create.mockResolvedValue(activity({ swimlaneId: SWIMLANE_A }));
        await service.create(principalWith(ALL), 'acme', PLAN_ID, {
          name: 'Excavate',
          swimlaneId: SWIMLANE_A,
        });
        expect(swimlanes.lockActiveForShare).toHaveBeenCalledWith(
          ORG_ID,
          PLAN_ID,
          [SWIMLANE_A],
          expect.anything(),
        );
        expect(activities.create).toHaveBeenCalledWith(
          expect.objectContaining({ swimlaneId: SWIMLANE_A }),
          expect.anything(),
        );
      });

      it('refuses a swimlane on create while the swimlanes come from the WBS (422)', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(
          plan({ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }),
        );
        const error = await service
          .create(principalWith(ALL), 'acme', PLAN_ID, { name: 'X', swimlaneId: SWIMLANE_A })
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValidationError);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_IS_WBS' });
        expect(activities.create).not.toHaveBeenCalled();
      });

      it('lets a null swimlane through in WBS mode: it writes nothing', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(
          plan({ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }),
        );
        activities.create.mockResolvedValue(activity());
        await service.create(principalWith(ALL), 'acme', PLAN_ID, { name: 'X', swimlaneId: null });
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
      });

      it('answers 404 for a swimlane that is foreign, unknown or deleted', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        swimlanes.lockActiveForShare.mockResolvedValue([]);
        await expect(
          service.create(principalWith(ALL), 'acme', PLAN_ID, {
            name: 'X',
            swimlaneId: SWIMLANE_A,
          }),
        ).rejects.toBeInstanceOf(NotFoundError);
        expect(activities.create).not.toHaveBeenCalled();
      });

      it('update: locks the activity row then the swimlane, and patches swimlaneId', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          version: 1,
          swimlaneId: SWIMLANE_B,
        });
        // The activity row lock, then the plan's source under a share lock, then the swimlane.
        expect(txQueryRaw).toHaveBeenCalledTimes(2);
        expect(swimlanes.lockActiveForShare).toHaveBeenCalledWith(
          ORG_ID,
          PLAN_ID,
          [SWIMLANE_B],
          expect.anything(),
        );
        expect(txQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
          swimlanes.lockActiveForShare.mock.invocationCallOrder[0]!,
        );
        expect(activities.updateIfVersionMatches).toHaveBeenCalledWith(
          ACTIVITY_ID,
          1,
          expect.objectContaining({ swimlaneId: SWIMLANE_B }),
          USER_ID,
          expect.anything(),
        );
      });

      it('update: refuses a changed swimlane in WBS mode but not a resent one', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(
          plan({ swimlaneSource: 'WBS', swimlaneWbsLevel: 2 }),
        );
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ swimlaneId: SWIMLANE_A }));
        const error = await service
          .update(principalWith(ALL), 'acme', ACTIVITY_ID, { version: 1, swimlaneId: null })
          .catch((e: unknown) => e);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_IS_WBS' });
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          version: 1,
          name: 'Renamed',
          swimlaneId: SWIMLANE_A,
        });
        expect(activities.updateIfVersionMatches).toHaveBeenCalledWith(
          ACTIVITY_ID,
          1,
          expect.not.objectContaining({ swimlaneId: expect.anything() }),
          USER_ID,
          expect.anything(),
        );
      });

      it('update: clearing the swimlane takes no swimlane lock', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        activities.findActiveByIdInOrg.mockResolvedValue(activity({ swimlaneId: SWIMLANE_A }));
        await service.update(principalWith(ALL), 'acme', ACTIVITY_ID, {
          version: 1,
          swimlaneId: null,
        });
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
      });
    });

    describe('updatePositions', () => {
      const A2 = 'act-2';
      const call = (positions: unknown[]) =>
        service.updatePositions(principalWith(ALL), 'acme', PLAN_ID, {
          positions,
        } as never);

      beforeEach(() => {
        activities.updateLanePositions.mockResolvedValue(1);
        txActivityFindMany.mockResolvedValue([
          { id: ACTIVITY_ID, swimlaneId: null },
          { id: A2, swimlaneId: SWIMLANE_A },
        ]);
      });

      it('keeps every pre-swimlane body on the old path: no swimlane read, lock or lane row', async () => {
        await call([{ id: ACTIVITY_ID, laneIndex: 3, version: 1 }]);
        expect(activities.updateLanePositions).toHaveBeenCalledWith(
          ORG_ID,
          PLAN_ID,
          [{ id: ACTIVITY_ID, laneIndex: 3, version: 1 }],
          USER_ID,
          expect.anything(),
        );
        expect(txQueryRaw).not.toHaveBeenCalled();
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
        expect(activities.upsertSwimlaneLanes).not.toHaveBeenCalled();
      });

      it('refuses an in-swimlane lane while the plan has no swimlane source (422)', async () => {
        const error = await call([
          { id: ACTIVITY_ID, version: 1, swimlane: { laneIndex: 1 } },
        ]).catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValidationError);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_NONE' });
        expect(activities.updateLanePositions).not.toHaveBeenCalled();
      });

      it('refuses a named swimlane while the swimlanes come from the WBS (422)', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(
          plan({ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }),
        );
        const error = await call([
          { id: ACTIVITY_ID, version: 1, swimlane: { swimlaneId: SWIMLANE_A, laneIndex: 1 } },
        ]).catch((e: unknown) => e);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_IS_WBS' });
      });

      it('MANUAL: derives SWIMLANE from the named or current swimlane and No swimlane from none', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        activities.updateLanePositions.mockResolvedValue(3);
        txActivityFindMany.mockResolvedValue([
          { id: ACTIVITY_ID, swimlaneId: null },
          { id: A2, swimlaneId: SWIMLANE_A },
          { id: 'act-3', swimlaneId: null },
        ]);
        await call([
          { id: ACTIVITY_ID, version: 1, swimlane: { swimlaneId: SWIMLANE_B, laneIndex: 2 } },
          { id: A2, version: 1, swimlane: { laneIndex: 4 } },
          { id: 'act-3', version: 1, swimlane: { laneIndex: 0 } },
        ]);
        expect(swimlanes.lockActiveForShare).toHaveBeenCalledWith(
          ORG_ID,
          PLAN_ID,
          [SWIMLANE_B, SWIMLANE_A],
          expect.anything(),
        );
        expect(txQueryRaw.mock.invocationCallOrder[0]).toBeLessThan(
          swimlanes.lockActiveForShare.mock.invocationCallOrder[0]!,
        );
        expect(activities.upsertSwimlaneLanes).toHaveBeenCalledWith(
          ORG_ID,
          PLAN_ID,
          [
            expect.objectContaining({
              activityId: ACTIVITY_ID,
              basis: 'SWIMLANE',
              swimlaneId: SWIMLANE_B,
              laneIndex: 2,
            }),
            expect.objectContaining({
              activityId: A2,
              basis: 'SWIMLANE',
              swimlaneId: SWIMLANE_A,
              laneIndex: 4,
            }),
            expect.objectContaining({
              activityId: 'act-3',
              basis: 'NO_SWIMLANE',
              swimlaneId: null,
              laneIndex: 0,
            }),
          ],
          expect.anything(),
        );
        // Only a row that carried a swimlaneId reaches the UPDATE's swimlane column.
        expect(activities.updateLanePositions.mock.calls[0]![2]).toEqual([
          { id: ACTIVITY_ID, version: 1, swimlaneId: SWIMLANE_B },
          { id: A2, version: 1 },
          { id: 'act-3', version: 1 },
        ]);
      });

      it('MANUAL: a null swimlaneId clears the membership and stores the lane as No swimlane', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        await call([{ id: A2, version: 1, swimlane: { swimlaneId: null, laneIndex: 4 } }]);
        // `null` reaches the UPDATE as a write, which an omitted id does not.
        expect(activities.updateLanePositions.mock.calls[0]![2]).toEqual([
          { id: A2, version: 1, swimlaneId: null },
        ]);
        expect(activities.upsertSwimlaneLanes.mock.calls[0]![2]).toEqual([
          expect.objectContaining({ activityId: A2, basis: 'NO_SWIMLANE', swimlaneId: null }),
        ]);
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
        // The history names the move out of the swimlane.
        expect(swimlaneWrites).toHaveBeenCalledWith(PLAN_ID, [
          { id: A2, before: SWIMLANE_A, after: null },
        ]);
      });

      it('MANUAL: clearing a membership that is already none records no move', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        await call([{ id: ACTIVITY_ID, version: 1, swimlane: { swimlaneId: null, laneIndex: 1 } }]);
        expect(swimlaneWrites).not.toHaveBeenCalled();
      });

      it('MANUAL: a member of a deleted swimlane gets a No swimlane lane, keeps its id, and no 404', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        swimlanes.findActiveIds.mockResolvedValue(new Set());
        await call([{ id: A2, version: 1, swimlane: { laneIndex: 4 } }]);
        expect(activities.upsertSwimlaneLanes.mock.calls[0]![2]).toEqual([
          expect.objectContaining({ activityId: A2, basis: 'NO_SWIMLANE', swimlaneId: null }),
        ]);
        // The UPDATE is not asked to write the membership, so the remembered swimlane survives.
        expect(activities.updateLanePositions.mock.calls[0]![2]).toEqual([{ id: A2, version: 1 }]);
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
        expect(swimlaneWrites).not.toHaveBeenCalled();
      });

      it('MANUAL: 404s when a named swimlane is not an active swimlane of the plan', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        swimlanes.lockActiveForShare.mockResolvedValue([]);
        await expect(
          call([
            { id: ACTIVITY_ID, version: 1, swimlane: { swimlaneId: SWIMLANE_B, laneIndex: 2 } },
          ]),
        ).rejects.toBeInstanceOf(NotFoundError);
        expect(activities.updateLanePositions).not.toHaveBeenCalled();
      });

      it('WBS: derives the level-L ancestor summary, or No WBS group at that level', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(
          plan({ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }),
        );
        activities.updateLanePositions.mockResolvedValue(2);
        activities.findPlanWbsTree.mockResolvedValue([
          { id: 'sum', parentId: null, type: 'WBS_SUMMARY' },
          { id: ACTIVITY_ID, parentId: 'sum', type: 'TASK' },
          { id: A2, parentId: null, type: 'TASK' },
        ]);
        await call([
          { id: ACTIVITY_ID, version: 1, swimlane: { laneIndex: 1 } },
          { id: A2, version: 1, swimlane: { laneIndex: 2 } },
        ]);
        expect(activities.upsertSwimlaneLanes.mock.calls[0]![2]).toEqual([
          {
            activityId: ACTIVITY_ID,
            laneIndex: 1,
            basis: 'WBS_SUMMARY',
            swimlaneId: null,
            summaryActivityId: 'sum',
            wbsLevel: null,
          },
          {
            activityId: A2,
            laneIndex: 2,
            basis: 'NO_WBS_SUMMARY',
            swimlaneId: null,
            summaryActivityId: null,
            wbsLevel: 1,
          },
        ]);
        // No hand-made swimlane is involved in a WBS lane.
        expect(swimlanes.lockActiveForShare).not.toHaveBeenCalled();
      });

      it('derives from the source read under the lock, not the one read before the transaction', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        // The activity lock's rows are never read, so one answer serves both statements.
        txQueryRaw.mockResolvedValue([{ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }]);
        const error = await call([
          { id: ACTIVITY_ID, version: 1, swimlane: { swimlaneId: SWIMLANE_A, laneIndex: 1 } },
        ]).catch((e: unknown) => e);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_IS_WBS' });
        expect(activities.updateLanePositions).not.toHaveBeenCalled();
      });

      it('update: a switch to WBS that lands before the lock refuses the write', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        activities.findActiveByIdInOrg.mockResolvedValue(activity());
        // The activity lock's rows are never read, so one answer serves both statements.
        txQueryRaw.mockResolvedValue([{ swimlaneSource: 'WBS', swimlaneWbsLevel: 1 }]);
        const error = await service
          .update(principalWith(ALL), 'acme', ACTIVITY_ID, { version: 1, swimlaneId: SWIMLANE_B })
          .catch((e: unknown) => e);
        expect(reasonOf(error)).toEqual({ reason: 'SWIMLANE_SOURCE_IS_WBS' });
        expect(activities.updateIfVersionMatches).not.toHaveBeenCalled();
      });

      it('404s for an activity that is not in the plan before it derives anything', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        txActivityFindMany.mockResolvedValue([]);
        await expect(
          call([{ id: ACTIVITY_ID, version: 1, swimlane: { laneIndex: 1 } }]),
        ).rejects.toBeInstanceOf(NotFoundError);
      });

      it('answers 409 when a version is stale and every row is present', async () => {
        plans.findActiveByIdInOrg.mockResolvedValue(plan({ swimlaneSource: 'MANUAL' }));
        txActivityFindMany.mockResolvedValue([{ id: ACTIVITY_ID, swimlaneId: null }]);
        activities.updateLanePositions.mockResolvedValue(0);
        await expect(
          call([{ id: ACTIVITY_ID, version: 9, swimlane: { laneIndex: 1 } }]),
        ).rejects.toBeInstanceOf(ConflictError);
        expect(activities.upsertSwimlaneLanes).not.toHaveBeenCalled();
      });
    });
  });
});
