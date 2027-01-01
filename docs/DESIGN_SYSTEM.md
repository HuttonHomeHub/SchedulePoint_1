# Design System

> The single source of truth for SchedulePoint's visual language and component
> standards. The token _implementation_ lives in
> [`apps/web/src/styles/globals.css`](../apps/web/src/styles/globals.css); this
> document is the spec and rationale. **No one-off component styling may ever
> exist** — everything derives from the tokens and primitives below.

## Principles

1. **Clarity over cleverness.** Data must be unambiguous and scannable.
2. **Consistency.** One way to do a thing; reuse primitives, never reinvent.
3. **Accessible by default** — WCAG 2.2 AA is a merge requirement.
4. **Designed at 1280 × 800, scaled to fit below it, reflowing everywhere else.** Designed at a
   1280 × 800 window and up (ADR-0222, which moved the 1024 × 600 floor of ADR-0179). Below it the
   plan workspace (the command band, the diagram, the Gantt, the panel and the foot row) is laid out at
   its designed size and drawn smaller, down to 0.75; every other screen, form and dialog keeps
   reflowing to 320 px. The Tailwind min-width cascade stays.
5. **One theme, driven by tokens.** ADR-0097 withdrew light, dark and system: the product's
   only theme is declared at `:root`, no class is stamped on `<html>`, and there is no picker. The
   mechanism that would carry a future variant is kept live rather than deleted, so "never branch
   on theme in JS" still holds — see §"Themes" for what adding one back would cost.
6. **Token-driven.** No magic values; if it's visual, it's a token.

## Foundations

- **Framework:** React 19 function components + hooks.
- **Styling:** Tailwind CSS v4 (CSS-first) with semantic design tokens
  (ADR-0006). Components use semantic utilities (`bg-primary`,
  `text-muted-foreground`) — never raw palette values or magic hex.
- **Primitives:** owned as source in `components/ui/`, in the
  [shadcn/ui](https://ui.shadcn.com) tradition — but **hand-rolled on semantic
  HTML and the WAI-ARIA APG patterns. There is no Radix dependency, and adding
  one is an ADR-level decision, not a convenience.** `Dialog`/`Sheet` sit on the
  native `<dialog>` element; `Menu`, `Combobox`, `Toolbar` and
  `SegmentedControl` implement their APG pattern directly. Variants via
  `class-variance-authority` + `cn()`.
- **Icons:** [Lucide](https://lucide.dev) (`lucide-react`).

---

## Tokens

### Colour

Authored in **OKLCH** for perceptual uniformity and for predictable lightness
arithmetic — which is what the contrast gates compute over. Every colour is
**semantic** (named by role, not hue). Full values are in `globals.css`, which
is the single source of truth for all of them.

| Token (role)                 | Purpose                                               |
| ---------------------------- | ----------------------------------------------------- |
| `background` / `foreground`  | Page surface and default text                         |
| `card` / `card-foreground`   | Raised content surface                                |
| `popover` / `*-foreground`   | Overlays (menus, popovers, tooltips)                  |
| `primary` / `*-foreground`   | Primary actions, active/brand emphasis                |
| `secondary` / `*-foreground` | Secondary surfaces/buttons                            |
| `muted` / `muted-foreground` | Subtle surfaces and secondary text                    |
| `accent` / `*-foreground`    | Hover/selected surfaces                               |
| `destructive` / `*-fg`       | Destructive **button/chip** surface + its foreground  |
| `destructive-text`           | Destructive **text & state borders** on page surfaces |
| `success` / `*-fg`           | Positive/confirmation status                          |
| `warning` / `*-fg`           | Caution status                                        |
| `warning-text`               | Caution **text** on page surfaces (e.g. status chips) |
| `info` / `*-fg`              | Informational status                                  |
| `border`                     | Decorative dividers/hairlines (1.4.11-exempt)         |
| `input`                      | **Control** boundaries — its own value, ≥ 3:1         |
| `ring`                       | Focus indicator                                       |
| `chart-1…5`                  | Categorical data-visualisation series                 |
| `sidebar*`                   | Navigation shell surface + states                     |

**Rules:** every solid-fill/foreground pair is validated to meet WCAG AA
(≥ 4.5:1 for text) in **every surface scope** — re-verify when editing any colour
token. This said "in **both** themes" until the 2026-09-16 reconciliation pass, more
than a month after ADR-0097 withdrew light, dark and system: `THEME_SELECTORS` is a
one-element list, so there is no second theme to re-verify against and a reader
following that instruction would go looking for a block that does not exist. **The
axis that replaced it is the surface scope**, and there are seven —
`page`, `chrome`, `panel`, `brand`, `auth`, `canvas`, `print`
(`styles/token-contrast.test.ts`, which computes the matrix). `canvas` and `print`
are the ones most often forgotten, because neither is DOM: the TSLD painter and the
exported/printed document resolve these tokens too.
A solid-surface token (e.g. `destructive`) is tuned for its light foreground and
is **not** guaranteed legible as text on the page; use its paired `*-text` token
(`destructive-text`) for coloured text and state borders on `background`/`card`,
which is validated to ≥ 4.5:1 (text) / ≥ 3:1 (border) in every scope that rebinds it.
Status is never conveyed by colour alone — always pair with an icon and/or text.

### Typography

- **Family:** `--font-sans` (**IBM Plex Sans**, self-hosted); `--font-mono`
  (**IBM Plex Mono**) for numeric/code contexts. Numeric columns (amounts,
  counts) may use tabular numerals. **Never name a family anywhere else** — the
  canvas and the print documents resolve nothing from the cascade and compose
  `FONT_STACK` instead, which `typeface-reach.structural.test.ts` derives from
  this token and pins. This line said "Inter + system fallback" until
  2026-08-29, having been wrong through **both** deliberate face decisions; the
  gate below exists because prose failed twice on this exact fact.
- **Outside the DOM cascade — compose `FONT_STACK`.** A canvas or a file-served
  SVG resolves nothing from the cascade, so it is handed the family explicitly:
  the TSLD painter and the export band both compose that one constant, and
  `typeface-reach.structural.test.ts` refuses a hand-set one.
- **At a surface-scope boundary — declare `var(--font-sans)` on that element.**
  This is a **different** case, and the distinction matters because the obvious
  reading is wrong: a print container inside the DOM inherits the face from
  `body` perfectly well, so "does my surface resolve nothing from the cascade?"
  answers "no" and skips the rule it still needs. The reason is that `body`'s own
  `font-family: var(--font-sans)` resolves _on body_ — so a future
  `[data-surface="…"]` rebind of `--font-sans`, the obvious way to give paper its
  own face, would be silently ignored. That is ADR-0102's alias trap in a new
  costume, and it is why `.tsld-print-container` declares the family rather than
  leaning on inheritance. Any new `[data-surface]` root gets the same treatment.
- **Every other DOM surface inherits and declares nothing.** A named family in a
  feature stylesheet overrides the product face for that whole subtree, which is
  exactly how both print sheets came to name a face this repository has no file
  for.
- **Type scale** (Tailwind defaults; use these, don't invent sizes):

  | Token       | Size / line-height | Use                         |
  | ----------- | ------------------ | --------------------------- |
  | `text-xs`   | 0.75rem / 1rem     | Captions, meta              |
  | `text-sm`   | 0.875rem / 1.25rem | Secondary text, table cells |
  | `text-base` | 1rem / 1.5rem      | Body                        |
  | `text-lg`   | 1.125rem / 1.75rem | Lead text                   |
  | `text-xl`   | 1.25rem / 1.75rem  | Card titles                 |
  | `text-2xl`  | 1.5rem / 2rem      | Section headings            |
  | `text-3xl`  | 1.875rem / 2.25rem | _(unused — see below)_      |

> **`text-3xl` is declared and used by nothing** — zero call sites in `apps/web/src`, verified by
> search rather than by memory. Its row said "Page titles", which was wrong twice over: page titles
> come from the `PageHeader` archetype, which renders `text-2xl`. It is **kept rather than deleted**,
> because a type ramp is a designed sequence and a scale with a hole in it invites the next person to
> reach past the gap; an unused top step costs three custom properties. If a display context ever
> wants it, it is there and it is the right size.

- **Weights:** 400 body, 500 medium (labels/buttons), 600 semibold (headings).
  Avoid heavier weights except for display.
- **One `<h1>` per page**; heading levels never skip (a11y).

### Spacing scale

Tailwind's **4px base** (`0.25rem` per step): `1`=4px, `2`=8px, `3`=12px,
`4`=16px, `6`=24px, `8`=32px, `12`=48px, `16`=64px. Use scale steps only — no
arbitrary values. Standard rhythm: `4` within components, `6`–`8` between
groups, `8`–`12` between page sections.

### Sizing scale

Controls share a height scale for alignment: **sm 32px**, **md 36px (default)**, **lg 44px**.
**`md` is the default under a fine pointer; `lg` is the floor under `pointer: coarse`** — the input
is an axis of the scale, not a separate set of sizes (ADR-0118 §D2). Measured, the coarse pointer
moved **width only** on every control in the product and height on none, so this axis is a
deliberate addition rather than a description of what was already there.
Content width is capped with container utilities (e.g. `max-w-screen-xl`) rather than fixed pixel
widths.

The two common sizes are **tokens, not utilities** — `--control-h` (2.25rem) and `--control-h-sm`
(2rem), consumed as `h-(--control-h)` — so the scale is a theme decision that moves in one place
rather than a class each control remembers. `lg` is still the literal `h-11`, and `icon` is
`size-10`.

> **This said `h-8` / `h-9` / `h-10` and named 40px for `lg`.** All three were wrong after ADR-0097
> tokenised the scale and the product owner took the default from 40px to 36px: the utilities are
> gone from the two sizes that matter, and `lg` is 44px rather than 40. Corrected by reading
> `button.tsx` and `globals.css`, which is the only way a number like this is ever right.

### Border radius

Derived from one base (`--radius`, 0.625rem): `radius-sm`, `radius-md`,
`radius-lg`, `radius-xl`. Inputs/buttons use `md`; cards/dialogs use `lg`;
pills/avatars use `full`.

### Elevation (shadows)

A small, deliberate set — elevation signals layering, not decoration:

| Level | Token         | Use                        |
| ----- | ------------- | -------------------------- |
| 0     | `shadow-none` | Flush surfaces, table rows |
| 1     | `shadow-sm`   | Cards, subtle raise        |
| 2     | `shadow-md`   | Dropdowns, popovers        |
| 3     | `shadow-lg`   | Dialogs, sheets            |
| 4     | `shadow-xl`   | Transient emphasis (rare)  |

Prefer `border` + low elevation on light surfaces; avoid stacking heavy shadows.

### Motion — animations & transitions

- **Durations:** fast `150ms` (hover/press/colour), base `200ms` (most
  enter/exit), slow `300ms` (large surfaces: dialogs, sheets).
- **Easing:** `ease-out` for entrances, `ease-in` for exits, `ease-in-out` for
  moves. Standard Tailwind timing utilities.
- **Purposeful only:** motion communicates state/continuity, never decoration.
- **Reduced motion:** `prefers-reduced-motion` is honoured globally
  (`globals.css`) — animations collapse to near-instant.

### Iconography

- **Lucide** only, for a single consistent set. Default `size={16}` (inline) or
  `20` (standalone), `1.5`–`2px` stroke, `currentColor`.
- Interactive icons get an accessible name (`aria-label`) or adjacent text;
  decorative icons are `aria-hidden`. Never ship an icon-only control without a
  name.

### Breakpoints

Tailwind's min-width defaults: `sm 40rem` · `md 48rem` · `lg 64rem` ·
`xl 80rem` · `2xl 96rem`. Primary layout shift (sidebar ⇄ drawer) at `lg`, which is also
the viewport notice's trigger (1024 px, ADR-0179, kept by ADR-0222 D8): below it content must
still reflow without being designed. The designed window is 1280 × 800 (ADR-0222 D1), the first
promotion stage's width, and inside the plan workspace the `sm`/`lg`/`short`/`wide` questions are asked of
the workspace and its band, not of the window (ADR-0222 D5; `ws-short`, `ws-sm`, `band-max-lg`,
`band-max-sm` and `band-wide` in `globals.css`).

#### A command surface wraps (ADR-0109)

**A dense command row is not made to fit; it is allowed to become two rows.** That is the rule this
section replaces a ladder with, and the history is the argument for it.

Four consecutive epics (ADR-0090/0091/0092/0094) tuned a **layout-mode ladder**: a `ResizeObserver`
on the toolbar's own container, a per-item width cache, a priority ranking, four band floors with
48 px of asymmetric hysteresis, a label-demotion pass, and a `⋯` overflow menu that the losers were
demoted into. It was carefully built and it worked. It also answered a question nobody had asked —
_how do we fit 34 commands into one row?_ — whose premise was inherited rather than decided.

The old Flask app this product replaces used `flex-wrap: wrap` over five labelled groups and had no
overflow menu, because it never needed one.

So, for any command surface:

- **`flex-wrap`, never `overflow-x-auto` and never a demotion pass.** A line that cannot fit becomes
  two lines. Flex line-breaking cannot place a child outside its container, so "every command is
  reachable" is structural rather than a gate anyone has to keep passing.
- **And the wrap is defeated by ONE `shrink-0` between the surface and its container** — which is a
  rule and not a footnote, because it shipped and hid four commands (ADR-0114). A `shrink-0` flex
  item takes `max-content` and never shrinks, so the container's width is never imposed on it and
  the wrapping row inside it is never asked to break a line; the surplus paints past the box and an
  `overflow-hidden` ancestor takes it **silently**. Nothing looks wrong — the row simply ends, and a
  control that is not painted looks exactly like a control that does not exist. Use `min-w-0`. Note
  what this shares with the container-query trap in `UX_STANDARDS.md`: both are `shrink-0` on an
  auto-width item, both are invisible to jsdom, and both were found by measuring a real browser.
- **Grouping is the affordance, and nothing is boxed.** The plan workspace's `Deck` renders the registry's
  seven-group taxonomy as named groups in two declared rows (LOOK, DO). A group has a `role="group"` and an
  `aria-label`, no visible caption, no fold, **and no box of any kind** (toolbar-grid M1): the pill that
  toolbar-redesign M6 V2 gave every group, the Author group's hollow dashed outline, the ring round Export and
  Share…, and the eye and wrench at the head of each row are all deleted. What marks one group from the next is
  `DECK_GROUP_DIVIDER`: a 1 px line the full height of the controls, in the gap **before** every group but the
  first on its row, `--muted-foreground` at 40 % (2.43:1 on the band; asserted at 2:1 as a design floor in
  `token-contrast.test.ts`, because a separator is not a control or a state and 1.4.11 does not bind it), a
  `border-l` on a pseudo-element so forced colours keep it. The gap between groups is 8 px, and 24 px from 79 rem
  (`@roomy/deck:`, 1264 px, where the floor has the width to spend: the deleted row marks give 18 px per row
  back); the line sits mid-gap. Inside a group the registry's sections are still divided by the shorter,
  quieter `TOOLBAR_INSET_RULE` (`--border`, 1.54:1), so a group boundary is the stronger mark and the two
  read as a hierarchy.
- **No divider starts or ends a line, and that is a property of the row, not of a box.** The pill existed so a
  group that wrapped onto a line of its own could not open it with a rule pointing at nothing (SC-12). Each deck
  row now has `overflow: clip` (`deck-row-clip`), so a group at the start of a line has its divider outside the
  row's box and it is not painted; `clip` and not `hidden`, which would make the row a scroll container. The
  clip edge is pushed out 5 px (`overflow-clip-margin`, which applies only when both axes clip) so the
  forced-colours focus outline, 2 px at a 2 px offset (reaching 4), is not cut on the first or last control of a line, with a pixel to spare;
  dividers hang past that margin, and `e2e-workspace-fit/deck-focus-ring.spec.ts` asks it.
  A trailing group (pushed to the line's end by `ml-auto`) is not at the row's left edge when it wraps, so its
  divider is drawn by an empty `aria-hidden` flex item before it (`DECK_TRAILING_SPACER`): where the group
  wraps, the spacer stays at the end of the line above and fills it, and its divider falls outside the row's
  right edge. `command-surface.spec.ts` asks this in a browser, in every state, at the floor and the stage cells,
  on both pointers (jsdom has no layout), and was verified red without the clip.
- **Only a control has a shape: a choice of one is a track with one raised member, and a joined unit shares a
  track** (toolbar-grid M2). `TOOLBAR_TRACK` is `--field` (the band's own hue one step darker; no new colour
  token) with a 1 px `gap-px` join and **no padding**, so every member keeps its full 36 px (44 px coarse) box and
  the track is exactly as tall as its members (D-7: the mock-up's 30 px controls would have broken ADR-0118 and
  ADR-0183). Three tracks: the **Colour set** and **Diagram | Gantt** are _switches_, the **Undo, Redo and Recent
  edits** run and the promoted **Link "Type"** set are _joined_ (an armed link kind is a tool, not a chosen value,
  so nothing is raised). The raised member is the `selected` fill (`--secondary`, 3.59:1 on the track, asserted)
  drawn **inside its own box** by one composed `box-shadow`: a 2 px `--field` inset ring over the fill and the
  underline moved in by it. It is never colour alone (a distinct fill AND an underline, read as computed style
  in `command-surface.spec.ts`). **The track against the band is 1.14:1 and is reported, not asserted**: the
  band's luminance is 0.0157, so even pure black is 1.31:1 against it, and a text button needs no boundary
  (WCAG 1.4.11, Understanding), so the state is carried by the raise and not by the track. A shaded, selected
  member keeps its muted underline (9.07:1 on the track, asserted). **Forced colours** drop `box-shadow` and a
  border would move the box, so the raised member takes `Highlight` / `HighlightText` with
  `forced-color-adjust: none`; without the opt-out the UA paints a `Canvas` backplate behind the text and
  `HighlightText` lands on white (measured; `deck-tracks-forced-colors.spec.ts`, which also holds that the chosen and
  unchosen member differ, where M0 measured them byte-identical). The caption beside a set is the label size
  (`text-sm`), muted. The wrappers clustering makes have no role, no name and no tab stop; the header's named
  `Plan view` group keeps both. **The deck's search field outline is the quieter `--chrome-input-quiet`**
  (`oklch(0.53 0.02 264)`: 3.03:1 on the band and 3.44:1 on its own fill, against 4.39:1 and 4.99:1 for
  `--input`), scoped to that one field because `--chrome-input` is also the outline of every other chrome field
  and the segmented control's option boundary; a text field with no boundary fails 1.4.11.
- **A glyph is a step quieter than its label, and the pen is the only saturated thing at rest** (toolbar-grid M3,
  R4). `toolbarIconClass(labelState, state)` gives a glyph beside a visible label `--muted-foreground` (7.98:1 on
  the band) at rest; an icon-only control's glyph keeps `--foreground` because it is the label, and a muted one
  would read as a shaded control. Open, selected, armed and the pen take the label's ink. It applies to the
  **band only** (the deck and the page header's two toolbars); the selection bar and the diagram-corner cluster
  keep today's ink. `command-surface.spec.ts` reads every colour a deck control paints at 1912 × 1080, pen held
  and nothing armed, and asserts that none but the pen's has OKLCH chroma above 0.06.
- **A toolbar run or cluster is keyed by a stable identity** (the item's id, the cluster's id), never by position and never by a changing element type: React re-creates positionally keyed siblings and the focus handoff (ADR-0135/ADR-0111) then announces a still-present control as gone. See `docs/TECH_DEBT.md` #504.
- **Two marks between controls, and one is a placement the registry declares** (toolbar-grid M3, D-4). The
  full-height divider is the boundary between deck groups; the short **inset rule** is the finer mark inside
  one: between a group's sections, before the tools that follow the pen, before the history track, and before the
  Settings… gear that closes the DO row. The last three come from `ToolbarItem.ruleBefore` and `groupTail` and
  exist **from `--container-roomy` only** (79 rem of deck, 80 rem of window): below it each costs a line at
  1024 with Link armed (DO has 5.2 px free there; the gear costs 12 px and the two rules 24, measured), so the
  gear stays after Analysis (the registry order decides; Earned value is inside that menu) and Author has no extra rules,
  and the 1024 floor keeps every row's line count in every state **except one that already wrapped before this**: Add
  armed with its longest label ("Adding Finish milestone") puts DO on two lines at most stage cells today
  (`m0-measurement.md` §0.3), and keeps exactly those two (`floor-states.spec.ts` drives Link armed and Add armed at the
  floor). The deck forces `quietIcons` on for every control (`Deck`), where `Toolbar` defaults it off.
- **A shaded control is quiet, not dimmed** (M6 V3). `toolbarControlVariants`' `disabled` is
  `text-muted-foreground bg-transparent shadow-none` and `cursor-default`, no longer `opacity-50`: a lens
  that is on but shaded keeps a 2 px underline in the same ink, and `forced-colors:[color:GrayText]` keeps
  a shut control distinguishable where the mode overrides `color` to `CanvasText` on everything. The
  ink is 7.98:1 on the band, where an alpha composites against whatever sits behind
  it and was a figure nobody gated. ADR-0082's shading stays — a state the reader can change is shaded
  with its reason, never hidden. **The Author group no longer wears a locked outline while the pen is not
  held** (toolbar-grid M1, owner decision CQ-2): the shaded ink is the channel, and the pen leading the group
  says why.
  **No control on the deck is louder than the rest at rest**: the held pen (`Stop editing`) takes the ordinary
  `selected` look (ADR-0133, amended 2026-12-30), and amber on the deck means an armed tool.
- **`Filter ▾` shows how many attributes are on** (M6 V4a): `ToolbarPopover`'s `badge` draws a count on the
  glyph's corner (`h-3.5`, out past the funnel at `-top-2.5 -right-2`, capped at `9+`) — no width — with the
  sentence ("2 filters on") as its `aria-describedby`.
- **Whether a label shows is declared on the item and decided in one place.** Every registry item
  carries `labelVisibility: 'always' | 'never' | 'roomy' | 'roomy-fine' | 'fits'` (default `'always'`; the old `'auto'` and
  the `{ atLeast }` band form are gone). One resolver, `resolveLabelVisibility`, and one class helper,
  `toolbarLabelClass`, both in `toolbar-styles.ts`, serve `Deck`, `Toolbar` and every trigger.
  `'never'` is for the glyphs that are genuinely universal (zoom ±, fit, undo, redo).
- **`'fits'` is the selection bar's own** (2027-01-01): labelled while the dock under the diagram is at least
  `--container-selection-bar` (66 rem) wide, which is when every name fits on one line, and icon-only below it,
  through `@max-selection-bar/dock:`. Logic, Progress, Edit and Delete stay `'always'`. No button leaves the bar
  at any width, and each keeps its name for a screen reader and in its tooltip.
- **`'roomy'` is a container query on the deck, and it is the only width-dependent label there is on the deck.**
  The label is `sr-only` below `--container-roomy` (**79 rem**, `globals.css`: the deck's own measured
  width in a 1280 px window), via the **named** variant `@max-roomy/deck:` — never an arbitrary
  `@max-[…]` value, because the design system has no arbitrary values. The deck declares
  `@container/deck` on its root (a block-level box as wide as the band, so `contain: inline-size`
  costs nothing; see the container-query trap in `UX_STANDARDS.md`). `Toolbar` is not a container, so
  there `'roomy'` resolves to `'always'`. Because CSS can hide the label with no JavaScript involved,
  a `'roomy'` control always mounts a `description` tooltip, and only a plain `onActivate` item — the
  kind `ToolbarButton` renders and gives that tooltip — may declare it (`defineToolbar` refuses the
  rest). **Two today, both `'roomy-fine'`** — the same rule for a mouse, and icon-only under a coarse pointer at
  every width (`pointer-coarse:`). **Apply levelled dates…** because the word cost touch a deck line at 1280
  (owner decision, 2026-10-09). **Baseline overlay** (owner decision, 2026-10-12, reversing the 2026-10-10
  icon-only one): it prints **Baseline** (`visibleLabel`; the name is still
  "Baseline overlay") on a mouse from 79 rem and is a glyph and a tooltip below it and under any touch pointer,
  because with the word on, touch LOOK wraps at 1280, 1440 and 2160 with a conflict showing (`m0-measurement.md`
  §5). Comments, Settings… and Resource view were `'roomy'` until M6 and the M5 review; all three are `'never'`
  now (owner decisions, 2026-10-10), keeping an `aria-label` name and a `description` tooltip. Baseline
  overlay's glyph is `Diff`, not the `Layers` that `Baselines…` wears in Analysis nor Compare revisions'
  `GitCompareArrows`. **Recent edits wears `History`**, the glyph of a list of past states, where it wore the
  caret every menu button wears.
- **Free space is used: a menu command promotes onto the deck by a declared ladder** (toolbar-redesign M5,
  R9, spec §4.11). The stages are six rem viewport thresholds — `PROMOTE_80` (1280 px), `PROMOTE_90` (1440),
  `PROMOTE_100` (1600), `PROMOTE_119_5` (1912), `PROMOTE_135` (2160), `PROMOTE_160` (2560) — so a reader who raised the default font size gets the room
  in text terms (a 1280 px window at a 32 px root is 40 rem and promotes nothing). Each entry has a stage
  **per pointer**, because the same command is wider under a finger: the thresholds are committed in
  `promotion-ladder.ts` and derived from the measured widths in `promotion-widths.{fine,coarse}.json` by
  `computePromotionStages`, which fills each deck row's free width in rank order, skips an entry that does not
  fit, carries every promoted entry forward and **reserves the worst stress state** (a cycling conflict
  read-out on LOOK, a peer's pen on DO) and 2 px more. `--container-roomy` stays 79 rem, one rem under the
  first stage, so nothing promotes while compact labels are still hidden. A promoted item is always
  labelled, its tooltip says where it goes in a narrower window ("Moves into the ‹menu› menu in a narrower window"),
  and a set of alternatives (Colour by, Link kind) is a flat run
  of `aria-pressed` buttons under an `aria-hidden` caption — never a nested `role="group"`. The ladder is
  **not a width mechanism**: nothing measures the deck, and `deck-no-measurement.structural.test.ts` still
  holds. At each stage cell a row is ≤ 15 % empty on both pointers, or no command left in a menu would
  fit; between the cells a sweep every 40 px holds a ceiling (30 % from 80 rem, 33 % under it where nothing
  promotes) — SC-17, restated honestly in `docs/specs/toolbar-redesign/m5-measurement.md` §3 and asserted by
  `e2e-workspace-fit/promotion.spec.ts`, which has its own config and CI step.
- **A popover panel's width is a named token.** `ToolbarPopover` takes `panelWidth: 'default' | 'wide'`
  and `usePopoverPanel` maps them to `--container-popover` (20 rem) and `--container-popover-wide`
  (44 rem, View ▾'s three columns), each capped at the viewport less 1 rem — tokens in `globals.css`,
  not arbitrary `max-w-[min(…)]` values, which the sizing ratchet counts.
- **A command surface is horizontal.** `Toolbar` carried an `orientation` prop for Graphite's 48 px
  mode rail; ADR-0109 D2 deleted that rail, and the prop sat with **no consumer at all** while this
  clause went on documenting the rule that governed it — dead code kept alive by a standard
  (`docs/TECH_DEBT.md` #190). Both were removed together on 2026-08-26, so the code and the standard
  could not disagree about which existed. If a vertical surface is wanted again, the branch is a few
  lines; the part to get right is the **announcement**, since a stack that tells assistive technology
  it is horizontal is wrong about the only thing `aria-orientation` exists to say.

**The one exception: below `lg` the deck is a single scrolling line** (toolbar-redesign M3, R6/US-6,
ADR-0185 D5; `docs/specs/toolbar-redesign/m3-measurement.md`). The wrap above is budgeted from the 1024 × 600 floor up; under 64 rem it cost
355 px (640 wide) to 603 px (320 wide) of the window, so the body had no height and the foot row was
below the window with nothing to scroll. `max-lg:` therefore puts DO then LOOK on one `flex-nowrap
overflow-x-auto` line (the editing row leads below the floor, owner decision 2026-10-10; the rows are
**rendered** in that order by `use-deck-row-order.ts`, never reordered with CSS `order`, so the Tab and
arrow sequence is the order on screen — WCAG 1.3.2, 2.4.3 — and LOOK above DO at 1024 and wider is untouched), and **reachability is still structural**, now by three things rather than by
the wrap: `scroll-px-8` and a focus handler that calls `scrollIntoView({ block: 'nearest', inline:
'nearest' })` (keyboard focus only, and only where the deck overflows), so a focused control is never
flush with the edge or under the fade; `max-lg:deck-edge-fade`, a mask whose two widths are driven
by the scroll position (`animation-timeline: scroll(self inline)`), so a reader sees the line goes on
even where overlay scrollbars hide; and `usePopoverPanel` / `Menu`'s viewport clamp for an overlay
opened from a half-scrolled trigger. A short-but-wide window (1280 × 600) keeps its two rows (CQ-3).
**`squat`** (`@custom-variant squat`, a container query `(width < 64rem) and (height <= 26rem)` on the shell
frame `.shell-frame`, named `app-shell`; pinned in `lib/breakpoints.ts`, ADR-0213) is narrow **and** short: the
shell itself scrolls and the band scrolls away, so a 640 × 360 or 320 × 256 window (or a 1280 × 800 window at
text-only 200 %, which is 40 × 25 rem) reaches the foot row by scrolling to it. Its `rem` is the root size in
force, so a browser text-size setting and a user style sheet's `html { font-size: 200% }` both answer. `xs` (26 rem) is the narrower step the app header uses to
drop its plan identity under the brand.

**The "Diagram viewport" cluster** (toolbar-redesign M4) is a `toolbarCardVariants` card at the diagram's
bottom-right: Zoom out, Zoom in, Fit to plan (a frame glyph) and the Minimap toggle, `shadow-sm`, inside the
canvas surface scope, tooltips opening **above** it and closing when pressed. It is anchored to the
**visible** stage, not the canvas's own box (which a short stage clips), and where the visible stage cannot
hold the 46 px (fine) or 54 px (coarse) card plus its 12 px inset it is withdrawn with `visibility: hidden`
rather than drawn clipped; Fit to plan is then still in `View ▾`.

**What this costs, stated:** a surface that wraps has a height that is a function of its width, so a
narrow window buys its commands with vertical space the content would otherwise have. That is the
trade, made deliberately — all commands visible when there is room. The cost is measured
and budgeted from the 1024 × 600 floor up, not defended down to a phone width.

There is no per-item prominence field: `ToolbarItem.tier` was deleted at toolbar-redesign M7 (ADR-0185;
`docs/TECH_DEBT.md` #193, closed), because the deck has no ranking and will not get one. A label is
`labelVisibility`, and where an item sits within its group is `order`.

**A preset is still a command, not a derivation.** Resizing preserves the scale a user chose; it
never re-derives it (ADR-0056). That rule was never about the ladder and outlives it.

#### A roving container catches the focus somebody else drops (ADR-0135)

**The rule:** _a roving container hands focus to itself when a focused child is removed by something
other than the reader, and says what left._ It is implemented once —
`components/ui/toolbar/use-focus-handoff.ts` — and called by both `Toolbar` and `Deck`; a structural
gate asserts that neither carries its own copy **and** that both import it.

Why it needs saying at all: this product had answered "where does focus go when a control
disappears?" four times, always for an unmount the reader themselves caused. It had never answered it
for one they did not. On a multi-tenant plan a peer can change a plan-level setting while you hold
the pen, and your next refetch takes a control out from under your focus ring — measured, with focus
landing on `<body>` (`docs/TECH_DEBT.md` #204(c)).

**Authoring:** if an item's `isVisible` can flip because of somebody else's write, give it a
`lostReason` — a **static** string about the CONDITION ("This action applies only to a WBS summary.",
`selection-actions.tsx`), never a `(ctx) => string` like its neighbour `disabledReason`. A
function has no honest moment to run: at focus time it describes the world before the change, and
afterwards the item it would read is gone. The field is optional, so a development-only warning marks
each gap the first time it is reached; where a sentence would be a guess, **omit it** — the reader is
still told what left and where they are.

It does **not** apply where the predicate is a build-time `VITE_` constant (inlined, ADR-0088 D1, so
it cannot flip under anybody), to a `presentational` read-out (never a roving stop), or where only
the reader's own action can remove the item.

#### One geometry on a command surface (ADR-0110)

**Every control on one surface takes the same box, whatever renders it.** A plain command and a
split-button or popover trigger are different components; they are not different geometries.

The deck shipped with two, and nobody chose the second: `Deck` applied a stacked
icon-above-label geometry on the `ToolbarButton` branch only, so every `render`-branch item — the
split buttons, the popover triggers, the search field — bypassed it and kept its label beside its
icon. One `if` with a side effect on layout, and the result was labels sitting on alternating
baselines across a single row, which is what the product owner reported: _"the text on the toolbars
being different heights draws your eyes."_ Nothing was wrong in either branch. The wrongness lived
only in the relationship — the ADR-0093 shape.

So, for any surface holding a mixed set of controls:

- **The height is declared once and applied to every branch**, including the ones a `render` item
  brings its own markup to. On the deck that is `min-h-(--control-h)` (36 px, 44 px under a coarse
  pointer, ADR-0118); the width minimums (`min-w-9` icon-only, `min-w-12` labelled) are the same in
  both branches, and the label is the one type size the shared control declares (`text-sm`) — the
  `text-micro` step the deck once forced on a labelled command was removed in
  `docs/specs/object-bar-defects/` M3.
- **A group has no caption to size.** The captions that folded their group, and were roving tab
  stops, are gone; what marks a group now is an inset hairline, and the group's name reaches
  assistive technology through its `aria-label`.
- **The card stays on its side.** A group is one row of controls, so the deck's scarce axis, height,
  is spent on controls rather than on a caption row.

**What it measured, so the next reader does not re-derive it:** worst within-row label spread
**12 px → 3 px**; deck height **116 → 108** at 1920/1646/1440 and **116 → 224 at 1280**, where the
cards wrap from two lines to four. The 1280 cost was put to the product owner with the number and
taken knowingly. `docs/TECH_DEBT.md` **#187** carries the residual 3 px with three falsified
hypotheses attached, so nobody re-runs experiments that have already been run.

### One theme

**There is one theme and no picker** (ADR-0097). It is declared at `:root`, no class is stamped on
`<html>`, and every stored preference — `dark`, `light`, `system`, or anything else — resolves to
"stamp nothing", which is what makes a flash of the wrong theme structurally impossible rather than
merely avoided.

> **This heading read "Dark & light mode — both are first-class. Preference is light / dark /
> **system**; the `.dark` class on `<html>` flips every token … reviewers check both" until
> 2026-08-19 — immediately above a section that opens "this is now the product's only theme".** Two
> answers on one page, and the wrong one first. Corrected rather than deleted, because the
> instruction it carried ("reviewers check both") was a real habit and a reader needs to know it has
> lapsed rather than to find it silently gone.

The mechanism that would carry a future dark theme is **kept live rather than deleted**:
`theme-boot.js` still runs and still has its test, `THEME_SELECTORS` is a one-element list, and
`Theme` stays a union. The cost of bringing dark back is a block of values and one entry — about 110
declarations, comparable to what `.dark` used to hold. What that does **not** buy is the judgement:
choosing those values is a week of design work, and a dark diagram whose colours carry meaning needs
its plot separations re-derived rather than re-tinted (`--plot-*`, ADR-0097 Landing E).

### The palette (Graphite)

**This is the product's only theme, and it is declared at `:root`** (ADR-0097) — no class is
stamped on `<html>`, and there is no picker. `apps/web/src/styles/globals.css` is the source of
truth for every value; this section is the **rule**, not a second copy of the values, because a
document restating numbers it does not own is how the previous version of this section came to be
wrong about all of them.

> **This section described the navy-and-amber palette until the 2026-08-20 reconciliation pass — a
> day after ADR-0099 replaced it.** It said "Navy chrome around a light working canvas", gave
> `--chrome` as navy `#14213D` and the page as off-white `#f8f9fa`, and closed with four verified
> ratios computed against those grounds. The live tokens are `--chrome: oklch(0.154 0.009 264.3)`
> and `--page-background: oklch(0.177 0.011 260.6)` — a dark graphite chrome around a dark graphite
> page. **Both of those figures are themselves now historical**: ADR-0102 replaced Graphite with the
> light corporate theme on 2026-08-21, so the live page ground is near-white. They are left as the
> record of what this section was wrong about at the 2026-08-20 pass, not as current values — and
> the fact that a note written to correct staleness went stale in a day is the argument for
> `globals.css` being the only place a value lives. This is the governing document for colour: the
> one a next author opens before choosing one.
> Kept as a note rather than deleted, because the rules below survived the repalette and the reason
> they exist is the interesting part.

**One rule underneath it: _cool means interface, warm means attention._** Azure is the only
interactive colour, so anything blue is something you can press or have selected. Warm is reserved
for the schedule telling you something — critical, near-critical, conflict, today. A control that
borrows a warm hue and a bar that borrows the interactive one both break the same promise.

Two consequences worth stating, because both were learnt the expensive way:

1. **A pair is measured, not eyeballed.** ADR-0099 computed the palette before anything was drawn
   and two of the first choices failed: the critical / non-critical pair at **1.23:1** — the single
   most important distinction in the product, differing in hue and almost nothing else — and a white
   label on the critical fill at 3.77:1. Both are now separated on **lightness**, and the selection
   ring sits **outside** the bar because no one ring colour clears both fills.
2. **The diagram has its own family** (`--plot-*`, ADR-0097 Landing E), so the ordinary bar fill is
   not the page's primary button. A theme need never again recolour the canvas because it recoloured
   a control. The three bar states are separated by measurement and `token-contrast.test.ts` asserts
   it rather than a reader checking a swatch; the shape cue (solid outline critical, dashed
   near-critical) carries
   [WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color) regardless of hue.

Every pair that matters is asserted by `styles/token-contrast.test.ts` across the surface scopes
below. **Do not quote a ratio here** — quote the gate.

**The typeface is IBM Plex Sans**, with IBM Plex Mono for data — chosen by the product owner on
2026-08-24 from three fully-realised directions rendered on the real workspace at 1646 px, and
**self-hosted for privacy**: requesting a face from `fonts.gstatic.com` transmits every reader's IP
to a third party on first paint, which a German court has found to breach the GDPR. A per-theme
typeface was rejected on the reasoning that it would shift layout and pull a second font at runtime
for no accessibility or brand gain colour does not already deliver — and with one theme the question
no longer arises.

**This paragraph said "The typeface is Space Grotesk" until 2026-08-29**, five days after the face
changed, in the document that tells the next person what to author in. That is the drift class
ADR-0058 exists for, and it had happened once before here — the Family line above named Inter
through the Space Grotesk era as well. Two wrong answers, on one page, across two decisions. It is
now gated: `typeface-reach.structural.test.ts` asserts that this document's stated family agrees
with `--font-sans`, so a third face decision cannot leave this line behind.

### Surface scopes (ADR-0055)

A **surface scope** answers "what does this token mean _here_". It exists because one product
carries regions whose grounds are genuinely different — when it was written, a navy chrome band
above an off-white page; under Graphite, a near-black rail and command band against a slightly
lighter graphite stage — so `--muted-foreground` cannot be one colour. The mechanism outlived the
palette that motivated it, which is the argument for it. The first attempt gave the header three bespoke tokens
and no muted grey, and every piece of secondary text in the chrome fell through to the page's grey:
invisible on navy, in six separate places.

> **This section used to explain scopes via the Corporate theme, which no longer exists.** ADR-0097
> collapsed the product to one theme, so a scope is now the only mechanism by which a token means
> two things — which makes it more load-bearing than when it was one of two. The old text also said
> "three scopes" and "a complete 17-token family" while a passage further down said five: two
> answers on one page, which is worse than either being wrong alone.

There are **six** scopes — the page plus five:

| Scope    | Where                            | Applied by                 |
| -------- | -------------------------------- | -------------------------- |
| _(page)_ | everything by default            | `:root` — nothing to apply |
| `chrome` | the top band                     | `<Surface tone="chrome">`  |
| `panel`  | the Project Explorer rail        | `<Surface tone="panel">`   |
| `brand`  | the public screens' navy panel   | `<Surface tone="brand">`   |
| `auth`   | the card that panel is joined to | `<Surface tone="auth">`    |
| `canvas` | the diagram, and the Gantt panel | `<Surface tone="canvas">`  |

`:root` declares a **complete family of 31 names** per scope: the 18-name base — fill, foreground,
muted (+ foreground), border, input, accent (+ foreground), primary (+ foreground), field
(+ foreground, + muted-foreground), destructive/success/warning/info **text**, and ring — plus the
**13 closure members** the status fills pull in (`destructive`, `secondary`, `success`, `warning`,
`info` and their foregrounds, and the three hover fills). A `[data-surface]` rule then rebinds the
ordinary semantic names to that family. Inside a scope, `bg-background` **is** the header's navy or
the diagram's ground, and `text-muted-foreground` **is** a grey validated against it — so no
descendant component changes at all, and none of them learn where they are.

**The count is an output, not a target.** `styles/token-architecture.test.ts` derives the family by
closure from what a compiled utility can composite, so "31" is what that computation currently
returns rather than a number anybody chose. Quoting it here is a convenience for the reader; the
gate is the authority, and it was 18 before the closure and will move again.

Three rules keep this honest:

- **A family is complete or it is a trap.** A missing token silently falls through to the
  page's value, which is the original bug. `styles/token-architecture.test.ts` fails, naming
  the missing token.
- **The families have no Tailwind utilities.** `--chrome-*` and `--panel-*` are deliberately
  absent from `@theme inline`, so `bg-chrome` does not compile. `<Surface>` is the only route
  in, pinned by `components/ui/surface-seams.structural.test.ts`.
- **`@theme inline` is load-bearing.** `inline` is what makes utilities compile to
  `var(--token)` rather than a value resolved once at `:root`. Drop it and every scope
  silently stops working, with no error and a diff that looks like a tidy-up. Pinned by test.

**There are six scopes, and the bar for a seventh is written down.** `chrome` (the app's top band),
`panel` (the navigator rail), the page (`:root`), `brand` (the public screens' navy panel) and
`auth` (the card beside it) since ADR-0077, and `canvas` (the diagram and the Gantt panel) since
ADR-0097 Landing E.

> This sentence said "five, and the bar for a sixth" and dated itself — _"this sentence becomes
> wrong the day it lands"_. It landed; the sentence is corrected rather than left for a reader to
> notice the caveat. **A seventh is a bigger commitment than the sixth was**: the bar (ADR-0077 §1,
> five conditions) has not changed, but a scope now costs 31 declarations rather than 18, thirteen
> of which need a derived value clearing its own pairs against that surface's fill.

Those last two were the odd ones, and **ADR-0097 changed why they exist without changing that they
do**. They were justified as **theme-invariant** — identical in Light, Dark and Corporate, because a
signed-out visitor cannot choose a theme and `theme-boot.js` chose one for them. There is now **one
theme**, so that argument distinguishes nothing and is dead.

They survive on a better reason they had all along: they are **designed differently from the page**,
and measurably. `auth` was proposed for retirement on the strength of the dead argument; measuring it
reversed the decision — 15 of its 18 tokens differ from their page counterparts and **12 differ
perceptibly**, led by a focus ring at Δ0.39 OKLCH that ADR-0077 M7 derived up from a failing 2.02:1
to clear WCAG 1.4.11. Retiring it would have discarded that derivation along with the field fill,
four status inks and the white card that separates the login from an off-white page. Two gates now
pin it (`token-architecture.test.ts`), so if a later change quietly aligns `auth` to the page it
really has become dead weight and can be retired deliberately — rather than left as 18 aliases that
look like a decision and are not one.

**Do not "fix" either to follow the theme.** The login is deliberately one fixed look.

A scope is a whole parallel vocabulary that every future value change must be applied to once more,
so **add one only when all five of ADR-0077 §1's conditions hold**. The load-bearing one: the
region's fill must be chosen for a reason the page's fill structurally cannot serve. If descendants
would have to know where they are, it is not a scope — it is a component with props.

**A scope cannot repaint a `Card`.** `--card` is deliberately not a rebound name, so a
component that needs a scope-coloured container builds one from `bg-background` rather than wrapping
`Card` — which is what `AuthShell` does. This is a feature: `Card` means the same thing everywhere.

**The brand surface's parts (ADR-0077, ADR-0179).** `BrandCard` (`components/layout/brand-card.tsx`)
is the navy-and-card composition the public screens and the larger-screens page share: `fit="content"`
sizes it to its content, otherwise it is the fixed 40rem public card. `BrandPanel`'s `split` says when the
decorative half appears — `'md'` from the `md` breakpoint (public screens, unchanged) or `'md-tall'`
only when the window is also `tall`. **`tall`** is a named variant (`@custom-variant tall` in
`globals.css`, `min-height: 36rem`) — write `md:tall:…`, never the arbitrary media query.
`ViewportNotice` and `ViewportBanner` (`components/layout/viewport-notice/`) are the signed-in layout's
"designed for larger screens" page (a native `<dialog>`, never unmounted) and its live-narrowing strip;
both read the one floor, `DESIGNED_MIN_WIDTH_QUERY` (`lib/breakpoints.ts`, `(min-width: 64rem)`, pinned to
Tailwind's `lg`). Copy states the floor with `designedMinWidthPx()`, which follows the root font size.

**A field is not a surface.** `--field` / `--field-foreground` /
`--field-muted-foreground` are their own pair set, because an input inside the navy chrome
is white: its ink and its placeholder belong to the field's colour system, not the band's.

**A control boundary is not a divider.** `--input` and `--border` once shared a value, and
because `--field` is deliberately identical to the surface it sits on, that made a text
field's outline — the only thing saying a field is there — 1.26:1 in every theme. WCAG 1.4.11
exempts a decorative separator and does **not** exempt this, so `--input` is now its own
per-surface token held at ≥ 3:1 by `styles/token-contrast.test.ts`. Reach for `border-input`
on anything whose edge identifies a control (fields, `outline` buttons, an unfilled chip);
`border-border` is for dividers only.

**No raw colour literals in `className` or `style`.** A literal cannot follow a surface scope
and is invisible to `token-contrast.test.ts`, so a hard-coded `#666` looks right on the page
and disappears on navy with nothing in the build to say so. The lint rule lives in
`packages/config/eslint/react.js`. It covers `src/components/**`, `src/features/**` and — since
2026-08-06 (ADR-0077 M0-T3) — **`src/routes/**` and `src/app/**`, which is where every public,
signed-out screen lives**: until then a hard-coded navy on the brand panel itself would have
linted clean, on the one surface a stranger sees first. The Canvas 2D painter is exempt
(`fillStyle` takes a string, and `render/palette.ts` resolves tokens at runtime). A `mask-image`
alpha stop is a legitimate literal — the browser reads the gradient's alpha, so it is never
painted — and takes a scoped `eslint-disable-next-line` saying so, never a rewrite to `black`,
which would slip past the regex while changing nothing.

---

## Accessibility requirements (WCAG 2.2 AA — enforced)

- **Semantic HTML first**; ARIA only to fill genuine gaps.
- **Keyboard:** everything interactive is reachable and operable by keyboard,
  logical tab order, no traps (except intentional modal focus traps).
- **Visible focus:** a clear `ring` focus indicator on every focusable element;
  never remove outlines without an equivalent. **Under `forced-colors: active` the `ring` is not an
  equivalent and one unlayered rule supplies the outline for the whole product** — see below.

#### Windows High Contrast gets a native outline, from one unlayered rule (`#324`)

The house convention is `focus-visible:outline-none` plus a `focus-visible:ring-*`, and a `ring` is a
`box-shadow`, which `forced-colors: active` **computes to `none`**. Measured in Chromium against the
production build with the control focused by keyboard, a screenshot of its box before and after `Tab`
was byte-identical: every focusable control in the product had **no focus indicator at all** in that
mode — WCAG 2.2 §2.4.7, level A.

`globals.css` ends with one block, and **it is deliberately outside every `@layer`**:

```css
@media (forced-colors: active) {
  :focus-visible {
    outline: 2px solid Highlight;
    outline-offset: 2px;
  }
}
```

**The layer is the whole mechanism.** Tailwind v4 emits its utilities inside `@layer utilities`, so
`.focus-visible\:outline-none:focus-visible` is a layered (0,2,0) and this is an unlayered (0,1,0) —
and an unlayered declaration beats every layered one regardless of specificity. That is why one rule
overrides 61 occurrences across 49 files without touching a call site, and why tidying it into
`@layer base` **as written**, where every other global rule in that file lives, silently turns the
ring off again. `apps/web/src/styles/focus-ring.structural.test.ts` refuses that edit;
`apps/web/e2e-forced-colors/` asserts on pixels in a real browser against the production bundle.

**The considered alternative was `!important` inside `@layer base`, and it works** — `!important` is
resolved before layer order, so it beats a non-important declaration in a later layer, and the
`prefers-reduced-motion` block eight lines above the forced-colours rule is exactly that mechanism.
Unlayered was preferred because it stays **extensible**: overriding a non-important unlayered rule
needs only `!important` in any layer or more specificity unlayered, where overriding an `!important`
in the first-declared layer needs an earlier layer, which does not exist. Recorded because the
original comment claimed unlayered was the only mechanism, one paragraph from a working
counter-example in its own file.

**So authoring is unchanged.** Keep writing `focus-visible:outline-none focus-visible:ring-2
focus-visible:ring-ring focus-visible:ring-offset-2`; the forced-colours case is handled for you.
What you must NOT do is paint a focus indicator with `box-shadow` **instead of** the `ring` utilities
and assume it is covered — it is the `:focus-visible` selector that this rule keys on, not the
utility. And a control whose indicator must differ in **shape or position** (not merely colour) is
the one case the universal rule cannot serve, and is the trigger to revisit the per-primitive
migration that was withdrawn with it.

- **Focus management:** move focus on route change, dialog open/close; return
  focus to the trigger on close.
- **Contrast:** ≥ 4.5:1 body text, ≥ 3:1 large text and UI component boundaries.
- **Never colour alone** to convey meaning — pair with icon/text.
- **Forms:** programmatic label per control; errors linked via
  `aria-describedby` + `aria-invalid`; first invalid field focused on submit.
- **Targets (ADR-0118):** ≥ 24×24px everywhere (WCAG 2.2 §2.5.8, AA — gated);
  **≥ 44px under `pointer: coarse`** (§2.5.5 Enhanced, AAA — the house rule,
  not the law), with any surface that cannot meet it named in ADR-0118 §D1 and §D6
  alongside its non-pointer equivalent — **three entries today**, a breadcrumb crumb,
  `icon-sm`'s dense-row consumers and the Gantt grid divider (ADR-0188 D3; its typed twin is
  `View ▾` › Columns › `Table width`). The fine-pointer default stays 36px.
- **A pointer-only affordance (ADR-0173 D3).** A drag handle may be `aria-hidden` and unfocusable
  **only** where the same view offers a typed, single-pointer equivalent that reaches every value the
  drag reaches (WCAG 2.2 §2.5.7 — arrow keys are not one). Under `pointer: coarse` it is **omitted, not
  enlarged**, when a 44px target would cover a neighbouring control; the equivalent is the route.
  Example: the Gantt's column edges and the `View ▾` width fields. Its 24×24 is measured directly by
  its journey, because it has no role for the deck sweep to find.
- **Motion:** honour reduced-motion. **Live regions** announce async updates
  (toasts, validation, loading completion).

Tooling: `eslint-plugin-jsx-a11y` (CI), automated a11y assertions in Playwright
journeys, and manual keyboard + screen-reader checks for significant UI. The
**Accessibility Reviewer** agent audits non-trivial UI.

#### Forced colours (ADR-0191, `docs/TECH_DEBT.md` #505)

A Windows contrast theme is the reader's palette, so the product draws with system colours there and
does not argue. The facts that govern every rule below were measured, and are gathered here from the
places they used to be scattered (the focus ring above; the toolbar's pressed member, `deck-tracks-forced-colors.spec.ts`;
the viewport notice's card; the conflict readout's icon):

- **What the mode does.** It replaces author `color`, `background-color` and `border-color`, computes
  `box-shadow` to `none`, and leaves `opacity` and a native `outline` alone. A `forced-color-adjust: none`
  element keeps its author colours, so a fill that must show (a solid bar, a `Highlight` backplate) opts out,
  and the opt-out **inherits**: put it on a fill and never on a container that holds controls.
- **The focus ring** is the unlayered `:focus-visible` outline in `Highlight` (above). A `Highlight` mark behind
  a control would hide it, which is why a selection is an edge and not a fill.
- **A shaded control is `GrayText`.** The same unlayered block carries one rule for `aria-disabled='true'` on
  interactive roles, setting `color` and `border-color` to `GrayText` and `opacity` to 1. The roles are
  `button`, `a`, `input`, `select`, `textarea`, `summary`, and `role` button, link, menuitem (and its radio and
  checkbox forms), option, tab, treeitem, gridcell, radio, checkbox, switch, combobox, spinbutton and slider.
  Containers (`row`, `group`, `toolbar`, `menu`, `listbox`, `tablist`, `grid`, `treegrid`, `tree`, `dialog`) are
  left out because colour inherits and greying one would grey its live children. It excludes
  `[aria-pressed='true']` because the toolbar's pressed-and-shaded member paints a `GrayText` fill with `Canvas`
  ink. **A new shaded primitive needs nothing**; a component that paints its own shaded state under
  `forced-color-adjust: none` excludes itself by state and says so. The role list is
  `focus-ring.structural.test.ts`'s, and `docs/COMPONENT_LIBRARY.md` links here.
- **A mark that carries meaning by fill** (a bar, a chosen switch member) gets a `forced-colors:` form that carries
  it by system colour and by shape. The vocabulary is `components/ui/forced-colors.ts`. The Gantt: a task bar is a
  1 px `CanvasText` edge on `Canvas`; a critical bar's edge is 3 px (wider, not double: a double border at 14 px is
  1 px lines that anti-alias to grey); a summary bar and a milestone are solid `CanvasText` (the summary keeps an
  edge); progress is a band held 1 px inside the edge so a finished task still reads as outlined; the armed outline
  and grips are `CanvasText`.
- **A selection is an edge, not a fill.** The Gantt's selected row is a 4 px `Highlight` pseudo-element on its
  sticky first cell. A `Highlight` fill needs `forced-color-adjust: none`, which un-forces every control inside it
  (ADR-0191 D2).
- **A card with no edge of its own** takes `border` and `CanvasText` so it does not dissolve into the ground
  (`viewport-notice.tsx`, via `FORCED_EDGED_CARD`); **an icon that carried status by hue** takes `CanvasText` and
  keeps its shape (`conflict-readout.ts`).
- **A canvas bitmap keeps its own palette** (ADR-0191 D3): the TSLD diagram is not repainted from system colours.
  It stays visible; `docs/TECH_DEBT.md` #508 tracks the choice.
- **Checks** live in the suite of the surface they test, assert computed system colours first and a screenshot
  difference second, and have a `forcedColors: 'none'` control (`docs/FRONTEND_QUALITY.md`).

---

## Page archetypes (ADR-0097 Landing A)

Six components in `apps/web/src/components/ui/page/` decide, **once**, what every
screen's frame, heading, section, empty state, loading shape and row look like.
Before them the frame was hand-written **fourteen** times and the page heading
**sixteen** — fourteen and sixteen chances for one screen to be padded or ranked
differently from its neighbour, and no way to change the measure once.

| Archetype                     | Owns                                                                                                                                                                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PageContainer`               | the measure, centring and padding. Renders a `<div>`, **never a landmark** — the app shell already provides the single `<main>`                                                                                                       |
| `PageHeader`                  | the page's one `<h1>`, its `aria-describedby` description, and the primary action                                                                                                                                                     |
| `SectionCard`                 | a section's heading **rank** (`<h2>`), and a named `<section>` so each section is a `region` a screen-reader user can jump to                                                                                                         |
| `EmptyState`                  | what a screen or a section says when it holds nothing — two sizes, and the action is **optional**                                                                                                                                     |
| `Skeleton`                    | the loading **material** only (`on: 'page' \| 'muted'` names the ground it is drawn on (renamed from `surface: default \| muted`, via `on: canvas`; `canvas` collides with the TSLD's vocabulary)); each archetype owns its **shape** |
| `SkeletonText`                | a placeholder sized by a caller-supplied `sample` string (`visibility: hidden` text), so a `fit` column has something to fit                                                                                                          |
| `LoadingShape`                | a pending surface's accessibility contract: one status sentence outside any `aria-busy` subtree, the shape `aria-hidden`                                                                                                              |
| `DataTableSkeleton`           | `DataTable`'s pending render (exported from `data-table.tsx`): the real headings, `Column.sample` cells, under one `LoadingShape`                                                                                                     |
| `ListRow` / `ListRowSkeleton` | one row's rhythm (`--row-h`), and the skeleton that matches it exactly; its subject wraps and never clips (ADR-0184)                                                                                                                  |

**A list row's subject wraps; it never clips** (ADR-0184, extending ADR-0146 D3/D4). `RowSubject`'s name, Draft
badge and `project · client` are never `truncate`d, ellipsised, clamped or reordered: one line when they fit,
otherwise the context moves whole under the name, in whole 20 px steps with no vertical gap. `ListRow`'s trailing
block drops beneath its primary block when the primary would be under `7rem` (`min-w-28`), which never happens at
or above the 1024 px floor. A row's height is therefore content, not a constant; `title` is not the remedy for a
clipped name (it is invisible to keyboard and touch).

**The authoring rule: reach for the archetype, or raise the requirement — never
invent a one-off.** A hand-rolled frame that happens to match today's archetype
looks identical on screen and drifts the first time either changes, which is a
defect nobody can see. A screen that needs something these do not offer wants a
seventh archetype, not a bespoke layout in a feature folder.

**For `PageContainer` that rule is computed, not remembered**
(`page-container.structural.test.ts`, `docs/specs/page-frame-consolidation/`).
The archetype shipped and **nine route files went on hand-writing the frame
anyway** — thirteen sites — until 2026-09-16, because nothing stopped them: the
paragraph above was true, agreed and unobserved. The gate refuses any class
string co-occurring `mx-auto`, `flex-1` and a `max-w-*` cap outside the
archetype, reading balanced string literals rather than lines, since the frame
is a set of classes whose order is arbitrary and an exact-string scan is
defeated by reordering them.

Two screens are **declared exceptions carrying their reasons** — `account.tsx`
(`max-w-2xl`) and `onboarding.tsx` (`max-w-lg`, vertically centred) are both
narrower than any measure the archetype offers, so adopting `narrow` would
_widen_ them. A third exception costs somebody a written reason, which is the
point. If a screen needs a measure that is not on offer, that is the
"raise the requirement" branch above, not an exception.

Two things `EmptyState` is deliberately **not** for. An action it cannot offer is
not a degenerate case: a Viewer who cannot act is told who can, and a required
`action` prop would force that into a lie. And a settled one-liner like "Nothing
needs you right now" is a **fact**, not an absence to be resolved — giving it an
icon and a frame dresses a good outcome as a problem.

## Loading states (TECH_DEBT #234 + #341, `docs/specs/loading-skeletons/`)

A pending surface does one of two things, and which one is decided by what the reader is waiting for.

- **A gate or an action gets a `Spinner`.** A gate is an answer that decides which layout renders at all (an
  access check, a route guard); an action or computation is a result the reader asked for ("Calculating float
  paths…"). The `label` is required, names what is happening, and is the single announcement.
- **A first load whose settled shape is known gets a skeleton.** Built from `Skeleton` (material) inside a
  `LoadingShape` (contract), with the shape owned by the archetype or panel that knows it, so content arriving
  moves nothing already on screen above or beside it.

The contract, in four rules:

1. **One sentence, or none.** `LoadingShape` speaks its `label` once from a `role="status"` that mounts empty and is
   filled after mount (a live region inserted already holding its text is commonly not announced).
   `announce="none"` renders the sentence as plain screen-reader text where an enclosing region already speaks
   (`QueryPanel`'s `StatusSection`, `RoutePending`, a list under a section whose page speaks).
2. **A status is never inside an `aria-busy` subtree.** ARIA 1.2 lets assistive technology defer changes inside a busy
   element, and a loading sentence is unmounted before the element stops being busy. `aria-busy` goes on the element
   that persists into the settled state and receives the content, not on the placeholder.
   `loading-states.structural.test.ts` G4 refuses a `Spinner`, a speaking `LoadingShape`, `role="status"` or
   `aria-live` below an `aria-busy` element. This was reasoned from the specification and is not observed with a
   screen reader.
3. **The material is `aria-hidden` and holds nothing focusable**, and uses `Skeleton` only (G2): the reduced-motion
   rule in `globals.css` stills its pulse, and a forced-colours rule outlines `[data-skeleton]` since that mode
   replaces backgrounds. `SkeletonText` hides its sample with `visibility`, never a transparent colour, which forced
   colours would print.
4. **A table sizes its columns by content.** `Column.sample` is one plausible value, formatted with the formatter the
   settled cell uses; `DataTableSkeleton` renders it invisibly at the column's declared width, so a `fit` column
   starts at its settled width (#341). `data-table.sample.structural.test.ts` walks the tree and requires every `fit`
   column to carry a sample or its file to be declared unsampled with a reason.

The gates: G1 declares every `<Spinner>` as a gate, an action or still `pending`; G2 refuses a hand-rolled pulse; G3
refuses an `aria-hidden` on a `<Spinner>` (the prop is silently dropped); G4 refuses a status inside a busy element.

## Component standards

Every component below is built **once** as a design-system primitive/composite
and reused. Each must ship: typed props, all interaction states
(default/hover/active/focus/disabled), light+dark correctness, keyboard +
screen-reader support, and a test. Detailed authoring rules are in
[`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md).

Entries marked **_(not built)_** are the standard for that pattern **when we
first need it** — no such primitive exists in `components/ui/` today. Don't cite
one as though it were available; build it to the entry, then drop the marker.
`ls apps/web/src/components/ui/` is the authoritative inventory.

- **Buttons** — variants `default | secondary | outline | ghost |
destructive`; sizes `default | sm | lg | icon | icon-row | icon-sm`; icon buttons require `aria-label`. One
  primary action per view. **`icon` (40px fine / 44px coarse) is the size for a
  close/toggle affordance** — it reaches the house rule through `--control-h`'s input
  axis (ADR-0118 §D2), so a panel close needs no special size. `icon-lg` was that
  special size and is **deleted**: it existed for an unconditional 44px floor that
  ADR-0118 §D2 narrowed to the coarse pointer, and its one consumer was the odd size
  out among three floating-panel controls (`docs/TECH_DEBT.md` #153, amending ADR-0100).
  **`icon-sm` (28px, both pointers) is ADR-0118 §D1's second named exception**, for a
  control inside a container whose height is fixed independently of it — a virtualized
  row. Do not reach for it to make something compact. **The Gantt's
  grid carries four further named coarse exceptions** (the `⋯`, the summary-row arrow, the sort
  headers, an open cell input — ADR-0177 D4), each marked `data-gantt-coarse-exempt` and swept as
  such by `e2e-workspace-fit`. **A divider's coarse strip has one named exception too:** the Gantt
  grid divider (`coarseStrip="none"`, `GanttPanel.tsx`, ADR-0188 D3), because 44 px would cover whole
  row menus and the Float left and Timeline headers; `View ▾` › Columns › `Table width` is its typed
  equivalent. **The `View ▾` panel's Zoom level and Colour-by radio rows stay 24 px under a coarse pointer**
  (`TOGGLE_ROW`): they clear SC 2.5.8 and not the 44 px rule, by the owner's decision of 2026-11-01
  (`docs/DECISIONS.md`, #561), so SC-13's 420 px bar holds.
  **A control that blocks itself during its own mutation uses `aria-disabled`
  plus a submit/click guard — never the native `disabled` attribute.** A native
  disabled control is removed from the tab order the instant the request starts
  and put back when it settles, so a keyboard user is thrown to `<body>` and
  returned twice per action; the guard is what actually prevents the double
  submit. This has now been re-learnt at ADR-0060 M6, ADR-0063 M6 and ADR-0074
  M2 (`TECH_DEBT` #17a) — it is a rule, not a judgement call. Native `disabled`
  remains correct for a control that is **statically** unavailable (no
  permission, nothing selected), where nothing flips underneath the user.

  **And `Button` itself shades it** (estate polish M1a, `docs/TECH_DEBT.md` #460).
  `Button`'s CVA base carries `disabled:pointer-events-none disabled:opacity-50`, which
  fires on the **native attribute only**, so the CVA also states `aria-disabled:opacity-60`
  and gates each variant's hover as `not-aria-disabled:hover:…`. A caller adds nothing to
  get the dimmed, no-hover look. Native stays fainter (50) on purpose: it leaves the tab
  order and carries no reachable reason, where an `aria-disabled` control keeps its label
  and usually a reason to read.
  **`pointer-events-none` is the caller's call, read from the bound expression.** Add
  `aria-disabled:pointer-events-none` only where the expression is purely transient (a
  request in flight). Where the expression can be true at rest (`blocked`, `!dirty`, an
  empty body), the button must take the pointer so its reason can be hovered and a click
  cannot fall through to what is behind it — refuse in the handler, and for a **submit**
  refuse in `onClick` AND in the form's `onSubmit` (Enter in a field submits regardless of
  the button). A **mixed** site adds `aria-busy:pointer-events-none` for the pending part.
  `submit-guard.structural.test.ts` enforces this with no exceptions list; before M1a it
  asserted the opposite half (that the class was present).
  **This clause is narrowed for _fields_ — see "Forms & inputs" below, and read
  the two together.** ADR-0083 D2 corrects it twice: "no permission" is not
  static (the ADR-0028 pen can be taken by a peer mid-session, so the clause
  names as its example the one case that disproves it), and static-versus-
  flipping is the wrong axis for a field anyway. It is the right axis for a
  button, whose only loss on being disabled is operability. **The button ruling
  above is untouched and correct.**

- **Forms & inputs** — label, optional description, error, and required
  indicator standardised via the `Form` primitive (ADR-0007). Consistent field
  heights (sizing scale); `aria-invalid` + linked error text.

  **A gated field is read-only, not disabled** (ADR-0083). A field's loss on
  being disabled is not operability but **readability**: the value leaves the
  tab order, cannot be copied, and — until this rule — was exempt from the
  contrast floor, so "you may not edit this" was implemented as "you may not
  read this either". Native `disabled` keeps exactly **two** jobs on a field:
  the options have not loaded, and a field above this one has not been answered.
  Both hold no value, and both resolve by the reader's own next action.
  Everything else — permission, pen, in-flight save, domain rule — is a `gate`.

  | Control                              | Gated treatment                                                                                             |
  | ------------------------------------ | ----------------------------------------------------------------------------------------------------------- |
  | Text-ish `input`, `textarea`         | `readOnly`. **No `aria-disabled`** — the field _is_ operable, and saying otherwise is a false announcement. |
  | `checkbox`                           | `aria-disabled` + `preventDefault()` on `click`. Stays in the tab order.                                    |
  | Native `select`                      | Native `disabled` — a named exception: there is no read-only `<select>`.                                    |
  | `Combobox`                           | `readOnly` on its text input, `aria-disabled` on its toggle, listbox refuses to open.                       |
  | `Button` / `MenuItem` / toolbar item | Unchanged — `aria-disabled` + guard (above, and ADR-0082).                                                  |

  The discriminator, so the next control is not a judgement call: **a control
  whose only operation is to change its value takes `aria-disabled` plus a guard
  on the one event that changes it; a control with operations beyond changing
  its value — caret placement, selection, copy — takes `readOnly`, because that
  removes mutation and keeps the rest.**

  **How.** Wrap the group in `FieldGateProvider gate={…}` (`components/ui/field-gate.tsx`)
  and pass **nothing** to the fields: the reason renders once, above them, and
  every field inside describes itself with that node. A field needing its own
  sentence passes `gate={…}` (nearest reason wins); a field that must stay live
  inside a read-only region passes `gate={null}`.

  **Shade what has something to read; omit what does not.** An edit form shades
  its fields, all of them, plus the Save. A **create** form — whose fields are
  empty by definition — collapses to its heading plus the reason, because a row
  of blank shaded controls is neither readable nor fillable.

  **There is no gated fill.** The draft proposed moving the fill to `--muted`
  and the computed contrast matrix refused it; a follow-up probe showed the
  failure is structural rather than `--muted`'s (ADR-0083 §"RESOLVED"). The state
  is carried by a **lock glyph** beside the label and by the visible reason —
  a shape and a sentence, neither of them colour (WCAG 1.4.1).

  `field-gate.structural.test.ts` enforces this: no governed control may take a
  `disabled` whose expression mentions `writable`, `canWrite`, `holdsPen`,
  `gate`, `gating`, `isPending` or `readOnly`. The rule needs the gate because
  the rule alone is what the codebase already had — 38 call sites each deciding
  independently — and the API alone is what ADR-0082 and ADR-0064 both record
  failing: a correct pattern applied to one control and not its neighbour.

- **Tables (DataTable)** — one table component owning the four **states** every resource list
  needs: loading (a skeleton showing the real column headings, under one status sentence), error with retry, empty (the caller supplies the icon, copy
  and optional action), and populated. Semantic `<table>` markup with scoped headers, an optional
  per-row detail `<tr>` (`renderDetail`), and a focusable scroll region that can be
  `aria-describedby`-linked to prose qualifying what the rows mean. Responsive: horizontal scroll in
  a bordered container; never break the page layout.

  **A column's `headClassName` / `cellClassName` extend the default (`py-2 pr-4 font-medium` on a
  head, `py-2 pr-4` on a cell); they do not replace it** (TECH_DEBT #335, ADR-0145 amendment
  2026-10-16). They merge through `cn`, so a conflicting class wins and removing part of the
  default is written explicitly: an actions column that sits flush to the edge says `pr-0`. The
  width preset still composes last.

  **`scroll: 'page' | 'contained'` decides who owns the scroll, and the two are not a stylistic
  choice between them** (`docs/specs/activities-panel-scale/`, TECH_DEBT #334). `'page'` (the
  default, and every call site but one) leaves the region `overflow-x-auto` with nothing bounding
  its height, so an ancestor scrolls vertically and a sticky header here would be **inert** — it
  sticks to its nearest scrollport, and this region is not one on that axis. `'contained'` is for the
  one call site inside a height-capped pane (`ActivitiesTable`): the region becomes the table's only
  scroller on both axes, the header pins to its top, and the region carries `scroll-padding-top` so a
  Shift+Tabbed control is never hidden entirely behind the pinned row (WCAG 2.2 §2.4.11). It also
  switches the table to `border-separate` and moves the row-border rule onto each `<th>`/`<td>`,
  because Tailwind's Preflight `border-collapse: collapse` and a sticky cell do not have an
  engine-independent answer for whose border wins. Do not reach for `'contained'` outside a bounded
  pane: for every other consumer it is exactly as inert as an unpinned header is here.

  **`windowed` renders only the rows in view, and it is a trade, not a polish** (ADR-0165,
  TECH_DEBT #334 M3). Opt-in, valid only with `scroll="contained"` and refused with `renderDetail`
  (both enforced by the props' type, so a wrong combination does not compile). Only the activities
  table uses it. The hook lives in a child (`data-table-windowed-body.tsx`) so the React Compiler
  lint bail-out never covers `DataTable`'s 24 call sites. It keeps the native `<table>`, with
  `aria-hidden` spacer rows above and below the window, `aria-rowcount` (rows + the header) on the
  table and `aria-rowindex` on each rendered row. **Its costs:** find-in-page (Ctrl+F) cannot find
  a row outside the window; a screen reader's table navigation reaches such a row only as the
  window moves; and column widths are measured once from the first window and frozen (re-measured
  only when the columns or the scroller's width change), so a longer value that scrolls into view
  wraps inside its column instead of widening it. `width: 'fit'` therefore means "what the first
  window needed" in this mode, which amends ADR-0146 for a windowed table. The announced size is
  reasoned from ARIA 1.2, not observed with a screen reader. Do not switch it on for a table whose
  rows people search with Ctrl+F. Tests that need more rows than the first window (about 29 in
  jsdom) use `setWindowedRowBudgetForTests`, never a production flag.

  > **This entry claimed five features the component does not have** — sortable headers, pagination,
  > row selection, a sticky header and per-column alignment — and was corrected by reading
  > `components/ui/data-table.tsx` rather than by trusting it. Consumers that sort or select do it
  > themselves today. That is not a to-do list: a shared primitive earns each of those when a second
  > consumer needs it, and writing them down as though they exist is how a reader plans around a
  > capability that isn't there. Loading is a skeleton (`DataTableSkeleton`): the real headings, and for a
  > column that declares `sample` a placeholder as wide as that string, so a `fit` column starts at its
  > settled width (see "Loading states" above).
  >
  > **A sticky header is no longer on that list — one consumer earned it** (`scroll="contained"`,
  > above), and the note is left rather than deleted because the other four claims are still true
  > today and the pattern this ADR-0058 correction warns about is trusting a stale sentence, not
  > having written one that later became stale.

  **Column width is a property of the COLUMN, declared on it** (ADR-0146 D3). `Column.width` takes
  `'fit' | 'bounded' | 'auto'` and the three names are a vocabulary, not three sizes:

  | Value       | Renders                        | For                                                       |
  | ----------- | ------------------------------ | --------------------------------------------------------- |
  | `'fit'`     | `md:w-px md:whitespace-nowrap` | A bounded value — a date, a code, a status, a `⋯` column  |
  | `'bounded'` | `md:max-w-prose`               | Prose, capped at a readable measure. **Never truncates.** |
  | `'auto'`    | nothing                        | The contested middle: genuinely unbounded, may wrap       |

  Three rules go with it.

  **`'auto'` must be written down, and since `docs/TECH_DEBT.md` #344 it is OBSERVABLE.** It is also
  the default, so a rule reading "no cell wraps except in a column declared `auto`" is vacuous unless
  the exception is a decision somebody made. It still changes no CSS — and it is no longer invisible:
  every `<th>` and `<td>` carries `data-col-width`, which reads `undeclared` for a column that never
  said anything and `auto` for one that did. The journey's wrap gate reads that attribute and nothing
  else, so the difference between a deliberate wrap and an accidental one is a fact in the DOM rather
  than a convention in a file. **Deleting `width: 'auto'` from a column that needs it now turns a
  gate red** — verified against `AuditEventList`, which is the one place in the product that
  deliberately wraps.

  **`fit` is `md:` upwards and that is not stylistic.** `white-space: nowrap` has no fallback: an
  all-`fit` table was measured rendering **793px inside a 320px container**, a 433px overflow and a
  WCAG 2.2 §1.4.10 failure, where the same content without it stays inside and wraps.

  **The width preset composes LAST, so it wins a same-modifier collision** with a caller's
  `cellClassName`. That is the opposite precedence from the `cn(defaults, className)` habit elsewhere
  and is deliberate — `width` is a declaration about the column's role in the table's arithmetic,
  which a per-cell class has no business silently overriding. A caller who wants their own cap says
  `width: 'auto'` and owns it. Pinned by a test, because nothing collides today.

  **A fact about a row goes under that row, never in a column of its own** (ADR-0146 D4) — and the
  rule has a second half, added by `docs/TECH_DEBT.md` #344: **a fact whose column cannot fit on one
  line is folded too, even where every row carries it.** Members' Pending invitations sits in a
  narrow grid track and its `Sent` and `Status` columns wrapped at every width measured, breaking
  `Expires 26 Sept 2026, 16:57` over four lines inside 62px. Seven remedies were measured and folding
  both is the only one that fits. Two things go with it: the folded line **spells its own labels**,
  because folding removes the header that named the fact, and the fold is **not conditional** here —
  the "render only when present" rule below governs an optional sub-line, and both of these facts
  exist on every row. A field
  most rows do not carry spends width on every row to say nothing, and prints an em dash where the
  absence is — while the columns beside it wrap. The remedy is a secondary line under the subject,
  **rendered only when present**: a sub-line reading "—" is the same defect one row lower, which is
  the trap in the whole rule. The same applies to a column whose every cell is empty on a healthy
  installation (the audit log's `Outcome`): fold it into the row it belongs to, and **keep any
  `sr-only` text it carried** — dropping that is a silent accessibility regression nothing on screen
  can show.

  **A `count` on the section's heading is exposed to assistive technology, not `aria-hidden`.** It
  was hidden on the premise that every screen passing one announces its settled count through a live
  region; that was false for one consumer and, because the shared hook is silent on first paint,
  incomplete for the rest. The visible number and the spoken one are the same fact, said once.

- **Cards** — `card` surface, `radius-lg`, `shadow-sm`, standard padding;
  slots for header/title, content, footer/actions.
- **Navigation** — top-level via the Project Explorer rail (a hand-rolled ARIA
  `tree`, ADR-0029); consistent active/hover states from tokens; current item
  marked `aria-current="page"`.
- **The rail** — persistent on `lg+` (64rem), collapsible to a drawer below;
  keyboard navigable; resizable via the shared `PanelResizer` (a press opens the size box, and the strip is 44 px on a
  coarse pointer, ADR-0188); remembers its
  collapsed and sized state.
- **Dialogs / sheets** — the hand-rolled `Dialog`/`Sheet` primitives on the
  native `<dialog>` element (no Radix): focus trap, `Esc` to close, focus return,
  labelled by title, inert backdrop. Sheets for side panels; dialogs centered.
  Destructive confirmations use `ConfirmDialog` (`role="alertdialog"`), whose
  busy confirm button uses `aria-disabled` (not native `disabled`) so it keeps
  focus during the mutation.
- **Alerts** — `components/ui/alert.tsx`, tones `error | success | info`. The one
  treatment a message about what just happened gets: a 4px left accent bar, a
  low-opacity tint of the same hue, a leading icon. Geometry taken from the
  previous Flask app (`static/css/auth.css:99-136`); colours are the
  `--*-text` tokens, never that app's hex values, because a literal cannot follow
  a surface scope and is invisible to `token-contrast.test.ts`.
  **Two axes, and `role` is still not a prop** (ADR-0132). `tone` decides the
  icon, the colour and — for an event — how urgently to announce it:
  `role="alert"` for an error (it interrupts a task in progress),
  `role="status"` for success and info (they report something finished). Making
  _that_ a prop would let two call sites answer the same question differently.
  `purpose` decides a different question: **is this an event, or a standing
  condition?** An event just happened and a live region is right for it. A
  standing condition — "no mail transport is configured" — was already true when
  the reader arrived, and marking it live announces it as though something had
  changed; worse, such a caveat usually renders only once its query settles, so
  the region and its content are inserted together, which is the unreliable case
  for a live region rather than the silent one. `purpose` is **required with no
  default**, so the wrong announcement cannot be reached by omission.
  **The discriminator, when a call site is not obvious: would this sentence read
  the same to somebody who arrived five minutes later and did nothing?** If yes,
  it is a condition.
  **The authoring rule that goes with it: _a field's problem belongs to the
  field; the alert belongs to the form_.** Field validation renders inline under
  its control and nowhere else; server and form-level facts get the alert. Never
  both — stating one problem twice was live on all five auth forms until
  ADR-0077 §9. Where several fields fail at once, `FormProblemCount` shows a
  **count** (never the messages again), and only from two problems up: React Hook
  Form already moves focus to the first invalid field, which is the case WCAG
  4.1.3 exempts.
- **Notifications (toasts)** — **_(not built)_**. Today, feedback is inline and
  in place: the mutating control owns its pending/error state, and asynchronous
  results are announced through the shared `Announcer` live region. When a
  toaster is introduced: a single toaster; variants
  `info | success | warning | error`; polite live region; auto-dismiss (persist
  errors); optional action; never the sole channel for critical info.
- **Badges** — status/label chips using status tokens; text/icon in addition to
  colour; sizes `sm | md`. `outline` (a border and the surface's own ink) is for a state
  that is neither good nor bad — "Checking", "Could not be read" — which the three
  fills would read as a success or an alarm (ADR-0178).
- **Breadcrumbs** — for depth ≥ 2; last item is current page (`aria-current`);
  collapse middle items in narrow windows.
- **Tabs** — `components/ui/tabs.tsx`. Hand-rolled on the APG `tablist` in the
  lineage of `Menu` and `Combobox`: roving `tabindex`, Arrow/Home/End,
  `aria-selected`, automatic activation (every panel's data is already in
  memory, so revealing one is cheap), and one panel rendered from a render prop.
  `orientation="vertical"` renders the list as a rail beside the panel
  (ADR-0061 §3); markers are a discriminated `TabMarker`, never colour alone
  (WCAG 1.4.1). The panel carries `tabIndex={0}` — an APG deviation recorded in
  ADR-0060 rather than left silent, because a scrollable region that is not
  focusable cannot be scrolled by keyboard at all and 2.1.1 wins.
  Use `SegmentedControl`, not tabs, for a mutually-exclusive **pane** choice.
  **Never use tabs to hide critical primary actions** — the tabbed activity
  editor saves **per write scope**, not per dialog, precisely because its scopes
  do not share a permission (ADR-0060).

  <!-- This entry read "(not built) — the app has deliberately avoided tabs so
  far" until the 2026-08-25 reconciliation pass, and instructed the reader to
  hand-roll the APG tablist if one were ever needed. Somebody had: ADR-0060
  shipped the tabbed activity editor on 2026-07-29 and ADR-0061 gave it a
  vertical orientation. Four weeks stale on the governing document for
  components, in the paragraph telling an author what to build — the exact
  archetype ADR-0058 was written for. Found only because this pass was widened
  past the epic that triggered it. -->

- **Surface scopes** — `Surface` (`components/ui/surface.tsx`) marks a region as `chrome`
  (the top band) or `panel` (the Project Explorer). Inside a scope the ordinary semantic
  names resolve to that surface's own validated family, so descendants need no change. A
  scope is a component, not a class — the families have no Tailwind utilities, so `bg-chrome`
  does not compile. See "Surface scopes (ADR-0055)" above.
- **Segmented control** — `SegmentedControl` (`components/ui/segmented-control.tsx`), the APG
  `radiogroup`: a **mutually-exclusive** choice from a known set (Diagram _or_ Activities),
  roving tabindex, Arrow/Home/End, focus follows selection.
- **Radio card group** — `RadioCardGroup` (`components/ui/radio-card-group.tsx`), the same APG
  `radiogroup` as stacked cards, for a choice where each option needs its own explanation and
  figures (Arrange's Tidy _or_ Re-layout). A shaded option stays an arrow-key stop and keeps its
  reason reachable (ADR-0082). See [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md).
- **Toggle chip** — `ToggleChip` (`components/ui/toggle-chip.tsx`), an `aria-pressed` button for
  an **independent boolean** ("also show this"). Pressed state changes fill **and** border, never
  hue alone. Pair it with an announced result count — a chip that filters silently is a WCAG 4.1.3
  miss. Choosing between this and a segmented control is semantic, not visual: see
  [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md).
- **Account chip** — `AccountChip` (`components/layout/account-chip.tsx`), the initials avatar +
  caret opening the account menu (theme radio group, signed-in email, sign out). The caret is
  required, not decoration: a bare circle of initials is indistinguishable from an avatar.
- **Menus (dropdown/context)** — the hand-rolled `Menu`/`MenuItem` primitive
  (`components/ui/menu.tsx`), WAI-ARIA APG "Menu Button" on semantic HTML (no
  Radix): portal-rendered and anchored to a trigger or pointer point, roving
  arrow-key focus, `Esc`/`Tab`/click-away dismissal, and focus-return to the
  trigger. Used for the Project Explorer row-actions (context) menu. A shared
  Command palette pattern for power users remains a future addition.
  **A menu item that is unavailable is shaded, not hidden — and stays an
  arrow-key stop** (`aria-disabled`, `disabledReason` linked by
  `aria-describedby`, ADR-0082). This is the one place the "native `disabled` is
  fine when nothing flips underneath the user" clause above does **not** extend
  to: the APG's _Developing a Keyboard Interface_ practice names "Menu items in a
  Menu or menu bar" among the controls to keep focusable when disabled, because a
  reason a keyboard user cannot reach is not a reason. **Omit** an item only when
  it does not apply to the object (Dissolve on a non-summary), when its flag is
  off, or when there is nothing to show at all; **shade with a reason** when it is
  shut by a state the reader can change (the ADR-0028 pen) or by their role. When
  every item would be shaded, render **no trigger** rather than a menu of
  refusals. See [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md) for the contract.
- **Comboboxes (pickers)** — the hand-rolled `Combobox` primitive
  (`components/ui/combobox.tsx`), WAI-ARIA APG "Combobox with List Autocomplete"
  on semantic HTML (no Radix): type-ahead filtering, `aria-activedescendant`
  keyboard operation, grouped options, trailing state/tier badges folded into the
  accessible name, tree indentation, a keyboard-operable "Load more" page (a real
  option at the end of the arrow-key sequence, not a pointer-only button), and an
  announced result count. Fully controlled and non-fetching — the consumer owns
  the query, the debounce and the paging. Use it wherever a native `<select>`
  would truncate or hide a large library; keep `<select>` for short, fixed option
  sets. See [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md) for the usage contract.
- **Pagination** — **_(no shared control)_**. The API paginates by **cursor**,
  so screens surface a keyboard-reachable "Load more" as the last row in the
  arrow-key sequence rather than numbered pages, and announce the settled result
  count. A shared control only makes sense if offset paging is ever introduced.
- **Search** — the `SearchField` primitive (`components/ui/search-field.tsx`):
  a labelled input with a leading Lucide search icon and a real, keyboard-operable
  clear button (the native `type="search"` ✕ is Chromium-only and mouse-only, so it
  is suppressed). Debounce, loading/empty/error states and the query's home in URL
  search params belong to the consuming screen — see
  [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md).
- **Loading indicators** — `Spinner` for a gate or an action (its `label` is required and it
  carries no default copy; `labelOnScreen` puts the sentence beside the icon) and progress
  (determinate work); buttons own their pending state. A first load whose settled shape is known
  gets a skeleton, not a spinner — see "Loading states".
- **Empty states** — every list/table/dashboard has a designed empty state:
  icon, one-line explanation, and a primary action to move forward.
- **Skeletons** — `Skeleton` (the material), `SkeletonText` (sized by a sample) and `LoadingShape`
  (the accessibility contract), with each archetype owning its shape (`ListRowSkeleton`,
  `DataTableSkeleton`). The standard: mirror the final layout to prevent layout shift, first
  loads only, not quick refetches. A hand-rolled `animate-pulse` is refused by
  `loading-states.structural.test.ts` (G2).
- **Charts** — **_(not built; no chart library is a dependency)_**. The two
  graphical surfaces in the app — the TSLD canvas and the resource demand strip
  — are hand-drawn Canvas 2D, which is why no charting dependency exists. If a
  conventional chart is ever needed: one wrapper on one library; `chart-1…5`
  tokens in order; always axis labels, legend, an accessible summary/table
  alternative, and empty/loading states. Adding the library is an ADR-level
  decision (bundle cost, ADR-0026's draw budget).
- **Dashboards** — **_(not built)_**. When one lands: a responsive grid of
  cards/KPIs with consistent spacing and a clear scan order (most important
  top-left); each widget handles its own loading/empty/error state
  independently.
- **TSLD canvas text (labels)** — the Canvas 2D painter resolves its label
  colours from existing semantic tokens (no new CSS variables): text **inside** a
  bar uses that fill's paired `*-foreground` token (`--color-primary-foreground`
  over the on-schedule fill, `--color-destructive-foreground` over critical,
  `--color-warning-foreground` over near-critical) so it meets contrast in both
  themes; text **beside** a bar uses `--color-foreground` over the canvas ground.
  When adding on-canvas text, always pair it with the fill's `*-foreground` token
  rather than picking a raw colour, and keep the identity consistent with the
  activity's accessible name (one shared builder — WCAG 2.5.3).
- **TSLD canvas bar refresh (ADR-0052 M4)** — the refreshed bar layer adds only
  two palette entries, both existing tokens: `--color-border` as the calm
  hairline bar-definition stroke and `--color-muted-foreground` as the idle
  hover ring (distinct from the `--color-ring` selection). Everything else
  derives: the in-bar **progress band + front divider** draw in the bar's
  paired `*-foreground` label ink (or the Colour-by `barInk` override), and the
  LOE-bracket / WBS-summary glyph caps draw in the bar's own resolved fill —
  so the colour-mode lenses recolour whole glyphs and no one-off colour ever
  enters the canvas. Canvas palettes resolve once per theme bump
  (`use-theme-version.ts`), never per frame.
- **TSLD canvas link refresh (ADR-0052 M5)** — the refreshed link layer adds
  **no** palette entries: rounded elbows restyle shape only, in the existing
  `--color-muted-foreground` edge colour, and the incident-link hover/selection
  highlight reuses the `--color-ring` selection colour at the next line-weight
  step up — a weight change, never colour alone. M5 also added fan-out and a
  dashed lag-run; both are **since retired** (ADR-0151 D4 retired fan-out, and no
  link is dashed any more — see the link grammar below). _Corrected by the
  2026-09-29 reconciliation pass, which found this bullet still describing both
  in the present tense._
- **TSLD Today pill (`VITE_CANVAS_TIME_AXIS`, retired in 1.1, tsld-toolbar-canvas-refinements F6b, ADR-0056)** — one
  new token, `--color-destructive-foreground` reused as `todayInk` (no new CSS variable — every
  theme already defines it for its destructive-hue text), added to both palette resolvers as the
  pill's label colour against the existing `palette.today` (destructive-hue) fill. The pill
  deliberately mirrors the ADR-0054 cursor date chip's geometry (`TODAY_CHIP_TOP` sits 4px below
  the cursor chip's own footprint, `TODAY_CHIP_H` matches `CURSOR_CHIP_H`) but stays in the **Today
  hue**, never the cursor's neutral chip colour — the two chips can never collide (different rows)
  and are never mistaken for each other (different hue). It draws only alongside the fractional
  line (`scene.todayFraction` present, from `todayDayFraction`/`useNow`), never on the flag-off
  midnight-boundary line, so the flag-off canvas gains no new draw calls.
- **TSLD time-axis gridline tiers (`VITE_CANVAS_TIME_AXIS`, retired in 1.1, tsld-toolbar-canvas-refinements F5)** —
  three new tokens, `--canvas-grid-day` / `--canvas-grid-month` / `--canvas-grid-year`, authored per
  theme block beside `--canvas` / `--canvas-band` (mapped in `@theme inline` as
  `--color-canvas-grid-*`) and added to **both** `resolveTsldPalette` and `resolvePrintPalette` (the
  painter palette contract is total). Day is a step **lighter** than `--border`, month sits
  approximately **at** `--border`, year is a step **stronger** — two cues (weight _and_ colour), so
  the day → month → year hierarchy survives monochrome print and colour-blind reading. The existing
  `gridLine` field (`--color-border`) is kept unchanged as the flag-off value.
- **The NetPoint grammar's grid and ground (`docs/specs/netpoint-grammar/`, M1)** — the canvas
  ground is near-white (`--canvas`, `oklch(0.995 0.002 250)`, CQ-2), and **the grid is the quietest
  mark on it**. All three tiers are 1 px. Day and month are dashed 3 on / 3 off, and the year is
  solid, so a coarser boundary still wins at a coincident x. They sit under **ceilings**, gated in
  `token-contrast.test.ts`: day 1.15:1, month 1.50:1 (≤ 1.80) and year 2.00:1 (≤ 2.50). This amends
  ADR-0056 §2's "never dashed", and the Today line stays separable by its ink, weight and pill.
  **Paper keeps a floor**: the exported raster has no ruler, so paper's month and year rules are
  their own tokens, `--canvas-paper-grid-month`/`-year`, at ≥ 3:1 on `--print`
  (`PRINT_TOKEN_SOURCES`). The month band (1.02:1) and the non-working wash (1.03:1) are both
  darker than the ground, and the wash stays darker than the band it paints over.
- **The swimlane boundary rule (swimlanes M2-T2, ui-architecture C5)** — two alias tokens, no new
  colour value: `--canvas-swimlane-rule: var(--canvas-grid-year)` and its paper twin
  `--canvas-paper-swimlane-rule: var(--canvas-paper-grid-year)`. A solid 1 px rule at each boundary
  between swimlanes, painted with the lane hairlines and so beneath every link and bar. Because they
  are aliases they inherit the year tier's contrast gates (the 2.5:1 ceiling on screen, the 3:1 floor on
  paper), and they give the legend census a key of their own. The optional alternating ground reuses
  `--canvas-band` (already a plot ground) and hides the month bands while it shows. Both are packs
  outside the closure, like the tiers they alias. **WCAG 1.4.11 basis:** on screen the rule is about 2:1,
  under the grid's 2.5:1 ceiling, and that is deliberate. It is redundant with the gutter labels and the
  grouped listbox, which carry membership in text, so no reader depends on perceiving it. In a contrast
  theme the diagram bitmap keeps its own palette (ADR-0191 D3), so the aliases get no override;
  `token-architecture.test.ts` pins that the forced-colours block declares no canvas token. ADR-0206 records this basis.
- **TSLD non-working hatch (`VITE_CANVAS_TIME_AXIS`, retired in 1.1, tsld-toolbar-canvas-refinements F7a,
  ADR-0056)** — one new token, `--canvas-nonworking-hatch`, authored per theme block beside
  `--canvas-band` (mapped as `--color-canvas-nonworking-hatch`) and added to both palette
  resolvers. A step **stronger** than the `--color-muted` wash it draws over, so a weekend/holiday
  differs from the month band by **kind** (a diagonal `CanvasPattern` stripe), not just a darker
  shade of grey. Reuses the ADR-0054 float-tail hatch's 6px rhythm — one hatch language, not two.
  Guarded: an offscreen 2D context that can't be created (older browsers, minimal test contexts)
  falls back to the existing flat fill, so the `fillRect` count never changes either way. The
  month-band ground (ADR-0055 §4) gains its own `View▾ → Structure → Month bands` switch in the
  same milestone — `VITE_CANVAS_VISUAL_LANGUAGE` (retired in 1.1) was the gate and default; the switch only lets
  a user turn an existing layer off for the session. The same switch tints the date ruler's
  odd months with `--canvas-band` (TECH_DEBT #58), so the ruler's stripes continue the diagram's.
- **TSLD marker channels & the data-date line (`VITE_CANVAS_DATA_DATE`, retired in 1.1, canvas status & feedback
  M1; proposes ADR-0078)** — the canvas's full-height and near-full-height marks each own a
  **channel** (shape + weight + hue), decided as one vocabulary rather than per-mark, because
  ADR-0056 already had to reason about the dash channel in the absence of such a record. The table
  is the constraint the next canvas mark must obey:

  | Mark                            | Channel                                             | Rationale                                                                     |
  | ------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------------- |
  | Gridline tiers (day/month/year) | dashed day/month, solid year, 1 px, under a ceiling | Structure, the quietest mark (NetPoint grammar G1, see below).                |
  | **Data date**                   | **solid, 2 px, foreground**                         | The schedule's own pivot — a fact of the programme, permanent, authoritative. |
  | Today                           | dashed, 1.5 px, destructive                         | Wall-clock now: a _moving_ cue, and the dash says so.                         |
  | Cursor guideline (ADR-0054)     | dashed, ring hue, transient                         | Follows the pointer; exists only during a gesture.                            |

  Shape (solid vs dashed) and weight distinguish the data date from Today **without relying on
  hue** — that is what makes the pair WCAG 1.4.1-safe rather than merely pretty. The palette pair
  is `dataDate`/`dataDateInk`, resolved from `--color-foreground`/`--color-background` in **both**
  `resolveTsldPalette` and `resolvePrintPalette` (the painter palette contract is total; pinned in
  `palette.test.ts`). `--color-info` — P6's blue, the semantically obvious pick — was measured and
  **rejected**: in all three shipped themes it is a near neighbour of `--color-primary`, the
  on-schedule bar fill, and a "distinct" line in the bar hue on a diagram whose entire content is
  bars is not distinct. The foreground token's one collision is the 1.5 px critical-bar outline —
  a bar-shaped stroke, not a full-height rule — noted and accepted. **The coincidence rule:** when
  the data-date and Today rules round to the same screen pixel, exactly one line draws (the
  data-date treatment) with one merged `Data date · today` marker — two coincident lines are a
  rendering artefact, not two facts.

  **A rule is a scene mark; its LABEL is chrome** (ADR-0106, `docs/TECH_DEBT.md` #148). The three
  labels above are DOM in the ruler band, on two rows: **transient** (the cursor readout) at y
  12–26 and **persistent** (`Data date`, `Today`) at y 26–40. They were pills painted on the scene
  canvas at a fixed screen y until 2026-08-22, which meant chrome drawn onto a surface that
  scrolls — so a label printed over whichever lane the planner had panned to the top. The rules
  themselves stay on the canvas: a full-height vertical means something at every lane, and a date
  label means nothing at any of them.

  Three constraints on the next mark that wants a label follow, and each is a gate rather than a
  convention:

  - **It goes in the ruler, not on the scene**, and inside the ruler ELEMENT so it inherits that
    band's `aria-hidden` — the canvas already carries the parallel a11y layer (ADR-0026 D7) and a
    second voice for the same fact is a defect, not redundancy.
  - **It may occlude the day numbers and, transiently, the month label. It may never occlude the
    YEAR label**, which is pinned at x = 0 and is the one thing in the band a reader cannot
    reconstruct from a neighbour. A left-clamped marker is the common case, not the edge case:
    `fitToContent` frames from the plan start, so the data date's mark is at the left edge on
    arrival on every plan.
  - **Its fill is gated at 3:1 against `--canvas` and its word at 4.5:1 on that fill**
    (`token-contrast.test.ts`). Note the ground: the ruler is `bg-canvas`, NOT `--background`,
    which is what the canvas sweep in that file uses.

  When two marks are too close for both labels, **`Data date` keeps its word and `Today` loses
  its** — measured, they collide only within 0.5 days at the Day preset and 1.1 at Week
  (`docs/specs/canvas-axis-markers/m0-measurements.md`), which is effectively the coincident case
  the merge already covers; the window widens to 40 days at the Year preset, where the two are one
  position anyway. Today keeps its dashed rule, which is a channel in its own right and is in both
  legends; the data date has no second channel, which is why it is the one that keeps its word.

---

## Form layout (ADR-0061)

**A dialog body is never a bare list of fields.** For eighteen dialogs it was exactly that — one
`flex flex-col gap-4` around one field or around nine — so the structure said nothing about which
fields belonged together or which mattered. The vocabulary that replaces it lives in
`components/ui/form-layout.tsx` and is the only sanctioned way to lay a form out.

**`FormSection`** — a named group of related fields.

- The title is what the group **is**, in a planner's words: `Constraints`, `Availability`,
  `Cost & earned value`. Never `Section 2`, never `Other`.
- `description` is one sentence on what the group **does**, when the title can't carry it alone. It
  is linked with `aria-describedby`, so it is announced with the group.
- `aside` is a status for the group as a whole — `None set`, `Priority 500`, `3 on this activity`.
  This is what lets a reader skip a section honestly.
- Sections separate themselves. **Never hand-place a `border-t` between them**, and keep them as
  **consecutive siblings** — an error summary or a banner belongs outside their wrapper, because the
  first section drops its rule via `:first-child`.
- It renders `role="group"` + a real `<h3>`, not `<fieldset>`/`<legend>`. A `<legend>` only captions
  its fieldset as the first child (so no status can sit beside it), and a fieldset's
  `min-width: min-content` overflows a narrow dialog. Do not "fix" this back to a fieldset.

**`FieldGrid`** — two columns **only when two controls are one decision**: a constraint and its
date, a lag and the calendar counting it, a resource and its units. Two unrelated fields side by
side is worse than stacking them.

- `columns="lead"` weights the first column ~4:3, for a wide chooser governing a narrow value.
- Wrap a full-width child (a textarea, a save bar) in `FieldGridFull` — never hand-write
  `col-span-2`.
- Wrap the body once in `FieldGridContainer`. The grid is a **container query**, not a breakpoint:
  a dialog's width comes from its size preset, not from the viewport, so `sm:` would give a 448px
  dialog and an 896px dialog the same answer.

**`ContextStrip`** — the read-only facts an edit is _about_, kept on screen while it is made (the
activity editor's computed dates and float). Read-only by contract: **no interactive children,
ever**. The moment a fact becomes editable it is a field and belongs in a `FormSection`. When the
facts don't exist yet, render **nothing** — a row of em dashes reads as breakage, not as
"not computed yet".

**Dialog sizes.** `md` (448px) is a simple record form. `lg` (672px) is a dense one or a list. `xl`
(896px) is **for the two-pane rail layout only** — widening a single-column form to 896px produces
900px-long input rows, which is worse than the 448px it came from. `body="flush"` goes with `xl`: it
pads only the header, caps the height, and lets the pane own the scroll.

**Which shape a dialog takes:**

| Archetype                                       | Layout                                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------------------------ |
| Simple record (≤ ~4 fields)                     | No sections. `md`. Leave it alone.                                                   |
| Dense record                                    | 2–3 `FormSection`s, `FieldGrid` for pairs. `lg`.                                     |
| Multi-scope editor (today: the activity editor) | Vertical `Tabs` rail + pane, `xl` + `body="flush"`.                                  |
| List / manage                                   | What exists **first**, then a `New …` section below it — inline, never a sub-dialog. |
| Process / wizard                                | Numbered sections; every step present, carrying its own empty/pending/result state.  |
| Confirm / reference                             | Untouched.                                                                           |

**A create form never opens a dialog from inside a dialog.** The Logic panel's **Add a link** and
the Resources panel's **Assign a resource** are sections below the list they add to. A modal over a
modal buries the surface's main action behind a detour, and the new row appearing in the list above
is better feedback than a dialog closing over one. A control the current member cannot use is
**shaded with its reason** (`ScopeSaveBar`) rather than hidden — but only when the host can say
what the reason actually is; a fused permission boolean cannot, and an invented sentence is worse
than none. The same rule governs the **whole section**: shown-and-shaded when there is a reason to
give, hidden when there is not — a Viewer who can never add a link should not meet the form at all.
Hiding it from someone who normally _may_ write, such as a Planner who has not taken the pen, is the
lit-but-inert dead end inverted and reads as breakage rather than as a rule (ADR-0062).

**Editing a row in a list: in place, or in a dialog, and the edit decides.** Both idioms are kept,
and this is the rule for choosing (`docs/TECH_DEBT.md` #69, owner's decision 2026-10-19).

- **In place** when the row's fields fit on the row and each saves on its own. The assignment row
  edits budgeted units, rate, join delay, curve, driving and cost (where enabled: rate and join
  delay are flag-gated, cost by `canReadCost`) beside the resource's name, each with its own
  **Save** (`apps/web/src/features/resources/components/AssignmentRow.tsx`).
- **A dialog** when the edit needs a picker or more than one step. A dependency's type, lag, lag
  calendar and the activity it joins are chosen together, so the Logic tab's row opens an edit
  dialog (`apps/web/src/features/dependencies/components/DependencyTable.tsx`, which opens
  `EditDependencyDialog.tsx`).

An in-place row stays mounted when the pen goes and its fields shade with the reason (ADR-0083 D5).
A row whose edit lives in a dialog shades the control that opens it: the Logic tab keeps a Planner's
Edit and Remove, `aria-disabled` and described by the reason, when the pen is taken, and an open
dialog closes rather than unmounting (`docs/TECH_DEBT.md` #535). A Viewer sees no buttons at all.
The reason prints once per group — above the rows, and again above the add form — on purpose, as on
the Resources tab.

**Labels never say `(optional)`.** It was on eleven of twenty-two labels in one dialog, which is
enough that it stopped meaning anything. Where optionality matters, the section description or the
field hint says so in a sentence.

---

## Content & formatting

- Currency and dates via `Intl` APIs (locale-aware); money stored/handled as
  integer minor units (see [`API.md`](API.md)). No hard-coded currency symbols
  or date formats — i18n is on the [roadmap](ROADMAP.md).
- Microcopy: plain, concise, sentence case; consistent terminology; actionable
  error and empty-state text.

### The activity row on the diagram (NetPoint-layout M1, NetPoint grammar ADR-0157)

Each diagram row is **60 px** and carries three things, each with one job:

- **Above the bar: identity only** — the activity's **name**. The code is printed before it only
  while `View ▾ ▸ Markers ▸ Activity codes` is on (off by default). The accessible name leads with
  exactly what is printed: `{name}, {code}` while codes are off, `{code} {name}` while they are on
  (WCAG 2.5.3). A name that would truncate wraps onto two lines sharing the pad above the bar
  (`WRAP_LINE_H`, so the pair stays in its row), but only where the upper line meets no routed link;
  otherwise it truncates. A milestone's name is bold.
  The first name in a row may use the empty lane to its left, the last stays inside the window, and a name
  steps sideways, within its own room, off a link that would run through it. None of that moves a link or a
  bar: routing and Arrange read the name without it (`edgeRoom`, `row-text-layout.ts`).
- **Under the bar's ends: its dates** (`View ▾ ▸ Dates`, **on by default**, withheld below 4 px a day):
  the start under the start node and the finish under the finish node, each clear of its node's disc.
  A milestone has one date, centred under the triangle.
- **Under the bar's middle: the centre item** — `5d · 3d float left`, or `5d` alone where only that
  fits, or nothing; a critical activity prints its duration alone. Off by default (`View ▾ ▸ Markers
▸ Duration & float`) and drawn from 6 px a day, because the reference prints no duration or float.

The bar is **6 px** in `--canvas-bar` (`oklch(0.616 0.13 150)`, 3.45:1 on the ground; solved as the darkest
green the criticality ladder allows, ADR-0199); each task end has a **15 px node** filled with the ground and
ringed at 1, 2 or 3 px by criticality, and a **near-critical node also carries a 4 px centre dot** in
its rim's ink (the cue for the one weight step that is weak without colour); a **milestone is a downward triangle** filled in its rung's
colour, outlined 2 px when critical, 1.5 px when near-critical, not at all on schedule.

A new cue for this row names which of the three rows it uses, and `paint.lane-containment.test.ts`
gets a case for it. A cue that draws outside its lane is the defect that test was written to report.
Text in these rows is recorded as it is drawn, and a gap label is placed only where it meets none of
it (FC-G5's text-on-text limb, 0 on every yardstick plan).

### The link on the diagram (NetPoint-layout M2, ADR-0154; NetPoint grammar ADR-0157)

A link carries five facts, and each has one channel:

- **Drivingness is weight.** A driving link is 2 px, a non-driving link 1 px.
- **A link is never louder than the work it joins** (ADR-0199). On the ground, the month band and
  paper, `--canvas-bar` (3.45:1) is at least as strong as `--canvas-link` (3.40:1) and
  `--canvas-link-minor` (3.37:1); `token-contrast.test.ts` and `mark-contrast.spec.ts` hold it. A
  critical or near-critical link is drawn in the bar's own rung ink, so it holds there by construction.
- **Criticality is the driving link's ink**: `--destructive` when both ends are critical,
  `--warning` when both are at least near-critical, otherwise the violet `--canvas-link`. A
  non-driving link is `--canvas-link-minor`. The endpoints' nodes say criticality too, so colour is
  never alone.
- **Direction is shape**: filled chevrons about every 40 px (at most six a link, spread along it),
  in `--canvas-link-mark` on a violet link, plus the terminal head.
- **Waiting time is a number**: a waiting non-driving link carries its gap in working days (`12d`, or
  `12 cal d` where no calendar is loaded), borderless on a ground chip in the mark ink, from 4 px a
  day, switched by `View ▾ ▸ Link gaps` (on by default). It is the number the logic summary speaks.
  The waiting dash is retired: no link on the refreshed canvas is dashed.
- **A lag is a bordered plate** (`+2d`, or `+2d · 4d` with the gap), from 6 px a day, its border in
  the link's own ink so it reads as a box. The gap label is unbordered, which is how a reader tells
  the two apart.

Where a link joins partway along a bar (an SS or FF link with a lag), a **4 px dot** in the mark
shade marks the join.

A new link cue names which of these channels it uses. Two cues on one channel cannot be read apart,
which is why the dash that used to mean "non-driving", and then "waiting", was retired rather than
kept beside a new one.

### The `…` convention on control labels (ADR-0091)

An ellipsis means **activating this opens something that needs more input before anything happens** —
`Schedule settings…`, `Report progress…`. It is a promise that nothing is about to change yet.

A control that already renders a **disclosure caret** does not take one. The caret has said it, and
saying it twice is noise on a dense row. So `Go to date` is correct without an ellipsis: it is a
`ToolbarPopover`, and that primitive always renders a `ChevronDown`.

This was raised as an inconsistency and audited before anything was edited; under the rule that
actually applies, **the set was already consistent**, so the audit's outcome was to write the rule
down rather than change a label. `ellipsis-convention.structural.test.ts` gates the half a machine
can see — a disclosure item must never carry the character — and says in its own docblock that the
converse is a review question, not something the gate covers.

### Tooltips, and when `title` is still right (ADR-0117)

**An icon-only control names itself with `useTooltip({ purpose: 'name-echo' })`, never with
`title`.** The native attribute is hover-only — invisible to keyboard focus and to touch — so on
an unlabelled control it names the command to a mouse and to nobody else; the primitive speaks the
same string on hover, on focus, and on a coarse-pointer long-press that does **not** fire the
command. The full authoring contract, the `purpose` discriminant (no default — `'name-echo'` is
`aria-hidden` so a screen reader never hears the name twice) and the binding `title` discriminator
table live in [`COMPONENT_LIBRARY.md`](COMPONENT_LIBRARY.md) §`useTooltip`. The long-press is
taught once, in the dock, after the first finger touch in a plan, and listed in the help sheet's
Touch section.

What `title` is still FOR: a truncated text's full value, and a supplementary clause on a control
whose name is already visible. What it is never for again: being the only way to learn an
icon-only control's name.

## Governance

- Changing a token changes the whole app — token edits require review and a note
  here. New component patterns are added to the design system, never inlined at
  a call site. The **UX Reviewer** and **Component Reviewer** agents enforce
  consistency and the no-one-off-styling rule.
