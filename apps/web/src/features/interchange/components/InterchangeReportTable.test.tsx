import type { InterchangeReport } from '@repo/interchange';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InterchangeReportTable } from './InterchangeReportTable';

const report: InterchangeReport = {
  detectedFormat: 'XER',
  sourceVersion: '19.12',
  sourceFilename: 'tower.xer',
  mapped: { activities: 214, relationships: 231, calendars: 3 },
  approximations: [
    {
      kind: 'approximation',
      entity: 'activity',
      sourceRef: 'A1010',
      detail: 'constraint MSO → SNET',
      reason: 'unsupported constraint kind',
    },
  ],
  repairs: [],
  drops: [
    {
      kind: 'drop',
      entity: 'resourceAssignment',
      sourceRef: null,
      detail: '12 assignments dropped',
    },
  ],
};

describe('InterchangeReportTable', () => {
  it('renders the mapped counts', () => {
    render(<InterchangeReportTable report={report} />);
    expect(screen.getByText('214')).toBeInTheDocument();
    expect(screen.getByText('231')).toBeInTheDocument();
    expect(screen.getByText('3')).toBeInTheDocument();
  });

  it('names the counts list "Mapped" so the figures are not an anonymous list', () => {
    render(<InterchangeReportTable report={report} />);
    const list = screen.getByLabelText('Mapped');
    expect(list.tagName).toBe('DL');
    expect(within(list).getByText('Activities').nextElementSibling).toHaveTextContent('214');
  });

  it('shows the layout counts only for a file that carried a layout', () => {
    const { unmount } = render(<InterchangeReportTable report={report} />);
    expect(screen.queryByText('Placed starts')).not.toBeInTheDocument();
    expect(screen.queryByText('Rows')).not.toBeInTheDocument();
    unmount();
    render(
      <InterchangeReportTable
        report={{ ...report, mapped: { ...report.mapped, placements: 12, lanes: 40 } }}
      />,
    );
    expect(screen.getByText('Placed starts').nextElementSibling).toHaveTextContent('12');
    expect(screen.getByText('Lanes').nextElementSibling).toHaveTextContent('40');
  });

  it('shows the Notes count only for a file that carried notes', () => {
    const { unmount } = render(<InterchangeReportTable report={report} />);
    expect(screen.queryByText('Notes')).not.toBeInTheDocument();
    unmount();
    render(
      <InterchangeReportTable report={{ ...report, mapped: { ...report.mapped, notes: 12 } }} />,
    );
    expect(screen.getByText('Notes').nextElementSibling).toHaveTextContent('12');
  });

  it('shows the swimlane counts only for a file that carried swimlanes', () => {
    const { unmount } = render(<InterchangeReportTable report={report} />);
    expect(screen.queryByText('Swimlanes')).not.toBeInTheDocument();
    expect(screen.queryByText('In a swimlane')).not.toBeInTheDocument();
    unmount();
    render(
      <InterchangeReportTable
        report={{ ...report, mapped: { ...report.mapped, swimlanes: 3, swimlaneMembers: 41 } }}
      />,
    );
    expect(screen.getByText('Swimlanes').nextElementSibling).toHaveTextContent('3');
    expect(screen.getByText('In a swimlane').nextElementSibling).toHaveTextContent('41');
  });

  it('folds lines that differ only by name, and keeps every one of them', () => {
    const repeated = ['B', 'C', 'D', 'E'].map((block) => ({
      kind: 'repair' as const,
      entity: 'activity',
      sourceRef: `L0-${block}`,
      detail: `repeated activity name "Level 0" renamed to "Level 0 (Block ${block})"`,
    }));
    render(<InterchangeReportTable report={{ ...report, repairs: repeated }} />);
    expect(screen.getByRole('heading', { name: 'Corrected (4)' })).toBeInTheDocument();
    expect(screen.getByText('and 3 more like this')).toBeInTheDocument();
    for (const block of ['B', 'C', 'D', 'E'])
      expect(screen.getByText(new RegExp(`Block ${block}`))).toBeInTheDocument();
  });

  it('still says which activity each folded line is about', () => {
    const same = ['A1', 'A2', 'A3'].map((code) => ({
      kind: 'approximation' as const,
      entity: 'assignment',
      sourceRef: code,
      detail: 'the output per hour was not written',
    }));
    render(<InterchangeReportTable report={{ ...report, approximations: same }} />);
    expect(screen.getByText(/A2: the output per hour/)).toBeInTheDocument();
    expect(screen.getByText(/A3: the output per hour/)).toBeInTheDocument();
  });

  it('puts what is true of every file last, and out of the counts', () => {
    const routine = { ...report.drops[0]!, detail: 'true of any P6 file', routine: true as const };
    render(<InterchangeReportTable report={{ ...report, drops: [...report.drops, routine] }} />);
    expect(screen.getByRole('heading', { name: 'Left out (1)' })).toBeInTheDocument();
    expect(screen.getByText('True of every file of this kind (1)')).toBeInTheDocument();
  });

  it('renders each finding section as a labelled region with its count', () => {
    render(<InterchangeReportTable report={report} />);
    expect(screen.getByRole('heading', { name: 'Changed to fit (1)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Corrected (0)' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Left out (1)' })).toBeInTheDocument();
  });

  it('lists each finding line, reusing the report detail + reason', () => {
    render(<InterchangeReportTable report={report} />);
    expect(screen.getByText(/constraint MSO → SNET/)).toBeInTheDocument();
    expect(screen.getByText(/unsupported constraint kind/)).toBeInTheDocument();
    expect(screen.getByText(/12 assignments dropped/)).toBeInTheDocument();
  });

  it('shows an empty state for a section with no findings', () => {
    render(<InterchangeReportTable report={report} />);
    expect(screen.getByText('Nothing needed correcting.')).toBeInTheDocument();
  });

  it('renders a report without advisories exactly as one with an empty advisories array (FC-5 (a))', () => {
    const { container: absent, unmount } = render(<InterchangeReportTable report={report} />);
    // `useId` numbers each mount afresh, so the ids are normalised; everything else must match.
    const withoutIds = (html: string): string => html.replace(/_r_[0-9a-z]+_/g, 'ID');
    const absentHtml = withoutIds(absent.innerHTML);
    unmount();
    const { container: empty } = render(
      <InterchangeReportTable report={{ ...report, advisories: [] }} />,
    );
    expect(withoutIds(empty.innerHTML)).toBe(absentHtml);
    expect(screen.queryByRole('heading', { name: /^Worth checking/ })).not.toBeInTheDocument();
  });

  it('exposes every finding list with explicit list and listitem roles (ADR-0122)', () => {
    const { container } = render(<InterchangeReportTable report={report} />);
    const lists = container.querySelectorAll('ul');
    expect(lists.length).toBeGreaterThan(0);
    for (const list of lists) {
      expect(list).toHaveAttribute('role', 'list');
      for (const item of list.querySelectorAll(':scope > li')) {
        expect(item).toHaveAttribute('role', 'listitem');
      }
    }
  });
});
