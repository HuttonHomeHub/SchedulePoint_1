import { type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { configureHttpApp } from '../src/app-setup';
import type { PrismaService } from '../src/prisma/prisma.service';

import { clearDomainData } from './audit-reset';

/**
 * End-to-end tests for the organisation overview (`GET .../overview`) — the screen every
 * sign-in lands on.
 *
 * **The case this file exists for is "ranks a plan by its newest activity".** The ordering
 * key is `GREATEST(plan, newest activity, newest dependency)` and not `plans.updated_at`,
 * because editing an activity does not stamp its plan (spec §0.1). That is unprovable
 * anywhere but here: the query is raw SQL, so a unit test with a mocked repository asserts
 * the mapping and never the ordering, and the structural spec reads the text and cannot
 * make Postgres answer. This case builds the exact situation — a plan created early and
 * edited late, against a plan created late and never touched — and fails against the naive
 * ordering.
 *
 * The other half is the section-omission matrix across all four roles: the two attention
 * counts are OMITTED for readers who may not see them rather than sent as `0`, because a
 * zero is a fact about the organisation and an absence is a fact about the reader.
 */
const hasDatabase = Boolean(process.env.DATABASE_URL);
const ORIGIN = 'http://localhost:5173';
const PASSWORD = 'correct-horse-battery';

interface Actor {
  agent: ReturnType<typeof request.agent>;
  userId: string;
}

interface OverviewBody {
  organisationName: string;
  isNewOrganisation: boolean;
  hasPlans: boolean;
  recentlyChanged: Array<{
    planId: string;
    planName: string;
    projectName: string;
    clientName: string;
    status: string;
    changedAt: string;
    scheduleComputedAt: string | null;
    editedSinceCalculated: boolean;
    changedBy: { kind: string; name?: string };
  }>;
  recentPlans: Array<{
    planId: string;
    planName: string;
    projectName: string;
    clientName: string;
  }>;
  attention: {
    heldLocks: Array<{ planId: string; planName: string; requestedBy: { kind: string } | null }>;
    liveInvitationCount?: number;
    expiredInvitationCount?: number;
    expiringDeletedCount?: number;
  };
  planStanding?: Array<{
    planId: string;
    planName: string;
    projectName: string;
    clientName: string;
    status: string;
    activityCount: number;
    projectFinish: string | null;
    scheduleComputedAt: string | null;
    editedSinceCalculated: boolean;
    baselineMovement:
      | { kind: 'MOVED'; workingDays: number; baselineFinish: string; baselineName: string }
      | { kind: 'UNCHANGED'; baselineFinish: string; baselineName: string }
      | { kind: 'NOT_ASSESSABLE'; reason: string };
    flags: Record<string, number>;
  }>;
}

describe.skipIf(!hasDatabase)('Organisation overview API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    process.env.LOG_LEVEL ??= 'silent';
    const { AppModule } = await import('../src/app.module');
    const { PrismaService: Token } = await import('../src/prisma/prisma.service');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({
      bufferLogs: false,
      bodyParser: false,
    });
    configureHttpApp(app as NestExpressApplication);
    await app.init();
    prisma = app.get(Token);
  });

  afterAll(async () => {
    await app?.close();
  });

  beforeEach(async () => {
    // The shared-database teardown order (TECH_DEBT #119): link tables and `activities`
    // before `plans`, whatever this spec itself creates.
    // **The shared list, not a private copy** (`docs/TECH_DEBT.md` #119a). This hand-rolled its own
    // sweep and omitted `plan_shares`, so `plan.deleteMany()` died on `plan_shares_plan_id_fkey`
    // whenever a Playwright run left a share behind on the same database — the failure that took all
    // 45 of `activities.e2e-spec.ts` down. `clearDomainData` is a strict superset in the same
    // deepest-first order, ending identically, and it handles the append-only audit triggers itself.
    await clearDomainData(prisma);
  });

  const server = () => app.getHttpServer();
  const OVERVIEW = '/api/v1/organizations/acme/overview';

  async function signUp(email: string): Promise<Actor> {
    const agent = request.agent(server());
    const res = await agent
      .post('/api/auth/sign-up/email')
      .set('Origin', ORIGIN)
      .send({ name: email.split('@')[0], email, password: PASSWORD })
      .expect(200);
    return { agent, userId: (res.body as { user: { id: string } }).user.id };
  }

  async function adminWithOrg(): Promise<{ actor: Actor; orgId: string }> {
    const actor = await signUp('admin@example.com');
    const res = await actor.agent.post('/api/v1/organizations').send({ name: 'Acme' }).expect(201);
    return { actor, orgId: res.body.data.id as string };
  }

  async function memberWith(
    orgId: string,
    role: 'PLANNER' | 'CONTRIBUTOR' | 'VIEWER',
    email: string,
  ): Promise<Actor> {
    const actor = await signUp(email);
    await prisma.orgMember.create({ data: { organizationId: orgId, userId: actor.userId, role } });
    return actor;
  }

  async function createPlan(actor: Actor, name: string, clientName = 'Northgate'): Promise<string> {
    const client = await actor.agent
      .post('/api/v1/organizations/acme/clients')
      .send({ name: clientName })
      .expect(201);
    const project = await actor.agent
      .post(`/api/v1/organizations/acme/clients/${client.body.data.id}/projects`)
      .send({ name: `${name} project` })
      .expect(201);
    const plan = await actor.agent
      .post(`/api/v1/organizations/acme/projects/${project.body.data.id}/plans`)
      .send({ name, plannedStart: '2026-01-01' })
      .expect(201);
    return plan.body.data.id as string;
  }

  async function fetchOverview(actor: Actor, recentPlanIds: string[] = []): Promise<OverviewBody> {
    const query = recentPlanIds.map((id) => `recentPlanIds=${id}`).join('&');
    const res = await actor.agent.get(query ? `${OVERVIEW}?${query}` : OVERVIEW).expect(200);
    return res.body.data as OverviewBody;
  }

  /**
   * R1 — "are these figures current?" — proved BOTH WAYS against a real recalculation.
   *
   * A marker that never clears is indistinguishable from a marker that is always on, so asserting
   * only that an edited plan reports `editedSinceCalculated` would pass against a field hard-wired
   * to `true`. The recalculation has to actually turn it off.
   *
   * It needs a real database because the whole signal rests on a property of the WRITE path:
   * `stampScheduleComputedAt` stamps `schedule_computed_at` and deliberately does not touch
   * `plans.updated_at` (ADR-0022; pinned structurally by
   * `schedule/stamp-no-user-columns.structural.spec.ts`). A mocked repository would agree with
   * whatever it was handed and could not be wrong about a column it never wrote.
   */
  describe('freshness (R1)', () => {
    it('reports never-calculated as a null cursor, not as edited-since', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Never calculated');
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/edit-lock`)
        .send({})
        // **200, not 201.** Acquiring the pen is an idempotent upsert of a lease, so
        // `PlanLockController` declares `@HttpCode(HttpStatus.OK)` and says so in its own
        // `@ApiOkResponse` description. These two cases shipped in M2 asserting 201 — a status
        // read from memory rather than from the controller — so they could never have passed,
        // and the red was misattributed to an environment difference before anybody opened the
        // file. ADR-0076 Class 3, and a reminder that "it fails on the clean tree too" proves the
        // failure pre-dates the change, not that it is somebody else's.
        .expect(200);
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name: 'Pour slab', code: 'A0001', durationDays: 5 })
        .expect(201);

      const row = (await fetchOverview(actor)).recentlyChanged.find((r) => r.planId === planId);

      expect(row?.scheduleComputedAt).toBeNull();
      // Not "edited since" — there is no since. Two different facts, and the row says which.
      expect(row?.editedSinceCalculated).toBe(false);
    });

    it('flips to edited-since on an activity edit, and back on a recalculation', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Recalculated then edited');
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/edit-lock`)
        .send({})
        // **200, not 201.** Acquiring the pen is an idempotent upsert of a lease, so
        // `PlanLockController` declares `@HttpCode(HttpStatus.OK)` and says so in its own
        // `@ApiOkResponse` description. These two cases shipped in M2 asserting 201 — a status
        // read from memory rather than from the controller — so they could never have passed,
        // and the red was misattributed to an environment difference before anybody opened the
        // file. ADR-0076 Class 3, and a reminder that "it fails on the clean tree too" proves the
        // failure pre-dates the change, not that it is somebody else's.
        .expect(200);
      const activity = await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name: 'Pour slab', code: 'A0001', durationDays: 5 })
        .expect(201);
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/schedule/recalculate`)
        .send({})
        .expect(200);

      const rowOf = async () =>
        (await fetchOverview(actor)).recentlyChanged.find((r) => r.planId === planId);

      const calculated = await rowOf();
      expect(calculated?.scheduleComputedAt).not.toBeNull();
      expect(calculated?.editedSinceCalculated).toBe(false);

      // An ordinary activity edit — the commonest way a plan's dates go stale.
      await actor.agent
        .patch(`/api/v1/organizations/acme/activities/${activity.body.data.id}`)
        .send({ durationDays: 9, version: activity.body.data.version })
        .expect(200);

      const edited = await rowOf();
      expect(edited?.editedSinceCalculated).toBe(true);

      // And a recalculation clears it. WITHOUT this the assertion above passes against a field
      // hard-wired to `true`, and the landing would carry a warning nobody could ever remove.
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/schedule/recalculate`)
        .send({})
        .expect(200);

      const recalculated = await rowOf();
      expect(recalculated?.editedSinceCalculated).toBe(false);
      expect(new Date(recalculated?.scheduleComputedAt ?? 0).getTime()).toBeGreaterThan(
        new Date(calculated?.scheduleComputedAt ?? 0).getTime(),
      );
    });
  });

  /**
   * "Edited since it was calculated" means a SCHEDULING INPUT changed — the overview's two sections
   * against a real database, because the signal rests on which write paths stamp
   * `plans.schedule_inputs_changed_at` and that is a property of SQL, not of a mocked repository.
   *
   * Every case recalculates first and asserts BOTH sections, since the two reads were separate
   * queries that once disagreed by construction. A lane move is the case the defect was reported
   * on; the duration, deletion and link cases keep the flag from being hard-wired to `false`.
   */
  describe('freshness is about scheduling inputs', () => {
    const API = '/api/v1/organizations/acme';
    type Json = Record<string, unknown>;
    type Versioned = { id: string; version: number };

    interface Setup {
      actor: Actor;
      planId: string;
      a: Versioned;
      b: Versioned;
    }

    const recalculate = (actor: Actor, planId: string) =>
      actor.agent.post(`${API}/plans/${planId}/schedule/recalculate`).send({}).expect(200);

    const takePen = (actor: Actor, planId: string) =>
      actor.agent.post(`${API}/plans/${planId}/edit-lock`).send({}).expect(200);

    async function addActivity(actor: Actor, planId: string, name: string, over: Json = {}) {
      const res = await actor.agent
        .post(`${API}/plans/${planId}/activities`)
        .send({ name, durationDays: 5, ...over })
        .expect(201);
      return res.body.data as Versioned;
    }

    /** What both sections say about one plan. */
    async function flags(actor: Actor, planId: string) {
      const body = await fetchOverview(actor);
      return {
        recent: body.recentlyChanged.find((r) => r.planId === planId),
        standing: body.planStanding?.find((r) => r.planId === planId),
      };
    }

    async function expectFlag(setup: Pick<Setup, 'actor' | 'planId'>, expected: boolean) {
      const { recent, standing } = await flags(setup.actor, setup.planId);
      expect(recent?.editedSinceCalculated, 'Recently changed').toBe(expected);
      expect(standing?.editedSinceCalculated, 'Where the work stands').toBe(expected);
      // **And the plan itself, which the workspace's status bar reads** (`docs/TECH_DEBT.md` #452).
      // The overview said "Edited since it was calculated" while the plan said nothing, because the
      // plan response did not carry the fact; asserting it in every case here is what keeps the
      // three readers on one rule.
      const plan = await setup.actor.agent.get(`${API}/plans/${setup.planId}`).expect(200);
      expect(
        (plan.body.data as { editedSinceCalculated: boolean }).editedSinceCalculated,
        'GET plan',
      ).toBe(expected);
    }

    /** A calculated plan: two linked activities, the pen held, nothing edited since. */
    async function calculated(): Promise<Setup> {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Calculated');
      await takePen(actor, planId);
      const a = await addActivity(actor, planId, 'Excavate');
      const b = await addActivity(actor, planId, 'Pour slab');
      await actor.agent
        .post(`${API}/plans/${planId}/dependencies`)
        .send({ predecessorId: a.id, successorId: b.id })
        .expect(201);
      await recalculate(actor, planId);
      const setup = { actor, planId, a, b };
      await expectFlag(setup, false);
      return setup;
    }

    /** An edit, then the flag it must raise; and a recalculation clears whatever it raised. */
    async function expectRaisesThenClears(setup: Setup, edit: () => Promise<unknown>) {
      await edit();
      await expectFlag(setup, true);
      await recalculate(setup.actor, setup.planId);
      await expectFlag(setup, false);
    }

    const planVersion = async (setup: Setup) =>
      (await setup.actor.agent.get(`${API}/plans/${setup.planId}`).expect(200)).body.data
        .version as number;

    it('does not flag a lane move, and the move still orders and credits Recently changed', async () => {
      const setup = await calculated();
      const before = (await flags(setup.actor, setup.planId)).recent;

      await setup.actor.agent
        .patch(`${API}/activities/${setup.a.id}`)
        .send({ laneIndex: 4, version: setup.a.version })
        .expect(200);

      await expectFlag(setup, false);
      const after = (await flags(setup.actor, setup.planId)).recent;
      // The write is still a write: `changedAt` is "was any row written" and moves with it, which is
      // what keeps the plan at the top of the list and credits the mover.
      expect(new Date(after?.changedAt ?? 0).getTime()).toBeGreaterThan(
        new Date(before?.changedAt ?? 0).getTime(),
      );
      expect(after?.changedBy).toEqual({ kind: 'MEMBER', name: 'admin' });
    });

    it('does not flag the batch lane move, or a placements batch that only changes lanes', async () => {
      const setup = await calculated();

      const moved = await setup.actor.agent
        .patch(`${API}/plans/${setup.planId}/activities/positions`)
        .send({
          positions: [
            { id: setup.a.id, laneIndex: 2, version: setup.a.version },
            { id: setup.b.id, laneIndex: 3, version: setup.b.version },
          ],
        })
        .expect(200);
      await expectFlag(setup, false);

      await setup.actor.agent
        .patch(`${API}/plans/${setup.planId}/activities/placements`)
        .send({
          placements: (moved.body.data as Versioned[]).map((row, i) => ({
            id: row.id,
            version: row.version,
            constraintType: null,
            constraintDate: null,
            visualStart: null,
            laneIndex: 6 + i,
          })),
        })
        .expect(200);
      await expectFlag(setup, false);
    });

    it('flags a placements batch that moves a constraint', async () => {
      const setup = await calculated();
      await expectRaisesThenClears(setup, () =>
        setup.actor.agent
          .patch(`${API}/plans/${setup.planId}/activities/placements`)
          .send({
            placements: [
              {
                id: setup.a.id,
                version: setup.a.version,
                constraintType: 'SNET',
                constraintDate: '2026-02-02',
                visualStart: null,
                laneIndex: null,
              },
            ],
          })
          .expect(200),
      );
    });

    it('flags a duration edit and clears on a recalculation', async () => {
      const setup = await calculated();
      await expectRaisesThenClears(setup, () =>
        setup.actor.agent
          .patch(`${API}/activities/${setup.a.id}`)
          .send({ durationDays: 9, version: setup.a.version })
          .expect(200),
      );
    });

    it('does not flag a rename, a cost edit, a steps replace, or a plan rename and currency', async () => {
      const setup = await calculated();

      const renamed = await setup.actor.agent
        .patch(`${API}/activities/${setup.a.id}`)
        .send({ name: 'Excavate and trim', budgetedExpense: 50000, version: setup.a.version })
        .expect(200);
      await expectFlag(setup, false);

      await setup.actor.agent
        .put(`${API}/activities/${setup.a.id}/steps`)
        .send({
          version: renamed.body.data.version,
          steps: [{ name: 'Rebar', weight: 1, percentComplete: 0 }],
        })
        .expect(200);
      await expectFlag(setup, false);

      // The version is read first: a request built around an awaited read would share the
      // supertest server with it and find it closed.
      const version = await planVersion(setup);
      await setup.actor.agent
        .patch(`${API}/plans/${setup.planId}`)
        .send({ name: 'Calculated, renamed', currencyCode: 'EUR', version })
        .expect(200);
      await expectFlag(setup, false);
    });

    it('does not flag an assignment curve edit, and flags a rate edit', async () => {
      const setup = await calculated();
      const crane = await setup.actor.agent
        .post(`${API}/resources`)
        .send({ name: 'Tower crane', kind: 'LABOUR' })
        .expect(201);
      // The assignment itself is an input change; the rest starts from a fresh calculation.
      const assignment = await setup.actor.agent
        .post(`${API}/activities/${setup.a.id}/assignments`)
        .send({ resourceId: crane.body.data.id, budgetedUnits: 40 })
        .expect(201);
      await expectFlag(setup, true);
      await recalculate(setup.actor, setup.planId);
      await expectFlag(setup, false);

      const row = assignment.body.data as Versioned;
      const curved = await setup.actor.agent
        .patch(`${API}/assignments/${row.id}`)
        .send({ curveType: 'FRONT_LOADED', version: row.version })
        .expect(200);
      await expectFlag(setup, false);

      await expectRaisesThenClears(setup, () =>
        setup.actor.agent
          .patch(`${API}/assignments/${row.id}`)
          .send({ unitsPerHour: 2, version: curved.body.data.version })
          .expect(200),
      );
    });

    it('flags an activity deleted after the calculation, which the old read could not see', async () => {
      const setup = await calculated();
      await expectRaisesThenClears(setup, () =>
        setup.actor.agent.delete(`${API}/activities/${setup.b.id}`).expect(200),
      );
    });

    it('flags a dependency created, updated and deleted, each from a fresh calculation', async () => {
      const setup = await calculated();
      const c = await addActivity(setup.actor, setup.planId, 'Backfill');
      await recalculate(setup.actor, setup.planId);

      let created: Versioned | undefined;
      await expectRaisesThenClears(setup, async () => {
        const res = await setup.actor.agent
          .post(`${API}/plans/${setup.planId}/dependencies`)
          .send({ predecessorId: setup.b.id, successorId: c.id })
          .expect(201);
        created = res.body.data as Versioned;
      });

      await expectRaisesThenClears(setup, () =>
        setup.actor.agent
          .patch(`${API}/dependencies/${created!.id}`)
          .send({ lagDays: 2, version: created!.version })
          .expect(200),
      );

      await expectRaisesThenClears(setup, () =>
        setup.actor.agent.delete(`${API}/dependencies/${created!.id}`).expect(204),
      );
    });

    it('flags the data date and the critical-path definition, which are plan inputs', async () => {
      const setup = await calculated();

      const patchPlan = async (body: Json) => {
        const version = await planVersion(setup);
        return setup.actor.agent
          .patch(`${API}/plans/${setup.planId}`)
          .send({ ...body, version })
          .expect(200);
      };
      await expectRaisesThenClears(setup, () => patchPlan({ plannedStart: '2026-01-05' }));
      await expectRaisesThenClears(setup, () =>
        patchPlan({ criticalPathDefinition: 'LONGEST_PATH' }),
      );
    });

    it('flags both plans when a cross-plan link joins them', async () => {
      const setup = await calculated();
      const client = await setup.actor.agent
        .post(`${API}/clients`)
        .send({ name: 'Second client' })
        .expect(201);
      const project = await setup.actor.agent
        .post(`${API}/clients/${client.body.data.id}/projects`)
        .send({ name: 'Second project' })
        .expect(201);
      const other = await setup.actor.agent
        .post(`${API}/projects/${project.body.data.id}/plans`)
        .send({ name: 'Downstream', plannedStart: '2026-01-01' })
        .expect(201);
      const otherId = other.body.data.id as string;
      await takePen(setup.actor, otherId);
      const downstream = await addActivity(setup.actor, otherId, 'Fit out');
      await recalculate(setup.actor, otherId);
      await expectFlag({ actor: setup.actor, planId: otherId }, false);

      await setup.actor.agent
        .post(`${API}/cross-plan-dependencies`)
        .send({ predecessorActivityId: setup.a.id, successorActivityId: downstream.id })
        .expect(201);

      await expectFlag(setup, true);
      await expectFlag({ actor: setup.actor, planId: otherId }, true);
    });
  });

  describe('the ordering key', () => {
    it('ranks a plan by its newest activity, not by plans.updated_at', async () => {
      const { actor } = await adminWithOrg();

      // `stale` is created FIRST and never touched again at plan level. `fresh` is created
      // SECOND, so a `plans.updated_at` ordering puts `fresh` on top and looks right.
      const stalePlanId = await createPlan(actor, 'Worked in all morning', 'Client A');
      const freshPlanId = await createPlan(actor, 'Renamed last week', 'Client B');

      // Now edit an activity inside the OLDER plan. This does not stamp `plans.updated_at`
      // — which is the whole finding — so only a `GREATEST(...)` ordering notices.
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${stalePlanId}/activities`)
        .send({ name: 'Excavate' })
        .expect(201);

      const overview = await fetchOverview(actor);

      // Against a naive ordering this array is [fresh, stale] and every value in it is real.
      expect(overview.recentlyChanged.map((row) => row.planId)).toEqual([stalePlanId, freshPlanId]);
    });

    it('ranks a plan that has never had an activity by its own row', async () => {
      // The plan-created-only case: both laterals return nothing, so `GREATEST` falls back
      // to `p.updated_at` through the `epoch` coalesce. A `GREATEST` over NULLs would
      // return NULL and drop the plan off the screen entirely.
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Untouched');

      const overview = await fetchOverview(actor);

      expect(overview.recentlyChanged).toHaveLength(1);
      expect(overview.recentlyChanged[0]?.planId).toBe(planId);
      expect(overview.recentlyChanged[0]?.changedAt).toEqual(expect.any(String));
    });

    it('carries the plan’s project and client so a row can say where it is', async () => {
      const { actor } = await adminWithOrg();
      await createPlan(actor, 'Substructure', 'Riverside Developments');

      const overview = await fetchOverview(actor);

      expect(overview.recentlyChanged[0]).toMatchObject({
        planName: 'Substructure',
        projectName: 'Substructure project',
        clientName: 'Riverside Developments',
        status: 'DRAFT',
      });
    });

    it('leaves archived and deleted plans off the list', async () => {
      const { actor } = await adminWithOrg();
      const keptId = await createPlan(actor, 'Kept', 'Client A');
      const archivedId = await createPlan(actor, 'Archived', 'Client B');
      const deletedId = await createPlan(actor, 'Deleted', 'Client C');

      await prisma.plan.update({ where: { id: archivedId }, data: { status: 'ARCHIVED' } });
      await actor.agent.delete(`/api/v1/organizations/acme/plans/${deletedId}`).expect(204);

      const overview = await fetchOverview(actor);

      expect(overview.recentlyChanged.map((row) => row.planId)).toEqual([keptId]);
    });
  });

  describe('attribution', () => {
    it('names the member who made the change', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');

      await planner.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name: 'Excavate' })
        .expect(201);

      const overview = await fetchOverview(actor);

      expect(overview.recentlyChanged[0]?.changedBy).toEqual({ kind: 'MEMBER', name: 'planner' });
    });

    it('reports a departed member as FORMER_MEMBER rather than a name', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');
      await planner.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name: 'Excavate' })
        .expect(201);

      // They leave. The `updated_by` stamp stays — attribution outlives membership.
      await prisma.orgMember.deleteMany({
        where: { organizationId: orgId, userId: planner.userId },
      });

      const overview = await fetchOverview(actor);

      // Resolved through membership, never through `users` — which is what stops this
      // endpoint turning any user id in the system into a display name.
      expect(overview.recentlyChanged[0]?.changedBy).toEqual({ kind: 'FORMER_MEMBER' });
    });
  });

  describe('a removed member (#436)', () => {
    it('is not named once the member is removed through the members endpoint', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');
      await planner.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name: 'Excavate' })
        .expect(201);
      expect((await fetchOverview(actor)).recentlyChanged[0]?.changedBy).toEqual({
        kind: 'MEMBER',
        name: 'planner',
      });

      // The real removal path soft-deletes `org_members`; the row survives with `deleted_at` set,
      // which is the state the name lookup used to ignore.
      const member = await prisma.orgMember.findFirstOrThrow({
        where: { organizationId: orgId, userId: planner.userId },
      });
      await actor.agent.delete(`/api/v1/organizations/acme/members/${member.id}`).expect(204);

      expect((await fetchOverview(actor)).recentlyChanged[0]?.changedBy).toEqual({
        kind: 'FORMER_MEMBER',
      });
    });
  });

  describe('the section-omission matrix', () => {
    it('sends the invitation count to an Org Admin', async () => {
      const { actor } = await adminWithOrg();
      await createPlan(actor, 'Tower B');
      await actor.agent
        .post('/api/v1/organizations/acme/invitations')
        .send({ email: 'newcomer@example.com', role: 'PLANNER' })
        .expect(201);

      const overview = await fetchOverview(actor);

      expect(overview.attention.liveInvitationCount).toBe(1);
      expect(overview.attention.expiredInvitationCount).toBe(0);
    });

    /**
     * FC-6: the two numbers on the landing agree with the list the landing sends you to.
     *
     * **This is the defect the product owner reported**, in its general form: "1 invitation
     * pending" on the landing beside a Members page that showed nothing. It needs a real database
     * because the four row kinds are distinguished by columns, and a mocked repository would agree
     * with whatever the service asked it for.
     *
     * Two of the four are unreachable through the API and are written directly, which is stated
     * rather than hidden: `expiresAt` is fixed at seven days by `INVITATION_TTL_MS`, and a
     * soft-deleted invitation has no endpoint at all. Both are real states of the table — the
     * expired one is reached by nothing more exotic than a week passing.
     */
    it('agrees with the list: live + expired equals what GET …/invitations returns', async () => {
      const { actor } = await adminWithOrg();

      const invite = async (email: string) => {
        const response = await actor.agent
          .post('/api/v1/organizations/acme/invitations')
          .send({ email, role: 'PLANNER' })
          .expect(201);
        return response.body.data.id as string;
      };

      const liveOne = await invite('live-one@example.com');
      const liveTwo = await invite('live-two@example.com');
      const expiredId = await invite('expired@example.com');
      const revokedId = await invite('revoked@example.com');
      const deletedId = await invite('deleted@example.com');

      // Aged past its lease. Still PENDING, because nothing reaps it — which is exactly why it
      // was being counted as something a reader could chase.
      await prisma.invitation.update({
        where: { id: expiredId },
        data: { expiresAt: new Date(Date.now() - 60_000) },
      });
      await actor.agent.delete(`/api/v1/organizations/acme/invitations/${revokedId}`).expect(204);
      await prisma.invitation.update({
        where: { id: deletedId },
        data: { deletedAt: new Date() },
      });

      const overview = await fetchOverview(actor);
      const list = await actor.agent.get('/api/v1/organizations/acme/invitations').expect(200);
      const listed = list.body.data as Array<{ id: string }>;

      // Each addend is correct, not merely their sum — a sum can be right for two wrong reasons.
      expect(overview.attention.liveInvitationCount).toBe(2);
      expect(overview.attention.expiredInvitationCount).toBe(1);
      expect(
        overview.attention.liveInvitationCount! + overview.attention.expiredInvitationCount!,
      ).toBe(listed.length);

      // And the revoked and soft-deleted rows are in NEITHER number and NEITHER list. Named
      // explicitly rather than left to the arithmetic: the soft-deleted one is the case that WAS
      // counted and never listed, so a test that only checks the total would pass against a
      // version that miscounts it and miscounts something else by one the other way.
      const listedIds = listed.map((row) => row.id).sort();
      expect(listedIds).toEqual([expiredId, liveOne, liveTwo].sort());
      expect(listedIds).not.toContain(revokedId);
      expect(listedIds).not.toContain(deletedId);
    });

    it('omits the invitation count entirely for a Planner', async () => {
      const { actor, orgId } = await adminWithOrg();
      await createPlan(actor, 'Tower B');
      await actor.agent
        .post('/api/v1/organizations/acme/invitations')
        .send({ email: 'newcomer@example.com', role: 'PLANNER' })
        .expect(201);
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');

      const overview = await fetchOverview(planner);

      // Omitted, not zeroed. Sending `0` would tell a Planner there is an answer they may
      // not have, which is exactly the leak the omission exists to close.
      expect(overview.attention).not.toHaveProperty('liveInvitationCount');
      expect(overview.attention).not.toHaveProperty('expiredInvitationCount');
    });

    it('omits both counts for a Viewer and a Contributor', async () => {
      const { actor, orgId } = await adminWithOrg();
      await createPlan(actor, 'Tower B');
      const viewer = await memberWith(orgId, 'VIEWER', 'viewer@example.com');
      const contributor = await memberWith(orgId, 'CONTRIBUTOR', 'contributor@example.com');

      for (const reader of [viewer, contributor]) {
        const overview = await fetchOverview(reader);
        expect(overview.attention).not.toHaveProperty('liveInvitationCount');
        expect(overview.attention).not.toHaveProperty('expiredInvitationCount');
        expect(overview.attention).not.toHaveProperty('expiringDeletedCount');
      }
    });

    it('still serves the hierarchy read to every role', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');
      const contributor = await memberWith(orgId, 'CONTRIBUTOR', 'contributor@example.com');
      const viewer = await memberWith(orgId, 'VIEWER', 'viewer@example.com');

      for (const reader of [actor, planner, contributor, viewer]) {
        const overview = await fetchOverview(reader);
        expect(overview.recentlyChanged.map((row) => row.planId)).toEqual([planId]);
        expect(overview.organisationName).toBe('Acme');
      }
    });
  });

  describe('held pens', () => {
    it('lists only the calling user’s own pens, and names who is waiting', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      const planner = await memberWith(orgId, 'PLANNER', 'planner@example.com');

      // The planner takes the pen; the admin asks for it.
      await planner.agent.post(`/api/v1/organizations/acme/plans/${planId}/edit-lock`).expect(200);
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/edit-lock/request`)
        .expect(200);

      const holderView = await fetchOverview(planner);
      expect(holderView.attention.heldLocks).toHaveLength(1);
      expect(holderView.attention.heldLocks[0]).toMatchObject({
        planId,
        requestedBy: { kind: 'MEMBER', name: 'admin' },
      });

      // The admin holds nothing — a pen you asked for is not a pen you hold.
      const requesterView = await fetchOverview(actor);
      expect(requesterView.attention.heldLocks).toHaveLength(0);
    });
  });

  describe('the empty states', () => {
    it('calls an organisation with no clients new', async () => {
      const { actor } = await adminWithOrg();

      const overview = await fetchOverview(actor);

      expect(overview).toMatchObject({
        isNewOrganisation: true,
        hasPlans: false,
        recentlyChanged: [],
      });
    });

    it('distinguishes "set up but no plans yet" from "brand new"', async () => {
      const { actor } = await adminWithOrg();
      await actor.agent
        .post('/api/v1/organizations/acme/clients')
        .send({ name: 'Northgate' })
        .expect(201);

      const overview = await fetchOverview(actor);

      // Two situations, two different next steps. One flag could not tell them apart.
      expect(overview.isNewOrganisation).toBe(false);
      expect(overview.hasPlans).toBe(false);
    });
  });

  describe('scoping', () => {
    it('404s for a member of another organisation', async () => {
      await adminWithOrg();
      const outsider = await signUp('outsider@example.com');
      await outsider.agent.post('/api/v1/organizations').send({ name: 'Other' }).expect(201);

      // Uniform 404, not 403 — no existence oracle for organisation slugs.
      await outsider.agent.get(OVERVIEW).expect(404);
    });

    it('never shows another organisation’s plans', async () => {
      const { actor } = await adminWithOrg();
      await createPlan(actor, 'Acme plan');

      const other = await signUp('other@example.com');
      await other.agent.post('/api/v1/organizations').send({ name: 'Other Co' }).expect(201);

      const overview = await other.agent.get('/api/v1/organizations/other-co/overview').expect(200);

      expect((overview.body.data as OverviewBody).recentlyChanged).toHaveLength(0);
    });

    it('401s without a session', async () => {
      await request(server()).get(OVERVIEW).expect(401);
    });
  });

  /**
   * "Jump back in" (ADR-0098 M3) — and the property worth the whole suite is that **the four ways
   * an id can fail are indistinguishable**.
   *
   * The browser stores plan ids and asks the server to name them, so it hands over ids the caller
   * may have no right to. If a deleted plan produced a different response from another
   * organisation's plan, or either from an id nobody ever minted, the endpoint would be an
   * existence oracle for every plan in the installation — reachable by any member, with no
   * permission needed beyond their own. There is no `reason` field and no dropped-count for
   * exactly that reason, and these cases assert the four responses are byte-identical rather than
   * merely all-empty.
   */
  describe('recentPlanIds', () => {
    it('resolves a readable id to its CURRENT name', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Original name');

      await actor.agent
        .patch(`/api/v1/organizations/acme/plans/${planId}`)
        .send({ name: 'Renamed since', version: 1 })
        .expect(200);

      const overview = await fetchOverview(actor, [planId]);
      expect(overview.recentPlans).toHaveLength(1);
      // The point of storing ids and not names: the browser remembered "Original name" and the
      // reader is shown the truth.
      expect(overview.recentPlans[0]).toMatchObject({
        planId,
        planName: 'Renamed since',
        projectName: 'Original name project',
        clientName: 'Northgate',
      });
    });

    it('returns them in the order asked for, not the database’s', async () => {
      const { actor } = await adminWithOrg();
      const first = await createPlan(actor, 'One', 'Client A');
      const second = await createPlan(actor, 'Two', 'Client B');

      expect(
        (await fetchOverview(actor, [second, first])).recentPlans.map((p) => p.planId),
      ).toEqual([second, first]);
      expect(
        (await fetchOverview(actor, [first, second])).recentPlans.map((p) => p.planId),
      ).toEqual([first, second]);
    });

    it('offers an ARCHIVED plan, unlike "recently changed"', async () => {
      // A deliberate divergence: archiving says "stop showing me this" about the organisation's
      // work, and this list is the reader's own history. Archiving the plan you have been in all
      // morning should not strand you.
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Archived');
      await actor.agent
        .patch(`/api/v1/organizations/acme/plans/${planId}`)
        .send({ status: 'ARCHIVED', version: 1 })
        .expect(200);

      const overview = await fetchOverview(actor, [planId]);
      expect(overview.recentlyChanged).toHaveLength(0);
      expect(overview.recentPlans.map((p) => p.planId)).toEqual([planId]);
    });

    it('gives the same answer for deleted, foreign, unknown and never-real ids', async () => {
      const { actor } = await adminWithOrg();

      const deletedId = await createPlan(actor, 'Deleted', 'Client A');
      await actor.agent.delete(`/api/v1/organizations/acme/plans/${deletedId}`).expect(204);

      // Another organisation entirely, with its own admin.
      const stranger = await signUp('stranger@example.com');
      await stranger.agent.post('/api/v1/organizations').send({ name: 'Other Co' }).expect(201);
      const otherClient = await stranger.agent
        .post('/api/v1/organizations/other-co/clients')
        .send({ name: 'Theirs' })
        .expect(201);
      const otherProject = await stranger.agent
        .post(`/api/v1/organizations/other-co/clients/${otherClient.body.data.id}/projects`)
        .send({ name: 'Theirs' })
        .expect(201);
      const foreign = await stranger.agent
        .post(`/api/v1/organizations/other-co/projects/${otherProject.body.data.id}/plans`)
        .send({ name: 'Theirs', plannedStart: '2026-01-01' })
        .expect(201);
      const foreignId = foreign.body.data.id as string;

      const neverReal = '018f2c1e-0000-7000-8000-0000000000ff';

      const responses = await Promise.all(
        [deletedId, foreignId, neverReal].map((id) =>
          actor.agent.get(`${OVERVIEW}?recentPlanIds=${id}`).expect(200),
        ),
      );

      // Byte-identical, not merely all-empty: an oracle is a DIFFERENCE, so this compares the
      // whole payload rather than asserting three empty arrays.
      const [a, b, c] = responses.map((res) => JSON.stringify(res.body.data));
      expect(b).toBe(a);
      expect(c).toBe(a);
      expect(responses[0]!.body.data.recentPlans).toEqual([]);
    });

    it('drops what it cannot resolve and keeps what it can, in one request', async () => {
      const { actor } = await adminWithOrg();
      const good = await createPlan(actor, 'Readable');
      const gone = '018f2c1e-0000-7000-8000-0000000000fe';

      const overview = await fetchOverview(actor, [gone, good]);
      expect(overview.recentPlans.map((p) => p.planId)).toEqual([good]);
    });

    it('returns an empty list when the parameter is not sent', async () => {
      const { actor } = await adminWithOrg();
      await createPlan(actor, 'Something');
      expect((await fetchOverview(actor)).recentPlans).toEqual([]);
    });

    it('refuses more ids than the documented maximum', async () => {
      const { actor } = await adminWithOrg();
      const six = Array.from(
        { length: 6 },
        (_, i) => `018f2c1e-0000-7000-8000-00000000000${i}`,
      ).map((id) => `recentPlanIds=${id}`);
      await actor.agent.get(`${OVERVIEW}?${six.join('&')}`).expect(422);
    });

    it('refuses a malformed id — a client bug, and saying so discloses nothing', async () => {
      const { actor } = await adminWithOrg();
      await actor.agent.get(`${OVERVIEW}?recentPlanIds=not-a-uuid`).expect(422);
    });

    it('serves a Viewer exactly as it serves a Planner — the one section every role gets', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Shared');
      const viewer = await memberWith(orgId, 'VIEWER', 'viewer@example.com');

      const overview = await fetchOverview(viewer, [planId]);
      expect(overview.recentPlans.map((p) => p.planId)).toEqual([planId]);
      // …while the attention section stays absent for them.
      expect(overview.attention.liveInvitationCount).toBeUndefined();
      expect(overview.attention.expiredInvitationCount).toBeUndefined();
    });
  });

  /**
   * **R2 — where each programme stands**, against a real recalculation and a real baseline.
   *
   * This is the one place the movement arithmetic can be checked at all. `baselineMovementOf` is
   * pure and its unit cases inject a frame, so they pin the reason ladder and prove nothing about
   * which calendar the product walks or which factor it divides by. Here the engine computes the
   * finish, `BaselinesService` freezes it with its hours-per-day factor, and the landing reports
   * the difference — so a frame that read the wrong calendar, or divided by 1440 where the plan
   * works eight hours, is visible.
   *
   * **The gate's absent half is deliberately not tested here, and that is a finding rather than a
   * gap.** M3-T2's plan says to assert the omission for a caller without `schedule:read` by
   * comparing whole payloads — and `schedule:read` is granted to **every member role**
   * (`common/auth/org-permissions.spec.ts:108` pins that). There is no role this API can mint that
   * reaches the landing without it, so the state is unreachable through the public surface, exactly
   * as ADR-0116 found for `PLAN_START_REQUIRED` and M1 found for the shaded `Revoke`. The gate is
   * pinned where it IS reachable — `overview.service.spec.ts`, with a principal built by hand, and
   * asserting `findPlanStanding` was never CALLED rather than merely that the field is absent.
   */
  describe('where the work stands (R2)', () => {
    /** An activity with a real duration, so a recalculation produces a finish to compare. */
    async function addActivity(
      actor: Actor,
      planId: string,
      name: string,
      durationDays = 10,
    ): Promise<{ id: string; version: number }> {
      const created = await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/activities`)
        .send({ name, durationDays, laneIndex: 0 })
        .expect(201);
      return created.body.data as { id: string; version: number };
    }

    /**
     * Give a plan a real, engine-produced flag — a `MANDATORY_START` before the data date.
     *
     * The plan's `plannedStart` is `2026-01-01`, so a mandatory start in December cannot be
     * honoured: the data-date floor wins and the engine produces the schedule anyway and flags it
     * (ADR-0035 §7, produce-and-flag). Nothing here writes `constraintViolatedCount` — it is the
     * recalculation's own output, which is the point of doing this against a real database.
     */
    async function withConstraintViolation(actor: Actor, planId: string): Promise<void> {
      const activity = await addActivity(actor, planId, 'Piling');
      await actor.agent
        .patch(`/api/v1/organizations/acme/activities/${activity.id}`)
        .send({
          constraintType: 'MANDATORY_START',
          constraintDate: '2025-12-01',
          version: activity.version,
        })
        .expect(200);
      await recalculate(actor, planId);
    }

    const recalculate = (actor: Actor, planId: string) =>
      actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/schedule/recalculate`)
        .send({})
        .expect(200);

    const standingFor = (body: OverviewBody, planId: string) =>
      body.planStanding?.find((row) => row.planId === planId);

    it('reports NO_BASELINE rather than a zero, for a plan that has one to capture', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower B');
      await addActivity(actor, planId, 'Piling');
      await recalculate(actor, planId);

      const row = standingFor(await fetchOverview(actor), planId);

      expect(row?.projectFinish).not.toBeNull();
      // Not `{ kind: 'UNCHANGED', ... }` and not a `workingDays: 0`. "Nothing to measure against"
      // and "has not moved" are different facts, and the union has no numeric fallback to collapse
      // them into.
      expect(row?.baselineMovement).toEqual({ kind: 'NOT_ASSESSABLE', reason: 'NO_BASELINE' });
    });

    it('reports PLAN_EMPTY before PLAN_NOT_SCHEDULED — the first thing that needs doing', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Empty');

      const row = standingFor(await fetchOverview(actor), planId);

      // Both are true of a brand-new plan. The ladder's order is what decides which one a planner
      // is told, and "add some activities" is the action; "recalculate" is not available yet.
      expect(row?.activityCount).toBe(0);
      expect(row?.baselineMovement).toEqual({ kind: 'NOT_ASSESSABLE', reason: 'PLAN_EMPTY' });
    });

    it('reports UNCHANGED against a baseline captured from the same schedule', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower C');
      await addActivity(actor, planId, 'Piling');
      await recalculate(actor, planId);
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/baselines`)
        .send({ name: 'Contract award' })
        .expect(201);

      const row = standingFor(await fetchOverview(actor), planId);

      expect(row?.baselineMovement).toMatchObject({
        kind: 'UNCHANGED',
        baselineName: 'Contract award',
      });
      // The capture froze the finish the schedule had — so the baseline's date IS the plan's, which
      // is what makes the UNCHANGED reading meaningful rather than a coincidence of two nulls.
      expect(
        (row?.baselineMovement as { baselineFinish: string } | undefined)?.baselineFinish,
      ).toBe(row?.projectFinish);
    });

    it('reports MOVED, signed and in working days, after the programme slips', async () => {
      const { actor } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower D');
      await addActivity(actor, planId, 'Piling');
      await recalculate(actor, planId);
      await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/baselines`)
        .send({ name: 'Contract award' })
        .expect(201);

      // **A LONGER activity, not a second equal one.** The first version added a second 10-day
      // activity and expected the finish to move; with no dependency between them the two run in
      // parallel from the data date, `MAX(early_finish)` is unchanged, and the case reported
      // UNCHANGED — correctly. Forty days beats the ten already there, so the programme's finish
      // really does slip. Added AFTER the capture, so the baseline holds the shorter programme.
      await addActivity(actor, planId, 'Substructure', 40);
      await recalculate(actor, planId);

      const row = standingFor(await fetchOverview(actor), planId);
      const movement = row?.baselineMovement as
        { kind: string; workingDays: number; baselineFinish: string } | undefined;

      expect(movement?.kind).toBe('MOVED');
      // POSITIVE means later. The sign convention is the one thing a reader acts on, and an
      // inverted one would say a slipping job is pulling in — which is worse than no number.
      expect(movement?.workingDays).toBeGreaterThan(0);
      // `YYYY-MM-DD` sorts lexicographically, so a plain string comparison is the date comparison.
      expect((row?.projectFinish ?? '') > (movement?.baselineFinish ?? '')).toBe(true);
    });

    /**
     * A plan whose placed finish can move while its network finish does not (#405 (b)): a 10-day
     * activity finishing in January, and a 1-day activity a planner has placed in March. Returns a
     * function that re-places the second one, which changes where the last bar is DRAWN and nothing
     * the logic computes.
     */
    async function placedPlan(actor: Actor, name: string) {
      const planId = await createPlan(actor, name);
      await addActivity(actor, planId, 'Network');
      const placed = await addActivity(actor, planId, 'Placed', 1);
      let version = placed.version;
      const place = async (visualStart: string) => {
        const res = await actor.agent
          .patch(`/api/v1/organizations/acme/plans/${planId}/activities/placements`)
          .send({
            placements: [
              {
                id: placed.id,
                version,
                constraintType: null,
                constraintDate: null,
                visualStart,
                laneIndex: null,
              },
            ],
          })
          .expect(200);
        version = (res.body.data as Array<{ version: number }>)[0]?.version ?? version;
        await recalculate(actor, planId);
      };
      await place('2026-03-02');
      return { planId, place };
    }

    /** Capture a baseline. A capture records the placement (`FULL`, the only level). */
    async function capture(actor: Actor, planId: string) {
      const res = await actor.agent
        .post(`/api/v1/organizations/acme/plans/${planId}/baselines`)
        .send({ name: 'Contract award' })
        .expect(201);
      expect(res.body.data.placementSnapshotLevel).toBe('FULL');
    }

    it('reports movement when only the PLACED finish moved', async () => {
      const { actor } = await adminWithOrg();
      const { planId, place } = await placedPlan(actor, 'Tower P');
      await capture(actor, planId);

      // The last bar is re-placed two weeks later; the network's own finish does not change.
      await place('2026-03-16');

      const row = standingFor(await fetchOverview(actor), planId);
      expect(row?.projectFinish).toBe('2026-03-16');
      expect(row?.baselineMovement).toMatchObject({
        kind: 'MOVED',
        baselineFinish: '2026-03-02',
      });
      expect((row?.baselineMovement as { workingDays: number }).workingDays).toBeGreaterThan(0);
    });

    it('omits a flag that is zero, and carries one that is not', async () => {
      const { actor } = await adminWithOrg();
      const healthy = await createPlan(actor, 'Tower E');
      await addActivity(actor, healthy, 'Piling');
      await recalculate(actor, healthy);
      // A distinct client name: `createPlan` mints one per plan and the org-scoped uniqueness
      // refuses a second 'Northgate' with a 409.
      const violating = await createPlan(actor, 'Tower E2', 'Southgate');
      await withConstraintViolation(actor, violating);

      const body = await fetchOverview(actor);

      // A healthy plan reports `{}` — not four zeroes, which is what buries the one that is not.
      expect(standingFor(body, healthy)?.flags).toEqual({});
      // **The second half of this case's own name, which it did not have until 2026-09-16.** It
      // asserted the empty side only, so it passed identically against a `flagsOf` that returned
      // `{}` for everything — and the ordering rule below is keyed on exactly this value, so an
      // untested producer would have made that rule untestable too.
      expect(standingFor(body, violating)?.flags).toEqual({ constraintViolated: 1 });
    });

    it('puts a flagged plan first, however far down the recency order it sits', async () => {
      const { actor } = await adminWithOrg();
      // The flagged plan is created FIRST and therefore changed LEAST recently — so recency alone
      // would put it last. Without the promotion this is the shape the landing showed: a broken
      // constraint below three programmes with nothing wrong with them.
      const violating = await createPlan(actor, 'Berth 4 Deepening', 'Harbourside');
      await withConstraintViolation(actor, violating);
      for (const name of ['Ancillary works 1', 'Ancillary works 2', 'Ancillary works 3']) {
        // One client each — `createPlan` mints a client per plan, and the org-scoped name
        // uniqueness refuses a repeat with a 409.
        await createPlan(actor, name, `Ancillary client ${name.slice(-1)}`);
      }

      const body = await fetchOverview(actor);

      expect(body.planStanding?.[0]?.planId).toBe(violating);
      // And the rest still in recency order behind it — the promotion is a stable sort, so it
      // moves what it must and nothing else. `recentlyChanged` is the authority on that order
      // rather than the creation sequence, which is what this section has always been ordered by.
      expect(body.planStanding?.slice(1).map((row) => row.planId)).toEqual(
        body.recentlyChanged.map((row) => row.planId).filter((id) => id !== violating),
      );
    });

    it('stands on exactly the plans "recently changed" carries — one section, one list', async () => {
      const { actor } = await adminWithOrg();
      const first = await createPlan(actor, 'One', 'Client A');
      const second = await createPlan(actor, 'Two', 'Client B');

      const body = await fetchOverview(actor);

      // Whole-list comparison rather than "contains": the two sections are rendered as one table,
      // so a standing list that drifted from the changed list would leave rows with no facts and
      // facts with no rows, and a `toContain` would pass through either.
      expect([...(body.planStanding ?? [])].map((row) => row.planId).sort()).toEqual(
        [...body.recentlyChanged].map((row) => row.planId).sort(),
      );
      expect(body.planStanding?.map((row) => row.planId).sort()).toEqual([first, second].sort());
    });

    it('serves it to every member role, because schedule:read is every role’s', async () => {
      const { actor: admin, orgId } = await adminWithOrg();
      const planId = await createPlan(admin, 'Tower F');
      await addActivity(admin, planId, 'Piling');

      for (const role of ['PLANNER', 'CONTRIBUTOR', 'VIEWER'] as const) {
        const member = await memberWith(orgId, role, `${role.toLowerCase()}@example.com`);
        const body = await fetchOverview(member);
        // PRESENT — the reachable half of the gate. Absent would mean this member cannot see where
        // the organisation's work stands, which no role in this product is supposed to mean.
        expect(body.planStanding, `${role} should receive the standing section`).toBeDefined();
        expect(body.planStanding?.map((row) => row.planId)).toEqual([planId]);
      }
    });
  });

  /** The project and client lists' read (`docs/specs/list-standings/feature-spec.md`). */
  describe('plan standings under one parent', () => {
    const STANDINGS = '/api/v1/organizations/acme/plan-standings';

    async function parentsOf(planId: string): Promise<{ projectId: string; clientId: string }> {
      const plan = await prisma.plan.findUniqueOrThrow({
        where: { id: planId },
        select: { projectId: true, project: { select: { clientId: true } } },
      });
      return { projectId: plan.projectId, clientId: plan.project.clientId };
    }

    it('answers for a project and for a client with what the overview says', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Tower A', 'Client A');
      await createPlan(actor, 'Elsewhere', 'Client B');
      await prisma.activity.createMany({
        data: [{ organizationId: orgId, planId, name: 'Piling', laneIndex: 0 }],
      });
      const { projectId, clientId } = await parentsOf(planId);

      const byProject = await actor.agent.get(`${STANDINGS}?projectId=${projectId}`).expect(200);
      const byClient = await actor.agent.get(`${STANDINGS}?clientId=${clientId}`).expect(200);

      const overview = await fetchOverview(actor);
      const expected = overview.planStanding?.filter((row) => row.planId === planId);
      expect(expected).toHaveLength(1);
      expect(byProject.body.data).toEqual(expected);
      expect(byClient.body.data).toEqual(expected);
      expect(byProject.body.meta).toEqual({ hasMore: false });
    });

    it('leaves out archived and deleted plans, and serves every role', async () => {
      const { actor, orgId } = await adminWithOrg();
      const planId = await createPlan(actor, 'Kept');
      const { projectId } = await parentsOf(planId);
      const add = async (name: string): Promise<string> =>
        (
          await actor.agent
            .post(`/api/v1/organizations/acme/projects/${projectId}/plans`)
            .send({ name, plannedStart: '2026-01-01' })
            .expect(201)
        ).body.data.id as string;
      await prisma.plan.update({ where: { id: await add('Old') }, data: { status: 'ARCHIVED' } });
      await actor.agent.delete(`/api/v1/organizations/acme/plans/${await add('Gone')}`).expect(204);

      for (const role of ['PLANNER', 'CONTRIBUTOR', 'VIEWER'] as const) {
        const member = await memberWith(orgId, role, `${role.toLowerCase()}@example.com`);
        const res = await member.agent.get(`${STANDINGS}?projectId=${projectId}`).expect(200);
        expect((res.body.data as { planId: string }[]).map((row) => row.planId)).toEqual([planId]);
      }
    });

    it('answers another organisation’s parent exactly as one that never existed', async () => {
      const { actor } = await adminWithOrg();
      const { projectId, clientId } = await parentsOf(await createPlan(actor, 'Private'));
      const outsider = await signUp('outsider@example.com');
      await outsider.agent.post('/api/v1/organizations').send({ name: 'Other' }).expect(201);
      const theirs = '/api/v1/organizations/other/plan-standings';
      const nowhere = '018f2c1e-0000-7000-8000-000000000001';

      const body = async (query: string): Promise<unknown> => {
        const res = await outsider.agent.get(`${theirs}?${query}`).expect(404);
        return (res.body as { error: { code: string; message: string } }).error.message;
      };
      expect(await body(`projectId=${projectId}`)).toEqual(await body(`projectId=${nowhere}`));
      expect(await body(`clientId=${clientId}`)).toEqual(await body(`clientId=${nowhere}`));
      await outsider.agent.get(`${STANDINGS}?projectId=${projectId}`).expect(404);
    });

    it('refuses neither parent, both, and a malformed id', async () => {
      const { actor } = await adminWithOrg();
      const id = '018f2c1e-0000-7000-8000-000000000001';
      for (const query of [
        '',
        `?projectId=${id}&clientId=${id}`,
        '?projectId=nope',
        '?projectId=',
      ]) {
        await actor.agent.get(`${STANDINGS}${query}`).expect(422);
      }
    });
  });
});
