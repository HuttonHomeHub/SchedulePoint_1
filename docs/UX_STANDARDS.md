# UX Standards

> Project-wide UX principles every screen must uphold. These complement the
> visual rules in [`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) and the technical
> patterns in [`FRONTEND_ARCHITECTURE.md`](FRONTEND_ARCHITECTURE.md). The goal:
> SchedulePoint should feel like a polished, trustworthy commercial planning
> tool — the kind of software a planner trusts with a programme they are
> accountable for.

## Core principles

1. **Consistency beats novelty.** The same action looks and behaves the same
   everywhere. Reuse patterns; don't invent per-page interactions.
2. **Clear hierarchy.** Every screen has one obvious primary action and a clear
   visual order (title → key data → secondary detail → actions).
3. **Forgiving.** Prevent errors first (constraints, sensible defaults,
   confirmation for destructive acts); make recovery easy (undo where possible).
4. **Designed for a laptop up, fast-feeling.** Designed at 1280 × 800 to widescreen
   (ADR-0222); below it the plan workspace scales to fit (down to 0.75, never undoing a
   reader's zoom or text size) and every other screen reflows to 320px (ADR-0179).
   Perceived performance is a feature.
5. **Accessible to everyone.** Keyboard and screen-reader users are first-class,
   not an afterthought.
6. **Trustworthy with data.** Numbers, amounts, and dates are precise,
   unambiguous, and never surprising. A planner is accountable for these dates:
   a computed value must never look hand-entered, and a hand-entered one must
   never look computed.
7. **Never move a planner's work silently.** Where the engine disagrees with a
   hand placement, flag it — highlight the conflict, do not auto-correct it
   (ADR-0033). Trust is lost the first time the tool "helpfully" moves something.

## Every page must have

- **A consistent layout** built from the shared, mounted-once app shell — the
  chrome band, the Project Explorer rail, and one workspace region (ADR-0029).
  No bespoke page chrome.
- **A page header** with a title (single `<h1>`), optional breadcrumb for depth,
  and a right-aligned primary action slot.
- **Clear hierarchy** using the type and spacing scales — not ad-hoc sizes.
- **The right surface scope.** Anything inside the chrome band or a panel wraps
  in `<Surface>` so its semantic tokens rebind to that surface's palette
  (ADR-0055). A component must never learn where it is; it must never reach for
  a colour literal to compensate.
- **Intuitive navigation:** current location reflected in the Project Explorer
  and breadcrumbs; back/forward and deep links always work (URL-driven state).
- **Full keyboard support:** logical tab order, visible focus, shortcuts where
  they help (documented, discoverable).
- **Accessibility compliance** to WCAG 2.2 AA (see design system).
- **Responsive behaviour** verified at `sm`, `md`, `lg`, `xl`.
- **Meaningful animation** only — transitions that aid continuity, never
  decoration; reduced-motion honoured.
- **Excellent perceived performance:** skeletons on first load, optimistic UI
  where safe, prefetch on intent, no layout shift.

## State coverage (the "every view" rule)

Every data-driven view explicitly designs **all** of these — a missing state is
a bug:

| State       | Standard                                                            |
| ----------- | ------------------------------------------------------------------- |
| **Loading** | Skeleton matching final layout (first load) / inline busy (actions) |
| **Empty**   | One-line explanation; an icon and an action where each is truthful  |
| **Error**   | Friendly message + retry; never a raw error or blank screen         |
| **Partial** | Show what's available; indicate what's still loading                |
| **Success** | Clear confirmation (toast/inline); update the view optimistically   |

### Loading: the dominant outcome decides (ADR-0202)

A first load draws the shape the **ordinary** outcome will have. Where two or more outcomes are ordinary — an
access check, a route guard — the shape is not known and a spinner is right; so is it for an action or a computation
the reader asked for. Whatever it draws says **one sentence** to assistive technology, never from inside an
`aria-busy` region, and says nothing about whether the thing being loaded exists. See
[`DESIGN_SYSTEM.md`](DESIGN_SYSTEM.md) "Loading states".

### Not everything that renders nothing is an empty state

The Empty row above said "Icon + one-line explanation + primary action" until
2026-09-01, and the primitive it describes has never required either the icon or
the action. That was not pedantry: a required action forces a lie on the case a
Viewer meets most, where the honest answer is that they cannot act and should
ask a Planner, and a button that refuses them is worse than no button
(`components/ui/page/empty-state.tsx`). Both are optional; an icon is usually
wrong at section size.

The sharper failure is the opposite one — dressing something that is **not** an
absence as one. Thirty-four hand-rolled dashed boxes were counted across the app
and **seven were the wrong shape entirely**, including three failed requests
rendered as "nothing found" (a request that errored and a request that succeeded
and found nothing are different facts — ADR-0073 C1) and two permission refusals
wearing an absence's costume. So decide the shape from what the region is
saying, not from the fact that it is blank:

| What the region is saying                                 | Shape                                                                                                                                           |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Nothing exists here yet, and you might create it          | `EmptyState` — `size="page"` for a whole screen, `size="section"` inside a card. `DataTable` frames its own.                                    |
| Nothing matches the filter                                | `EmptyState size="section"` **plus a way back** — the two must never read alike                                                                 |
| Nothing here yet, in a panel or dock where room is scarce | `NoticeStrip emphasis="dashed"`                                                                                                                 |
| You may not see this                                      | `NoticeStrip tone="info" emphasis="solid"` — a refusal names why it is shut (ADR-0082), and solid says the state is settled rather than pending |
| The request failed                                        | The error shape — `role="alert"` and a retry, never a dashed box                                                                                |
| A step has not been taken yet ("choose a file above")     | Prose. Nothing is missing; giving it a frame announces a problem the screen does not have                                                       |
| A settled good outcome ("nothing needs you")              | A sentence. Not a state at all                                                                                                                  |

Enforced by `components/ui/page/empty-state.structural.test.ts`, which fails on a
hand-rolled dashed box outside a one-entry allow-list, and fails again when an
entry stops being needed.

### Where a refusal goes (ADR-0217)

A save the server refused is shown **where the reader pressed Save**, never at the top of a form that may be
scrolled past it. At 1024 × 600 a scope is taller than the pane, so a refusal above the fields is off the screen
and Save seems to do nothing.

| The refusal is…                                | It goes…                                                                                                                  |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| About one field the reader must change         | **On that field**, marked invalid and described by the sentence; focus moves there only from Save (or from nowhere)       |
| About the save as a whole (a version conflict) | **In the save bar** (`ScopeSaveBar`'s `error`), above Save, describing it, scrolled into view, with the way out beside it |
| About the data the form could not load         | Where the data would have been (the error shape with a retry); there is no Save to describe                               |

A refusal **never takes focus into an alert**: the reader's cursor is on Save, and it stays there. It stays until the
reader acts (edits the field, retries or refreshes), and is not also announced by a second live region.

## Interaction standards

- **Feedback within 100ms** for any interaction (press state, focus, spinner).
- **An icon-only control names itself to every input** (ADR-0117): its name appears on hover, on
  keyboard focus, and on a coarse-pointer long-press — via `useTooltip({ purpose: 'name-echo' })`,
  never via `title`, which is hover-only and therefore names the control to a mouse and to nobody
  else. A long-press shows the name **without** firing the command; a tap fires the command and
  shows nothing. **A shaded labelled control says why to every input the same way**
  (ADR-0204): its reason is the tip, via `purpose: 'reason-echo'`, and a press on it —
  which does nothing — opens the tip. The binding `title` discriminator table is in
  [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md) §`useTooltip`. **The product teaches the
  long-press once**: after the first finger touch completes in a plan, a dock strip says so, and
  the help sheet's Touch section lists it for good.
- **Destructive actions** require explicit confirmation (AlertDialog) and use
  the `destructive` intent; prefer reversible actions with undo.
- **A confirmation must name what is actually destroyed — including what the user
  did not select.** If an action cascades, say so and say how much: "Delete the
  summary “X” and the 12 activities below it?" A generic "Delete “X”? You can
  restore it later." on an action that removes a subtree is not a warning, it is
  a reassurance about the wrong thing. Where a non-destructive alternative exists
  (dissolve vs. delete), the confirmation is the right place to point at it.
  Derive the count from data already loaded, and when it is not available say
  what happens without inventing a number — a wrong count is worse than none.
- **A change the product makes on the planner's behalf moves as little as it can,
  says so, and is its own undo step** (ADR-0153). An edit that leaves two activities
  overlapping moves **only the bar that caused it**, to the nearest free row, never
  its neighbour and never the rest of the plan. The move is announced once, shown
  once in the dock with `Undo`, and is the first `Ctrl+Z` — the edit itself is the
  second. The notice goes as soon as anything else is on top of the undo stack, so
  its `Undo` can never reverse an edit its sentence does not describe. A bar the
  planner **moved** onto an occupied row goes on in the direction it was moving; a
  bar the engine **pushed** has no direction, so it takes the nearest free row.
- **Undo and redo show what they did, and say why they did nothing** (undo-redo M1). Every
  press leaves one strip in the dock under the plan, in the diagram and in the Gantt: "Undid
  edit “Excavate”." with **Redo** (and "Redid …" with **Undo**). A success has no live-region role
  — the announcer says it once — withdraws when anything else is on top of the stack, and
  otherwise after 15 s, paused while the pointer or focus is on it. A failure or refusal is
  `role="alert"`, is **not** also announced, and stays until dismissed. `Ctrl+Z` with a step to
  undo but no right to edit (no pen, or the Late-start overlay on) says so instead of doing
  nothing; with nothing to undo the key is left to the browser. The tooltip, accessible name, strip
  and announcement all come from `historyPhrase`, which lower-cases the first letter only, so an
  activity keeps its own capitalisation.
- **Undo and redo work wherever the planner is in the plan, and the browser keeps the text box**
  (undo-redo M5). `Ctrl/Cmd+Z`, `Ctrl/Cmd+Shift+Z` and `Ctrl+Y` run in the diagram and the Gantt,
  including with focus on the page itself after a deselect or a closed dialog. They stand aside
  only where the browser has a native undo to protect — text-type inputs (text, search, number,
  date, time, …), `textarea`, `select` and `contenteditable` — so a checkbox, radio, range or
  button does **not** swallow the key. They are inert under a modal, and an Alt chord (AltGr
  types a character on some layouts) is never an undo. The scope is the plan workspace and the
  page itself — **not** app-shell controls outside the workspace (the navigator tree, the
  header), where the key is left alone. A held key repeats the undo, as it does in every editor;
  that is intended. Tooltips and the shortcuts
  sheet name the platform's own keys (⌘Z / ⇧⌘Z on a Mac; Ctrl+Z / Ctrl+Y elsewhere), and
  `aria-keyshortcuts` lists every chord that works.
- **Recent edits jumps back several steps in one action** (undo-redo M7). A menu button at the end of the
  **Undo, Redo, Recent edits** track (one joined unit, in that order, toolbar-grid M2: arrow keys visit Redo before
  Recent edits because that is the order on screen), named **Recent edits** (not "Undo history": a second control whose name starts "Undo" is
  ambiguous to voice control and to a screen reader), lists the undo steps newest first and then the redo steps. A row
  shows the step's name; past the first it adds a second line saying what else the choice takes
  along ("and the 2 steps after it"), and a screen reader hears "Undo ⟨step⟩ and the 2 steps after
  it" — the visible text sits unbroken in the name. Choosing one runs every step down to it and
  leaves **one** strip — "Undid 3 steps." — or, when a step cannot apply, "Undid 2 of 4 — stopped
  at ⟨step⟩: ⟨why⟩." The run stops there rather than skipping the step, because the steps below it
  were made on top of it. If the history moved while the list was open, nothing runs and the strip
  says "The history changed — open the list again." While a run is in flight Undo, Redo and the
  button are `aria-busy`. It is shaded with Undo and Redo (no pen, the Late-start overlay, nothing
  to undo), and a long step name is cut short in the row with the whole name in its `title`.
- **Settings… closes the DO row where there is room, and a rule says where the tools start and end**
  (toolbar-grid M3). From 80 rem of window the gear is the last control of the DO row behind an inset rule,
  and Add and the Undo track each follow one; below it the gear stays after Analysis and the rules are not drawn,
  so the 1024 floor keeps its lines. The keyboard order follows the picture: the gear is the last arrow stop
  on a wide window and sits after Analysis on a narrow one. Baseline overlay prints **Baseline** on a mouse from
  79 rem (owner decision, 2026-10-12) and is a glyph and a tooltip below it and under touch.
- **A choice of one looks like a switch** (toolbar-grid M2). The Colour set and Diagram | Gantt sit in a
  recessed track with exactly one member raised (a fill and an underline, and under forced colours a system
  `Highlight` pair), so the chosen value reads without reading. Every member keeps its name ("Colour by: Total
  float"), its `aria-pressed` and its roving stop; the track is a picture with no role, name or stop of its own,
  and Diagram | Gantt stays the named group `Plan view`. The deck's search field keeps an outline that clears 3:1 on
  both its grounds (a field with no boundary fails WCAG 1.4.11), one step quieter than the other chrome fields'.
- **Forms:** inline validation on blur/submit (not on every keystroke), a clear
  error summary, disabled+busy submit while pending, and preserved input on
  error. Never lose a user's work.
- **Long operations:** show progress; keep the UI responsive; allow cancel where
  feasible.
- **Navigation:** never trap the user; provide a way back from every screen;
  external links open predictably and are marked.
- **Row / node actions:** dense list and tree rows expose their actions through a
  context menu (the `Menu` primitive, WAI-ARIA APG Menu Button) reachable **four
  ways** — a hover-revealed "⋯" button, right-click, the keyboard (ContextMenu /
  Shift+F10 on the focused row), and touch long-press — **never hover-only**. The
  menu roves focus with the arrow keys and returns focus to the trigger on
  Esc/Tab/selection.
  - **On the Gantt, "right-click" and "touch long-press" are one event, `contextmenu`**
    (ADR-0177 D3): **right-click** on a Gantt row, or a press-and-hold by finger or
    stylus, opens the same menu the `⋯` opens, at the press point. Shift+right-click
    keeps the browser's own menu. A live bar drag is cancelled first, and the
    selection is never changed by it. By finger or stylus a bar's body and edges
    respond only once the bar is selected (**tap it, then drag**); until then the
    chart scrolls. The diagram (TSLD canvas) differs on purpose: it owns every gesture
    (`touch-none`) and has no `contextmenu` handler, because it is one canvas and not a
    scroller of DOM rows (ADR-0177 Consequences).
  - **An action the reader cannot take right now is shaded with the reason, not
    removed** (ADR-0082, extending ADR-0062 M6 into the menu tier). Hiding it
    means a planner never learns the row can do the thing, and never learns what
    would let them — and it made one operation wear two mental models depending
    on whether they were on the table or the canvas. Shaded items stay arrow-key
    stops so the reason is reachable by keyboard, and **the reason is visible to every
    input** (ADR-0204): in a menu it is printed under the label, and on a toolbar it is a
    tooltip opened by hover, focus or a press of the shaded control — never a hover-only
    `title`. **Omit** only when the action
    does not apply to that object, its flag is off, or there is nothing to show;
    when **every** item would be shaded, show no trigger at all.
  - The reason names the next step in the app's existing words ("Start editing
    to change this activity"), never a bare "Read-only" and never an invented
    fourth variant of a sentence the toolbar already has.
- **Table row actions — one shape, at a threshold of more than one.** A data
  table has an actions column, so the rule above (written for dense list and
  tree rows, which have nowhere to show an action at all) does **not** mean bury
  everything. The shape is **the primary action visible, every other action
  behind a `⋯`** — shared as `RowActionsMenu` so the trigger, its accessible
  name and its focus return cannot drift between tables. A row with exactly one
  action renders that action and no menu.
  - **The threshold is the rule, not the count of what is behind it.** Before
    ADR-0145 the estate answered one question three ways — two visible buttons,
    three visible buttons, or Edit plus a menu — and each looked right in
    isolation, which is why nobody had reported it.
  - The trigger's accessible name is `Actions for <subject>`, or
    `Actions for <subject> in <context>` where a second surface in the same
    document names rows the same way. The Project Explorer does, so three tables
    pass a context; it is built from one exported `rowActionsLabel()` rather than
    templated per call site, because the format has already drifted once.
  - **Delete goes behind the `⋯`.** Two presses for a destructive action is the
    cheapest place to spend a moment's friction (ADR-0145 D2, product-owner
    decision).
- **A control that clears state is always rendered, and shaded when there is
  nothing to clear** — `Clear filters` sits in the filter bar at rest as well as
  when a filter is set. A control that appears only once it has something to do
  is one a reader has to discover by accident; worse, one that removes itself by
  succeeding drops focus to `<body>` at the moment it works. The empty state's
  own way back (see the table above) is in **addition** to it, not instead — and
  where both are on screen they carry distinct accessible names, because "Clear
  filters" twice in one document is an ambiguous locator for a reader and for a
  test alike (ADR-0145 D6).

## Content & tone

- Plain, concise, sentence case. Consistent terminology (a "project" is always a
  "project"). Action labels are verbs ("Add project", not "New").
  - **Exception — established metric names.** Feature and chrome labels stay sentence
    case ("Earned value", "Logic diagram"), but the standard EVM metric names shown as
    data — Budget at Completion, Planned Value, Earned Value, Actual Cost, Estimate at
    Completion, Schedule/Cost Performance Index, Schedule/Cost Variance — keep their
    Title Case as proper terms, and their acronyms (BAC, PV, EV, AC, SPI, CPI, …) carry
    an `<abbr title>` expansion the first place they appear.
- Error messages say what happened and what to do next — no blame, no jargon,
  no stack traces.
- Empty states are encouraging and actionable, not dead ends.
- Numbers, currency, and dates are locale-formatted (`Intl`); money is exact.

## Lists and rows

- **A fact about a row belongs under that row, never in a column of its own**
  (ADR-0146 D4). A column is a static property of a screen; an absence is a
  property of a row. A field most rows do not carry therefore spends width on
  every row to say nothing and prints an em dash where the absence is — while
  the columns beside it wrap for want of that width. Measured on the deployed
  installation: **every** cell of the `Description` column read "—".
  - The remedy is a secondary line under the subject, **rendered only when
    present**. A sub-line reading "—" is the same defect one row lower, and that
    is the trap in this rule.
  - The same applies to a column whose every cell is empty on a healthy
    installation — the audit log's `Outcome`, where SUCCESS is the overwhelming
    majority and saying so on every row would drown the two outcomes worth
    noticing. A header with nothing under it, beside a filter offering to narrow
    by it, is what the product owner reported and they were reading it right.
  - **Keep any `sr-only` text the column carried.** Dropping it is a silent
    accessibility regression: a screen-reader user would hear a row with no
    outcome at all and could not tell a success from one nobody rendered.
- **A blocked action names its blocker under the row and keeps its own label
  bounded.** "Restore Riverside first…" puts the variable part in the middle of
  the sentence, so the trailing `…` — the convention for "this opens a further
  step" — reads as a sentence cut off. The blocker is a fact about the row; the
  button says what it does. The accessible name still contains the visible label
  (WCAG 2.5.3) and adds the subject after it.
- **Every list sits in a framed section with an accessible name** stating what it
  holds, not repeating the page's `<h1>`. The count beside that name is read by
  assistive technology, not hidden.
- **A section the caller may not read is omitted, never zeroed** (ADR-0098): a
  zero is a fact about the data, an absence is a fact about the reader.

## Navigation & information architecture

- Primary navigation in the **docked Project Explorer** on the leading edge
  (Client → Project → Plan, ADR-0109 D2), which also carries the organisation's
  six destinations — one navigator, not two; secondary via the workspace's own
  chrome (the plan command deck's named groups (no visible caption since toolbar-redesign M6), ADR-0031's taxonomy rendered
  by ADR-0109 D1); tertiary via in-context menus. Don't exceed this depth
  without review.
- **An action's surface is decided by its subject.** An action whose subject is
  the selected object belongs on the object's surface; the command surface
  carries actions whose subject is the plan or the view (ADR-0093, gated by
  `selection-duplication.structural.test.ts`). A **fact** belongs on the status
  bar, and a control that answers a condition belongs beside the condition it
  answers — which is why Recalculate is offered only when the schedule is behind
  the plan (ADR-0109 D3).
  - **One deliberate exception, and it is open rather than settled.** The edit-lock
    is split across two ends of the screen, and it got there in two steps that
    pulled in opposite directions. ADR-0112 D1 moved its _sentence_ to the plan's
    facts row and kept its badge and hand-off controls on the identity line, to
    free 155 px on a row measured to have four pixels of headroom. ADR-0133 then
    moved the **verb** the other way — `Start editing` / `Stop editing` is now the
    first control of the command deck's authoring group, beside the eleven
    commands it is the precondition for — and sent the badge and the seven
    hand-off controls _down_ to join the sentence.

    Opening a free plan takes the pen automatically (ADR-0220); Start editing is the way back in after Stop.

    So the arrangement this bullet described is gone: the badge is no longer on
    the identity line, and the condition and its sentence are now together rather
    than apart. What survives is the cost, in a different shape. For the lock
    states that offer a hand-off — a peer asking, an admin who may override — the
    reader sees the condition in the foot row and the pen's own verb at the top of
    the screen. The compensation is that the commands the verb governs are the
    ones it now sits beside, which is this rule being obeyed rather than broken
    for the eleven controls that most depend on it.

    Accepted on the same basis as before: put to the product owner with the width
    consequence, and better answered from use than from review. **Do not read this
    as licence to separate a control from its condition elsewhere**; read it as
    one case with a named trigger to revisit (a report about the taken-over or
    take-over states).
- Breadcrumbs for anything two or more levels deep.
- **An address that is not a page says so once.** An unknown address inside an organisation the
  reader belongs to keeps the shell (`OrgNotFoundScreen`: Project Explorer, an Overview crumb, a link
  back, focus on the heading); anywhere else it is the one root "Page not found" (`NotFoundScreen`),
  and a signed-out visitor is sent to sign-in first. The two share their words
  (`not-found-copy.ts`), neither echoes the unknown address, and the router decides which by looking
  the slug up in the caller's **own** organisations — so a foreign and a nonexistent organisation
  stay indistinguishable (ADR-0086, `docs/specs/in-shell-not-found/`). **A plan, project or client
  that does not exist (HTTP 404) is the same page** (`EntityLoadFailure`: "Plan not found", heading
  focused, no alert, a link to the organisation overview). Any other failure to load one — a dropped
  connection, a 5xx — says nothing about the entity, so it stays a `role="alert"` in destructive ink.
- **A long single page with several groups gets an "On this page" list, and it is not sticky**
  (ADR-0178). A sticky list covers a tenth or more of a short or zoomed viewport and can hide the focused
  target (WCAG 2.4.11). Each group is a `SectionGroup` with a "Back to top" link.
- **A condition says what is wrong in plain words and puts the remedy behind "How to fix"**
  (`ConditionStrip`). Environment-variable names and log keys appear only inside the disclosure,
  never in the sentence a reader scans.
- Deep-linkable everything: filters, tabs, and pagination live in the URL so a
  view can be shared and restored.

## Responsive behaviour

- **Designed at 1280 × 800 and up (ADR-0222, which moved ADR-0179's 1024 × 600).** The layout is
  designed and gated from 1280 × 800; Tailwind's min-width cascade stays, so `md:`/`lg:`
  remain legal. Below it the plan workspace shows the designed layout, smaller (the foot row's
  "Scaled to N %" switch is the reader's way back to actual size); under the notice's 1024 the
  content must still reflow (lists, forms, dialogs,
  menus; WCAG 1.4.10) but need not look designed, and where the two disagree the
  designed layout wins. The diagram, the Gantt, data tables and the command band
  may scroll in both directions there. A phone is not a supported device.
- The Project Explorer folds to a 34 px **spine** — never to nothing, because a
  panel that vanishes leaves a reader with no way back — and becomes an
  off-canvas `Sheet` below `lg` (64rem). Its spine keeps the organisation's
  destinations: folding it is how a planner buys canvas width, and it must not
  take the product's secondary navigation with it. The plan workspace is one
  layout at every width (ADR-0181): there is no below-`md` view toggle, a right
  dock that would leave the diagram under 360 px takes the whole row and the
  stage beside it is `inert`, and the short-body swap (ADR-0180) applies at every
  width; tables scroll horizontally within a bordered container; dialogs become
  full-height sheets in narrow or zoomed windows where appropriate.
- **Target size (ADR-0118).** WCAG 2.2 §2.5.8 (**24 px**, level AA) is the floor
  everywhere and is gated by `e2e-workspace-fit`. Under **`pointer: coarse`** the
  house rule is **≥ 44 px** — which is §2.5.5 _Enhanced_, level **AAA**, so it is
  ours rather than the law's, and a trade made against it should know that. The
  fine-pointer default stays **36 px** (`--control-h`, ADR-0097 CQ-C): measured,
  coarse-only 44 px costs a mouse user **0 px** of diagram and a touch user 16 px
  of 808. A surface that cannot meet the house rule is **named in ADR-0118 §D1
  with the equivalent it offers a non-pointer user**, and the list has **two**
  entries here, the Gantt's own (below) and the Gantt grid divider (ADR-0188 D3; typed twin
  `View ▾` › Columns › `Table width`): a breadcrumb crumb (a truncated crumb's width is the space left over, so
  no CSS makes it 44px wide — a box was built, measured **16 × 44**, and withdrawn),
  and `icon-sm`'s dense-row consumers, whose containers are fixed independently of
  them (`docs/TECH_DEBT.md` #215). **The Gantt's coarse list is ADR-0177 D4** — the `⋯` (28), the summary-row
  arrow (24), the sort headers (24) and an open cell input (24), each excluded from the coarse sweep by
  `data-gantt-coarse-exempt` inside the treegrid, never by size. This sentence read "that list is empty today"
  until 2026-08-29 — written when it was true and left standing when ADR-0118 §D6
  added the first entry, which is the drift class that ADR exists to close, in the
  standards doc that states the rule.
  Hover-only affordances always have a non-hover equivalent.
- **The canvas is not exempt.** The TSLD surface is designed at and above
  1280 × 800 and scales to fit down to 0.75 (ADR-0222); where it does not scale (zoom, larger text,
  actual size, a window under the floor) the diagram may scroll in both directions (a
  two-dimensional surface under 1.4.10), and every canvas affordance keeps its
  keyboard and screen-reader equivalent in the parallel DOM layer (ADR-0026).
  **A click or drag on the diagram gives its list the keyboard** (ADR-0218), so Ctrl+Z, Ctrl+C/V,
  Escape and the arrows act on what was just clicked; the workspace's key scope also answers from the
  page body or the shell, never in a text field or under a dialog.

### Free space is used by commands that were in a menu (toolbar-redesign M5, R9)

When a deck row has spare width, a command that lives in a menu and could sit on the bar is promoted out of
that menu; it falls back into the menu when the width runs out. Seven rules follow. **A promoted command
leaves its menu; it is not shaded there** — one accessible name exists once in the tree. **A menu never
empties**: each keeps an anchor row that renders in every state, so its trigger is on the bar at every width
(commands stay in place). **Nothing on today's bar is ever demoted**: promotion only adds. **A promoted
command is the same command**: a kind preset (named "Add: Start milestone", printed "Start milestone", since the
Add control beside it already says what it is, toolbar-grid M3; "Link: Start → Start") arms its tool
exactly as the menu pick does and is pen-gated with the same reason; a dock toggle is pressed from the dock
itself, so it stays in step when the dock is closed from its own close button; Critical only and Filter read
one set. **Focus follows the command** (ADR-0135): a resize that promotes the command a reader is on in a
menu moves focus to its button and announces "‹name› is now on the toolbar."; one that demotes the command
a reader is on lands focus on the menu's trigger with "Moved into the ‹menu› menu."; a resize that closes the
menu a reader is in (the stage changed under it) hands focus to its trigger with "Menu closed because the toolbar
changed." — never to the page. **Copy does not point at a row that can move**: a banner says "Turn off Late-start
overlay", not "Turn it off in View". **Group names do not
change as items promote** (View, Find, Panels, Author, Plan), and a promoted item sits immediately after its
trigger in the same group. **The ladder's order is the product owner's ranking** (D-n), by frequency and
importance, and each threshold is computed from measured widths, never judged.

### The visual brief: dividers, quiet shading, and an organisation menu (toolbar-redesign M6, amended by toolbar-grid M1)

**A group is split from the next by a divider, never boxed** (toolbar-grid M1, replacing M6 V2's pill): a 1 px line
the full height of the controls in the gap before each group but the first on its row, stronger than the short rule
between a group's own sections. **No divider starts or ends a line** (SC-12, now SC-3): each deck row clips its own
left edge, so a group that wraps onto a line of its own draws none, and a trailing group's divider is drawn by the
space before it, so a trailing group that wraps alone, right-aligned, draws none either. **There is no row mark and
no ring round Export and Share…** (M6 V1 and V4, deleted): five boxes were what the owner said they had not asked for.
**A shaded control is quiet, not dimmed** (V3): the ink is the muted foreground at 7.98:1 and the fill and underline
drop away — what says "shut" is that bare picture, no hover and the reachable reason (ADR-0082). **The Author group
has no locked outline while the pen is not held** (CQ-2, toolbar-grid M1): the eleven shaded commands and the pen
leading them are the whole message. A lens that is on but shaded keeps a quiet underline, and a shaded control takes
`GrayText` in forced colours. **`Start editing` and `Stop editing` are ordinary controls**; the held pen
looks like any other control that is on (ADR-0133, amended 2026-12-30). **A filter that is on says how many** (V4a): `Filter ▾` carries a
count on its glyph and "2 filters on" for a screen reader.

**The organisation switcher is a menu button, and a single organisation is a label** (V5, ADR-0104). The header
shows the current organisation's name (truncated, with the whole name in a tooltip and in the accessible name
"Active organisation: ‹Name›"). **A single organisation is text, with no glyph**, so it cannot be mistaken for
a button that has died, and it is deliberately not a tab stop: the whole name is in the tree for a screen reader,
and a sighted keyboard-only reader who sees it cut gets no tooltip, which is accepted over a do-nothing stop; the list is `menuitemradio` rows with the current one `aria-checked`. **It has no
type-ahead**, and that is a stated limit and not an oversight: the list is the reader's own organisations — a
handful — and arrow keys, Home and End reach any of them; `Menu` has no type-ahead and adding it changes a shared
primitive's key set, which ADR-0111 reviews before release. On a route with no organisation (`/account`) the one
organisation is not current, so the menu stays: choosing it is the way back.

### The diagram's own viewport controls (toolbar-redesign M4)

Zoom, Fit and the Minimap live on the diagram's corner, not the command deck: a control belongs on its
subject (R5). Three rules follow from the review. **A control that cannot be seen is not in the Tab order**:
the cluster is withdrawn (hidden, not clipped) when the visible stage cannot hold it, and `View ▾` carries
Fit to plan as the route that stays. **A finger-sized window gives the selection bar a line of its own**
(`data-dock-wide`) so the diagram keeps at least 120 px of stage with a conflict selected, and the bar has a
visible **Clear selection** on a finger-sized pointer (Escape does the same) as its way out. **Below 1024 the editing row leads** the
one scrolling line, in the DOM as on screen.

### A flagged object states its reason beside its remedy (conflict-reason-on-object)

When the selected activity is flagged, the selection bar leads with a **reason line** naming every
conflict it matches, in words, in the one wording the announcer also speaks (`CONFLICT_FLAGS` labels,
sentence case, no full stop). Four rules. **It is a caption on the object, not a toolbar item**: on its
own line above the controls, so flagging an activity never reflows a control (an inline item cost a line
at 1912 x 1080, `docs/specs/conflict-reason-on-object/m0-measurement.md`), and it takes no roving stop, no
Tab stop and no role. **It is a standing condition, not an event**: never a live region, never a toast,
replaced in place as the selection moves, gone when the selection or the conflict goes (ADR-0132).
**It never truncates** (ADR-0184); it wraps. **The control that answers the leading conflict carries the
same reason as its accessible description**, never its name. A status read-out in a toolbar or bar is
foreground text with a warning-coloured icon: no fill, border or hover, so it cannot be read as a control.
The deck's count chip stays count-only; the reason lives on the object.

**The activity's own actions lead the selection bar, and the viewing controls trail** (ADR-0187): the
remedy for the leading conflict is the first control, directly under the reason, then Logic, Notes and the
edits, then Zoom to selection, Isolate and Float paths. The order is the same for every selection, so a
control never moves under the cursor.

### Give-way order in a fixed-height chrome row (ADR-0110)

A chrome row whose height is fixed — the workspace foot, the command band, the
status row — has a **width budget its occupants must be ranked against, and the
ranking is declared rather than emergent**. Three rules, each of which this
product got wrong once:

- **A fact relocates; it never disappears** — except while a selection bar is docked on a short window, when
  the plan facts and the quiet pen badge are visually hidden and still read by a screen reader (ADR-0219).
  The plan's facts (activity count,
  critical count, project finish, schedule state) render in the workspace's foot
  row when that row exists and in the shell's status row when it does not. The
  foot row wraps (ADR-0181), so at 320 px the facts take their own lines and
  Recalculate and Expand stay on screen. Until ADR-0181 the row was **not mounted
  at all** below `md` — measured, not assumed — and a merge that took its
  existence for granted deleted the plan's facts on exactly the screens with
  least room to lose them; the layout that did that is gone, the rule is not.
- **Two hosts, one mechanism: a registry, never a branch.** An outlet registers
  itself, the component renders into it, and it renders **in place** when no
  outlet is registered. The in-place fallback is not a courtesy — it is what
  makes the three states one mechanism instead of three conditionals to get
  wrong. With the single-pane layout retired the workspace never takes the in-place
  fallback (ADR-0181); the read-only guest view still does, and it stays the
  contract for any host with no outlet.
- **A collapse is triggered by the row's pressure, not by its own width.** A
  container query on the cluster asks "am I narrow?", and what decides whether
  the cluster should shed its labels is whether the **row** is tight, which
  depends on what else is docked beside it and is known only at the row.
  Tailwind's `@container` also applies `contain: inline-size`, so an auto-width
  `shrink-0` flex item stops sizing to its content: the first attempt collapsed
  the facts to **24 × 48 px** with all five present and overflowing, every unit
  suite green because jsdom has no layout.

Where labels can be shed at all, prefer **always showing them** over a
disclosure: a row that hides four facts behind a press has traded a width
problem for a discoverability one.

- **Below 1024 the command deck is one scrolling line, and a narrow-and-short window scrolls the whole shell**
  (`squat`, `(width < 64rem) and (height <= 26rem)` asked of the shell frame, `.shell-frame`, in the root size in
  force; toolbar-redesign M3, ADR-0213). The way back to a band scrolled away is the
  foot strip or keyboard focus, and a keyboard-focused control is brought clear of the edge fade. At 1024 and up (64 rem of the root in force) the deck
  never scrolls sideways and the band never scrolls away, whatever the height.

### A short body gives the whole workspace to the panel (ADR-0180)

When the workspace body is too short to give the diagram its minimum and the activities panel three
rows (a body under 611 px with no dock open), **Expand hides the diagram instead of squeezing both**.
A panel that shows no rows is not an expanded panel.

- **The diagram is hidden, not removed.** `display: none` (the `hidden` attribute), still mounted, and
  no `aria-hidden` or `inert`. Collapse brings it back with the same position, zoom and selection. The
  panel's header says "Diagram hidden. Collapse to return."
- **Commands are classed by what they act on.** A command aimed at the diagram (zoom, fit, presets, go
  to date and today, next conflict, the find cursor, arming a drawing tool, opening a right dock)
  **collapses the panel first, then runs**, so it never acts on a diagram you cannot see. Display
  marks (View ▾ toggles, Legend) and plan, data and output commands (Plan summary, Settings…, Analysis,
  Share & export, Print, Undo) are unaffected. A new canvas-directed command chooses a class; a
  structural test fails if it does not.
- **A tool armed when the swap begins is put away,** and the note says so.
- **A right dock and an expanded panel are mutually exclusive on a short body, and the later request
  wins.** A toggle never claims a dock nobody can see.
- **Focus is never dropped to the page.** If the swap hides the control you were on, focus moves to
  the panel's Collapse button.
- **Size constants are measured, and coarse-sized.** One set for both pointers, because a Surface
  with its cover on reports a fine pointer (ADR-0118 D7).

### A selected activity's bar takes the whole foot row on a short window (ADR-0219)

On a window at most 704 px high (`short`), selecting one activity gives its action bar the foot row's full
width, so every action keeps its label and no overflow menu is needed.

- **The passive facts step aside while the bar is there:** the data date, finish, activity count, the critical
  count and the pen's badge. They return the moment the selection clears. The loss of context for the length
  of a selection is the owner's accepted cost (2026-11-12).
- **They are visually hidden, never removed:** a screen reader reads them as before. What a reader can
  press or that announces does not yield: Recalculate and the schedule's state, the pen's hand-off actions and
  its live sentence. The editing and free states are also on the command deck's Start / Stop editing control;
  the **Locked** and lost-lock badges stay painted, because they are standing warnings (ADR-0132).
- **A bar you click stays where it is** unless the bottom row hides it, and then it moves by the least. Keyboard
  navigation keeps its margin (WCAG 2.4.11).

## Perceived performance playbook

- Prefetch route data on link hover/focus (intent).
- Optimistic updates for safe mutations; roll back visibly on failure.
- Skeletons over spinners for content; keep skeleton and final layout identical.
- Avoid blocking the whole screen for partial data — stream in sections.

## Definition of done (UX)

- [ ] Uses the shared layout, tokens, and existing components (no one-offs)
- [ ] Single clear primary action and coherent hierarchy
- [ ] Loading, empty, error, and success states all present
- [ ] Fully keyboard operable with visible focus; screen-reader sensible
- [ ] Correct in light and dark, across `sm`–`xl`
- [ ] Motion is purposeful and respects reduced-motion
- [ ] Copy is clear, consistent, and actionable
