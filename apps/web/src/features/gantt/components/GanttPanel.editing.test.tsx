import type { ActivitySummary, DependencySummary } from '@repo/types';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { GanttBarDrag } from '../model/bar-drag';
import { IDLE, reduceCellEdit, type GanttGridEditing } from '../model/cell-edit';
import { ganttCellGate, type GanttCellGate } from '../model/cell-gate';

import { GANTT_ROW_HEIGHT, GanttPanel } from './GanttPanel';

import { deriveActivityEditorGating } from '@/features/activities/lib/activity-editor-gating';
import { anActivity } from '@/test/activity-fixture';

/**
 * jsdom has no layout, so the real virtualizer measures a zero-height scroller and renders no rows
 * at all. Stubbed to a pass-through exactly as `GanttPanel.test.tsx` does — that virtualization
 * really windows is a browser property and belongs to the journey, not here.
 */
vi.mock('@tanstack/react-virtual', () => ({
  useVirtualizer: ({ count }: { count: number }) => ({
    getTotalSize: () => count * GANTT_ROW_HEIGHT,
    getVirtualItems: () =>
      Array.from({ length: count }, (_, index) => ({
        index,
        key: index,
        start: index * GANTT_ROW_HEIGHT,
        size: GANTT_ROW_HEIGHT,
      })),
    scrollToIndex: () => {},
  }),
}));

/**
 * **M2 — the grid with editing wired in.**
 *
 * The point of the `editing` prop being **optional** is that its absence is the read-only grid,
 * byte-for-byte; `GanttPanel.test.tsx` asserts that path and passed unchanged through this work.
 * This file asserts the other one.
 *
 * What it deliberately does not do is prove a write. `commitCell`'s status branches are unit tests
 * against an injected mutation, and the real write is `e2e-gantt-editing/grid-edit.spec.ts` — a
 * mocked fetch accepts any `version`, so only a real server can show the optimistic check is armed.
 * Asserting a "save" here would be asserting the mock.
 */

const OPEN: GanttCellGate = { writable: true, readable: true, readOnly: false, reason: null };
const SHUT: GanttCellGate = {
  writable: false,
  readable: true,
  readOnly: true,
  reason: 'Start editing to change this.',
};

const activity = (over: Partial<ActivitySummary> = {}): ActivitySummary =>
  anActivity({
    id: 'a1',
    code: 'A1',
    name: 'Foundations',
    durationDays: 5,
    durationMinutes: 2400,
    earlyStart: '2026-01-05',
    earlyFinish: '2026-01-09',
    totalFloat: 0,
    ...over,
  });

function editingBundle(over: Partial<GanttGridEditing> = {}): GanttGridEditing {
  return {
    state: IDLE,
    hasComputedSchedule: true,
    gateFor: () => OPEN,
    begin: vi.fn(),
    change: vi.fn(),
    commit: vi.fn(),
    commitAway: vi.fn(),
    commitAndOpen: vi.fn(),
    cancel: vi.fn(),
    errorMessage: null,
    onCellClosed: vi.fn(),
    ...over,
  };
}

const renderGrid = (editing: GanttGridEditing | undefined, activities = [activity()]) =>
  render(<GanttPanel activities={activities} editing={editing} />);

/** The cell under a given column header, on the first activity row. */
function cellUnder(label: string): HTMLElement {
  const headers = screen.getAllByRole('columnheader');
  const index = headers.findIndex((h) => (h.textContent ?? '').trim().startsWith(label));
  expect(index, `no column headed ${label}`).toBeGreaterThanOrEqual(0);
  const row = screen.getAllByRole('row').find((r) => r.getAttribute('aria-rowindex') === '2');
  expect(row, 'no first activity row').toBeDefined();
  const cells = within(row!).getAllByRole('gridcell');
  return cells[index]!;
}

describe('with no editing bundle', () => {
  it('renders no editable cell at all — the read-only grid, unchanged', () => {
    renderGrid(undefined);
    // Nothing is aria-readonly, because nothing claims to be a cell you could otherwise type into.
    expect(document.querySelector('[aria-readonly]')).toBeNull();
    fireEvent.doubleClick(cellUnder('Activity'));
    expect(screen.queryByRole('textbox')).toBeNull();
  });
});

describe('with editing wired in', () => {
  it('opens the cell on double-click, seeded from what the row reads', () => {
    const begin = vi.fn();
    renderGrid(editingBundle({ begin }));

    fireEvent.doubleClick(cellUnder('Duration'));
    // Seeded from the RENDERED text, not re-derived — so the planner edits the value they can see,
    // including its unit. Re-deriving would be a second answer to "how long is this?".
    expect(begin).toHaveBeenCalledWith({ activityId: 'a1', key: 'duration' }, '5 d');
  });

  it('shows the field only in the open cell, and the other cells stay text', () => {
    const state = reduceCellEdit(IDLE, {
      type: 'begin',
      target: { activityId: 'a1', key: 'duration' },
      seed: '5 d',
    });
    renderGrid(editingBundle({ state }));

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
    expect(within(cellUnder('Duration')).getByRole('textbox')).toBeInTheDocument();
    expect(within(cellUnder('Activity')).queryByRole('textbox')).toBeNull();
  });

  it('shades a shut cell read-only with its reason, and leaves the value readable', () => {
    renderGrid(editingBundle({ gateFor: () => SHUT }));
    const cell = cellUnder('Duration');

    expect(cell).toHaveAttribute('aria-readonly', 'true');
    expect(cell).not.toHaveAttribute('aria-disabled');
    // The whole ADR-0083 point: the reader still gets the number.
    expect(cell).toHaveTextContent('5 d');
    const describedBy = cell.getAttribute('aria-describedby');
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      'Start editing to change this.',
    );
  });

  it('keeps the summary emphasis and the off-path marker inside the editable name cell', () => {
    // Both used to live in the plain cell branch. An editable cell that dropped them would look
    // right and lose a WCAG 1.4.1 text equivalent — the exact half-applied-pattern shape this
    // register keeps recording.
    renderGrid(editingBundle(), [activity({ type: 'WBS_SUMMARY', name: 'Substructure' })]);
    expect(cellUnder('Activity')).toHaveTextContent('Substructure');
    // The weight is the row's now, stated once for every cell of a stage's band.
    expect(cellUnder('Activity').closest('.font-semibold')).not.toBeNull();
  });

  it('leaves the non-editable columns as plain cells', () => {
    // `code` and `totalFloat` are engine output or identity nobody types here. They must not become
    // read-only-looking cells, because that would promise an editing capability that does not exist.
    renderGrid(editingBundle({ gateFor: () => SHUT }));
    expect(cellUnder('Code')).not.toHaveAttribute('aria-readonly');
    expect(cellUnder('Float')).not.toHaveAttribute('aria-readonly');
  });
});

describe('on a plan that has not been calculated', () => {
  const unscheduled = () => activity({ earlyStart: null, earlyFinish: null, totalFloat: null });

  it('renders the grid, so the cells are reachable at all', () => {
    // The branch returned a sentence and NO grid until M2-T4, which made every cell unreachable on
    // precisely the plan a planner is most likely to be typing into: a fresh one, before the first
    // recalculation.
    renderGrid(editingBundle({ hasComputedSchedule: false }), [unscheduled()]);
    expect(screen.getByRole('treegrid')).toBeInTheDocument();
  });

  it('still says the plan has not been calculated', () => {
    // Showing the grid is the fix for "unreachable". It is not a reason to stop explaining why the
    // chart column is empty — and the explanation is a live region, so it is not sight-only.
    renderGrid(editingBundle({ hasComputedSchedule: false }), [unscheduled()]);
    expect(screen.getByRole('status')).toHaveTextContent('This plan has not been calculated');
  });

  it('keeps name and duration writable there — the half most likely to regress', () => {
    // Asserted through the REAL gate rather than a stub, because this is the decision itself: a
    // duration is an input, not a rollup, so it does not depend on a computed schedule the way a
    // date does. The first draft made it read-only and the ux re-review corrected it.
    renderGrid(
      {
        ...editingBundle({ hasComputedSchedule: false }),
        gateFor: (key) =>
          ganttCellGate({
            key,
            activity: { type: 'TASK' },
            gating: deriveActivityEditorGating({
              holdsPen: true,
              canWrite: true,
              canProgress: true,
              canReadCost: true,
            }),
            hasComputedSchedule: false,
          }),
      },
      [unscheduled()],
    );

    expect(cellUnder('Activity')).not.toHaveAttribute('aria-readonly');
    expect(cellUnder('Duration')).not.toHaveAttribute('aria-readonly');

    /**
     * **The dates are shaded WITH a reason again, and the reason is now true** (ADR-0134).
     *
     * This assertion has been all three states, which is worth keeping rather than tidying:
     *
     * 1. Originally `aria-readonly="true"` with "Recalculate the plan to set dates." — shut with an
     *    action, the right shape for a cell that becomes editable once the action is taken. Except
     *    it never did: `earlyStart`/`earlyFinish` sat in `GANTT_EDITABLE_COLUMNS` while
     *    `cellWriteFields` returned `null` for every input, so recalculating got the planner as far
     *    as a cell that opened and refused a correctly formatted date (`docs/TECH_DEBT.md` #290).
     * 2. Then no shading at all, because with the columns read-only unconditionally the promise was
     *    unfulfillable in BOTH states, and keeping it would announce a false statement to a
     *    screen-reader user in the one channel with no way to check.
     * 3. Now shaded with that same sentence, and it is fulfillable: recalculate, and a typed date
     *    writes the constraint a drag writes.
     *
     * The gate's `!hasComputedSchedule` branch was deliberately kept through state 2 for exactly
     * this — carrying the answer in the model meant landing the typed-date cell was a column rather
     * than a re-decision about which permission it needs.
     */
    expect(cellUnder('Start')).toHaveAttribute('aria-readonly', 'true');
    expect(cellUnder('Start')).toHaveAccessibleDescription('Recalculate the plan to set dates.');
  });
});

describe('keyboard entry into a cell', () => {
  const grid = () => screen.getByRole('treegrid');

  it('opens the first writable cell on F2', () => {
    const begin = vi.fn();
    renderGrid(editingBundle({ begin }));

    fireEvent.keyDown(grid(), { key: 'F2' });
    // The Activity column is the first editable one, so that is where F2 lands. Seeded from the
    // rendered text like the pointer path — one seed, not two.
    expect(begin).toHaveBeenCalledWith({ activityId: 'a1', key: 'name' }, 'Foundations');
  });

  it('skips a cell the gate has shut and opens the next writable one', () => {
    // Otherwise F2 would appear to do nothing on a row whose first editable column happens to be
    // read-only — a dead key, which is the lit-but-inert shape one keystroke along.
    const begin = vi.fn();
    renderGrid(
      editingBundle({
        begin,
        gateFor: (key) => (key === 'name' ? SHUT : OPEN),
      }),
    );

    fireEvent.keyDown(grid(), { key: 'F2' });
    expect(begin).toHaveBeenCalledWith({ activityId: 'a1', key: 'duration' }, '5 d');
  });

  it('does not open a cell on F2 when every editable cell is shut', () => {
    const begin = vi.fn();
    renderGrid(editingBundle({ begin, gateFor: () => SHUT }));
    fireEvent.keyDown(grid(), { key: 'F2' });
    expect(begin).not.toHaveBeenCalled();
  });

  describe('a refused F2 says why (#538)', () => {
    const announce = vi.fn();
    const renderRefused = (editing: GanttGridEditing) =>
      render(
        <GanttPanel
          activities={[activity()]}
          editing={editing}
          drag={{
            canEdit: true,
            reason: null,
            plannedStartIso: '2026-01-01',
            isWorkingDay: null,
            moveTo: vi.fn(() => Promise.resolve()),
            resizeTo: vi.fn(() => Promise.resolve()),
            resizeStart: vi.fn(() => Promise.resolve()),
            announce,
          }}
        />,
      );

    it("shows the first shut cell's tip and announces its reason exactly once", () => {
      announce.mockClear();
      renderRefused(editingBundle({ gateFor: () => SHUT }));
      const event = new KeyboardEvent('keydown', { key: 'F2', bubbles: true, cancelable: true });
      act(() => void grid().dispatchEvent(event));
      const tips = document.querySelectorAll('[data-tooltip]');
      expect(tips).toHaveLength(1);
      expect(tips[0]).toHaveTextContent('Start editing to change this.');
      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith('Start editing to change this.');
      expect(event.defaultPrevented).toBe(true);
    });

    it('names the first shut cell in column order, not a later one', () => {
      renderRefused(editingBundle({ gateFor: (key) => ({ ...SHUT, reason: `Shut: ${key}` }) }));
      fireEvent.keyDown(grid(), { key: 'F2' });
      expect(document.querySelector('[data-tooltip]')).toHaveTextContent('Shut: name');
      expect(announce).toHaveBeenLastCalledWith('Shut: name');
    });

    it('opens a writable cell exactly as before, with no tip and no announcement', () => {
      announce.mockClear();
      const begin = vi.fn();
      renderRefused(editingBundle({ begin, gateFor: (key) => (key === 'name' ? SHUT : OPEN) }));
      fireEvent.keyDown(grid(), { key: 'F2' });
      expect(begin).toHaveBeenCalledWith({ activityId: 'a1', key: 'duration' }, '5 d');
      expect(document.querySelector('[data-tooltip]')).toBeNull();
      expect(announce).not.toHaveBeenCalled();
    });

    it('closes the tip on the next key and still moves the row', () => {
      renderRefused(editingBundle({ gateFor: () => SHUT }));
      fireEvent.keyDown(grid(), { key: 'F2' });
      expect(document.querySelector('[data-tooltip]')).not.toBeNull();
      fireEvent.keyDown(grid(), { key: 'ArrowDown' });
      expect(document.querySelector('[data-tooltip]')).toBeNull();
    });

    it('does not announce again while F2 is held down', () => {
      announce.mockClear();
      renderRefused(editingBundle({ gateFor: () => SHUT }));
      fireEvent.keyDown(grid(), { key: 'F2' });
      fireEvent.keyDown(grid(), { key: 'F2', repeat: true });
      fireEvent.keyDown(grid(), { key: 'F2', repeat: true });
      expect(announce).toHaveBeenCalledTimes(1);
    });

    it('shows no tip for Enter on the row, which activates it as before', () => {
      announce.mockClear();
      renderRefused(editingBundle({ gateFor: () => SHUT }));
      const row = screen.getAllByRole('row').find((r) => r.getAttribute('aria-rowindex') === '2')!;
      fireEvent.keyDown(row, { key: 'Enter' });
      expect(document.querySelector('[data-tooltip]')).toBeNull();
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it('does nothing on F2 with no editing bundle at all', () => {
    renderGrid(undefined);
    fireEvent.keyDown(grid(), { key: 'F2' });
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('returns to row mode on Escape', () => {
    const cancel = vi.fn();
    const state = reduceCellEdit(IDLE, {
      type: 'begin',
      target: { activityId: 'a1', key: 'duration' },
      seed: '5 d',
    });
    renderGrid(editingBundle({ state, cancel }));

    fireEvent.keyDown(grid(), { key: 'Escape' });
    expect(cancel).toHaveBeenCalledTimes(1);
  });

  it('leaves Escape alone when no cell is open, so the rung below still gets it', () => {
    // Escape is a ladder (ADR-0064/ADR-0080): the cell, then the grid, then whatever the workspace
    // does with it. Swallowing it here unconditionally would take a rung away from a planner who
    // has no cell open at all.
    const cancel = vi.fn();
    renderGrid(editingBundle({ cancel }));
    fireEvent.keyDown(grid(), { key: 'Escape' });
    expect(cancel).not.toHaveBeenCalled();
  });
});

describe('moving a bar from the keyboard', () => {
  const grid = () => screen.getByRole('treegrid');

  const dragBundle = (over: Partial<GanttBarDrag> = {}): GanttBarDrag => ({
    canEdit: true,
    reason: null,
    plannedStartIso: '2026-01-01',
    isWorkingDay: null,
    moveTo: vi.fn(() => Promise.resolve()),
    resizeTo: vi.fn(() => Promise.resolve()),
    resizeStart: vi.fn(() => Promise.resolve()),
    announce: vi.fn(),
    ...over,
  });

  const renderWithDrag = (drag: GanttBarDrag, activities = [activity()]) =>
    render(<GanttPanel activities={activities} drag={drag} />);

  it('nudges the start on Alt+ArrowRight, counting from plannedStart', () => {
    const moveTo = vi.fn();
    renderWithDrag(dragBundle({ moveTo }));

    fireEvent.keyDown(grid(), { key: 'ArrowRight', altKey: true });
    // 5 Jan is day 4 from a 1 Jan plannedStart; one day later is day 5. The conversion is the
    // module's, not restated here — this asserts the wiring reaches it.
    expect(moveTo).toHaveBeenCalledWith('a1', 5, expect.any(String));
  });

  it('nudges backwards on Alt+ArrowLeft', () => {
    const moveTo = vi.fn();
    renderWithDrag(dragBundle({ moveTo }));
    fireEvent.keyDown(grid(), { key: 'ArrowLeft', altKey: true });
    expect(moveTo).toHaveBeenCalledWith('a1', 3, expect.any(String));
  });

  it('leaves the BARE arrows to disclosure, which they were already bound to', () => {
    // The plan said bare arrows until the accessibility re-review. They are treegrid disclosure
    // keys in this very handler, so the original would have collided with a shipped binding.
    const moveTo = vi.fn();
    renderWithDrag(dragBundle({ moveTo }));
    fireEvent.keyDown(grid(), { key: 'ArrowRight' });
    fireEvent.keyDown(grid(), { key: 'ArrowLeft' });
    expect(moveTo).not.toHaveBeenCalled();
  });

  it('hands the host the sentence to announce, and does not announce success itself', () => {
    // A bar that moved off-screen says nothing otherwise — but the sentence is the HOST's to say,
    // after the write has settled (ADR-0170 D6). Announced here it was spoken before a 409 could
    // contradict it.
    const announce = vi.fn();
    const moveTo = vi.fn(() => Promise.resolve());
    renderWithDrag(dragBundle({ announce, moveTo }));
    fireEvent.keyDown(grid(), { key: 'ArrowRight', altKey: true });
    expect(moveTo).toHaveBeenCalledWith('a1', 5, expect.stringContaining('06 Jan 2026'));
    expect(announce).not.toHaveBeenCalled();
  });

  it('refuses with a spoken reason rather than doing nothing', () => {
    // A nudge that neither moves nor speaks is indistinguishable from a dead key — the lit-but-inert
    // shape, one keystroke along.
    const moveTo = vi.fn();
    const announce = vi.fn();
    renderWithDrag(
      dragBundle({ canEdit: false, reason: 'Start editing to change this.', moveTo, announce }),
    );

    fireEvent.keyDown(grid(), { key: 'ArrowRight', altKey: true });
    expect(moveTo).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith('Start editing to change this.');
  });

  it('will not move a summary, and says why that is about the object', () => {
    // A summary's dates are an engine rollup of its children (ADR-0038): there is nothing on it to
    // drag, and no good answer to what dragging one would mean for the activities inside it.
    const moveTo = vi.fn();
    const announce = vi.fn();
    renderWithDrag(dragBundle({ moveTo, announce }), [activity({ type: 'WBS_SUMMARY' })]);

    fireEvent.keyDown(grid(), { key: 'ArrowRight', altKey: true });
    expect(moveTo).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/summary/i));
  });

  describe('a pointer drag on a bar that cannot move (docs/TECH_DEBT.md #431)', () => {
    const REASON =
      'This activity has started, so its start is its actual start and cannot be moved here.';
    const dragSideways = (el: Element): void => {
      fireEvent.pointerDown(el, { button: 0, clientX: 100 });
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 130 }));
      window.dispatchEvent(new PointerEvent('pointerup'));
    };

    it('gives a started bar no grab cursor, writes nothing, and says why', () => {
      const moveTo = vi.fn();
      const announce = vi.fn();
      renderWithDrag(dragBundle({ moveTo, announce }), [activity({ actualStart: '2026-01-05' })]);
      const bar = screen.getByTitle(REASON);
      expect(bar.style.cursor).not.toBe('grab');
      dragSideways(bar);
      expect(moveTo).not.toHaveBeenCalled();
      expect(announce).toHaveBeenCalledExactlyOnceWith(REASON);
    });

    it('stays quiet for a press that never travels', () => {
      const announce = vi.fn();
      renderWithDrag(dragBundle({ announce }), [activity({ actualFinish: '2026-01-09' })]);
      const bar = screen.getByTitle(REASON);
      fireEvent.pointerDown(bar, { button: 0, clientX: 100 });
      window.dispatchEvent(new PointerEvent('pointerup'));
      expect(announce).not.toHaveBeenCalled();
    });

    it('says the summary and read-only reasons too, rather than ignoring the drag', () => {
      const announce = vi.fn();
      renderWithDrag(dragBundle({ announce }), [activity({ type: 'WBS_SUMMARY' })]);
      dragSideways(screen.getByTitle(/summary/i));
      expect(announce).toHaveBeenCalledWith(expect.stringMatching(/summary/i));
    });
  });

  it('does nothing at all with no drag bundle — the read-only chart', () => {
    renderGrid(undefined);
    // No throw, no binding. The parity contract `editing` carries, one prop along.
    expect(() => fireEvent.keyDown(grid(), { key: 'ArrowRight', altKey: true })).not.toThrow();
  });
});

describe('the bar gestures in the rendered row', () => {
  const dragBundle = (over: Partial<GanttBarDrag> = {}): GanttBarDrag => ({
    canEdit: true,
    reason: null,
    plannedStartIso: '2026-01-01',
    isWorkingDay: null,
    moveTo: vi.fn(() => Promise.resolve()),
    resizeTo: vi.fn(() => Promise.resolve()),
    resizeStart: vi.fn(() => Promise.resolve()),
    announce: vi.fn(),
    ...over,
  });

  const bars = () => document.querySelectorAll('[data-activity-id] span[aria-hidden="true"]');

  const handle = (container: HTMLElement, edge: 'start' | 'finish') =>
    container.querySelectorAll(`[data-bar-edge="${edge}"]`);

  it('offers both handles on an editable task, and none where the bar is shut', () => {
    const { container, unmount } = render(
      <GanttPanel activities={[activity()]} drag={dragBundle()} />,
    );
    expect(handle(container, 'start')).toHaveLength(1);
    expect(handle(container, 'finish')).toHaveLength(1);
    // Unselected: no touch rule, so a finger scrolls instead of resizing (ADR-0177 D2). The
    // selected case — where `touch-none` is what lets the browser hand the drag over — is asserted
    // in `GanttPanel.touch.test.tsx`.
    expect(handle(container, 'start')[0]).not.toHaveClass('touch-none');
    expect(handle(container, 'finish')[0]).not.toHaveClass('touch-none');
    unmount();

    // Shut: no handle at all rather than an inert grab zone. A handle that does nothing is the
    // lit-but-inert shape, and on a pointer affordance there is no reason text to explain it.
    const shut = render(
      <GanttPanel activities={[activity()]} drag={dragBundle({ canEdit: false })} />,
    );
    expect(handle(shut.container, 'start')).toHaveLength(0);
    expect(handle(shut.container, 'finish')).toHaveLength(0);
  });

  it.each([
    ['a milestone', { type: 'START_MILESTONE' as const, durationDays: 0, durationMinutes: 0 }],
    ['a level-of-effort activity', { type: 'LEVEL_OF_EFFORT' as const }],
    ['a WBS summary', { type: 'WBS_SUMMARY' as const }],
  ])('offers no handle on %s — it has no length of its own to change', (_label, over) => {
    // Paired with a positive count on an eligible bar in the SAME render, so the zero cannot be a
    // pass over a feature that is absent everywhere.
    const { container } = render(
      <GanttPanel
        activities={[
          activity(over),
          activity({
            id: 'a2',
            code: 'A2',
            name: 'Eligible',
            earlyStart: '2026-01-12',
            earlyFinish: '2026-01-16',
          }),
        ]}
        drag={dragBundle()}
      />,
    );
    const rows = container.querySelectorAll<HTMLElement>('[data-activity-id]');
    expect(rows[0]!.querySelectorAll('[data-bar-edge]')).toHaveLength(0);
    expect(rows[1]!.querySelectorAll('[data-bar-edge]')).toHaveLength(2);
  });

  it.each([
    ['an actual start', { actualStart: '2026-01-05' }],
    ['an actual finish', { actualFinish: '2026-01-09' }],
  ])(
    'withholds the START handle once the activity has %s, and keeps the finish handle',
    (_l, over) => {
      // The engine draws a started activity from its actual and ignores a hand-placed start, so the
      // handle would save an inert placement and move the finish (ADR-0170 D3).
      const { container } = render(
        <GanttPanel activities={[activity(over)]} drag={dragBundle()} />,
      );
      expect(handle(container, 'start')).toHaveLength(0);
      expect(handle(container, 'finish')).toHaveLength(1);
    },
  );

  it('withholds the start handle on a bar too narrow for two handles, leaving the finish one', () => {
    // 6 px/day without a measured width: two days is 12 px (< 16), three is 18 px.
    const narrow = render(
      <GanttPanel
        activities={[activity({ earlyStart: '2026-01-05', earlyFinish: '2026-01-06' })]}
        drag={dragBundle()}
      />,
    );
    expect(handle(narrow.container, 'start')).toHaveLength(0);
    expect(handle(narrow.container, 'finish')).toHaveLength(1);
    narrow.unmount();

    const wide = render(
      <GanttPanel
        activities={[activity({ earlyStart: '2026-01-05', earlyFinish: '2026-01-07' })]}
        drag={dragBundle()}
      />,
    );
    expect(handle(wide.container, 'start')).toHaveLength(1);
  });

  it('refuses the finish resize from the keyboard on a level-of-effort activity, with a reason', () => {
    const resizeTo = vi.fn(() => Promise.resolve());
    const announce = vi.fn();
    render(
      <GanttPanel
        activities={[activity({ type: 'LEVEL_OF_EFFORT' })]}
        drag={dragBundle({ resizeTo, announce })}
      />,
    );
    fireEvent.keyDown(screen.getByRole('treegrid'), { key: 'ArrowRight', shiftKey: true });
    expect(resizeTo).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith(expect.stringMatching(/level-of-effort/i));
  });

  it('renders no gesture affordance at all with no drag bundle', () => {
    const { container } = render(<GanttPanel activities={[activity()]} />);
    expect(container.querySelectorAll('[data-bar-edge]')).toHaveLength(0);
    expect(bars().length).toBeGreaterThan(0);
  });

  /**
   * **The pointer gestures, with a Mon–Fri plan.** `plannedStart` is Thu 1 Jan 2026, so day 0 is a
   * Thursday and the predicate below is keyed to it, exactly as the host builds it. The fixture bar
   * is Mon 5 – Fri 9 Jan at 6 px a day.
   */
  describe('dragging an edge', () => {
    const PX = 6;
    // Thursday is weekday 3 (Mon = 0), so weekend offsets are those with (3 + n) % 7 in {5, 6}.
    const monFri = (n: number): boolean => (((3 + n) % 7) + 7) % 7 < 5;

    const drag = (handleEl: Element, columns: number, keepDown = false): void => {
      fireEvent.pointerDown(handleEl, { button: 0, clientX: 100 });
      window.dispatchEvent(new PointerEvent('pointermove', { clientX: 100 + columns * PX }));
      if (!keepDown) window.dispatchEvent(new PointerEvent('pointerup'));
    };

    it('writes WORKING days when the finish edge is dragged across a weekend', () => {
      // Mon 5 → Fri 16 is two weeks: ten working days. Calendar arithmetic wrote twelve, and the
      // bar came back two days longer than it was drawn.
      const resizeTo = vi.fn(() => Promise.resolve());
      const { container } = render(
        <GanttPanel
          activities={[activity()]}
          drag={dragBundle({ resizeTo, isWorkingDay: monFri })}
        />,
      );
      drag(handle(container, 'finish')[0]!, 7);
      expect(resizeTo).toHaveBeenCalledExactlyOnceWith(
        'a1',
        10,
        expect.stringContaining('10 days'),
      );
    });

    it('moves the start with the finish held, counting working days back across a weekend', () => {
      // Tue 6 – Fri 9 (4 days). Three columns left is Sat 3, rolled forward to Mon 5 (day 4): the
      // finish is held, so Mon–Fri is five working days — not the seven calendar days covered.
      const resizeStart = vi.fn(() => Promise.resolve());
      const { container } = render(
        <GanttPanel
          activities={[activity({ earlyStart: '2026-01-06', durationDays: 4 })]}
          drag={dragBundle({ resizeStart, isWorkingDay: monFri })}
        />,
      );
      drag(handle(container, 'start')[0]!, -3);
      expect(resizeStart).toHaveBeenCalledExactlyOnceWith(
        'a1',
        4,
        5,
        expect.stringContaining(
          'Moved the start of “Foundations” to 05 Jan 2026 (5 days, finish unchanged)',
        ),
      );
    });

    it('clamps the start at the finish day, so the bar never inverts', () => {
      const resizeStart = vi.fn(() => Promise.resolve());
      const { container } = render(
        <GanttPanel
          activities={[activity()]}
          drag={dragBundle({ resizeStart, isWorkingDay: monFri })}
        />,
      );
      drag(handle(container, 'start')[0]!, 40);
      // Fri 9 is day 8: a one-day task starting on the finish day.
      expect(resizeStart).toHaveBeenCalledExactlyOnceWith('a1', 8, 1, expect.any(String));
    });

    it('writes nothing for a drag that returns to where it started', () => {
      const resizeStart = vi.fn(() => Promise.resolve());
      const resizeTo = vi.fn(() => Promise.resolve());
      const { container } = render(
        <GanttPanel activities={[activity()]} drag={dragBundle({ resizeStart, resizeTo })} />,
      );
      drag(handle(container, 'start')[0]!, 0);
      drag(handle(container, 'finish')[0]!, 0);
      expect(resizeStart).not.toHaveBeenCalled();
      expect(resizeTo).not.toHaveBeenCalled();
    });

    it('writes nothing and announces nothing when Escape cancels the drag', () => {
      const resizeStart = vi.fn(() => Promise.resolve());
      const announce = vi.fn();
      const { container } = render(
        <GanttPanel activities={[activity()]} drag={dragBundle({ resizeStart, announce })} />,
      );
      drag(handle(container, 'start')[0]!, -3, true);
      fireEvent.keyDown(window, { key: 'Escape' });
      window.dispatchEvent(new PointerEvent('pointerup'));
      expect(resizeStart).not.toHaveBeenCalled();
      expect(announce).not.toHaveBeenCalled();
    });

    it('previews the start edge at whole columns, exactly, while dragging', async () => {
      const { container } = render(
        <GanttPanel activities={[activity()]} drag={dragBundle({ isWorkingDay: monFri })} />,
      );
      const start = handle(container, 'start')[0] as HTMLElement;
      const finish = handle(container, 'finish')[0] as HTMLElement;
      // Anchor is one padding day before Mon 5, so the bar starts at 1 column (6 px) and is five
      // columns (30 px) wide: its handles straddle x=6 and x=36 by half their 8 px.
      expect(start.style.left).toBe('2px');
      expect(finish.style.left).toBe('32px');

      // 14 px is 2.33 columns, which rounds to 2: the left edge moves exactly 12 px, not 14.
      drag(start, 14 / PX, true);
      await waitFor(() => expect(start.style.left).toBe('14px'));
      // The finish edge is held, so the right handle has not moved.
      expect(finish.style.left).toBe('32px');
      window.dispatchEvent(new PointerEvent('pointercancel'));
    });

    it('previews the finish edge at whole columns, exactly, while dragging', async () => {
      const { container } = render(
        <GanttPanel activities={[activity()]} drag={dragBundle({ isWorkingDay: monFri })} />,
      );
      const start = handle(container, 'start')[0] as HTMLElement;
      const finish = handle(container, 'finish')[0] as HTMLElement;
      drag(finish, 2, true);
      await waitFor(() => expect(finish.style.left).toBe('44px'));
      expect(start.style.left).toBe('2px');
      window.dispatchEvent(new PointerEvent('pointercancel'));
    });

    it('returns the preview to the drawn bar and writes nothing on a pointercancel', async () => {
      const resizeStart = vi.fn(() => Promise.resolve());
      const { container } = render(
        <GanttPanel activities={[activity()]} drag={dragBundle({ resizeStart })} />,
      );
      const start = handle(container, 'start')[0] as HTMLElement;
      drag(start, -2, true);
      await waitFor(() => expect(start.style.left).toBe('-10px'));

      // The browser took the pointer (a touch became a scroll): a cancel, not a drop.
      window.dispatchEvent(new PointerEvent('pointercancel'));
      await waitFor(() => expect(start.style.left).toBe('2px'));
      window.dispatchEvent(new PointerEvent('pointerup'));
      expect(resizeStart).not.toHaveBeenCalled();
    });

    it('does not announce success itself — the host does, after the write settles', () => {
      const announce = vi.fn();
      const { container } = render(
        <GanttPanel
          activities={[activity()]}
          drag={dragBundle({ announce, isWorkingDay: monFri })}
        />,
      );
      drag(handle(container, 'finish')[0]!, 7);
      expect(announce).not.toHaveBeenCalled();
    });
  });
});

describe('the logic overlay', () => {
  /**
   * The endpoint NAMES come from the dependency payload, not from the activity list —
   * `predecessorSummary` reads what the API sends on the edge rather than joining back to a row.
   * The first version of this fixture derived them from the ids and asserted a name no code path
   * produces; the test caught it, which is the fixture being wrong rather than the product.
   */
  const dep = (id: string, from: string, to: string, fromName: string) =>
    ({
      id,
      type: 'FS',
      predecessor: { id: from, code: null, name: fromName },
      successor: { id: to, code: null, name: 'Second' },
    }) as unknown as DependencySummary;

  const two = () => [
    activity({ id: 'a1', name: 'First' }),
    activity({ id: 'a2', name: 'Second', earlyStart: '2026-01-12', earlyFinish: '2026-01-16' }),
  ];

  it('draws nothing with no dependencies at all — the chart as it was', () => {
    const { container } = render(<GanttPanel activities={two()} />);
    expect(container.querySelector('svg')).toBeNull();
  });

  it('draws nothing with the toggle off and no selection', () => {
    const { container } = render(
      <GanttPanel activities={two()} dependencies={[dep('d1', 'a1', 'a2', 'First')]} />,
    );
    expect(container.querySelector('svg')).toBeNull();
  });

  it('draws the selected row links with the toggle OFF', () => {
    // The toggle's off-state: "why is this bar here?" is answerable without turning anything on.
    const { container } = render(
      <GanttPanel
        activities={two()}
        dependencies={[dep('d1', 'a1', 'a2', 'First')]}
        selectedActivityId="a1"
      />,
    );
    expect(container.querySelectorAll('svg > path')).toHaveLength(1);
  });

  it('draws every windowed link with the toggle ON', () => {
    const { container } = render(
      <GanttPanel
        activities={two()}
        dependencies={[dep('d1', 'a1', 'a2', 'First')]}
        showAllLinks
      />,
    );
    expect(container.querySelectorAll('svg > path')).toHaveLength(1);
  });

  it('hides the arrows from assistive technology and says it in words instead', () => {
    // The SVG is aria-hidden because an elbow is not readable; without the sentence the overlay
    // would be the first graphical-only carrier on a surface whose own docblock forbids that.
    const { container } = render(
      <GanttPanel
        activities={two()}
        dependencies={[dep('d1', 'a1', 'a2', 'First')]}
        showAllLinks
      />,
    );
    expect(container.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByText('Follows First.')).toBeInTheDocument();
  });

  it('takes no pointer events, so an arrow is never a hole in the drag surface', () => {
    // Without this the resize handle under a passing link stops responding — silently, and on
    // exactly the dense plans where both features matter.
    const { container } = render(
      <GanttPanel
        activities={two()}
        dependencies={[dep('d1', 'a1', 'a2', 'First')]}
        showAllLinks
      />,
    );
    // `getAttribute`, not `.className`: on an SVGElement that property is an SVGAnimatedString and
    // `toContain` against it silently compares an object. The first version asserted `[]`.
    expect(container.querySelector('svg')?.getAttribute('class')).toContain('pointer-events-none');
  });
});

/**
 * **A row's TEXT no longer identifies the row, and the float-paths journey found out in CI.**
 *
 * `linkSummary` is rendered as a direct child of the row (the arrows' textual equivalent, GV-3), so
 * a successor's row now contains its predecessors' NAMES. That is correct and deliberate — but it
 * means a locator of the form "the first row whose text contains `Branch`" can resolve to the
 * TARGET's row rather than Branch's own, because Target's row reads "Follows Driving, Branch, …".
 *
 * `e2e-float-paths` did exactly that. Its fixture puts Target at `laneIndex: 0`, and the default
 * sort is `wbs` ascending, so Target is the FIRST row: both `drivingRow` and `branchRow` collapsed
 * onto it, which is why one assertion passed and its neighbour failed on the same element. The
 * journey now scopes to the name cell; this pins the property that made the old locator wrong, so
 * nobody restores it.
 */
describe('what a row says it is', () => {
  const successorDep = (id: string, fromId: string, fromName: string) =>
    ({
      id,
      type: 'FS',
      predecessor: { id: fromId, code: null, name: fromName },
      successor: { id: 'target', code: null, name: 'Target' },
    }) as unknown as DependencySummary;

  const network = () => [
    activity({ id: 'target', name: 'Target', laneIndex: 0 }),
    activity({ id: 'driving', name: 'Driving', laneIndex: 1 }),
    activity({ id: 'branch', name: 'Branch', laneIndex: 2 }),
  ];

  const deps = () => [
    successorDep('d1', 'driving', 'Driving'),
    successorDep('d2', 'branch', 'Branch'),
  ];

  it("puts a predecessor's name inside the SUCCESSOR's row", () => {
    render(<GanttPanel activities={network()} dependencies={deps()} showAllLinks />);
    const target = screen.getAllByRole('row').find((row) => row.textContent?.includes('Follows'));
    expect(target?.textContent).toContain('Follows Driving, Branch.');
    // It is the TARGET's row that carries it — the successor, not either predecessor.
    expect(within(target as HTMLElement).getByRole('gridcell', { name: 'Target' })).toBeVisible();
  });

  it('so the first row whose TEXT contains a name may not be that activity row', () => {
    // The CI failure, reduced. Not a defect to fix in the product — the sentence belongs there —
    // but a property any row locator has to respect.
    render(<GanttPanel activities={network()} dependencies={deps()} showAllLinks />);
    const first = screen.getAllByRole('row').find((row) => row.textContent?.includes('Branch'));
    expect(first?.textContent?.startsWith('Branch')).toBe(false);
  });

  it('while the NAME CELL identifies the row unambiguously', () => {
    // Which is what the journey's locator now uses. The summary is a row-level child, never a
    // gridcell, so scoping to the cell cannot pick it up.
    render(<GanttPanel activities={network()} dependencies={deps()} showAllLinks />);
    const named = screen
      .getAllByRole('gridcell')
      .filter((cell) => cell.textContent?.trim() === 'Branch');
    expect(named).toHaveLength(1);
  });
});

describe('the name cell keeps its lead while the field is open', () => {
  const NESTED = [
    activity({ id: 'p', code: 'P', name: 'Substructure', type: 'WBS_SUMMARY', laneIndex: 0 }),
    activity({ id: 'c', code: 'C', name: 'Piling', parentId: 'p', laneIndex: 1 }),
  ];
  const openName = (activityId: string) =>
    reduceCellEdit(IDLE, {
      type: 'begin',
      target: { activityId, key: 'name' },
      seed: activityId === 'p' ? 'Substructure' : 'Piling',
    });
  const nameCell = (row: string): HTMLElement =>
    screen
      .getByRole('row', { name: new RegExp(row) })
      .querySelector<HTMLElement>('[role="gridcell"][aria-colindex="2"]')!;

  it('draws the arrow before the field, on the node it had when idle', () => {
    const { rerender } = renderGrid(editingBundle(), NESTED);
    const idleArrow = nameCell('Substructure').querySelector('[data-gantt-disclosure]');
    expect(idleArrow).not.toBeNull();

    rerender(<GanttPanel activities={NESTED} editing={editingBundle({ state: openName('p') })} />);
    const input = within(nameCell('Substructure')).getByRole('textbox');
    const openArrow = nameCell('Substructure').querySelector('[data-gantt-disclosure]');
    // Same node: a press that blurs the field must still land its click on the arrow.
    expect(openArrow).toBe(idleArrow);
    expect(
      openArrow!.compareDocumentPosition(input) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(openArrow!.parentElement).toBe(input.parentElement);
    expect(input).not.toHaveClass('select-none');
  });

  it('keeps a leaf’s indent slot before the field', () => {
    renderGrid(editingBundle({ state: openName('c') }), NESTED);
    const input = within(nameCell('Piling')).getByRole('textbox');
    const slot = input.previousElementSibling as HTMLElement;
    expect(slot).toHaveClass('size-6');
    expect(slot.style.marginLeft).toBe('14px');
  });

  it('saves the edit and toggles the row when the arrow is pressed', () => {
    const commitAway = vi.fn();
    renderGrid(editingBundle({ state: openName('p'), commitAway }), NESTED);
    const row = screen.getByRole('row', { name: /Substructure/ });
    expect(row).toHaveAttribute('aria-expanded', 'true');
    const input = within(nameCell('Substructure')).getByRole('textbox');
    const arrow = nameCell('Substructure').querySelector<HTMLElement>('[data-gantt-disclosure]')!;

    fireEvent.blur(input);
    fireEvent.click(arrow);

    expect(commitAway).toHaveBeenCalled();
    expect(row).toHaveAttribute('aria-expanded', 'false');
  });

  it('still opens a cell without a lead as a plain full-width field', () => {
    renderGrid(
      editingBundle({
        state: reduceCellEdit(IDLE, {
          type: 'begin',
          target: { activityId: 'p', key: 'duration' },
          seed: '0 d',
        }),
      }),
      NESTED,
    );
    const input = within(cellUnder('Duration')).getByRole('textbox');
    expect(input).toHaveClass('w-full');
    expect(input.parentElement).toHaveAttribute('role', 'gridcell');
  });
});
