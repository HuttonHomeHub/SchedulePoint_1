import type { ActivitySummary } from '@repo/types';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * What the diagram does for a hand on the mouse (app review area 3): the bar you drag becomes the bar
 * you are working on, a link is made by dragging from one bar to another, a right-click opens the
 * activity's actions, and Ctrl+A answers from the toolbar.
 */

const announceSpy = vi.fn();
vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => announceSpy }));

import { BAR_HEIGHT, BAR_PAD, DEFAULT_VIEWPORT, LANE_HEIGHT } from '../render/render-model';
import { useTsldCanvasUiState } from '../toolbar/use-tsld-canvas-ui-state';

import { TsldPanel } from './TsldPanel';

import { anActivity } from '@/test/activity-fixture';

type PanelProps = React.ComponentProps<typeof TsldPanel>;

const laneMid = (lane: number): number =>
  DEFAULT_VIEWPORT.originY + lane * LANE_HEIGHT + BAR_PAD + BAR_HEIGHT / 2;
/** Inside both bars, which start on the data date. */
const BAR_X = 60;

const activity = (over: Partial<ActivitySummary>): ActivitySummary =>
  anActivity({
    durationDays: 3,
    durationMinutes: 1440,
    earlyStart: '2026-01-01',
    earlyFinish: '2026-01-03',
    visualEffectiveStart: '2026-01-01',
    visualEffectiveFinish: '2026-01-03',
    ...over,
  });
const ACTIVITIES = [
  activity({ id: 'a1', name: 'Excavate' }),
  activity({ id: 'a2', name: 'Pour', laneIndex: 1 }),
];
const applied = { applied: true, conflict: null };

function Harness({ link, ...props }: Partial<PanelProps> & { link?: boolean }): React.ReactElement {
  const canvasUi = useTsldCanvasUiState();
  useEffect(() => {
    if (link) canvasUi.setMode('link');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arm once on mount
  }, []);
  return (
    <>
      <div role="toolbar">
        <button type="button">A command</button>
      </div>
      <input aria-label="A field" />
      <TsldPanel
        activities={ACTIVITIES}
        dependencies={[]}
        dataDate="2026-01-01"
        canEdit
        canvasUi={canvasUi}
        onCreate={vi.fn().mockResolvedValue({ recalcConflict: null })}
        onReposition={vi.fn().mockResolvedValue(applied)}
        onOpenLogic={vi.fn()}
        onEditActivity={vi.fn()}
        onDeleteActivity={vi.fn()}
        {...props}
      />
    </>
  );
}

function mount(props: React.ComponentProps<typeof Harness> = {}): HTMLCanvasElement {
  const canvas = render(<Harness {...props} />).container.querySelector('canvas');
  if (!canvas) throw new Error('canvas not rendered');
  return canvas;
}

function drag(canvas: Element, from: [number, number], to: [number, number]): void {
  fireEvent.pointerDown(canvas, { clientX: from[0], clientY: from[1], pointerId: 1 });
  fireEvent.pointerMove(canvas, { clientX: to[0], clientY: to[1], pointerId: 1 });
  fireEvent.pointerUp(canvas, { clientX: to[0], clientY: to[1], pointerId: 1 });
}

const selectedNames = (): (string | null)[] =>
  within(screen.getByRole('listbox', { name: 'Activities in the diagram' }))
    .getAllByRole('option', { selected: true })
    .map((option) => option.textContent);

beforeEach(() => announceSpy.mockClear());

describe('TsldPanel: what a drag leaves selected', () => {
  it('selects the bar that was dragged, not the one selected before it', async () => {
    const onReposition = vi.fn().mockResolvedValue(applied);
    const canvas = mount({ onReposition });
    drag(canvas, [BAR_X, laneMid(0)], [BAR_X, laneMid(0)]);
    expect(selectedNames()).toEqual([expect.stringContaining('Excavate')]);

    drag(canvas, [BAR_X, laneMid(1)], [BAR_X + 50, laneMid(1)]);

    await waitFor(() => expect(onReposition).toHaveBeenCalled());
    expect(selectedNames()).toEqual([expect.stringContaining('Pour')]);
  });
});

describe('TsldPanel: a link made by dragging', () => {
  it('links the bar pressed to the bar released on', async () => {
    const onLink = vi.fn().mockResolvedValue(applied);
    const canvas = mount({ link: true, onLink });
    drag(canvas, [BAR_X, laneMid(0)], [BAR_X, laneMid(1)]);
    await waitFor(() =>
      expect(onLink).toHaveBeenCalledExactlyOnceWith({
        predecessorId: 'a1',
        successorId: 'a2',
        type: 'FS',
      }),
    );
  });

  it('makes nothing when let go on empty canvas', () => {
    const onLink = vi.fn().mockResolvedValue(applied);
    const canvas = mount({ link: true, onLink });
    drag(canvas, [BAR_X, laneMid(0)], [BAR_X, laneMid(4)]);
    // The pick is dropped with it: a click on the other bar is a first click, not a second.
    drag(canvas, [BAR_X, laneMid(1)], [BAR_X, laneMid(1)]);
    expect(onLink).not.toHaveBeenCalled();
  });

  it('still links with two clicks', async () => {
    const onLink = vi.fn().mockResolvedValue(applied);
    const canvas = mount({ link: true, onLink });
    drag(canvas, [BAR_X, laneMid(0)], [BAR_X, laneMid(0)]);
    drag(canvas, [BAR_X, laneMid(1)], [BAR_X, laneMid(1)]);
    await waitFor(() => expect(onLink).toHaveBeenCalledTimes(1));
  });
});

describe('TsldPanel: the right-click menu', () => {
  it('selects the bar and opens its actions, Delete among them', () => {
    const onDeleteActivity = vi.fn();
    const canvas = mount({ onDeleteActivity });
    fireEvent.contextMenu(canvas, { clientX: BAR_X, clientY: laneMid(1) });

    const menu = screen.getByRole('menu', { name: 'Actions for Pour' });
    expect(selectedNames()).toEqual([expect.stringContaining('Pour')]);
    fireEvent.click(within(menu).getByRole('menuitem', { name: /^Delete/ }));
    expect(onDeleteActivity).toHaveBeenCalledWith(expect.objectContaining({ id: 'a2' }));
  });

  it('opens nothing over empty canvas, and leaves the browser its own menu on Shift', () => {
    const canvas = mount();
    fireEvent.contextMenu(canvas, { clientX: BAR_X, clientY: laneMid(5) });
    fireEvent.contextMenu(canvas, { clientX: BAR_X, clientY: laneMid(1), shiftKey: true });
    expect(screen.queryByRole('menu', { name: /^Actions for/ })).toBeNull();
  });
});

describe('TsldPanel: Ctrl+A away from the diagram', () => {
  it('selects every activity from a toolbar button', () => {
    mount();
    const button = screen.getByRole('button', { name: 'A command' });
    button.focus();
    fireEvent.keyDown(button, { key: 'a', ctrlKey: true });
    expect(selectedNames()).toHaveLength(2);
  });

  it('leaves a field alone', () => {
    mount();
    const field = screen.getByLabelText('A field');
    field.focus();
    fireEvent.keyDown(field, { key: 'a', ctrlKey: true });
    expect(
      within(screen.getByRole('listbox', { name: 'Activities in the diagram' })).queryAllByRole(
        'option',
        { selected: true },
      ),
    ).toHaveLength(0);
  });
});
