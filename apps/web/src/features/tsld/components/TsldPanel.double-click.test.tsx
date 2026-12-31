import type { ActivitySummary, DependencySummary } from '@repo/types';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const announce = vi.hoisted(() => vi.fn());
vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => announce }));
vi.mock(
  '../render/run-optimise-layout',
  () => import('../render/test-support/in-process-optimise'),
);

import { BAR_HEIGHT, BAR_PAD, DEFAULT_VIEWPORT, LANE_HEIGHT } from '../render/render-model';

import { TsldPanel } from './TsldPanel';

import { anActivity } from '@/test/activity-fixture';

/**
 * **A double-click on a bar opens the editor where the reader can work** (ADR-0218 D4,
 * `docs/specs/diagram-keys-and-selection/` M3).
 *
 * General for someone who can edit right now, Progress for someone who can only report progress (a
 * Contributor), otherwise nothing opens and Edit's own sentence is announced. The routing reads the
 * same gates the Edit and Progress buttons read; what this file pins is that the panel acts on it and
 * that the gesture exists only where the host wired the object actions.
 */
const laneMid = (lane: number): number =>
  DEFAULT_VIEWPORT.originY + lane * LANE_HEIGHT + BAR_PAD + BAR_HEIGHT / 2;
const ON_BAR = { clientX: 60, clientY: laneMid(0), pointerId: 1 };
const ON_GROUND = { clientX: 420, clientY: laneMid(0) + 6 * LANE_HEIGHT, pointerId: 1 };

function activity(id: string, name: string, laneIndex: number): ActivitySummary {
  const row = anActivity({
    id,
    code: null,
    name,
    durationDays: 3,
    durationMinutes: 1440,
    laneIndex,
    earlyStart: '2026-01-01',
    earlyFinish: '2026-01-03',
    durationType: 'FIXED_DURATION_AND_UNITS_TIME',
    accrualType: 'UNIFORM',
  });
  return { ...row, visualEffectiveStart: row.earlyStart, visualEffectiveFinish: row.earlyFinish };
}
const NO_DEPS: DependencySummary[] = [];

function mount(
  over: {
    canEdit?: boolean;
    canReportProgress?: boolean;
    wired?: boolean;
    mode?: 'link';
    quick?: boolean;
  } = {},
) {
  const onEditActivity = vi.fn();
  const onProgress = vi.fn();
  const quickEdit = {
    applies: (a: ActivitySummary) => a.id === 'a',
    render: (a: ActivitySummary, onClose: () => void) => (
      <button onClick={onClose}>Card for {a.name}</button>
    ),
  };
  const utils = render(
    <TsldPanel
      activities={[activity('a', 'Excavate', 0), activity('b', 'Pour', 1)]}
      dependencies={NO_DEPS}
      dataDate="2026-01-01"
      canEdit={over.canEdit ?? false}
      canReportProgress={over.canReportProgress ?? false}
      scheduleRefusal={() => 'Take the pen to change this activity.'}
      {...(over.wired === false
        ? {}
        : { onOpenLogic: vi.fn(), onEditActivity, onDeleteActivity: vi.fn(), onProgress })}
      {...(over.quick ? { quickEdit } : {})}
      fill
    />,
  );
  const canvas = utils.container.querySelector('canvas');
  if (!canvas) throw new Error('canvas not rendered');
  return { canvas, onEditActivity, onProgress };
}

function doubleClick(canvas: Element, at = ON_BAR): void {
  for (let i = 0; i < 2; i += 1) {
    fireEvent.pointerDown(canvas, at);
    fireEvent.pointerUp(canvas, at);
    fireEvent.click(canvas);
  }
  fireEvent.doubleClick(canvas, at);
}

beforeEach(() => {
  (document.activeElement as HTMLElement | null)?.blur();
  announce.mockClear();
});

describe('TsldPanel — double-click a bar', () => {
  it('opens General for someone who can edit right now, and selects the bar', () => {
    const { canvas, onEditActivity, onProgress } = mount({
      canEdit: true,
      canReportProgress: true,
    });
    doubleClick(canvas);
    expect(onEditActivity).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'a' }));
    expect(onProgress).not.toHaveBeenCalled();
    expect(document.querySelectorAll('[role="option"][aria-selected="true"]')).toHaveLength(1);
  });

  it('opens Progress for a reader who can report progress but not edit', () => {
    const { canvas, onEditActivity, onProgress } = mount({ canReportProgress: true });
    doubleClick(canvas);
    expect(onProgress).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'a' }));
    expect(onEditActivity).not.toHaveBeenCalled();
  });

  it('opens nothing for a reader who can do neither, and says why in Edit’s own words', () => {
    const { canvas, onEditActivity, onProgress } = mount();
    doubleClick(canvas);
    expect(onEditActivity).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith('Take the pen to change this activity.');
  });

  it('does nothing on empty ground', () => {
    const { canvas, onEditActivity, onProgress } = mount({
      canEdit: true,
      canReportProgress: true,
    });
    doubleClick(canvas, ON_GROUND);
    expect(onEditActivity).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('does nothing in a host that wired no object actions', () => {
    const { canvas, onEditActivity } = mount({ wired: false });
    doubleClick(canvas);
    expect(onEditActivity).not.toHaveBeenCalled();
    expect(announce).not.toHaveBeenCalledWith('Take the pen to change this activity.');
  });
});

describe('TsldPanel — the quick card', () => {
  const card = (): HTMLElement | null => screen.queryByRole('button', { name: /^Card for/ });

  it.each([
    ['someone who can edit', { canEdit: true, canReportProgress: true }],
    ['someone who can only report progress', { canReportProgress: true }],
  ])('opens beside the bar instead of the editor for %s', (_who, gates) => {
    const { canvas, onEditActivity, onProgress } = mount({ ...gates, quick: true });
    doubleClick(canvas);
    expect(card()).toHaveTextContent('Card for Excavate');
    expect(onEditActivity).not.toHaveBeenCalled();
    expect(onProgress).not.toHaveBeenCalled();
  });

  it('leaves an activity it cannot edit to the editor', () => {
    const { canvas, onEditActivity } = mount({ canEdit: true, quick: true });
    doubleClick(canvas, { ...ON_BAR, clientY: laneMid(1) });
    expect(card()).toBeNull();
    expect(onEditActivity).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ id: 'b' }));
  });

  it('opens nothing for a reader who can do neither', () => {
    const { canvas } = mount({ quick: true });
    doubleClick(canvas);
    expect(card()).toBeNull();
    expect(announce).toHaveBeenCalledWith('Take the pen to change this activity.');
  });

  it('hands the keyboard back to the list when closed', () => {
    const { canvas } = mount({ canEdit: true, quick: true });
    doubleClick(canvas);
    fireEvent.click(card() as HTMLElement);
    expect(card()).toBeNull();
    expect(document.activeElement).toHaveAttribute('role', 'listbox');
  });

  it('closes when another bar is selected, and does not come back with its own', () => {
    const { canvas } = mount({ canEdit: true, quick: true });
    const press = (at: typeof ON_BAR): void => {
      fireEvent.pointerDown(canvas, at);
      fireEvent.pointerUp(canvas, at);
      fireEvent.click(canvas);
    };
    doubleClick(canvas);
    press({ ...ON_BAR, clientY: laneMid(1) });
    expect(card()).toBeNull();
    press(ON_BAR);
    expect(card()).toBeNull();
  });
});

describe('TsldPanel — pressing a bar that is already the whole selection', () => {
  const spokenRows = (): unknown[][] =>
    announce.mock.calls.filter(([text]) => typeof text === 'string' && text.includes('Excavate'));

  it('does not speak the row again on the second press of a double-click', () => {
    const { canvas } = mount({ canEdit: true, canReportProgress: true });
    doubleClick(canvas);
    // The first press hands focus to the list, whose own announcement speaks the row (so the
    // polite region stays quiet); the second press changes nothing and must not tell it either.
    expect(spokenRows()).toHaveLength(0);
  });

  it('still says a different bar when the press changes the selection', () => {
    const { canvas } = mount({ canEdit: true, canReportProgress: true });
    const onSecond = { ...ON_BAR, clientY: laneMid(1) };
    fireEvent.pointerDown(canvas, ON_BAR);
    fireEvent.pointerUp(canvas, ON_BAR);
    fireEvent.click(canvas);
    announce.mockClear();
    fireEvent.pointerDown(canvas, onSecond);
    fireEvent.pointerUp(canvas, onSecond);
    fireEvent.click(canvas);
    expect(
      announce.mock.calls.some(([text]) => typeof text === 'string' && text.includes('Pour')),
    ).toBe(true);
  });
});
