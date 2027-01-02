import { useEffect, useId, useRef } from 'react';

import type { GanttCellGate } from '../model/cell-gate';

import { useTooltip, type TooltipApi } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/**
 * **One grid cell: text a planner reads, or a field they are typing into.**
 *
 * ## Why the input is not always there
 *
 * A cell renders as **text** until it is the open one. Forty visible rows across six columns is 240
 * controls, and mounting an `<input>` for each would put 240 focusable nodes into a virtualized list
 * whose whole performance argument (ADR-0059) is that the live node count is bounded by the viewport
 * rather than the plan. It would also break that argument *invisibly*: the rows would still be
 * bounded, so the browser-measured row assertion would stay green while the tab order grew by a
 * factor of six.
 *
 * ## Read-only, never `disabled` (ADR-0083)
 *
 * A shut cell keeps its value at full contrast and dims only its chrome, keeps its place in the
 * grid, and carries `aria-readonly` — the ARIA property that exists for exactly this and means
 * something different from `aria-disabled`. Its reason is an `sr-only` sibling linked by
 * `aria-describedby`, not text sitting nearby: a reason a screen-reader user reaches only by
 * chance is a reason that was not given (ADR-0082's ruling, and the correction ADR-0073 C2.5 made
 * to a caveat reachable only by reading serially).
 *
 * That treatment is why the `['--muted', '--foreground']` pair went into
 * `token-contrast.test.ts` **before** this file existed: making a gated field readable removes the
 * 1.4.3 exemption `disabled:opacity-50` relies on, so the value has to clear 4.5:1 on the dimmed
 * fill rather than merely look faded.
 */

export interface GanttCellProps {
  /** What the cell reads when it is not being edited. */
  value: string;
  /**
   * The field's accessible name while it is open — the column AND the row, e.g. "Duration,
   * Foundations".
   *
   * **Required, not optional.** A bare `<input>` inside a `gridcell` has no accessible name at all:
   * a sighted planner reads the column header and the row above it, and a screen-reader user
   * arriving in edit mode is told only "edit text". Making it optional would let a caller ship that
   * silently, which is the shape this register keeps recording.
   */
  label: string;
  /** Column index for `aria-colindex` — the grid's own numbering, 1-based. */
  colIndex: number;
  width: number;
  align?: 'right' | undefined;
  gate: GanttCellGate;
  /** True when this exact cell is open for editing. */
  editing: boolean;
  /** The in-progress text. Only meaningful while `editing`. */
  text: string;
  /** True while the write is in flight — the field stays visible and stops accepting input. */
  busy?: boolean;
  /** Set when the last commit was refused; the planner's text is still in `text`. */
  errorMessage?: string | null;
  onBegin: () => void;
  onChange: (text: string) => void;
  onCommit: () => void;
  /** The field lost focus: save it, leaving focus alone. */
  onLeave: () => void;
  /** Tab, or Shift+Tab. Returns false when there is no cell that way, and the field saves and closes. */
  onTab: (backwards: boolean) => boolean;
  onCancel: () => void;
  /**
   * Hands the panel this cell's "show your reason" function, and withdraws it (`null`) on unmount.
   * The ROW binds it to the cell's identity, so the pair `(activity, column)` never reaches here. F2
   * on a row whose editable cells are all shut uses it: focus is on the row, so the panel cannot ask
   * the cell any other way. Called only while the cell is read-only with a reason.
   */
  registerShow?: ((show: (() => void) | null) => void) | undefined;
  className?: string | undefined;
  /**
   * A leading slot (the name cell's indent and disclosure arrow) drawn before the value AND before
   * the open field, so opening the editor does not move the text left. Additive, one caller, and
   * Gantt-feature-local — not a shared primitive's contract (ADR-0105).
   */
  lead?: React.ReactNode;
  /**
   * A control to show in place of the text input while the cell is open, for a cell that picks from a
   * list rather than types (the swimlane cell, swimlanes M4-T2). It owns its own keys and focus; the
   * cell still supplies the gate, the reason and the refusal; given as a function it is handed the
   * refusal's id (only while a refusal is showing) so the control can be described by it. Additive and Gantt-feature-local.
   */
  /** The chord that opens this cell from the row, named for assistive technology (`aria-keyshortcuts`). */
  keyShortcuts?: string;
  field?: React.ReactNode | ((refusal: { errorId: string | undefined }) => React.ReactNode);
  children?: React.ReactNode;
}

/** Not in jsdom, hence the `?.`. Module-level, so React calls it on mount and not on every render. */
const bringIntoView = (node: HTMLElement | null): void =>
  node?.scrollIntoView?.({ block: 'nearest' });

export function GanttCell({
  value,
  label,
  colIndex,
  width,
  align,
  gate,
  editing,
  text,
  busy = false,
  errorMessage = null,
  onBegin,
  onChange,
  onCommit,
  onLeave,
  onTab,
  onCancel,
  registerShow,
  className,
  lead,
  field: customField,
  keyShortcuts,
  children,
}: GanttCellProps): React.ReactElement {
  const reasonId = useId();
  const errorId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Focus the field when it opens, and select its contents — a planner who pressed F2 to replace a
  // duration should be able to type immediately rather than clear first. Selecting is what a
  // spreadsheet does and is the difference between "5 d" needing one keystroke and needing four.
  useEffect(() => {
    if (!editing) return;
    const input = inputRef.current;
    if (input === null) return;
    input.focus();
    input.select();
  }, [editing]);

  // The refusal belongs to the open field, so it is only shown (and only linked) while one is open.
  const errorShown = editing && errorMessage !== null;

  const field = (typeof customField === 'function'
    ? customField({ errorId: errorShown ? errorId : undefined })
    : customField) ?? (
    <input
      ref={inputRef}
      // ADR-0177 D4's coarse list: the open input is 24 px (`h-6`) and its large-target route
      // is the activity editor. Read by `e2e-workspace-fit`'s coarse sweep.
      data-gantt-coarse-exempt="cell-input"
      value={text}
      readOnly={busy}
      aria-busy={busy || undefined}
      aria-label={label}
      // The refusal is linked and flagged on the INPUT, the control a screen reader is in. It
      // sat on the gridcell wrapper until the ADR-0170 accessibility gate (WCAG 3.3.1 / 4.1.2):
      // a description on the wrapper is not read while focus is in the field, and nothing said
      // the field was invalid. Nothing is announced when it appears — the commit already speaks
      // the refusal through the polite live region (`use-gantt-grid-editing.ts`), which is the
      // only route that reaches a user whose focus is already in the field. `aria-describedby`
      // is read on arrival, so the two never fire for the same event.
      aria-invalid={errorShown || undefined}
      {...(errorShown ? { 'aria-describedby': errorId } : {})}
      className={cn(
        'bg-field text-field-foreground border-input h-6 rounded border px-1',
        lead === undefined ? 'w-full' : 'min-w-0 flex-1',
      )}
      // Guarded as well as `readOnly`. The reducer already drops a `change` while committing, so
      // this is belt-and-braces — but the test that asserted "no callback while busy" failed
      // against the attribute alone: jsdom does not enforce `readOnly` for a programmatic value
      // set, and neither does anything that drives this component other than a real keyboard.
      // Making the assertion true beat weakening it to match.
      onChange={(event) => {
        if (busy) return;
        onChange(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          // Stop the row's own handler seeing it — Enter on a Gantt row activates the row, and
          // committing a cell must not also change the selection out from under the planner.
          event.stopPropagation();
          onCommit();
          return;
        }
        if (event.key === 'Escape') {
          event.preventDefault();
          // Likewise: Escape belongs to the field that is open, which is ADR-0079's rule for
          // the search box applied to a cell. Without this the canvas-era window handler would
          // also disarm a tool the planner never armed.
          event.stopPropagation();
          onCancel();
          return;
        }
        if (event.key === 'Tab') {
          // A spreadsheet's Tab saves and goes to the next cell. At the end of the row it saves and
          // closes, so the next Tab leaves the table and nobody is held in it (WCAG 2.1.2).
          event.preventDefault();
          event.stopPropagation();
          if (!onTab(event.shiftKey)) onCommit();
          return;
        }
        // **Every other navigation key belongs to the field while the field is open.**
        //
        // This was the M6 accessibility gate's first finding and it is a DATA-LOSS path, not a
        // nicety. The grid's own handler runs unconditionally on the bubbled event, so an
        // ArrowLeft meant to move the caret toggled the row's disclosure AND had its default
        // cancelled — and an ArrowUp moved real focus to another row while the reducer still
        // held this cell as `editing`, orphaning the typed text with no announcement. F2 on the
        // new row then overwrote it silently.
        //
        // `stopPropagation` only: the field's own default behaviour (caret movement, selection)
        // is exactly what should happen, so `preventDefault` would trade one broken key for
        // another. Same rule as Enter and Escape above — ADR-0079's "a key typed into a field
        // belongs to that field", which this component applied to two keys and not to six.
        if (
          event.key.startsWith('Arrow') ||
          event.key === 'Home' ||
          event.key === 'End' ||
          event.key === 'PageUp' ||
          event.key === 'PageDown'
        ) {
          event.stopPropagation();
        }
      }}
      // Clicking away saves, as every other table the planner uses does. It used to throw the text away
      // (app review area 5, finding 6). Escape is how to leave without saving.
      onBlur={onLeave}
    />
  );

  const renderCell = (tip?: TooltipApi): React.ReactElement => (
    <div
      role="gridcell"
      aria-colindex={colIndex}
      // `-1`, so the cell is a programmatic focus target and NOT a tab stop. That is the APG
      // treegrid pattern — the grid owns focus and moves it into a cell on demand — and it is what
      // the epic's F2 cell mode needs. It also satisfies `jsx-a11y/interactive-supports-focus`,
      // which correctly refuses a `gridcell` carrying an activation handler with no way to reach it
      // from the keyboard: without this the double-click would be a pointer-only affordance.
      tabIndex={-1}
      // The ARIA property for "you may read this but not change it". Deliberately not
      // `aria-disabled`, which announces the cell as inoperable and is how a value a planner still
      // needs to READ gets treated as decoration.
      aria-readonly={gate.readOnly ? true : undefined}
      // **A sighted planner gets the reason too.** It was `sr-only` alone until the M6 ux gate,
      // which is the mirror of the defect ADR-0082 was written about: a reason nobody can reach.
      // "A summary rolls this up from the activities inside it" is not deducible from a dimmed
      // fill. It was a native `title` until #538, which a keyboard reader and a finger never see;
      // the app's own tip replaces it (hover, double-click, F2) and no `title` rides beside it, or
      // hover would show both (ADR-0204 D3). The `sr-only` span below stays the description.
      {...tip?.triggerProps}
      aria-keyshortcuts={keyShortcuts}
      {...(gate.reason === null ? {} : { 'aria-describedby': reasonId })}
      className={cn(
        'shrink-0 px-2 text-xs',
        // `truncate` clips its children, which would clip the refusal drawn under the field.
        errorShown ? 'relative' : 'truncate',
        align === 'right' && 'text-right tabular-nums',
        // A shut cell is not filled. For a reader who can edit nothing the fill striped the whole table,
        // and it was never what carried the state: `aria-readonly`, the pointer, and the reason shown
        // on hover, double-click and F2 are.
        gate.readOnly && 'cursor-not-allowed',
        className,
      )}
      style={{ width }}
      onDoubleClick={gate.writable ? onBegin : tip ? () => tip.show() : undefined}
    >
      {lead === undefined ? (
        editing ? (
          field
        ) : (
          (children ?? value)
        )
      ) : (
        // One wrapper in both states, so the arrow keeps its DOM identity when the field opens: a
        // press on it blurs the field (cancel) and the same node must still receive the click.
        <div className="flex items-center">
          {lead}
          {editing ? field : <span className="min-w-0 truncate">{children ?? value}</span>}
        </div>
      )}

      {tip?.tooltip}
      {gate.reason === null ? null : (
        <span id={reasonId} className="sr-only">
          {gate.reason}
        </span>
      )}
      {errorShown ? (
        // Visible, not `sr-only`: the planner's text stays in the field and a refusal only a screen
        // reader could read left everybody else with a value that would not save and no reason
        // (WCAG 3.3.1). Drawn under the field so it covers neither the value nor its neighbours.
        <span
          id={errorId}
          // On the last rows the refusal would open below the table's edge.
          ref={bringIntoView}
          className="border-destructive-text bg-background text-destructive-text absolute top-full left-0 z-20 mt-1 w-max max-w-72 rounded border px-2 py-1 text-xs whitespace-normal"
        >
          {errorMessage}
        </span>
      ) : null}
    </div>
  );

  // The tip's hook lives in a child that exists only for a shut cell with a reason, so the writable
  // cells (most of them, most of the time) run no tooltip machinery at all. The trade is that a gate
  // flipping shut/open remounts the cell's `div`; an open field is never in a shut cell, so no
  // typed text is at stake.
  return gate.readOnly && gate.reason !== null ? (
    <ShutCellTip reason={gate.reason} registerShow={registerShow}>
      {renderCell}
    </ShutCellTip>
  ) : (
    renderCell()
  );
}

/**
 * **The reason tip for a shut cell, opened on REQUEST only** (ADR-0204, amended for this cell, #538).
 * A click on a cell selects its row, so the default `reason-echo` — which opens on focus and on every
 * click — would pop a tip on every selection made without the pen. The gestures that try to EDIT and
 * are refused ask for it: a double-click through the render prop, and F2 through `registerShow`.
 */
function ShutCellTip({
  reason,
  registerShow,
  children,
}: {
  reason: string;
  registerShow: ((show: (() => void) | null) => void) | undefined;
  children: (tip: TooltipApi) => React.ReactElement;
}): React.ReactElement {
  const tip = useTooltip({ content: reason, purpose: 'reason-echo', opensOn: 'request' });
  // Bound once: the row hands each cell a binding for its own identity, and a cell is never reused
  // for another. `show` is stable, so this runs on mount and unmount only.
  const registerRef = useRef(registerShow);
  const { show } = tip;
  useEffect(() => {
    const register = registerRef.current;
    register?.(show);
    return () => register?.(null);
  }, [show]);
  return children(tip);
}
