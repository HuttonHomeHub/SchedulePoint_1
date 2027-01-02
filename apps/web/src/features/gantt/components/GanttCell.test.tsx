import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GanttCell } from './GanttCell';

import { TOOLTIP_OPEN_DELAY_MS } from '@/components/ui/tooltip';
import type { GanttCellGate } from '@/features/gantt/model/cell-gate';

/**
 * **M2 — the cell's rendered contract.**
 *
 * The assertions that matter are the ones ADR-0083 exists about: a shut cell is **read-only, not
 * disabled**, its value is still there to read, and its reason is *linked* rather than merely
 * nearby. Every one of those is a thing a component can get subtly wrong while looking right.
 */

const open: GanttCellGate = { writable: true, readable: true, readOnly: false, reason: null };
const shut: GanttCellGate = {
  writable: false,
  readable: true,
  readOnly: true,
  reason: 'Start editing to change this.',
};

const noop = () => undefined;

function renderCell(over: Partial<React.ComponentProps<typeof GanttCell>> = {}) {
  const props: React.ComponentProps<typeof GanttCell> = {
    value: '5 d',
    label: 'Duration, Foundations',
    colIndex: 3,
    width: 84,
    gate: open,
    editing: false,
    text: '5 d',
    onBegin: noop,
    onChange: noop,
    onCommit: noop,
    onLeave: noop,
    onTab: () => false,
    onCancel: noop,
    ...over,
  };
  // A gridcell needs a grid+row ancestry to be queryable by role.
  return render(
    <div role="treegrid">
      <div role="row">
        <GanttCell {...props} />
      </div>
    </div>,
  );
}

describe('a cell that is shut', () => {
  it('is read-only rather than disabled, and still shows its value', () => {
    renderCell({ gate: shut });
    const cell = screen.getByRole('gridcell');
    expect(cell).toHaveAttribute('aria-readonly', 'true');
    // `aria-disabled` announces the cell as inoperable, which is how a value the planner still
    // needs to READ gets treated as decoration.
    expect(cell).not.toHaveAttribute('aria-disabled');
    expect(cell).toHaveTextContent('5 d');
  });

  it('links its reason to the cell instead of leaving it nearby', () => {
    renderCell({ gate: shut });
    const cell = screen.getByRole('gridcell');
    const describedBy = cell.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    // A reason a screen-reader user reaches only by chance is a reason that was not given.
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      'Start editing to change this.',
    );
  });

  it("carries no native title: the app's own tip replaces it, so hover shows one thing (#538)", () => {
    // A `title` is hover-only and beside the tip it would show twice. The reason still reaches
    // assistive technology through the `sr-only` description tested above.
    renderCell({ gate: shut });
    expect(screen.getByRole('gridcell')).not.toHaveAttribute('title');
  });

  it('shows the reason in a tip on double-click, for a sighted planner (#538)', () => {
    // The mirror of ADR-0082's defect: dimming plus silence reads as breakage.
    renderCell({ gate: shut });
    fireEvent.doubleClick(screen.getByRole('gridcell'));
    const tip = document.querySelector('[data-tooltip]');
    expect(tip).toHaveTextContent('Start editing to change this.');
    expect(tip).toHaveAttribute('aria-hidden', 'true');
  });

  it('shows no tip for a single click or a focus, which only select the row (#538)', () => {
    renderCell({ gate: shut });
    const cell = screen.getByRole('gridcell');
    fireEvent.focus(cell);
    fireEvent.click(cell);
    expect(document.querySelector('[data-tooltip]')).toBeNull();
  });

  it('shows no tip on double-click when the cell is shut with no reason', () => {
    renderCell({ gate: { ...shut, reason: null } });
    fireEvent.doubleClick(screen.getByRole('gridcell'));
    expect(document.querySelector('[data-tooltip]')).toBeNull();
  });

  it('hands the panel a function that shows the tip, and withdraws it on unmount', () => {
    const registerShow = vi.fn();
    const { unmount } = renderCell({ gate: shut, registerShow });
    const show = registerShow.mock.calls[0]![0] as () => void;
    expect(registerShow).toHaveBeenCalledTimes(1);
    act(() => show());
    expect(document.querySelector('[data-tooltip]')).toHaveTextContent(
      'Start editing to change this.',
    );
    unmount();
    expect(registerShow).toHaveBeenLastCalledWith(null);
    expect(document.querySelector('[data-tooltip]')).toBeNull();
  });

  it('does not re-register when the row hands a fresh binding on every render', () => {
    const first = vi.fn();
    const { rerender } = renderCell({ gate: shut, registerShow: first });
    const second = vi.fn();
    rerender(
      <div role="treegrid">
        <div role="row">
          <GanttCell
            value="5 d"
            label="Duration, Foundations"
            colIndex={3}
            width={84}
            gate={shut}
            editing={false}
            text="5 d"
            onBegin={noop}
            onChange={noop}
            onCommit={noop}
            onLeave={() => undefined}
            onTab={() => false}
            onCancel={noop}
            registerShow={second}
          />
        </div>
      </div>,
    );
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it('registers nothing for a writable cell, which runs no tip at all', () => {
    const registerShow = vi.fn();
    renderCell({ registerShow });
    expect(registerShow).not.toHaveBeenCalled();
  });

  describe('on hover', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      vi.runOnlyPendingTimers();
      vi.useRealTimers();
    });

    it('shows the same tip after the 400 ms delay, and not before (#538)', () => {
      renderCell({ gate: shut });
      fireEvent.pointerEnter(screen.getByRole('gridcell'), { pointerType: 'mouse' });
      expect(document.querySelector('[data-tooltip]')).toBeNull();
      act(() => void vi.advanceTimersByTime(TOOLTIP_OPEN_DELAY_MS));
      expect(document.querySelector('[data-tooltip]')).toHaveTextContent(
        'Start editing to change this.',
      );
    });
  });

  it('carries no title when it is writable, so a live cell has no phantom tooltip', () => {
    renderCell();
    expect(screen.getByRole('gridcell')).not.toHaveAttribute('title');
  });

  it('does not open on double-click', () => {
    const onBegin = vi.fn();
    renderCell({ gate: shut, onBegin });
    fireEvent.doubleClick(screen.getByRole('gridcell'));
    expect(onBegin).not.toHaveBeenCalled();
  });
});

describe('a cell that is open', () => {
  it('opens on double-click', () => {
    const onBegin = vi.fn();
    renderCell({ onBegin });
    fireEvent.doubleClick(screen.getByRole('gridcell'));
    expect(onBegin).toHaveBeenCalledTimes(1);
    expect(document.querySelector('[data-tooltip]')).toBeNull();
  });

  it('renders no input until it is the editing cell — 240 of them is the cost of the alternative', () => {
    renderCell();
    expect(screen.queryByRole('textbox')).toBeNull();
  });

  it('names the field by its column and its row, so edit mode is not just "edit text"', () => {
    renderCell({ editing: true, text: '5 d' });
    expect(screen.getByRole('textbox')).toHaveAccessibleName('Duration, Foundations');
  });

  it('focuses and selects the field so typing replaces the value', () => {
    renderCell({ editing: true, text: '5 d' });
    const input = screen.getByRole<HTMLInputElement>('textbox');
    expect(input).toHaveFocus();
    // A planner pressing F2 to change a duration should type, not clear first.
    expect(input.selectionStart).toBe(0);
    expect(input.selectionEnd).toBe('5 d'.length);
  });

  it('commits on Enter and does not let the row see the key', () => {
    const onCommit = vi.fn();
    const onRowKeyDown = vi.fn();
    render(
      <div role="treegrid">
        <div role="row" tabIndex={-1} onKeyDown={onRowKeyDown}>
          <GanttCell
            value="5 d"
            label="Duration, Foundations"
            colIndex={3}
            width={84}
            gate={open}
            editing
            text="4h"
            onBegin={noop}
            onChange={noop}
            onCommit={onCommit}
            onLeave={() => undefined}
            onTab={() => false}
            onCancel={noop}
          />
        </div>
      </div>,
    );

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
    expect(onCommit).toHaveBeenCalledTimes(1);
    // Enter on a Gantt row activates the row. Committing a cell must not also move the selection
    // out from under the planner.
    expect(onRowKeyDown).not.toHaveBeenCalled();
  });

  it('cancels on Escape and keeps the key away from the window handler', () => {
    const onCancel = vi.fn();
    const onRowKeyDown = vi.fn();
    render(
      <div role="treegrid">
        <div role="row" tabIndex={-1} onKeyDown={onRowKeyDown}>
          <GanttCell
            value="5 d"
            label="Duration, Foundations"
            colIndex={3}
            width={84}
            gate={open}
            editing
            text="4h"
            onBegin={noop}
            onChange={noop}
            onCommit={noop}
            onLeave={() => undefined}
            onTab={() => false}
            onCancel={onCancel}
          />
        </div>
      </div>,
    );

    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Escape' });
    expect(onCancel).toHaveBeenCalled();
    // ADR-0079's rule — an Escape typed into a field belongs to that field — applied to a cell.
    expect(onRowKeyDown).not.toHaveBeenCalled();
  });

  it.each(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])(
    'keeps %s inside the field, so the grid cannot move focus off an unsaved edit',
    (key) => {
      // The M6 accessibility gate's first finding, and a DATA-LOSS path: the grid's handler runs on
      // the bubbled event, so ArrowUp moved focus to another row while the reducer still held this
      // cell as `editing` — orphaning the typed text with no announcement, after which F2 on the
      // new row overwrote it silently.
      const onRowKeyDown = vi.fn();
      render(
        <div role="treegrid">
          <div role="row" tabIndex={-1} onKeyDown={onRowKeyDown}>
            <GanttCell
              value="5 d"
              label="Duration, Foundations"
              colIndex={3}
              width={84}
              gate={open}
              editing
              text="4h"
              onBegin={noop}
              onChange={noop}
              onCommit={noop}
              onLeave={() => undefined}
              onTab={() => false}
              onCancel={noop}
            />
          </div>
        </div>,
      );

      fireEvent.keyDown(screen.getByRole('textbox'), { key });
      expect(onRowKeyDown).not.toHaveBeenCalled();
    },
  );

  it('stops accepting input while the write is in flight, without disabling the field', () => {
    const onChange = vi.fn();
    renderCell({ editing: true, text: '4h', busy: true, onChange });
    const input = screen.getByRole('textbox');
    // readOnly, not disabled: a disabled input drops focus to <body>, which is the ADR-0080 defect
    // and would also silently disable the accelerators bound above it.
    expect(input).toHaveAttribute('readonly');
    expect(input).not.toBeDisabled();
    expect(input).toHaveAttribute('aria-busy', 'true');
    // A readOnly input emits no change event for typed characters — asserting the attribute AND
    // the absent callback keeps this honest if the attribute is ever swapped for a handler guard.
    fireEvent.change(input, { target: { value: '4h9' } });
    expect(onChange).toHaveBeenCalledTimes(0);
  });

  it('describes the field by its refusal and marks it invalid, on the input that has focus', () => {
    renderCell({ editing: true, text: '4h', errorMessage: 'Someone else is editing this plan.' });
    const input = screen.getByRole('textbox');
    // The description lives on the control a screen reader is IN. On the gridcell wrapper it was
    // never read while focus sat in the field (WCAG 3.3.1 / 4.1.2), and the field carried no
    // `aria-invalid` to say anything was wrong at all.
    const describedBy = input.getAttribute('aria-describedby');
    expect(describedBy).toBeTruthy();
    expect(document.getElementById(describedBy!)).toHaveTextContent(
      'Someone else is editing this plan.',
    );
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('gridcell').getAttribute('aria-describedby') ?? '').not.toContain(
      describedBy!,
    );
  });

  it('shows the refusal to a sighted planner, not only to a screen reader', () => {
    renderCell({ editing: true, text: '4h', errorMessage: 'Someone else is editing this plan.' });
    const message = document.getElementById(
      screen.getByRole('textbox').getAttribute('aria-describedby')!,
    )!;
    // `sr-only` is the defect: the planner's text stays in the field with no visible reason.
    expect(message).not.toHaveClass('sr-only');
    expect(message).toHaveTextContent('Someone else is editing this plan.');
  });

  it('marks nothing invalid while there is no refusal', () => {
    renderCell({ editing: true, text: '4h' });
    const input = screen.getByRole('textbox');
    expect(input).not.toHaveAttribute('aria-invalid');
    expect(input).not.toHaveAttribute('aria-describedby');
  });
});

describe('leaving an open cell', () => {
  it('says so when the field loses focus, rather than throwing the text away', () => {
    const onLeave = vi.fn();
    const onCancel = vi.fn();
    renderCell({ editing: true, onLeave, onCancel });
    fireEvent.blur(screen.getByRole('textbox'));
    expect(onLeave).toHaveBeenCalledTimes(1);
    expect(onCancel).not.toHaveBeenCalled();
  });

  it('asks for the next cell on Tab, and saves where there is none', () => {
    const onCommit = vi.fn();
    const onTab = vi.fn(() => true);
    renderCell({ editing: true, onCommit, onTab });
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab', shiftKey: true });
    expect(onTab).toHaveBeenCalledWith(true);
    expect(onCommit).not.toHaveBeenCalled();
    onTab.mockReturnValue(false);
    fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Tab' });
    expect(onCommit).toHaveBeenCalledTimes(1);
  });
});
