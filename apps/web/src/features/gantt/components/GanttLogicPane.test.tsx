import type { ActivitySummary, DependencySummary } from '@repo/types';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { GanttLogicPane } from './GanttLogicPane';

import { anActivity } from '@/test/activity-fixture';

const dated = (id: string, start: string, finish: string, more: Partial<ActivitySummary> = {}) =>
  anActivity({
    id,
    code: id.toUpperCase(),
    name: `Task ${id}`,
    earlyStart: start,
    earlyFinish: finish,
    ...more,
  });

const A = dated('a', '2026-02-02', '2026-02-06');
const B = dated('b', '2026-02-02', '2026-02-03');
const C = dated('c', '2026-02-09', '2026-02-13');
const D = dated('d', '2026-02-16', '2026-02-20');

const link = (from: ActivitySummary, to: ActivitySummary, isDriving: boolean): DependencySummary =>
  ({
    id: `${from.id}-${to.id}`,
    type: 'FS',
    lagDays: 0,
    lagMinutes: 0,
    lagCalendar: 'PROJECT_DEFAULT',
    isDriving,
    predecessor: { id: from.id, code: from.code, name: from.name },
    successor: { id: to.id, code: to.code, name: to.name },
  }) as DependencySummary;

const LINKS = [link(B, C, false), link(A, C, true), link(C, D, true)];

function setup(activity: ActivitySummary | undefined, more = {}) {
  const onGoTo = vi.fn();
  const onOpenEditor = vi.fn();
  render(
    <GanttLogicPane
      activity={activity}
      activities={[A, B, C, D]}
      dependencies={LINKS}
      source="early"
      dataDate="2026-02-02"
      isWorkingDay={(day) => day % 7 < 5}
      lagText={() => '0d'}
      onGoTo={onGoTo}
      onOpenEditor={onOpenEditor}
      canEdit
      {...more}
    />,
  );
  return { onGoTo, onOpenEditor };
}

const why = (): string | null | undefined => document.querySelector('[data-why-here]')?.textContent;

describe('GanttLogicPane', () => {
  beforeEach(() => localStorage.clear());

  it('asks for a selection when there is none', () => {
    setup(undefined);
    expect(screen.getByText(/Select an activity/)).toBeInTheDocument();
  });

  it('names what drives the activity, and goes there', () => {
    const { onGoTo } = setup(C);
    expect(why()).toBe('Why it sits here Task a (finish to start) is driving it.');
    fireEvent.click(screen.getAllByRole('button', { name: 'Go to Task a' })[0]!);
    expect(onGoTo).toHaveBeenCalledWith('a');
  });

  it('lists the driving link first, and how long the other one waits', () => {
    setup(C);
    const table = screen.getByRole('table', { name: /Predecessors/ });
    const rows = within(table).getAllByRole('row').slice(1);
    expect(rows[0]).toHaveTextContent('Task a');
    expect(rows[0]).toHaveTextContent('Yes');
    expect(rows[1]).toHaveTextContent('Task b');
    // B finishes on Tuesday and C starts the next Monday: three working days between.
    expect(rows[1]).toHaveTextContent('3d');
    expect(screen.getByRole('table', { name: /Successors/ })).toHaveTextContent('Task d');
  });

  it('says so where nothing comes before or after', () => {
    setup(A);
    expect(screen.getByText('Nothing comes before this activity.')).toBeInTheDocument();
    setup(D);
    expect(screen.getByText('Nothing follows this activity.')).toBeInTheDocument();
  });

  it('opens the editor that changes links, and says what it opens to a reader who cannot', () => {
    const { onOpenEditor } = setup(C);
    fireEvent.click(screen.getByRole('button', { name: 'Edit links…' }));
    expect(onOpenEditor).toHaveBeenCalledWith(C);
    setup(C, { canEdit: false });
    expect(screen.getByRole('button', { name: 'Open details…' })).toBeInTheDocument();
  });

  it('folds to its heading and back', () => {
    setup(C);
    const toggle = screen.getByRole('button', { name: 'Logic pane' });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
  });
});
