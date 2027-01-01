import type { ActivitySummary, DependencySummary } from '@repo/types';
import { fireEvent, render, screen } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useTsldCanvasUiState } from '../toolbar/use-tsld-canvas-ui-state';

import { TsldPanel, type TsldLoeSpanInput } from './TsldPanel';

import { anActivity } from '@/test/activity-fixture';

/**
 * The LOE endpoint-pick tool's **parallel-DOM keyboard path** (Stage D,
 * `docs/specs/canvas-activity-types/`): with the LOE tool armed (`mode === 'loe'`), Enter on the
 * focused listbox option picks the start driver (first press) then the finish driver (second press),
 * committing the span — the keyboard equivalent of the pointer two-pick (WCAG 2.1.1). The pointer pick
 * logic + mutual exclusion live in the gesture-machine suite; here we drive the listbox.
 */

const NO_DEPS: DependencySummary[] = [];

function activity(id: string, name: string, laneIndex: number): ActivitySummary {
  return anActivity({
    id,
    code: null,
    name,
    durationDays: 3,
    durationMinutes: 1440,
    laneIndex,
    earlyStart: '2026-01-01',
    earlyFinish: '2026-01-03',
    durationType: 'FIXED_DURATION_AND_UNITS_TIME',
    accrualType: 'UNIFORM',
  });
}

const A = activity('a', 'Excavate', 0);
const B = activity('b', 'Pour', 1);

/** Render TsldPanel with the LOE tool pre-armed (`mode: 'loe'`) via a shared canvas UI state. */
function Harness({
  onLoeSpan,
}: {
  onLoeSpan: (input: TsldLoeSpanInput) => Promise<{ applied: boolean; conflict: string | null }>;
}): React.ReactElement {
  const canvasUi = useTsldCanvasUiState();
  useEffect(() => {
    canvasUi.setMode('loe');
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arm once on mount
  }, []);
  return (
    <TsldPanel
      activities={[A, B]}
      dependencies={NO_DEPS}
      dataDate="2026-01-01"
      canEdit
      canvasUi={canvasUi}
      onCreate={() => Promise.resolve({ recalcConflict: null })}
      onLoeSpan={onLoeSpan}
      fill
    />
  );
}

describe('TsldPanel — LOE endpoint-pick keyboard path (Stage D)', () => {
  it('Enter picks the start driver then the finish driver, then asks for a name', () => {
    const onLoeSpan = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness onLoeSpan={onLoeSpan} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.focus(listbox); // default-selects the first option (A)
    fireEvent.keyDown(listbox, { key: 'Enter' }); // picks A as the start driver
    expect(onLoeSpan).not.toHaveBeenCalled(); // not committed on the first pick

    fireEvent.keyDown(listbox, { key: 'ArrowDown' }); // move to B
    fireEvent.keyDown(listbox, { key: 'Enter' }); // picks B as the finish driver

    // Typed straight away, a name lands in the field and not on the list's shortcut keys.
    expect(onLoeSpan).not.toHaveBeenCalled();
    const name = screen.getByLabelText('Name');
    expect(name).toHaveFocus();
    fireEvent.change(name, { target: { value: 'Site management' } });
    fireEvent.click(screen.getByRole('button', { name: 'Add to plan' }));

    expect(onLoeSpan).toHaveBeenCalledExactlyOnceWith({
      startDriverId: 'a',
      finishDriverId: 'b',
      name: 'Site management',
    });
  });

  it('rejects re-picking the SAME activity as both drivers (no self-span)', () => {
    const onLoeSpan = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness onLoeSpan={onLoeSpan} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.focus(listbox); // selects A
    fireEvent.keyDown(listbox, { key: 'Enter' }); // A = start driver
    fireEvent.keyDown(listbox, { key: 'Enter' }); // A again → rejected, re-prompt

    expect(onLoeSpan).not.toHaveBeenCalled();
  });
});
