import type { PlanStanding, ProjectSummary } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as ReactRouter from '@tanstack/react-router';
import { render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { projectKeys } from '../api/use-projects';

import { ProjectsTable } from './ProjectsTable';

import type * as ApiClient from '@/lib/api/client';
import { openRowActions } from '@/test/row-actions';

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

const PROJECTS: ProjectSummary[] = [
  {
    id: 'p1',
    clientId: 'c1',
    name: 'Riverside',
    description: 'Phase 1',
    version: 1,
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  },
];

function renderTable(canWrite: boolean, data: ProjectSummary[] = PROJECTS) {
  const queryClient = new QueryClient();
  queryClient.setQueryData(projectKeys.listByClient('acme', 'c1'), data);
  return render(
    <QueryClientProvider client={queryClient}>
      <ProjectsTable orgSlug="acme" clientId="c1" canWrite={canWrite} />
    </QueryClientProvider>,
  );
}

describe('ProjectsTable', () => {
  it('renders each project as a link, with edit/delete actions for writers', () => {
    renderTable(true);
    expect(screen.getByRole('link', { name: 'Riverside' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit Riverside' })).toBeInTheDocument();
    expect(
      within(openRowActions('Riverside', 'Projects')).getByRole('menuitem', { name: 'Delete' }),
    ).toBeInTheDocument();
  });

  it('hides write actions for non-writers', () => {
    renderTable(false);
    expect(screen.queryByRole('button', { name: 'Edit Riverside' })).not.toBeInTheDocument();
  });

  it('shows an empty state when there are no projects', () => {
    renderTable(true, []);
    expect(screen.getByText(/No projects yet/)).toBeInTheDocument();
  });

  /**
   * **ADR-0146 D4 on the screen the milestone that decided it skipped.**
   *
   * Verified red against the shipped code: a `Description` column rendering `project.description
   * ?? '—'` passes the first case (the text is present) and fails the second and third — the
   * header exists, and a project with no description prints an em dash.
   */
  describe('a description is a line under the name, never a column', () => {
    it('renders the description under the name when there is one', () => {
      renderTable(true);
      expect(screen.getByText('Phase 1')).toBeInTheDocument();
    });

    it('offers no Description column header', () => {
      renderTable(true);
      expect(screen.queryByRole('columnheader', { name: 'Description' })).not.toBeInTheDocument();
    });

    it('renders NOTHING rather than an em dash when a project has no description', () => {
      renderTable(true, [{ ...PROJECTS[0]!, id: 'p2', name: 'Bare', description: null }]);
      expect(screen.getByRole('link', { name: 'Bare' })).toBeInTheDocument();
      expect(screen.queryByText('—')).not.toBeInTheDocument();
    });
  });

  describe('where each project’s plans stand', () => {
    const answer = (data: PlanStanding[], hasMore = false) =>
      apiFetchEnvelope.mockResolvedValue({ data, meta: { hasMore } });

    it('counts the plans, takes the latest finish, and says how many are later', async () => {
      answer([
        standing({}),
        standing({
          planId: 'pl2',
          projectFinish: '2028-01-05',
          baselineMovement: { kind: 'UNCHANGED', baselineFinish: '2028-01-05', baselineName: 'C' },
        }),
        standing({ planId: 'other', projectId: 'p9', projectFinish: '2031-01-01' }),
      ]);
      renderTable(false);
      const row = (await screen.findByText('05 Jan 2028')).closest('tr')!;
      expect(within(row).getByText('2')).toBeInTheDocument();
      expect(within(row).getByText('1 of 2 plans later')).toBeInTheDocument();
    });

    it('leaves the columns out when there are more plans than it was told about', async () => {
      answer([standing({})], true);
      renderTable(false);
      await waitFor(() =>
        expect(
          screen.queryByRole('columnheader', { name: 'Latest finish' }),
        ).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('link', { name: 'Riverside' })).toBeInTheDocument();
    });
  });
});
