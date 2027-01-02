import { Dialog } from '@/components/ui/dialog';
import { isApplePlatform } from '@/features/undo-redo';
import type { PlanViewMode } from '@/lib/plan-view-mode';

interface Shortcut {
  keys: string;
  action: string;
}

const READ_SHORTCUTS: readonly Shortcut[] = [
  { keys: '↑ / ↓', action: 'Previous / next activity' },
  { keys: 'Home / End', action: 'First / last activity' },
  { keys: '[ / ]', action: 'Jump to the driving predecessor / successor (then trace the path)' },
  { keys: 'Enter', action: 'Open the logic (dependency) editor' },
  {
    keys: 'Double-click (a bar)',
    action:
      'Edit its duration and progress beside the bar; “All details…” there opens the full editor',
  },
  {
    keys: 'Right-click (a bar)',
    action: 'Open its actions as a menu',
  },
  { keys: '?', action: 'Show this help' },
  { keys: 'Esc', action: 'Disarm the current tool, cancel a gesture, or close a popover' },
];

/**
 * Multi-select bindings (`docs/specs/canvas-multi-select/` M3-T1) — **Space is rebound**, so its
 * old entry is removed above rather than duplicated. A sheet that lists Space twice, doing two
 * different things, is worse than one that lists neither.
 *
 * The Cmd / Ctrl + drag row is where "Ctrl to add" went when the armed Select band's sentence was
 * shortened to fit one line (`CanvasModeBand.tsx`, 2026-11-13); the Select button's tooltip says it too.
 */
const MULTI_SELECT_SHORTCUTS: readonly Shortcut[] = [
  { keys: 'Space', action: 'Add / remove the focused activity from the selection' },
  { keys: 'i', action: 'Announce logic ties and driving detail for the focused activity' },
  { keys: 'Shift + ↑ / ↓', action: 'Extend the selection to the previous / next activity' },
  { keys: 'Cmd / Ctrl + A', action: 'Select every activity' },
  { keys: 'Esc', action: 'Clear the selection (after closing any armed tool)' },
  {
    keys: 'Cmd / Ctrl + drag on the diagram',
    action: 'Draw a box that adds to the selection, without pressing Select',
  },
];

const EDIT_SHORTCUTS: readonly Shortcut[] = [
  {
    keys: 'Alt + ↑ / ↓',
    action: 'Move the activity up / down one lane',
  },
  {
    keys: 'Alt + ← / →',
    action:
      'Nudge the start — of the activity or every selected activity — one day earlier / later (recalculates)',
  },
  {
    keys: 'Alt + arrows, cursor in a selection',
    action: 'Move every selected activity by the same step',
  },
  {
    keys: 'Delete / Backspace (in the diagram)',
    action: 'Delete the selected activity or activities (asks first; Undo restores them)',
  },
  {
    keys: 'n',
    action: 'Create an activity in the focused lane and start (uses the armed Add type)',
  },
  /**
   * **A pointer gesture in a keyboard sheet, and it is here because withdrawing a statement moved
   * where a capability lives** (foot-row epic M7, ux gate B2).
   *
   * The Add tool's armed statement used to read "drag on the diagram to draw its length, **or click
   * for one day**". `CanvasModeBand.tsx` records that clause as documenting a shortcut written down
   * nowhere else — which is why ADR-0113 kept it when it trimmed the rest of that sentence. This
   * epic then withdrew the whole `adding` statement (the trigger restates the mode), and the
   * remainder moved onto the trigger as an `sr-only` `primaryDescription`. That is the right channel
   * for an AT user and reaches **nobody** driving with a mouse and sighted eyes, who is exactly the
   * planner the gesture is for: strictly less access than before the epic.
   *
   * So it lands here instead. A gesture in a shortcuts sheet is a stretch, and a capability
   * reachable from nowhere is not a trade-off.
   */
  {
    keys: 'Click (Add armed)',
    action: 'Place a one-day activity instead of dragging out its length',
  },
  {
    keys: 'Drag from bar to bar (Link on)',
    action: 'Link the two; clicking one and then the other does the same',
  },
  {
    keys: 'Click (a link)',
    action: 'Change its type or lag, or remove it',
  },
];

/**
 * Direct-manipulation accelerators (ADR-0052 M2) — appended to the Edit list.
 * No collision: plain `←/→` are unused in the listbox and the start-day nudge is `Alt`-chorded.
 */
const DIRECT_MANIPULATION_SHORTCUTS: readonly Shortcut[] = [
  { keys: 'Shift + ← / →', action: 'Shorten / lengthen the duration one day (recalculates)' },
];

/**
 * Search-navigation accelerators (`docs/specs/canvas-search-navigation/` M2-T3).
 * These are the only shortcuts in the sheet that act on a **focused field** rather than the canvas,
 * which is why they say so: a planner reading the list needs to know where to press them.
 */
const SEARCH_NAV_SHORTCUTS: readonly Shortcut[] = [
  { keys: 'Enter (in Search)', action: 'Go to the next matching activity' },
  { keys: 'Shift + Enter (in Search)', action: 'Go to the previous matching activity' },
];

/**
 * Undo/redo accelerators (ADR-0048 M3.2) — appended to the Edit list. Keys are written for the platform
 * (undo-redo M5): ⌘Z / ⇧⌘Z on a Mac, Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z elsewhere. They work wherever focus
 * is in the plan — including on the page itself — except inside a text box, where Ctrl/⌘+Z undoes
 * the typing instead; the sheet says so, because that exception is the one planners ask about.
 */
function undoRedoShortcuts(apple: boolean): readonly Shortcut[] {
  return [
    {
      keys: apple ? '⌘Z' : 'Ctrl + Z',
      action: 'Undo the last edit — what it did shows under the plan',
    },
    {
      keys: apple ? '⇧⌘Z' : 'Ctrl + Y  ·  Ctrl + Shift + Z',
      action: 'Redo — what it did shows under the plan',
    },
    {
      keys: apple ? '⌘Z (in a text box)' : 'Ctrl + Z (in a text box)',
      action: 'Undo your typing, not the plan',
    },
  ];
}

/**
 * **The Gantt's own bindings** (`docs/TECH_DEBT.md` #137).
 *
 * ADR-0095 gave that view F2, Enter, Escape, Tab-to-commit, `Alt+←/→` and `Shift+←/→`, and there
 * was **nowhere documenting them**: this sheet was mounted inside `TsldPanel`, which the Gantt does
 * not render, so the `?` binding and the account-menu item set a state nothing drew. The M6 ux gate
 * found the dead control and deliberately did not patch it, because opening a sheet of CANVAS
 * bindings in the Gantt answers the wrong question. This is the other half.
 *
 * Deliberately NOT merged into one list. The two views share key NAMES and not meanings — `Enter`
 * opens the logic editor on the canvas and commits a cell edit here — so a combined sheet would
 * have to qualify half its rows with "(in the diagram)", which is a sheet nobody finishes reading.
 */
/**
 * The minimap group's own contract (ADR-0100 M3; M4 ux gate — arrows/Home/End take a THIRD
 * meaning here, distinct from the listbox's "first/last activity" and the Gantt's "first/last
 * row", which is exactly what this sheet exists to keep straight). Shown whenever the diagram
 * sections show: the panel itself is toggleable, but a sheet that appears and disappears with a
 * panel teaches nobody.
 */
const MINIMAP_SHORTCUTS: readonly Shortcut[] = [
  { keys: '← / → · ↑ / ↓', action: 'Pan the diagram one page (with the minimap focused)' },
  { keys: 'Home / End', action: 'Jump to the start / end of the plan' },
  { keys: 'Esc', action: 'Cancel a minimap drag, restoring where you were' },
];

const GANTT_READ_SHORTCUTS: readonly Shortcut[] = [
  { keys: '↑ / ↓', action: 'Previous / next row' },
  { keys: 'Home / End', action: 'First / last row' },
  { keys: '← / →', action: 'Collapse / expand a summary row' },
  { keys: '?', action: 'Show this help' },
];

const GANTT_EDIT_SHORTCUTS: readonly Shortcut[] = [
  {
    keys: 'F2  ·  double-click',
    action:
      'F2 edits the first editable cell on the row (Activity); double-click the cell you want',
  },
  { keys: 'Shift + F2', action: 'Choose the focused row’s swimlane (when the plan has swimlanes)' },
  { keys: 'Enter', action: 'Commit the cell edit' },
  { keys: 'Tab', action: 'Commit and move to the next cell' },
  { keys: 'Esc', action: 'Discard the cell edit' },
  { keys: 'Alt + ← / →', action: 'Move the bar one day earlier / later (recalculates)' },
  { keys: 'Shift + ← / →', action: 'Shorten / lengthen the bar one day (recalculates)' },
  {
    keys: 'F2 on the Start cell (or double-click it)',
    action: 'Change the start, keeping the finish — or drag the left end of the bar',
  },
];

/**
 * **Touch gestures — every row names a gesture the code implements, with its evidence beside it**
 * (`docs/specs/long-press-hint/` §2.5, CLAUDE.md §19.11). The diagram canvas contributes none:
 * `features/tsld` has no `pointerType` branch, so nothing there behaves differently for a finger
 * than for a mouse, and a row would invent a gesture (ADR-0076).
 */
const TOUCH_SHORTCUTS: readonly Shortcut[] = [
  {
    // `components/ui/tooltip.tsx` — `TOOLTIP_LONG_PRESS_MS`; the click a released long-press
    // would fire is swallowed in `onClickCapture`. Worded "icon button" because every icon-only
    // control names itself through `useTooltip` (ADR-0117); some text controls carry a tooltip
    // too, but the sheet claims only the case that is always true.

    keys: 'Press and hold an icon button',
    action: 'See its name without pressing it. A plain tap still presses it.',
  },
  {
    // `features/navigator/components/HierarchyTree.tsx` — `startLongPress` opens the row menu.
    keys: 'Press and hold an Explorer row',
    action: 'Open its actions',
  },
];

/** Gantt touch rows that need no write permission: the row menu is not a plan write. */
const GANTT_TOUCH_SHORTCUTS: readonly Shortcut[] = [
  {
    // ADR-0177 D3: a touch hold fires `contextmenu`, which opens the row menu
    // (`docs/UX_STANDARDS.md` "Row / node actions"). The handler is the row's (`GanttPanel.tsx`
    // `onContextMenu`), and a bar sits inside the row; `TOUCH_ARM_HINT` says the same of a bar.
    keys: 'Press and hold a row or bar',
    action: 'Open its actions',
  },
];

/**
 * Gantt touch rows that only mean something where bars are editable.
 *
 * **"Double-tap a cell" is deliberately not listed.** `GanttCell` opens its editor on `dblclick`,
 * but it sets no `touch-action: manipulation`, so a browser may spend the second tap on
 * double-tap-to-zoom and never deliver the event. That could not be verified on a device, and a
 * row for a gesture that may not work is the wrong claim ADR-0076 names. List it once the cell
 * declares `manipulation` and a device check has passed.
 */
const GANTT_TOUCH_EDIT_SHORTCUTS: readonly Shortcut[] = [
  {
    // ADR-0177 D2: a finger's bar responds only once selected; `TOUCH_ARM_HINT` in `touch-note.ts`.
    keys: 'Tap a bar, then drag it',
    action: 'Move it',
  },
];

/** One titled block of the sheet — the heading's weight is placed here once, not at every section. */
function SheetSection({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

/**
 * `keys` is for chords, set in mono and capped so a long one wraps at its spaces; `gesture` is for a
 * phrase, which must wrap inside the dialog's `max-w-md` at the 1024 floor (ADR-0179). Neither may
 * widen the dialog.
 */
function ShortcutList({
  items,
  variant = 'keys',
}: {
  items: readonly Shortcut[];
  variant?: 'keys' | 'gesture';
}): React.ReactElement {
  return (
    <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-2 text-sm">
      {items.map((s) => (
        <div key={s.keys} className="contents">
          <dt
            className={
              variant === 'gesture'
                ? // A cap on the term column so the 1fr description keeps room to wrap at 1024 px.
                  'text-muted-foreground max-w-48'
                : // Mono, capped, and free to wrap at spaces: a long chord ("F2 · double-click") used to be nowrap
                  // and squeezed the description into a one-character column at 1024 px.
                  'text-muted-foreground max-w-48 font-mono break-words'
            }
          >
            {s.keys}
          </dt>
          <dd>{s.action}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * The TSLD keyboard-shortcuts reference (M5), opened with `?` from the diagram's activity list.
 * Read shortcuts always show; edit shortcuts appear only when on-canvas editing is enabled. Built
 * on the shared {@link Dialog} (native focus trap + Escape), so it's keyboard-operable by default.
 */
export function PlanShortcutsHelp({
  open,
  onClose,
  editingEnabled,
  view = 'tsld',
}: {
  open: boolean;
  onClose: () => void;
  editingEnabled: boolean;
  /**
   * Which projection the planner is looking at. Defaults to the diagram, so every existing caller
   * is unchanged — and so a host that forgets to pass it shows the canvas sheet rather than an
   * empty one.
   */
  view?: PlanViewMode;
}): React.ReactElement {
  if (view === 'gantt') {
    return (
      <Dialog
        open={open}
        onClose={onClose}
        title="Gantt shortcuts and gestures"
        description="Focus a row in the chart, then use these keys to navigate and edit. Finger gestures are listed under Touch."
      >
        <div className="flex flex-col gap-5">
          <SheetSection title="Navigate">
            <ShortcutList items={GANTT_READ_SHORTCUTS} />
          </SheetSection>
          {editingEnabled ? (
            <SheetSection title="Edit">
              <ShortcutList
                items={[...GANTT_EDIT_SHORTCUTS, ...undoRedoShortcuts(isApplePlatform())]}
              />
            </SheetSection>
          ) : null}
          <SheetSection title="Touch">
            <ShortcutList
              variant="gesture"
              items={[
                ...TOUCH_SHORTCUTS,
                ...GANTT_TOUCH_SHORTCUTS,
                ...(editingEnabled ? GANTT_TOUCH_EDIT_SHORTCUTS : []),
              ]}
            />
          </SheetSection>
        </div>
      </Dialog>
    );
  }
  const editShortcuts = [
    ...EDIT_SHORTCUTS,
    ...DIRECT_MANIPULATION_SHORTCUTS,
    ...SEARCH_NAV_SHORTCUTS,
    ...undoRedoShortcuts(isApplePlatform()),
  ];
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Diagram shortcuts and gestures"
      description="Focus the activity list, then use these keys to navigate and edit. Finger gestures are listed under Touch."
    >
      <div className="flex flex-col gap-5">
        <SheetSection title="Navigate">
          <ShortcutList items={READ_SHORTCUTS} />
        </SheetSection>
        <SheetSection title="Minimap (Diagram viewport ▸ Minimap)">
          <ShortcutList items={MINIMAP_SHORTCUTS} />
        </SheetSection>
        <SheetSection title="Select">
          <ShortcutList items={MULTI_SELECT_SHORTCUTS} />
          {/*
            **What a selection unlocks** (ADR-0090 M5, discharging the M2-T1 obligation).

            M2-T1 moved `Zoom to selection` and `Isolate logic path` from Row 1 to the selection
            bar, and the plan recorded the cost in its own words: *"Afterwards they are absent
            until a bar is selected, and nothing announces that they exist… M3 must check that
            discoverability is not what got optimised away."* M3 did not check it; the M5 ux gate
            found the obligation still open.

            **Omitting them is right** — ADR-0082's discriminator says omit when the action does
            not apply to the object, and "zoom to the selection" does not apply with nothing
            selected. What was lost is not the control but the **teaching**: the shaded state used
            to state the precondition. So the teaching moves here, to the sheet a planner opens to
            learn the canvas, instead of buying it back with pinned width on every plan.

            A sentence rather than `ShortcutList` rows, because these have no keystroke and a
            key column with nothing in it reads as a binding nobody can remember.
          */}
          <p className="text-muted-foreground text-sm">
            Selecting an activity reveals its own action bar on the canvas — including{' '}
            <strong className="text-foreground font-medium">Zoom to selection</strong> and{' '}
            <strong className="text-foreground font-medium">Isolate logic path</strong>, which act
            on what you have selected.
          </p>
        </SheetSection>
        {editingEnabled ? (
          <SheetSection title="Edit">
            <ShortcutList items={editShortcuts} />
          </SheetSection>
        ) : null}
        <SheetSection title="Touch">
          <ShortcutList variant="gesture" items={TOUCH_SHORTCUTS} />
        </SheetSection>
      </div>
    </Dialog>
  );
}
