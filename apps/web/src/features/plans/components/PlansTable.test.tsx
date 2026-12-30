import type { PlanStanding, PlanSummary } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as ReactRouter from '@tanstack/react-router';
import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { planKeys } from '../api/use-plans';

import { PlansTable } from './PlansTable';

import type * as ApiClient from '@/lib/api/client';

vi.mock('@tanstack/react-router', async (importOriginal) => ({
  ...(await importOriginal<typeof ReactRouter>()),
  Link: ({
    children,
    to,
    params: _params,
    ...props
  }: {
    children: React.ReactNode;
    to?: string;
    params?: unknown;
  }) => (
    <a href={typeof to === 'string' ? to : '/'} {...props}>
      {children}
    </a>
  ),
}));

const { apiFetchEnvelope } = vi.hoisted(() => ({ apiFetchEnvelope: vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<typeof ApiClient>()),
  apiFetchEnvelope,
}));

/** Where one plan stands, as `GET …/plan-standings` answers. */
function standing(over: Partial<PlanStanding>): PlanStanding {
  return {
    planId: 'pl1',
    planName: 'Baseline',
    projectId: 'p1',
    projectName: 'Riverside',
    clientName: 'Acme',
    status: 'ACTIVE',
    activityCount: 3,
    projectFinish: '2027-03-12',
    scheduleComputedAt: '2026-12-01T00:00:00Z',
    editedSinceCalculated: false,
    baselineMovement: {
      kind: 'MOVED',
      workingDays: 12,
      baselineFinish: '2027-02-24',
      baselineName: 'Contract',
    },
    flags: {},
    ...over,
  };
}

beforeEach(() => {
  // Unanswered unless a case says otherwise: the lists must read well while they wait.
  apiFetchEnvelope.mockReset().mockReturnValue(new Promise(() => undefined));
});

const PLANS: PlanSummary[] = [
  {
    id: 'pl1',
    projectId: 'p1',
    name: 'Baseline',
    description: null,
    status: 'ACTIVE',
    progressRecalcMode: 'RETAINED_LOGIC',
    useExpectedFinishDates: false,
    criticalPathDefinition: 'TOTAL_FLOAT',
    criticalFloatThresholdMinutes: 0,
    totalFloatMode: 'FINISH',
    makeOpenEndsCritical: false,
    ignoreExternalRelationships: false,
    swimlaneSource: 'NONE',
    swimlaneWbsLevel: null,
    swimlaneCodeTypeId: null,
    levelResources: false,
    levelWithinFloatOnly: false,
    eacMethod: 'CPI',
    currencyCode: null,
    plannedStart: '2026-05-01',
    calendarId: null,
    editedSinceCalculated: false,
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

function renderTable(canWrite: boolean, data: PlanSummary[] = PLANS) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(planKeys.listByProject('acme', 'p1'), data);
  return render(
    <QueryClientProvider client={queryClient}>
      <PlansTable orgSlug="acme" projectId="p1" canWrite={canWrite} />
    </QueryClientProvider>,
  );
}

describe('PlansTable', () => {
  it('renders a plan with status, a formatted data date, and writer actions', () => {
    renderTable(true);
    expect(screen.getByRole('link', { name: 'Baseline' })).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('01 May 2026')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Baseline' })).toBeInTheDocument();
  });

  it('hides write actions for non-writers', () => {
    renderTable(false);
    expect(screen.queryByRole('button', { name: 'Edit Baseline' })).not.toBeInTheDocument();
  });

  it('shows an empty data date as an em dash', () => {
    renderTable(true, [{ ...PLANS[0]!, plannedStart: null }]);
    expect(screen.getByText('—')).toBeInTheDocument();
  });

  it('shows an empty state when there are no plans', () => {
    renderTable(true, []);
    expect(screen.getByText(/No plans yet/)).toBeInTheDocument();
  });

  describe('where each plan stands', () => {
    const answer = (data: PlanStanding[]) =>
      apiFetchEnvelope.mockResolvedValue({ data, meta: { hasMore: false } });

    it('shows the finish and how it compares with the baseline', async () => {
      answer([standing({})]);
      renderTable(false);
      expect(await screen.findByText('12 Mar 2027')).toBeInTheDocument();
      expect(screen.getByText('12 working days later')).toBeInTheDocument();
      expect(apiFetchEnvelope).toHaveBeenCalledWith(
        '/organizations/acme/plan-standings?projectId=p1',
      );
    });

    it('says when a plan was edited after its figures were worked out', async () => {
      answer([
        standing({
          editedSinceCalculated: true,
          baselineMovement: { kind: 'NOT_ASSESSABLE', reason: 'NO_BASELINE' },
        }),
      ]);
      renderTable(false);
      expect(await screen.findByText('No baseline, edited since')).toBeInTheDocument();
    });

    it('lists the plans at once, before the figures arrive', () => {
      renderTable(false);
      expect(screen.getByRole('link', { name: 'Baseline' })).toBeInTheDocument();
      expect(screen.getByRole('columnheader', { name: 'Finish' })).toBeInTheDocument();
    });

    it('leaves the two columns out when the figures cannot be read', async () => {
      apiFetchEnvelope.mockRejectedValue(new Error('no'));
      renderTable(false);
      await waitFor(() =>
        expect(screen.queryByRole('columnheader', { name: 'Finish' })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('link', { name: 'Baseline' })).toBeInTheDocument();
    });
  });
});
