import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { SelectionActionsBar, type SelectionBarContext } from './selection-actions';

vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => vi.fn() }));

/**
 * A Contributor reports progress and writes notes; they can never edit the schedule. Their bar held
 * nine shaded editing buttons before the two they came for (app review, area 2, finding 10). A Planner
 * without the edit control keeps the shaded ones, because pressing Edit gives them back.
 */
function ctx(roleCannotEdit: boolean): SelectionBarContext {
  return {
    canvas: null,
    targetName: 'Pour slab',
    definitionGate: null,
    makeMilestone: { applies: false },
    onMakeMilestone: vi.fn(),
    floatPathsOpen: false,
    toggleFloatPaths: null,
    canEditSchedule: false,
    roleCannotEdit,
    scheduleRefusal: () => 'Start editing to change this activity.',
    canReportProgress: true,
    canWriteNotes: true,
    onNotes: vi.fn(),
    isSummary: false,
    hasPlacement: false,
    conflictKey: null,
    conflictKeys: [],
    clearPlacement: { enabled: true, reason: null },
    onClearVisualPlacement: vi.fn(),
    onOpenEditorAt: vi.fn(),
    onOpenLogic: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onDissolve: vi.fn(),
    onDuplicate: vi.fn(),
    onDuplicateBand: vi.fn(),
    onResources: vi.fn(),
    onProgress: vi.fn(),
  };
}

const shown = (roleCannotEdit: boolean): (string | null)[] => {
  render(<SelectionActionsBar context={ctx(roleCannotEdit)} />);
  return [
    ...screen
      .getByRole('toolbar', { name: 'Actions for Pour slab' })
      .querySelectorAll('[data-toolbar-item]'),
  ].map((el) => el.getAttribute('data-toolbar-item'));
};

describe('the selection bar for somebody who can only report', () => {
  it('holds Progress and Notes and no editing button', () => {
    const items = shown(true);
    expect(items).toEqual(expect.arrayContaining(['progress', 'notes']));
    for (const id of ['edit', 'delete', 'duplicate']) expect(items).not.toContain(id);
  });

  it('still shades them for a Planner who is not editing', () => {
    expect(shown(false)).toEqual(expect.arrayContaining(['edit', 'delete', 'progress']));
  });
});
