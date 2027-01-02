import type { ActivitySummary } from '@repo/types';
import { act, fireEvent, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useGanttAuthoring } from './use-gantt-authoring';

const row = (id: string, over: Partial<ActivitySummary> = {}): ActivitySummary =>
  ({ id, name: id, type: 'TASK', parentId: 'stage', ...over }) as ActivitySummary;
const PLAN = [row('a'), row('b'), row('stage', { type: 'WBS_SUMMARY', parentId: null })];

function setup(over: Partial<Parameters<typeof useGanttAuthoring>[0]> = {}) {
  const spies = {
    addRow: vi.fn(() => Promise.resolve(row('new', { name: 'New activity' }))),
    beginName: vi.fn(),
    onAdded: vi.fn(),
    link: vi.fn(() => Promise.resolve({ applied: true, conflict: null as string | null })),
    stopLinking: vi.fn(),
    announce: vi.fn(),
  };
  const initialProps: Parameters<typeof useGanttAuthoring>[0] = {
    activities: PLAN,
    sortKey: 'wbs:asc',
    linkArmed: false,
    linkType: 'FS',
    ...spies,
    ...over,
  };
  return {
    ...renderHook((props) => useGanttAuthoring(props), { initialProps }),
    ...spies,
    initialProps,
  };
}

describe('adding a row', () => {
  it('files it with the row it was added from, keeps it below, and opens its name once it is there', async () => {
    const { result, rerender, addRow, beginName, onAdded, initialProps } = setup();
    await act(async () => {
      result.current.add('TASK', PLAN[0]);
      await Promise.resolve();
    });
    expect(addRow).toHaveBeenCalledWith({ type: 'TASK', parentId: 'stage', name: 'New activity' });
    expect(onAdded).toHaveBeenCalled();
    expect(result.current.addedBelow).toEqual(new Map([['new', 'a']]));
    expect(beginName).not.toHaveBeenCalled();

    const arrived = [...PLAN, row('new')];
    rerender({ ...initialProps, activities: arrived });
    expect(beginName).toHaveBeenCalledWith({ activityId: 'new', key: 'name' }, 'New activity');
    rerender({ ...initialProps, activities: [...arrived] });
    expect(beginName).toHaveBeenCalledTimes(1);

    // A new sort says where every row goes, the added one included.
    rerender({ ...initialProps, activities: arrived, sortKey: 'name:asc' });
    expect(result.current.addedBelow.size).toBe(0);
  });

  it('goes inside a stage, and at the top level with nothing selected', async () => {
    const { result, addRow } = setup();
    await act(async () => {
      result.current.add('FINISH_MILESTONE', PLAN[2]);
      await Promise.resolve();
    });
    expect(addRow).toHaveBeenLastCalledWith({
      type: 'FINISH_MILESTONE',
      parentId: 'stage',
      name: 'New milestone',
    });
    await act(async () => {
      result.current.add('TASK', undefined);
      await Promise.resolve();
    });
    expect(addRow).toHaveBeenLastCalledWith(expect.objectContaining({ parentId: null }));
  });

  it('says so when it cannot be added', async () => {
    const { result, announce } = setup({
      addRow: () => Promise.reject(new Error('Someone else is editing this plan.')),
    });
    await act(async () => {
      result.current.add('TASK', undefined);
      await Promise.resolve();
    });
    expect(announce).toHaveBeenCalledWith(
      'The activity could not be added. Someone else is editing this plan.',
    );
  });
});

describe('linking two rows', () => {
  it('joins the first pressed to the second, and waits for another pair', async () => {
    const { result, link, announce } = setup({ linkArmed: true });
    expect(result.current.linkNote?.text).toBe('Click the activity that comes first.');
    act(() => result.current.linking!.onPick(PLAN[0]!));
    expect(result.current.linkNote?.text).toBe('“a” comes first. Click the one that follows.');
    await act(async () => {
      result.current.linking!.onPick(PLAN[1]!);
      await Promise.resolve();
    });
    expect(link).toHaveBeenCalledWith({ predecessorId: 'a', successorId: 'b', type: 'FS' });
    expect(announce).toHaveBeenLastCalledWith('a linked to b.');
    expect(result.current.linking!.pickedId).toBeNull();
  });

  it('puts the first down when it is pressed again', () => {
    const { result, link } = setup({ linkArmed: true });
    act(() => result.current.linking!.onPick(PLAN[0]!));
    act(() => result.current.linking!.onPick(PLAN[0]!));
    expect(result.current.linking!.pickedId).toBeNull();
    expect(link).not.toHaveBeenCalled();
  });

  it('shows why a link was refused', async () => {
    const { result } = setup({
      linkArmed: true,
      link: () => Promise.resolve({ applied: false, conflict: 'That would make a loop.' }),
    });
    act(() => result.current.linking!.onPick(PLAN[0]!));
    await act(async () => {
      result.current.linking!.onPick(PLAN[1]!);
      await Promise.resolve();
    });
    expect(result.current.linkNote).toEqual({ text: 'That would make a loop.', refused: true });
  });

  it('steps back with Escape: first the picked row, then the tool', () => {
    const { result, stopLinking } = setup({ linkArmed: true });
    act(() => result.current.linking!.onPick(PLAN[0]!));
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(result.current.linking!.pickedId).toBeNull();
    expect(stopLinking).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(stopLinking).toHaveBeenCalledTimes(1);
  });
});
