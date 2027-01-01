import type { XerTableData } from './xer-serialiser.js';

/** Which identifier space each XER column belongs to. Two columns in one space get the same numbers. */
const ID_SPACE: Readonly<Record<string, string>> = {
  proj_id: 'project',
  clndr_id: 'calendar',
  wbs_id: 'wbs',
  parent_wbs_id: 'wbs',
  task_id: 'task',
  pred_task_id: 'task',
  task_pred_id: 'link',
  rsrc_id: 'resource',
  taskrsrc_id: 'assignment',
  memo_type_id: 'memoType',
  memo_id: 'memo',
};

/** A UDF value's `fk_id` points into the space of the table its field belongs to. */
const TABLE_SPACE: Readonly<Record<string, string>> = {
  TASK: 'task',
  PROJWBS: 'wbs',
  PROJECT: 'project',
};

/**
 * Replace every identifier in the tables with a whole number.
 *
 * P6 keys its rows by integer; SchedulePoint's own ids are 36-character UUIDs. Done in one pass over
 * the finished tables, so a reference can never be renumbered apart from the row it points at. Numbers
 * follow first appearance, so the same plan always writes the same file.
 */
export function withNumericIds(tables: readonly XerTableData[]): XerTableData[] {
  const spaces = new Map<string, Map<string, string>>();
  const numberFor = (space: string, id: string): string => {
    let ids = spaces.get(space);
    if (ids === undefined) spaces.set(space, (ids = new Map<string, string>()));
    let value = ids.get(id);
    if (value === undefined) ids.set(id, (value = String(ids.size + 1)));
    return value;
  };

  const udfSpace = new Map<string, string>();
  for (const table of tables) {
    if (table.name !== 'UDFTYPE') continue;
    for (const row of table.rows) {
      const space = TABLE_SPACE[row.table_name ?? ''];
      if (space !== undefined) udfSpace.set(row.udf_type_id ?? '', space);
    }
  }

  return tables.map((table) => ({
    ...table,
    rows: table.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([column, value]) => {
          if (value === '') return [column, value];
          const space = column === 'fk_id' ? udfSpace.get(row.udf_type_id ?? '') : ID_SPACE[column];
          return [column, space === undefined ? value : numberFor(space, value)];
        }),
      ),
    ),
  }));
}
