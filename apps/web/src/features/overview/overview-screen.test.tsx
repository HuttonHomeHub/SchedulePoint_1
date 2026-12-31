import type { OrganisationOverview, OrganizationRole } from '@repo/types';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type * as ReactRouter from '@tanstack/react-router';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { rememberPlan } from './model/recent-plans';
import { OverviewScreen } from './OverviewScreen';

import { AnnouncerProvider } from '@/components/ui/announcer';
import { apiFetch } from '@/lib/api/client';

/**
 * The overview screen's states, and the two things that are easy to get wrong here.
 *
 * **The role matrix is asserted by ABSENCE, not by hiding.** "Needs your attention" is not rendered
 * at all for a Viewer or a Contributor — spec §2 US-2 says no heading, no empty box, no shaded
 * placeholder — so every one of those assertions queries for the heading and expects `null`. A test
 * that only checked the items would pass against an empty frame, which is the defect the rule
 * exists to prevent.
 *
 * **An absent count and a zero count are different facts and are tested separately.** The endpoint
 * omits the two invitation counts for a reader who may not see them and sends `0` for one who may
 * see it and has none. A component testing `!count` collapses those, and both look identical on
 * screen — so the retention-off case asserts the item is absent while a real zero also renders
 * nothing, and the distinction lives in what the payload carries.
 */
vi.mock('@/lib/api/client', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return { ...actual, apiFetch: vi.fn() };
});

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

const ORG_SLUG = 'acme';

function overview(over: Partial<OrganisationOverview> = {}): OrganisationOverview {
  return {
    organisationName: 'Acme Construction',
    isNewOrganisation: false,
    hasPlans: true,
    recentlyChanged: [],
    recentPlans: [],
    attention: { heldLocks: [] },
    ...over,
  };
}

function plan(over: Partial<OrganisationOverview['recentlyChanged'][number]> = {}) {
  return {
    planId: 'p1',
    planName: 'Northgate — Phase 1',
    projectId: 'pr1',
    projectName: 'Northgate',
    clientName: 'Bellway',
    status: 'ACTIVE' as const,
    changedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
    // The default is a calculated, current plan, so the freshness line renders NOTHING unless a
    // case asks for it — silence is the healthy state, and a fixture that is stale by default
    // would make every unrelated assertion read past a line about staleness.
    scheduleComputedAt: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    editedSinceCalculated: false,
    changedBy: { kind: 'MEMBER' as const, name: 'Sarah Okonkwo' },
    ...over,
  };
}

/**
 * Renders the screen with the org list resolved to `role` and the overview resolved to `payload`
 * (or left pending / rejected). One mock serves both endpoints because `useOrgRole` reads the
 * already-loaded organisations query rather than issuing one of its own.
 */
function renderScreen({
  role = 'PLANNER',
  payload,
  pending = false,
  fail = false,
}: {
  role?: OrganizationRole;
  payload?: OrganisationOverview;
  pending?: boolean;
  fail?: boolean;
} = {}): void {
  vi.mocked(apiFetch).mockImplementation((path: string) => {
    // The screen reads the session for the user id that keys the recent-plans store, so this mock
    // has to answer `/me` too. Without it that query never settles and every assertion times out
    // — which is exactly what happened when "Jump back in" landed, and is why this is a comment
    // rather than one more line in a list.
    if (path === '/me') {
      return Promise.resolve({
        user: { id: 'u1', name: 'Ada', email: 'ada@example.com' },
        memberships: [],
      });
    }
    if (path === '/organizations') {
      return Promise.resolve([{ id: 'o1', name: 'Acme Construction', slug: ORG_SLUG, role }]);
    }
    if (pending) return new Promise(() => {});
    if (fail) return Promise.reject(new Error('boom'));
    return Promise.resolve(payload ?? overview());
  });
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AnnouncerProvider>
        <OverviewScreen orgSlug={ORG_SLUG} />
      </AnnouncerProvider>
    </QueryClientProvider>,
  );
}

afterEach(() => {
  vi.resetAllMocks();
});

describe('OverviewScreen — frame', () => {
  it('renders the organisation name as the only h1, and adds no landmark', async () => {
    renderScreen({ payload: overview({ recentlyChanged: [plan()] }) });

    await screen.findByRole('heading', { level: 1, name: 'Acme Construction' });
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    // The app shell owns the single <main>; a second one here would give every authenticated
    // screen two landmarks with nothing to tell a reader which held the content.
    expect(screen.queryByRole('main')).toBeNull();
  });

  it('shows the sections as h2, below the page heading', async () => {
    renderScreen({ payload: overview({ recentlyChanged: [plan()] }) });

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Recently changed' }),
    ).toBeVisible();
  });
});

describe('OverviewScreen — the heading description', () => {
  it('promises what is waiting on you only to a reader who can have anything waiting', async () => {
    // The fixed sentence was false for a Viewer and a Contributor, who never see "Needs your
    // attention" at all. A description is announced with the heading, so it is the first thing a
    // screen-reader user hears about the screen — and it was describing a different one.
    renderScreen({ role: 'PLANNER', payload: overview({ recentlyChanged: [plan()] }) });
    expect(
      await screen.findByText('What has been happening, and what is waiting on you.'),
    ).toBeVisible();
  });

  it('says only what a Viewer can actually see', async () => {
    renderScreen({ role: 'VIEWER', payload: overview({ recentlyChanged: [plan()] }) });
    expect(await screen.findByText('What your organisation has been working on.')).toBeVisible();
    expect(screen.queryByText(/waiting on you/)).toBeNull();
  });
});

describe('OverviewScreen — states', () => {
  it('shows skeletons while loading, and no rows', () => {
    renderScreen({ pending: true });

    expect(document.querySelector('[data-loading-shape]')).not.toBeNull();
    expect(screen.queryByRole('link', { name: /Northgate/ })).toBeNull();
  });

  it('offers one Try again when the request fails, keeping the heading', async () => {
    renderScreen({ fail: true });

    expect(await screen.findByRole('button', { name: 'Try again' })).toBeVisible();
    expect(screen.getAllByRole('button', { name: 'Try again' })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    // A failed page is not a page that pretends the attention section is empty.
    expect(screen.queryByRole('heading', { name: 'Needs your attention' })).toBeNull();
  });

  it('renders a plan with its project, client, actor and an exact instant', async () => {
    const changedAt = '2026-08-19T09:00:00.000Z';
    renderScreen({ payload: overview({ recentlyChanged: [plan({ changedAt })] }) });

    expect(await screen.findByRole('link', { name: 'Northgate — Phase 1' })).toBeVisible();
    expect(screen.getByText(/Northgate · Bellway/)).toBeVisible();
    expect(screen.getByText('Sarah Okonkwo')).toBeVisible();
    expect(document.querySelector('time')).toHaveAttribute('datetime', changedAt);
  });

  it('names a draft, and says nothing about an active plan', async () => {
    renderScreen({
      payload: overview({
        recentlyChanged: [plan({ status: 'DRAFT' }), plan({ planId: 'p2', planName: 'Live' })],
      }),
    });

    expect(await screen.findByText('Draft')).toBeVisible();
    expect(screen.queryByText('Active')).toBeNull();
  });
});

describe('OverviewScreen — who changed it', () => {
  it('names a member', async () => {
    renderScreen({ payload: overview({ recentlyChanged: [plan()] }) });
    expect(await screen.findByText('Sarah Okonkwo')).toBeVisible();
  });

  it('does not disclose the name of somebody who has left', async () => {
    renderScreen({
      payload: overview({ recentlyChanged: [plan({ changedBy: { kind: 'FORMER_MEMBER' } })] }),
    });
    expect(await screen.findByText('A former member')).toBeVisible();
  });

  it('says Unknown rather than dropping an unattributed row', async () => {
    renderScreen({
      payload: overview({ recentlyChanged: [plan({ changedBy: { kind: 'UNKNOWN' } })] }),
    });
    expect(await screen.findByText('Unknown')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Northgate — Phase 1' })).toBeVisible();
  });
});

describe('OverviewScreen — the two empties are different facts', () => {
  it('says the list is empty when the organisation has plans but none listed', async () => {
    renderScreen({ payload: overview({ hasPlans: true, recentlyChanged: [] }) });

    expect(await screen.findByText('No plans have changed here yet.')).toBeVisible();
    expect(screen.queryByText('No plans yet')).toBeNull();
  });

  it('says the organisation has no plans instead of listing an empty section', async () => {
    renderScreen({ payload: overview({ hasPlans: false }) });

    expect(await screen.findByText('No plans yet')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Recently changed' })).toBeNull();
  });
});

describe('OverviewScreen — the new organisation, role-aware', () => {
  it('offers a writer the first client', async () => {
    renderScreen({
      role: 'PLANNER',
      payload: overview({ isNewOrganisation: true, hasPlans: false }),
    });

    expect(await screen.findByText('This organisation is empty')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Add your first client' })).toBeVisible();
    fireEvent.click(screen.getByRole('button', { name: 'Add your first client' }));
    expect(screen.getByRole('dialog', { name: 'New client' })).toBeVisible();
  });

  it('offers a Viewer no action, and says who can act', async () => {
    renderScreen({
      role: 'VIEWER',
      payload: overview({ isNewOrganisation: true, hasPlans: false }),
    });

    expect(await screen.findByText('This organisation is empty')).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add your first client' })).toBeNull();
    expect(screen.getByText('Ask a Planner or Org Admin to add the first client.')).toBeVisible();
  });

  /**
   * **An empty organisation can still have something waiting on you.**
   *
   * The empty state used to replace EVERY section, so an Org Admin who created an organisation and
   * invited their colleagues before adding a client was told "This organisation is empty" while two
   * invitations sat outstanding. The landing failing to say something true — the defect class this
   * epic exists to remove — in the one state where the reader has least else to go on.
   *
   * Found by `e2e-overview/members.spec.ts` on its first run, not by a unit test: every screen test
   * here renders a POPULATED organisation, because that is the interesting one.
   */
  it('still says what is waiting, even when there is no work yet', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        isNewOrganisation: true,
        hasPlans: false,
        attention: { heldLocks: [], liveInvitationCount: 2, expiredInvitationCount: 0 },
      }),
    });

    // Both, in one render: the empty state still owns the WORK sections, because there genuinely
    // is no work — what it may not own is the reader's own inbox.
    expect(await screen.findByText('This organisation is empty')).toBeVisible();
    expect(
      screen.getByRole('link', { name: '2 invitations are waiting to be accepted' }),
    ).toBeVisible();
  });

  it('shows the empty state alone when nothing is waiting', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        isNewOrganisation: true,
        hasPlans: false,
        attention: { heldLocks: [], liveInvitationCount: 0, expiredInvitationCount: 0 },
      }),
    });

    // "Nothing needs you right now" beneath "This organisation is empty" is two ways of saying the
    // same nothing. Without this case the fix above could have rendered the frame unconditionally.
    expect(await screen.findByText('This organisation is empty')).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Needs your attention' })).toBeNull();
  });
});

describe('OverviewScreen — needs your attention', () => {
  const HELD = overview({
    recentlyChanged: [plan()],
    attention: {
      heldLocks: [{ planId: 'p1', planName: 'Northgate — Phase 1', requestedBy: null }],
    },
  });

  it('tells a Planner they are holding the pen', async () => {
    renderScreen({ role: 'PLANNER', payload: HELD });

    expect(await screen.findByRole('heading', { name: 'Needs your attention' })).toBeVisible();
    expect(screen.getByText('You’re editing this plan.')).toBeVisible();
  });

  it('names the peer waiting for control', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        recentlyChanged: [plan()],
        attention: {
          heldLocks: [
            {
              planId: 'p1',
              planName: 'Northgate — Phase 1',
              requestedBy: { kind: 'MEMBER', name: 'Priya' },
            },
          ],
        },
      }),
    });

    expect(await screen.findByText(/has asked for control/)).toBeVisible();
    expect(screen.getByText('Priya')).toBeVisible();
  });

  it.each(['VIEWER', 'CONTRIBUTOR'] as const)(
    'renders no section at all for a %s — not an empty one',
    async (role) => {
      renderScreen({ role, payload: HELD });

      await screen.findByRole('heading', { name: 'Recently changed' });
      expect(screen.queryByRole('heading', { name: 'Needs your attention' })).toBeNull();
      expect(screen.queryByText('Nothing needs you right now.')).toBeNull();
    },
  );

  it('settles on a fact, not an empty state, when a writer has nothing waiting', async () => {
    renderScreen({ role: 'PLANNER', payload: overview({ recentlyChanged: [plan()] }) });

    expect(await screen.findByText('Nothing needs you right now.')).toBeVisible();
  });

  it('links live invitations to Members', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        recentlyChanged: [plan()],
        attention: { heldLocks: [], liveInvitationCount: 3, expiredInvitationCount: 0 },
      }),
    });

    expect(
      await screen.findByRole('link', { name: '3 invitations are waiting to be accepted' }),
    ).toBeVisible();
    // The expired row is absent at zero, not rendered saying "0 have expired".
    expect(screen.queryByText(/expired/)).toBeNull();
  });

  // **Two rows, because they are two different actions.** Chasing somebody about an invitation
  // they cannot accept achieves nothing, and the summed sentence this replaces told the reader to
  // do exactly that. Both states are asserted in ONE render, because two separate tests each pass
  // against a screen that renders only the row that test looks for.
  it('separates expired invitations from live ones, with what to do about each', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        recentlyChanged: [plan()],
        attention: { heldLocks: [], liveInvitationCount: 2, expiredInvitationCount: 1 },
      }),
    });

    expect(
      await screen.findByRole('link', { name: '2 invitations are waiting to be accepted' }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: '1 invitation has expired' })).toBeVisible();
    expect(
      screen.getByText(/It can no longer be accepted\. Send it again from Members\./),
    ).toBeVisible();
  });

  it('shows no expiry item when the count is absent — retention off on this host', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        recentlyChanged: [plan()],
        attention: { heldLocks: [], liveInvitationCount: 0, expiredInvitationCount: 0 },
      }),
    });

    await screen.findByText('Nothing needs you right now.');
    expect(screen.queryByText(/removed for good/)).toBeNull();
    // A zero invitation count is a fact about the organisation and still renders nothing —
    // the item exists to be acted on, and there is nothing to act on. Both rows, because a
    // regression could easily leave one of them rendering at zero.
    expect(screen.queryByText(/waiting to be accepted/)).toBeNull();
    expect(screen.queryByText(/expired/)).toBeNull();
  });

  it('warns about work about to be removed for good', async () => {
    renderScreen({
      role: 'ORG_ADMIN',
      payload: overview({
        recentlyChanged: [plan()],
        attention: { heldLocks: [], expiringDeletedCount: 2 },
      }),
    });

    expect(
      await screen.findByRole('link', { name: '2 deleted items are about to be removed for good' }),
    ).toBeVisible();
  });
});

describe('OverviewScreen — announcements', () => {
  it('announces the settled count once, after a skeleton', async () => {
    renderScreen({ payload: overview({ recentlyChanged: [plan(), plan({ planId: 'p2' })] }) });

    await waitFor(() => {
      expect(screen.getByTestId('announcer')).toHaveTextContent('2 recently changed plans.');
    });
  });

  /**
   * **ADR-0098's omit-never-zero rule, on the rendering side, where nothing was guarding it.**
   *
   * The server omits `planStanding` for a caller who may not read schedules and sends it
   * (possibly empty) for one who may — so `undefined` means "you may not see this" and `[]` means
   * "there is nothing to see", and the screen owes those two different treatments: no frame at all
   * versus a frame with an empty state.
   *
   * The M6 test review mutated `data?.planStanding !== undefined` to `(data?.planStanding ?? [])` —
   * the exact collapse the twelve-line comment above that line exists to forbid — and **122 of 122
   * web cases still passed.** The API side pins its half (`overview.service.spec.ts` asserts the
   * read is never issued), and the rendering half had nothing.
   *
   * **A journey cannot cover this and that is why it has to be here.** Every mintable organisation
   * role holds `schedule:read` (`org-permissions.spec.ts:108`), so no real account can produce the
   * omitted state; a mocked fetch is the only way it exists at all. Without these cases a
   * regression would tell a future role with no `schedule:read` "there is nothing to see" — a false
   * statement, which is worse than the missing frame.
   */
  it.each([
    { field: 'omitted', over: {}, expectFrame: false },
    { field: 'empty', over: { planStanding: [] }, expectFrame: true },
  ])('renders no standing frame when the field is $field', async ({ over, expectFrame }) => {
    // **The omitted case omits the KEY, it does not pass `undefined` for it.** That is what the
    // server does — and under `exactOptionalPropertyTypes` it is also the only thing that
    // typechecks, since an optional property will not accept an explicit `undefined`. The first
    // version passed `undefined` through an `as const` tuple and the compiler refused it, which
    // is the stricter setting making the fixture describe the real payload.
    renderScreen({ payload: overview({ recentlyChanged: [plan()], ...over }) });

    // **Waited on SETTLED content, not on a heading.** "Recently changed" renders its heading
    // during the pending window, above a skeleton — so waiting for it resolves while `data` is
    // still undefined, which is indistinguishable from the omitted case and made the empty case
    // fail against a correct component. A row's name only exists once the payload has arrived.
    await waitFor(() => {
      expect(screen.getByText('Northgate — Phase 1')).toBeVisible();
    });

    const heading = screen.queryByRole('heading', { level: 2, name: 'Where the work stands' });
    expect(heading === null).toBe(!expectFrame);
    // The empty case owes a sentence, not a bare frame — and the omitted case owes neither.
    expect(screen.queryByText('No programmes to report on yet.') !== null).toBe(expectFrame);
  });

  it('renders a standing row when the caller may read schedules and there is one', async () => {
    renderScreen({
      payload: overview({
        recentlyChanged: [plan()],
        planStanding: [
          {
            planId: 'p1',
            planName: 'Northgate — Phase 1',
            projectId: 'pr1',
            projectName: 'Northgate',
            clientName: 'Bellway',
            status: 'ACTIVE',
            activityCount: 24,
            projectFinish: '2026-10-09',
            scheduleComputedAt: '2026-09-15T11:50:00.000Z',
            editedSinceCalculated: false,
            baselineMovement: {
              kind: 'UNCHANGED',
              baselineFinish: '2026-10-09',
              baselineName: 'Contract award',
            },
            flags: {},
          },
        ],
      }),
    });

    // The frame is drawn while loading (ADR-0202), so wait for the settled row, not the heading.
    expect(await screen.findByText(/Finishing as planned/)).toBeVisible();
    expect(screen.queryByText('No programmes to report on yet.')).toBeNull();
  });

  /**
   * **The section order is M5's entire result, and nothing was pinning it.**
   *
   * `m5-verdict.md` scores all 24 orderings against measured section heights and the offset of each
   * answer within its own section; the maximum is 4 of 7 and this is the ordering that reaches it
   * while still leading with the reader's own work. Until this case existed, a later change could
   * re-order the JSX and give that back with nothing going red — the measurement lives in a
   * hand-run script, which is not a gate. Raised by the M6 UX review.
   *
   * It asserts the **rendered heading sequence**, not the JSX, because that is what a reader and a
   * screen reader walk: `SectionCard` fixes every section heading at `h2`, and DOM order is reading
   * order here (there is no `order`, no grid placement — which is also what keeps WCAG 1.3.2 true).
   */
  it('renders the four sections in the order M5 measured', async () => {
    renderScreen({
      payload: overview({
        recentlyChanged: [plan()],
        planStanding: [],
        // "Jump back in" renders nothing when it has nothing, so the fixture has to give it
        // something or this case would silently pin a three-section order — which is exactly the
        // shape of vacuity it exists to prevent.
        recentPlans: [
          {
            planId: 'p1',
            planName: 'Tower B',
            projectName: 'Riverside',
            clientName: 'Riverside Developments',
          },
        ],
      }),
    });

    // The frames are drawn while loading (ADR-0202), so wait for settled content.
    await screen.findByText('Northgate — Phase 1');
    await screen.findByText('Tower B');

    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent?.trim())).toEqual([
      'Jump back in',
      'Needs your attention',
      'Where the work stands',
      'Recently changed',
    ]);
  });
});

describe('OverviewScreen — the grid lays out the cells that render', () => {
  /**
   * A Contributor gets three cells, not four: Needs your attention is not theirs. In a two-column
   * grid an odd count left the last cell alone beside an empty half-row — a hole where the hidden
   * box would have been. The last cell spans the row instead, which needs a browser to see but is
   * visible here as the `wide` span on its wrapper.
   */
  const cell = (name: string): HTMLElement | null =>
    screen.getByRole('heading', { level: 2, name }).closest('.grid > div');

  const RECENT = [
    { planId: 'p1', planName: 'Tower B', projectName: 'Riverside', clientName: 'RD' },
  ];

  it('omits the Jump back in cell when it has nothing to show, rather than leaving it empty', async () => {
    renderScreen({
      role: 'CONTRIBUTOR',
      payload: overview({ recentlyChanged: [plan()], planStanding: [] }),
    });

    await screen.findByRole('heading', { level: 2, name: 'Where the work stands' });
    expect(document.querySelectorAll('.grid > div')).toHaveLength(2);
    expect(cell('Recently changed')).not.toHaveClass('col-span-full');
  });

  it('lets the last cell span the row when a Contributor sees three cells', async () => {
    renderScreen({
      role: 'CONTRIBUTOR',
      payload: overview({ recentlyChanged: [plan()], planStanding: [], recentPlans: RECENT }),
    });

    await screen.findByText('Northgate — Phase 1');
    expect(cell('Recently changed')).toHaveClass('col-span-full');
    expect(cell('Where the work stands')).not.toHaveClass('col-span-full');
  });

  it('keeps every cell one column wide when a Planner sees four', async () => {
    renderScreen({
      role: 'PLANNER',
      payload: overview({ recentlyChanged: [plan()], planStanding: [], recentPlans: RECENT }),
    });

    await screen.findByRole('heading', { level: 2, name: 'Needs your attention' });
    await screen.findByRole('heading', { level: 2, name: 'Where the work stands' });
    expect(cell('Recently changed')).not.toHaveClass('col-span-full');
  });
});

describe('OverviewScreen — the grid is the same shape before and after the data arrives', () => {
  /**
   * ADR-0202: a loading state is the settled shape. Cell presence used to be computed from data that
   * is undefined while pending, so the grid had fewer cells and a different last-cell span until the
   * response landed, and the whole screen shifted when it did. The layout is read as the headings in
   * order plus whether each cell spans the row, which is what a reader sees and what the grid does.
   */
  const RECENT = [
    { planId: 'p1', planName: 'Tower B', projectName: 'Riverside', clientName: 'RD' },
  ];

  const layout = (): Array<[string | null, boolean]> =>
    [...document.querySelectorAll('.grid > div')].map((cellEl) => [
      cellEl.querySelector('h2')?.textContent?.trim() ?? null,
      cellEl.classList.contains('col-span-full'),
    ]);

  const settle = (): Promise<void> =>
    act(() => new Promise<void>((resolve) => setTimeout(resolve, 60)));

  afterEach(() => {
    window.localStorage.clear();
  });

  it.each([
    { role: 'ORG_ADMIN', remembered: true },
    { role: 'ORG_ADMIN', remembered: false },
    { role: 'PLANNER', remembered: true },
    { role: 'PLANNER', remembered: false },
    { role: 'CONTRIBUTOR', remembered: true },
    { role: 'CONTRIBUTOR', remembered: false },
    { role: 'VIEWER', remembered: true },
    { role: 'VIEWER', remembered: false },
  ] as const)('$role, remembered plans: $remembered', async ({ role, remembered }) => {
    if (remembered) {
      rememberPlan(window.localStorage, { userId: 'u1', orgSlug: ORG_SLUG, planId: 'p1', at: 1 });
    }

    renderScreen({ role, pending: true });
    await screen.findByRole('heading', { level: 2, name: 'Recently changed' });
    await settle();
    const pending = layout();

    cleanup();
    vi.resetAllMocks();
    renderScreen({
      role,
      payload: overview({
        recentlyChanged: [plan()],
        planStanding: [],
        ...(remembered ? { recentPlans: RECENT } : {}),
      }),
    });
    await screen.findByText('Northgate — Phase 1');
    await settle();

    expect(pending.length).toBeGreaterThanOrEqual(2);
    expect(pending).toEqual(layout());
  });
});
