import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { ActivityFormValues } from '../schemas/activity-schemas';

import { useCreateActivity, useDeleteActivity, useUpdateActivity } from './use-activities';

import { apiFetch } from '@/lib/api/client';
import { activityHistoryKeys, activityKeys, baselineKeys } from '@/lib/query/hierarchy-keys';

vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, apiFetch: vi.fn() };
});

function wrapper(queryClient: QueryClient) {
  const Wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  return Wrapper;
}

/** A minimal valid-enough activity form for the mutation body builders (apiFetch is mocked). */
const FORM = { name: 'Excavate', type: 'TASK', durationDays: 3 } as unknown as ActivityFormValues;

describe('use-activities invalidation shapes (#24e)', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset().mockResolvedValue({});
  });

  it('useUpdateActivity invalidates the list + that activity’s detail', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useUpdateActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    await result.current.mutateAsync({ activityId: 'a1', version: 1, ...FORM });

    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        JSON.stringify(activityKeys.listByPlan('acme', 'p1')),
        JSON.stringify(activityKeys.detail('acme', 'a1')),
      ]),
    );
  });

  it('puts the saved row in the list and does not read a loaded list again', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const listKey = activityKeys.listByPlan('acme', 'p1');
    qc.setQueryData(listKey, [
      { id: 'a1', version: 1, codes: [{ codeTypeId: 't', codeValueId: 'v' }] },
      { id: 'a2', version: 4 },
    ]);
    vi.mocked(apiFetch).mockResolvedValue({ id: 'a1', version: 2 });
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useUpdateActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    await result.current.mutateAsync({ activityId: 'a1', version: 1, ...FORM });

    // The next edit of a1 sends version 2 at once, with no reload of a large plan to wait for.
    expect(qc.getQueryData(listKey)).toEqual([
      // The codes stay: no save answers with them (docs/API.md).
      { id: 'a1', version: 2, codes: [{ codeTypeId: 't', codeValueId: 'v' }] },
      { id: 'a2', version: 4 },
    ]);
    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).not.toContain(JSON.stringify(listKey));
  });

  it('reads the list again when the save was refused', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const listKey = activityKeys.listByPlan('acme', 'p1');
    qc.setQueryData(listKey, [{ id: 'a1', version: 1 }]);
    vi.mocked(apiFetch).mockRejectedValueOnce(new Error('stale'));
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useUpdateActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    const refusal = await result.current
      .mutateAsync({ activityId: 'a1', version: 1, ...FORM })
      .catch((error: unknown) => error);
    expect(refusal).toBeInstanceOf(Error);

    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).toContain(JSON.stringify(listKey));
  });

  it('useUpdateActivity also invalidates that activity’s history (ADR-0174)', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useUpdateActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    await result.current.mutateAsync({ activityId: 'a1', version: 1, ...FORM });

    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).toContain(JSON.stringify(activityHistoryKeys.byActivity('acme', 'a1')));
  });

  it('useCreateActivity invalidates the list + baseline variance', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useCreateActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    await result.current.mutateAsync(FORM);

    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        JSON.stringify(activityKeys.listByPlan('acme', 'p1')),
        JSON.stringify(baselineKeys.variance('acme', 'p1')),
      ]),
    );
  });

  it('useDeleteActivity invalidates the list + baseline variance', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(qc, 'invalidateQueries').mockResolvedValue();
    const { result } = renderHook(() => useDeleteActivity('acme', 'p1'), { wrapper: wrapper(qc) });

    await result.current.mutateAsync('a1');

    const keys = invalidate.mock.calls.map(([arg]) => JSON.stringify(arg?.queryKey));
    expect(keys).toEqual(
      expect.arrayContaining([
        JSON.stringify(activityKeys.listByPlan('acme', 'p1')),
        JSON.stringify(baselineKeys.variance('acme', 'p1')),
      ]),
    );
  });
});
