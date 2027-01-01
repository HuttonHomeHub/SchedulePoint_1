import { Prisma } from '@prisma/client';
import { importSchedule, MAX_NOTES } from '@repo/interchange';
import type { PinoLogger } from 'nestjs-pino';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { Principal, type Permission } from '../../common/auth/principal';
import { ForbiddenError, NotFoundError, ValidationError } from '../../common/errors/domain-errors';
import type { ActivityRepository } from '../activities/activity.repository';
import type { CalendarRepository } from '../calendars/calendar.repository';
import type { CodeTypeRepository } from '../codes/code-type.repository';
import type { DependencyRepository } from '../dependencies/dependency.repository';
import type { NoteRepository } from '../notes/note.repository';
import type { OrganizationsService } from '../organizations/organizations.service';
import type { PlanRepository } from '../plans/plan.repository';
import type { ResourceAssignmentRepository } from '../resources/resource-assignment.repository';
import type { ResourceRepository } from '../resources/resource.repository';
import type { SwimlaneRepository } from '../swimlanes/swimlane.repository';

import { EXPORT_ERROR, ExportService, slugify } from './export.service';
import { EXPORT_NOTES_MAX_BYTES } from './interchange.constants';

const ORG_ID = 'org-1';
const USER_ID = 'user-1';
const ORG_SLUG = 'acme';
const PLAN_ID = '00000000-0000-7000-8000-000000000001';

function principalWith(permissions: Permission[]): Principal {
  return new Principal(USER_ID, [{ organizationId: ORG_ID, role: 'VIEWER', permissions }]);
}

/** A stored plan row (only the fields the export read touches). */
function planRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: PLAN_ID,
    organizationId: ORG_ID,
    name: 'Riverside Phase 1!!',
    plannedStart: new Date(Date.UTC(2026, 0, 4)),
    calendarId: 'cal-1',
    swimlaneSource: 'NONE',
    swimlaneWbsLevel: null,
    swimlaneCodeTypeId: null,
    ...overrides,
  };
}

/** A stored activity row with every column the export read projects, defaulted to an un-progressed task. */
function activityRow(overrides: Partial<Record<string, unknown>> = {}): Record<string, unknown> {
  return {
    id: 'act-1',
    code: 'A1000',
    name: 'Mobilise',
    type: 'TASK',
    durationMinutes: 2400,
    calendarId: 'cal-1',
    parentId: null,
    constraintType: null,
    constraintDate: null,
    visualStart: null,
    earlyStart: new Date(Date.UTC(2026, 1, 2)),
    earlyFinish: new Date(Date.UTC(2026, 1, 6)),
    lateStart: null,
    lateFinish: null,
    totalFloatMinutes: 480,
    // NOT NULL on the real table (default 0), so every row the service reads has one.
    laneIndex: 0,
    swimlaneId: null,
    secondaryConstraintType: null,
    secondaryConstraintDate: null,
    scheduleAsLateAsPossible: false,
    status: 'NOT_STARTED',
    percentComplete: 0,
    percentCompleteType: 'DURATION',
    physicalPercentComplete: null,
    actualStart: null,
    actualFinish: null,
    remainingDurationMinutes: null,
    suspendDate: null,
    resumeDate: null,
    expectedFinish: null,
    ...overrides,
  };
}

/** A stored calendar-with-exceptions row (Mon–Fri, one dated holiday exception). */
function calendarRow(scope: 'ORG' | 'PROJECT' = 'PROJECT'): Record<string, unknown> {
  return {
    id: 'cal-1',
    name: 'Site 5-Day',
    // The ADR-0053 tier, emitted to the file as `clndr_type` so an export→import round trip keeps it.
    scope,
    // Eight worked hours a day (ADR-0068), emitted to the file as `day_hr_cnt`.
    hoursPerDayMinutes: 480,
    shifts: [0, 1, 2, 3, 4].map((weekday) => ({ weekday, startMinute: 480, endMinute: 960 })),
    exceptions: [
      {
        startDate: new Date(Date.UTC(2026, 0, 1)),
        endDate: new Date(Date.UTC(2026, 0, 1)),
        label: 'New Year',
        windows: [],
      },
    ],
  };
}

describe('ExportService.exportPlan', () => {
  let organizations: { resolveScope: ReturnType<typeof vi.fn> };
  let plans: { findActiveByIdInOrg: ReturnType<typeof vi.fn> };
  let calendars: { findActiveDetailByIdsInOrg: ReturnType<typeof vi.fn> };
  let activities: {
    findAllActiveByPlan: ReturnType<typeof vi.fn>;
    findSwimlaneLanesForPlan: ReturnType<typeof vi.fn>;
  };
  let dependencies: { findAllActiveByPlan: ReturnType<typeof vi.fn> };
  let resources: { findActiveByIdsInOrg: ReturnType<typeof vi.fn> };
  let assignments: { findManyActiveByPlan: ReturnType<typeof vi.fn> };
  let swimlanes: { findManyActiveByPlan: ReturnType<typeof vi.fn> };
  let notes: {
    findActiveActivityNotesForExport: ReturnType<typeof vi.fn>;
    countActiveForPlan: ReturnType<typeof vi.fn>;
  };
  let codeTypes: {
    countActive: ReturnType<typeof vi.fn>;
    findActiveInPlan: ReturnType<typeof vi.fn>;
  };
  let logger: Pick<PinoLogger, 'info' | 'warn' | 'error'>;
  let service: ExportService;
  const member = principalWith(['interchange:export']);

  beforeEach(() => {
    organizations = {
      resolveScope: vi.fn().mockResolvedValue({ organization: { id: ORG_ID }, role: 'VIEWER' }),
    };
    plans = { findActiveByIdInOrg: vi.fn().mockResolvedValue(planRow()) };
    calendars = { findActiveDetailByIdsInOrg: vi.fn().mockResolvedValue([calendarRow()]) };
    activities = {
      findAllActiveByPlan: vi
        .fn()
        .mockResolvedValue([
          activityRow(),
          activityRow({ id: 'act-2', code: 'A1010', name: 'Design', durationMinutes: 4800 }),
        ]),
      findSwimlaneLanesForPlan: vi.fn().mockResolvedValue([]),
    };
    dependencies = {
      findAllActiveByPlan: vi
        .fn()
        .mockResolvedValue([
          { id: 'dep-1', predecessorId: 'act-1', successorId: 'act-2', type: 'FS', lagMinutes: 0 },
        ]),
    };
    resources = { findActiveByIdsInOrg: vi.fn().mockResolvedValue([]) };
    assignments = { findManyActiveByPlan: vi.fn().mockResolvedValue([]) };
    swimlanes = { findManyActiveByPlan: vi.fn().mockResolvedValue([]) };
    notes = {
      findActiveActivityNotesForExport: vi.fn().mockResolvedValue({ notes: [], truncated: false }),
      countActiveForPlan: vi.fn().mockResolvedValue(0),
    };
    codeTypes = {
      countActive: vi.fn().mockResolvedValue(0),
      findActiveInPlan: vi.fn().mockResolvedValue(null),
    };
    logger = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

    service = new ExportService(
      organizations as unknown as OrganizationsService,
      plans as unknown as PlanRepository,
      calendars as unknown as CalendarRepository,
      activities as unknown as ActivityRepository,
      dependencies as unknown as DependencyRepository,
      resources as unknown as ResourceRepository,
      assignments as unknown as ResourceAssignmentRepository,
      swimlanes as unknown as SwimlaneRepository,
      notes as unknown as NoteRepository,
      codeTypes as unknown as CodeTypeRepository,
      logger as unknown as PinoLogger,
    );
  });

  it('assembles a plan into re-importable XER bytes with the report counts (happy path)', async () => {
    const { bytes, filename, report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');

    expect(report.detectedFormat).toBe('XER');
    expect(report.mapped).toMatchObject({ activities: 2, relationships: 1, calendars: 1 });
    // The bytes round-trip: re-importing the exported file recovers the activity codes + the FS edge.
    const reimport = importSchedule({ content: bytes, filename });
    expect(reimport.ok).toBe(true);
    if (reimport.ok) {
      expect(reimport.graph.activities.map((a) => a.code).sort()).toEqual(['A1000', 'A1010']);
      expect(reimport.graph.dependencies).toHaveLength(1);
      expect(reimport.graph.dependencies[0]?.type).toBe('FS');
    }
  });

  /** The seam the pure package cannot test: the rows' swimlane columns reach the file (swimlanes M4-T5). */
  it('writes swimlanes off the rows: live membership and its lane, not a deleted swimlane', async () => {
    plans.findActiveByIdInOrg.mockResolvedValue(planRow({ swimlaneSource: 'MANUAL' }));
    swimlanes.findManyActiveByPlan.mockResolvedValue([
      { id: 'sl-1', name: 'North' },
      { id: 'sl-2', name: 'South' },
    ]);
    activities.findAllActiveByPlan.mockResolvedValue([
      activityRow({ swimlaneId: 'sl-1' }),
      // Kept membership of a swimlane that is no longer active: drawn in "No swimlane".
      activityRow({ id: 'act-2', code: 'A1010', name: 'Design', swimlaneId: 'sl-gone' }),
    ]);
    activities.findSwimlaneLanesForPlan.mockResolvedValue([
      { activityId: 'act-1', swimlaneId: 'sl-1', laneIndex: 4 },
      // A row against another swimlane than the one it is in is stale and is not written.
      { activityId: 'act-1', swimlaneId: 'sl-2', laneIndex: 9 },
      { activityId: 'act-2', swimlaneId: 'sl-gone', laneIndex: 1 },
    ]);

    const { bytes, filename } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    const reimport = importSchedule({ content: bytes, filename });
    if (!reimport.ok) throw new Error('reimport failed');
    expect(reimport.graph.plan.swimlaneSource).toBe('MANUAL');
    expect(reimport.graph.swimlanes?.map((s) => s.name)).toEqual(['North', 'South']);
    const byCode = new Map(reimport.graph.activities.map((a) => [a.code, a]));
    expect(byCode.get('A1000')).toMatchObject({ swimlaneKey: 'swimlane:1', swimlaneLane: 4 });
    expect(byCode.get('A1010')?.swimlaneKey ?? null).toBeNull();
  });

  it('logs when the swimlane read reaches the limit, so a clipped list is not silent', async () => {
    plans.findActiveByIdInOrg.mockResolvedValue(planRow({ swimlaneSource: 'MANUAL' }));
    swimlanes.findManyActiveByPlan.mockResolvedValue(
      Array.from({ length: 100 }, (_, i) => ({ id: `sl-${String(i)}`, name: `Lane ${String(i)}` })),
    );
    await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    expect(logger.warn).toHaveBeenCalledWith(
      expect.objectContaining({ limit: 100 }),
      expect.stringContaining('swimlane limit'),
    );
  });

  it('reads notes once, scoped and capped, and exports those of live activities only', async () => {
    notes.findActiveActivityNotesForExport.mockResolvedValue({
      notes: [
        { activityId: 'act-1', body: 'first' },
        { activityId: 'gone', body: 'on an activity not in the graph' },
        { activityId: 'act-2', body: 'second' },
      ],
      truncated: false,
    });
    notes.countActiveForPlan.mockImplementation((_org: string, _plan: string, kind: string) =>
      kind === 'PLAN' ? 2 : 3,
    );
    const { bytes, report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');

    // One read of the activity notes, org- and plan-scoped, one past the ceiling.
    expect(notes.findActiveActivityNotesForExport).toHaveBeenCalledExactlyOnceWith(
      ORG_ID,
      PLAN_ID,
      { maxNotes: MAX_NOTES, maxBytes: EXPORT_NOTES_MAX_BYTES },
    );
    expect(report.mapped.notes).toBe(2);
    expect(report.drops.map((d) => d.detail)).toContain(
      '2 plan notes were not written to the exported file',
    );
    // Not over the ceiling, so no second count of activity notes was needed.
    expect(notes.countActiveForPlan).not.toHaveBeenCalledWith(ORG_ID, PLAN_ID, 'ACTIVITY');
    const back = importSchedule({ content: bytes, filename: 'x.xer' });
    expect(back.ok && back.graph.notes?.map((n) => n.body)).toEqual(['first', 'second']);
  });

  it('applies the ceiling and reports how many activity notes it left out', async () => {
    notes.findActiveActivityNotesForExport.mockResolvedValue({
      notes: Array.from({ length: MAX_NOTES }, (_, i) => ({
        activityId: 'act-1',
        body: `n${String(i)}`,
      })),
      truncated: true,
    });
    notes.countActiveForPlan.mockImplementation((_org: string, _plan: string, kind: string) =>
      kind === 'PLAN' ? 0 : MAX_NOTES + 7,
    );
    const { report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'mspdi');
    expect(report.mapped.notes).toBe(MAX_NOTES);
    expect(report.drops.map((d) => d.detail)).toContain(
      '7 activity notes were not written to the exported file',
    );
  });

  it('derives a safe download filename from the plan name (slugified)', async () => {
    const { filename } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    expect(filename).toBe('riverside-phase-1.xer');
  });

  it('exports an empty plan (no activities/dependencies/calendars) as a valid file (CQ-5)', async () => {
    plans.findActiveByIdInOrg.mockResolvedValue(planRow({ calendarId: null }));
    activities.findAllActiveByPlan.mockResolvedValue([]);
    dependencies.findAllActiveByPlan.mockResolvedValue([]);
    calendars.findActiveDetailByIdsInOrg.mockResolvedValue([]);

    const { bytes, report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    expect(report.mapped).toMatchObject({ activities: 0, relationships: 0, calendars: 0 });
    const reimport = importSchedule({ content: bytes, filename: 'empty.xer' });
    expect(reimport.ok).toBe(true);
    if (reimport.ok) expect(reimport.graph.activities).toHaveLength(0);
  });

  /**
   * **The seam the pure package structurally cannot test** (one-planning-surface M-G; layout-interchange
   * M3).
   *
   * `packages/interchange` proves the mapper and the emitter from fixtures. If THIS service did not copy
   * `visual_start` and `lane_index` off the row, every one of those tests would stay green while a real
   * export wrote no layout and reported nothing. So the finding and the file are asserted end to end,
   * from database rows through the real graph assembly, mapper and emitter, in both formats.
   */
  it('carries the placement and the row off the row: XER writes them, MSPDI reports the drop', async () => {
    activities.findAllActiveByPlan.mockResolvedValue([
      activityRow({ visualStart: new Date(Date.UTC(2026, 1, 9)), laneIndex: 3 }),
      activityRow({ id: 'act-2', code: 'A1010', name: 'Design', laneIndex: 1 }),
    ]);

    const xer = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    // ONE of the two rows is placed — so the count proves the field was READ, not merely that the
    // finding fires whenever any activity exists.
    expect(xer.report.approximations.map((f) => f.detail)).toContain(
      '1 hand-placed start(s) and 2 lane(s) are in the file for SchedulePoint to read back; P6 and other tools show every activity at its calculated dates',
    );
    const text = Buffer.from(xer.bytes).toString('utf8');
    expect(text).toMatch(/^%R\t1\t1\t[^\t]*\t\t\t2026-02-09\t$/m);
    expect(text).toMatch(/^%R\t2\t1\t[^\t]*\t\t3\t\t$/m);
    expect(text).toMatch(/^%R\t2\t2\t[^\t]*\t\t1\t\t$/m);

    const mspdi = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'mspdi');
    expect(mspdi.report.drops.map((f) => f.detail)).toContain(
      '1 activity(ies) carry a hand-placed start, which is not written to the exported file',
    );
  });

  /**
   * **FC-7 through the real service.** A placement adds one row to the layout tables and changes no
   * other byte of the file: the scheduling tables are what a planner hands to P6.
   */
  it('a placement changes the layout tables and nothing else in the XER', async () => {
    activities.findAllActiveByPlan.mockResolvedValue([activityRow()]);
    const plain = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');

    activities.findAllActiveByPlan.mockResolvedValue([
      activityRow({ visualStart: new Date(Date.UTC(2026, 1, 9)) }),
    ]);
    const placed = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');

    const withoutLayout = (bytes: Uint8Array): string =>
      Buffer.from(bytes)
        .toString('utf8')
        .replace(/%T\t(UDFTYPE|UDFVALUE)\n[\s\S]*?(?=%T\t|%E)/g, '');
    expect(withoutLayout(placed.bytes)).toBe(withoutLayout(plain.bytes));
    // Not vacuous: the two files do differ, in the layout tables.
    expect(Buffer.from(placed.bytes).equals(Buffer.from(plain.bytes))).toBe(false);
  });

  it('reports nothing about placements for a plan nobody has hand-placed, in either format (M-G)', async () => {
    activities.findAllActiveByPlan.mockResolvedValue([
      activityRow(),
      activityRow({ id: 'act-2', code: 'A1010' }),
    ]);

    for (const format of ['xer', 'mspdi'] as const) {
      const { report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, format);
      const all = [...report.approximations, ...report.drops].map((f) => f.detail);
      expect(all.filter((d) => d.includes('hand-placed'))).toEqual([]);
    }
  });

  it('exports constraints, progress and resources (M4c) rather than dropping them', async () => {
    activities.findAllActiveByPlan.mockResolvedValue([
      activityRow({ constraintType: 'SNET', constraintDate: new Date(Date.UTC(2026, 1, 1)) }),
      activityRow({ id: 'act-2', code: 'A1010', status: 'IN_PROGRESS', percentComplete: 50 }),
    ]);
    resources.findActiveByIdsInOrg.mockResolvedValue([
      {
        id: 'res-1',
        name: 'Crew',
        code: 'CREW-A',
        kind: 'LABOUR',
        calendarId: null,
        costPerUnit: null,
        maxUnitsPerHour: null,
      },
    ]);
    assignments.findManyActiveByPlan.mockResolvedValue([
      {
        id: 'asg-1',
        activityId: 'act-1',
        resourceId: 'res-1',
        budgetedUnits: new Prisma.Decimal(40),
        unitsPerHour: null,
        isDriving: true,
        actualUnits: new Prisma.Decimal(0),
      },
    ]);

    const { bytes, report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');
    // M4c serialises these categories, so they are NO LONGER reported as drops.
    const dropEntities = report.drops.map((d) => d.entity);
    expect(dropEntities).not.toContain('constraint');
    expect(dropEntities).not.toContain('resource');
    expect(dropEntities).not.toContain('assignment');

    // And they survive a round trip through the exported file.
    const reimport = importSchedule({ content: bytes, filename: 'rich.xer' });
    expect(reimport.ok).toBe(true);
    if (reimport.ok) {
      expect(reimport.graph.activities.some((a) => a.constraintType === 'SNET')).toBe(true);
      expect(reimport.graph.resources).toHaveLength(1);
      expect(reimport.graph.assignments).toHaveLength(1);
    }
  });

  it('422s an unsupported format before any read (EXPORT_UNSUPPORTED_FORMAT)', async () => {
    // `xer` and `mspdi` are supported (M4a/M4b); `csv` is not an interchange format.
    const error = await service
      .exportPlan(member, ORG_SLUG, PLAN_ID, 'csv')
      .then(() => null)
      .catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect((error as ValidationError).details).toMatchObject({
      reason: EXPORT_ERROR.UNSUPPORTED_FORMAT,
    });
    expect(organizations.resolveScope).not.toHaveBeenCalled();
    expect(plans.findActiveByIdInOrg).not.toHaveBeenCalled();
  });

  it('404s when the plan is not in the caller’s org (anti-IDOR)', async () => {
    plans.findActiveByIdInOrg.mockResolvedValue(null);
    await expect(service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer')).rejects.toBeInstanceOf(
      NotFoundError,
    );
  });

  it('propagates the 404 when the caller is not a member of the org (anti-IDOR)', async () => {
    organizations.resolveScope.mockRejectedValue(new NotFoundError('Organisation not found.'));
    await expect(service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer')).rejects.toBeInstanceOf(
      NotFoundError,
    );
    expect(plans.findActiveByIdInOrg).not.toHaveBeenCalled();
  });

  // ADR-0210 D13: no export writes P6 activity codes yet, and the report must say so rather than lose them
  // silently (ADR-0050). Regression for the gap found at the epic's gate pass on 2026-10-31.
  it.each(['xer', 'mspdi'] as const)(
    'reports the codes and a code swimlane source it does not write (%s)',
    async (format) => {
      plans.findActiveByIdInOrg.mockResolvedValue(
        planRow({ swimlaneSource: 'ACTIVITY_CODE', swimlaneCodeTypeId: 'type-area' }),
      );
      codeTypes.countActive.mockResolvedValue(3);
      codeTypes.findActiveInPlan.mockResolvedValue({ id: 'type-area', name: 'Area' });

      const { report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, format);

      expect(codeTypes.countActive).toHaveBeenCalledWith(ORG_ID, PLAN_ID);
      expect(codeTypes.findActiveInPlan).toHaveBeenCalledWith('type-area', PLAN_ID, ORG_ID);
      const details = report.drops.map((finding) => finding.detail);
      expect(details).toContain(
        '3 code type(s) and the values set on activities were not written to the exported file',
      );
      expect(details).toContain(
        "the plan's swimlanes come from the code Area, which is not written; the exported file has no swimlanes made from it",
      );
    },
  );

  it('reports nothing about codes for a plan that holds none, and reads no code source', async () => {
    const { report } = await service.exportPlan(member, ORG_SLUG, PLAN_ID, 'xer');

    expect(codeTypes.findActiveInPlan).not.toHaveBeenCalled();
    const all = [...report.drops, ...report.approximations, ...report.repairs];
    expect(all.filter((finding) => /code type|from the code/.test(finding.detail))).toEqual([]);
  });

  it('403s a principal lacking interchange:export (defence in depth, before the plan read)', async () => {
    const noCap = principalWith([]);
    await expect(service.exportPlan(noCap, ORG_SLUG, PLAN_ID, 'xer')).rejects.toBeInstanceOf(
      ForbiddenError,
    );
    expect(plans.findActiveByIdInOrg).not.toHaveBeenCalled();
  });
});

describe('slugify', () => {
  it('lowercases, collapses non-alphanumerics to single dashes, and trims', () => {
    expect(slugify('Riverside Phase 1!!')).toBe('riverside-phase-1');
    expect(slugify('  --Weird__Name--  ')).toBe('weird-name');
  });

  it('falls back to "plan" for an empty/symbol-only name', () => {
    expect(slugify('!!!')).toBe('plan');
    expect(slugify('')).toBe('plan');
  });
});
