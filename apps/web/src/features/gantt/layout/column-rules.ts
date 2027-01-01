/**
 * The lines between the grid's columns, as one CSS background shared by the header and every row.
 *
 * A border on each cell would need every cell to fill the row's height, and an element per line would
 * add several nodes to every row. This costs neither. Forced colours drops it, which loses nothing:
 * the columns stay aligned and headed.
 */
export function columnRules(
  widths: readonly number[],
): Pick<
  React.CSSProperties,
  'backgroundImage' | 'backgroundPosition' | 'backgroundRepeat' | 'backgroundSize'
> {
  const offsets: number[] = [];
  let x = 0;
  // The last column ends at the grid's own edge, which already has a border.
  for (const width of widths.slice(0, -1)) {
    x += width;
    offsets.push(x - 1);
  }
  if (offsets.length === 0) return {};
  return {
    backgroundImage: offsets.map(() => 'linear-gradient(var(--border), var(--border))').join(', '),
    backgroundPosition: offsets.map((left) => `${String(left)}px 0`).join(', '),
    backgroundRepeat: 'no-repeat',
    backgroundSize: '1px 100%',
  };
}
