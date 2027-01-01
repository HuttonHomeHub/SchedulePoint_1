/** The fields one report line needs; a finding and an advisory both carry them. */
export interface ReportLine {
  entity: string;
  sourceRef: string | null;
  detail: string;
  reason?: string | undefined;
  routine?: true | undefined;
}

export interface FindingGroup {
  /** The first line, which stands for the rest. */
  first: ReportLine;
  /** Every line, the first included, in the report's own order. */
  lines: ReportLine[];
}

/** Lines are the same kind of thing when only names, numbers and codes differ. */
function shapeOf(line: ReportLine): string {
  return [
    line.entity,
    line.detail
      .replace(/"[^"]*"|“[^”]*”/g, '“”')
      .replace(/\S*[→↦]\S*/g, '→')
      .replace(/\S*\d\S*/g, '#'),
    line.reason ?? '',
  ].join('|');
}

/** How many alike lines are worth folding. Two read faster than one line and a button. */
const FOLD_FROM = 3;

/**
 * Fold lines that say the same thing about different activities. A 500-activity P6 file repeats
 * "Level 0" once per block, and its report was 60 near-identical lines long, with the two that
 * mattered lost among them. Nothing is removed: a group keeps all its lines for the reader to open.
 */
export function groupFindings(lines: readonly ReportLine[]): FindingGroup[] {
  const byShape = new Map<string, ReportLine[]>();
  for (const line of lines) {
    const shape = shapeOf(line);
    const list = byShape.get(shape);
    if (list === undefined) byShape.set(shape, [line]);
    else list.push(line);
  }
  return [...byShape.values()].flatMap((list) =>
    list.length < FOLD_FROM
      ? list.map((line) => ({ first: line, lines: [line] }))
      : [{ first: list[0]!, lines: list }],
  );
}

/** The report's section titles, in the order a planner needs them. */
export const FINDING_HEADINGS = {
  drops: 'Left out',
  approximations: 'Changed to fit',
  repairs: 'Corrected',
  routine: 'True of every file of this kind',
} as const;
