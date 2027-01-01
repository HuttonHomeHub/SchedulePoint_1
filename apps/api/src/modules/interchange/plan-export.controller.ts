import { Controller, Get, Param, Res, StreamableFile, ParseUUIDPipe } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiParam,
  ApiProduces,
  ApiTags,
  ApiTooManyRequestsResponse,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';

import type { Principal } from '../../common/auth/principal';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';

import { InterchangeReportResponseDto } from './dto/interchange-report-response.dto';
import { ExportService } from './export.service';
import { reportHeader } from './report-header';

/**
 * The schedule-interchange EXPORT surface, nested under a plan (ADR-0050 M4a). The read-only mirror of the
 * project-nested import controller: it resolves the org from `:orgSlug` against the caller's memberships
 * (404 for non-members) and the target plan from `:planId` within that org (anti-IDOR), and requires
 * `interchange:export` (every member — export reads on-screen-readable schedule data).
 *
 * `GET export/:format` streams the serialised file. For M4b `format` is `"xer"` (P6) or `"mspdi"` (MS
 * Project XML); any other value → 422. The interchange report — what the exporter approximated or dropped
 * (out-of-scope WBS / constraints / progress / resources) — rides alongside the download in the
 * `X-Interchange-Report` response header as compact JSON (CQ-2: the report is bundled WITH the download, not
 * a blocking pre-confirm), so a single request yields both the bytes and the honest account of what did and
 * did not come across.
 */
/**
 * An export reads the whole plan (and now its notes) and serialises it on the request, so one session
 * could otherwise repeat it without limit. 20 a minute is far above a planner exporting by hand, and
 * `ttl` is milliseconds, matching the global `ThrottlerModule`. The organisation export's limit is the
 * precedent (`organization-export.controller.ts`).
 */
const PLAN_EXPORT_THROTTLE = { default: { ttl: 60_000, limit: 20 } } as const;

@ApiTags('interchange')
@ApiCookieAuth('schedulepoint.session_token')
@ApiUnauthorizedResponse({ description: 'No valid session.' })
@ApiNotFoundResponse({
  description: 'Organisation or plan not found (or the caller is not a member).',
})
@Controller({ path: 'organizations/:orgSlug/plans/:planId/interchange', version: '1' })
export class PlanExportController {
  constructor(private readonly service: ExportService) {}

  @Get('export/:format')
  @RequirePermissions('interchange:export')
  @Throttle(PLAN_EXPORT_THROTTLE)
  @ApiOperation({
    summary: 'Export a plan as a foreign schedule file (any member; P6 XER or MS Project MSPDI).',
    description:
      'Serialises the plan — activities, WBS summaries, dependencies, calendars, constraints, progress ' +
      'and resources — to the requested format and streams it as an attachment. Anything the format ' +
      'cannot carry is reported, not silently omitted, in the `X-Interchange-Report` response header ' +
      '(compact JSON). An `xer` file also carries each activity’s hand-placed start and row as two ' +
      'SchedulePoint user-defined fields, which only SchedulePoint reads back on import; other tools show ' +
      'every activity at its computed dates. `mspdi` does not carry them and reports the placements as ' +
      'dropped. Both formats carry the plan’s activity notes as text only (no author or date): an `xer` ' +
      'as one memo per activity that a SchedulePoint import splits back, an `mspdi` as one task note with ' +
      'several joined. Plan-level notes are counted in the report, not written. Any other format is a 422.',
  })
  @ApiParam({
    name: 'format',
    enum: ['xer', 'mspdi'],
    description: 'The export format: `xer` (Primavera P6) or `mspdi` (MS Project XML).',
  })
  @ApiProduces('application/octet-stream', 'application/xml')
  @ApiOkResponse({
    description:
      'The serialised schedule file (binary), with the interchange report in X-Interchange-Report.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiForbiddenResponse({ description: 'Insufficient role in this organisation.' })
  @ApiTooManyRequestsResponse({
    description: 'More than 20 exports in a minute from this session.',
  })
  @ApiUnprocessableEntityResponse({
    description: 'Unsupported format, or the plan is too large to export (EXPORT_TOO_LARGE).',
  })
  async export(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Param('format') format: string,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const { bytes, filename, contentType, report } = await this.service.exportPlan(
      principal,
      orgSlug,
      planId,
      format.toLowerCase(),
    );

    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    // The report bundled with the download (CQ-2), kept to a size every proxy accepts. When it holds
    // fewer findings than the count beside it, the client reads the rest from `export/:format/report`.
    // Both are exposed via CORS (app-setup) so a cross-origin fetch can see them.
    const header = reportHeader(report);
    res.setHeader('X-Interchange-Report', header.value);
    res.setHeader('X-Interchange-Report-Findings', String(header.findings));

    return new StreamableFile(Buffer.from(bytes), {
      type: contentType,
      disposition: `attachment; filename="${filename}"`,
    });
  }

  @Get('export/:format/report')
  @RequirePermissions('interchange:export')
  @Throttle(PLAN_EXPORT_THROTTLE)
  @ApiOperation({
    summary: 'The full report of what an export changes or leaves out (any member).',
    description:
      'The same report the export carries in `X-Interchange-Report`, whole. That header is kept short ' +
      'so a proxy accepts it; `X-Interchange-Report-Findings` says how many findings there are.',
  })
  @ApiParam({ name: 'format', enum: ['xer', 'mspdi'] })
  @ApiOkResponse({ type: InterchangeReportResponseDto })
  @ApiForbiddenResponse({ description: 'Insufficient role in this organisation.' })
  @ApiUnprocessableEntityResponse({
    description: 'Unsupported format, or the plan is too large to export (EXPORT_TOO_LARGE).',
  })
  async report(
    @CurrentUser() principal: Principal,
    @Param('orgSlug') orgSlug: string,
    @Param('planId', ParseUUIDPipe) planId: string,
    @Param('format') format: string,
  ): Promise<InterchangeReportResponseDto> {
    const { report } = await this.service.exportPlan(
      principal,
      orgSlug,
      planId,
      format.toLowerCase(),
    );
    return InterchangeReportResponseDto.from(report);
  }
}
