import type { ActivitySummary } from '@repo/types';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { IDLE, reduceCellEdit, type GanttGridEditing } from '../model/cell-edit';
import type { GanttCellGate } from '../model/cell-gate';

import { GANTT_ROW_HEIGHT, GanttPanel, type GanttPanelHandle } from './GanttPanel';

import { anActivity } from '@/test/activity-fixture';

/** As `GanttPanel.test.tsx`: jsdom has no layout, so the real virtualizer yields no rows. */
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

/** App review area 5: what the table and the chart do in the component, not in a browser. */

const OPEN: GanttCellGate = { writable: true, readable: true, readOnly: false, reason: null };
const task = (id: string, over: Partial<ActivitySummary> = {}): ActivitySummary =>
  anActivity({
    id,
    name: id,
    earlyStart: '2027-01-04',
    earlyFinish: '2027-02-12',
    ...over,
  });

afterEach(() => {
  vi.unstubAllGlobals();
  // Shadowed on HTMLElement; Element's own is the one jsdom has.
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

/** A scroller 1,000 px wide, which jsdom does not lay out. */
function stubWidth(): void {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get: () => 1000,
  });
}

const chartWidth = (): number => Number.parseFloat(screen.getByRole('treegrid').style.width);

describe('the chart scale', () => {
  it('follows the zoom on a plan that was still loading when the Gantt opened', () => {
    stubWidth();
    const view = (factor: number, loading: boolean) => (
      <GanttPanel
        activities={loading ? [] : [task('a')]}
        loading={loading}
        scale={{ base: 'fit', factor }}
      />
    );
    const { rerender } = render(view(1, true));
    rerender(view(1, false));
    const fitted = chartWidth();
    rerender(view(4, false));
    expect(chartWidth()).toBeGreaterThan(fitted);
  });

  it('goes to a date the chart covers and refuses one it does not', () => {
    stubWidth();
    const controlRef = createRef<GanttPanelHandle>();
    const { container } = render(<GanttPanel activities={[task('a')]} controlRef={controlRef} />);
    act(() => expect(controlRef.current!.goToDate('2027-01-20')).toBe(true));
    expect(container.querySelector('[data-gantt-marked-date]')).not.toBeNull();
    act(() => expect(controlRef.current!.goToDate('2029-01-20')).toBe(false));
  });

  it('draws today, and the data date only while its line is on', () => {
    const { container, rerender } = render(
      <GanttPanel activities={[task('a')]} todayIso="2027-01-20" dataDateIso="2027-01-11" />,
    );
    expect(container.querySelector('[data-gantt-today-line]')).not.toBeNull();
    expect(container.querySelector('[data-gantt-data-date-line]')).not.toBeNull();
    rerender(<GanttPanel activities={[task('a')]} dataDateIso="2027-01-11" showDataDate={false} />);
    expect(container.querySelector('[data-gantt-today-line]')).toBeNull();
    expect(container.querySelector('[data-gantt-data-date-line]')).toBeNull();
  });
});

describe('the table', () => {
  const editing = (over: Partial<GanttGridEditing> = {}): GanttGridEditing => ({
    state: reduceCellEdit(IDLE, {
      type: 'begin',
      target: { activityId: 'a', key: 'name' },
      seed: 'a',
    }),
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
  });

  it('goes to the next cell with Tab, and saves and closes at the start of the row', () => {
    const bundle = editing();
    render(<GanttPanel activities={[task('a')]} editing={bundle} />);
    const field = screen.getByRole('textbox');
    fireEvent.keyDown(field, { key: 'Tab' });
    expect(bundle.commitAndOpen).toHaveBeenCalledWith({
      target: { activityId: 'a', key: 'duration' },
      seed: expect.any(String),
    });
    fireEvent.keyDown(field, { key: 'Tab', shiftKey: true });
    expect(bundle.commit).toHaveBeenCalledTimes(1);
  });

  it('closes and opens every stage from one button', () => {
    render(
      <GanttPanel
        activities={[task('s', { type: 'WBS_SUMMARY' }), task('a', { parentId: 's' })]}
      />,
    );
    const rows = (): number => screen.getAllByRole('row').length;
    const open = rows();
    fireEvent.click(screen.getByRole('button', { name: 'Close all stages' }));
    expect(rows()).toBeLessThan(open);
    fireEvent.click(screen.getByRole('button', { name: 'Open all stages' }));
    expect(rows()).toBe(open);
  });

  it('warns on a row whose bar breaks a rule, and marks the row search is on', () => {
    render(
      <GanttPanel
        activities={[task('a', { visualConflictReason: 'EARLIER_THAN_LOGIC' }), task('b')]}
        emphasisIds={new Set(['b'])}
        currentMatchId="b"
        dimmedLabel="does not match"
      />,
    );
    const [first, second] = screen.getAllByRole('row').slice(1) as [HTMLElement, HTMLElement];
    expect(first.querySelector('[data-gantt-conflict]')).not.toBeNull();
    expect(within(first).getByText(/does not match/)).toBeInTheDocument();
    expect(second).toHaveAttribute('aria-current', 'true');
    expect(second.querySelector('[data-gantt-conflict]')).toBeNull();
  });

  it('picks an end of a link, and not the selection, while the Link tool is armed', () => {
    const onPick = vi.fn();
    const onSelectActivity = vi.fn();
    render(
      <GanttPanel
        activities={[task('a')]}
        onSelectActivity={onSelectActivity}
        linking={{ pickedId: null, onPick }}
      />,
    );
    fireEvent.click(screen.getAllByRole('row')[1]!);
    expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'a' }));
    expect(onSelectActivity).not.toHaveBeenCalled();
  });

  it('offers the first activity on an empty plan, or says why it cannot', () => {
    const run = vi.fn();
    const { rerender } = render(<GanttPanel activities={[]} addFirst={{ run }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add the first activity' }));
    expect(run).toHaveBeenCalled();
    rerender(<GanttPanel activities={[]} addFirst={{ refusal: 'Ask a Planner.' }} />);
    expect(screen.getByText('Ask a Planner.')).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
