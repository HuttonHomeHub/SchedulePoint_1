import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';

/**
 * **The canvas dock** — one place at the FOOT of the plan workspace for every transient strip the
 * diagram needs to show: the armed-tool statement, the link confirmation, the singular and plural
 * selection bars, the edit-conflict banner and the empty-plan notice.
 *
 * All six used to be **reserved chrome above the scene**, which was the right call when ADR-0064
 * made it — the alternative on the table then was floating them over the diagram, and a fourth
 * overlay eventually lands on the bar you meant to click. What that decision did not price is that
 * chrome above the scene pushes the scene **down**, and the workspace measured 240 px of chrome
 * against 576 px of canvas at 1646 CSS px before any of these strips is showing. The product owner
 * put it plainly: "the helper text in blue which tells a user what to do is taking up canvas space."
 *
 * The dock keeps ADR-0064's rule intact — nothing overlays the scene — and pays no height for it,
 * because the row it occupies **already exists**: `ActivityPanelCollapsedBar` is a 36 px strip
 * carrying the word "Activities" at one end and an expand button at the other, with the whole width
 * between them empty. A strip in the dock fills that gap. Nothing showing ⇒ the row is exactly what
 * it was.
 *
 * **The fallback is not a courtesy, it is the parity contract.** `CanvasDock` renders its children
 * in place when no outlet has registered — which is what happens in the legacy stacked layout and
 * in every unit test that mounts `TsldPanel` on its own. So this change cannot alter what those
 * suites see, and they go on asserting the same DOM they always did; only the workspace that
 * provides an outlet gets the move. A portal is the mechanism for the same reason the plan toolbar
 * uses one to reach the chrome band (ADR-0055 S2): the shell mounts once and is plan-unaware
 * (ADR-0029), so the diagram cannot render into the shell's row by nesting.
 *
 * It lives in `components/layout/workspace/` rather than inside the tsld feature because two of its
 * three exports are the WORKSPACE's half of the arrangement — the provider that wraps both halves
 * and the outlet the activities row renders. Only `CanvasDock`, the consumer, belongs to the
 * diagram, and a feature may consume an app-level layout component (CLAUDE.md §5) where the shell
 * may not reach into a feature.
 *
 * Tab order improves rather than degrades. The strips previously sat before the canvas and its
 * parallel listbox; docked, they follow both — so a keyboard planner reaches the diagram first and
 * its actions after, which is the order the screen now reads in.
 */
const CanvasDockContext = createContext<{
  element: HTMLElement | null;
  register: (element: HTMLElement) => void;
  unregister: (element: HTMLElement) => void;
}>({ element: null, register: () => undefined, unregister: () => undefined });

/** Wrap the diagram and its dock outlet, so the two can find each other. */
export function CanvasDockProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const register = useCallback((next: HTMLElement) => setElement(next), []);
  // **Clear by identity, never by "an outlet went away".** Exactly one outlet is mounted at a time
  // — the collapsed activities handle's, or the expanded panel header's — and React does not
  // promise to unmount the outgoing one before mounting the incoming one. Both orders have to end
  // in the same place, and only the departing node's identity distinguishes "the outlet I am
  // holding has gone" from "an outlet I already replaced has gone".
  //
  // Two weaker rules were tried and each broke the case the other fixed. Taking a bare `null` at
  // face value empties the dock on roughly half the transitions — the armed-tool statement
  // vanishing when the planner opens the activities list, on the surface it exists to explain.
  // Keeping the held node while `isConnected` inverts the failure: React runs a ref cleanup BEFORE
  // detaching the node, so on a real teardown the guard sees a still-connected element, keeps it,
  // and the strips portal into a node that is about to leave the document — present in no
  // accessibility tree at all, which is worse than absent because nothing looks wrong.
  const unregister = useCallback((gone: HTMLElement) => {
    setElement((prev) => (prev === gone ? null : prev));
  }, []);
  const value = useMemo(() => ({ element, register, unregister }), [element, register, unregister]);
  return <CanvasDockContext.Provider value={value}>{children}</CanvasDockContext.Provider>;
}

/**
 * Where the dock's strips land. Rendered by the workspace inside the row it already pays for.
 *
 * `min-w-0` and `flex-1` rather than a fixed width: the strips are as wide as their content and the
 * row's two fixed ends ("Activities", the expand button) must keep their own space.
 *
 * **It wraps, and that is a correctness rule rather than a layout preference.** Two strips can
 * genuinely want the row at once — an armed tool does not clear the selection, and an edit-conflict
 * banner can arrive on top of either. A single non-wrapping line with `overflow-hidden` would clip
 * the second one silently: the controls stay in the DOM and in the tab order, so Tab can land on a
 * button that is not on the screen, and `overflow: hidden` gives the browser no scrollable box to
 * reveal it in (WCAG 2.4.7). Wrapping grows the row instead, which `min-h-9` on the host already
 * allows for. The commonest collision — the singular and plural selection bars — is removed at
 * source in `TsldPanel`, because ADR-0080 always said the plural bar replaces the singular one.
 */
export function CanvasDockOutlet(): React.ReactElement {
  const { register, unregister } = useContext(CanvasDockContext);
  // React 19's ref-cleanup form, which hands the cleanup the node it was given — the identity
  // `unregister` needs — and suppresses the legacy `ref(null)` call that carries no identity at all.
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      // The `null` branch is the legacy call, which React only makes when the callback returns
      // nothing. It cannot happen alongside the cleanup below, and it carries no identity, so
      // there is nothing safe to do with it — see `unregister`.
      if (node === null) return undefined;
      register(node);
      return () => unregister(node);
    },
    [register, unregister],
  );
  // **`not-empty:min-w-[min(18rem,100%)]`: a strip in the outlet asks for room, or for a line of its own.** The
  // outlet is `flex-1`, which is a ZERO basis, so in the foot row's wrapping line it used to take
  // whatever the facts left — 152 px at 700, where the selection bar stacked into a 356 px column and
  // painted over the facts (retire-single-pane, UX review). With a floor, a row too narrow for both
  // wraps the outlet onto its own full-width line instead. Empty it asks for nothing, so the row's
  // height and the wide layouts are unchanged. 18 rem, not 20: the foot row's content at the 320 px
  // reflow width is 304 px, and a floor above that is a sideways scroll of its own.
  //
  // **A strip that marks itself `data-dock-wide` asks for 36 rem on a finger-sized window**
  // (toolbar-redesign M4 review). The selection bar's twelve 44 px actions wrapped into a 320 px
  // column beside the facts — five lines, 236 px, leaving the diagram 89 px with a conflict selected
  // (`m4-measurement.md` §6). At 36 rem a row too narrow for both wraps the bar onto the line below
  // the facts' own, where the same actions take three lines and 140 px. Only a marked strip asks, so
  // an armed-tool statement or a history result keeps sharing the line with the facts; where the row
  // is wide enough for both (1280 and up) nothing wraps and nothing changes.
  //
  // **From `sm` (40 rem) up only**, because the foot row's content box is 304 px at the 320 px reflow
  // width and a 576 px floor there is a 264 px sideways scroll of the foot row (measured by the
  // narrow-shell journey, which drives 320 and 640 wide on a coarse pointer with a selection open).
  // Below `sm` the floor is the 18 rem one, so the bar takes its own line at the row's full width.
  //
  // **Both floors are `min(<rem>, 100%)`, so a floor can never be wider than the row it sits in**
  // (selection-bar-fit M1, #487). A rem floor doubles with the root size, and where the media queries do
  // not follow the root (the `sm:` rule keeps answering at 640 px while the root is 32 px) the 36 rem
  // floor is 1,152 px in a 747 px row at 1024 x 600: the foot row scrolled sideways and `Edit` and the
  // tail of the bar were off-screen, a control lost to text size (WCAG 1.4.4). Measured in
  // `docs/specs/selection-bar-fit/m0-measurement.md`: the cap changes nothing at 100 % text (the same
  // lines and foot-row height in every one of 284 readings) and removes the overflow at 200 %. A
  // text-only default-font change, which moves the media queries as well, never reached the floor.
  //
  // **A strip that marks itself `data-dock-row` asks for 36 rem on ANY pointer** (placed-bar-follows-link
  // M2, ADR-0216 D8, amendments 1-3). A sentence that must be read whole (the follow-logic offer, which
  // is an answer awaited) cannot be squeezed beside the facts: at 1024 the outlet's share is about 350 px
  // and its two buttons alone take 200 px of it, so no copy could fit. Where 36 rem does not fit beside
  // the facts the outlet takes a line of its own, at a cost of one line (about 50-60 px at 1024, measured
  // in M0d, 1,354 readings). It is a FLOOR and never a content basis: the outlet's basis stays zero, which
  // is the alternative ADR-0187 rejected and M0b re-measured (+94 to +98 px at 1912 with a bar selected).
  // `not-empty:` is in the class so it beats the 18 rem floor by specificity, not by source order.
  // **The two `min(36rem,100%)` literals are one decision** (`data-dock-wide` on a finger, `data-dock-row`
  // on any pointer): a Tailwind class has to be a literal, so a constant cannot carry the value, and
  // `canvas-dock.test.tsx` asserts the two are the same string.
  return (
    <div
      ref={ref}
      // The hook the foot row's slip rule reads (`BASELINE_SLIP_YIELD`): "something is docked here".
      data-dock-outlet=""
      className="ws-sm:pointer-coarse:has-[[data-dock-wide]]:min-w-[min(36rem,100%)] @container/dock flex min-w-0 flex-1 flex-wrap items-center gap-2 not-empty:min-w-[min(18rem,100%)] not-empty:has-[[data-dock-row]]:min-w-[min(36rem,100%)]"
    />
  );
}

/**
 * Render `children` into the dock outlet when one exists, and in place when it does not.
 *
 * `key` is deliberately absent from the portal call: the strips inside are already keyed by what
 * they are, and re-keying on the outlet would unmount and remount a focused control every time the
 * activities panel is expanded or collapsed.
 */
export function CanvasDock({ children }: { children: React.ReactNode }): React.ReactElement | null {
  const { element } = useContext(CanvasDockContext);
  if (element === null) return <>{children}</>;
  return createPortal(children, element);
}
