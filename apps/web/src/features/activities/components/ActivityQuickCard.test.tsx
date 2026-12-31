import type { ActivitySummary } from '@repo/types';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  ActivityQuickCard,
  isQuickEditable,
  type ActivityQuickCardProps,
  type ActivityQuickEdit,
} from './ActivityQuickCard';

const ACTIVITY = {
  id: 'a1',
  name: 'Pour slab',
  type: 'TASK',
  durationDays: 5,
  durationMinutes: 2400,
  percentComplete: 0,
  isCritical: true,
  version: 3,
} as ActivitySummary;

const OPEN = { writable: true, reason: null } as ActivityQuickEdit['duration'];
const SHUT = {
  writable: false,
  reason: 'Start editing to change this.',
} as ActivityQuickEdit['duration'];

function setup(over: Partial<ActivityQuickCardProps> = {}, edit: Partial<ActivityQuickEdit> = {}) {
  const saveDuration = vi.fn<ActivityQuickEdit['saveDuration']>().mockResolvedValue({ ok: true });
  const saveProgress = vi.fn<ActivityQuickEdit['saveProgress']>().mockResolvedValue({ ok: true });
  const props: ActivityQuickCardProps = {
    activity: ACTIVITY,
    edit: {
      hoursPerDayFor: () => 8,
      duration: OPEN,
      progress: OPEN,
      saveDuration,
      saveProgress,
      ...edit,
    },
    dates: { start: '2026-03-02', finish: '2026-03-06' },
    projectFinish: '2026-04-10',
    recalc: { settled: 0, failed: false },
    recalculates: true,
    onUndo: vi.fn(),
    onAllDetails: vi.fn(),
    onClose: vi.fn(),
    ...over,
  };
  const view = render(<ActivityQuickCard {...props} />);
  const update = (next: Partial<ActivityQuickCardProps>): void =>
    act(() => view.rerender(<ActivityQuickCard {...props} {...next} />));
  return { props, saveDuration, saveProgress, update };
}

/** Type `text` and press Enter, then let the save resolve. */
async function enter(field: HTMLElement, text: string): Promise<void> {
  fireEvent.change(field, { target: { value: text } });
  await act(async () => {
    fireEvent.keyDown(field, { key: 'Enter' });
    await Promise.resolve();
  });
}

const duration = (): HTMLElement => screen.getByLabelText('Duration');
const progress = (): HTMLElement => screen.getByLabelText('Progress, %');

describe('ActivityQuickCard', () => {
  it('opens in the duration, and saves it on Enter', async () => {
    const { saveDuration } = setup();
    expect(duration()).toHaveFocus();
    await enter(duration(), '10d');
    expect(saveDuration).toHaveBeenCalledExactlyOnceWith(ACTIVITY, '10d');
  });

  it('saves progress on leaving the field, once', async () => {
    const { saveProgress } = setup();
    fireEvent.change(progress(), { target: { value: '40%' } });
    await act(async () => {
      fireEvent.blur(progress());
      await Promise.resolve();
    });
    fireEvent.blur(progress());
    expect(saveProgress).toHaveBeenCalledExactlyOnceWith(ACTIVITY, 40);
  });

  it('writes nothing for a value that was not changed', async () => {
    const { saveDuration, saveProgress } = setup();
    await enter(duration(), (duration() as HTMLInputElement).value);
    fireEvent.blur(duration());
    fireEvent.blur(progress());
    expect(saveDuration).not.toHaveBeenCalled();
    expect(saveProgress).not.toHaveBeenCalled();
  });

  it.each(['101', '-1', '4.5', 'half', ''])(
    'refuses a progress of "%s" and keeps it',
    async (t) => {
      const { saveProgress } = setup();
      await enter(progress(), t);
      expect(screen.getByRole('alert')).toHaveTextContent('whole percentage from 0 to 100');
      expect(progress()).toHaveValue(t);
      expect(saveProgress).not.toHaveBeenCalled();
    },
  );

  it('keeps what was typed, and says why, when a save is refused', async () => {
    setup(
      {},
      { saveDuration: () => Promise.resolve({ ok: false, message: 'Someone else changed this.' }) },
    );
    await enter(duration(), '10d');
    expect(screen.getByRole('alert')).toHaveTextContent('Someone else changed this.');
    expect(duration()).toHaveValue('10d');
    expect(duration()).toHaveAttribute('aria-invalid', 'true');
  });

  it('says how the finish moved, only once the recalculation has settled', async () => {
    const { update } = setup();
    await enter(duration(), '10d');
    expect(screen.getByRole('status')).toHaveTextContent('Working out the dates…');
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
    update({ recalc: { settled: 1, failed: false }, projectFinish: '2026-04-17' });
    expect(screen.getByRole('status')).toHaveTextContent(
      /Plan now finishes .*17.*Apr.*, was .*10.*Apr/,
    );
  });

  it('says so when the finish did not move', async () => {
    const { update } = setup();
    await enter(duration(), '6d');
    update({ recalc: { settled: 1, failed: false } });
    expect(screen.getByRole('status')).toHaveTextContent('Saved. The plan’s finish has not moved.');
  });

  it('says so when the recalculation failed', async () => {
    const { update } = setup();
    await enter(duration(), '6d');
    update({ recalc: { settled: 0, failed: true } });
    expect(screen.getByRole('status')).toHaveTextContent('could not be worked out');
  });

  it('says only "Saved." to a reader whose edits do not recalculate', async () => {
    setup({ recalculates: false });
    await enter(progress(), '50');
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved\.$/);
  });

  it('offers Undo for a duration and keeps the keyboard in the card', async () => {
    const { props, update } = setup();
    await enter(duration(), '10d');
    update({ recalc: { settled: 1, failed: false }, projectFinish: '2026-04-17' });
    fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(props.onUndo).toHaveBeenCalledOnce();
    expect(duration()).toHaveFocus();
  });

  it('offers no Undo for progress, which has none', async () => {
    const { update } = setup();
    await enter(progress(), '50');
    update({ recalc: { settled: 1, failed: false } });
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });

  it('keeps a field the reader cannot use readable, with the reason, and starts in the other', () => {
    setup({}, { duration: SHUT });
    expect(duration()).toHaveAttribute('readonly');
    expect(duration()).toHaveAccessibleDescription('Start editing to change this.');
    expect(progress()).toHaveFocus();
  });

  it('closes on Escape and on Close, and opens the editor for the rest', () => {
    const { props } = setup();
    fireEvent.keyDown(duration(), { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(props.onClose).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole('button', { name: 'All details…' }));
    expect(props.onAllDetails).toHaveBeenCalledOnce();
  });

  it('is for work with a length', () => {
    const kinds = ['TASK', 'RESOURCE_DEPENDENT', 'START_MILESTONE', 'WBS_SUMMARY'] as const;
    expect(kinds.filter((type) => isQuickEditable({ ...ACTIVITY, type }))).toEqual([
      'TASK',
      'RESOURCE_DEPENDENT',
    ]);
  });
});
