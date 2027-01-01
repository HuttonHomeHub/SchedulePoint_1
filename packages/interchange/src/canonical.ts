import { z } from 'zod';

import { NOTE_BODY_MAX } from './note-text.js';

/**
 * The **format-agnostic canonical interchange model** (ADR-0050).
 *
 * Both parsers (XER now, MSPDI at M3) produce this one shared, format-neutral graph; the mapper and
 * the validate/repair/report step speak only this vocabulary, so adding a format adds a parser — not a
 * second pipeline. This is deliberately scoped to **M1's core network** (project, activity,
 * relationship, calendar): WBS, constraints, progress and resources are M2 and MUST be added as new,
 * additive schemas rather than by over-designing these ones now.
 *
 * These are SchedulePoint-neutral interchange shapes, NOT the domain's Prisma/DTO types: the mapper
 * (Task 1.3) is the only place the canonical model is translated to a SchedulePoint import-DTO graph.
 * Durations and lags are already normalised to **working-minutes** (ADR-0036); dates use the ADR-0023
 * convention. Types are inferred from the Zod schemas so the schema is the single source of truth.
 *
 * M2 extends this model additively — WBS parentage + `WBS_SUMMARY` (ADR-0038), activity constraints and
 * progress (ADR-0035 §6–§12), and the resource library + assignments (ADR-0039/0040) — without reshaping
 * the M1 network fields.
 */

/** Recognised source file formats. `.mpp` is deliberately excluded (ADR-0050); MSPDI lands at M3. */
export const INTERCHANGE_FORMATS = ['XER', 'MSPDI'] as const;
export const interchangeFormatSchema = z.enum(INTERCHANGE_FORMATS);
export type InterchangeFormat = z.infer<typeof interchangeFormatSchema>;

/**
 * Canonical activity types. M1's network scope carried only `TASK` / `START_MILESTONE` /
 * `FINISH_MILESTONE`; M2 added `WBS_SUMMARY` (the WBS-hierarchy summary node, ADR-0038) and
 * `RESOURCE_DEPENDENT` (an activity that schedules on its driving resource's calendar, ADR-0039).
 *
 * `LEVEL_OF_EFFORT` joins them because the coercion was **wrong, not conservative**. This list said
 * LOE was "out of scope, coerced to `TASK` + reported" — true when it was written, and untrue from
 * the day the LOE engine shipped (ADR-0035 §21). The consequence is not a missing feature but a
 * misleading one: an LOE derives its span from its logic (earliest SS-predecessor start → latest
 * FF-successor finish) and never drives anything, whereas a `TASK` schedules from a duration and
 * does drive. So a P6 file's supervision or site-management LOE imported as a task with a duration —
 * a different schedule, arrived at honestly, reported as an approximation, and wrong.
 *
 * `HAMMOCK` genuinely stays out: the `ActivityType` enum carries the label but nothing in the engine
 * consumes it, so importing one would name a behaviour the product does not have. That is the real
 * test for this list — not "is there an enum member" but "is there an implementation behind it".
 */
export const CANONICAL_ACTIVITY_TYPES = [
  'TASK',
  'START_MILESTONE',
  'FINISH_MILESTONE',
  'WBS_SUMMARY',
  'RESOURCE_DEPENDENT',
  'LEVEL_OF_EFFORT',
] as const;
export const canonicalActivityTypeSchema = z.enum(CANONICAL_ACTIVITY_TYPES);
export type CanonicalActivityType = z.infer<typeof canonicalActivityTypeSchema>;

/** The four PDM relationship kinds (ADR-0021). */
export const CANONICAL_RELATIONSHIP_TYPES = ['FS', 'SS', 'FF', 'SF'] as const;
export const canonicalRelationshipTypeSchema = z.enum(CANONICAL_RELATIONSHIP_TYPES);
export type CanonicalRelationshipType = z.infer<typeof canonicalRelationshipTypeSchema>;

/**
 * SchedulePoint `ConstraintType` values (ADR-0035 §7). An activity carries a **primary** and an optional
 * **secondary** constraint slot; each is a type paired with a date (the validate step enforces the pair).
 */
export const CANONICAL_CONSTRAINT_TYPES = [
  'SNET',
  'SNLT',
  'FNET',
  'FNLT',
  'MSO',
  'MFO',
  'MANDATORY_START',
  'MANDATORY_FINISH',
] as const;
export const canonicalConstraintTypeSchema = z.enum(CANONICAL_CONSTRAINT_TYPES);
export type CanonicalConstraintType = z.infer<typeof canonicalConstraintTypeSchema>;

/** An activity's schedule progress status (ADR-0035 §6); the validate step derives it from the actuals. */
export const CANONICAL_ACTIVITY_STATUSES = ['NOT_STARTED', 'IN_PROGRESS', 'COMPLETE'] as const;
export const canonicalActivityStatusSchema = z.enum(CANONICAL_ACTIVITY_STATUSES);
export type CanonicalActivityStatus = z.infer<typeof canonicalActivityStatusSchema>;

/** How an activity's %-complete is measured (ADR-0042). Defaults to `DURATION`. */
export const CANONICAL_PERCENT_COMPLETE_TYPES = ['DURATION', 'UNITS', 'PHYSICAL'] as const;
export const canonicalPercentCompleteTypeSchema = z.enum(CANONICAL_PERCENT_COMPLETE_TYPES);
export type CanonicalPercentCompleteType = z.infer<typeof canonicalPercentCompleteTypeSchema>;

/** SchedulePoint `ResourceKind` values (ADR-0039). A `MATERIAL` resource can never drive an activity. */
export const CANONICAL_RESOURCE_KINDS = ['LABOUR', 'EQUIPMENT', 'MATERIAL'] as const;
export const canonicalResourceKindSchema = z.enum(CANONICAL_RESOURCE_KINDS);
export type CanonicalResourceKind = z.infer<typeof canonicalResourceKindSchema>;

/**
 * What the SOURCE says a calendar is — P6's `CALENDAR.clndr_type` (`CA_Base` / `CA_Project` /
 * `CA_Rsrc`), normalised (ADR-0053 §5). This is **provenance, not a decision**: it is the input the
 * mapper turns into a SchedulePoint `scope` (see `mapCanonicalToImportGraph`), and the value the
 * exporter turns back into a `clndr_type`, so the tier round-trips instead of being silently flattened.
 *
 * - `GLOBAL` — P6 `CA_Base`: a global/enterprise calendar shared by every project in the source database.
 * - `PROJECT` — P6 `CA_Project`: local to one project. The **default** for a source that does not say
 *   (an XER with no `clndr_type` column, and every MSPDI file — MS Project has no tier discriminator).
 * - `RESOURCE` — P6 `CA_Rsrc`: a resource's own calendar.
 */
export const CANONICAL_CALENDAR_SOURCE_TYPES = ['GLOBAL', 'PROJECT', 'RESOURCE'] as const;
export const canonicalCalendarSourceTypeSchema = z.enum(CANONICAL_CALENDAR_SOURCE_TYPES);
export type CanonicalCalendarSourceType = z.infer<typeof canonicalCalendarSourceTypeSchema>;

/** A `"HH:MM"` clock time (24-hour; `"24:00"` allowed as an exclusive end-of-day). */
const clockTimeSchema = z
  .string()
  .regex(/^([01]\d|2[0-3]|24):[0-5]\d$/, 'expected an "HH:MM" 24-hour time (or "24:00")');

/** A `YYYY-MM-DD` calendar date (site-local, no timezone — ADR-0023). */
const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected a "YYYY-MM-DD" date');

/** A working window `[start, end)` within a day, as `"HH:MM"` clock times. */
export const canonicalShiftSchema = z
  .object({
    start: clockTimeSchema,
    end: clockTimeSchema,
  })
  .strict();
export type CanonicalShift = z.infer<typeof canonicalShiftSchema>;

/**
 * The base working week: the shifts worked on each weekday (an empty array = a non-working day).
 * Kept explicit per-day rather than a bitmask so window-only weekdays (ADR-0036) survive the round trip.
 */
export const canonicalWorkWeekSchema = z
  .object({
    monday: z.array(canonicalShiftSchema),
    tuesday: z.array(canonicalShiftSchema),
    wednesday: z.array(canonicalShiftSchema),
    thursday: z.array(canonicalShiftSchema),
    friday: z.array(canonicalShiftSchema),
    saturday: z.array(canonicalShiftSchema),
    sunday: z.array(canonicalShiftSchema),
  })
  .strict();
export type CanonicalWorkWeek = z.infer<typeof canonicalWorkWeekSchema>;

/**
 * A dated exception overriding the base week for one day: `working: false` = a holiday/non-working
 * exception (shifts empty); `working: true` = an exceptional working day with its own shifts.
 */
export const canonicalCalendarExceptionSchema = z
  .object({
    date: isoDateSchema,
    working: z.boolean(),
    shifts: z.array(canonicalShiftSchema),
  })
  .strict();
export type CanonicalCalendarException = z.infer<typeof canonicalCalendarExceptionSchema>;

/** A working calendar: a base week + dated exceptions (ADR-0036). */
export const canonicalCalendarSchema = z
  .object({
    /** Source-local identifier, unique within the file; the mapper resolves this to a SchedulePoint id. */
    id: z.string().min(1),
    name: z.string().min(1),
    /**
     * What the source called this calendar (ADR-0053 §5). Defaults to `PROJECT` — the safe tier — for
     * a source with no equivalent field, so an older fixture or a format without the concept parses
     * unchanged and lands project-local rather than in the shared organisation library.
     */
    sourceType: canonicalCalendarSourceTypeSchema.default('PROJECT'),
    /**
     * The calendar's standard working day in hours — P6's `day_hr_cnt` (ADR-0068). It is the
     * day↔minute factor for every duration and lag measured on the calendar, so dropping it on
     * import silently retimes the whole imported plan by the ratio between it and 24.
     *
     * Optional because MSPDI has no equivalent field: absent means "the target's default", which
     * is what an import into SchedulePoint has always got.
     */
    hoursPerDay: z.number().positive().max(24).optional(),
    workWeek: canonicalWorkWeekSchema,
    exceptions: z.array(canonicalCalendarExceptionSchema),
  })
  .strict();
export type CanonicalCalendar = z.infer<typeof canonicalCalendarSchema>;

/**
 * An activity's progress (ADR-0035 §6, ADR-0042 M2). The **schedule** %-complete (`percentComplete`)
 * drives the CPM remaining; the **physical** %-complete earns value and moves no date. `status` is
 * ultimately **derived from the actuals** by the validate step, not trusted from the source. All dates
 * follow the ADR-0023 convention; `remainingDurationMinutes` is working-minutes (ADR-0036).
 */
export const canonicalProgressSchema = z
  .object({
    status: canonicalActivityStatusSchema,
    /** Schedule %-complete, `[0, 100]`; drives the engine's remaining duration. */
    percentComplete: z.number().int().min(0).max(100),
    percentCompleteType: canonicalPercentCompleteTypeSchema.default('DURATION'),
    /** Hand-entered physical %-complete, `[0, 100]`; earns value only. Null = unset. */
    physicalPercentComplete: z.number().int().min(0).max(100).nullable(),
    actualStart: isoDateSchema.nullable(),
    actualFinish: isoDateSchema.nullable(),
    /** Remaining working-minutes (ADR-0036); null = the engine derives it. Non-negative. */
    remainingDurationMinutes: z.number().int().min(0).nullable(),
    suspendDate: isoDateSchema.nullable(),
    /** A resume date; the validate step guarantees `resumeDate >= suspendDate`. */
    resumeDate: isoDateSchema.nullable(),
    expectedFinish: isoDateSchema.nullable(),
  })
  .strict();
export type CanonicalProgress = z.infer<typeof canonicalProgressSchema>;

/**
 * A canonical activity. M1 carries the network essentials (id/code/name/type/duration/calendar); M2 adds
 * the WBS `parentId` (ADR-0038), the primary/secondary constraint slots + ALAP flag (ADR-0035 §7–§12),
 * and the nested `progress` (ADR-0035 §6). No source *scheduled* dates — the CPM engine computes them
 * post-import. `durationMinutes` is already in working-minutes.
 */
/**
 * **The picture a SchedulePoint file carried for one activity** (layout-interchange, spec §4.5): the
 * planner's hand-placed start (`visual_start`, ADR-0148) and its row (`lane_index`, ADR-0069).
 *
 * A foreign tool never produces one — P6 and MSPDI carry constraints and computed dates, never "a
 * human put this bar here" — but **SchedulePoint's own XER does**, in two user-defined fields
 * (`xer-layout-fields.ts`). Either half may be null; a WBS summary never carries a placed start.
 */
export const canonicalActivityLayoutSchema = z
  .object({
    placedStart: isoDateSchema.nullable(),
    lane: z.number().int().min(0).max(10_000).nullable(),
    /**
     * The swimlane this activity belongs to, by NAME (swimlanes M4-T4) — already trimmed, bounded and
     * folded to the one spelling the file's swimlane list uses, so two spellings that differ only by
     * case arrive as one. Optional, so a file without swimlanes yields exactly what it always did.
     */
    swimlane: z.string().min(1).max(80).nullable().optional(),
    /** The lane inside that swimlane (`activity_swimlane_lanes`, basis SWIMLANE); needs `swimlane`. */
    swimlaneLane: z.number().int().min(0).max(10_000).nullable().optional(),
  })
  .strict();
export type CanonicalActivityLayout = z.infer<typeof canonicalActivityLayoutSchema>;

/**
 * What the engine calculated for an activity (export only). No parser writes it: an import is always
 * recalculated here, so another tool's dates are never trusted as ours.
 */
export const canonicalComputedDatesSchema = z
  .object({
    earlyStart: isoDateSchema,
    earlyFinish: isoDateSchema,
    lateStart: isoDateSchema.nullable(),
    lateFinish: isoDateSchema.nullable(),
    totalFloatMinutes: z.number().int().nullable(),
  })
  .strict();
export type CanonicalComputedDates = z.infer<typeof canonicalComputedDatesSchema>;

export const canonicalActivitySchema = z
  .object({
    /** Source-local identifier, unique within the file (the parser's stable row key). */
    id: z.string().min(1),
    /** The planner-facing activity code (may collide; the validate step de-duplicates + reports). */
    code: z.string().min(1),
    name: z.string().min(1),
    type: canonicalActivityTypeSchema,
    /** Working-minutes (ADR-0036); a milestone or WBS summary is 0. Non-negative. */
    durationMinutes: z.number().int().min(0),
    /** Source-local calendar id (see `CanonicalCalendar.id`); null = the project/plan default. */
    calendarId: z.string().min(1).nullable(),
    /**
     * Source-local id of this activity's WBS-summary parent (a `WBS_SUMMARY` activity's id); null = a
     * root. The validate step guarantees the target exists, is a `WBS_SUMMARY`, and that the tree is
     * acyclic (ADR-0038).
     */
    parentId: z.string().min(1).nullable(),
    /** Primary schedule constraint (ADR-0035 §7); type + date are paired (both set, or both null). */
    constraintType: canonicalConstraintTypeSchema.nullable(),
    constraintDate: isoDateSchema.nullable(),
    /** Secondary schedule constraint (ADR-0035 §12); type + date are paired. */
    secondaryConstraintType: canonicalConstraintTypeSchema.nullable(),
    secondaryConstraintDate: isoDateSchema.nullable(),
    /** As-late-as-possible (ALAP) scheduling (P6 `CS_ALAP`); replaces a type/date constraint. */
    scheduleAsLateAsPossible: z.boolean().default(false),
    /** Progress, or null when the activity is un-progressed (NOT_STARTED with no actuals). */
    progress: canonicalProgressSchema.nullable(),
    /**
     * What a SchedulePoint file said about this activity's picture. Optional, so a foreign file and the
     * MSPDI adapter produce exactly what they always did: absent means the file said nothing.
     */
    layout: canonicalActivityLayoutSchema.optional(),
    /**
     * The engine-derived duration of a `WBS_SUMMARY` or `LEVEL_OF_EFFORT` in working minutes
     * (ADR-0197). Present only on an EXPORT to a format that states it (MSPDI), and only where the
     * engine wrote one — so a foreign file, an import and the XER emitter never see it.
     */
    derivedDurationMinutes: z.number().int().min(0).optional(),
    /** The calculated dates and float, so another tool can draw the plan without scheduling it. Export only. */
    computed: canonicalComputedDatesSchema.optional(),
  })
  .strict();
export type CanonicalActivity = z.infer<typeof canonicalActivitySchema>;

/** A canonical relationship (typed, lagged edge). Lag is in working-minutes and may be negative. */
export const canonicalRelationshipSchema = z
  .object({
    /** Source-local identifier, unique within the file. */
    id: z.string().min(1),
    predecessorId: z.string().min(1),
    successorId: z.string().min(1),
    type: canonicalRelationshipTypeSchema,
    lagMinutes: z.number().int(),
  })
  .strict();
export type CanonicalRelationship = z.infer<typeof canonicalRelationshipSchema>;

/**
 * A canonical resource → an org-scoped SchedulePoint `Resource` (ADR-0039). `cost`/`max-units` columns
 * are reserved (nullable) and unset by the M2 XER mapping; `calendarId` references a `CanonicalCalendar`.
 */
export const canonicalResourceSchema = z
  .object({
    /** Source-local identifier, unique within the file (the mapper's stable key). */
    id: z.string().min(1),
    name: z.string().min(1),
    /** The planner-facing resource code; null when the source has none. */
    code: z.string().min(1).nullable(),
    kind: canonicalResourceKindSchema,
    /** Source-local calendar id (see `CanonicalCalendar.id`); null = no own calendar. */
    calendarId: z.string().min(1).nullable(),
    /** Reserved cost rate (ADR-0042); null = unset. */
    costPerUnit: z.number().nullable(),
    /** Reserved levelling capacity ceiling (ADR-0041); null = uncapped. */
    maxUnitsPerHour: z.number().nullable(),
  })
  .strict();
export type CanonicalResource = z.infer<typeof canonicalResourceSchema>;

/**
 * A canonical resource assignment → a SchedulePoint `ResourceAssignment` join (ADR-0039/0040). At most
 * one assignment per activity may be `isDriving` and a `MATERIAL` resource may never drive — both are
 * enforced by the validate step.
 */
export const canonicalAssignmentSchema = z
  .object({
    /** Source-local identifier, unique within the file. */
    id: z.string().min(1),
    /** Source-local id of the assigned activity (see `CanonicalActivity.id`). */
    activityId: z.string().min(1),
    /** Source-local id of the assigned resource (see `CanonicalResource.id`). */
    resourceId: z.string().min(1),
    /** Budgeted units of work. Non-negative. */
    budgetedUnits: z.number().min(0),
    /** Units-per-hour rate (ADR-0040); null = the units triad is inert. Non-negative. */
    unitsPerHour: z.number().min(0).nullable(),
    isDriving: z.boolean(),
    /** Actual units of work performed (progress). Non-negative; defaults to 0. */
    actualUnits: z.number().min(0).default(0),
    /**
     * Working minutes into the activity at which this resource joins it (ADR-0071 §1). Non-negative;
     * **defaults to 0**, which is "joins with the activity" and the value every parser produces today.
     *
     * The field exists in the canonical model and is **written by no parser and read by no emitter**,
     * which is deliberate rather than unfinished (ADR-0071 §5). This repository's own P6-class fixture
     * declares `TASKRSRC` as `taskrsrc_id task_id rsrc_id target_qty target_qty_per_hr driving_flag
     * act_reg_qty` — **no lag column of any kind** — so it contains no evidence of the P6 field's name,
     * its units, or whether P6 emits one at all. Coding it from memory is the ADR-0058 failure mode
     * with a column name attached. MSPDI's `<Assignment><Delay>` is a plausible equivalent and sits in
     * the same confirm-first bucket: read nowhere in this repo, checked against no real file.
     *
     * So the shape is here — a plan authored in SchedulePoint carries the field through the model
     * unchanged, and the day a real export is inspected the parsers have somewhere to put it — and
     * until then **both directions report the drop** rather than passing a silent zero off as fidelity.
     */
    lagMinutes: z.number().int().min(0).default(0),
  })
  .strict();
export type CanonicalAssignment = z.infer<typeof canonicalAssignmentSchema>;

/** The source project → a new SchedulePoint plan. `dataDate` maps to `plannedStart` (ADR-0050 table). */
export const canonicalProjectSchema = z
  .object({
    /** Source-local project identifier. */
    id: z.string().min(1),
    name: z.string().min(1),
    /** The project data date (`YYYY-MM-DD`, ADR-0023); the schedule's time anchor. */
    dataDate: isoDateSchema,
    /** Source-local id of the plan-default calendar (see `CanonicalCalendar.id`); null = first calendar. */
    defaultCalendarId: z.string().min(1).nullable(),
  })
  .strict();
export type CanonicalProject = z.infer<typeof canonicalProjectSchema>;

/**
 * **The swimlanes a SchedulePoint file carried for the whole plan** (swimlanes M4-T4): where the
 * plan's swimlanes come from and, in display order, the hand-made ones. Names are final: trimmed,
 * bounded to the database's name shape and unique ignoring case (`schema-design.md` §9).
 */
export const canonicalSwimlanesSchema = z
  .object({
    source: z.enum(['NONE', 'MANUAL', 'WBS']),
    /** 1 to 3 when the source is `WBS`, null otherwise (`ck_plans_swimlane_source_level`). */
    wbsLevel: z.number().int().min(1).max(3).nullable(),
    names: z.array(z.string().min(1).max(80)).max(100),
  })
  .strict();
export type CanonicalSwimlanes = z.infer<typeof canonicalSwimlanesSchema>;

/**
 * One activity note (ADR-0046), already plain text and within the note shape: 1 to 5,000 characters.
 * A remark longer than that arrives as consecutive notes, so a model never carries one the database
 * would refuse.
 */
export const canonicalNoteSchema = z
  .object({
    /** The id of the activity the note belongs to (a real activity or a WBS summary). */
    activityId: z.string().min(1),
    body: z.string().min(1).max(NOTE_BODY_MAX),
  })
  .strict();
export type CanonicalNote = z.infer<typeof canonicalNoteSchema>;

/** Provenance of a parsed model — echoed into the `InterchangeReport`. */
export const canonicalSourceMetaSchema = z
  .object({
    format: interchangeFormatSchema,
    /** The source schema/tool version if the parser could read one (XER `ERMHDR`, MSPDI `SaveVersion`). */
    version: z.string().min(1).nullable(),
    /** Original upload filename, for the report only — never used as a filesystem path. */
    filename: z.string().min(1).nullable(),
  })
  .strict();
export type CanonicalSourceMeta = z.infer<typeof canonicalSourceMetaSchema>;

/**
 * The whole format-agnostic graph a parser produces for one source project. M1's core network (project,
 * calendars, activities, relationships) plus M2's org-scoped resource library + assignments (ADR-0039).
 * Multi-project sources yield one `CanonicalModel` per imported project (never a silent partial).
 */
export const canonicalModelSchema = z
  .object({
    source: canonicalSourceMetaSchema,
    project: canonicalProjectSchema,
    calendars: z.array(canonicalCalendarSchema),
    activities: z.array(canonicalActivitySchema),
    relationships: z.array(canonicalRelationshipSchema),
    resources: z.array(canonicalResourceSchema),
    assignments: z.array(canonicalAssignmentSchema),
    /** Present only when a SchedulePoint file carried swimlanes; absent for every foreign file. */
    swimlanes: canonicalSwimlanesSchema.optional(),
    /** In source order. Present only when the file carried a readable note, so a file without any is unchanged. */
    notes: z.array(canonicalNoteSchema).optional(),
  })
  .strict();
export type CanonicalModel = z.infer<typeof canonicalModelSchema>;
