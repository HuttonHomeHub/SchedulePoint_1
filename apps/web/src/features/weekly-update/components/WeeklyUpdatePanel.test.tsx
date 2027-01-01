import type { PlanSummary } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { useUpdateDrafts } from '../model/use-update-drafts';

import { WeeklyUpdatePanel } from './WeeklyUpdatePanel';

import { ApiFetchError, apiFetch } from '@/lib/api/client';
import { anActivity } from '@/test/activity-fixture';

vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => vi.fn() }));
vi.mock('@/lib/api/client', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiFetch: vi.fn(),
}));

const roof = anActivity({
  id: 'a',
  name: 'Roof',
  type: 'TASK',
  status: 'IN_PROGRESS',
  percentComplete: 10,
  actualStart: '2026-12-07',
  actualFinish: null,
  visualEffectiveStart: '2026-12-07',
  visualEffectiveFinish: '2026-12-30',
});
const walls = anActivity({
  id: 'b',
  name: 'Walls',
  type: 'TASK',
  status: 'NOT_STARTED',
  percentComplete: 0,
  actualStart: null,
  actualFinish: null,
  visualEffectiveStart: '2026-12-17',
  visualEffectiveFinish: '2026-12-30',
});
const plan = { id: 'pl1', plannedStart: '2026-12-14', version: 3 } as PlanSummary;

function Host({ planner, onSaved }: { planner: boolean; onSaved: () => void }) {
  const held = useUpdateDrafts();
  return (
    <WeeklyUpdatePanel
      orgSlug="acme"
      plan={plan}
      activities={[roof, walls]}
      loading={false}
      held={held}
      canMoveDataDate={planner}
      hoursPerDayFor={() => 8}
      isWorking={() => true}
      onSaved={onSaved}
    />
  );
}
function open(planner = true) {
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Host planner={planner} onSaved={onSaved} />
    </QueryClientProvider>,
  );
  return onSaved;
}
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
const save = () => screen.getByRole('button', { name: 'Save update' });

describe('WeeklyUpdatePanel', () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset().mockResolvedValue([roof]);
  });

  it('saves every changed row and the data date in one request', async () => {
    const onSaved = open();
    expect(screen.queryByLabelText('Percent done, Walls')).not.toBeInTheDocument();
    type('Progress up to', '2026-12-21');
    type('Percent done, Walls', '20');
    type('Percent done, Roof', '50');
    expect(screen.getByLabelText('Started, Walls')).toHaveValue('2026-12-17');
    fireEvent.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(apiFetch).toHaveBeenCalledOnce();
    const body = JSON.parse(vi.mocked(apiFetch).mock.calls[0]?.[1]?.body as string) as object;
    expect(body).toMatchObject({
      dataDate: '2026-12-21',
      planVersion: 3,
      reports: [
        { id: 'a', percentComplete: 50 },
        { id: 'b', percentComplete: 20, actualStart: '2026-12-17' },
      ],
    });
    expect(screen.getByText('Nothing changed yet.')).toBeInTheDocument();
  });

  it('reports up to the plan’s own date for a Contributor, and never sends one', async () => {
    const onSaved = open(false);
    expect(screen.queryByLabelText('Progress up to')).not.toBeInTheDocument();
    expect(screen.getByText(/A Planner can move this date/)).toBeInTheDocument();
    type('Percent done, Roof', '50');
    fireEvent.click(save());
    await waitFor(() => expect(onSaved).toHaveBeenCalledOnce());
    expect(vi.mocked(apiFetch).mock.calls[0]?.[1]?.body).not.toContain('dataDate');
  });

  it('puts a mistake under its row and sends nothing', () => {
    open();
    type('Percent done, Roof', '150');
    expect(screen.getByLabelText('Percent done, Roof')).toHaveAccessibleDescription(
      /whole percentage/,
    );
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(save());
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('keeps what was typed when somebody else got there first', async () => {
    vi.mocked(apiFetch).mockRejectedValue(
      new ApiFetchError(409, { code: 'CONFLICT', message: 'x' }),
    );
    const onSaved = open();
    type('Percent done, Roof', '50');
    fireEvent.click(save());
    expect(await screen.findByText(/Nothing was saved, and what you typed/)).toBeInTheDocument();
    expect(screen.getByLabelText('Percent done, Roof')).toHaveValue('50');
    expect(onSaved).not.toHaveBeenCalled();
  });

  it('fills a row in as planned, and puts it back', () => {
    open();
    fireEvent.click(screen.getByRole('button', { name: 'As planned, Roof' }));
    expect(screen.getByLabelText('Percent done, Roof')).not.toHaveValue('10');
    fireEvent.click(screen.getByRole('button', { name: 'Undo changes to Roof' }));
    expect(screen.getByLabelText('Percent done, Roof')).toHaveValue('10');
  });
});
