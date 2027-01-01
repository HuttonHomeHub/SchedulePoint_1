import type { ActivitySummary, PlanSummary } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { reportedMessage, useProgressFollow } from './use-progress-follow';

import { apiFetch } from '@/lib/api/client';
import { activityKeys } from '@/lib/query/hierarchy-keys';
import { anActivity } from '@/test/activity-fixture';

vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiFetch: vi.fn(),
}));

const before = anActivity({ id: 'a', name: 'Roof', percentComplete: 0 });
const after = anActivity({ id: 'a', name: 'Roof', percentComplete: 40 });
const key = activityKeys.listByPlan('acme', 'pl1');

function setup(canRecalc: boolean) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const spies = { notify: vi.fn(), record: vi.fn(), announce: vi.fn() };
  const view = renderHook(
    (props: { at: string | null; own: number; running?: boolean }) =>
      useProgressFollow({
        orgSlug: 'acme',
        planId: 'pl1',
        plan: { scheduleComputedAt: props.at } as PlanSummary,
        canRecalc,
        ownRecalculations: props.own,
        recalculating: props.running ?? false,
        ...spies,
      }),
    {
      initialProps: { at: '1', own: 0 } as { at: string | null; own: number; running?: boolean },
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  return { ...spies, ...view, client };
}

describe('reportedMessage', () => {
  it('names one activity, counts several, and ignores dates that only moved', () => {
    expect(reportedMessage([before], [after])).toContain('“Roof”');
    const two = [before, anActivity({ id: 'b', percentComplete: 0 })];
    expect(reportedMessage(two, [after, { ...two[1]!, percentComplete: 5 }])).toContain(
      '2 activities',
    );
    expect(reportedMessage([before], [{ ...before, earlyStart: '2030-01-01' }])).toBeNull();
  });
});

describe('useProgressFollow', () => {
  beforeEach(() => vi.mocked(apiFetch).mockReset().mockResolvedValue({}));

  it('recalculates and records for the holder of the edit control', () => {
    const { result, notify, record } = setup(true);
    act(() => result.current.onProgressSaved(before, after));
    expect(notify).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(before, after);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('asks the server to recalculate for anyone else, and records nothing', async () => {
    const { result, notify, record } = setup(false);
    act(() => result.current.onProgressSaved(before, after));
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    expect(vi.mocked(apiFetch).mock.calls[0]?.[0]).toMatch(/recalculate-after-progress$/);
    expect(notify).not.toHaveBeenCalled();
    expect(record).not.toHaveBeenCalled();
  });

  it('says so when somebody else’s report moved the dates, and can be dismissed', async () => {
    const { result, rerender, client, announce } = setup(true);
    client.setQueryData<ActivitySummary[]>(key, [before]);
    vi.spyOn(client, 'invalidateQueries').mockImplementation(() => {
      client.setQueryData<ActivitySummary[]>(key, [after]);
      return Promise.resolve();
    });
    rerender({ at: '2', own: 0 });
    await waitFor(() => expect(result.current.notice).toContain('“Roof”'));
    expect(announce).toHaveBeenCalledWith(result.current.notice);
    act(() => result.current.dismissNotice());
    expect(result.current.notice).toBeNull();
  });

  it('says nothing about this tab’s own recalculation', async () => {
    const { result, rerender, client } = setup(true);
    client.setQueryData<ActivitySummary[]>(key, [before]);
    const invalidate = vi.spyOn(client, 'invalidateQueries');
    // Its new time is read while it is still running, and the count follows.
    rerender({ at: '2', own: 0, running: true });
    rerender({ at: '2', own: 1 });
    await Promise.resolve();
    expect(invalidate).not.toHaveBeenCalled();
    expect(result.current.notice).toBeNull();
  });
});
