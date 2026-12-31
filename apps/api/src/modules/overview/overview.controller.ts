import { Controller, Get, Param, Query } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';

import type { Principal } from '../../common/auth/principal';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Paginated } from '../../common/dto/paginated';
import { ValidationError } from '../../common/errors/domain-errors';

import { OverviewQueryDto, PlanStandingsQueryDto } from './dto/overview-query.dto';
import { OverviewResponseDto, PlanStandingDto } from './dto/overview-response.dto';
import { OverviewService } from './overview.service';

/**
 * The organisation overview — what a member sees on the screen every sign-in already
 * lands on.
 *
 * **One endpoint, not one per section.** All three sections resolve the same organisation,
 * check the same permission and read the same database in the same request, so partial
 * failure is not a real mode: per-section error isolation buys nothing and costs a second
 * round trip on the coldest path in the product.
 */
@ApiTags('overview')
@ApiCookieAuth('schedulepoint.session_token')
@ApiUnauthorizedResponse({ description: 'No valid session.' })
@ApiForbiddenResponse({ description: 'A member without the hierarchy-read permission.' })
@ApiNotFoundResponse({ description: 'Organisation not found (or the caller is not a member).' })
@Controller({ path: 'organizations/:orgSlug/overview', version: '1' })
export class OverviewController {
  constructor(private readonly service: OverviewService) {}

  @Get()
  @ApiOperation({
    summary: "An organisation's landing screen: where the work is, and what is waiting.",
    description:
      'Not paginated and carries no `meta` — nothing to add. Sections the caller may not ' +
      'read are omitted from the response rather than sent empty, so an absence is a fact ' +
      'about the reader and never a zero that leaks the existence of an answer.',
  })
  @ApiOkResponse({ type: OverviewResponseDto })
  @ApiUnprocessableEntityResponse({
    description:
      'A malformed `recentPlanIds` value, or more than the documented maximum. Note what is ' +
      'NOT a 422: an id the caller may not read. That is omitted silently, because reporting it ' +
      'would confirm the plan exists.',
  })
  async get(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Query() query: OverviewQueryDto,
  ): Promise<OverviewResponseDto> {
    // A bare DTO; the response interceptor wraps it as `{ data }` (docs/API.md).
    return this.service.get(principal, orgSlug, query.recentPlanIds ?? []);
  }
}

/** Where every plan in one project, or under one client, stands. Read-only; the lists ask for it. */
@ApiTags('overview')
@ApiCookieAuth('schedulepoint.session_token')
@ApiUnauthorizedResponse({ description: 'No valid session.' })
@ApiForbiddenResponse({
  description: 'A member without the hierarchy or schedule read permission.',
})
@ApiNotFoundResponse({
  description: 'Organisation, project or client not found (or the caller is not a member).',
})
@Controller({ path: 'organizations/:orgSlug/plan-standings', version: '1' })
export class PlanStandingsController {
  constructor(private readonly service: OverviewService) {}

  @Get()
  @ApiOperation({
    summary: "Each active plan's finish, baseline movement and flags, for one project or client.",
    description:
      'Newest first, at most 50. `meta.hasMore` says there are more, in which case a total worked ' +
      'out from these rows would be wrong. Archived plans are left out.',
  })
  @ApiOkResponse({ type: PlanStandingDto, isArray: true })
  @ApiUnprocessableEntityResponse({
    description: 'Neither or both of `projectId` and `clientId`, or a malformed one.',
  })
  async list(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Query() { projectId, clientId }: PlanStandingsQueryDto,
  ): Promise<Paginated<PlanStandingDto, { hasMore: boolean }>> {
    const parent =
      projectId !== undefined && clientId === undefined
        ? { projectId }
        : clientId !== undefined && projectId === undefined
          ? { clientId }
          : null;
    if (parent === null) throw new ValidationError('Give exactly one of projectId or clientId.');
    const { items, hasMore } = await this.service.standingsUnder(principal, orgSlug, parent);
    return new Paginated(items, { hasMore });
  }
}
