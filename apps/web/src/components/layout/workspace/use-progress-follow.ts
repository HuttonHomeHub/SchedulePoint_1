import type { ActivitySummary, PlanSummary } from '@repo/types';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';

import {
  invalidateCalculated,
  useRecalculateAfterProgress,
} from '@/features/schedule/api/use-schedule';
import { progressChanged } from '@/features/undo-redo/commands';
import { activityKeys, planKeys } from '@/lib/query/hierarchy-keys';

/** How often an open plan asks whether its dates were calculated by somebody else. */
export const PROGRESS_POLL_MS = 20_000;

/** The sentence for reports that arrived from other people, or null when none did. */
export function reportedMessage(
  before: readonly ActivitySummary[],
  after: readonly ActivitySummary[],
): string | null {
  const was = new Map(before.map((a) => [a.id, a] as const));
  const changed = after.filter((a) => {
    const old = was.get(a.id);
    return old !== undefined && a.type !== 'WBS_SUMMARY' && progressChanged(old, a);
  });
  if (changed.length === 0) return null;
  return changed.length === 1
    ? `Progress was reported on “${changed[0]!.name}”. The dates are up to date.`
    : `Progress was reported on ${String(changed.length)} activities. The dates are up to date.`;
}

/**
 * What follows a progress report, in this tab and in everybody else's.
 *
 * - **This person's report** brings the dates up to date. Somebody holding the edit control has the
 *   plan's own recalculation; anyone else who may report uses the route that asks for no control.
 * - **Somebody else's report** is noticed by the time the plan was last calculated, which the plan row
 *   carries. Until this existed a Planner saw a Contributor's report only by opening the plan again.
 */
export function useProgressFollow(params: {
  orgSlug: string;
  planId: string;
  plan: PlanSummary | undefined;
  /** Holds the edit control, so the plan's own recalculation and undo history are theirs. */
  canRecalc: boolean;
  /** Counts this tab's own finished recalculations. */
  ownRecalculations: number;
  /** This tab's own recalculation is running, its reload included. */
  recalculating: boolean;
  notify: () => void;
  record: (before: ActivitySummary, after: ActivitySummary) => void;
  announce: (message: string) => void;
}): {
  onProgressSaved: (before: ActivitySummary, after: ActivitySummary) => void;
  /** Bring the dates up to date after this person's own save, however it was made. */
  followOwnSave: (record: () => void) => void;
  notice: string | null;
  dismissNotice: () => void;
} {
  const {
    orgSlug,
    planId,
    plan,
    canRecalc,
    ownRecalculations,
    recalculating,
    notify,
    record,
    announce,
  } = params;
  const queryClient = useQueryClient();
  const { mutate: recalculate } = useRecalculateAfterProgress(orgSlug, planId);
  const [notice, setNotice] = useState<string | null>(null);
  const ownReport = useRef(false);

  // Only the plan's own row is asked for, and only while somebody is looking at it.
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      void queryClient.invalidateQueries({ queryKey: planKeys.detail(orgSlug, planId) });
    }, PROGRESS_POLL_MS);
    return () => clearInterval(timer);
  }, [queryClient, orgSlug, planId]);

  const followOwnSave = useCallback(
    (recordStep: () => void): void => {
      if (canRecalc) {
        recordStep();
        notify();
        return;
      }
      ownReport.current = true;
      recalculate(undefined, {
        onError: () => {
          ownReport.current = false;
          announce('Progress is saved. The dates could not be updated; a Planner can recalculate.');
        },
      });
    },
    [canRecalc, notify, recalculate, announce],
  );
  const onProgressSaved = useCallback(
    (before: ActivitySummary, after: ActivitySummary): void =>
      followOwnSave(() => {
        if (progressChanged(before, after)) record(before, after);
      }),
    [followOwnSave, record],
  );

  const seen = useRef<{ at: string | null; own: number } | null>(null);
  const calculatedAt = plan?.scheduleComputedAt;
  useEffect(() => {
    if (calculatedAt === undefined) return;
    const last = seen.current;
    seen.current = { at: calculatedAt, own: ownRecalculations };
    if (last === null || last.at === calculatedAt) return;
    // The plan's new time arrives in the reload its own recalculation awaits, before that counts as
    // finished: reading only the count took every edit for somebody else's and reloaded the plan twice.
    if (recalculating || last.own !== ownRecalculations || ownReport.current) {
      ownReport.current = false;
      return;
    }
    const key = activityKeys.listByPlan(orgSlug, planId);
    const before = queryClient.getQueryData<ActivitySummary[]>(key) ?? [];
    void invalidateCalculated(queryClient, orgSlug, planId).then(() => {
      const after = queryClient.getQueryData<ActivitySummary[]>(key) ?? [];
      const message = reportedMessage(before, after);
      if (message === null) return;
      setNotice(message);
      announce(message);
    });
  }, [calculatedAt, ownRecalculations, recalculating, orgSlug, planId, queryClient, announce]);

  return {
    onProgressSaved,
    followOwnSave,
    notice,
    dismissNotice: useCallback(() => setNotice(null), []),
  };
}
