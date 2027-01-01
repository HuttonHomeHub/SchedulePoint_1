import { ApiProperty } from '@nestjs/swagger';
import {
  boundReport,
  IMPORT_ADVISORY_CODES,
  type ImportAdvisory,
  type ImportAdvisoryCode,
  type InterchangeReport,
  type ReportFinding,
  type ReportFindingKind,
  type ResourceCollision,
} from '@repo/interchange';

/**
 * One line in the interchange report: a value that was approximated, a structural repair, or an
 * out-of-scope drop. Mirrors `@repo/interchange`'s `ReportFinding` for OpenAPI. Nothing sensitive —
 * the report is a transparent statement of what did and did not come across (ADR-0050 / ADR-0035).
 */
export class ReportFindingResponseDto {
  @ApiProperty({
    enum: ['approximation', 'repair', 'drop'],
    description: 'The class of finding.',
  })
  kind!: ReportFindingKind;

  @ApiProperty({
    description: 'The affected entity kind, e.g. "activity", "relationship", "calendar".',
  })
  entity!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Source-local id/code of the affected item; null when not attributable to one.',
  })
  sourceRef!: string | null;

  @ApiProperty({ description: 'Human-readable summary of the finding.' })
  detail!: string;

  @ApiProperty({
    required: false,
    description: 'Why the finding occurred (the mapping-contract reason).',
  })
  reason?: string;

  @ApiProperty({
    required: false,
    description:
      'Present and true when the finding holds for every file of this kind, so it says nothing about ' +
      'this one. Shown last, and not counted as a change.',
  })
  routine?: true;
}

/**
 * Counts of successfully mapped entities. The M1 network keys (`activities` counts real activities,
 * i.e. excluding WBS summaries; `relationships`; `calendars`) are always present. M2 (ADR-0038/0039/
 * 0040/0035) adds `wbsSummaries`, `constraints`, `resources` and `assignments` — **omitted when zero**,
 * mirroring the pure `InterchangeCounts` contract, so a consumer treats a missing key as 0.
 */
export class InterchangeCountsResponseDto {
  @ApiProperty({ description: 'Activities mapped (real activities, excluding WBS summaries).' })
  activities!: number;

  @ApiProperty({ description: 'Relationships (dependencies) mapped.' })
  relationships!: number;

  @ApiProperty({ description: 'Calendars mapped.' })
  calendars!: number;

  @ApiProperty({ required: false, description: 'WBS summary activities mapped (M2, ADR-0038).' })
  wbsSummaries?: number;

  @ApiProperty({
    required: false,
    description: 'Activity constraints mapped — primary + secondary (M2, ADR-0035 §7–§12).',
  })
  constraints?: number;

  @ApiProperty({
    required: false,
    description: 'Resources mapped into the org library (M2, ADR-0039).',
  })
  resources?: number;

  @ApiProperty({ required: false, description: 'Resource assignments mapped (M2, ADR-0039/0040).' })
  assignments?: number;

  @ApiProperty({
    required: false,
    description:
      'Hand-placed starts restored from a SchedulePoint XER (layout-interchange). Absent for a file ' +
      'from another tool and when `restoreLayout` is `IGNORE`.',
  })
  placements?: number;

  @ApiProperty({
    required: false,
    description: 'Activities whose row was restored from a SchedulePoint XER (layout-interchange).',
  })
  lanes?: number;

  @ApiProperty({
    required: false,
    description:
      'Swimlanes created from a SchedulePoint XER (swimlanes M4-T4). Absent when none were ' +
      'restored: a file from another tool, `restoreLayout` of `IGNORE`, or a file with none.',
  })
  swimlanes?: number;

  @ApiProperty({
    required: false,
    description:
      'Activities placed in one of those swimlanes (swimlanes M4-T4). Absent when none were restored.',
  })
  swimlaneMembers?: number;

  @ApiProperty({
    required: false,
    description:
      'Activity notes the import creates, counted after any splitting (ADR-0046). Absent when the file ' +
      'carried none. Authored by the importing user, so only they can edit or delete them.',
  })
  notes?: number;
}

/** The library resource an imported one collides with, named so a planner can tell whether it is the same crew. */
export class ExistingResourceResponseDto {
  @ApiProperty({ description: 'Id of the existing library resource.' })
  id!: string;

  @ApiProperty({ description: 'Name of the existing library resource — the value that collided.' })
  name!: string;

  @ApiProperty({ type: String, nullable: true, description: 'Its code, if it has one.' })
  code!: string | null;

  @ApiProperty({
    description:
      'Whether it is archived. An archived resource still holds its name (ADR-0053 §4), so it still ' +
      'collides; reusing it will unarchive it.',
  })
  archived!: boolean;
}

/**
 * A resource-name collision the planner must answer before the commit will run. Deliberately NOT a
 * `ReportFinding`: the three finding kinds all describe something the import already decided, whereas
 * this is a question it cannot answer alone. Answers are sent back on the commit as
 * `resourceResolutions`, keyed by `resourceKey`.
 */
export class ResourceCollisionResponseDto {
  @ApiProperty({ description: 'The key to answer this collision under, in `resourceResolutions`.' })
  resourceKey!: string;

  @ApiProperty({ description: 'The incoming resource’s name — the value that collided.' })
  name!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The incoming resource’s code, if any.',
  })
  code!: string | null;

  @ApiProperty({ type: ExistingResourceResponseDto })
  existing!: ExistingResourceResponseDto;
}

/**
 * One import advisory (ADR-0162 D1/D2): an activity the import brought in faithfully that the
 * planner probably wants to change afterwards. Not a finding — nothing was coerced, repaired or left
 * out — so it is its own list rather than a fourth finding kind.
 */
export class ImportAdvisoryResponseDto {
  @ApiProperty({
    enum: IMPORT_ADVISORY_CODES,
    description:
      'What is advised. `ZERO_DURATION_TASK`: a task that arrived with no duration, which is ' +
      'usually a milestone entered as a task.',
  })
  code!: ImportAdvisoryCode;

  @ApiProperty({ enum: ['activity'], description: 'The kind of entity advised on.' })
  entity!: 'activity';

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The activity’s code in the source file, the identifier the planner knows it by.',
  })
  sourceRef!: string | null;

  @ApiProperty({ description: 'A sentence saying what was found and what to do about it.' })
  detail!: string;
}

/**
 * The pre-commit interchange report returned by the dry-run: detected format/version, mapped counts,
 * and the approximation / repair / drop findings. This is the runtime instance of ADR-0050's mapping
 * contract; it is produced by the pure `@repo/interchange` pipeline and carries no server internals.
 */
export class InterchangeReportResponseDto {
  @ApiProperty({ description: 'The format detected by content signature (XER for M1).' })
  detectedFormat!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'The source schema/tool version if detectable (XER ERMHDR); null otherwise.',
  })
  sourceVersion!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Original upload filename (display only); null when not supplied.',
  })
  sourceFilename!: string | null;

  @ApiProperty({
    required: false,
    description:
      'Dry-run only: the name the plan will take unless you send `planName`. The file’s own name, or ' +
      'the first free variant of it when the project already has that plan.',
  })
  planName?: string;

  @ApiProperty({ type: InterchangeCountsResponseDto })
  mapped!: InterchangeCountsResponseDto;

  @ApiProperty({ type: ReportFindingResponseDto, isArray: true })
  approximations!: ReportFindingResponseDto[];

  @ApiProperty({ type: ReportFindingResponseDto, isArray: true })
  repairs!: ReportFindingResponseDto[];

  @ApiProperty({ type: ReportFindingResponseDto, isArray: true })
  drops!: ReportFindingResponseDto[];

  @ApiProperty({
    type: ResourceCollisionResponseDto,
    isArray: true,
    required: false,
    description:
      'Resource-name collisions to answer before committing. Absent means none — the same ' +
      'omitted-when-empty idiom the `mapped` sub-counts use.',
  })
  resourceCollisions?: ResourceCollisionResponseDto[];

  @ApiProperty({
    type: ImportAdvisoryResponseDto,
    isArray: true,
    required: false,
    description:
      'Activities the import brought in faithfully that you probably want to change afterwards ' +
      '(ADR-0162), such as a task with no duration. Never blocks the import. Absent means none: it ' +
      'is never an empty array, so a report with nothing to advise is identical to one written ' +
      'before the field existed.',
  })
  advisories?: ImportAdvisoryResponseDto[];

  /** Map a pure-pipeline report to its API representation (the shapes are identical; this documents it). */
  static from(unbounded: InterchangeReport): InterchangeReportResponseDto {
    // The API adds findings of its own after the importer bounded its (#399); this is the last place.
    const report = boundReport(unbounded);
    return {
      detectedFormat: report.detectedFormat,
      sourceVersion: report.sourceVersion,
      sourceFilename: report.sourceFilename,
      ...(report.planName === undefined ? {} : { planName: report.planName }),
      mapped: {
        activities: report.mapped.activities,
        relationships: report.mapped.relationships,
        calendars: report.mapped.calendars,
        // M2 keys are omitted-when-zero in the pure report; carry that exact-optional shape through.
        ...(report.mapped.wbsSummaries === undefined
          ? {}
          : { wbsSummaries: report.mapped.wbsSummaries }),
        ...(report.mapped.constraints === undefined
          ? {}
          : { constraints: report.mapped.constraints }),
        ...(report.mapped.resources === undefined ? {} : { resources: report.mapped.resources }),
        ...(report.mapped.assignments === undefined
          ? {}
          : { assignments: report.mapped.assignments }),
        ...(report.mapped.placements === undefined ? {} : { placements: report.mapped.placements }),
        ...(report.mapped.lanes === undefined ? {} : { lanes: report.mapped.lanes }),
        ...(report.mapped.swimlanes === undefined ? {} : { swimlanes: report.mapped.swimlanes }),
        ...(report.mapped.swimlaneMembers === undefined
          ? {}
          : { swimlaneMembers: report.mapped.swimlaneMembers }),
        ...(report.mapped.notes === undefined ? {} : { notes: report.mapped.notes }),
      },
      approximations: report.approximations.map(toFinding),
      repairs: report.repairs.map(toFinding),
      drops: report.drops.map(toFinding),
      ...(report.resourceCollisions === undefined
        ? {}
        : { resourceCollisions: report.resourceCollisions.map(toCollision) }),
      ...(report.advisories === undefined ? {} : { advisories: report.advisories.map(toAdvisory) }),
    };
  }
}

/** Map one pure `ImportAdvisory` to its response shape (identical; this documents the contract). */
function toAdvisory(advisory: ImportAdvisory): ImportAdvisoryResponseDto {
  return {
    code: advisory.code,
    entity: advisory.entity,
    sourceRef: advisory.sourceRef,
    detail: advisory.detail,
  };
}

/** Map one pure `ResourceCollision` to its response shape (identical; this documents the contract). */
function toCollision(collision: ResourceCollision): ResourceCollisionResponseDto {
  return {
    resourceKey: collision.resourceKey,
    name: collision.name,
    code: collision.code,
    existing: { ...collision.existing },
  };
}

/** Map one pure `ReportFinding` to its response shape, dropping `reason` when absent (exact-optional). */
function toFinding(finding: ReportFinding): ReportFindingResponseDto {
  return {
    kind: finding.kind,
    entity: finding.entity,
    sourceRef: finding.sourceRef,
    detail: finding.detail,
    ...(finding.reason === undefined ? {} : { reason: finding.reason }),
    ...(finding.routine === undefined ? {} : { routine: finding.routine }),
  };
}
