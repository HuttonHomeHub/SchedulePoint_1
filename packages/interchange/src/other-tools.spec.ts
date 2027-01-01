import { describe, expect, it } from 'vitest';

import { exportMspdi } from './export-mspdi.js';
import { exportXer } from './export-xer.js';
import { buildRichExportGraph, toComparable } from './export.fixtures.js';
import { importSchedule } from './import-schedule.js';
import { decodeXmlText } from './mspdi-parser.js';
import { parseXer } from './xer-parser.js';

/**
 * Files as P6 and Microsoft Project write them, rather than as this package does (whole-app review,
 * area 1). Written by hand from the documented formats: no file saved by either program is in the
 * repository, so these pin what was read in the documents, not what was seen in a real file.
 */

const P6_WEEK = `(0||CalendarData()((0||DaysOfWeek()(${[1, 2, 3, 4, 5, 6, 7]
  .map((d) => `(0||${d}()(${d === 1 || d === 7 ? '' : '(0||0(s|08:00|f|16:00)())'}))`)
  .join('')}))(0||Exceptions()((0||0(d|46381)())))))`;

interface P6Task {
  id: string;
  wbs: string;
  name: string;
  status?: string;
  original?: number;
  remaining?: number;
  pctType?: string;
  physical?: number;
}

/** A P6-shaped XER: a project node, WBS rows, and no `complete_pct` column. */
function p6File(tasks: P6Task[], wbs: [string, string, string][] = []): string {
  const table = (name: string, fields: string, rows: string[][]): string[] => [
    `%T\t${name}`,
    `%F\t${fields.split(' ').join('\t')}`,
    ...rows.map((row) => `%R\t${row.join('\t')}`),
  ];
  return [
    'ERMHDR\t19.12\t2026-12-14\tProject\tadmin\tPlanner\tdb\tProject Management\tGBP',
    ...table('PROJECT', 'proj_id proj_short_name clndr_id last_recalc_date', [
      ['77', 'HOSP-2', '5', '2026-12-14 08:00'],
    ]),
    ...table('CALENDAR', 'clndr_id default_flag clndr_name clndr_type day_hr_cnt clndr_data', [
      ['5', 'Y', 'Five day', 'CA_Base', '8', P6_WEEK],
    ]),
    ...table('PROJWBS', 'wbs_id proj_id proj_node_flag wbs_short_name wbs_name parent_wbs_id', [
      ['1', '77', 'Y', 'HOSP-2', 'City Hospital Phase 2', ''],
      ...wbs.map(([id, name, parent]) => [id, '77', 'N', `W${id}`, name, parent]),
    ]),
    ...table(
      'TASK',
      'task_id proj_id wbs_id clndr_id phys_complete_pct complete_pct_type task_type status_code task_code task_name remain_drtn_hr_cnt target_drtn_hr_cnt act_start_date act_end_date',
      tasks.map((t) => [
        t.id,
        '77',
        t.wbs,
        '5',
        String(t.physical ?? 0),
        t.pctType ?? 'CP_Drtn',
        'TT_Task',
        t.status ?? 'TK_NotStart',
        `C${t.id}`,
        t.name,
        String(t.remaining ?? t.original ?? 80),
        String(t.original ?? 80),
        t.status === undefined ? '' : '2026-12-01 08:00',
        t.status === 'TK_Complete' ? '2026-12-07 16:00' : '',
      ]),
    ),
    '%E',
    '',
  ].join('\r\n');
}

function imported(content: string | Uint8Array) {
  const result = importSchedule({ content });
  if (!result.ok) throw new Error(`${result.error.code}: ${result.error.message}`);
  return result;
}

describe('a P6 file', () => {
  it('works percent complete out from the durations, because P6 does not write it', () => {
    const { graph } = imported(
      p6File([
        { id: '10', wbs: '1', name: 'Done', status: 'TK_Complete', original: 80, remaining: 0 },
        { id: '11', wbs: '1', name: 'Half', status: 'TK_Active', original: 80, remaining: 40 },
        { id: '12', wbs: '1', name: 'Longer', status: 'TK_Active', original: 80, remaining: 120 },
        {
          id: '13',
          wbs: '1',
          name: 'Looks',
          status: 'TK_Active',
          pctType: 'CP_Phys',
          physical: 30,
        },
        { id: '14', wbs: '1', name: 'Later' },
      ]),
    );
    const percent = (name: string) =>
      graph.activities.find((a) => a.name === name)?.progress?.percentComplete;
    expect(percent('Done')).toBe(100);
    expect(percent('Half')).toBe(50);
    expect(percent('Longer')).toBe(0);
    expect(percent('Looks')).toBe(30);
    expect(percent('Later') ?? 0).toBe(0);
  });

  it('names the plan after the programme, not its project ID', () => {
    expect(imported(p6File([{ id: '10', wbs: '1', name: 'A' }])).graph.plan.name).toBe(
      'City Hospital Phase 2',
    );
  });

  it('keeps the project node as a summary, as it always has for a P6 file', () => {
    const { graph } = imported(p6File([{ id: '10', wbs: '1', name: 'A' }]));
    expect(graph.activities.filter((a) => a.type === 'WBS_SUMMARY')).toHaveLength(1);
  });

  it('tells repeated names apart by their parents', () => {
    const { graph, report } = imported(
      p6File(
        [
          { id: '10', wbs: '3', name: 'Excavate' },
          { id: '11', wbs: '5', name: 'Excavate' },
          { id: '12', wbs: '7', name: 'Excavate' },
        ],
        [
          ['2', 'Block A', '1'],
          ['3', 'Level 0', '2'],
          ['4', 'Block B', '1'],
          ['5', 'Level 0', '4'],
          ['6', 'Block C', '1'],
          ['7', 'Level 0', '6'],
        ],
      ),
    );
    expect(graph.activities.filter((a) => a.name.startsWith('Level')).map((a) => a.name)).toEqual([
      'Level 0',
      'Level 0 (Block B)',
      'Level 0 (Block C)',
    ]);
    expect(
      graph.activities.filter((a) => a.name.startsWith('Excavate')).map((a) => a.name),
    ).toEqual(['Excavate', 'Excavate (Level 0)', 'Excavate (Block C, Level 0)']);
    expect(
      report.repairs.filter((r) => r.detail.startsWith('repeated activity name')),
    ).toHaveLength(4);
  });
});

function projectFile(head: string, tasks: string): string {
  return `<?xml version="1.0" encoding="UTF-8"?><Project xmlns="http://schemas.microsoft.com/project"><SaveVersion>14</SaveVersion>${head}<Tasks>${tasks}</Tasks></Project>`;
}
const task = (uid: number, name: string, extra = ''): string =>
  `<Task><UID>${uid}</UID><ID>${uid}</ID><Name>${name}</Name><OutlineLevel>1</OutlineLevel><Duration>PT40H0M0S</Duration>${extra}</Task>`;
const SAVED_EARLY =
  '<StartDate>2027-01-11T08:00:00</StartDate><CurrentDate>2027-01-01T08:00:00</CurrentDate>';

describe('a Microsoft Project file', () => {
  it('starts an unstarted project on its start date, not the day it was saved', () => {
    expect(imported(projectFile(SAVED_EARLY, task(1, 'A'))).graph.plan.dataDate).toBe('2027-01-11');
  });

  it('uses the status date when there is one', () => {
    const head = `${SAVED_EARLY}<StatusDate>2027-02-05T17:00:00</StatusDate>`;
    expect(imported(projectFile(head, task(1, 'A'))).graph.plan.dataDate).toBe('2027-02-05');
  });

  it('uses the day it was saved once work has been reported, as Project does', () => {
    const head =
      '<StartDate>2026-11-02T08:00:00</StartDate><CurrentDate>2027-01-04T08:00:00</CurrentDate>';
    const started = task(1, 'A', '<PercentComplete>40</PercentComplete>');
    expect(imported(projectFile(head, started)).graph.plan.dataDate).toBe('2027-01-04');
  });

  it('still reads a file with only a current date, which older SchedulePoint exports are', () => {
    const head = '<CurrentDate>2026-03-02T00:00:00</CurrentDate>';
    expect(imported(projectFile(head, task(1, 'A'))).graph.plan.dataDate).toBe('2026-03-02');
  });

  it('reads "&" and the other escaped characters as typed', () => {
    const file = projectFile(SAVED_EARLY, task(1, 'First fix M&amp;E &lt;L0&gt; caf&#233;'));
    expect(imported(file).graph.activities[0]?.name).toBe('First fix M&E <L0> café');
  });

  it('takes the title for the plan name, else the file name without its extension', () => {
    const named = (head: string) => imported(projectFile(head + SAVED_EARLY, task(1, 'A'))).graph;
    expect(named('<Name>Enabling.mpp</Name><Title>Enabling works</Title>').plan.name).toBe(
      'Enabling works',
    );
    expect(named('<Name>Enabling.mpp</Name>').plan.name).toBe('Enabling');
  });
});

describe('decodeXmlText', () => {
  it('decodes once only, and never lets a control character through', () => {
    expect(decodeXmlText('&amp;lt;b&amp;gt;')).toBe('&lt;b&gt;');
    expect(decodeXmlText('a&#0;b&#x1F;c&#xD800;d&unknown;')).toBe(
      'a b c d&unknown;'.replace('c d', 'cd'),
    );
  });
});

/** The rich fixture with the dates the engine would have written. */
function calculatedGraph() {
  const graph = buildRichExportGraph();
  return {
    ...graph,
    activities: graph.activities.map((a) => ({
      ...a,
      computed: {
        earlyStart: '2026-02-02',
        earlyFinish: '2026-02-06',
        lateStart: '2026-02-09',
        lateFinish: '2026-02-13',
        totalFloatMinutes: 2400,
      },
    })),
  };
}

describe('an exported XER, as another tool reads it', () => {
  const exported = exportXer({ graph: calculatedGraph() });
  if (!exported.ok) throw new Error(exported.error.code);
  const parsed = parseXer(exported.bytes);
  if (!parsed.ok) throw new Error(parsed.error.code);
  const rows = (table: string) => parsed.document.tables.get(table)?.rows ?? [];

  it('keys every row by a whole number, and every reference still resolves', () => {
    const ids = (table: string, column: string) => rows(table).map((r) => r.get(column) ?? '');
    for (const [table, column] of [
      ['PROJECT', 'proj_id'],
      ['CALENDAR', 'clndr_id'],
      ['PROJWBS', 'wbs_id'],
      ['TASK', 'task_id'],
      ['TASKPRED', 'task_pred_id'],
      ['RSRC', 'rsrc_id'],
      ['TASKRSRC', 'taskrsrc_id'],
    ] as const) {
      const values = ids(table, column);
      expect(values.length, table).toBeGreaterThan(0);
      expect(
        values.every((v) => /^\d+$/.test(v)),
        `${table}.${column}`,
      ).toBe(true);
      expect(new Set(values).size).toBe(values.length);
    }
    const tasks = new Set(ids('TASK', 'task_id'));
    for (const link of rows('TASKPRED')) {
      expect(tasks.has(link.get('task_id') ?? '')).toBe(true);
      expect(tasks.has(link.get('pred_task_id') ?? '')).toBe(true);
    }
    const wbs = new Set(ids('PROJWBS', 'wbs_id'));
    for (const row of rows('TASK')) expect(wbs.has(row.get('wbs_id') ?? '')).toBe(true);
  });

  it('carries the calculated dates and float, finishes at the end of the working day', () => {
    const first = rows('TASK')[0];
    expect(first?.get('early_start_date')).toMatch(/^2026-02-02 \d\d:\d\d$/);
    expect(first?.get('early_end_date')).toMatch(/^2026-02-06 \d\d:\d\d$/);
    expect((first?.get('early_end_date') ?? '').slice(11) > '12:00').toBe(true);
    expect(first?.get('late_end_date')).toMatch(/^2026-02-13 /);
    expect(first?.get('total_float_hr_cnt')).toBe('40');
    expect(rows('PROJECT')[0]?.get('scd_end_date')).toMatch(/^2026-02-06 /);
  });

  it('has one project node holding the name, and comes back without an extra summary', () => {
    const nodes = rows('PROJWBS').filter((r) => r.get('proj_node_flag') === 'Y');
    expect(nodes).toHaveLength(1);
    expect(nodes[0]?.get('wbs_name')).toBe(calculatedGraph().plan.name);
    expect(toComparable(imported(exported.bytes).graph)).toEqual(toComparable(calculatedGraph()));
  });
});

describe('an exported Microsoft Project file, as Project reads it', () => {
  const exported = exportMspdi({ graph: calculatedGraph() });
  if (!exported.ok) throw new Error(exported.error.code);
  const xml = new TextDecoder().decode(exported.bytes);

  it('writes every UID and reference to one as a whole number', () => {
    const values = [...xml.matchAll(/<(?:\w*UID|ID)>([^<]*)</g)].map((m) => m[1] ?? '');
    expect(values.length).toBeGreaterThan(10);
    expect(values.filter((v) => !/^-?\d+$/.test(v))).toEqual([]);
  });

  it('gives every task a start and a finish, and the project a status date', () => {
    const tasks = xml.split('<Task>').slice(1);
    expect(tasks.length).toBeGreaterThan(0);
    for (const one of tasks) {
      expect(one).toMatch(/<Start>2026-02-0\dT\d\d:\d\d:00<\/Start><Finish>2026-02-06T/);
    }
    expect(xml).toContain(`<StatusDate>${calculatedGraph().plan.dataDate}T00:00:00</StatusDate>`);
  });
});

/** What a planner reads must not quote this repository's own documents or another tool's columns. */
describe('the report is written for a planner', () => {
  it('quotes no decision record, section number or database column', () => {
    const graph = calculatedGraph();
    const reports = [exportXer({ graph }), exportMspdi({ graph })].flatMap((r) =>
      r.ok ? [r.report, imported(r.bytes).report] : [],
    );
    const sentences = reports.flatMap((r) =>
      [...r.approximations, ...r.repairs, ...r.drops].flatMap((f) => [f.detail, f.reason ?? '']),
    );
    expect(sentences.length).toBeGreaterThan(5);
    expect(sentences.filter((s) => /ADR-|§|clndr_|MSPDI|_cnt\b|\bM\d-T\d/.test(s))).toEqual([]);
  });
});
