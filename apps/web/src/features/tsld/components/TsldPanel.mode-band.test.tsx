import type { ActivitySummary, DependencySummary } from '@repo/types';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useEffect } from 'react';
import { describe, expect, it, vi, type Mock } from 'vitest';

import { useTsldCanvasUiState } from '../toolbar/use-tsld-canvas-ui-state';

import { TsldPanel } from './TsldPanel';

import { anActivity } from '@/test/activity-fixture';

/**
 * The mode band **inside the panel** (ADR-0064 T4), flag-on. The band's own copy is covered by
 * `CanvasModeBand.test.tsx`; what matters here is that the panel derives the statement from the
 * mode the canvas actually obeys, and that nothing armed renders nothing.
 *
 * The flag-off half is the rollback contract and lives in `TsldPanel.mode-band-off.test.tsx`.
 */
const announceSpy = vi.fn();
vi.mock('@/components/ui/announcer', () => ({ useAnnounce: () => announceSpy }));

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

const A = activity('a', 'Set out', 0);
const B = activity('b', 'Reinforce', 1);

function Harness({
  arm,
  activities = [A, B],
  canEdit = true,
  reportsProgress = true,
  scheduleRefusal,
  onLink,
  onOpenLogic,
  onUndoLastEdit,
  recalcHold,
}: {
  arm: 'select' | 'add-activity' | 'link' | 'loe' | 'marquee';
  activities?: ActivitySummary[];
  canEdit?: boolean;
  /** `false` with `canEdit` false is a Viewer: the role that can change nothing. */
  reportsProgress?: boolean;
  scheduleRefusal?: (action: string) => string | null;
  onLink?: React.ComponentProps<typeof TsldPanel>['onLink'];
  onOpenLogic?: (activity: ActivitySummary) => void;
  onUndoLastEdit?: () => void;
  recalcHold?: React.ComponentProps<typeof TsldPanel>['recalcHold'];
}): React.ReactElement {
  const canvasUi = useTsldCanvasUiState();
  useEffect(() => {
    canvasUi.setMode(arm);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- arm once on mount
  }, []);
  return (
    <>
      {/* Lets a test start a FRESH arming of a tool — the state the stale-confirmation
          regression below is about. Nothing in the panel exposes this from outside. */}
      <button type="button" onClick={() => canvasUi.setMode('link')}>
        re-arm link
      </button>
      {/* Arms the ONE tool whose statement survives M2's withdrawal, from outside the panel. It is
          what makes the dock's precedence testable at all: a conflict has to compete with a strip
          that actually paints, and `adding` / `loe` / `linking` no longer do. */}
      <button type="button" onClick={() => canvasUi.setMode('marquee')}>
        arm marquee
      </button>
      <TsldPanel
        activities={activities}
        dependencies={NO_DEPS}
        dataDate="2026-01-01"
        canEdit={canEdit}
        canReportProgress={reportsProgress}
        {...(scheduleRefusal ? { scheduleRefusal } : {})}
        canvasUi={canvasUi}
        onCreate={() => Promise.resolve({ recalcConflict: null })}
        {...(onLink ? { onLink } : {})}
        {...(onOpenLogic ? { onOpenLogic } : {})}
        {...(onUndoLastEdit ? { onUndoLastEdit } : {})}
        {...(recalcHold ? { recalcHold } : {})}
        fill
      />
    </>
  );
}

describe('TsldPanel — mode statement band (flag on)', () => {
  it('says nothing in select mode', () => {
    render(<Harness arm="select" />);
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
  });

  /**
   * **The band states a mode only where the trigger does not** (`docs/specs/foot-row/spec.md` D3).
   *
   * These three cases asserted the opposite until 2026-08-26 — the band stated all three of these
   * tools — and the assertions are rewritten rather than deleted, because the change is a decision
   * about which statements earn their place and not a reduction in what is covered.
   *
   * `add-activity`, `loe` and `link` are **withdrawn**: `AddActivityControl` swaps its visible label
   * to `Adding ${type}` / `Pick start driver` / `Pick finish driver`
   * (`tsld-toolbar-items.tsx:622-628`) and `LinkControl` to `Linking · FS` (`:820`), both with a
   * pressed state — so the band restated a fact already on the control the planner had just
   * pressed. The instruction each also carried moves onto that trigger as a described `sr-only`
   * sibling.
   */
  it.each(['add-activity', 'link', 'loe'] as const)(
    'withdraws the band for the %s tool, whose trigger already states it',
    (arm) => {
      render(<Harness arm={arm} />);
      expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
    },
  );

  /**
   * **`marquee` is KEPT, and it is the discriminating case.** `marquee-select` is a plain
   * `ToolbarButton` whose label stays `Select` when armed (`tsld-toolbar-items.tsx:2558-2573`) —
   * only the pressed wash changes. So there is no restated text anywhere, and the band is the only
   * place a sighted planner learns that a sweep is armed rather than plain selection.
   *
   * Without this case the three above would pass equally against a change that deleted the band
   * outright, which is the ADR-0093 shape: a green suite that cannot tell "the duplication is gone"
   * from "the capability is gone".
   */
  it('keeps the band for the marquee tool, whose trigger does not restate it', () => {
    render(<Harness arm="marquee" />);
    expect(screen.getByTestId('canvas-mode-band')).toHaveTextContent(/^Select · drag across bars/);
  });

  it('disappears again when the tool disarms', () => {
    render(<Harness arm="marquee" />);
    expect(screen.getByTestId('canvas-mode-band')).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
  });
});

describe('TsldPanel — keyboard pick parity for the Link tool (T6)', () => {
  it('Enter picks the predecessor, then commits on a different activity', () => {
    const onLink = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness arm="link" onLink={onLink} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.focus(listbox); // default-selects A
    fireEvent.keyDown(listbox, { key: 'Enter' }); // picks A as predecessor
    expect(onLink, 'the first Enter picks; it must not commit').not.toHaveBeenCalled();
    expect(screen.getByTestId('canvas-mode-band')).toHaveTextContent(
      'Linking FS from “Set out” · click the successor',
    );

    fireEvent.keyDown(listbox, { key: 'ArrowDown' }); // → B
    fireEvent.keyDown(listbox, { key: 'Enter' }); // commits
    expect(onLink).toHaveBeenCalledExactlyOnceWith({
      predecessorId: 'a',
      successorId: 'b',
      type: 'FS',
    });
  });

  it('rejects re-picking the same activity as both endpoints', () => {
    const onLink = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness arm="link" onLink={onLink} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(onLink).not.toHaveBeenCalled();
    expect(announceSpy).toHaveBeenCalledWith(
      'That’s the predecessor — pick a different activity as the successor.',
    );
  });

  it('leaves Enter alone outside link mode — it still opens the Logic tab', () => {
    const onOpenLogic = vi.fn();
    const onLink = vi.fn();
    render(<Harness arm="select" onLink={onLink} onOpenLogic={onOpenLogic} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    // Stealing Enter from the Logic path would remove a capability to add one.
    expect(onOpenLogic).toHaveBeenCalledOnce();
    expect(onLink).not.toHaveBeenCalled();
  });
});

describe('TsldPanel — canvas empty state (T9)', () => {
  it('names the first gesture on an empty plan, and arms Add', () => {
    render(<Harness arm="select" activities={[]} />);
    const draw = screen.getByRole('button', { name: 'Draw the first activity' });
    expect(screen.getByTestId('canvas-empty-state')).toHaveTextContent(
      'This plan has no activities yet.',
    );
    fireEvent.click(draw);
    // The notice yielding IS the feedback here now: with `adding` withdrawn (D3) the band no longer
    // renders, and what tells the planner the tool armed is the trigger, which this harness does
    // not mount. Asserting the notice's absence keeps the case about the thing it names — arming —
    // rather than about a band that is no longer this state's carrier.
    expect(screen.queryByTestId('canvas-empty-state')).not.toBeInTheDocument();
  });

  it('shades the affordance with a reason without the pen, rather than hiding it', () => {
    render(<Harness arm="select" activities={[]} canEdit={false} />);
    const draw = screen.getByRole('button', { name: 'Draw the first activity' });
    // Hidden, a Viewer cannot tell "the plan is empty" from "I am not allowed" (ADR-0062 M6).
    expect(draw).toHaveAttribute('aria-disabled', 'true');
    const reason = document.getElementById(draw.getAttribute('aria-describedby') ?? '');
    expect(reason).toHaveTextContent('Start editing to add activities.');
    // Visible to a sighted pointer user too (#462): not hidden from sight, and not inside anything that is.
    expect(reason?.closest('.sr-only')).toBeNull();
    fireEvent.click(draw);
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
  });

  it('gives the host’s reason, not a fixed sentence, so a colleague’s edit or a role is named truthfully', () => {
    render(
      <Harness
        arm="select"
        activities={[]}
        canEdit={false}
        scheduleRefusal={(action) => `Your role cannot ${action}.`}
      />,
    );
    const draw = screen.getByRole('button', { name: 'Draw the first activity' });
    const reason = document.getElementById(draw.getAttribute('aria-describedby') ?? '');
    expect(reason).toHaveTextContent('Your role cannot add activities.');
    expect(screen.getByTestId('canvas-empty-state')).not.toHaveTextContent('Start editing');
  });

  it('asks the host for the ask form, and the button is described by the sentence it returns', () => {
    const scheduleRefusal = vi.fn((action: string, form?: 'reason' | 'ask') =>
      form === 'ask' ? `Ask a Planner to ${action}.` : `Your role cannot ${action}.`,
    );
    render(
      <Harness arm="select" activities={[]} canEdit={false} scheduleRefusal={scheduleRefusal} />,
    );
    expect(scheduleRefusal).toHaveBeenCalledWith('add activities', 'ask');
    const draw = screen.getByRole('button', { name: 'Draw the first activity' });
    const reason = document.getElementById(draw.getAttribute('aria-describedby') ?? '');
    expect(reason).toHaveTextContent('Ask a Planner to add activities.');
    expect(reason?.closest('.sr-only')).toBeNull();
    expect(screen.getByTestId('canvas-empty-state')).toHaveTextContent(
      'This plan has no activities yet. Ask a Planner to add activities.',
    );
  });

  it('tells a Viewer who can help, and offers no button that will never work', () => {
    render(
      <Harness
        arm="select"
        activities={[]}
        canEdit={false}
        reportsProgress={false}
        scheduleRefusal={(action) => `Ask a Planner to ${action}.`}
      />,
    );
    expect(screen.getByTestId('canvas-empty-state')).toHaveTextContent(
      'This plan has no activities yet. Ask a Planner to add activities.',
    );
    expect(screen.queryByRole('button', { name: 'Draw the first activity' })).toBeNull();
  });

  it('says nothing once the plan has any activity at all', () => {
    render(<Harness arm="select" />);
    expect(screen.queryByTestId('canvas-empty-state')).not.toBeInTheDocument();
  });

  /**
   * **One instruction at a time** (the epic's M3). Pressing "Draw the first activity" arms the tool
   * and the band starts telling the planner what to do next — but the notice stayed up, still
   * offering the button they had just pressed. Two strips above the same empty canvas, giving
   * different instructions, one of them already obeyed.
   */
  it('yields the empty-plan notice to the armed tool, and takes it back on disarm', () => {
    render(<Harness arm="select" activities={[]} />);
    expect(screen.getByTestId('canvas-empty-state')).toBeInTheDocument();
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Draw the first activity' }));
    expect(screen.queryByTestId('canvas-empty-state')).not.toBeInTheDocument();

    // Both directions: disarming must give the notice back, or an empty plan whose tool was
    // cancelled would offer no way in at all.
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('canvas-empty-state')).toBeInTheDocument();
  });

  /**
   * **The handoff must not strand focus** (WCAG 2.4.3, the M6 gate finding). Yielding the notice to
   * the armed tool (the test above) unmounts the very button the planner just pressed — and the mode
   * band deliberately renders no focusable element for the `adding` statement. So focus reverted to
   * `<body>` and the next Tab restarted from the top of the document, on a brand-new empty plan:
   * the one screen the epic exists to make self-explanatory.
   *
   * The listbox is the destination because it is where drawing is next operated from, and it is the
   * pattern already in the file (the Next-conflict cycle focuses it the same way).
   */
  it('hands focus to the diagram listbox rather than stranding it on the unmounted button', () => {
    render(<Harness arm="select" activities={[]} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.click(screen.getByRole('button', { name: 'Draw the first activity' }));
    expect(document.activeElement).not.toBe(document.body);
    expect(document.activeElement).toBe(listbox);

    // The disarm direction: Escape gives the notice back, and focus must still be somewhere the
    // keyboard can carry on from — NOT pulled back to the restored button, which would be a focus
    // move the planner did not ask for (Escape can be pressed from anywhere).
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('canvas-empty-state')).toBeInTheDocument();
    expect(document.activeElement).toBe(listbox);
  });

  /**
   * The other half of the same rule: a focus move with no user gesture behind it is its own defect.
   * Arming the tool from anywhere else (the toolbar, a shortcut) must leave focus where the planner
   * put it — only the notice button's own click owns the handoff.
   */
  it('does not steal focus when the tool is armed from somewhere else', () => {
    render(<Harness arm="select" activities={[]} />);
    const elsewhere = screen.getByRole('button', { name: 're-arm link' });
    elsewhere.focus();

    fireEvent.click(elsewhere); // arms `link` from outside the notice
    // Armed is observable here as the notice yielding — `link`'s band is withdrawn (D3).
    expect(screen.queryByTestId('canvas-empty-state')).not.toBeInTheDocument();
    expect(document.activeElement).toBe(elsewhere);
  });
});

/**
 * **The Add statement describes the gesture the armed type actually wants** (the epic's M3). The
 * band and the announcement are the same string by construction (`modeStatementText`), and this
 * proves it at the panel, where the type is resolved — the leaf suite cannot see `ActivityType`.
 */
describe('TsldPanel — the Add statement is gesture-accurate', () => {
  it('announces drag-or-click for a task, now that nothing paints it', () => {
    announceSpy.mockClear();
    render(<Harness arm="add-activity" activities={[]} />);
    // **The announcement is now the only carrier, which makes this case matter MORE than before.**
    // It used to assert the band and the announcement were the same string; with `adding`
    // withdrawn there is no band, and `TsldPanel.tsx:812-837` — never a live region on the band
    // itself — is what a screen-reader user hears. If that broke, nothing else would report it.
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
    expect(announceSpy).toHaveBeenCalledWith(
      'Adding task · drag to set length, or click for a day · Esc to stop',
    );
  });
});

/**
 * **The link confirmation and its Undo** (ADR-0064 T5). The leaf component's own suite proves it
 * calls a passed-in `onUndo`; what was untested is the thing a planner actually does — create a
 * link, read what it says, press Undo. The component review flagged it as the ADR-0062 M6 shape: a
 * feature that reads as covered because a suite with the right name exists.
 */
describe('TsldPanel — the link confirmation names the direction and undoes it (T5)', () => {
  it('states the created link, then hands the Undo back to the host', async () => {
    const onLink = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    const onUndoLastEdit = vi.fn();
    render(<Harness arm="link" onLink={onLink} onUndoLastEdit={onUndoLastEdit} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' }); // picks A
    fireEvent.keyDown(listbox, { key: 'ArrowDown' }); // → B
    fireEvent.keyDown(listbox, { key: 'Enter' }); // commits

    // The direction is the whole point of the sentence — "linked" without it is what the planner
    // could not verify in the driving session that opened this epic.
    // **`findByTestId` is the RIGHT wait now, and the comment it replaces explains why.** It used
    // to read: "`findByTestId` is the WRONG wait here and it flaked in CI: the band is already on
    // screen saying 'Linking FS · click the predecessor', so the query resolves on the first tick".
    // That was true, and withdrawing the `linking` statement (D3) removes its cause — the band no
    // longer exists until the confirmation, so waiting for the element IS waiting for the sentence.
    const band = await screen.findByTestId('canvas-mode-band');
    expect(band).toHaveTextContent('Linked “Set out” → “Reinforce” (FS).');

    fireEvent.click(within(band).getByRole('button', { name: 'Undo' }));
    expect(onUndoLastEdit).toHaveBeenCalledOnce();
  });

  it('does not replay the confirmation the next time the tool is armed', async () => {
    // THE regression. `lastLink` used to be guarded by an `atMode` field that was always `'link'`
    // and only read inside a `mode === 'link'` branch — a condition that could never be false. So
    // once a planner had made one link, every later arming replayed "Linked A → B" beside an Undo
    // bound to the top of the command stack, which by then was a different, more recent edit.
    const onLink = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness arm="link" onLink={onLink} onUndoLastEdit={vi.fn()} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' });
    // Same wrong-wait as above — it had simply not lost the race yet. Fixed in step with it, since
    // a flake fixed on one of two identical call sites is a flake that comes back.
    await waitFor(() =>
      expect(screen.getByTestId('canvas-mode-band')).toHaveTextContent('Linked “Set out”'),
    );

    fireEvent.keyDown(window, { key: 'Escape' }); // disarm
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();

    // Re-arm: a fresh session, so the confirmation must not come back. This asserted that the band
    // PROMPTED instead ("Linking FS · click the predecessor") until `linking` was withdrawn (D3);
    // now the correct outcome is no band at all, which is the stronger claim — and it is still
    // discriminating rather than vacuous, because the `waitFor` above already proved the band
    // appears for the confirmation and the Escape below proved it goes away.
    fireEvent.click(screen.getByRole('button', { name: 're-arm link' }));
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
    // …and therefore no Undo, which is the half that could have discarded the wrong edit.
    expect(screen.queryByRole('button', { name: 'Undo' })).not.toBeInTheDocument();
  });

  it('says nothing when the API rejected the link', async () => {
    // A cycle or duplicate resolves `applied: false`. Announcing a link that does not exist is
    // worse than announcing nothing.
    const onLink = vi
      .fn()
      .mockResolvedValue({ applied: false, conflict: 'That would make a loop.' });
    render(<Harness arm="link" onLink={onLink} onUndoLastEdit={vi.fn()} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' });
    await waitFor(() => expect(onLink).toHaveBeenCalled());
    // No band at all: `linking` is withdrawn (D3) and no confirmation was earned, so there is
    // nothing to say. This read `queryByTestId(...)).not.toHaveTextContent('Linked')`, which now
    // passes a null to a matcher that needs an element — a test that would fail for the right
    // outcome.
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();
  });
});

/**
 * **The recalculation hold** (ADR-0064 T7), at the composition rather than the hook.
 *
 * `use-plan-auto-recalc.test.ts` covers the token API thoroughly; what had no fast test is that the
 * PANEL takes exactly one hold while a pick is open and releases it on every exit path. The epic's
 * own framing is why that matters: a leaked hold does not fail loudly — the plan's dates simply
 * stop updating for the rest of the session.
 */
describe('TsldPanel — recalculation quiescence while a pick is open (T7)', () => {
  function seam(): {
    hold: Mock<(token: symbol) => void>;
    release: Mock<(token: symbol) => void>;
  } {
    return { hold: vi.fn<(token: symbol) => void>(), release: vi.fn<(token: symbol) => void>() };
  }

  it('holds while the pick is open and releases when it commits', async () => {
    const recalcHold = seam();
    const onLink = vi.fn().mockResolvedValue({ applied: true, conflict: null });
    render(<Harness arm="link" onLink={onLink} recalcHold={recalcHold} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    expect(recalcHold.hold, 'nothing is held before a pick opens').not.toHaveBeenCalled();
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' }); // opens the pick
    expect(recalcHold.hold).toHaveBeenCalledOnce();
    expect(recalcHold.release).not.toHaveBeenCalled();

    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' }); // commits
    await waitFor(() => expect(recalcHold.release).toHaveBeenCalledOnce());
    // Same token both ways: a mismatched release would silently free someone else's hold.
    expect(recalcHold.release.mock.calls[0]?.[0]).toBe(recalcHold.hold.mock.calls[0]?.[0]);
  });

  it('releases when the tool is disarmed mid-pick', () => {
    const recalcHold = seam();
    render(<Harness arm="link" onLink={vi.fn()} recalcHold={recalcHold} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(recalcHold.hold).toHaveBeenCalledOnce();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(recalcHold.release).toHaveBeenCalledOnce();
  });

  it('releases on unmount — the exit path nobody remembers', () => {
    const recalcHold = seam();
    const { unmount } = render(<Harness arm="link" onLink={vi.fn()} recalcHold={recalcHold} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });
    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' });
    expect(recalcHold.hold).toHaveBeenCalledOnce();
    unmount();
    expect(recalcHold.release).toHaveBeenCalledOnce();
  });
});

/**
 * **The dock's precedence policy** (`docs/specs/foot-row/spec.md` D7, foot-row epic M5).
 *
 * At most one transient strip. The dock hosts five things and three of them — the conflict banner,
 * the armed-tool statement and the empty-plan notice — were each guarded only against their own
 * absence, so all three could paint at once. `canvas-dock.tsx:87` had already fixed the one
 * exception somebody noticed (the plural selection bar replaces the singular one); this
 * generalises it.
 *
 * The withdrawn alternative was a WIDTH budget. It could not have worked: a confirmation carries
 * two activity names and a conflict banner grows to its message, so "do they fit" is unbounded.
 * A precedence decided at source is bounded by construction, which is why it can be asserted here
 * at all.
 */
describe('TsldPanel — the dock shows at most one transient strip', () => {
  it('yields the empty-plan notice to an armed tool, and takes it back', () => {
    render(<Harness arm="select" activities={[]} />);
    expect(screen.getByTestId('canvas-empty-state')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Draw the first activity' }));
    expect(screen.queryByTestId('canvas-empty-state')).not.toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.getByTestId('canvas-empty-state')).toBeInTheDocument();
  });

  /**
   * **A conflict outranks the mode band, and this is the case that discriminates.**
   *
   * The first version of this suite drove `marquee` on an empty plan and asserted the notice was
   * suppressed — and it passed with the policy removed, because `mode === 'select'` had already
   * excluded the notice one line above. A test of a guard that the guard's absence cannot fail is
   * no test at all, and finding it also found dead code: `!modeStatement` inside a
   * `mode === 'select'` branch can never be false.
   *
   * A refused link is the cheapest real conflict — `onLink` resolving `applied: false` sets the
   * banner — and it leaves the Link tool armed, so both strips genuinely compete for the row.
   */
  it('shows a conflict banner and withdraws the mode band', async () => {
    const onLink = vi
      .fn()
      .mockResolvedValue({ applied: false, conflict: 'That would make a loop.' });
    render(<Harness arm="link" onLink={onLink} />);
    const listbox = screen.getByRole('listbox', { name: 'Activities in the diagram' });

    fireEvent.focus(listbox);
    fireEvent.keyDown(listbox, { key: 'Enter' }); // picks A — `linkPicking`, which KEEPS its band
    expect(screen.getByTestId('canvas-mode-band')).toHaveTextContent(/click the successor/);

    fireEvent.keyDown(listbox, { key: 'ArrowDown' });
    fireEvent.keyDown(listbox, { key: 'Enter' }); // commits, and is refused

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent('That would make a loop.'),
    );

    // **Now arm the one tool whose statement survives.** Without this the case is vacuous — a
    // refused link leaves `linking`, which M2 withdrew, so the band is absent for a reason that
    // has nothing to do with precedence. Two earlier versions of this case passed with the guard
    // removed for exactly that reason, which is how the dead `!modeStatement` condition beside it
    // was found. This assertion is the only one in the suite that goes red without the guard.
    fireEvent.click(screen.getByRole('button', { name: 'arm marquee' }));
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByTestId('canvas-mode-band')).not.toBeInTheDocument();

    // **The suppression is recoverable, and that is a claim the precedence comment makes.** The
    // component gate pointed out that this policy can also hide the `linked` confirmation, which
    // carries an `Undo` BUTTON rather than a sentence — a materially worse cost than the one the
    // comment named. It is accepted partly because nothing is destroyed: `modeStatement` is derived
    // and the gate is a render-time ternary, so dismissing the banner brings the strip straight
    // back. Asserted rather than reasoned, because "it is derived" is exactly the kind of sentence
    // that stays in a file after the derivation moves.
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByTestId('canvas-mode-band')).toHaveTextContent(/Select · drag across bars/);
  });
});
