import { describe, expect, it } from 'vitest';

import { ADD_KIND_ENTRIES, COLOUR_ENTRIES, VIEW_TOGGLE_ENTRIES } from './promotion-entries';
import { makeTsldToolbarContext } from './test-helpers';
import { buildTsldToolbarItems } from './tsld-toolbar-items';

/** App review area 5, finding 3: what the toolbar offers while the Gantt is on screen. */
const diagram = makeTsldToolbarContext({ planView: 'tsld', canvasActive: true, hasDiagram: true });
const gantt = makeTsldToolbarContext({ planView: 'gantt', canvasActive: false, hasDiagram: true });

describe('the toolbar in the Gantt', () => {
  it.each(['marquee-select', 'auto-arrange'])('shades %s, which only the diagram can do', (id) => {
    const item = buildTsldToolbarItems().find((i) => i.id === id)!;
    const canEdit = { canAutoArrange: true, scheduleRefusal: () => null };
    expect(item.isEnabled!({ ...diagram, ...canEdit })).toBe(true);
    expect(item.isEnabled!({ ...gantt, ...canEdit })).toBe(false);
    expect(item.disabledReason!({ ...gantt, ...canEdit })).toBe('Only in the diagram view');
  });

  it('shades the colourings and the feasible window on the bar', () => {
    for (const entry of [...COLOUR_ENTRIES, VIEW_TOGGLE_ENTRIES.floatTails!]) {
      expect(entry.isEnabled!(diagram), entry.id).toBe(true);
      expect(entry.isEnabled!(gantt), entry.id).toBe(false);
    }
  });

  it('keeps the milestone buttons, which add a row there', () => {
    for (const entry of ADD_KIND_ENTRIES) expect(entry.isEnabled?.(gantt) ?? true).toBe(true);
  });
});
