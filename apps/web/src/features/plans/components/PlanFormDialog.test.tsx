import type { PlanSummary } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useLayoutEffect } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultPlanStart } from '../schemas/plan-schemas';

import { PlanFormDialog } from './PlanFormDialog';

import { apiFetch } from '@/lib/api/client';

vi.mock('@/lib/api/client', () => ({ apiFetch: vi.fn() }));

const PLAN: PlanSummary = {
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
  version: 4,
  createdAt: '2026-01-01T00:00:00Z',
  updatedAt: '2026-01-01T00:00:00Z',
};

function renderDialog(props: Partial<React.ComponentProps<typeof PlanFormDialog>> = {}) {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <PlanFormDialog orgSlug="acme" projectId="p1" open onClose={vi.fn()} {...props} />
    </QueryClientProvider>,
  );
}

describe('PlanFormDialog', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset().mockResolvedValue(PLAN);
  });

  it('creates a plan with the chosen status and start date', async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kickoff' } });
    fireEvent.change(screen.getByLabelText('Status'), { target: { value: 'ACTIVE' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-06-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create plan' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    const [path, init] = vi.mocked(apiFetch).mock.calls[0]!;
    expect(path).toBe('/organizations/acme/projects/p1/plans');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(init?.body as string)).toMatchObject({
      name: 'Kickoff',
      status: 'ACTIVE',
      plannedStart: '2026-06-15',
    });
  });

  it('offers a start date, so a name is enough to create a plan', async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kickoff' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create plan' }));

    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    const [, init] = vi.mocked(apiFetch).mock.calls[0]!;
    expect(JSON.parse(init?.body as string)).toMatchObject({ plannedStart: defaultPlanStart() });
  });

  it('rejects an empty start date with a friendly message and does not submit', async () => {
    renderDialog();
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kickoff' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create plan' }));

    await waitFor(() =>
      expect(screen.getAllByText('A date is required.').length).toBeGreaterThan(0),
    );
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('names the date for what it is: "Start date" for a new plan, "Data date" when editing', () => {
    const { unmount } = renderDialog();
    expect(screen.getByLabelText('Start date')).toHaveAccessibleDescription(
      'Required. This is also the plan’s data date.',
    );
    expect(screen.getByLabelText('Start date')).toBeRequired();
    expect(screen.queryByLabelText('Data date')).not.toBeInTheDocument();
    unmount();

    renderDialog({ plan: PLAN });
    expect(screen.getByLabelText('Data date')).toHaveAccessibleDescription(
      'Activities are scheduled from this date. Progress can be reported up to it.',
    );
    expect(screen.queryByLabelText('Start date')).not.toBeInTheDocument();
  });

  it('seeds status/date in edit mode and PATCHes with the row version', async () => {
    renderDialog({ plan: PLAN });
    expect(screen.getByLabelText('Status')).toHaveValue('ACTIVE');
    expect(screen.getByLabelText('Data date')).toHaveValue('2026-05-01');

    fireEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(apiFetch).toHaveBeenCalled());
    const [path, init] = vi.mocked(apiFetch).mock.calls[0]!;
    expect(path).toBe('/organizations/acme/plans/pl1');
    expect(init?.method).toBe('PATCH');
    expect(JSON.parse(init?.body as string)).toMatchObject({ version: 4, status: 'ACTIVE' });
  });

  // See the client dialog's twin of this test for why the probe is a layout effect (#420).
  it('is born holding the edited plan’s values, not seeded by a later effect', () => {
    const born: string[] = [];
    function Probe(): null {
      useLayoutEffect(() => {
        const name = document.querySelector<HTMLInputElement>('input[name="name"]');
        const start = document.querySelector<HTMLInputElement>('input[name="plannedStart"]');
        if (name && start) born.push(name.value, start.value);
      }, []);
      return null;
    }
    render(
      <QueryClientProvider client={new QueryClient()}>
        <PlanFormDialog orgSlug="acme" projectId="p1" open onClose={vi.fn()} plan={PLAN} />
        <Probe />
      </QueryClientProvider>,
    );

    expect(born).toEqual(['Baseline', '2026-05-01']);
  });

  it('starts clean when reopened after a failed save', async () => {
    vi.mocked(apiFetch).mockReset().mockRejectedValue(new Error('Name already taken'));
    const queryClient = new QueryClient();
    const tree = (open: boolean) => (
      <QueryClientProvider client={queryClient}>
        <PlanFormDialog orgSlug="acme" projectId="p1" open={open} onClose={vi.fn()} />
      </QueryClientProvider>
    );
    const view = render(tree(true));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Kickoff' } });
    fireEvent.change(screen.getByLabelText('Start date'), { target: { value: '2026-06-15' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create plan' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Name already taken');

    view.rerender(tree(false));
    view.rerender(tree(true));

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Name')).toHaveValue('');
    expect(screen.getByLabelText('Start date')).toHaveValue(defaultPlanStart());
  });
});

describe('PlanFormDialog: moving the data date', () => {
  it('says when it would fall before work already reported, and still saves', () => {
    renderDialog({ plan: PLAN, reported: ['2026-04-02', '2026-04-20'] });
    expect(screen.queryByText(/has work reported/)).not.toBeInTheDocument();
    fireEvent.input(screen.getByLabelText('Data date'), { target: { value: '2026-04-10' } });
    expect(screen.getByText(/1 activity has work reported/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });
});
