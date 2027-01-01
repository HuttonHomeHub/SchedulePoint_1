import {
  REPORT_LABEL_MAX_LENGTH,
  type InterchangeReport,
  type ReportFinding,
} from '@repo/interchange';

/** The parts of an import or export graph a finding can point at. */
interface LabelSource {
  readonly activities: readonly { key: string; code: string; name: string }[];
  readonly calendars: readonly { key: string; name: string }[];
  readonly resources: readonly { key: string; name: string }[];
  readonly assignments: readonly { key: string; activityKey: string; resourceKey: string }[];
}

/** The findings about an activity, whatever part of it they name. */
const ACTIVITY_ENTITIES = new Set(['activity', 'progress', 'constraint', 'wbs']);

/**
 * Make a report name things the way a planner knows them.
 *
 * The pure pipeline points at a row by its key, which is P6's internal counter or a UUID here. The
 * graph knows what each key is, so an activity reads `A1010 Erect steel` and a link `A1000→A1010`. Keys
 * are looked up by kind, because P6's counters for activities and calendars overlap.
 */
export function withPlannerLabels(
  report: InterchangeReport,
  graph: LabelSource,
): InterchangeReport {
  const activities = new Map(graph.activities.map((a) => [a.key, a] as const));
  const calendars = new Map(graph.calendars.map((c) => [c.key, c.name] as const));
  const resources = new Map(graph.resources.map((r) => [r.key, r.name] as const));

  const assignments = new Map(
    graph.assignments.map((a) => {
      const activity = activities.get(a.activityKey);
      const on = activity === undefined ? a.activityKey : `${activity.code} ${activity.name}`;
      return [a.key, `${on}, ${resources.get(a.resourceKey) ?? a.resourceKey}`] as const;
    }),
  );

  const labelOf = (finding: ReportFinding): string | null => {
    const ref = finding.sourceRef;
    if (ref === null) return null;
    if (ACTIVITY_ENTITIES.has(finding.entity)) {
      const activity = activities.get(ref);
      return activity === undefined ? ref : `${activity.code} ${activity.name}`;
    }
    if (finding.entity === 'calendar') return calendars.get(ref) ?? ref;
    if (finding.entity === 'assignment') return assignments.get(ref) ?? ref;
    if (finding.entity === 'resource') return resources.get(ref) ?? ref;
    return ref;
  };
  const detailOf = (finding: ReportFinding): string => {
    if (finding.entity !== 'relationship' && finding.entity !== 'assignment') return finding.detail;
    return finding.detail.replace(
      /([^\s→↦]+)([→↦])([^\s→↦:]+)/g,
      (_whole, from: string, arrow: string, to: string) =>
        `${activities.get(from)?.code ?? from}${arrow}${
          (arrow === '↦' ? resources.get(to) : activities.get(to)?.code) ?? to
        }`,
    );
  };
  const label = (findings: readonly ReportFinding[]): ReportFinding[] =>
    findings.map((finding) => ({
      ...finding,
      sourceRef: labelOf(finding)?.slice(0, REPORT_LABEL_MAX_LENGTH) ?? null,
      detail: detailOf(finding),
    }));

  return {
    ...report,
    approximations: label(report.approximations),
    repairs: label(report.repairs),
    drops: label(report.drops),
  };
}
