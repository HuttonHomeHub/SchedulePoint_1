import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { PaginationQueryDto } from './pagination-query.dto';

/**
 * Query params for the two lists the diagram reads whole: a plan's activities and its links.
 *
 * The page may be larger than elsewhere because every client reads them to the end. At 100 a page a
 * 2,000-activity plan took 22 requests to read and is read again after each edit, so the fourth edit
 * in a minute met the rate limit (app review area 3, finding 1).
 */
export class PlanRowsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, maximum: 1000, default: 20, description: 'Page size.' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  override limit = 20;
}
