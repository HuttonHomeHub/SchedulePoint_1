import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';

import type { Principal } from '../../common/auth/principal';
import { ApiLockedResponse } from '../../common/decorators/api-locked-response.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Paginated } from '../../common/dto/paginated';

import { FloatPathsQueryDto } from './dto/float-paths-query.dto';
import { LevellingApplicationDto } from './dto/levelling-application.dto';
import { PlanEarnedValueDto } from './dto/plan-earned-value.dto';
import { PlanFloatPathsDto } from './dto/plan-float-paths.dto';
import { HealthMetricResultDto, ScheduleHealthReportDto } from './dto/plan-health-check.dto';
import {
  ResourceHistogramMetaDto,
  ResourceHistogramSeriesDto,
} from './dto/plan-resource-histogram.dto';
import { PlanScheduleSummaryDto } from './dto/plan-schedule-summary.dto';
import { ProgrammeScheduleResultDto } from './dto/programme-schedule-result.dto';
import { ResourceHistogramQueryDto } from './dto/resource-histogram-query.dto';
import { RevisionCompareQueryDto } from './dto/revision-compare-query.dto';
import { RevisionCompareDto } from './dto/revision-compare.dto';
import { ScheduleService } from './schedule.service';

/**
 * CPM schedule routes for a plan (ADR-0022). `recalculate` runs the engine and
 * persists the computed columns (Planner or Org Admin); it is a synchronous
 * action, not a resource creation, so it returns `200` with the plan summary.
 */
/**
 * The float-paths budget: **20 requests / 60 s**, against the global 100/60 s.
 *
 * This route is not a persisted read-model — it runs a full `computeSchedule` per call (~100 ms p95
 * on a 540-activity plan, `scripts/measure-float-paths.mjs`). Without this, one authenticated member
 * could spend a hundred CPM recomputations a minute on this route alone. Twenty is well above what
 * the panel can generate — it fetches once per open, per target, per page size — and far below what
 * a loop would want. `ttl` is milliseconds, matching the global `ThrottlerModule`.
 *
 * **This paragraph said "sharing the generic read budget would let one member…" until 2026-09-13,
 * and there is no sharing to opt out of** (`docs/TECH_DEBT.md` #315). `@nestjs/throttler` keys per
 * route HANDLER (`dist/throttler.guard.js:148-150`), so absent this decorator the route would carry
 * its own 100/60 s rather than draw on a common pool. The correction strengthens the decision: the
 * hundred-recomputations case is reachable without a tighter limit, not only when a budget is
 * shared.
 */
const FLOAT_PATHS_THROTTLE = { default: { ttl: 60_000, limit: 20 } } as const;

/**
 * The critical-path-test budget — **derived from the M6-T0 measurement, never copied from
 * `FLOAT_PATHS_THROTTLE`** (which was sized for ONE compute pass at 540 activities; this route
 * runs TWO). The formula was committed before the measurement ran
 * (`docs/specs/schedule-health-check/m6-measurement.md`): `clamp(floor(12_000 / p95_2000), 3, 20)`
 * — at most 20 % of a 60-second window per IP in worst-case compute time. Measured p95 at 2,000
 * activities: see that file's results table, which this constant's value must agree with.
 */
const CRITICAL_PATH_TEST_THROTTLE = { default: { ttl: 60_000, limit: 14 } } as const;

/**
 * The health-check budget — **derived, by the same rule as {@link CRITICAL_PATH_TEST_THROTTLE}**:
 * `floor(12_000 / worst_case_p95_ms)`, at most 20 % of a 60-second window per IP in worst-case compute
 * time. This route used to be a persisted read that earned the default 100 / 60 s (all four loads under a
 * millisecond); since the redundant-link advisory it also runs a graph search (ADR-0196), bounded by a
 * deterministic limit but not free. Worst case is the plan the limit stops: the 2,000 x 40 plan
 * measured a median 91 ms and a p95 of **169 ms** for the search alone
 * (`docs/specs/redundant-link-advisory/m0-measurement.md`), so `floor(12_000 / 169) = 71`. A realistic
 * 2,000-activity plan answers in about 11 ms, so 71 requests cost about 0.8 s of a 60 s window, and the
 * default 100 would have cost 17 s (28 %) in the capped worst case, which is what this limit exists to
 * prevent. The CPM engine is still not invoked, no lock is taken and nothing is written.
 */
const HEALTH_CHECK_THROTTLE = { default: { ttl: 60_000, limit: 71 } } as const;

/**
 * The levelling-application preview's budget: **10 requests / 60 s**. The route runs the engine's
 * network and levelling passes twice as a rule (read the plan, write every target and re-solve), and a
 * third time when the re-solve shows a candidate the links refuse and it has to be dropped. Measured at
 * 2,000 activities on the engine alone, after logic-aware levelling M2 (Pass C follows the links): p95
 * ~0.73 s at capacity 8 and ~0.79 s at capacity 2, two solves, where it was ~0.98 s and ~1.03 s with
 * three (`docs/specs/logic-aware-levelling/m0-measurement.md`, "M2 measurement record"; earlier
 * figures in `docs/specs/apply-levelled-dates/m0-measurement.md`). The M6 formula on ~0.79 s gives 15; 10
 * is one third lower because the figure leaves out the graph load and serialisation, which make up much
 * of a whole request, and because a dropped candidate costs the third solve back. That reduction is a
 * judgement, not a measurement, and is recorded as one; an HTTP measurement against a database is
 * still owed. **Its cost, stated plainly:** at most 10 × the measured p95 (~0.8 s) of synchronous CPU,
 * about 8 s of event-loop time per client per minute, for this one route.
 */
const LEVELLING_APPLICATION_THROTTLE = { default: { ttl: 60_000, limit: 10 } } as const;

@ApiTags('schedule')
@ApiCookieAuth('schedulepoint.session_token')
@ApiUnauthorizedResponse({ description: 'No valid session.' })
@ApiNotFoundResponse({ description: 'Organisation or plan not found (or not a member).' })
@Controller({ path: 'organizations/:orgSlug/plans/:planId/schedule', version: '1' })
export class ScheduleController {
  constructor(private readonly service: ScheduleService) {}

  @Post('recalculate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recalculate a plan’s CPM schedule (Planner or Org Admin).',
    description:
      'Since one-planning-surface M-H, a cross-plan interface into this plan is derived from the ' +
      'upstream predecessor’s PLACED dates (its effective-Visual span) rather than its computed ' +
      'earliest — a programme interfaces on where the upstream work is planned to happen. This ' +
      'route is affected as well as recalculate-programme, because the cross-plan derivation runs ' +
      'inside ordinary recalculation whenever the plan has any active cross-plan edge. A plan with ' +
      'no cross-plan edges is unaffected.',
  })
  @ApiOkResponse({ type: PlanScheduleSummaryDto })
  @ApiForbiddenResponse({ description: 'Insufficient role in this organisation.' })
  @ApiUnprocessableEntityResponse({
    description:
      'The plan has no start date (PLAN_START_REQUIRED), or a calendar the plan schedules on has ' +
      'no working time at all — an empty week with no working exceptions ' +
      '(CALENDAR_HAS_NO_WORKING_TIME, carrying the calendar’s id and name); or a calendar has ' +
      'working time the schedule cannot reach within the engine’s horizon — e.g. a window-only ' +
      'calendar whose one working exception is exhausted (CALENDAR_WORKING_TIME_UNREACHABLE, ' +
      'carrying the calendar’s id when the plan has exactly one in play).',
  })
  @ApiLockedResponse('You do not hold the plan edit-lock (when enforcement is on).')
  async recalculate(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<PlanScheduleSummaryDto> {
    return PlanScheduleSummaryDto.from(await this.service.recalculate(principal, orgSlug, planId));
  }

  @Post('recalculate-after-progress')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Recalculate after a progress report (Contributor upward).',
    description:
      'The same calculation as `recalculate`, for whoever may report progress. It needs no edit-lock, ' +
      'because a progress report needs none, and it writes calculated dates only.',
  })
  @ApiOkResponse({ type: PlanScheduleSummaryDto })
  @ApiForbiddenResponse({ description: 'Insufficient role in this organisation.' })
  @ApiUnprocessableEntityResponse({
    description: 'The plan cannot be calculated, for the reasons `recalculate` gives.',
  })
  async recalculateAfterProgress(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<PlanScheduleSummaryDto> {
    return PlanScheduleSummaryDto.from(
      await this.service.recalculateAfterProgress(principal, orgSlug, planId),
    );
  }

  @Post('recalculate-programme')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Recalculate a plan’s upstream cross-plan closure in dependency order (Planner or Org Admin, ADR-0045 §4).',
    description:
      'Resolves the target plan’s UPSTREAM cross-plan closure and recalculates each plan upstream-first ' +
      'using the existing single-plan recalc transaction (its own advisory lock + pen, in a deterministic, ' +
      'deadlock-free topological order), so the target’s derived inter-project bounds are fresh. The pure ' +
      'engine is untouched. A plan with no cross-plan edges recalculates just itself (a single-plan recalc). ' +
      'Default fail-fast policy (CQ-3): if any plan in the closure is edited by someone else, a pre-flight ' +
      'check throws 423 with the blocked-plan list and writes nothing. ' +
      'Since one-planning-surface M-H each downstream bound is derived from its upstream ' +
      'predecessor’s PLACED dates (its effective-Visual span) rather than its computed earliest, ' +
      'so an upstream bar a planner has hand-placed moves the interface.',
  })
  @ApiOkResponse({ type: ProgrammeScheduleResultDto })
  @ApiForbiddenResponse({ description: 'Insufficient role in this organisation.' })
  @ApiUnprocessableEntityResponse({
    description:
      'A plan in the closure has no start date (PLAN_START_REQUIRED), a calendar ANY plan in ' +
      'the closure schedules on has no working time (CALENDAR_HAS_NO_WORKING_TIME), or a plan’s ' +
      'schedule walked past the engine’s working-time horizon without finding a working minute ' +
      '(CALENDAR_WORKING_TIME_UNREACHABLE) — the shared per-plan recalculation surfaces it here too.',
  })
  @ApiLockedResponse(
    'One or more plans in the closure are held by another editor (PROGRAMME_PLANS_LOCKED) — nothing written.',
  )
  async recalculateProgramme(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<ProgrammeScheduleResultDto> {
    return ProgrammeScheduleResultDto.from(
      await this.service.recalculateProgramme(principal, orgSlug, planId),
    );
  }

  @Get('summary')
  @ApiOperation({ summary: 'Read a plan’s computed schedule summary (any member).' })
  @ApiOkResponse({ type: PlanScheduleSummaryDto })
  async summary(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<PlanScheduleSummaryDto> {
    return PlanScheduleSummaryDto.from(await this.service.summary(principal, orgSlug, planId));
  }

  // A tighter budget than the global 100/60 s, because this route is **disproportionately
  // expensive for its bucket**: unlike its sibling reads it is not a persisted read-model — the
  // service runs a full `computeSchedule` per request, measured at ~100 ms p95 on a 540-activity
  // plan (`apps/api/scripts/measure-float-paths.mjs`). Sharing the generic budget would let one
  // authenticated member spend it on 100 CPM recomputations in a minute. Raised by the security
  // gate on the audit-F4 diff; the guest-share surface's `@Throttle` is the precedent.
  @Throttle(FLOAT_PATHS_THROTTLE)
  @Get('float-paths')
  @ApiOperation({
    summary: 'Ranked contiguous float paths into a target activity (any member, ADR-0035 §19).',
  })
  @ApiOkResponse({ type: PlanFloatPathsDto })
  @ApiTooManyRequestsResponse({
    description:
      'Rate limit exceeded — this route runs a CPM computation and has a tighter budget.',
  })
  @ApiNotFoundResponse({
    description: 'Plan not found, or the target activity is not in the plan.',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'The plan has no start date (PLAN_START_REQUIRED), a calendar the plan schedules on has ' +
      'no working time at all — an empty week with no working exceptions ' +
      '(CALENDAR_HAS_NO_WORKING_TIME, carrying the calendar’s id and name) — or the schedule ' +
      'walked past the engine’s working-time horizon without finding a working minute ' +
      '(CALENDAR_WORKING_TIME_UNREACHABLE): this analysis runs the same compute as a ' +
      'recalculation, so it refuses the same unreachable calendars.',
  })
  async floatPaths(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Query() query: FloatPathsQueryDto,
  ): Promise<PlanFloatPathsDto> {
    return PlanFloatPathsDto.from(
      await this.service.floatPaths(principal, orgSlug, planId, query.target, query.maxPaths),
    );
  }

  @Get('health-check')
  @Throttle(HEALTH_CHECK_THROTTLE)
  @ApiOperation({
    summary: 'The plan’s DCMA 14-point schedule health check (any member, health M1).',
    description:
      'A read over the persisted definition and CPM columns — **the CPM engine is not ' +
      'invoked** (contrast float-paths, which recomputes per call), no lock or transaction is ' +
      'taken, and nothing is written. It does run one bounded graph search, for the redundant-link ' +
      'advisory (deterministic work limit, about 0.1 s at most on a plan too dense to finish). ' +
      '**The response does not vary by role**: it carries no cost, ' +
      'rate or budget field at any depth, so cost:read changes nothing and one URL produces one ' +
      'document — which is what makes it a handover artefact. Metric 10 (Resources) is ' +
      'deliberately narrowed to resource-assignment existence for the same reason, and says so in ' +
      'its detail.narrowing. The metrics array is always exactly 14 entries, one per ' +
      'HealthMetricId, in ordinal order — never sparse; a metric that could not be computed is ' +
      'present with verdict NOT_ASSESSABLE and a reason, never omitted.',
  })
  @ApiOkResponse({ type: ScheduleHealthReportDto })
  @ApiTooManyRequestsResponse({
    description:
      'Rate limited to 71 requests / 60 s per IP, counted per route handler ' +
      '(docs/TECH_DEBT.md #315): the same 20 %-of-the-window rule as the critical-path test, ' +
      "applied to the redundant-link search's worst-case p95 of 169 ms (HEALTH_CHECK_THROTTLE; " +
      'docs/specs/redundant-link-advisory/m0-measurement.md). The loads are sub-millisecond ' +
      '(docs/specs/schedule-health-check/m0-measurement.md §M0-T2); the CPM engine is not invoked.',
  })
  async healthCheck(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<ScheduleHealthReportDto> {
    return ScheduleHealthReportDto.from(
      await this.service.getHealthCheck(principal, orgSlug, planId),
    );
  }

  @Get('revision-compare')
  @ApiOperation({
    summary: 'What entered and left the critical path between two revisions (revision M1).',
    description:
      'A pure read over two persisted CPM snapshots — **the CPM engine is not invoked** (contrast ' +
      'float-paths, which recomputes per call), no lock or transaction is taken, and nothing is ' +
      'written. Both sides are already computed: a baseline freezes the engine’s OUTPUT, and the ' +
      'live side is the plan’s own persisted columns. **It reports what moved between the two ' +
      'schedules and makes no statement about what caused it** — the payload carries no ' +
      'attribution, ranking or contribution field at any depth, because per-change attribution ' +
      'was measured order-dependent (the same change scoring 30, 18, 2 or 0 working days by ' +
      'position alone) while the total is order-free. The response does not vary by role: it ' +
      'carries no cost, rate or budget field at any depth. Two honesty properties a consumer must ' +
      'carry through to its own surface: `completion.carrier` is **not exact** under a same-day ' +
      'tie, because both sides persist a date and the engine’s own carrier rule compares minutes; ' +
      'and `settingsVerdict` is **three-valued**, where UNKNOWN means one side never recorded the ' +
      'criticality rule its numbers came from and must never be rendered as a match.',
  })
  @ApiOkResponse({ type: RevisionCompareDto })
  @ApiNotFoundResponse({
    description:
      'The organisation, the plan, or either revision — **uniformly**. A revision that belongs to ' +
      'another plan or another organisation is 404 and never 403: a 403 would confirm the id ' +
      'names a real baseline somewhere, which is an existence oracle.',
  })
  @ApiUnprocessableEntityResponse({
    description:
      '`from` equals `to`, with `details.reason` = `SAME_REVISION` — a revision compared ' +
      'with itself has nothing to ' +
      'report, and a 200 with an empty delta would read as "nothing changed" rather than "you ' +
      'asked the wrong question". Also field-level validation: `from` must be a UUID and `to` a ' +
      'UUID or the literal `live`.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'Rate limited by the global default (100 requests / 60 s per IP, counted per route handler ' +
      '— docs/TECH_DEBT.md #315). This route is a persisted read — it runs no CPM computation — so ' +
      'it earns no tighter limit than the default, for the reason health-check ' +
      'documents above. Deriving one from a measurement would have been right; **copying** ' +
      'float-paths’ would not, and float-paths’ exists precisely because it recomputes.',
  })
  async revisionCompare(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Query() query: RevisionCompareQueryDto,
  ): Promise<RevisionCompareDto> {
    return RevisionCompareDto.from(
      await this.service.revisionCompare(
        principal,
        orgSlug,
        planId,
        query.from,
        query.to,
        query.include ?? [],
      ),
    );
  }

  @Get('health-check/critical-path-test')
  @Throttle(CRITICAL_PATH_TEST_THROTTLE)
  @ApiOperation({
    summary: 'Run DCMA metric 12, the Critical Path Test, as a read-only what-if (health M6).',
    description:
      'Injects 600 working days into the front of the critical path on an IN-MEMORY copy of the ' +
      'plan graph, recomputes, and reports whether the control run\u2019s completion moved in step. ' +
      '**This route runs the CPM engine \u2014 twice \u2014 and its parity claim is deliberately ' +
      'different from the health report\u2019s** (ADR-0116 D7): it computes READ-ONLY and persists ' +
      'nothing \u2014 no lock, no pen, no write path \u2014 proved by an e2e that reads every ' +
      'engine-owned column back after the call and asserts equality. The response is the upgraded ' +
      'metric-12 row in the same shape the report carries, so the report contract never changes; ' +
      'everything injected (amount, tolerance, subject, completion carrier) rides detail so the ' +
      'verdict is reproducible by hand. ' +
      '**It levels BOTH passes when the plan does** (docs/TECH_DEBT.md #248, product-owner-' +
      'approved 2026-09-28). On a plan with `levelResources` set, the control and the perturbed ' +
      'pass are each run through the same levelling rule a recalculation applies, so the ' +
      'completion carrier and its movement are measured on a levelled schedule. It levels on the ' +
      'NETWORK span, not where bars are drawn (ADR-0166, #413): a recalculation levels from the drawn ' +
      'bars, so on a plan with hand-placed bars the two levelled schedules can differ and this verdict ' +
      'is the logic network\u2019s. Off ' +
      '`levelResources`, this is byte-identical to the pre-#248 route.',
  })
  @ApiOkResponse({ type: HealthMetricResultDto })
  @ApiTooManyRequestsResponse({
    description:
      'Rate limited by this route\u2019s own budget \u2014 14 requests / 60 s per IP, derived from ' +
      'the M6-T0 measurement by a formula committed before the run ' +
      '(docs/specs/schedule-health-check/m6-measurement.md; CRITICAL_PATH_TEST_THROTTLE).',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'The plan has no start date (PLAN_START_REQUIRED); a calendar the plan schedules on has ' +
      'no working time at all \u2014 an empty week with no working exceptions ' +
      '(CALENDAR_HAS_NO_WORKING_TIME); or a calendar has working time the schedule cannot ' +
      'reach within the engine\u2019s horizon (CALENDAR_WORKING_TIME_UNREACHABLE) \u2014 the ' +
      'what-if now runs the SAME passes a recalculation would, network and (on a levelled plan) ' +
      'levelling too, so it meets the same calendar states (docs/TECH_DEBT.md #248). This clause ' +
      'read \u201cthe same NETWORK passes\u201d, true of the network pass alone, from 2026-09-10 ' +
      'until the levelling fix landed; the sentence is now exact rather than narrower than the code.',
  })
  async criticalPathTest(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<HealthMetricResultDto> {
    return HealthMetricResultDto.from(
      await this.service.getCriticalPathTest(principal, orgSlug, planId),
    );
  }

  @Get('levelling-application')
  @Throttle(LEVELLING_APPLICATION_THROTTLE)
  @ApiOperation({
    summary: 'Preview applying the plan’s levelled positions as placements (Planner or Org Admin).',
    description:
      'Derives the `visualStart` rows that would put every bar levelling moved where its resource ' +
      'actually frees up — what dragging each bar onto its ghost would write, done at once — and the ' +
      'consequences of writing them. **Read-only: no lock, no pen, no write**; the write is ' +
      '`PATCH …/activities/placements`: send `data.rows` as its `placements` array, and do not send when ' +
      '`rows` is empty. Permission is `activity:update` ' +
      'rather than `schedule:read`: the read exists to feed a write the caller must be able to make, ' +
      'and it runs the engine up to three times. **Targets are whole working days**, because a ' +
      'placement is a date: a resource that frees up part-way through a day puts the bar on the next ' +
      'working day’s start (`items[].roundedToNextDay`). **A target the links refuse is not written** ' +
      '(the engine is asked, this route holds no rule about links): it is reported in `leftToLogic`, ' +
      'or in `conflictingPlaced` when the bar carries a placement of its own. **A bar that moved only ' +
      'because the work before it moved gets no row** when it carries no placement of its own: it ' +
      'follows its links, and is named in `followingLinks`; a hand-placed one gets a row with ' +
      '`items[].reason` `LINKS`. So `rows.length` need not equal the number of bars levelling moved: ' +
      'followers move without rows. One press is one step: ' +
      '`remainingAfterApply` says how many bars levelling would still move afterwards, and is ' +
      'reported, not chased. A plan that does not level returns no rows. **It writes exactly the ' +
      'constraint each activity already has** in `rows`; nothing here sets or clears one. The response ' +
      'carries no cost field, so it does not vary by `cost:read`.',
  })
  @ApiOkResponse({ type: LevellingApplicationDto })
  @ApiForbiddenResponse({
    description: 'Insufficient role: `activity:update` (Planner or Org Admin) is required.',
  })
  @ApiTooManyRequestsResponse({
    description:
      'Rate limited by this route’s own budget, 10 requests / 60 s per IP: it runs the engine up to ' +
      'three times per call (docs/specs/apply-levelled-dates/m0-measurement.md).',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'The plan has no start date (PLAN_START_REQUIRED); a calendar the plan schedules on has no ' +
      'working time at all (CALENDAR_HAS_NO_WORKING_TIME); or a calendar has working time the ' +
      'schedule cannot reach within the engine’s horizon (CALENDAR_WORKING_TIME_UNREACHABLE) — the ' +
      'preview runs the same passes a recalculation does.',
  })
  async levellingApplication(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<LevellingApplicationDto> {
    return LevellingApplicationDto.from(
      await this.service.getLevellingApplication(principal, orgSlug, planId),
    );
  }

  @Get('earned-value')
  @ApiOperation({
    summary: 'Read a plan’s Earned-Value analysis (cost:read — Planner or Org Admin, ADR-0042).',
    description:
      'Returns per-activity + WBS-rolled Earned-Value metrics plus the plan total. The activity ' +
      'list is a bounded, plan-scoped read (one row per non-deleted activity) and is returned ' +
      'unpaginated by design — like GET …/baselines/variance; the plan-level roll-up rides in the ' +
      'same response object alongside the activity rows rather than in a Paginated `meta`.',
  })
  @ApiOkResponse({ type: PlanEarnedValueDto })
  @ApiForbiddenResponse({
    description: 'Insufficient role — cost:read (Planner/Org Admin) is required to read cost.',
  })
  @ApiUnprocessableEntityResponse({
    description:
      'A calendar the analysis walks has no working time at all (CALENDAR_HAS_NO_WORKING_TIME), ' +
      'or the per-assignment PV-phasing lag walked past the engine’s working-time horizon ' +
      'without finding a working minute (CALENDAR_WORKING_TIME_UNREACHABLE). This read never ' +
      'recomputes the schedule, but its lag phasing walks the plan calendar (ADR-0071 §1), so ' +
      'the same unreachable-calendar refusal applies.',
  })
  async earnedValue(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
  ): Promise<PlanEarnedValueDto> {
    return PlanEarnedValueDto.from(await this.service.getEarnedValue(principal, orgSlug, planId));
  }

  @Get('resource-histogram')
  @ApiOperation({
    summary:
      'Read a plan’s resource loading histogram (schedule:read — any member, ADR-0044 §3 / ADR-0035 §31).',
    description:
      'Returns a units-over-time histogram per resource, curve-shaped from each assignment’s ' +
      'loading curveType and conserving units. This is SCHEDULE data (units), not cost, so it is ' +
      'schedule:read-gated — never cost:read (Q5). The per-resource series page in `data`; the shared ' +
      'time-bucket axis, the total series count, and the N29 `curveNormalisedCount` ride in `meta`. It ' +
      'reads persisted dates only — no engine recompute and no CPM date moved — and counts load where ' +
      'each bar is drawn: the activity’s placed pair (visualEffectiveStart/Finish), or its early pair ' +
      'as a whole when either placed end is null. An unplaced plan reads as before (ADR-0166, #413).',
  })
  @ApiOkResponse({ type: ResourceHistogramSeriesDto, isArray: true })
  @ApiNotFoundResponse({ description: 'Plan not found (or not a member).' })
  @ApiUnprocessableEntityResponse({
    description:
      'The requested granularity would produce too many buckets (HISTOGRAM_GRANULARITY_TOO_FINE); ' +
      'request a coarser one. Or an assignment’s lag phasing walked past the engine’s ' +
      'working-time horizon without finding a working minute (CALENDAR_WORKING_TIME_UNREACHABLE).',
  })
  async resourceHistogram(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Query() query: ResourceHistogramQueryDto,
  ): Promise<Paginated<ResourceHistogramSeriesDto, ResourceHistogramMetaDto>> {
    const result = await this.service.getResourceHistogram(
      principal,
      orgSlug,
      planId,
      query.granularity,
      query.limit,
      query.offset,
    );
    return new Paginated(
      result.series.map((series) => ResourceHistogramSeriesDto.from(series)),
      {
        granularity: result.granularity,
        buckets: result.buckets,
        total: result.total,
        hasMore: result.hasMore,
        curveNormalisedCount: result.curveNormalisedCount,
      },
    );
  }
}
