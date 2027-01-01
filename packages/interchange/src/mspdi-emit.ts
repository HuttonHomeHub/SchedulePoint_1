import type {
  CanonicalActivity,
  CanonicalAssignment,
  CanonicalCalendar,
  CanonicalConstraintType,
  CanonicalModel,
  CanonicalProgress,
  CanonicalRelationship,
  CanonicalRelationshipType,
  CanonicalResource,
  CanonicalResourceKind,
  CanonicalShift,
  CanonicalWorkWeek,
} from './canonical.js';
import { branch, leaf, type MspdiNode } from './mspdi-serialiser.js';
import { noteBodiesToPlainNotes } from './note-text.js';
import type { ReportFinding } from './report.js';
import { workingClock } from './working-clock.js';

/**
 * The **canonical → MSPDI element emitter** (ADR-0050 M4b, Task 4b.2 + M4c) — the inverse of
 * {@link adaptMspdiToCanonical}. It turns a {@link CanonicalModel} into the Microsoft Project `<Project>`
 * element tree, reversing the exact vocabulary the adapter reads: the numeric `<Type>` link enum
 * (`0 = FF, 1 = FS, 2 = SF, 3 = SS`), the `<ConstraintType>` enum (`1 = ALAP, 2 = MSO … 7 = FNLT`), the
 * ISO-8601 `PT#H#M#S` duration convention, the **tenths-of-a-minute** `<LinkLag>` unit, the
 * `<WeekDays>/<WeekDay>` calendar shape, MSP's single-milestone model, and — new for M4c — the
 * **outline-level WBS** (`<Summary>` + `<OutlineLevel>`, reversing the adapter's summary-stack inference),
 * task constraints/progress, and the `<Resources>` / `<Assignments>` tables.
 *
 * Scope (M4c): the core network **plus** WBS summaries + parentage, constraints, progress, and
 * resources + assignments. Where Microsoft Project cannot represent a SchedulePoint concept exactly it
 * emits the nearest form and reports an **approximation** (never a silent drop): MSP has a single
 * constraint slot (a secondary constraint rides `<Deadline>`, only expressible as a Finish-No-Later-Than
 * bound; a mandatory constraint has no MSP equivalent), no suspend/resume/expected-finish progress, one
 * percent-complete measure (always duration-based on re-import), and no per-assignment driving flag or
 * production rate. XER, by contrast, carries all of these exactly (see {@link emitXerFromCanonical}). Pure +
 * deterministic: no I/O, clock or randomness.
 */

/** The MSPDI `<SaveVersion>` we advertise — a widely-readable recent MS Project schema (2013 = 14.0). */
export const EXPORT_MSPDI_VERSION = '14.0';

/**
 * Microsoft documents every `UID` but the project's as an integer, unique within its own kind;
 * SchedulePoint's ids are 36-character UUIDs. One function numbers them by first use, so a reference
 * and the element it points at always agree and the same plan always writes the same file.
 */
type MspIdentifiers = (kind: 'calendar' | 'task' | 'resource' | 'assignment', id: string) => string;

function mspIdentifiers(): MspIdentifiers {
  const numbers = new Map<string, Map<string, number>>();
  return (kind, id) => {
    let ofKind = numbers.get(kind);
    if (ofKind === undefined) numbers.set(kind, (ofKind = new Map<string, number>()));
    let value = ofKind.get(id);
    if (value === undefined) ofKind.set(id, (value = ofKind.size + 1));
    return String(value);
  };
}

/** Element order as Microsoft's schema documents it, for the elements written here. */
const PROJECT_ELEMENT_ORDER = [
  'SaveVersion',
  'Name',
  'Title',
  'ScheduleFromStart',
  'StartDate',
  'FinishDate',
  'CalendarUID',
  'MinutesPerDay',
  'StatusDate',
  'CurrentDate',
  'Calendars',
  'Tasks',
  'Resources',
  'Assignments',
];
const TASK_ELEMENT_ORDER = [
  'UID',
  'ID',
  'Name',
  'Type',
  'WBS',
  'OutlineLevel',
  'Start',
  'Finish',
  'Duration',
  'DurationFormat',
  'Milestone',
  'Summary',
  'PercentComplete',
  'ActualStart',
  'ActualFinish',
  'RemainingDuration',
  'ConstraintType',
  'CalendarUID',
  'ConstraintDate',
  'Deadline',
  'Notes',
  'PhysicalPercentComplete',
  'PredecessorLink',
];

/** A stable sort into `order`; repeated elements (predecessor links) keep their own order. */
function inOrder(nodes: readonly MspdiNode[], order: readonly string[]): MspdiNode[] {
  const rank = (node: MspdiNode): number => {
    const index = order.indexOf(node.name);
    return index === -1 ? order.length : index;
  };
  return [...nodes].sort((a, b) => rank(a) - rank(b));
}

/** Canonical relationship type → MSP `<PredecessorLink><Type>` number (the inverse of LINK_TYPE_TO_CANONICAL). */
const TYPE_TO_LINK_NUMBER: Readonly<Record<CanonicalRelationshipType, string>> = {
  FF: '0',
  FS: '1',
  SF: '2',
  SS: '3',
};

/**
 * Canonical `ConstraintType` → MSP `<ConstraintType>` number, the inverse of the adapter's
 * `CONSTRAINT_TYPE_TO_CANONICAL` (`2 = MSO, 3 = MFO, 4 = SNET, 5 = SNLT, 6 = FNET, 7 = FNLT`). MSP has **no**
 * mandatory-constraint concept, so `MANDATORY_START` / `MANDATORY_FINISH` are absent here (reported as an
 * approximation). ALAP is emitted separately as `<ConstraintType>1`.
 */
const CONSTRAINT_TYPE_TO_NUMBER: Readonly<Partial<Record<CanonicalConstraintType, string>>> = {
  MSO: '2',
  MFO: '3',
  SNET: '4',
  SNLT: '5',
  FNET: '6',
  FNLT: '7',
};

/**
 * Canonical resource kind → MSP `<Resource><Type>` number, the inverse of the adapter's
 * `RESOURCE_TYPE_TO_CANONICAL` (`0 = Material, 1 = Work/Labour, 2 = Cost→Equipment`). An EQUIPMENT resource
 * round-trips through MSP's Cost type (the adapter re-reads Cost as EQUIPMENT with its own approximation).
 */
const KIND_TO_RESOURCE_NUMBER: Readonly<Record<CanonicalResourceKind, string>> = {
  MATERIAL: '0',
  LABOUR: '1',
  EQUIPMENT: '2',
};

/**
 * MSP `DayType` order 1..7 mapped back to the canonical work-week key (the inverse of the parser's
 * MSP_DAY_TO_KEY: 1 = Sunday … 7 = Saturday), so the base week emits in MSP's own day order.
 */
const MSP_DAY_ORDER: ReadonlyArray<[number, keyof CanonicalWorkWeek]> = [
  [1, 'sunday'],
  [2, 'monday'],
  [3, 'tuesday'],
  [4, 'wednesday'],
  [5, 'thursday'],
  [6, 'friday'],
  [7, 'saturday'],
];

/** Working-minutes → an ISO-8601 `PT#H#M#S` timespan (the inverse of the adapter's `durationToMinutes`). */
function minutesToIsoDuration(minutes: number): string {
  const whole = Math.max(0, Math.trunc(minutes));
  const hours = Math.floor(whole / 60);
  const mins = whole % 60;
  return `PT${hours}H${mins}M0S`;
}

/** Whole units (of work) → an ISO-8601 `PT#H#M#S` timespan the adapter reads back as `minutes / 60` units. */
function unitsToIsoWork(units: number): string {
  return minutesToIsoDuration(Math.round(units * 60));
}

/** Working-minutes → tenths-of-a-minute `<LinkLag>` (the inverse of the adapter's `linkLag / 10`). Signed. */
function minutesToLinkLag(minutes: number): string {
  return String(Math.trunc(minutes) * 10);
}

/** A `YYYY-MM-DD` date → an MSP datetime leaf value (`"2026-01-01T00:00:00"`); the adapter reads the date prefix. */
function toMspDateTime(isoDate: string): string {
  return `${isoDate}T00:00:00`;
}

/** A canonical `"HH:MM"` clock → an MSP `HH:MM:SS` time; `"24:00"` stays `"24:00:00"` (re-read as `24:00`). */
function clockToMsp(clock: string): string {
  return `${clock}:00`;
}

/** One `<WorkingTime>` window from a canonical shift. */
function workingTimeNode(shift: CanonicalShift): MspdiNode {
  return branch('WorkingTime', [
    leaf('FromTime', clockToMsp(shift.start)),
    leaf('ToTime', clockToMsp(shift.end)),
  ]);
}

/** A base-week `<WeekDay>` (DayType 1..7): DayWorking + optional `<WorkingTimes>` windows. */
function baseWeekDayNode(dayNumber: number, shifts: readonly CanonicalShift[]): MspdiNode {
  const working = shifts.length > 0;
  const children: MspdiNode[] = [
    leaf('DayType', String(dayNumber)),
    leaf('DayWorking', working ? '1' : '0'),
  ];
  if (working) {
    children.push(branch('WorkingTimes', shifts.map(workingTimeNode)));
  }
  return branch('WeekDay', children);
}

/** An exception `<WeekDay>` (DayType 0 + `<TimePeriod>`): a dated non-working day or exceptional working day. */
function exceptionWeekDayNode(exception: CanonicalCalendar['exceptions'][number]): MspdiNode {
  const working = exception.working && exception.shifts.length > 0;
  const children: MspdiNode[] = [
    leaf('DayType', '0'),
    leaf('DayWorking', working ? '1' : '0'),
    branch('TimePeriod', [
      leaf('FromDate', toMspDateTime(exception.date)),
      leaf('ToDate', `${exception.date}T23:59:00`),
    ]),
  ];
  if (working) {
    children.push(branch('WorkingTimes', exception.shifts.map(workingTimeNode)));
  }
  return branch('WeekDay', children);
}

/** A `<Calendar>` element from a canonical calendar: UID + Name + `<WeekDays>` (base week + exceptions). */
function calendarNode(calendar: CanonicalCalendar, ids: MspIdentifiers): MspdiNode {
  const weekDays: MspdiNode[] = MSP_DAY_ORDER.map(([dayNumber, key]) =>
    baseWeekDayNode(dayNumber, calendar.workWeek[key]),
  );
  for (const exception of calendar.exceptions) {
    weekDays.push(exceptionWeekDayNode(exception));
  }
  return branch('Calendar', [
    leaf('UID', ids('calendar', calendar.id)),
    leaf('Name', calendar.name),
    leaf('IsBaseCalendar', '1'),
    leaf('BaseCalendarUID', '-1'),
    branch('WeekDays', weekDays),
  ]);
}

/** A `<PredecessorLink>` (nested in the successor task) from a canonical relationship. */
function predecessorLinkNode(relationship: CanonicalRelationship, ids: MspIdentifiers): MspdiNode {
  return branch('PredecessorLink', [
    leaf('PredecessorUID', ids('task', relationship.predecessorId)),
    leaf('Type', TYPE_TO_LINK_NUMBER[relationship.type]),
    leaf('LinkLag', minutesToLinkLag(relationship.lagMinutes)),
  ]);
}

export interface MspdiEmitResult {
  readonly root: MspdiNode;
  readonly findings: ReportFinding[];
}

/** An activity paired with its computed MSP outline level (1-based; a WBS root is level 1). */
interface OrderedActivity {
  readonly activity: CanonicalActivity;
  readonly level: number;
}

/**
 * Flatten the WBS forest into the document order + `<OutlineLevel>` MSP expects — the inverse of the
 * adapter's summary-stack parent inference. A pre-order DFS emits each summary immediately before its
 * subtree (so a summary's children are contiguous and deeper-levelled), which is exactly what lets the
 * adapter reconstruct each task's `parentId` from the nearest shallower preceding summary. Any activity
 * whose `parentId` does not resolve to an in-model activity is treated as a root (defensive; the export
 * graph is already validated).
 */
function orderActivitiesForOutline(activities: readonly CanonicalActivity[]): OrderedActivity[] {
  const byId = new Map(activities.map((a) => [a.id, a] as const));
  const childrenOf = new Map<string, CanonicalActivity[]>();
  const roots: CanonicalActivity[] = [];
  for (const activity of activities) {
    const parentId = activity.parentId;
    if (parentId !== null && byId.has(parentId)) {
      const list = childrenOf.get(parentId);
      if (list === undefined) childrenOf.set(parentId, [activity]);
      else list.push(activity);
    } else {
      roots.push(activity);
    }
  }

  const ordered: OrderedActivity[] = [];
  const visit = (activity: CanonicalActivity, level: number): void => {
    ordered.push({ activity, level });
    // Only a WBS summary parents a subtree (ADR-0038); guard so a stray child never recurses forever.
    if (activity.type === 'WBS_SUMMARY') {
      for (const child of childrenOf.get(activity.id) ?? []) visit(child, level + 1);
    }
  };
  for (const root of roots) visit(root, 1);
  return ordered;
}

/**
 * Emit a task's `<ConstraintType>`/`<ConstraintDate>` + `<Deadline>` children, reversing the adapter's
 * `mapConstraints`. The primary constraint (or ALAP) fills MSP's single constraint slot; a secondary
 * constraint is approximated as a `<Deadline>` (a soft Finish-No-Later-Than target — MSP's only second
 * finish bound). Genuinely inexpressible cases (a mandatory primary, a non-FNLT secondary, ALAP colliding
 * with a primary constraint) are reported as approximations.
 */
function constraintNodes(activity: CanonicalActivity, findings: ReportFinding[]): MspdiNode[] {
  const nodes: MspdiNode[] = [];

  // --- Primary constraint slot (a constraint, or ALAP) ---
  let primarySlotUsed = false;
  if (activity.constraintType !== null) {
    const number = CONSTRAINT_TYPE_TO_NUMBER[activity.constraintType];
    if (number === undefined) {
      findings.push({
        kind: 'approximation',
        entity: 'constraint',
        sourceRef: activity.id,
        detail: `constraint "${activity.constraintType}" has no Microsoft Project equivalent and was left out`,
        reason: 'Project has no mandatory constraint',
      });
    } else {
      nodes.push(leaf('ConstraintType', number));
      if (activity.constraintDate !== null)
        nodes.push(leaf('ConstraintDate', toMspDateTime(activity.constraintDate)));
      primarySlotUsed = true;
    }
  }
  if (activity.scheduleAsLateAsPossible) {
    if (!primarySlotUsed) {
      // ALAP is MSP ConstraintType 1. The primary slot is now consumed, but nothing below reads the
      // flag again (the secondary constraint rides <Deadline>), so we don't re-assign it.
      nodes.push(leaf('ConstraintType', '1'));
    } else {
      findings.push({
        kind: 'approximation',
        entity: 'constraint',
        sourceRef: activity.id,
        detail: 'as-late-as-possible could not be exported alongside a primary constraint',
        reason: 'Project allows one constraint on a task',
      });
    }
  }

  // --- Secondary constraint → a <Deadline> (best-effort) ---
  if (activity.secondaryConstraintType !== null) {
    if (activity.secondaryConstraintType === 'FNLT' && activity.secondaryConstraintDate !== null) {
      nodes.push(leaf('Deadline', toMspDateTime(activity.secondaryConstraintDate)));
      findings.push({
        kind: 'approximation',
        entity: 'constraint',
        sourceRef: activity.id,
        detail: `second constraint, finish no later than, written as a deadline (${activity.secondaryConstraintDate})`,
        reason: 'Project allows one constraint on a task',
      });
    } else {
      findings.push({
        kind: 'approximation',
        entity: 'constraint',
        sourceRef: activity.id,
        detail: `secondary "${activity.secondaryConstraintType}" constraint has no Microsoft Project equivalent and was left out`,
        reason: 'Project allows one constraint on a task',
      });
    }
  }

  return nodes;
}

/**
 * Emit a progressed task's MSP progress children, reversing the adapter's `mapProgress`. MSP carries
 * percent-complete, physical percent-complete, actual start/finish and remaining duration; it has **no**
 * suspend/resume/expected-finish and **one** percent-complete measure (re-read as duration-based), so those
 * are reported as approximations rather than silently lost.
 */
function progressNodes(
  activity: CanonicalActivity,
  progress: CanonicalProgress,
  findings: ReportFinding[],
): MspdiNode[] {
  const nodes: MspdiNode[] = [leaf('PercentComplete', String(progress.percentComplete))];
  if (progress.physicalPercentComplete !== null)
    nodes.push(leaf('PhysicalPercentComplete', String(progress.physicalPercentComplete)));
  if (progress.actualStart !== null)
    nodes.push(leaf('ActualStart', toMspDateTime(progress.actualStart)));
  if (progress.actualFinish !== null)
    nodes.push(leaf('ActualFinish', toMspDateTime(progress.actualFinish)));
  if (progress.remainingDurationMinutes !== null)
    nodes.push(leaf('RemainingDuration', minutesToIsoDuration(progress.remainingDurationMinutes)));

  if (progress.percentCompleteType !== 'DURATION') {
    findings.push({
      kind: 'approximation',
      entity: 'progress',
      sourceRef: activity.id,
      detail: `percent-complete type "${progress.percentCompleteType}" will be read as duration-based`,
      reason: 'Project has one kind of percent complete',
    });
  }
  if (progress.suspendDate !== null || progress.resumeDate !== null) {
    findings.push({
      kind: 'approximation',
      entity: 'progress',
      sourceRef: activity.id,
      detail: 'suspend/resume dates were not exported',
      reason: 'Project has no suspend and resume dates',
    });
  }
  if (progress.expectedFinish !== null) {
    findings.push({
      kind: 'approximation',
      entity: 'progress',
      sourceRef: activity.id,
      detail: 'expected-finish date was not exported',
      reason: 'Project has no expected finish',
    });
  }

  return nodes;
}

/** A `<Resource>` element from a canonical resource (ADR-0039). */
function resourceNode(
  resource: CanonicalResource,
  ids: MspIdentifiers,
  findings: ReportFinding[],
): MspdiNode {
  if (resource.costPerUnit !== null || resource.maxUnitsPerHour !== null) {
    findings.push({
      kind: 'approximation',
      entity: 'resource',
      sourceRef: resource.id,
      detail: `resource "${resource.name}" cost and maximum units were not written`,
      reason: 'SchedulePoint does not write resource rates to these files yet',
    });
  }
  const children: MspdiNode[] = [
    leaf('UID', ids('resource', resource.id)),
    leaf('ID', ids('resource', resource.id)),
    leaf('Name', resource.name),
    leaf('Type', KIND_TO_RESOURCE_NUMBER[resource.kind]),
  ];
  if (resource.code !== null) children.push(leaf('Code', resource.code));
  if (resource.calendarId !== null)
    children.push(leaf('CalendarUID', ids('calendar', resource.calendarId)));
  return branch('Resource', children);
}

/** An `<Assignment>` element from a canonical assignment (ADR-0039/0040). */
function assignmentNode(
  assignment: CanonicalAssignment,
  ids: MspIdentifiers,
  findings: ReportFinding[],
): MspdiNode {
  // MSP has neither a driving flag nor a per-assignment production rate — both are honest approximations.
  if (assignment.isDriving) {
    findings.push({
      kind: 'approximation',
      entity: 'assignment',
      sourceRef: assignment.id,
      detail: 'which resource sets the duration was not written',
      reason: 'Project has no driving resource',
    });
  }
  if (assignment.unitsPerHour !== null) {
    findings.push({
      kind: 'approximation',
      entity: 'assignment',
      sourceRef: assignment.id,
      detail: 'the output per hour was not written',
      reason: 'Project has no output rate for an assignment',
    });
  }
  return branch('Assignment', [
    leaf('UID', ids('assignment', assignment.id)),
    leaf('TaskUID', ids('task', assignment.activityId)),
    leaf('ResourceUID', ids('resource', assignment.resourceId)),
    leaf('ActualWork', unitsToIsoWork(assignment.actualUnits)),
    leaf('Work', unitsToIsoWork(assignment.budgetedUnits)),
  ]);
}

/** Emit the full-plan MSPDI `<Project>` tree (Project/Calendars/Tasks/Resources/Assignments) from a model. */
export function emitMspdiFromCanonical(model: CanonicalModel): MspdiEmitResult {
  const findings: ReportFinding[] = [];
  const ids = mspIdentifiers();
  const calendarById = new Map(model.calendars.map((c) => [c.id, c] as const));
  const clock = (activity: CanonicalActivity, date: string, edge: 'start' | 'finish'): string =>
    `${date}T${workingClock(
      calendarById.get(activity.calendarId ?? model.project.defaultCalendarId ?? ''),
      date,
      edge,
    )}:00`;

  // --- Calendars ------------------------------------------------------------------------------------
  const calendarNodes: MspdiNode[] = model.calendars.map((calendar) => calendarNode(calendar, ids));
  // MSPDI has no P6 `clndr_type` equivalent — `IsBaseCalendar`/`BaseCalendarUID` express calendar
  // INHERITANCE, not an organisation-vs-project tier — so the tier cannot be written to the file
  // (ADR-0053 §5). Reported once per file rather than silently flattened: an MSPDI round trip loses
  // the tier, an XER round trip does not.
  if (model.calendars.length > 0) {
    findings.push({
      routine: true,
      kind: 'drop',
      entity: 'calendar',
      sourceRef: null,
      detail:
        'the file does not say which calendars are shared; importing it again makes them all project calendars',
      reason: 'Project files have no place for this',
    });
  }
  // The standard working day (ADR-0068) is likewise unwritable. MS Project's `<HoursPerDay>` is a
  // PROJECT-wide display default, not a per-calendar property, so writing it would claim one figure
  // for every calendar in the file — including the ones it is wrong for. Reported only for the
  // calendars that actually carry a value, since the finding names what a re-import will get wrong:
  // day-denominated durations re-read at the receiving tool's own default.
  const hourCalendars = model.calendars.filter((c) => c.hoursPerDay !== undefined);
  if (hourCalendars.length > 0) {
    findings.push({
      routine: true,
      kind: 'drop',
      entity: 'calendar',
      sourceRef: null,
      detail: `the hours in a day were written once for the whole file, not for each of ${hourCalendars.length} calendar(s)`,
      reason: 'Project keeps one figure for the whole file',
    });
  }

  // --- Predecessor links grouped by successor (MSP nests them inside the successor <Task>) -----------
  const linksBySuccessor = new Map<string, CanonicalRelationship[]>();
  for (const relationship of model.relationships) {
    const list = linksBySuccessor.get(relationship.successorId);
    if (list === undefined) linksBySuccessor.set(relationship.successorId, [relationship]);
    else list.push(relationship);
  }

  // Activity notes, joined per task (a task has one Notes field). Summaries keep theirs: MSPDI carries a
  // note on any task.
  const bodiesByTask = new Map<string, string[]>();
  for (const note of model.notes ?? []) {
    const list = bodiesByTask.get(note.activityId);
    if (list === undefined) bodiesByTask.set(note.activityId, [note.body]);
    else list.push(note.body);
  }

  // --- Tasks (WBS summaries + real activities, in outline order) -------------------------------------
  const taskNodes: MspdiNode[] = [];
  for (const { activity, level } of orderActivitiesForOutline(model.activities)) {
    const isSummary = activity.type === 'WBS_SUMMARY';
    const isMilestone = activity.type === 'START_MILESTONE' || activity.type === 'FINISH_MILESTONE';

    // MSPDI has no Level-of-Effort concept — MS Project's nearest idea is a manually-scheduled
    // summary, which is a different object with different rules — so an LOE emits as an ordinary
    // task. That is a real loss of meaning, not a formatting difference: the reader sees a task with
    // a duration where the plan holds an activity whose span is derived from its logic and which
    // never drives anything. Reported per activity rather than once, because "which ones" is the
    // question a planner reconciling the two files will actually ask. (XER round-trips it exactly,
    // via `TT_LOE`.)
    if (activity.type === 'LEVEL_OF_EFFORT') {
      findings.push({
        kind: 'drop',
        entity: 'activity',
        sourceRef: activity.code,
        detail: `"${activity.name}" is a Level of Effort; written as an ordinary task with its ${activity.derivedDurationMinutes === undefined ? 'stored' : 'derived'} duration`,
        reason: 'Project has no level of effort',
      });
    }

    const children: MspdiNode[] = [
      leaf('UID', ids('task', activity.id)),
      leaf('ID', String(taskNodes.length + 1)),
      leaf('Name', activity.name),
      leaf('Type', '0'),
      // The adapter reads the code from <WBS> (falling back to <ID>); emit it as <WBS>.
      leaf('WBS', activity.code),
      leaf('OutlineLevel', String(level)),
    ];
    if (activity.computed !== undefined) {
      const { earlyStart, earlyFinish } = activity.computed;
      // A start milestone is a moment: writing its finish at the end of the day would give it a length.
      const finishEdge = activity.type === 'START_MILESTONE' ? 'start' : 'finish';
      const startEdge = activity.type === 'FINISH_MILESTONE' ? 'finish' : 'start';
      children.push(
        leaf('Start', clock(activity, earlyStart, startEdge)),
        leaf('Finish', clock(activity, earlyFinish, finishEdge)),
      );
    }
    if (isSummary) children.push(leaf('Summary', '1'));
    if (isMilestone) children.push(leaf('Milestone', '1'));
    // A summary's and an LOE's stored duration is `0` (ADR-0197); where the engine derived their span
    // the file states that, and otherwise the stored value, as before.
    children.push(
      leaf(
        'Duration',
        minutesToIsoDuration(activity.derivedDurationMinutes ?? activity.durationMinutes),
      ),
      // 7 = days: how Project shows the duration, not how it is stored.
      leaf('DurationFormat', '7'),
    );
    if (activity.calendarId !== null)
      children.push(leaf('CalendarUID', ids('calendar', activity.calendarId)));

    // Constraints + progress ride the real-activity <Task>s (a summary carries neither).
    if (!isSummary) children.push(...constraintNodes(activity, findings));
    const noteBodies = bodiesByTask.get(activity.id);
    if (noteBodies !== undefined)
      children.push(leaf('Notes', noteBodiesToPlainNotes(noteBodies).text));
    if (!isSummary) {
      if (activity.progress !== null)
        children.push(...progressNodes(activity, activity.progress, findings));
    }

    for (const relationship of linksBySuccessor.get(activity.id) ?? []) {
      children.push(predecessorLinkNode(relationship, ids));
    }

    taskNodes.push(branch('Task', inOrder(children, TASK_ELEMENT_ORDER)));
  }

  // --- Resources + assignments ----------------------------------------------------------------------
  const resourceNodes: MspdiNode[] = model.resources.map((resource) =>
    resourceNode(resource, ids, findings),
  );
  const assignmentNodes: MspdiNode[] = model.assignments.map((assignment) =>
    assignmentNode(assignment, ids, findings),
  );

  // --- The <Project> root ---------------------------------------------------------------------------
  const computed = model.activities.flatMap((a) => (a.computed === undefined ? [] : [a.computed]));
  const planStart = [model.project.dataDate, ...computed.map((c) => c.earlyStart)].sort()[0] ?? '';
  const planFinish = computed
    .map((c) => c.earlyFinish)
    .sort()
    .at(-1);
  const projectChildren: MspdiNode[] = [
    leaf('SaveVersion', EXPORT_MSPDI_VERSION),
    leaf('Name', `${model.project.name}.xml`),
    leaf('Title', model.project.name),
    leaf('ScheduleFromStart', '1'),
    leaf('StartDate', `${planStart}T08:00:00`),
    ...(planFinish === undefined ? [] : [leaf('FinishDate', `${planFinish}T17:00:00`)]),
    // The status date is Project's data date. The current date is only when the file was made, and
    // this exporter has no clock, so it says the same.
    leaf('StatusDate', toMspDateTime(model.project.dataDate)),
    leaf('CurrentDate', toMspDateTime(model.project.dataDate)),
  ];
  const dayHours = calendarById.get(model.project.defaultCalendarId ?? '')?.hoursPerDay;
  if (dayHours !== undefined) {
    projectChildren.push(leaf('MinutesPerDay', String(Math.round(dayHours * 60))));
  }
  if (model.project.defaultCalendarId !== null) {
    projectChildren.push(leaf('CalendarUID', ids('calendar', model.project.defaultCalendarId)));
  }
  projectChildren.push(branch('Calendars', calendarNodes));
  projectChildren.push(branch('Tasks', taskNodes));
  if (resourceNodes.length > 0) projectChildren.push(branch('Resources', resourceNodes));
  if (assignmentNodes.length > 0) projectChildren.push(branch('Assignments', assignmentNodes));

  const root = branch('Project', inOrder(projectChildren, PROJECT_ELEMENT_ORDER));

  return { root, findings };
}
