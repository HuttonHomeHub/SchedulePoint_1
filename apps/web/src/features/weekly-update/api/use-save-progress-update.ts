import type { ActivitySummary } from '@repo/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';

import type { ProgressReport } from '../model/update-rows';

import type { ProgressState } from '@/features/undo-redo/commands';
import { apiFetch } from '@/lib/api/client';
import { activityKeys, planKeys, scheduleKeys } from '@/lib/query/hierarchy-keys';

export interface ProgressUpdateInput {
  reports: (ProgressReport | ({ id: string; version: number } & ProgressState))[];
  /** Move the data date in the same save. */
  move?: { dataDate: string; planVersion: number } | undefined;
}

/** Save a weekly update: every report and the data date together, or none of them. */
export function useSaveProgressUpdate(orgSlug: string, planId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ reports, move }: ProgressUpdateInput) =>
      apiFetch<ActivitySummary[]>(`/organizations/${orgSlug}/plans/${planId}/activities/progress`, {
        method: 'PATCH',
        body: JSON.stringify({ reports, ...move }),
      }),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: activityKeys.listByPlan(orgSlug, planId) }),
        queryClient.invalidateQueries({ queryKey: planKeys.detail(orgSlug, planId) }),
        queryClient.invalidateQueries({ queryKey: scheduleKeys.summary(orgSlug, planId) }),
      ]),
  });
}
