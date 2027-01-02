import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import type { LayoutObjective } from '../render/layout-objective';

import { ArrangeDialog, WITHIN_SWIMLANES } from './ArrangeDialog';
import type { ArrangeOutcome, ArrangeSearchState } from './use-arrange-search';

/**
 * **The Arrange dialog, one state at a time** (NetPoint-layout M5). The search is passed in, so every
 * state is set directly; that the real search produces these states is the journey's half.
 */
const obj = (over: Partial<LayoutObjective> = {}): LayoutObjective => ({
  overlaps: 0,
  occluded: 0,
  crossings: 0,
  contacts: 0,
  sameRow: 0,
  travel: 0,
  rows: 5,
  ...over,
});

const TIDY: ArrangeOutcome = {
  changes: [
    { id: 'a', laneIndex: 1 },
    { id: 'b', laneIndex: 0 },
  ],
  before: obj({ occluded: 58, crossings: 360, rows: 21 }),
  after: obj({ occluded: 17, crossings: 204, rows: 21 }),
};
const RELAYOUT: ArrangeOutcome = {
  changes: [{ id: 'c', laneIndex: 3 }],
  before: obj({ occluded: 58, crossings: 360, rows: 21 }),
  after: obj({ occluded: 30, crossings: 250, rows: 19 }),
};
const OVERLAPS: ArrangeOutcome = {
  changes: [{ id: 'a', laneIndex: 2 }],
  before: obj({ overlaps: 1, rows: 21 }),
  after: obj({ rows: 21 }),
};
/** Nothing overlaps, the usual case once a plan has been arranged. */
const NO_OVERLAPS: ArrangeOutcome = { changes: [], before: obj(), after: obj() };
const READY: ArrangeSearchState = {
  kind: 'ready',
  overlaps: NO_OVERLAPS,
  tidy: TIDY,
  relayout: RELAYOUT,
  bounded: null,
};

function renderDialog(
  search: ArrangeSearchState,
  onConfirm = vi.fn(),
  pending = false,
  withinSwimlanes?: boolean,
) {
  render(
    <ArrangeDialog
      open
      onClose={() => undefined}
      search={search}
      onConfirm={onConfirm}
      pending={pending}
      error={null}
      {...(withinSwimlanes !== undefined ? { withinSwimlanes } : {})}
    />,
  );
  return onConfirm;
}

const confirmButton = (): HTMLElement =>
  screen.getByRole('button', { name: /^(Fix overlaps|Tidy|Re-layout|Arranging)/ });

describe('ArrangeDialog', () => {
  it('while computing, says so politely and shades Confirm with the reason linked', () => {
    const onConfirm = renderDialog({ kind: 'computing', evaluations: 50, starts: 1 });
    // The live region carries the phase only, so a run's hundreds of progress updates are not
    // queued as announcements; the count is shown outside it.
    expect(screen.getByRole('status')).toHaveTextContent(/^Working out the layouts…$/);
    expect(screen.getByText('50 layouts tried.')).toBeInTheDocument();
    const confirm = confirmButton();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).not.toHaveAttribute('disabled');
    expect(confirm).toHaveAccessibleDescription('Working out the layouts.');
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('on a plan searched from several starts, says the wait is long and can be cancelled', () => {
    const { rerender } = render(
      <ArrangeDialog
        open
        onClose={() => undefined}
        search={{ kind: 'computing', evaluations: 25, starts: 4 }}
        onConfirm={vi.fn()}
        pending={false}
        error={null}
      />,
    );
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent(
      'Trying several starting layouts. On a large plan this can take up to about half a minute. You can cancel.',
    );
    expect(screen.getByText('25 layouts tried across 4 starting layouts.')).toBeInTheDocument();
    const before = status.textContent;
    rerender(
      <ArrangeDialog
        open
        onClose={() => undefined}
        search={{ kind: 'computing', evaluations: 900, starts: 4 }}
        onConfirm={vi.fn()}
        pending={false}
        error={null}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe(before);
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('does not change the live region as the search makes progress', () => {
    const { rerender } = render(
      <ArrangeDialog
        open
        onClose={() => undefined}
        search={{ kind: 'computing', evaluations: 25, starts: 1 }}
        onConfirm={vi.fn()}
        pending={false}
        error={null}
      />,
    );
    const before = screen.getByRole('status').textContent;
    rerender(
      <ArrangeDialog
        open
        onClose={() => undefined}
        search={{ kind: 'computing', evaluations: 900, starts: 1 }}
        onConfirm={vi.fn()}
        pending={false}
        error={null}
      />,
    );
    expect(screen.getByRole('status').textContent).toBe(before);
    expect(screen.getByText('900 layouts tried.')).toBeInTheDocument();
  });

  it('when ready, preselects Tidy, shows each option’s figures, and confirms the selected one', () => {
    const onConfirm = renderDialog(READY);
    const tidy = screen.getByRole('radio', { name: 'Tidy' });
    expect(tidy).toHaveAttribute('aria-checked', 'true');
    expect(tidy).toHaveAccessibleDescription(/Links behind bars\s*58 → 17/);
    expect(tidy).toHaveAccessibleDescription(/Crossings\s*360 → 204/);
    expect(tidy).toHaveAccessibleDescription(/Lanes\s*21/);
    expect(screen.getByRole('radio', { name: 'Re-layout' })).toHaveAccessibleDescription(
      /Lanes\s*21 → 19/,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tidy: move 2 activities' }));
    expect(onConfirm).toHaveBeenCalledWith('tidy', TIDY);
  });

  it('offers Fix overlaps on any plan, and confirms moving those alone', () => {
    const onConfirm = renderDialog({ ...READY, overlaps: OVERLAPS });
    const fix = screen.getByRole('radio', { name: 'Fix overlaps' });
    expect(fix).toHaveAccessibleDescription(/Overlaps\s*1 → 0/);
    fireEvent.click(fix);
    fireEvent.click(screen.getByRole('button', { name: 'Fix overlaps: move 1 activity' }));
    expect(onConfirm).toHaveBeenCalledWith('overlaps', OVERLAPS);
  });

  it('preselects Fix overlaps on a plan too large for Tidy that has some', () => {
    renderDialog({
      kind: 'ready',
      overlaps: OVERLAPS,
      tidy: null,
      relayout: RELAYOUT,
      bounded: { drawn: 2175, limit: 300 },
    });
    expect(screen.getByRole('radio', { name: 'Fix overlaps' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('confirms Re-layout once it is chosen', () => {
    const onConfirm = renderDialog(READY);
    fireEvent.click(screen.getByRole('radio', { name: 'Re-layout' }));
    fireEvent.click(screen.getByRole('button', { name: 'Re-layout: move 1 activity' }));
    expect(onConfirm).toHaveBeenCalledWith('relayout', RELAYOUT);
  });

  it('shades Confirm with a reason when the chosen option would move nothing', () => {
    const onConfirm = renderDialog({
      ...READY,
      tidy: { ...TIDY, changes: [], after: TIDY.before },
    });
    const confirm = confirmButton();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).toHaveAccessibleDescription('Nothing would move.');
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('shades Confirm with a reason when the chosen option would move more than one write accepts', () => {
    const many = Array.from({ length: 2001 }, (_, i) => ({ id: `x${String(i)}`, laneIndex: i }));
    const onConfirm = renderDialog({ ...READY, tidy: { ...TIDY, changes: many } });
    const confirm = confirmButton();
    expect(confirm).toHaveAttribute('aria-disabled', 'true');
    expect(confirm).toHaveAccessibleDescription(
      'This would move 2001 activities, and one arrangement can move at most 2000.',
    );
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('says once that the diagram is already arranged when no option would move anything', () => {
    renderDialog({
      kind: 'ready',
      overlaps: NO_OVERLAPS,
      tidy: { ...TIDY, changes: [], after: TIDY.before },
      relayout: { ...RELAYOUT, changes: [], after: RELAYOUT.before },
      bounded: null,
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Already arranged: no option would move anything.',
    );
    expect(confirmButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('when bounded, shades Tidy with the reason and preselects Re-layout', () => {
    renderDialog({
      kind: 'ready',
      overlaps: NO_OVERLAPS,
      tidy: null,
      relayout: RELAYOUT,
      bounded: { drawn: 450, limit: 300 },
    });
    const tidy = screen.getByRole('radio', { name: 'Tidy' });
    expect(tidy).toHaveAttribute('aria-disabled', 'true');
    expect(tidy).toHaveAttribute('aria-checked', 'false');
    expect(tidy).toHaveAccessibleDescription(/draws 450 activities.*up to 300/);
    expect(screen.getByRole('radio', { name: 'Re-layout' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('button', { name: 'Re-layout: move 1 activity' })).toHaveAttribute(
      'aria-disabled',
      'false',
    );
  });

  it('when bounded and already packed, does not claim Tidy would find nothing', () => {
    renderDialog({
      kind: 'ready',
      overlaps: NO_OVERLAPS,
      tidy: null,
      relayout: { ...RELAYOUT, changes: [], after: RELAYOUT.before },
      bounded: { drawn: 450, limit: 300 },
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      'Already packed: Re-layout would move nothing.',
    );
  });

  it('describes Tidy by what it guarantees, overlaps first, and never a promise of fewer crossings', () => {
    renderDialog(READY);
    const tidy = screen.getByRole('radio', { name: 'Tidy' });
    expect(tidy).toHaveAccessibleDescription(/remove overlaps, then links hidden behind bars/);
    expect(tidy).not.toHaveAccessibleDescription(/fewer crossings/);
  });

  it('says Re-layout may use as many lanes as the diagram has now', () => {
    renderDialog(READY);
    expect(screen.getByRole('radio', { name: 'Re-layout' })).toHaveAccessibleDescription(
      /may use as many lanes as the diagram has now/,
    );
  });

  it('keeps the plain-pack sentence for Re-layout when the plan is over the search limit', () => {
    renderDialog({ ...READY, bounded: { drawn: 301, limit: 300 } });
    const relayout = screen.getByRole('radio', { name: 'Re-layout' });
    expect(relayout).toHaveAccessibleDescription(/^Pack the lanes again by time/);
    expect(relayout).not.toHaveAccessibleDescription(/as many lanes/);
  });

  it('says both options keep work inside its swimlane, and that the diagram can get taller', () => {
    renderDialog(READY, vi.fn(), false, true);
    expect(WITHIN_SWIMLANES).toContain('no activity changes swimlane');
    expect(WITHIN_SWIMLANES).toContain('the diagram can get taller');
    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(
      `Choose how to rearrange the lanes. Dates do not change, only which lane (inside its swimlane) each activity is drawn in. ${WITHIN_SWIMLANES}`,
    );
  });

  it('on swimlanes never promises "never adds lanes", and counts Lanes in total rather than Lanes', () => {
    renderDialog(READY, vi.fn(), false, true);
    const tidy = screen.getByRole('radio', { name: 'Tidy' });
    const relayout = screen.getByRole('radio', { name: 'Re-layout' });
    expect(tidy).not.toHaveAccessibleDescription(/never adds/);
    expect(tidy).toHaveAccessibleDescription(/remove overlaps/);
    expect(relayout).toHaveAccessibleDescription(/may add lanes inside a swimlane/);
    expect(relayout).not.toHaveAccessibleDescription(/as many lanes as the diagram has now/);
    expect(screen.getAllByText('Lanes in total').length).toBeGreaterThan(0);
    expect(screen.queryByText('Lanes')).not.toBeInTheDocument();
  });

  it('off swimlanes keeps the lane wording and the figure called Lanes', () => {
    renderDialog(READY);
    expect(screen.getByRole('radio', { name: 'Tidy' })).toHaveAccessibleDescription(
      /adds a lane only where an overlap needs one/,
    );
    expect(screen.getAllByText('Lanes').length).toBeGreaterThan(0);
    expect(screen.queryByText('Lanes in total')).not.toBeInTheDocument();
  });

  it('says nothing about swimlanes when they are not shown', () => {
    renderDialog(READY);
    expect(screen.getByRole('dialog')).not.toHaveAccessibleDescription(/swimlane/i);
    cleanup();
    renderDialog(READY, vi.fn(), false, false);
    expect(screen.getByRole('dialog')).not.toHaveAccessibleDescription(/swimlane/i);
  });

  it('reports a failed search as an alert, with Confirm shaded', () => {
    renderDialog({ kind: 'error', message: 'The worker stopped.' });
    expect(screen.getByRole('alert')).toHaveTextContent('The worker stopped.');
    expect(confirmButton()).toHaveAttribute('aria-disabled', 'true');
  });

  it('says it is arranging while the write is in flight, and does not confirm twice', () => {
    const onConfirm = renderDialog(READY, vi.fn(), true);
    const confirm = screen.getByRole('button', { name: 'Arranging…' });
    expect(confirm).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(confirm);
    expect(onConfirm).not.toHaveBeenCalled();
  });
});
