import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsInt,
  IsUUID,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';

import { IsCalendarDate } from '../../../common/validation/calendar-date';

import { UpdateActivityProgressDto } from './update-activity-progress.dto';

/** One activity's report in a weekly update: a single report's fields, and whose they are. */
export class ActivityProgressReportDto extends UpdateActivityProgressDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  id!: string;
}

/**
 * Request body for the weekly update sheet: every changed activity, and optionally the data date they
 * are reported up to, saved together or not at all.
 */
export class UpdateProgressBatchDto {
  @ApiPropertyOptional({
    format: 'date',
    example: '2026-12-21',
    description:
      'Move the plan’s data date to this day in the same save. Needs plan:update, and `planVersion`.',
  })
  @ValidateIf(
    (body: UpdateProgressBatchDto) => body.dataDate !== undefined || body.planVersion !== undefined,
  )
  @IsCalendarDate()
  dataDate?: string;

  @ApiPropertyOptional({
    minimum: 1,
    description: 'The plan’s version from the last read. Required with `dataDate`.',
  })
  @ValidateIf(
    (body: UpdateProgressBatchDto) => body.dataDate !== undefined || body.planVersion !== undefined,
  )
  @Type(() => Number)
  @IsInt()
  @Min(1)
  planVersion?: number;

  @ApiProperty({ type: ActivityProgressReportDto, isArray: true, minItems: 1, maxItems: 500 })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(500)
  @ValidateNested({ each: true })
  @Type(() => ActivityProgressReportDto)
  reports!: ActivityProgressReportDto[];
}
