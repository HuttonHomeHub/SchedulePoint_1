import type {
  CanonicalActivity,
  CanonicalActivityStatus,
  CanonicalActivityType,
  CanonicalAssignment,
  CanonicalCalendar,
  CanonicalCalendarSourceType,
  CanonicalConstraintType,
  CanonicalModel,
  CanonicalPercentCompleteType,
  CanonicalProgress,
  CanonicalProject,
  CanonicalRelationship,
  CanonicalRelationshipType,
  CanonicalResource,
  CanonicalResourceKind,
} from './canonical.js';
import { NoteCollector } from './note-import.js';
import { cleanNoteText, SCHEDULEPOINT_NOTES_TOPIC } from './note-text.js';
import type { ReportFinding } from './report.js';
import { fallbackWorkWeek, parseClndrData } from './xer-calendar.js';
import { decodeLayoutFields } from './xer-layout-fields.js';
import type { XerDocument } from './xer-parser.js';

/**
 * The **XER → canonical adapter** (ADR-0050, Task 1.3 step 1). This is the only place P6's XER
 * vocabulary and conventions live: table names (`PROJECT`/`TASK`/`TASKPRED`/`CALENDAR`), field names
 * (`task_code`, `pred_type`, `lag_hr_cnt`, …), the **hours → working-minutes** unit convention, the
 * `TT_*`/`PR_*` enum spellings, and the multi-project "first-with-report" rule. It turns a parsed
 * {@link XerDocument} into the format-neutral {@link CanonicalModel} plus a flat list of
 * {@link ReportFinding}s (unit coercions, unmapped kinds, dropped tables). Downstream steps never see
 * an XER concept.
 *
 * Pure + deterministic: no I/O, clock or randomness. Structural impossibilities the parser could not
 * catch (no PROJECT row, no usable data date) are returned as a typed error — everything else is
 * coerced/mapped and reported, never thrown.
 */

// ---------------------------------------------------------------------------------------------------------
// XER table + field names (the P6 vocabulary — kept together as the mapping contract's source spelling).
// ---------------------------------------------------------------------------------------------------------

const TABLE = {
  project: 'PROJECT',
  task: 'TASK',
  taskPred: 'TASKPRED',
  calendar: 'CALENDAR',
  // M2 tables (WBS / resources / assignments) — now mapped, no longer dropped (ADR-0038/0039/0040).
  projwbs: 'PROJWBS',
  rsrc: 'RSRC',
  taskRsrc: 'TASKRSRC',
  // Activity notes (ADR-0046): one row per memo, optionally named by a `MEMOTYPE` notebook topic.
  taskMemo: 'TASKMEMO',
  memoType: 'MEMOTYPE',
  // P6's classification codes (ADR-0050): read for the report only, until the plan can hold them.
  actvType: 'ACTVTYPE',
  taskActv: 'TASKACTV',
} as const;

/**
 * P6 `task_type` → canonical activity type. A type absent from this map is coerced to `TASK` and
 * reported — which is the right answer only when the product genuinely has no equivalent
 * (`TT_WBS`, and P6's hammock), and was the wrong answer for `TT_LOE` for as long as it sat here.
 */
const TASK_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalActivityType>> = {
  TT_Task: 'TASK',
  TT_Rsrc: 'RESOURCE_DEPENDENT', // resource-dependent scheduling.
  TT_Mile: 'START_MILESTONE',
  TT_FinMile: 'FINISH_MILESTONE',
  // Level of Effort (ADR-0035 §21). P6 gives an LOE a `target_drtn_hr_cnt` like any other task and
  // SchedulePoint carries it through, but neither engine uses it as the span: an LOE covers the
  // earliest SS-predecessor start to the latest FF-successor finish. Its duration is consumed only
  // as a lag bound, so importing it verbatim is harmless and keeps a round-trip lossless.
  TT_LOE: 'LEVEL_OF_EFFORT',
};

/** P6 `pred_type` → canonical relationship type. */
const PRED_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalRelationshipType>> = {
  PR_FS: 'FS',
  PR_SS: 'SS',
  PR_FF: 'FF',
  PR_SF: 'SF',
};

/**
 * P6 `cstr_type` → canonical `ConstraintType` (ADR-0035 §7). `CS_ALAP` and `CS_EXPFIN` are handled
 * separately (they are not type/date constraints — ALAP sets the activity flag, Expected-Finish routes
 * to progress); any other value is dropped + reported.
 */
const CSTR_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalConstraintType>> = {
  CS_MSO: 'MSO',
  CS_MSOA: 'SNET',
  CS_MSOB: 'SNLT',
  CS_MEO: 'MFO',
  CS_MEOA: 'FNET',
  CS_MEOB: 'FNLT',
  CS_MANDSTART: 'MANDATORY_START',
  CS_MANDFIN: 'MANDATORY_FINISH',
};

/** P6 `status_code` → canonical activity status (a provisional source status; the validate step derives the final). */
const STATUS_CODE_TO_CANONICAL: Readonly<Record<string, CanonicalActivityStatus>> = {
  TK_NotStart: 'NOT_STARTED',
  TK_Active: 'IN_PROGRESS',
  TK_Complete: 'COMPLETE',
};

/** P6 `complete_pct_type` → canonical percent-complete type (ADR-0042). Unknown → `DURATION`. */
const PCT_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalPercentCompleteType>> = {
  CP_Drtn: 'DURATION',
  CP_Units: 'UNITS',
  CP_Phys: 'PHYSICAL',
};

/**
 * P6 `CALENDAR.clndr_type` → the canonical calendar **source type** (ADR-0053 §5). This is the field
 * that tells us whether a calendar is P6's *global* library, one *project's* own, or a *resource's* —
 * the only signal in the file about which SchedulePoint tier it belongs in. An absent column (an older
 * export, or a hand-built fixture) or an unrecognised value falls back to `PROJECT`, the safe tier.
 */
const CLNDR_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalCalendarSourceType>> = {
  CA_Base: 'GLOBAL',
  CA_Project: 'PROJECT',
  CA_Rsrc: 'RESOURCE',
};

/** P6 `rsrc_type` → canonical `ResourceKind` (ADR-0039). Unknown → `LABOUR` + reported. */
const RSRC_TYPE_TO_CANONICAL: Readonly<Record<string, CanonicalResourceKind>> = {
  RT_Labor: 'LABOUR',
  RT_Equip: 'EQUIPMENT',
  RT_Mat: 'MATERIAL',
};

/**
 * Look up an enum value by an **attacker-controlled** XER field value without inheriting an
 * `Object.prototype` member. A plain object literal returns real inherited members for keys like
 * `__proto__` / `constructor` / `toString` / `valueOf`, so `TABLE[key]` would be truthy (not
 * `undefined`) for those magic strings — silently bypassing the "unmapped → coerce + report" branch and
 * leaking a non-enum value downstream. Guarding with `Object.hasOwn` makes every unrecognised source
 * value (magic or not) miss, so the coerce-and-report contract holds for the whole XER key space.
 */
function lookup<T>(table: Readonly<Record<string, T>>, key: string): T | undefined {
  return Object.hasOwn(table, key) ? table[key] : undefined;
}

/** Signed working-minute bound (± ~10 years) mirroring the domain `lag_minutes` / duration CHECK range. */
const MINUTE_BOUND = 5_256_000;

// ---------------------------------------------------------------------------------------------------------
// Typed adapter result.
// ---------------------------------------------------------------------------------------------------------

export interface XerAdaptError {
  readonly code: 'NO_PROJECT' | 'NO_DATA_DATE';
  readonly message: string;
}

export type XerAdaptResult =
  | { ok: true; model: CanonicalModel; findings: ReportFinding[] }
  | { ok: false; error: XerAdaptError };

// ---------------------------------------------------------------------------------------------------------
// Small typed accessors (XER row values are `string`; a missing field is `undefined`).
// ---------------------------------------------------------------------------------------------------------

/** A trimmed, non-empty field value, or `undefined` (empty strings collapse to `undefined`). */
function field(row: ReadonlyMap<string, string>, name: string): string | undefined {
  const value = row.get(name);
  if (value === undefined) return undefined;
  const trimmed = value.trim();
  return trimmed === '' ? undefined : trimmed;
}

/** A finite numeric field value, or `undefined`. */
function numField(row: ReadonlyMap<string, string>, name: string): number | undefined {
  const raw = field(row, name);
  if (raw === undefined) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** The `YYYY-MM-DD` prefix of an XER datetime (`"2026-01-05 08:00"` → `"2026-01-05"`), or `undefined`. */
function isoDateField(row: ReadonlyMap<string, string>, name: string): string | undefined {
  const raw = field(row, name);
  if (raw === undefined) return undefined;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  return m === null ? undefined : `${m[1]}-${m[2]}-${m[3]}`;
}

function rowsOf(document: XerDocument, name: string): ReadonlyArray<ReadonlyMap<string, string>> {
  return document.tables.get(name)?.rows ?? [];
}

/** How many type names the codes finding spells out before it says "and N more". */
const CODE_TYPE_NAMES_SHOWN = 5;

/** The longest code-type name the report spells out, in characters. */
const CODE_TYPE_NAME_MAX = 100;

/**
 * The one `drop` for P6's classification codes (`ACTVTYPE` / `TASKACTV`), which the plan cannot hold yet.
 * Until this existed they were dropped without a word, against ADR-0050's rule that nothing is lost
 * unreported. Only `actv_code_type_id`, `actv_code_type` and `proj_id` are read, all named in public
 * sources (`docs/specs/p6-activity-codes/m0-record.md` says how many each has), and each degrades to a
 * count or an id when the file spells it differently. The value table `ACTVCODE` is not read at all,
 * because its column names are unconfirmed and are not guessed (ADR-0071 §5).
 *
 * A type is named when this project's activities carry a value of it, or when it is scoped to this
 * project; a global type nothing here uses is not, since every export lists all of them. A row with no
 * `proj_id` counts as this project's, mirroring the TASK loop. No finding when there is nothing to name,
 * so a file without codes reports exactly what it reported before.
 */
function reportUnreadCodes(document: XerDocument, projId: string): ReportFinding[] {
  const isThisProject = (row: ReadonlyMap<string, string>): boolean => {
    const rowProject = field(row, 'proj_id');
    return rowProject === undefined || rowProject === projId;
  };

  const used = new Set<string>();
  let carried = 0;
  for (const row of rowsOf(document, TABLE.taskActv)) {
    if (!isThisProject(row)) continue;
    carried += 1;
    const typeId = field(row, 'actv_code_type_id');
    if (typeId !== undefined) used.add(typeId);
  }

  // A Map, not an object: type names come from the file and one may be `__proto__`. A type whose name
  // is missing, or empty once cleaned, maps to `undefined`: its id is an internal counter, not shown.
  const names = new Map<string, string | undefined>();
  for (const row of rowsOf(document, TABLE.actvType)) {
    const typeId = field(row, 'actv_code_type_id');
    if (typeId === undefined) continue;
    const ownedHere = field(row, 'proj_id') === projId;
    if (!used.has(typeId) && !ownedHere) continue;
    names.set(typeId, displayName(field(row, 'actv_code_type')));
  }
  for (const typeId of used) if (!names.has(typeId)) names.set(typeId, undefined);

  if (carried === 0 && names.size === 0) return [];

  const listed = [...names.values()];
  const allNamed = listed.every((name) => name !== undefined);
  const more = listed.length - CODE_TYPE_NAMES_SHOWN;
  const typeCount = `${String(names.size)} code type${names.size === 1 ? '' : 's'}`;
  const typePhrase = allNamed
    ? `${typeCount} (${listed.slice(0, CODE_TYPE_NAMES_SHOWN).join(', ')}${more > 0 ? ` and ${String(more)} more` : ''})`
    : typeCount;
  const valuePhrase = `${String(carried)} value${carried === 1 ? '' : 's'} set on activities`;
  let detail: string;
  if (names.size === 0) detail = `${valuePhrase} were not imported`;
  else if (carried > 0) detail = `${typePhrase} and ${valuePhrase} were not imported`;
  else {
    detail = `${typePhrase} ${names.size === 1 ? 'was' : 'were'} not imported; no activity uses ${names.size === 1 ? 'it' : 'them'}`;
  }
  return [
    {
      kind: 'drop',
      entity: 'P6 activity codes',
      sourceRef: null,
      detail,
      reason:
        'SchedulePoint does not bring in P6 codes yet. Your activities, dates, logic and WBS are unaffected, and the codes stay in the original file',
    },
  ];
}

/**
 * A code type's name as the report shows it: invisible and control characters removed (the note rule,
 * `cleanNoteText`), runs of whitespace folded, and cut at {@link CODE_TYPE_NAME_MAX} characters with an
 * ellipsis so one long name cannot crowd the others out of the report's detail budget.
 */
function displayName(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const clean = cleanNoteText(raw).replace(/\s+/g, ' ');
  if (clean === '') return undefined;
  const chars = Array.from(clean);
  return chars.length > CODE_TYPE_NAME_MAX
    ? `${chars.slice(0, CODE_TYPE_NAME_MAX - 1).join('')}…`
    : clean;
}

/**
 * Convert an hours value to working-minutes, clamped to the ± bound. Returns the coerced minutes plus a
 * flag when the conversion was **lossy** (rounded or clamped) — an exact hours→minutes conversion loses
 * no data and is therefore not reported; only rounding/clamping is an approximation worth surfacing.
 */
function hoursToMinutes(
  hours: number,
  signed: boolean,
): { minutes: number; rounded: boolean; clamped: boolean } {
  const rawMinutes = hours * 60;
  let minutes = Math.round(rawMinutes);
  const rounded = Math.abs(rawMinutes - minutes) > 1e-9;
  const lower = signed ? -MINUTE_BOUND : 0;
  let clamped = false;
  if (minutes < lower) {
    minutes = lower;
    clamped = true;
  } else if (minutes > MINUTE_BOUND) {
    minutes = MINUTE_BOUND;
    clamped = true;
  }
  return { minutes, rounded, clamped };
}

/**
 * Classify one P6 constraint slot (`cstr_type[2]` + `cstr_date[2]`). A recognised constraint yields a
 * type + its date (date may be null — the validate step drops an orphan); `CS_ALAP` sets the ALAP flag;
 * `CS_EXPFIN` routes its date to the Expected-Finish progress field; anything unrecognised is dropped +
 * reported. An absent slot yields `none`.
 */
type ConstraintSlot =
  | {
      readonly kind: 'constraint';
      readonly type: CanonicalConstraintType;
      readonly date: string | null;
    }
  | { readonly kind: 'alap' }
  | { readonly kind: 'expectedFinish'; readonly date: string | null }
  | { readonly kind: 'none' };

function mapConstraintSlot(
  row: ReadonlyMap<string, string>,
  typeField: string,
  dateField: string,
  taskId: string,
  findings: ReportFinding[],
): ConstraintSlot {
  const rawType = field(row, typeField);
  if (rawType === undefined) return { kind: 'none' };
  if (rawType === 'CS_ALAP') return { kind: 'alap' };
  if (rawType === 'CS_EXPFIN')
    return { kind: 'expectedFinish', date: isoDateField(row, dateField) ?? null };
  const type = lookup(CSTR_TYPE_TO_CANONICAL, rawType);
  if (type === undefined) {
    findings.push({
      kind: 'approximation',
      entity: 'constraint',
      sourceRef: taskId,
      detail: `constraint "${rawType}" is not one SchedulePoint has, and was left out`,
      reason: 'the activity keeps its dates and logic without it',
    });
    return { kind: 'none' };
  }
  return { kind: 'constraint', type, date: isoDateField(row, dateField) ?? null };
}

/**
 * The activity's percent complete. SchedulePoint's own XER states it in `complete_pct`. P6 does not:
 * it calculates duration percent complete from the original and remaining durations, so without the
 * column the same sum is done here. Before this, finished P6 work arrived as "Complete, 0%".
 */
function percentCompleteOf(
  row: ReadonlyMap<string, string>,
  status: CanonicalActivityStatus,
  type: CanonicalPercentCompleteType,
  physical: number | undefined,
): number {
  const stated = numField(row, 'complete_pct');
  if (stated !== undefined) return Math.round(stated);
  if (status === 'COMPLETE') return 100;
  if (status !== 'IN_PROGRESS') return 0;
  if (type === 'PHYSICAL') return Math.round(physical ?? 0);
  const original = numField(row, 'target_drtn_hr_cnt');
  const remaining = numField(row, 'remain_drtn_hr_cnt');
  if (original === undefined || remaining === undefined || original <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0, (original - remaining) / original)) * 100);
}

/**
 * Map a TASK row's progress columns (ADR-0035 §6, ADR-0042) to a {@link CanonicalProgress}, or null when
 * the activity is un-progressed (a NOT_STARTED activity with no actuals/remaining/expected/physical). The
 * source `status_code` is provisional — the validate step derives the final status from the actuals.
 * `expectedFinishFromConstraint` is the date routed here from a `CS_EXPFIN` constraint (used when the row
 * has no dedicated `reend_date`).
 */
function mapProgress(
  row: ReadonlyMap<string, string>,
  expectedFinishFromConstraint: string | null,
): CanonicalProgress | null {
  const statusCode = field(row, 'status_code');
  const status: CanonicalActivityStatus =
    statusCode === undefined
      ? 'NOT_STARTED'
      : (lookup(STATUS_CODE_TO_CANONICAL, statusCode) ?? 'NOT_STARTED');

  const phys = numField(row, 'phys_complete_pct');
  const physicalPercentComplete = phys === undefined ? null : Math.round(phys);
  const pctTypeCode = field(row, 'complete_pct_type');
  const percentCompleteType: CanonicalPercentCompleteType =
    pctTypeCode === undefined
      ? 'DURATION'
      : (lookup(PCT_TYPE_TO_CANONICAL, pctTypeCode) ?? 'DURATION');

  const percentComplete = percentCompleteOf(row, status, percentCompleteType, phys);

  const actualStart = isoDateField(row, 'act_start_date') ?? null;
  const actualFinish = isoDateField(row, 'act_end_date') ?? null;
  const suspendDate = isoDateField(row, 'suspend_date') ?? null;
  const resumeDate = isoDateField(row, 'resume_date') ?? null;
  const expectedFinish = isoDateField(row, 'reend_date') ?? expectedFinishFromConstraint;

  const remainHours = numField(row, 'remain_drtn_hr_cnt');
  // P6 writes a remaining duration on every task. On one that has not started and still has all of it to
  // do, that is not progress, and keeping it would hold the activity to a length nobody reported.
  const nothingDone =
    status === 'NOT_STARTED' && remainHours === numField(row, 'target_drtn_hr_cnt');
  const remainingDurationMinutes =
    remainHours === undefined || nothingDone ? null : hoursToMinutes(remainHours, false).minutes;

  // A NOT_STARTED activity with no progress signal at all carries no progress (null) — the domain default.
  const isDefault =
    status === 'NOT_STARTED' &&
    percentComplete === 0 &&
    physicalPercentComplete === null &&
    actualStart === null &&
    actualFinish === null &&
    suspendDate === null &&
    resumeDate === null &&
    expectedFinish === null &&
    remainingDurationMinutes === null;
  if (isDefault) return null;

  return {
    status,
    percentComplete,
    percentCompleteType,
    physicalPercentComplete,
    actualStart,
    actualFinish,
    remainingDurationMinutes,
    suspendDate,
    resumeDate,
    expectedFinish,
  };
}

// ---------------------------------------------------------------------------------------------------------
// The adapter.
// ---------------------------------------------------------------------------------------------------------

/**
 * `day_hr_cnt` as the canonical `hoursPerDay`, or nothing when the source omits it or gives a value
 * outside a day. Absent lets the target apply its own default rather than importing a zero — the
 * factor divides durations, so a nonsense value would be worse than none.
 */
function hoursPerDayField(row: ReadonlyMap<string, string>): { hoursPerDay?: number } {
  const hours = numField(row, 'day_hr_cnt');
  if (hours === undefined || !Number.isFinite(hours) || hours <= 0 || hours > 24) return {};
  return { hoursPerDay: hours };
}

export function adaptXerToCanonical(
  document: XerDocument,
  filename: string | null,
): XerAdaptResult {
  const findings: ReportFinding[] = [];

  // --- Project (one plan per source project; multi-project → first + report) ------------------------
  const projectRows = rowsOf(document, TABLE.project);
  const firstProject = projectRows[0];
  if (firstProject === undefined) {
    return {
      ok: false,
      error: { code: 'NO_PROJECT', message: 'The XER file contains no PROJECT record to import.' },
    };
  }
  if (projectRows.length > 1) {
    findings.push({
      kind: 'drop',
      entity: 'project',
      sourceRef: null,
      detail: `${projectRows.length - 1} additional project(s) in the file were not imported`,
      reason: 'one import makes one plan, from the first project in the file',
    });
  }

  const projId = field(firstProject, 'proj_id') ?? 'PROJECT';
  const dataDate =
    isoDateField(firstProject, 'last_recalc_date') ?? isoDateField(firstProject, 'plan_start_date');
  if (dataDate === undefined) {
    return {
      ok: false,
      error: {
        code: 'NO_DATA_DATE',
        message: 'The XER project has no data date (last_recalc_date / plan_start_date).',
      },
    };
  }

  // --- Calendars ------------------------------------------------------------------------------------
  const calendarRows = rowsOf(document, TABLE.calendar);
  const knownCalendarIds = new Set<string>();
  const calendars: CanonicalCalendar[] = [];
  let defaultFlaggedCalendarId: string | undefined;
  for (const row of calendarRows) {
    const clndrId = field(row, 'clndr_id');
    if (clndrId === undefined) continue; // a calendar with no id cannot be referenced.
    knownCalendarIds.add(clndrId);
    if (field(row, 'default_flag') === 'Y') defaultFlaggedCalendarId ??= clndrId;

    const name = field(row, 'clndr_name') ?? `Calendar ${clndrId}`;
    const parsed = parseClndrData(row.get('clndr_data'), clndrId);
    findings.push(...parsed.findings);

    // The P6 tier this calendar came from (ADR-0053 §5). An absent column falls back silently to the
    // safe `PROJECT` default (nothing was mis-read — the source simply did not say); a value that IS
    // present but unrecognised is reported, because that one we did not understand.
    const clndrType = field(row, 'clndr_type');
    const sourceType =
      clndrType === undefined ? 'PROJECT' : lookup(CLNDR_TYPE_TO_CANONICAL, clndrType);
    if (sourceType === undefined) {
      findings.push({
        kind: 'approximation',
        entity: 'calendar',
        sourceRef: clndrId,
        detail: `unrecognised calendar type "${clndrType ?? ''}" treated as a project calendar`,
        reason: 'the file’s calendar type was not recognised',
      });
    }
    const resolvedSourceType: CanonicalCalendarSourceType = sourceType ?? 'PROJECT';

    if (parsed.hasWorkingTime) {
      calendars.push({
        id: clndrId,
        name,
        sourceType: resolvedSourceType,
        // P6's standard working day (ADR-0068). Read on EVERY calendar, not just the fallback
        // path below — it is the factor the target measures every duration and lag against, so
        // dropping it retimes the whole imported plan by the ratio between it and 24.
        ...hoursPerDayField(row),
        workWeek: parsed.workWeek,
        exceptions: parsed.exceptions,
      });
    } else {
      const hoursPerDay = numField(row, 'day_hr_cnt');
      calendars.push({
        id: clndrId,
        name,
        sourceType: resolvedSourceType,
        ...hoursPerDayField(row),
        workWeek: fallbackWorkWeek(hoursPerDay),
        exceptions: parsed.exceptions,
      });
      findings.push({
        kind: 'approximation',
        entity: 'calendar',
        sourceRef: clndrId,
        detail: `no readable weekly work pattern; set to Mon–Fri ${Math.min(24, Math.max(1, Math.round(hoursPerDay ?? 8)))}h/day`,
        reason: 'the file gives no working hours for it',
      });
    }
  }
  if (calendars.length > 0) {
    findings.push({
      routine: true,
      kind: 'drop',
      entity: 'calendar',
      sourceRef: null,
      detail:
        'each calendar’s working hours and holidays came across; its weekly hour total and its link to a base calendar did not',
      reason: 'SchedulePoint calendars do not hold these',
    });
  }

  const projectClndrId = field(firstProject, 'clndr_id');
  const defaultCalendarId =
    projectClndrId !== undefined && knownCalendarIds.has(projectClndrId)
      ? projectClndrId
      : (defaultFlaggedCalendarId ?? calendars[0]?.id ?? null);

  // P6 keeps a project's title on its top WBS row; `proj_short_name` is the project ID.
  const projectNode = rowsOf(document, TABLE.projwbs).find(
    (row) => field(row, 'proj_node_flag') === 'Y' && (field(row, 'proj_id') ?? projId) === projId,
  );
  // SchedulePoint writes that row only because P6 needs one. In a file straight from SchedulePoint it
  // stands for the plan itself, so importing it as a summary would add a bar the plan never had.
  const ownRootId =
    projectNode !== undefined && document.header.fields.includes('SchedulePoint')
      ? field(projectNode, 'wbs_id')
      : undefined;
  const parentKeyOf = (wbsId: string | undefined): string | null =>
    wbsId === undefined || wbsId === ownRootId ? null : `wbs:${wbsId}`;

  const project: CanonicalProject = {
    id: projId,
    name:
      (projectNode === undefined ? undefined : field(projectNode, 'wbs_name')) ??
      field(firstProject, 'proj_short_name') ??
      projId,
    dataDate,
    defaultCalendarId,
  };

  // --- WBS structure (PROJWBS → WBS_SUMMARY activities, ADR-0038) ------------------------------------
  // WBS ids and TASK ids are disjoint P6 counters that can numerically collide, so a WBS node's key is
  // prefixed (`wbs:<wbs_id>`) — only the WBS key space is prefixed. The project-root WBS (parent absent or
  // self-referential) maps to a null parent.
  // Skip only WBS nodes explicitly belonging to another project (a row with no proj_id is treated as this
  // project's, mirroring the TASK loop, so it is never silently dropped).
  const isThisProjectWbs = (row: ReadonlyMap<string, string>): boolean => {
    const wbsProj = field(row, 'proj_id');
    return wbsProj === undefined || wbsProj === projId;
  };
  const wbsSummaries: CanonicalActivity[] = [];
  for (const row of rowsOf(document, TABLE.projwbs)) {
    if (!isThisProjectWbs(row)) continue;
    const wbsId = field(row, 'wbs_id');
    if (wbsId === undefined || wbsId === ownRootId) continue;
    const parentWbsId = field(row, 'parent_wbs_id');
    const parentId = parentWbsId === wbsId ? null : parentKeyOf(parentWbsId);
    wbsSummaries.push({
      id: `wbs:${wbsId}`,
      code: field(row, 'wbs_short_name') ?? wbsId,
      name: field(row, 'wbs_name') ?? field(row, 'wbs_short_name') ?? wbsId,
      type: 'WBS_SUMMARY',
      durationMinutes: 0,
      calendarId: null,
      parentId,
      constraintType: null,
      constraintDate: null,
      secondaryConstraintType: null,
      secondaryConstraintDate: null,
      scheduleAsLateAsPossible: false,
      progress: null,
    });
  }

  // --- Activities -----------------------------------------------------------------------------------
  const taskActivities: CanonicalActivity[] = [];
  for (const row of rowsOf(document, TABLE.task)) {
    const taskId = field(row, 'task_id');
    if (taskId === undefined) {
      findings.push({
        kind: 'drop',
        entity: 'activity',
        sourceRef: null,
        detail: 'a TASK row with no task_id was not imported',
        reason: 'the row has no identifier, so nothing can refer to it',
      });
      continue;
    }

    // Type mapping (unmapped → TASK + report).
    const rawType = field(row, 'task_type');
    let type = rawType === undefined ? 'TASK' : lookup(TASK_TYPE_TO_CANONICAL, rawType);
    if (type === undefined) {
      type = 'TASK';
      findings.push({
        kind: 'approximation',
        entity: 'activity',
        sourceRef: taskId,
        detail: `activity type "${rawType}" is not one SchedulePoint has; imported as a task`,
        reason: 'the nearest type was used',
      });
    }

    // Duration: XER stores hours (`target_drtn_hr_cnt`); ×60 → working-minutes. A milestone is 0; a
    // TASK / RESOURCE_DEPENDENT carries a real duration. A `LEVEL_OF_EFFORT` carries one too: P6
    // gives it a duration like any other task and both engines take its SPAN from logic instead
    // (earliest SS-predecessor start → latest FF-successor finish, ADR-0035 §21), consuming the
    // duration only as a lag bound. Zeroing it here would lose data on a round-trip for no gain —
    // a summary is the type that genuinely has no duration of its own, and it is not in this branch.
    let durationMinutes = 0;
    if (type === 'TASK' || type === 'RESOURCE_DEPENDENT' || type === 'LEVEL_OF_EFFORT') {
      const hours = numField(row, 'target_drtn_hr_cnt') ?? numField(row, 'remain_drtn_hr_cnt') ?? 0;
      const coerced = hoursToMinutes(hours, false);
      durationMinutes = coerced.minutes;
      if (coerced.rounded || coerced.clamped) {
        findings.push({
          kind: 'approximation',
          entity: 'activity',
          sourceRef: taskId,
          detail: `duration ${hours}h → ${durationMinutes}min${coerced.clamped ? ' (clamped to range)' : ' (rounded)'}`,
          reason: 'SchedulePoint works in whole minutes',
        });
      }
    }

    let code = field(row, 'task_code');
    if (code === undefined) {
      code = taskId;
      findings.push({
        kind: 'approximation',
        entity: 'activity',
        sourceRef: taskId,
        detail: `activity had no task_code; using its id "${taskId}" as the code`,
        reason: 'every activity needs a code',
      });
    }

    const calendarId = field(row, 'clndr_id');
    let resolvedCalendarId: string | null = null;
    if (calendarId !== undefined) {
      if (knownCalendarIds.has(calendarId)) {
        resolvedCalendarId = calendarId;
      } else {
        findings.push({
          kind: 'approximation',
          entity: 'activity',
          sourceRef: taskId,
          detail: `activity calendar "${calendarId}" is unknown; falls back to the plan default`,
          reason: 'its calendar is not in the file',
        });
      }
    }

    // WBS parent: a real activity's `wbs_id` → its summary parent (see the WBS key-prefix note above).
    const wbsId = field(row, 'wbs_id');
    const parentId = parentKeyOf(wbsId);

    // Constraints (primary + secondary, ADR-0035 §7–§12) + ALAP + Expected-Finish routing.
    const primary = mapConstraintSlot(row, 'cstr_type', 'cstr_date', taskId, findings);
    const secondary = mapConstraintSlot(row, 'cstr_type2', 'cstr_date2', taskId, findings);
    let constraintType: CanonicalConstraintType | null = null;
    let constraintDate: string | null = null;
    let secondaryConstraintType: CanonicalConstraintType | null = null;
    let secondaryConstraintDate: string | null = null;
    let scheduleAsLateAsPossible = false;
    let expectedFinishFromConstraint: string | null = null;
    if (primary.kind === 'constraint') {
      constraintType = primary.type;
      constraintDate = primary.date;
    } else if (primary.kind === 'alap') {
      scheduleAsLateAsPossible = true;
    } else if (primary.kind === 'expectedFinish') {
      expectedFinishFromConstraint = primary.date;
    }
    if (secondary.kind === 'constraint') {
      secondaryConstraintType = secondary.type;
      secondaryConstraintDate = secondary.date;
    } else if (secondary.kind === 'alap') {
      scheduleAsLateAsPossible = true;
    } else if (secondary.kind === 'expectedFinish') {
      expectedFinishFromConstraint ??= secondary.date;
    }

    taskActivities.push({
      id: taskId,
      code,
      name: field(row, 'task_name') ?? code,
      type,
      durationMinutes,
      calendarId: resolvedCalendarId,
      parentId,
      constraintType,
      constraintDate,
      secondaryConstraintType,
      secondaryConstraintDate,
      scheduleAsLateAsPossible,
      progress: mapProgress(row, expectedFinishFromConstraint),
    });
  }

  // --- Activity notes (TASKMEMO, optionally named by MEMOTYPE; ADR-0046) ----------------------------
  // A topic is named only through a `memo_type` column on MEMOTYPE: that is the name this repository's own
  // writer uses and the only one it has seen, so a file that spells it differently reads as no topic
  // rather than as a guess. The exact SchedulePoint label means the memo is ours: split on the rule, no
  // prefix. Memos for another project are ignored (the extra projects are already reported above).
  const topicById = new Map<string, string>();
  for (const row of rowsOf(document, TABLE.memoType)) {
    const id = field(row, 'memo_type_id');
    const topic = field(row, 'memo_type');
    if (id !== undefined && topic !== undefined) topicById.set(id, topic);
  }
  const takenTaskIds = new Set(taskActivities.map((a) => a.id));
  const collector = new NoteCollector();
  for (const row of rowsOf(document, TABLE.taskMemo)) {
    const rowProject = field(row, 'proj_id');
    if (rowProject !== undefined && rowProject !== projId) continue;
    const memo = row.get('task_memo');
    if (memo === undefined || memo.trim() === '') continue;
    const taskId = field(row, 'task_id');
    if (taskId === undefined || !takenTaskIds.has(taskId)) {
      collector.orphan();
      continue;
    }
    const typeId = field(row, 'memo_type_id');
    const topic = typeId === undefined ? undefined : topicById.get(typeId);
    // The topic label is a convention, not proof the file is ours: anyone can write it. The only thing it
    // changes is how the memo is cut (on `<hr>`, with no prefix), and every note still passes the same
    // text step, so a forged label gains nothing a plain memo does not have.
    if (topic === SCHEDULEPOINT_NOTES_TOPIC) collector.add(taskId, memo, 'XER_SCHEDULEPOINT');
    else collector.add(taskId, memo, 'XER_FOREIGN', topic);
  }
  findings.push(...collector.findings());

  // WBS summaries precede real activities (their hierarchy is defined first); duplicate-code repair keeps
  // the earliest, so a code shared by a summary and an activity resolves deterministically.
  // --- SchedulePoint's own layout fields (layout-interchange, spec §4.4) -------------------------------
  // Read after every activity exists, so a value naming a row this import did not take is discarded and
  // counted rather than attached to nothing. A foreign file with no UDFTYPE table reads nothing here.
  const decoded = decodeLayoutFields(document, projId, {
    taskIds: new Set(taskActivities.map((a) => a.id)),
    wbsIds: new Set(wbsSummaries.map((a) => a.id.slice('wbs:'.length))),
  });
  findings.push(...decoded.findings);
  const withLayout = (activity: CanonicalActivity): CanonicalActivity => {
    const layout = decoded.layout.get(activity.id);
    return layout === undefined ? activity : { ...activity, layout };
  };
  const activities: CanonicalActivity[] = [...wbsSummaries, ...taskActivities].map(withLayout);

  // --- Relationships --------------------------------------------------------------------------------
  const relationships: CanonicalRelationship[] = [];
  const predRows = rowsOf(document, TABLE.taskPred);
  for (let i = 0; i < predRows.length; i += 1) {
    const row = predRows[i];
    if (row === undefined) continue;
    const predId = field(row, 'pred_task_id');
    const succId = field(row, 'task_id');
    if (predId === undefined || succId === undefined) {
      findings.push({
        kind: 'drop',
        entity: 'relationship',
        sourceRef: field(row, 'task_pred_id') ?? null,
        detail: 'a TASKPRED row with a missing endpoint id was not imported',
        reason: 'the link is incomplete in the file',
      });
      continue;
    }

    const rawType = field(row, 'pred_type');
    let type = rawType === undefined ? undefined : lookup(PRED_TYPE_TO_CANONICAL, rawType);
    if (type === undefined) {
      type = 'FS';
      findings.push({
        kind: 'approximation',
        entity: 'relationship',
        sourceRef: field(row, 'task_pred_id') ?? `${predId}->${succId}`,
        detail: `relationship type "${rawType ?? '(none)'}" is not one SchedulePoint has; imported as finish to start`,
        reason: 'the commonest type was used',
      });
    }

    const lagHours = numField(row, 'lag_hr_cnt') ?? 0;
    const coerced = hoursToMinutes(lagHours, true);
    if (coerced.rounded || coerced.clamped) {
      findings.push({
        kind: 'approximation',
        entity: 'relationship',
        sourceRef: field(row, 'task_pred_id') ?? `${predId}->${succId}`,
        detail: `lag ${lagHours}h → ${coerced.minutes}min${coerced.clamped ? ' (clamped to range)' : ' (rounded)'}`,
        reason: 'SchedulePoint works in whole minutes',
      });
    }

    relationships.push({
      id: field(row, 'task_pred_id') ?? `REL-${i + 1}`,
      predecessorId: predId,
      successorId: succId,
      type,
      lagMinutes: coerced.minutes,
    });
  }

  // --- Resources (RSRC → the org resource library, ADR-0039) ----------------------------------------
  const resources: CanonicalResource[] = [];
  for (const row of rowsOf(document, TABLE.rsrc)) {
    const rsrcId = field(row, 'rsrc_id');
    if (rsrcId === undefined) {
      findings.push({
        kind: 'drop',
        entity: 'resource',
        sourceRef: null,
        detail: 'a RSRC row with no rsrc_id was not imported',
        reason: 'the row has no identifier, so nothing can refer to it',
      });
      continue;
    }
    const rawKind = field(row, 'rsrc_type');
    let kind = rawKind === undefined ? 'LABOUR' : lookup(RSRC_TYPE_TO_CANONICAL, rawKind);
    if (kind === undefined) {
      kind = 'LABOUR';
      findings.push({
        kind: 'approximation',
        entity: 'resource',
        sourceRef: rsrcId,
        detail: `resource type "${rawKind}" is not one SchedulePoint has; imported as labour`,
        reason: 'the nearest kind was used',
      });
    }
    const code = field(row, 'rsrc_short_name') ?? null;
    // The resource calendar reference is resolved (or nulled + reported) by the validate step.
    resources.push({
      id: rsrcId,
      name: field(row, 'rsrc_name') ?? code ?? rsrcId,
      code,
      kind,
      calendarId: field(row, 'clndr_id') ?? null,
      costPerUnit: null,
      maxUnitsPerHour: null,
    });
  }

  // --- Resource assignments (TASKRSRC → ResourceAssignment, ADR-0039/0040) ---------------------------
  const assignments: CanonicalAssignment[] = [];
  const taskRsrcRows = rowsOf(document, TABLE.taskRsrc);
  for (let i = 0; i < taskRsrcRows.length; i += 1) {
    const row = taskRsrcRows[i];
    if (row === undefined) continue;
    const taskId = field(row, 'task_id');
    const rsrcId = field(row, 'rsrc_id');
    if (taskId === undefined || rsrcId === undefined) {
      findings.push({
        kind: 'drop',
        entity: 'assignment',
        sourceRef: field(row, 'taskrsrc_id') ?? null,
        detail: 'a TASKRSRC row with a missing task_id/rsrc_id was not imported',
        reason: 'the assignment is incomplete in the file',
      });
      continue;
    }
    const budgetedUnits = Math.max(0, numField(row, 'target_qty') ?? 0);
    const unitsPerHourRaw = numField(row, 'target_qty_per_hr');
    const unitsPerHour = unitsPerHourRaw === undefined ? null : Math.max(0, unitsPerHourRaw);
    const actualUnits = Math.max(
      0,
      (numField(row, 'act_reg_qty') ?? 0) + (numField(row, 'act_ot_qty') ?? 0),
    );
    assignments.push({
      id: field(row, 'taskrsrc_id') ?? `ASG-${i + 1}`,
      activityId: taskId,
      resourceId: rsrcId,
      budgetedUnits,
      unitsPerHour,
      isDriving: field(row, 'driving_flag') === 'Y',
      actualUnits,
      // Not read — see the finding below and `canonicalAssignmentSchema.lagMinutes`. Written
      // explicitly rather than left to the schema default so a reader of this block can see that the
      // omission is a decision, not an oversight.
      lagMinutes: 0,
    });
  }
  // The **capability** drop, reported once rather than per row (ADR-0071 §5). Unlike the export side
  // this cannot be conditional on there being something to lose: we cannot read the column, so we
  // cannot know whether the source had one. Saying so plainly is the honest position — the alternative
  // is a silent zero presented as fidelity, which is the ADR-0050 "best-effort is reported, never
  // silent" rule inverted.
  if (assignments.length > 0) {
    findings.push({
      routine: true,
      kind: 'drop',
      entity: 'assignment',
      sourceRef: null,
      detail: 'every resource starts with its activity; a later start for one resource is not read',
      reason: 'how P6 writes this is not confirmed, and it is not guessed at',
    });
  }

  findings.push(...reportUnreadCodes(document, projId));

  const model: CanonicalModel = {
    source: {
      format: 'XER',
      version: document.header.version === '' ? null : document.header.version,
      filename: filename === null || filename === '' ? null : filename,
    },
    project,
    calendars,
    activities,
    relationships,
    resources,
    assignments,
    ...(decoded.swimlanes === undefined ? {} : { swimlanes: decoded.swimlanes }),
    ...(collector.notes.length === 0 ? {} : { notes: collector.notes }),
  };

  return { ok: true, model, findings };
}
