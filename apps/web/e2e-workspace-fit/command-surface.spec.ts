import AxeBuilder from '@axe-core/playwright';
import { type Browser, type BrowserContext, type Page } from '@playwright/test';

import { showActivities } from '../e2e/workspace';
import { ganttRow } from '../e2e-gantt/support';
import { holdThePen } from '../e2e-support/pen';
import { acknowledgeViewportNotice, chooseActualSize, expect, test } from '../e2e-support/test';
import {
  createHierarchy,
  linkActivities,
  newPlan,
  onboard,
  openPlanId,
  placements,
  placeViaApi,
  recalculate,
  requirePlacement,
  seedActivities,
} from '../e2e-workspace-chrome/support';
import { PROMOTION_LADDER } from '../src/features/tsld/toolbar/promotion-ladder';
import { PROMOTION_STAGES } from '../src/lib/breakpoints';

import { expectDividersOnlyBetweenGroups } from './deck-dividers';
import { deckStops, expectTracks, lapDeck } from './deck-tracks';

/**
 * **Every command on the plan's command surface clears 24 × 24 and a pointer can reach it.**
 *
 * WCAG 2.2 §2.5.8 Target Size (Minimum), AA. This closes `docs/TECH_DEBT.md` **#186**: ADR-0109 D1
 * deleted `e2e-toolbar-fit` with the width ladder it tested — correctly, since it asserted a row
 * that no longer exists — and took with it the **only** automated cover 2.5.8 had here.
 *
 * **Two traps, both recorded from ADR-0090 M5 rather than rediscovered:**
 *
 * 1. **Sweep the item's focusable control, not `[data-toolbar-item]`.** That attribute sits on an
 *    item's focusable control in most cases but on a wrapper in others, and a split button's caret
 *    is deliberately `tabIndex={-1}` — which is exactly how a caret shipped at **23 × 36**, under a
 *    gate that was sweeping the wrapper and reporting green.
 * 2. **Assert pointer reachability, never overhang.** A control shrunk to zero width has zero
 *    overhang and is still in the DOM, which is this defect class's exact shape — ADR-0090 M1 found
 *    two controls painted at 0 px visible while a proposed arithmetic gate would have passed them.
 *    `elementFromPoint` at the control's centre is the question that cannot be satisfied by a
 *    control nobody can press.
 *
 * **axe is not an alternative and its green is meaningless for this criterion.** Run directly
 * (ADR-0090 M5): `target-size` is tagged `wcag22aa` while every scan in this estate requests
 * `wcag2a`/`wcag2aa`, **and** the rule ships `enabled: false`.
 */
const WIDTHS = [
  { width: 1920, height: 1080 },
  { width: 1646, height: 1097 },
  { width: 1440, height: 960 },
  { width: 1280, height: 800 },
  // The design floor (ADR-0179), with the Explorer at its default width.
  { width: 1024, height: 600 },
];

/**
 * **The Project Explorer is usable at the floor, on either pointer** (ADR-0179; found by M0).
 *
 * The sweeps cannot see this defect, which is why it is asked separately. They skip a control that
 * sits below a scroller's fold, so a column that CAN scroll reads as clean even when its tree has
 * been squeezed to nothing. At 1024 × 600 the shell's fixed blocks (the header, the organisation's
 * destinations, the footer) left the tree 0 px on a coarse pointer and 81 on a fine one. So two
 * things are asked: the tree keeps room for four 28 px rows, and the last destination can be
 * scrolled to and pressed.
 *
 * **Verified red** against the tree before the fix: the tree measured 0 px (coarse) and 81 px
 * (fine) at this cell.
 */
async function assertExplorerUsableAtFloor(page: Page): Promise<void> {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.waitForTimeout(500);
  const nav = page.getByRole('navigation', { name: 'Project Explorer' });
  await expect(nav).toBeVisible();
  const treeHeight = await nav.getByRole('tree').evaluate((el) => {
    let scroller: Element | null = el;
    while (scroller && !/auto|scroll/.test(getComputedStyle(scroller).overflowY))
      scroller = scroller.parentElement;
    return (scroller ?? el).getBoundingClientRect().height;
  });
  expect(
    treeHeight,
    'the Explorer tree has room for four rows at the floor',
  ).toBeGreaterThanOrEqual(112);
  const last = page.getByRole('navigation', { name: 'Organisation' }).getByRole('link').last();
  await last.scrollIntoViewIfNeeded();
  const reading = await last.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return {
      hit: hit === el || el.contains(hit),
      inside: r.top >= 0 && r.bottom <= window.innerHeight,
    };
  });
  expect(reading, 'the last destination can be scrolled to and pressed at the floor').toEqual({
    hit: true,
    inside: true,
  });
}

/**
 * **The collapsed spine** (dense-row-touch-targets M3; `m0-measurement.md` §3). Its width is a
 * CSS class that follows what it holds — a destination link, its wrapper's `p-1` and the column's
 * border — and these are the widths that arithmetic gives: 36 + 8 + 1 for a mouse, 44 + 8 + 1 for
 * a finger. The mouse figure is a fix, not a feature: the old 34 px spine held 36 px links in a
 * 44 px wrapper and overflowed by 6 px (`scrollWidth` 39 against `clientWidth` 33, measured with
 * a mouse), so M3 widens it to the width it needs.
 */
const SPINE_FINE_WIDTH = 45;
const SPINE_COARSE_WIDTH = 53;

interface ColumnReading {
  /** The column's slot in the shell grid: panel plus splitter when expanded, the spine when not. */
  column: number;
  stage: number;
  canvas: number;
}

// `parentElement` of the panel is the shell grid's column slot (the panel is its direct child), which
// is what the stage's gain from folding is measured against.
async function readColumn(page: Page): Promise<ColumnReading> {
  return page.evaluate(() => {
    const panel = document.querySelector('[data-panel-border]');
    if (!panel?.parentElement) throw new Error('no Project Explorer column is painted');
    const main = document.querySelector('main');
    const canvas = main?.querySelector('canvas');
    if (!main || !canvas) throw new Error('the stage or its canvas is not painted');
    return {
      column: panel.parentElement.getBoundingClientRect().width,
      stage: main.getBoundingClientRect().width,
      canvas: canvas.getBoundingClientRect().width,
    };
  });
}

/**
 * Read the column once the canvas width has stopped changing. The canvas resizes a frame or more
 * after the shell does (a viewport change, the panel opening), so a reading taken straight after the
 * click can catch it mid-resize and make the gain below look wrong (TECH_DEBT #497). Two readings a
 * frame apart must agree.
 */
async function readSettledColumn(page: Page): Promise<ColumnReading> {
  let last = await readColumn(page);
  await expect
    .poll(async () => {
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(null))));
      const next = await readColumn(page);
      const settled = next.canvas === last.canvas && next.stage === last.stage;
      last = next;
      return settled;
    })
    .toBe(true);
  return last;
}

/** Fold the Explorer to its spine and read it; leaves the spine showing. */
async function foldToSpine(page: Page): Promise<{
  expanded: ColumnReading;
  collapsed: ColumnReading;
  panel: { width: number; scrollWidth: number; clientWidth: number };
  outside: string[];
}> {
  const show = page.getByRole('button', { name: 'Show Project Explorer' });
  if (await show.isVisible()) await show.click();
  await page.getByRole('button', { name: 'Hide Project Explorer' }).waitFor();
  const expanded = await readSettledColumn(page);
  await page.getByRole('button', { name: 'Hide Project Explorer' }).click();
  await show.waitFor();
  const collapsed = await readColumn(page);
  const reading = await page.evaluate(() => {
    const panel = document.querySelector('[data-panel-border]') as HTMLElement;
    const p = panel.getBoundingClientRect();
    const outside: string[] = [];
    for (const control of panel.querySelectorAll('button, a')) {
      const r = control.getBoundingClientRect();
      // The 1 px border is the panel's own; a control may not reach into it.
      if (r.left < p.left - 0.5 || r.right > p.right - 1 + 0.5)
        outside.push(
          `${control.getAttribute('aria-label') ?? control.tagName}: ${r.left}..${r.right}`,
        );
    }
    return {
      panel: { width: p.width, scrollWidth: panel.scrollWidth, clientWidth: panel.clientWidth },
      outside,
    };
  });
  return { expanded, collapsed, ...reading };
}

/** WCAG 2.2 §2.5.8's floor, in CSS px. */
const MIN_TARGET = 24;

interface Target {
  id: string;
  tag: string;
  w: number;
  h: number;
  reachable: boolean;
  visible: boolean;
  /**
   * What `elementFromPoint` returned when it was not the control — **absent when reachable**.
   * Added at ADR-0118 M3 for the same reason as its twin in `measure-toolbar/control-heights`: a
   * gate that can detect a defect and cannot describe it makes its own finding expensive to act
   * on, which is how a finding gets deferred.
   */
  hitBy?: string;
}

/**
 * Every command's **focusable control**, with its real box and whether its own centre hits itself.
 *
 * The descent from `[data-toolbar-item]` to a focusable descendant is the fix for trap 1: where the
 * attribute already sits on the button, the element is its own answer; where it sits on a wrapper,
 * this finds the control inside. A split button contributes **both** halves, because the caret is a
 * pointer target even though it is out of the tab sequence — and it is the half that shipped
 * undersized.
 */
async function sweep(
  page: Page,
  root = '[role="toolbar"][aria-label="Plan commands"]',
  /**
   * A selector for an ancestor whose descendants are excluded — the ONE named exception (see the
   * coarse projection's docblock). Structural rather than an id list, because the ids this sweep
   * reports depend on the fixture's data and an id list would silently stop matching when a plan
   * is renamed, which is the quietest possible way for an exclusion to become a hole.
   */
  exemptWithin?: string,
  /**
   * Whether a root whose every control is exempt may legitimately sweep to nothing. Only the Gantt
   * grid under a coarse pointer is in that state, and its positive is then the exempt side's
   * marker counts (`assertGanttExemptionsPresent`) rather than a swept count.
   */
  allowEmpty = false,
  /**
   * Narrows the swept set to controls matching this selector. For a surface whose OTHER controls
   * are outside the question being asked (the activities table's sort headers and name cells are
   * not row-menu triggers), so the set is named rather than filtered by size.
   */
  only?: string,
): Promise<Target[]> {
  return page.evaluate(
    ({
      minTarget,
      root: rootSelector,
      exemptWithin: exempt,
      allowEmpty: mayBeEmpty,
      only: keep,
    }) => {
      const deck = document.querySelector(rootSelector);
      if (!deck) throw new Error(`command-surface: no surface matched ${rootSelector}`);

      const out: Target[] = [];
      // **Every pointer target under the root, in one pass — never per-`[data-toolbar-item]`.**
      //
      // The list is the contract, and it was wrong until ADR-0118 M4. It read
      // `button,a,[role=button]` plus `input` — written when this swept the deck, where those are
      // everything — and M3 then pointed it at the plan header and the Project Explorer without
      // widening it. `OrgSwitcher`'s `<select>` sat in `<header>` at 36 px and the gate reported
      // the header clean: clean of everything it could see. That is ADR-0110 D5 exactly — a sweep
      // whose blind spot is the control class it exists to protect — and it was found by a
      // reviewer reading the query rather than the result.
      //
      // `[tabindex]` is deliberately NOT in the list: it would sweep the roving containers and
      // every `tabIndex={-1}` wrapper, and the caret this gate exists for is already caught as a
      // `button`.
      {
        const all = [
          ...deck.querySelectorAll(
            'button,a,[role="button"],select,textarea,summary,' +
              '[role="treeitem"],[role="option"],[role="menuitem"],' +
              '[role="menuitemcheckbox"],[role="menuitemradio"],[role="tab"],[role="switch"],' +
              // The activities table's select label is the hit target around a 16 px box, so it is
              // swept as the target; the `input` inside it is the visible control and is not.
              '[data-row-select]',
          ),
          ...deck.querySelectorAll('input'),
        ];
        for (const el of all) {
          if (exempt && el.closest(exempt)) continue;
          if (keep && !el.matches(keep)) continue;
          // **Not rendered is not the same as painted at zero, and the difference is the whole
          // point of the zero-size assertion below.** An element with `display: none` — or an
          // ancestor with it — returns NO client rects; one that is laid out and collapsed
          // returns one rect of zero size, which is this defect class's exact shape (ADR-0090 M1
          // found two controls at 0 px visible). Widening this sweep past the deck brought in
          // `Show Project Explorer`, which is `lg:hidden` **by design** above 1024 and was
          // reported as a zero-size defect on its first run. Skipping it here rather than
          // relaxing the assertion keeps the assertion able to fail.
          if (el.getClientRects().length === 0) continue;
          // Identify by the owning item where there is one. A caret has no `data-toolbar-item` of
          // its own — that is the whole reason the per-item version could not see it — so it
          // reports its accessible name instead, and the failure message still names something a
          // reader can find on screen.
          const item = el.closest('[data-toolbar-item]');
          const r = el.getBoundingClientRect();
          const visible = r.width > 0 && r.height > 0;
          // **Scrolled out of a scrollable list is not the same defect as clipped by
          // `overflow-hidden`, and the sweep has to tell them apart** (ADR-0118 M3). Widening past
          // the deck brought in the Project Explorer's virtualized tree, whose lower rows sit
          // below their scroller's fold: they have a real rect, so `elementFromPoint` at their
          // centre returns whatever IS painted there, and they read as unreachable. A planner
          // scrolls to them.
          //
          // The discriminator is the one ADR-0114 M1's defect turns on: that row was clipped by an
          // ancestor's `overflow-hidden` with **nothing scrollable to move**, so no gesture could
          // ever reveal it — and §C1d proved focusing it moved its rect by zero. So the skip is
          // conditional on the ancestor genuinely having overflow to scroll (`scrollHeight >
          // clientHeight`); a non-scrolling clip still fails, which is what keeps this assertion
          // able to catch the thing it was written for.
          let offFold = false;
          for (let a = el.parentElement; a && !offFold; a = a.parentElement) {
            const st = getComputedStyle(a);
            const scrolls = /auto|scroll/.test(st.overflowY) && a.scrollHeight > a.clientHeight + 1;
            const scrollsX = /auto|scroll/.test(st.overflowX) && a.scrollWidth > a.clientWidth + 1;
            if (!scrolls && !scrollsX) continue;
            const ar = a.getBoundingClientRect();
            if (
              r.bottom <= ar.top ||
              r.top >= ar.bottom ||
              r.right <= ar.left ||
              r.left >= ar.right
            )
              offFold = true;
            // A control straddling the fold has its centre outside the scroller's box; that is
            // the case the tree's lower rows are actually in.
            else if (
              r.top + r.height / 2 < ar.top ||
              r.top + r.height / 2 > ar.bottom ||
              r.left + r.width / 2 < ar.left ||
              r.left + r.width / 2 > ar.right
            )
              offFold = true;
          }
          if (offFold) continue;

          let reachable = false;
          let hitBy: string | undefined;
          if (visible) {
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            reachable = hit !== null && (hit === el || el.contains(hit) || hit.contains(el));
            if (!reachable) {
              hitBy = hit
                ? `${hit.tagName.toLowerCase()}` +
                  `${typeof hit.className === 'string' && hit.className ? `.${hit.className.split(/\s+/).slice(0, 5).join('.')}` : ''}` +
                  `${hit.getAttribute('aria-label') ? ` [${hit.getAttribute('aria-label')}]` : ''}` +
                  ` @${Math.round(r.left)},${Math.round(r.top)}`
                : `(nothing at ${Math.round(r.left + r.width / 2)},${Math.round(r.top + r.height / 2)} — outside the viewport)`;
            }
          }
          out.push({
            // Text content is the third fallback, added at ADR-0118 M3: widening this sweep past
            // the deck brought in links and buttons whose name IS their text, and the first
            // failure it produced read `"id": "(unnamed)"` — a gate that can detect a defect and
            // cannot name it sends its reader back to the browser.
            id:
              item?.getAttribute('data-toolbar-item') ??
              el.getAttribute('aria-label') ??
              // A select label has no text of its own; its input carries the name.
              el.querySelector('input')?.getAttribute('aria-label') ??
              (el.textContent ?? '').trim().slice(0, 32) ??
              '(unnamed)',
            tag: el.tagName.toLowerCase(),
            w: Math.round(r.width),
            h: Math.round(r.height),
            reachable,
            visible,
            ...(hitBy ? { hitBy } : {}),
          });
        }
      }
      if (out.length === 0 && !mayBeEmpty)
        throw new Error(`command-surface: ${rootSelector} reported no controls`);
      void minTarget;
      return out;
    },
    { minTarget: MIN_TARGET, root, exemptWithin, allowEmpty, only },
  );
}

/** The summary row the Gantt sweeps need, and the child that keeps it expanded and visible. */
const WBS_SUMMARY = 'Substructure package';
const WBS_CHILD = 'Pour pile caps';

/**
 * **A WBS summary with one child, through the public API** (ADR-0177 M2-T4).
 *
 * Both seeds were two flat tasks, so the Gantt grid never drew a summary row and the disclosure
 * arrow — a real 24 × 24 `<button>` this gate has to see — was never in the DOM. The same shape
 * as `e2e-gantt/support.ts`'s `seedNestedWbs`, one level deep: that helper also opens the Gantt
 * and builds five levels, which would change the diagram this file's other cases sweep. The
 * panel starts with nothing collapsed, so the child's visibility is asserted where the Gantt is
 * opened, rather than a step taken here.
 */
// **Own lanes, deliberately**: two bars sharing a lane raise the "overlap" banner, which makes the
// foot row 57 px against `FOOT_MAX_PX` and fails an unrelated gate (the first run of this seed did).
async function seedWbsSummary(page: Page, orgSlug: string): Promise<void> {
  const planId = openPlanId(page);
  const failure = await page.evaluate(
    async ({ org, id, summary, child }) => {
      const url = `/api/v1/organizations/${org}/plans/${id}/activities`;
      const post = async (body: Record<string, unknown>): Promise<string> => {
        const response = await fetch(url, {
          method: 'POST',
          credentials: 'include',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body),
        });
        if (!response.ok) throw new Error(`${String(body.name)}: ${response.status}`);
        return ((await response.json()) as { data: { id: string } }).data.id;
      };
      try {
        const parentId = await post({ name: summary, type: 'WBS_SUMMARY', laneIndex: 2 });
        await post({ name: child, type: 'TASK', durationDays: 6, laneIndex: 3, parentId });
        return null;
      } catch (error) {
        return String(error);
      }
    },
    { org: orgSlug, id: planId, summary: WBS_SUMMARY, child: WBS_CHILD },
  );
  if (failure !== null) throw new Error(`seedWbsSummary: ${failure}`);
}

/** Switch to the Gantt and assert the summary is EXPANDED: its child's row is painted. */
async function openGanttExpanded(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Gantt', exact: true }).click();
  await expect(page.getByRole('treegrid', { name: 'Schedule as a bar chart' })).toBeVisible();
  await expect(
    ganttRow(page, WBS_SUMMARY),
    'the summary row is painted — the arrow cannot be swept without it',
  ).toBeVisible();
  await expect(ganttRow(page, WBS_SUMMARY)).toHaveAttribute('aria-expanded', 'true');
  await expect(
    ganttRow(page, WBS_CHILD),
    'the summary is expanded, so its child is painted',
  ).toBeVisible();
}

/**
 * **View ▾ at the floor, on either pointer** (toolbar-redesign M2-T3, SC-13).
 *
 * Opens the panel at 1024 × 600 in the Diagram and asserts (1) it is at most 70 % of the viewport
 * high, (2) it has no inner scroll in its default state, and (3) once every folded section is
 * opened, every checkbox and radio in it can be scrolled to and pressed — an inner scroll is allowed
 * there, because it is the planner who asked for the long form. The 420 bar is the spec's number
 * (70 % of 600), not a measured one: a bound with slack in it cannot report what a row is worth.
 */
async function assertViewPanelFitsTheFloor(
  page: Page,
  view: 'Diagram' | 'Gantt' = 'Diagram',
): Promise<void> {
  // This serial page is left in whichever view an earlier case used, so the view is chosen here.
  // The Gantt's View ▾ holds a third folded section (Columns, 681 px of chooser and width fields on
  // its own) and is held to the same bar.
  await page
    .getByRole('toolbar', { name: 'Plan view' })
    .getByRole('button', { name: view, exact: true })
    .click();
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.waitForTimeout(500);
  const trigger = page
    .getByRole('toolbar', { name: 'Plan commands' })
    .getByRole('button', { name: /^View/ });
  await trigger.click();
  const panel = page.getByRole('dialog', { name: /^View/ });
  await expect(panel).toBeVisible();
  const folded = await panel.getByRole('button', { expanded: false }).count();
  // The pinned positive: a panel with nothing folded would meet the bar by being short for another
  // reason, and the disclosures are what this milestone built.
  expect(folded, 'no section starts folded').toBeGreaterThan(0);

  const reading = await panel.evaluate((el) => ({
    height: el.getBoundingClientRect().height,
    scrollable: el.scrollHeight - el.clientHeight,
    viewport: window.innerHeight,
  }));
  expect(
    reading.height,
    `View ▾ is ${String(reading.height)} px of ${String(reading.viewport)} at the floor`,
  ).toBeLessThanOrEqual(420);
  expect(
    reading.scrollable,
    'View ▾ scrolls inside itself in its default state',
  ).toBeLessThanOrEqual(1);

  // The first remaining fold each time: `.all()` re-resolves `nth` against a set that shrinks.
  const folds = panel.getByRole('button', { expanded: false });
  while ((await folds.count()) > 0) await folds.first().click();
  const controls = panel.locator('input[type="checkbox"], input[type="radio"]');
  const total = await controls.count();
  expect(total, 'the unfolded panel offers almost nothing').toBeGreaterThan(15);
  for (let i = 0; i < total; i += 1) {
    const control = controls.nth(i);
    await control.scrollIntoViewIfNeeded();
    const hit = await control.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const top = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return {
        ok:
          top !== null &&
          (top === el || el.contains(top) || top.closest('label')?.contains(el) === true),
        found:
          top === null
            ? 'nothing'
            : `${top.tagName.toLowerCase()} ${top.textContent ?? ''}`.slice(0, 60),
        box: `${String(Math.round(box.top))}-${String(Math.round(box.bottom))} of ${String(window.innerHeight)}`,
      };
    });
    expect(
      hit.ok,
      `toggle ${String(i)} in View ▾ cannot be reached by a pointer: ${hit.found} at ${hit.box}`,
    ).toBe(true);
  }
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
}

/**
 * **No group paints a box, and no divider starts or ends a line, in every state, at every cell**
 * (toolbar-grid M1, SC-1 to SC-3), asked of a mouse and of a finger.
 *
 * The pill was chosen to make the leading-seam defect impossible (SC-12: a group that wraps to a line
 * of its own opened it with a rule pointing at nothing, found at 1024 where touch wraps to up to four
 * lines). Without a box the defect is prevented by the row clipping its own left edge, and nothing in
 * jsdom can see whether it does — there is no layout — so this drives the real deck through the states
 * that move the groups (pen held and not, Add and Link armed, the Gantt view, a cycling conflict) at the
 * floor, the six promotion-stage cells and the owner's 1646.
 *
 * **Verified red** by deleting `deck-row-clip` from the row in `Deck.tsx`: a divider then opens a
 * wrapped line at 1024 on touch (`a painted divider opens its line`), which is the defect itself.
 *
 * **A peer holding the pen** is the one state not driven here: it needs a second signed-in user, and
 * `floor-states.spec.ts` already builds one and asks this same question at the floor.
 */
const DIVIDER_CELLS = [
  { width: 1024, height: 600 },
  { width: 1280, height: 800 },
  { width: 1440, height: 900 },
  { width: 1600, height: 900 },
  { width: 1646, height: 1097 },
  { width: 1912, height: 1080 },
  { width: 2160, height: 1200 },
  { width: 2560, height: 1440 },
];

async function sweepDividers(page: Page, state: string): Promise<number> {
  let painted = 0;
  for (const cell of DIVIDER_CELLS) {
    await page.setViewportSize(cell);
    await page.waitForTimeout(450);
    const reading = await expectDividersOnlyBetweenGroups(page, `${state} at ${cell.width}`);
    painted += reading.painted;
  }
  return painted;
}

async function assertDividersInEveryState(page: Page, orgSlug: string): Promise<void> {
  const readings: Record<string, number> = {};
  await page.setViewportSize({ width: 1646, height: 1097 });
  await holdThePen(page);

  readings['pen held'] = await sweepDividers(page, 'pen held');

  await page.locator('[data-toolbar-item="add-activity"]').first().click();
  await expect(page.locator('[data-toolbar-item="add-activity"]').first()).toHaveText(/^Adding/);
  readings['add armed'] = await sweepDividers(page, 'add armed');
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1646, height: 1097 });
  await page.locator('[data-toolbar-item="link-tool"]').first().click();
  await expect(page.locator('[data-toolbar-item="link-tool"]').first()).toHaveText(/^Linking/);
  readings['link armed'] = await sweepDividers(page, 'link armed');
  await page.keyboard.press('Escape');

  await page.setViewportSize({ width: 1646, height: 1097 });
  await page.locator('[data-toolbar-item="view-gantt"]').first().click();
  await expect(page.locator('[data-toolbar-item="view-gantt"]').first()).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  readings['gantt'] = await sweepDividers(page, 'gantt');
  await page.setViewportSize({ width: 1646, height: 1097 });
  await page.locator('[data-toolbar-item="view-tsld"]').first().click();

  await page.getByRole('button', { name: 'Stop editing' }).click();
  await expect(page.getByRole('button', { name: 'Start editing' })).toBeVisible();
  readings['pen not held'] = await sweepDividers(page, 'pen not held');
  await holdThePen(page);

  // A cycling conflict is LOOK's widest state. It mutates the shared plan, so it comes last.
  await page.setViewportSize({ width: 1646, height: 1097 });
  // A hand-placed start earlier than the logic allows is the conflict, so the two need a tie.
  const rows = await placements(page, orgSlug);
  await linkActivities(
    page,
    orgSlug,
    requirePlacement(rows, 'Site setup').id,
    requirePlacement(rows, 'Excavate to formation').id,
  );
  await placeViaApi(page, orgSlug, 'Excavate to formation', '2026-01-05');
  await recalculate(page, orgSlug);
  await holdThePen(page);
  await expect
    .poll(async () => (await placements(page, orgSlug)).some((r) => r.visualConflict === true), {
      timeout: 25_000,
    })
    .toBe(true);
  await page.locator('[data-toolbar-item="next-conflict"]').first().click();
  await expect(page.locator('[data-toolbar-item="next-conflict-status"]')).toHaveText(
    /^Conflict \d+ of \d+/,
  );
  readings['conflict'] = await sweepDividers(page, 'conflict');

  // Every state drew dividers somewhere (two groups share a line at the wide cells), so the
  // comparisons above were made about a deck that had some.
  for (const [state, painted] of Object.entries(readings)) {
    expect(
      painted,
      `${state}: no divider was painted at any cell — the case asked about nothing`,
    ).toBeGreaterThan(0);
  }
}

test.describe.configure({ mode: 'serial' });

test.describe('The plan command surface', () => {
  /**
   * **One page, built once, shared by both tests.**
   *
   * `mode: 'serial'` shares the WORKER, not the page — each test still gets a fresh `page` fixture,
   * so the second one opened a blank tab and failed looking for a deck that had never been
   * rendered. That was the first run's failure, and it was the spec's rather than the product's.
   *
   * Shared rather than built twice because the setup is ~25 s of real sign-up, hierarchy, plan,
   * seed and recalculation, and paying that again to fold one group is not a trade worth making.
   */
  let page: Page;
  let orgSlugForDividers: string;

  test.beforeAll(async ({ browser }) => {
    page = await browser.newPage({ viewport: { width: 1646, height: 1097 } });
    // **At actual size, for the whole file** (ADR-0222 D9). This file asserts how the command surface
    // reflows at 1024 and 1280, which is the layout a reader who zoomed, enlarged their text or chose
    // actual size gets; left to itself a window under 1280 x 800 is now the designed layout drawn at
    // 0.75, which `scaled-workspace.spec.ts` asserts, including the 24 px target floor.
    await chooseActualSize(page.context());
    const orgSlug = await onboard(page, Date.now());
    orgSlugForDividers = orgSlug;
    await createHierarchy(page);
    await newPlan(page, 'Riverside Quarter — Phase 2 Substructure');
    await holdThePen(page);
    await seedActivities(page, orgSlug, [
      { name: 'Site setup', laneIndex: 0, durationDays: 12 },
      { name: 'Excavate to formation', laneIndex: 1, durationDays: 18 },
    ]);
    await seedWbsSummary(page, orgSlug);
    await recalculate(page, orgSlug);
    // `recalculate` reloads, which drops the pen. Take it back: the deck is pen-gated, so a sweep
    // without it measures a different, smaller set of enabled controls.
    await holdThePen(page);
    await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
  });

  test.afterAll(async () => {
    await page.close();
  });

  /**
   * **Every command label on the deck resolves to ONE computed size**
   * (`docs/specs/object-bar-defects/` M3).
   *
   * `Deck` used to override a plain command's label to `text-micro`, and it produced two scales on
   * one row by **two** mechanisms — only one of which was known when the fix was proposed:
   *
   *  1. Eight `render` items (every `▾` trigger) never reached that branch and kept the shared
   *     CVA's `text-sm`.
   *  2. The override targeted `> span:last-of-type`, and `ToolbarButton` renders
   *     icon → label → `sr-only` reason → `sr-only` description. So a control carrying a reason or
   *     an `srDescription` had the override land on an **invisible** span, and its visible label
   *     fell through to `text-sm` — meaning **a label grew from 10 px to 14 px the moment it was
   *     shaded**. Three were live in that state on the measured screen.
   *
   * **This asserts the invariant, not the value.** A gate pinned to `14px` would go red on a
   * deliberate ramp change and say nothing about the defect; what must hold is that the deck does
   * not paint two sizes at once. Captions are excluded on purpose — `text-micro` is their own rule
   * (`Deck.tsx`), and a caption and a command being different sizes is a ramp rather than a mix.
   *
   * **It has to run in a browser.** jsdom computes no Tailwind, so `getComputedStyle` there returns
   * nothing to compare — which is exactly why this shipped and stayed shipped.
   *
   * **Verified red** against the pre-M3 code: two sizes, naming the shaded items.
   */
  test('the deck paints one type scale across every command label', async () => {
    test.setTimeout(240_000);
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(400);

      const labels = await page.evaluate(() => {
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!deck) throw new Error('the command deck was not found — nothing to assert about');
        const out: { item: string; text: string; px: string }[] = [];
        for (const el of deck.querySelectorAll('[data-toolbar-item]')) {
          const item = el.getAttribute('data-toolbar-item') ?? '?';
          // (The `caption:` skip that stood here left with the fold — a static caption carries no
          // `data-toolbar-item`, so nothing reaches this loop to be skipped.)
          const label = [...el.querySelectorAll('span')]
            .filter(
              (sp) => (sp.textContent ?? '').trim() !== '' && !sp.className.includes('sr-only'),
            )
            .pop();
          if (!label) continue;
          out.push({
            item,
            text: (label.textContent ?? '').trim().slice(0, 24),
            px: getComputedStyle(label).fontSize,
          });
        }
        return out;
      });

      // The pinned positive: a deck rendering no labels would satisfy "one distinct size" trivially.
      expect(labels.length, `no command labels found at ${viewport.width}`).toBeGreaterThan(10);

      const sizes = [...new Set(labels.map((l) => l.px))];
      expect(
        sizes,
        `the deck paints ${sizes.length} label sizes at ${viewport.width}: ${JSON.stringify(labels)}`,
      ).toHaveLength(1);
    }
  });

  /**
   * **F1 and F6 of the console epic** (`docs/specs/workspace-console/implementation-plan.md`,
   * M1-T4): the band's height and the deck's line count, at the widths the epic is judged on.
   *
   * **Verified red first, both halves separately.** Against the tree before M1 the band is
   * 180 px, so the height half fails on its own (`m0-measurement.md` §1). The line half passes
   * against today's deck — two lines at 1920 and 1646 — so it was made to fail by injecting a
   * 900 px item into the deck, which pushed the count to three; a line assertion that has never
   * been seen red is a claim about the wrong element waiting to happen (ADR-0110 D5).
   *
   * **The line count is the number of distinct rows the CONTROLS sit on, never a constant and
   * never "height ÷ tallest child".** The latter is the shape `pen-status.spec.ts` uses for the
   * header, and it was the first draft here — and its red run PASSED against a 1500 px item
   * injected into the deck, because a group that wraps INTERNALLY becomes the tallest child and
   * divides itself away. Under the declared rows that is precisely the failure F6 exists to catch
   * (`m0-measurement.md` §2: the LOOK row wraps inside itself at 1440). Clustering every control's
   * `top` cannot be fooled that way and still survives a control-height change (ADR-0118). **The height half asserts a bar (≤ 145), not a value**: a gate pinned to
   * 141 goes red on a deliberate change and says nothing about the defect.
   *
   * **1440 reads "at most three", not "exactly two"**, on M0's measurement rather than the study's
   * figure: the LOOK set was 1452 px against a 1424 px container, so a third line at 1440 was
   * the row wrapping honestly. After M1 deleted the cards it is 1416 — two lines with **8 px** to
   * spare — and M4 owns whether C's wider column gap can afford that. The pinned positive is the
   * control count — a deck rendering nothing is one line tall and 0 px is under any bar.
   */
  test('the band stays inside its height bar and the deck its line count, at every width', async () => {
    test.setTimeout(240_000);
    const BAND_MAX_PX = 145;
    // M6 measured 51 px at 1280/1440/1646/1920. The bar is that reading, not a round number above
    // it: a bound with slack in it cannot report the four pixels the inset is worth.
    const FOOT_MAX_PX = 51;
    const LINES: Record<number, { max: number }> = {
      1920: { max: 2 },
      1646: { max: 2 },
      1440: { max: 3 },
      // Two since M4: the search field is 168 px below 1600, so LOOK is 1254 px in a 1264 px row
      // (`docs/specs/minimum-viewport/m4-measurement.md`). It was 3 with the 240 px field.
      1280: { max: 2 },
      // The floor, a **mouse**: two lines since toolbar-redesign M4 (SC-1). It was four
      // (`docs/specs/minimum-viewport/m0-measurement.md` §1: the four groups were 733, 513, 627 and
      // 622 px in a 1008 px row, so no two shared a line without losing a label) until M1 made four
      // controls icon-only, M2 moved Summary, Float paths and Comments off the rows, and M4 moved
      // Zoom, Fit and the Minimap to the diagram's corner: LOOK is 862 px and DO 955.7 in 1008
      // (`m4-measurement.md`). Touch keeps four (OD-2), asserted in the coarse suite below.
      1024: { max: 2 },
    };
    // Each declared row is one line at every width, the floor included (M4: two lines in total at
    // 1024 is one for each row, so the old exception for the floor is gone).
    const DO_ROW_MAX_LINES = 1;
    // The 1024 bar: M0 §2 read a band of about 139 px at the floor; the bar is that reading plus the
    // two pixels of sub-pixel rounding the other bars carry, not a round number above it.
    const BAND_1024_MAX_PX = 141;
    // SC-1: the diagram keeps at least this much canvas at 1024 × 600 on a mouse (M0 projection 362).
    const CANVAS_1024_MIN_PX = 350;
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(400);

      const reading = await page.evaluate(() => {
        const band = document.querySelector('[data-surface="chrome"]:not([data-activities-bar])');
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!band || !deck)
          throw new Error('the band or the deck was not found — nothing to assert about');
        // Cluster within 4 px: controls on one row share a top to sub-pixel precision, and a real
        // second line sits a whole control height below.
        const linesIn = (root: Element) => {
          const tops = [...root.querySelectorAll('[data-toolbar-item]')]
            .map((el) => el.getBoundingClientRect().top)
            .sort((a, b) => a - b);
          let lines = 0;
          let last = Number.NEGATIVE_INFINITY;
          for (const t of tops) {
            if (t - last > 4) lines += 1;
            last = t;
          }
          return { lines, controls: tops.length };
        };
        const rowEl = (row: string) => {
          const el = deck.querySelector(`[data-deck-row="${row}"]`);
          if (!el) throw new Error(`the deck has no declared "${row}" row`);
          return el;
        };
        const look = rowEl('look');
        const doRow = rowEl('do');
        const foot = document.querySelector('[data-activities-bar]');
        if (!foot) throw new Error('the activities row was not found — nothing to assert about');
        return {
          canvas: document.querySelector('main canvas')?.getBoundingClientRect().height ?? 0,
          foot: foot.getBoundingClientRect().height,
          band: band.getBoundingClientRect().height,
          ...linesIn(deck),
          look: linesIn(look),
          do: linesIn(doRow),
          // Membership: which commands sit in which declared row. A line-count assertion alone
          // passes against a build where a command has MOVED rows, which is the whole defect the
          // declaration exists to prevent.
          lookIds: [...look.querySelectorAll('[data-toolbar-item]')].map((el) =>
            el.getAttribute('data-toolbar-item'),
          ),
          doIds: [...doRow.querySelectorAll('[data-toolbar-item]')].map((el) =>
            el.getAttribute('data-toolbar-item'),
          ),
        };
      });

      // The pinned positive: an empty deck is one line tall and 0 px, and passes everything below.
      expect(reading.controls, `no controls in the deck at ${viewport.width}`).toBeGreaterThan(15);

      expect(
        reading.lines,
        `the deck's controls sit on ${reading.lines} rows at ${viewport.width}`,
      ).toBeLessThanOrEqual(LINES[viewport.width]!.max);

      // **Per row, since M4 declared them.** Each row is one line at every width, the floor
      // included (a wrap inside a row is local — it can never move a command to the other row, which
      // is why the rows are asserted separately as well as in total).
      expect(
        reading.look.lines,
        `the LOOK row wraps to ${reading.look.lines} lines at ${viewport.width}`,
      ).toBeLessThanOrEqual(1);
      expect(
        reading.do.lines,
        `the DO row wraps to ${reading.do.lines} lines at ${viewport.width}`,
      ).toBeLessThanOrEqual(DO_ROW_MAX_LINES);

      // **Membership, and it is the assertion that carries M4's argument.** Line counts alone pass
      // against a build where a command has moved rows — which is exactly what flex wrapping did
      // before the rows were declared, and what a planner experiences as every command in the band
      // changing place. Pinned by group rather than by a list of ids, so adding a command to an
      // existing group needs no edit here.
      expect(reading.lookIds, `the LOOK row is empty at ${viewport.width}`).not.toHaveLength(0);
      expect(reading.doIds, `the DO row is empty at ${viewport.width}`).not.toHaveLength(0);
      expect(
        reading.lookIds.filter((id) => reading.doIds.includes(id)),
        'a command appears in both declared rows',
      ).toHaveLength(0);
      expect(
        reading.lookIds.includes('add-activity') || reading.doIds.includes('add-activity'),
      ).toBe(true);
      expect(reading.doIds, 'the authoring tools left the DO row').toContain('add-activity');
      expect(reading.lookIds, 'the search field left the LOOK row').toContain('search');
      // Zoom, Fit and the Minimap live in the diagram's corner cluster (M4), not on the deck.
      for (const moved of ['zoom-out', 'zoom-in', 'fit', 'minimap']) {
        expect(
          [...reading.lookIds, ...reading.doIds],
          `${moved} is back on the deck at ${viewport.width}`,
        ).not.toContain(moved);
      }
      // **1920 and 1646 only, by design.** F1 names those two widths; at 1440 the header itself
      // wraps to two lines today (ADR-0112 D4's accepted state) because the pen cluster sits on
      // it, and `m0-measurement.md` §1 shows that row un-wrapping to one line at 1440 the moment
      // the pen leaves — which is M5's win. Asserting the bar at 1440 here would make M1 red for
      // M5's reason. The first version of this case did exactly that.
      if (viewport.width >= 1646) {
        expect(
          reading.band,
          `the command band is ${reading.band} px at ${viewport.width} against a bar of ${BAND_MAX_PX}`,
        ).toBeLessThanOrEqual(BAND_MAX_PX);
      }

      if (viewport.width === 1024) {
        expect(
          reading.band,
          `the command band is ${reading.band} px at the floor against a bar of ${BAND_1024_MAX_PX}`,
        ).toBeLessThanOrEqual(BAND_1024_MAX_PX);
        expect(
          reading.canvas,
          `the diagram has ${reading.canvas} px at the floor against a floor of ${CANVAS_1024_MIN_PX}`,
        ).toBeGreaterThanOrEqual(CANVAS_1024_MIN_PX);
      }

      // **F7, the foot row, which had no gate until M7.** It was measured once by hand at M6 (51 px
      // at all four widths) and nothing pinned it — while its inset is a **literal copy** of the
      // deck's, kept in step by a rule written in a docblock rather than by anything that fails.
      // A component review named the drift: change one `py-1` and the other silently stays.
      //
      // Asserted at every width, unlike the band above: the foot row carries no plan name and no
      // pen sentence, so it has no state that legitimately wraps at 1440 and nothing to exempt.
      expect(
        reading.foot,
        `the activities row is ${reading.foot} px at ${viewport.width} against a bar of ${FOOT_MAX_PX}`,
      ).toBeLessThanOrEqual(FOOT_MAX_PX);
    }
  });

  /**
   * **Four states, four pictures** (console epic M3-T5). Arms a modal tool, opens a disclosure, and
   * asserts the three treatments are pairwise distinct **as painted**.
   *
   * A unit test cannot ask this and it is worth saying why rather than leaving the duplication to
   * look like an oversight: jsdom compiles no Tailwind, so `getComputedStyle` there reads an empty
   * string and an assertion about a state's appearance passes against every value including the one
   * the defect had. The unit tier can pin which CLASS a control takes; only a browser can say the
   * classes resolve to different paint.
   *
   * **The defect this replaces**: `toolbarControlVariants` had a boolean `active` painting one wash
   * — `bg-accent`, 1.34:1 against the band — for hover, for open and for armed alike, so an armed
   * Add tool looked like a hovered button. WCAG 2.2 §1.4.11, and the confusion ADR-0064 was opened
   * on. Verified red by forcing every state back to one background, which is exactly what the
   * boolean did.
   *
   * It reads `color` and `box-shadow` as well as `background-color`, because armed deliberately
   * keeps the band's fill: its channels are amber ink and a 2 px amber underline, both 7.91:1 on
   * the band. An assertion that compared only backgrounds would call armed and rest identical and
   * be right about the wrong property.
   */
  test('an armed tool, an open disclosure and a resting command paint differently', async () => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1646, height: 1097 });
    await page.waitForTimeout(300);

    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    const paintOf = (itemId: string) =>
      page.evaluate((id) => {
        const el = document.querySelector(
          `[role="toolbar"][aria-label="Plan commands"] [data-toolbar-item="${id}"]`,
        );
        if (!el) throw new Error(`no control with data-toolbar-item="${id}"`);
        const cs = getComputedStyle(el);
        return `${cs.backgroundColor} | ${cs.color} | ${cs.boxShadow}`;
      }, itemId);

    // **Derived, not named.** The first version of this read `recalculate`, which is not in the
    // deck at all — ADR-0109 D3 moved it to the status bar, beside the condition it answers. A
    // hard-coded resting id is a gate that goes stale the moment the registry moves, so the
    // control is chosen as the first one that is neither of the two this case manipulates.
    const restId = await page.evaluate(() => {
      const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
      const ids = [...(deck?.querySelectorAll('[data-toolbar-item]') ?? [])]
        .map((el) => el.getAttribute('data-toolbar-item'))
        .filter((id): id is string => id !== null && id !== 'add-activity' && id !== 'view');
      if (ids.length === 0) throw new Error('the deck rendered no other commands to compare with');
      return ids[0]!;
    });
    const rest = await paintOf(restId);

    // Arm Add. Its primary is the split button's left half; clicking it arms the tool.
    await deck.locator('[data-toolbar-item="add-activity"]').click();
    await page.waitForTimeout(300);
    const armed = await paintOf('add-activity');

    // Escape returns to `select` (ADR-0064's arm/disarm contract), so the tool is disarmed before
    // the disclosure is opened and the two states cannot be read from one another's frame.
    await page.keyboard.press('Escape');
    await page.waitForTimeout(300);
    const disarmed = await paintOf('add-activity');

    await deck.getByRole('button', { name: /^View/ }).click();
    await page.waitForTimeout(300);
    const open = await paintOf('view');
    await page.keyboard.press('Escape');

    // The pinned positive: if arming did nothing, `armed` would equal `disarmed` and every
    // "differs from" assertion below would still hold against a deck where no state paints at all.
    expect(armed, 'arming the Add tool changed nothing it paints').not.toBe(disarmed);

    expect(armed, `armed ${armed} vs rest ${rest}`).not.toBe(rest);
    expect(open, `open ${open} vs rest ${rest}`).not.toBe(rest);
    expect(open, `open ${open} vs armed ${armed}`).not.toBe(armed);
  });

  test('every command clears 24 × 24 and a pointer can reach it, at every width', async () => {
    test.setTimeout(240_000);
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const targets = await sweep(page);

      // **The pinned positive.** Without it this suite passes just as happily against a deck that
      // renders no commands at all — the ADR-0093 lesson, and `m0-bands` reported exactly that kind
      // of false absence earlier in this epic.
      expect(targets.length, `no controls swept at ${viewport.width}`).toBeGreaterThan(15);

      const undersized = targets.filter((t) => t.visible && (t.w < MIN_TARGET || t.h < MIN_TARGET));
      expect(
        undersized,
        `controls below ${MIN_TARGET}×${MIN_TARGET} at ${viewport.width}: ${JSON.stringify(undersized)}`,
      ).toEqual([]);

      const invisible = targets.filter((t) => !t.visible);
      expect(
        invisible,
        `controls painted at zero size at ${viewport.width}: ${JSON.stringify(invisible)}`,
      ).toEqual([]);

      const unreachable = targets.filter((t) => t.visible && !t.reachable);
      expect(
        unreachable,
        `controls a pointer cannot reach at ${viewport.width}: ${JSON.stringify(unreachable)}`,
      ).toEqual([]);

      // The cluster at the diagram's corner (M4) is not under the deck's root, so it is swept on
      // its own: four buttons, each a real target a pointer can reach over the canvas.
      const cluster = await sweep(page, '[role="toolbar"][aria-label="Diagram viewport"]');
      expect(
        cluster.length,
        `the cluster swept ${cluster.length} controls at ${viewport.width}`,
      ).toBe(4);
      expect(
        cluster.filter((t) => !t.visible || t.w < MIN_TARGET || t.h < MIN_TARGET || !t.reachable),
        `cluster controls below ${MIN_TARGET}×${MIN_TARGET} or unreachable at ${viewport.width}`,
      ).toEqual([]);
    }
  });

  /**
   * **The fold is GONE, driven against the real registry** (workspace visual polish, 2026-08-28).
   *
   * The two cases that stood here drove the fold and its keyboard model (`docs/TECH_DEBT.md` #182);
   * the product owner's steer removed the fold, so they went with it — a gate whose subject no
   * longer exists does not become a safety net by staying green (ADR-0109 D1). What replaces them
   * pins the new contract against the SHIPPED registry rather than a unit fixture (the ADR-0114
   * lesson: `Deck.test.tsx`'s fixture is a shape the real registry does not contain), and keeps the
   * roving walk — the part of #207 (then numbered #182) that was about keyboard coherence, not about folding.
   */
  test('the deck has no disclosure captions, and the roving walk still laps every command', async () => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1646, height: 1097 });
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    await expect(deck).toBeVisible();

    // No caption buttons, in either direction it could quietly return: nothing carries the old
    // `caption:` item id, and nothing in the deck carries `aria-expanded` as a fold state — the
    // popover triggers are `aria-haspopup` controls whose expanded state lives on the open panel,
    // asserted separately so a fold cannot hide behind them.
    await expect(page.locator('[data-toolbar-item^="caption:"]')).toHaveCount(0);
    await expect(deck.getByRole('button', { name: /commands$/ })).toHaveCount(0);
    // The pinned positive: the groups themselves survive, named for AT.
    // 'Panels' joined at toolbar-redesign M2-T2: ADR-0031 group 7 (`help`) is its own deck group.
    for (const name of ['View', 'Find', 'Panels', 'Author', 'Plan']) {
      await expect(deck.getByRole('group', { name, exact: true })).toBeVisible();
    }

    // **The roving walk, kept from the fold case it replaces.** ArrowRight/ArrowLeft are the
    // traversal keys; ArrowDown is the escape hatch out of a text field (a single-line input
    // claims the caret keys — `docs/TECH_DEBT.md` #189), and a popover trigger legitimately
    // claims ArrowDown to OPEN its panel, at which point the container stands down on
    // `defaultPrevented` (#192).
    await deck.locator('[data-toolbar-focusable]').first().focus();
    await page.keyboard.press('Home');
    const reached: string[] = [];
    for (let i = 0; i < 60; i += 1) {
      const here = await page.evaluate(() => {
        const active = document.activeElement;
        return {
          id: active?.closest('[data-toolbar-item]')?.getAttribute('data-toolbar-item') ?? null,
          isField: active?.tagName === 'INPUT' || active?.tagName === 'TEXTAREA',
        };
      });
      if (here.id !== null && !reached.includes(here.id)) reached.push(here.id);
      // One ArrowDown to step out of a text field, ArrowRight everywhere else.
      await page.keyboard.press(here.isField ? 'ArrowDown' : 'ArrowRight');
    }
    // The search field is IN the lap rather than the end of it — a walk that stops there is #189.
    expect(reached, 'the search field is not in the roving sequence').toContain('search');
    // A lap visits commands from the first and last deck groups, so the walk crossed every card.
    expect(reached, 'the walk never reached the Plan card').toContain('export');
    expect(reached.filter((id) => id.startsWith('caption:'))).toEqual([]);
  });

  /**
   * **The object-action bar, which this gate did not cover until now.**
   *
   * `docs/TECH_DEBT.md` #124 put the selection bar outside this sweep's scope **by decision**, and
   * `selection-actions.tsx:286-288` cites that. The decision has cost: measured
   * (`docs/specs/foot-row/m0-measurement.md`), the bar's content is 1753 px at every width against
   * containers of 1619 and 1345, and it neither wraps nor scrolls — so `Follow logic`
   * renders off-screen at 1920 and `Edit`, `Duplicate` and `Delete` join it at 1646. A pointer
   * cannot reach any of them, and **a keyboard does not rescue them either**: §C1d focused a
   * clipped control and read its rect before and after — identical, because the clip is an
   * ancestor's `overflow-hidden` with nothing scrollable to move. It shipped unreported because
   * nothing looked wrong; the row simply ended.
   *
   * Widening the existing sweep rather than writing a second one is deliberate: two gates with one
   * job disagree about what "reachable" means. This closes the open half of #124.
   *
   * **Verified red before the fix**, naming exactly those controls.
   */
  /**
   * Sweep the object bar at every width, in whatever state the caller has put the workspace in.
   *
   * **Extracted so the same four assertions run in more than one state** (`docs/TECH_DEBT.md`
   * #202c). M1-T1 specified this gate "in both panel states, on TSLD and Gantt" and what shipped
   * covered the collapsed TSLD state only — the panel defaults collapsed and nothing here ever
   * expanded it or switched view. That is not a small gap: ADR-0115 M1 records that expanding the
   * panel or selecting an activity makes this row WRAP, so the untested states are exactly the
   * ones where the row is under pressure.
   */
  async function sweepObjectBar(state: string): Promise<void> {
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const targets = await sweep(page, '[role="toolbar"][aria-label^="Actions for"]');

      // The pinned positive — without it this passes equally against a bar rendering nothing.
      expect(
        targets.length,
        `no object actions swept at ${viewport.width} (${state})`,
      ).toBeGreaterThan(5);

      const undersized = targets.filter((t) => t.visible && (t.w < MIN_TARGET || t.h < MIN_TARGET));
      expect(
        undersized,
        `object actions below ${MIN_TARGET}×${MIN_TARGET} at ${viewport.width} (${state}): ${JSON.stringify(undersized)}`,
      ).toEqual([]);

      // **The zero-size filter, which this case shipped without** (M7, architecture gate B7). Both
      // assertions above are guarded by `t.visible`, so a control painted at 0 px passes them
      // silently — which is trap 2 at the top of this file, and this defect class's exact shape.
      // The deck sweep has carried it since ADR-0110; the sweep modelled on it did not.
      const invisible = targets.filter((t) => !t.visible);
      expect(
        invisible,
        `object actions painted at zero size at ${viewport.width} (${state}): ${JSON.stringify(invisible)}`,
      ).toEqual([]);

      const unreachable = targets.filter((t) => t.visible && !t.reachable);
      expect(
        unreachable,
        `object actions a pointer cannot reach at ${viewport.width} (${state}): ${JSON.stringify(unreachable)}`,
      ).toEqual([]);
    }
  }

  /**
   * Select through the canvas's own parallel listbox (ADR-0026 D7): focusing it default-selects,
   * which is a real keyboard route and needs no bar coordinates. Clicking an option does not work —
   * the listbox is `sr-only`, and that is what made an earlier probe silently skip.
   */
  async function selectOnCanvas(): Promise<void> {
    await page.getByRole('listbox', { name: 'Activities in the diagram' }).focus();
    await expect(page.getByRole('toolbar', { name: /^Actions for / })).toBeVisible();
  }

  test('every object action a pointer can see, it can also reach', async () => {
    test.setTimeout(240_000);
    await selectOnCanvas();
    await sweepObjectBar('TSLD, panel collapsed');
  });

  /**
   * The **expanded** panel, which is the state M1-T1 named and nobody had driven
   * (`docs/TECH_DEBT.md` #202c). The bar shares its row with the plan's facts, so expanding the
   * panel is what puts that row under width pressure.
   */
  test('the same, with the activities panel expanded', async () => {
    test.setTimeout(240_000);
    // Names read from `activity-bottom-panel.tsx:163,325` rather than guessed — this repository
    // records three journeys broken by a locator matching copy nobody checked. (The names were
    // read; the LINE NUMBERS were not — they said `:155,317` until 2026-09-09, which pointed at two
    // unrelated props. A citation that is wrong about where it read something is a weaker
    // claim than it reads as, in the comment whose whole subject is not guessing.)
    // Select BEFORE expanding. The page is left at the previous case's 1024 x 600, where an expanded
    // panel takes the whole body and hides the diagram (ADR-0180), and a hidden listbox cannot be
    // focused. The selection survives the swap, which is what the sweep below needs.
    await selectOnCanvas();
    await page.getByRole('button', { name: 'Expand activities panel' }).click();

    // **The pinned positive for the STATE**, not just for the sweep's result. This case runs in
    // about the same time as its collapsed sibling, which is exactly what a click that silently did
    // nothing would also look like — and a sweep of an unchanged workspace reads as coverage while
    // testing the state that was already covered. The panel's own table is the discriminator: it is
    // not rendered at all while collapsed.
    await expect(page.getByRole('table', { name: /activit/i }).first()).toBeVisible();

    await sweepObjectBar('TSLD, panel expanded');
    await page.getByRole('button', { name: 'Collapse activities panel' }).click();
  });
  /**
   * **The other plan view** (`docs/TECH_DEBT.md` #214).
   *
   * `docs/specs/workspace-chrome-fit/implementation-plan.md:306` (approved) requires this sweep to
   * run "…at every width, **in both plan views**, once with a coarse pointer". The coarse half
   * landed at ADR-0118 M2; the Gantt half was carried into M3 and **did not land there either** —
   * verified 2026-09-01 by grepping the shipped estate, which holds zero occurrences of
   * `view=gantt` or of a coarse sweep under `e2e-gantt/`. So the approved clause was outstanding
   * twice, under a risk table that lists this sweep as the mitigation for "a touch target shrinks".
   *
   * **The Gantt is not a second copy of the diagram's chrome and that is why it needs its own
   * pass.** The deck is one registry with items shaded per view, so sweeping it here is cheap
   * insurance; the grid is a `treegrid` of its own — sortable column headers, a per-row actions
   * menu and in-cell editors (ADR-0095) — and **nothing has ever swept it.** It went last in this
   * describe so the view switch cannot leak into a sibling that assumes the diagram.
   *
   * The grid's floor is deliberately low. It is virtualized, so the swept count is a function of
   * the viewport rather than of the plan, and a floor tuned to a tall window would fail at 1280
   * for a reason that is not a defect. What the pinned positive has to exclude is a grid that
   * rendered nothing at all — which is the state a broken view switch produces, and the state
   * every other assertion here would pass against.
   */
  test('every command and every grid control clears 24 × 24 in the Gantt view too', async () => {
    test.setTimeout(240_000);
    await openGanttExpanded(page);
    // Off the switch it just pressed: the window is resized under it below, and whatever control then
    // lies under a resting mouse opens its tooltip over the deck being swept.
    await page.mouse.move(1, 1);

    const SURFACES = [
      { name: 'command deck', root: '[role="toolbar"][aria-label="Plan commands"]', atLeast: 15 },
      { name: 'Gantt grid', root: '[role="treegrid"]', atLeast: 1 },
    ] as const;

    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);

      for (const surface of SURFACES) {
        const targets = await sweep(page, surface.root);

        expect(
          targets.length,
          `no controls swept on ${surface.name} in the Gantt at ${viewport.width}`,
        ).toBeGreaterThan(surface.atLeast);

        const undersized = targets.filter(
          (t) => t.visible && (t.w < MIN_TARGET || t.h < MIN_TARGET),
        );
        expect(
          undersized,
          `${surface.name}: below ${MIN_TARGET}×${MIN_TARGET} in the Gantt at ${viewport.width}: ${JSON.stringify(undersized)}`,
        ).toEqual([]);

        const invisible = targets.filter((t) => !t.visible);
        expect(
          invisible,
          `${surface.name}: painted at zero size in the Gantt at ${viewport.width}: ${JSON.stringify(invisible)}`,
        ).toEqual([]);

        const unreachable = targets.filter((t) => t.visible && !t.reachable);
        expect(
          unreachable,
          `${surface.name}: a pointer cannot reach these in the Gantt at ${viewport.width}: ${JSON.stringify(unreachable)}`,
        ).toEqual([]);
      }

      // **The pinned positive for the summary-row arrow** (ADR-0177 M2-T4). `atLeast` on the grid
      // does not do this job — the six sort headers satisfy it on their own — and a swept target's
      // id is '' for a button with no name, so the arrow is counted by its own marker. It is a real
      // 24 × 24 `<button>` (§2.5.8 allows no exception for it), so each box is asserted, not only
      // counted.
      const arrows = await page.evaluate(() =>
        [...document.querySelectorAll('[role="treegrid"] [data-gantt-disclosure]')].map((el) => {
          const r = el.getBoundingClientRect();
          return { w: Math.round(r.width), h: Math.round(r.height) };
        }),
      );
      expect(
        arrows.length,
        `no disclosure arrow in the Gantt at ${viewport.width}`,
      ).toBeGreaterThan(0);
      expect(
        arrows.filter((a) => a.w < MIN_TARGET || a.h < MIN_TARGET),
        `a disclosure arrow below ${MIN_TARGET}×${MIN_TARGET} at ${viewport.width}`,
      ).toEqual([]);
    }
  });

  /**
   * **The object bar in the Gantt, which is a THIRD state and not a second view of the same one**
   * (`docs/TECH_DEBT.md` #202c).
   *
   * The two `sweepObjectBar` cases above both run on the TSLD, and the Gantt case above them
   * sweeps the deck and the grid — so the bar was swept in one view and the view was swept without
   * the bar. It is the same `SelectionActionsBar` (`plan-workspace-toolbar.tsx:1331`), which is
   * exactly why nobody noticed: the component is shared, the CONTEXT is not. `ganttSelectionCtx`
   * makes `Zoom to selection` and `Isolate logic path` absent rather than shaded (ADR-0095), so
   * the bar renders a different item set here and a different set can wrap differently.
   *
   * Selection is a real row click, not a listbox focus: the Gantt has no parallel listbox — that
   * is ADR-0026 D7's canvas machinery, and the grid is DOM rows with their own roving tab stop.
   */
  test('every object action in the Gantt view a pointer can see, it can also reach', async () => {
    test.setTimeout(240_000);
    await page.setViewportSize({ width: 1646, height: 1097 });
    // Switched explicitly rather than inherited from the case above. `mode: 'serial'` shares the
    // page, so this would pass today on its predecessor's leftover state — and silently stop
    // testing the Gantt the day that case is reordered, renamed or skipped.
    await page.getByRole('button', { name: 'Gantt', exact: true }).click();
    const grid = page.getByRole('treegrid', { name: 'Schedule as a bar chart' });
    await expect(grid).toBeVisible();

    // The row helper's shape, read from `e2e-gantt/support.ts:234-239` rather than re-invented:
    // a `row` filtered by a `gridcell` whose name starts with the activity's.
    // Clicked on the name cell, not the row's centre: the centre of a row can land under the
    // divider's strip (it did, at a 794 px table on a short plan, #494), which is a press on the
    // divider and not on the row.
    await page
      .getByRole('row')
      .filter({ has: page.getByRole('gridcell', { name: /^Site setup\b/ }) })
      .first()
      .getByRole('gridcell', { name: /^Site setup\b/ })
      .click();

    // The pinned positive for the STATE. Without it a click that selected nothing leaves
    // `sweepObjectBar` to fail on an absent surface, which reads as a defect in the bar rather
    // than in this setup — and the sweep's own `no controls swept` message would name the wrong
    // subject.
    await expect(page.getByRole('toolbar', { name: /^Actions for / })).toBeVisible();

    await sweepObjectBar('Gantt, panel collapsed');
  });

  test('the Project Explorer is usable at the floor', async () => {
    await assertExplorerUsableAtFloor(page);
  });

  /**
   * **The stage keeps 720 px at the floor, and the planner's stored width is untouched** (M4-T1),
   * and **the header is one row there** (M4-T3). Verified red against the tree before M4: a stored
   * 420 left a 603 px stage at 1024, and the header measured 88 px (two rows) instead of 40.
   */
  test('a wide Explorer cannot starve the stage, and the header is one row, at the floor', async () => {
    const KEY = 'schedulepoint-explorer';
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ size: 420 })), KEY);
    await page.setViewportSize({ width: 1024, height: 600 });
    await page.reload();
    await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
    const reading = await page.evaluate(() => ({
      stage: document.querySelector('main')!.getBoundingClientRect().width,
      header: document.querySelector('header')!.getBoundingClientRect().height,
    }));
    expect(reading.stage, 'the stage at 1024 with a stored 420 Explorer').toBeGreaterThanOrEqual(
      720,
    );
    expect(reading.header, 'the header wrapped to a second row at 1024').toBeLessThanOrEqual(48);
    expect(
      await page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').size, KEY),
      'the clamp must not overwrite what the planner chose',
    ).toBe(420);
    await page.evaluate((key) => localStorage.removeItem(key), KEY);
    await page.reload();
    await holdThePen(page);
  });

  /**
   * **The label rule on the deck** (toolbar-redesign M1, `docs/specs/toolbar-redesign/`).
   *
   * Four controls — Baseline overlay, Comments, Settings… and, since M2, Apply
   * levelled dates… — are `labelVisibility: 'roomy'` (Resource view was the fifth until the M5
   * review made it icon-only at every width, asserted below beside them): labelled when the deck is at least `--container-roomy`
   * (79 rem, the deck's own width in a 1280 px window) and icon-only below it. Both halves are
   * asserted, because a rule that only ever shows its label and one that only ever hides it are
   * each green against half of this.
   *
   * **The deck IS the container, and that is asserted as geometry.** `@container` applies
   * `contain: inline-size`, so putting it on anything that sizes to its content collapses the
   * thing to nothing (`docs/UX_STANDARDS.md`, the container-query trap). jsdom has no layout, so the
   * unit tier cannot ask; this reads the deck's width against the wrapper it sits in, at every cell.
   *
   * **Apply levelled dates… joined at M2** (D-l) as `'roomy-fine'`: under this fine pointer it
   * follows the 79 rem rule like the others, and under a coarse pointer it is icon-only at every
   * width (owner decision, 2026-10-09; asserted in the coarse deck case below). This case asserts
   * no line count; `LINES` above does.
   *
   * Verified red by making `Deck` resolve against the `'toolbar'` surface (the labels stop going
   * icon-only at 1024) and by removing `@container/deck` (the width assertion fails at every cell).
   */
  const ROOMY_ITEMS: readonly {
    id: string;
    label: string;
    /** The word the button prints when it is shorter than its name (WCAG 2.5.3: contained in it). */
    visible?: string;
    description: string;
  }[] = [
    {
      id: 'apply-levelling',
      label: 'Apply levelled dates…',
      description:
        'Place the bars that levelling delays on their levelled dates. Work after them follows its links.',
    },
    // The owner reversed Baseline's icon-only decision on 2026-10-12 (toolbar-grid M3): "Baseline"
    // from 79 rem on a mouse, a glyph below and under any touch pointer (`'roomy-fine'`).
    {
      id: 'baseline-overlay',
      label: 'Baseline overlay',
      visible: 'Baseline',
      description: 'Draw the active baseline beside each bar',
    },
  ];

  /**
   * **Icon-only at every width** (`'never'`): Resource view (the M5 review), Comments and Settings…
   * (M6, owner decisions 2026-10-10). Each keeps its name in `aria-label` and its tooltip says what
   * it does; none paints a word. Baseline overlay was the fourth until 2026-10-12.
   */
  const ICON_ONLY_ITEMS = [
    {
      id: 'comments',
      label: 'Comments',
      description: "Show the plan's comments beside the diagram",
    },
    {
      id: 'calendar',
      label: 'Settings…',
      description: 'Calendar, critical path, progress, levelling and earned value',
    },
    {
      id: 'resource-view',
      label: 'Resource view',
      description: 'Show resource loading under the diagram',
    },
  ] as const;

  /**
   * Resource view's tooltip is the only thing naming it at any width (`'never'`), so the tooltip
   * cases below walk it with the roomy controls even though its label never shows.
   */
  const TIPPED_ITEMS = [...ROOMY_ITEMS, ...ICON_ONLY_ITEMS] as const;

  const escapeForRegExp = (text: string): string => text.replace(/[.*+?^$()|[\]\\{}]/g, '\\$&');

  /** 79 rem at the browser's default 16 px — the token's value, restated here as the oracle. */
  const ROOMY_PX = 79 * 16;

  const labelReading = async (): Promise<{
    deckWidth: number;
    wrapperInner: number;
    containerType: string;
    containerName: string;
    items: { id: string; labelWidth: number | null }[];
  }> =>
    page.evaluate((specs) => {
      const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
      if (!deck) throw new Error('the deck was not found — nothing to assert about');
      const wrapper = deck.parentElement!;
      const wrapperStyle = getComputedStyle(wrapper);
      const deckStyle = getComputedStyle(deck);
      return {
        deckWidth: deck.getBoundingClientRect().width,
        wrapperInner:
          wrapper.clientWidth -
          parseFloat(wrapperStyle.paddingLeft) -
          parseFloat(wrapperStyle.paddingRight),
        containerType: deckStyle.containerType,
        containerName: deckStyle.containerName,
        items: specs.map(({ id, label, visible }) => {
          const control = deck.querySelector(`[data-toolbar-item="${id}"]`);
          const word = visible ?? label;
          const text = control
            ? [...control.querySelectorAll('span')].find(
                (s) => s.textContent?.trim() === word && s.getAttribute('aria-hidden') !== 'true',
              )
            : undefined;
          return { id, labelWidth: text ? text.getBoundingClientRect().width : null };
        }),
      };
    }, ROOMY_ITEMS);

  test('the roomy controls are labelled from 79 rem and icon-only below it, and the icon-only three never paint a word', async () => {
    test.setTimeout(240_000);
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const reading = await labelReading();
      const at = `${String(viewport.width)} px`;

      expect(reading.containerType, `the deck is not an inline-size container at ${at}`).toBe(
        'inline-size',
      );
      expect(reading.containerName).toBe('deck');
      expect(
        Math.abs(reading.deckWidth - reading.wrapperInner),
        `the deck is ${String(reading.deckWidth)} px in a ${String(reading.wrapperInner)} px wrapper at ${at}`,
      ).toBeLessThanOrEqual(1);

      const roomy = reading.deckWidth >= ROOMY_PX;
      // The pinned positives: both sides of the threshold are exercised by this list of widths.
      expect(roomy, `${at} should be ${viewport.width >= 1280 ? 'roomy' : 'narrow'}`).toBe(
        viewport.width >= 1280,
      );
      // The icon-only four never paint a word (`'never'`): their names are `aria-label` and `sr-only`.
      for (const spec of ICON_ONLY_ITEMS) {
        const control = page
          .getByRole('toolbar', { name: 'Plan commands' })
          .locator(`[data-toolbar-item="${spec.id}"]`);
        await expect(control, `${spec.label} lost its name at ${at}`).toHaveAccessibleName(
          spec.label,
        );
        expect(
          await control.evaluate(
            (el, label) =>
              [...el.querySelectorAll('span')].filter((s) => s.textContent?.trim() === label)
                .length,
            spec.label,
          ),
          `${spec.label} paints its label at ${at}`,
        ).toBe(0);
      }
      for (const spec of ROOMY_ITEMS) {
        const item = reading.items.find((i) => i.id === spec.id)!;
        expect(item.labelWidth, `${spec.id} has no label in the tree at ${at}`).not.toBeNull();
        if (roomy) {
          expect(item.labelWidth!, `${spec.id} lost its label at ${at}`).toBeGreaterThan(8);
        } else {
          // `sr-only` is 1 px wide: present for the name, absent to the eye.
          expect(item.labelWidth!, `${spec.id} still shows its label at ${at}`).toBeLessThanOrEqual(
            2,
          );
        }
        await expect(
          page
            .getByRole('toolbar', { name: 'Plan commands' })
            .locator(`[data-toolbar-item="${spec.id}"]`),
        ).toHaveAccessibleName(spec.label);
      }
    }
  });

  test('a roomy control shows its tooltip on hover and on focus, and Escape dismisses it', async () => {
    test.setTimeout(240_000);
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    const tooltip = page.locator('[data-tooltip]');
    // One icon-only cell (1024) and one labelled cell (1646): the tooltip mounts in both, because
    // a CSS rule decides whether the label shows and a portalled tooltip cannot follow it.
    for (const viewport of [WIDTHS[4]!, WIDTHS[1]!]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      for (const spec of TIPPED_ITEMS) {
        const control = deck.locator(`[data-toolbar-item="${spec.id}"]`);
        const shaded = (await control.getAttribute('aria-disabled')) === 'true';
        // A shaded control's tooltip leads with its reason; a live one carries the description.
        const expected = shaded
          ? new RegExp('^' + escapeForRegExp(spec.label) + ' — .+')
          : `${spec.label} — ${spec.description}`;
        const at = `${spec.id} at ${String(viewport.width)} px (${shaded ? 'shaded' : 'live'})`;

        await page.mouse.move(2, 2);
        await expect(tooltip, `a tooltip is left open before ${at}`).toHaveCount(0);

        // Hover.
        await control.hover();
        await expect(tooltip, `no tooltip on hover: ${at}`).toBeVisible();
        await expect(tooltip, `wrong tooltip on hover: ${at}`).toHaveText(expected);
        await page.mouse.move(2, 2);
        await expect(tooltip).toHaveCount(0);

        // Focus, and Escape with focus unmoved.
        await control.focus();
        await expect(tooltip, `no tooltip on focus: ${at}`).toBeVisible();
        await expect(tooltip, `wrong tooltip on focus: ${at}`).toHaveText(expected);
        await page.keyboard.press('Escape');
        await expect(tooltip, `Escape did not dismiss: ${at}`).toHaveCount(0);
        await expect(control, `Escape moved focus: ${at}`).toBeFocused();
        await control.blur();
      }
    }
  });

  /**
   * **The plan's identity row** (toolbar-redesign M2-T1): Plan summary and Edit plan details, one
   * named toolbar beside the plan's name in the header.
   *
   * What only a browser can say: that the popover's focus really comes back to an icon button across
   * a portal, that the native `<dialog>` Edit plan opens hands focus back to the control that opened
   * it, and that the row is ONE Tab stop. The unit tier asserts the ARIA state; none of those three
   * exist in jsdom.
   *
   * Verified red by restoring the deck's `summary` item (the role lookup then finds no "Plan
   * details" toolbar) and by removing the popover's focus return (the focus assertion fails).
   */
  test('the identity row: Plan summary and Edit plan details open, close and give focus back', async () => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1646, height: 1097 });
    const details = page.getByRole('toolbar', { name: 'Plan details', exact: true });
    await expect(details).toBeVisible();

    // One Tab stop: the roving model leaves exactly one of the two controls tabbable.
    await expect(details.locator('[data-toolbar-focusable][tabindex="0"]')).toHaveCount(1);

    const summary = details.getByRole('button', { name: 'Plan summary', exact: true });
    await expect(summary).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(summary).toHaveAttribute('aria-expanded', 'false');
    await summary.click();
    await expect(summary).toHaveAttribute('aria-expanded', 'true');
    const panel = page.getByRole('dialog', { name: 'Plan summary', exact: true });
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(summary).toBeFocused();

    // By keyboard alone: Enter opens it and Escape gives it back, as the APG disclosure says.
    await summary.focus();
    await page.keyboard.press('Enter');
    await expect(panel).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await expect(summary).toBeFocused();

    const edit = details.getByRole('button', { name: 'Edit plan details', exact: true });
    await expect(edit).toBeVisible();
    await edit.click();
    const dialog = page.getByRole('dialog', { name: 'Edit plan details' });
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(edit).toBeFocused();
  });

  /**
   * **Panels** (toolbar-redesign M2-T2): Legend, Resource view and Comments, each a toggle that
   * reports `aria-pressed`, and none of which may leave focus on `<body>` — a revealed panel that
   * takes focus (the resource strip does, ADR-0049) and a closed one that unmounts what had it are
   * the two ways a keyboard planner is left nowhere (WCAG 2.4.3).
   */
  test('the Panels group: each toggle reports aria-pressed and focus is never left on the body', async () => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1646, height: 1097 });
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    const panels = deck.getByRole('group', { name: 'Panels', exact: true });
    await expect(panels).toBeVisible();
    const onBody = (): Promise<boolean> =>
      page.evaluate(() => document.activeElement === document.body);

    for (const id of ['legend', 'resource-view', 'comments']) {
      const toggle = panels.locator(`[data-toolbar-item="${id}"]`);
      await expect(toggle, `${id} is not in the Panels group`).toBeVisible();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'true');
      expect(await onBody(), `focus was left on <body> after opening ${id}`).toBe(false);
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', 'false');
      expect(await onBody(), `focus was left on <body> after closing ${id}`).toBe(false);
    }
  });

  /**
   * **One trailing group per line, and DOM order is visual order** (R4, US-5 at ≥ 1280).
   *
   * Panels closes the LOOK line and Plan closes the DO line, each pushed there by a single
   * `ml-auto`. Asserted as geometry — the group's right edge meets its row's — because a class
   * string cannot say the margin is doing anything. And the walk a keyboard takes (document order)
   * is compared with the order the eye reads (left to right within a line), because a flex item
   * moved with `order` or an absolutely positioned one would pass every other assertion here.
   */
  test('Panels trails LOOK and Plan trails DO from 1280 up, and the DOM order is the reading order', async () => {
    test.setTimeout(180_000);
    for (const viewport of WIDTHS.filter((v) => v.width >= 1280)) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(400);
      const reading = await page.evaluate(() => {
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!deck) throw new Error('the deck was not found — nothing to assert about');
        return ['look', 'do'].map((row) => {
          const rowEl = deck.querySelector(`[data-deck-row="${row}"]`)!;
          const rowRight = rowEl.getBoundingClientRect().right;
          const groups = [...rowEl.querySelectorAll(':scope > [role="group"]')];
          const last = groups[groups.length - 1]!;
          const items = [...rowEl.querySelectorAll('[data-toolbar-item]')].map((el) => {
            const box = el.getBoundingClientRect();
            return { id: el.getAttribute('data-toolbar-item') ?? '', top: box.top, left: box.left };
          });
          // Reading order: line by line (4 px tolerance, as the line counter does), then leftwards.
          const read = [...items].sort((a, b) =>
            Math.abs(a.top - b.top) > 4 ? a.top - b.top : a.left - b.left,
          );
          return {
            row,
            lastGroup: last.getAttribute('aria-label'),
            gapToRowEnd: rowRight - last.getBoundingClientRect().right,
            dom: items.map((i) => i.id),
            visual: read.map((i) => i.id),
          };
        });
      });
      for (const r of reading) {
        const at = `${r.row} at ${String(viewport.width)}`;
        expect(r.lastGroup, `${at}: the closing group`).toBe(r.row === 'look' ? 'Panels' : 'Plan');
        expect(
          Math.abs(r.gapToRowEnd),
          `${at}: ${String(r.lastGroup)} is ${String(r.gapToRowEnd)} px short of the row's end`,
        ).toBeLessThanOrEqual(1);
        expect(r.visual, `${at}: DOM order is not the reading order`).toEqual(r.dom);
      }
    }
  });

  /**
   * **View ▾ fits the floor** (toolbar-redesign M2-T3, SC-13): at 1024 × 600 the panel is at most
   * 420 px (70 % of the viewport) with no inner scroll in its default, folded state, and every
   * toggle is still reachable once the folded sections are open.
   *
   * It measured 584 of 600 with 617 px of content before M2 — an inner scroll with controls below
   * the fold. Verified red against that panel by restoring the single column (the height assertion
   * fails at 584) and by removing the disclosures (the 420 bar fails at about 480).
   */
  test('View ▾ is at most 420 px at the floor with no inner scroll, and every toggle is reachable', async () => {
    test.setTimeout(120_000);
    await assertViewPanelFitsTheFloor(page);
  });

  test('View ▾ holds the same bar in the Gantt, where Columns starts folded too', async () => {
    test.setTimeout(120_000);
    await assertViewPanelFitsTheFloor(page, 'Gantt');
  });

  /**
   * **A roomy control's tooltip follows focus and never traps it** (toolbar-redesign M2, the
   * accessibility reviewer's suggestion at M1): Tab into the deck, arrow across the controls, and
   * at every stop the tooltip belongs to the focused control, at most one is open, Escape dismisses
   * it with focus unmoved, blur closes it, and Tab leaves the deck.
   *
   * Run at a narrow deck (1024, labels hidden: the tooltip is the only name on screen) and a roomy
   * one (1280, labels showing: it must still mount). jsdom has no focus ring and no portal
   * stacking, which is the whole of this case.
   */
  test('Tab into the deck and arrow across a roomy control: the tooltip follows focus and nothing traps it', async () => {
    test.setTimeout(240_000);
    const tooltip = page.locator('[data-tooltip]');
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    for (const viewport of [WIDTHS[4]!, WIDTHS[3]!]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const at = String(viewport.width);

      // Tab in from the control before the deck: the "Plan view" switch.
      await page
        .getByRole('toolbar', { name: 'Plan view' })
        .getByRole('button', { name: 'Gantt', exact: true })
        .focus();
      let entered = false;
      for (let i = 0; i < 4 && !entered; i += 1) {
        await page.keyboard.press('Tab');
        entered = await page.evaluate(
          () =>
            document.activeElement?.closest('[role="toolbar"]')?.getAttribute('aria-label') ===
            'Plan commands',
        );
      }
      expect(entered, `Tab never entered the deck at ${at}`).toBe(true);
      await page.keyboard.press('Home');

      const visited: string[] = [];
      for (let i = 0; i < 60; i += 1) {
        const here = await page.evaluate(() => {
          const active = document.activeElement;
          return {
            id: active?.closest('[data-toolbar-item]')?.getAttribute('data-toolbar-item') ?? null,
            isField: active?.tagName === 'INPUT',
          };
        });
        if (here.id !== null && !visited.includes(here.id)) visited.push(here.id);
        // A tooltip is only ever the focused control's, and at most one is open application-wide.
        expect(
          await tooltip.count(),
          `more than one tooltip is open on ${String(here.id)}`,
        ).toBeLessThanOrEqual(1);
        const tipped = here.id === null ? undefined : TIPPED_ITEMS.find((i) => i.id === here.id);
        if (tipped !== undefined) {
          await expect(tooltip, `no tooltip on focus of ${here.id} at ${at}`).toBeVisible();
          await expect(tooltip).toContainText(`${tipped.label} —`);
          // Escape dismisses it; focus does not move.
          await page.keyboard.press('Escape');
          await expect(tooltip, `Escape did not dismiss the tooltip on ${here.id}`).toHaveCount(0);
          await expect(deck.locator(`[data-toolbar-item="${here.id}"]`)).toBeFocused();
        }
        await page.keyboard.press(here.isField ? 'ArrowDown' : 'ArrowRight');
      }
      expect(visited, `the walk never reached Resource view at ${at}`).toContain('resource-view');
      expect(visited, `the walk never reached Comments at ${at}`).toContain('comments');
      // Every roomy control the deck carries is walked and tipped, not the two that were first.
      for (const spec of TIPPED_ITEMS) {
        expect(visited, `the walk never reached ${spec.id} at ${at}`).toContain(spec.id);
      }

      // The identity row is its own toolbar and its own Tab stop; its two icon-only controls name
      // themselves by tooltip on focus too.
      const identity = page.getByRole('toolbar', { name: 'Plan details', exact: true });
      for (const label of ['Plan summary', 'Edit plan details']) {
        await identity.getByRole('button', { name: label }).focus();
        await expect(tooltip, `no tooltip on focus of ${label} at ${at}`).toBeVisible();
        await expect(tooltip).toContainText(label);
      }

      // Blur closes it: land on a roomy control, then leave the deck with Tab.
      await deck.locator('[data-toolbar-item="comments"]').focus();
      await expect(tooltip).toBeVisible();
      await page.keyboard.press('Tab');
      await expect(tooltip, `the tooltip outlived its control's focus at ${at}`).toHaveCount(0);
      expect(
        await page.evaluate(
          () =>
            document.activeElement?.closest('[role="toolbar"]')?.getAttribute('aria-label') ===
            'Plan commands',
        ),
        `Tab did not leave the deck at ${at}: it is a focus trap`,
      ).toBe(false);
    }
  });

  /**
   * **WCAG 2.5.3 Label in Name, swept over every control on the deck** (toolbar-redesign M1, US-2).
   *
   * A visible label must be contained in the control's accessible name. It is asked of the *painted*
   * label: a `'roomy'` label that has gone `sr-only` is not visible, so the cell where it is hidden
   * is exactly where a regression would hide — the name still holds the words, and the question is
   * whether the words the eye reads are in it. A text node counts as visible when its element has a
   * real box and no `aria-hidden` ancestor, which excludes the `sr-only` reason and description
   * spans a shaded control carries.
   */
  test('every visible label on the deck is contained in its accessible name, at every width', async () => {
    test.setTimeout(240_000);
    for (const viewport of WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const reading = await page.evaluate(() => {
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!deck) throw new Error('the deck was not found — nothing to assert about');
        const norm = (s: string): string => s.toLowerCase().replace(/\s+/g, ' ').trim();
        const visibleText = (root: Element): string => {
          const parts: string[] = [];
          const walk = (node: Node): void => {
            for (const child of node.childNodes) {
              if (child.nodeType === Node.TEXT_NODE) {
                const text = (child.textContent ?? '').trim();
                const owner = child.parentElement;
                if (!text || !owner || owner.closest('[aria-hidden="true"]')) continue;
                const box = owner.getBoundingClientRect();
                if (box.width > 2 && box.height > 2) parts.push(text);
              } else if (child.nodeType === Node.ELEMENT_NODE) {
                walk(child);
              }
            }
          };
          walk(root);
          return parts.join(' ');
        };
        const controls = [...deck.querySelectorAll('[data-toolbar-focusable]')];
        const bad: { id: string; visible: string; name: string }[] = [];
        let withText = 0;
        for (const el of controls) {
          const visible = visibleText(el);
          if (!visible) continue;
          withText += 1;
          const name = el.getAttribute('aria-label') ?? el.textContent ?? '';
          if (!norm(name).includes(norm(visible)))
            bad.push({ id: el.getAttribute('data-toolbar-item') ?? '(unnamed)', visible, name });
        }
        return { controls: controls.length, withText, bad };
      });
      expect(reading.controls, `no controls at ${String(viewport.width)}`).toBeGreaterThan(15);
      // A sweep that found no labelled control would pass vacuously.
      expect(
        reading.withText,
        `no visible label found at ${String(viewport.width)}`,
      ).toBeGreaterThan(5);
      expect(
        reading.bad,
        `a visible label is missing from its name at ${String(viewport.width)}: ${JSON.stringify(reading.bad)}`,
      ).toEqual([]);
    }
  });

  /**
   * **Text-only 200 % at 2560 × 1440** (SC-7, toolbar-redesign M1) — the browser's *default* font
   * size doubled through the DevTools protocol, which is what a reader who set "Font size: Very
   * large" has, and which a CSS `html { font-size }` does not reproduce: rem media queries and rem
   * container queries read the browser default, not the stylesheet. Root font size is asserted to
   * be 32 px first, because a failed `Page.setFontSizes` is silent and yields a green run about the
   * wrong cell (the M0 harness records the same guard).
   *
   * 2560 px of CSS width is 80 rem here, so the deck (2544 px) is 79.5 rem — just over the roomy
   * width — and the labels show; every control must still be reachable. The 1280 × 800 text-only
   * cell (40 rem) is M3's: the band takes 88 % of that window today.
   */
  test('at text-only 200 % on a 2560 px window every deck control is hit-testable and roomy labels show', async () => {
    test.setTimeout(240_000);
    const cdp = await page.context().newCDPSession(page);
    const setFonts = async (scale: 1 | 2): Promise<void> => {
      await cdp.send('Page.setFontSizes', {
        fontSizes: {
          standard: 16 * scale,
          fixed: 13 * scale,
          serif: 16 * scale,
          sansSerif: 16 * scale,
        },
      } as never);
    };
    try {
      await setFonts(2);
      await page.setViewportSize({ width: 2560, height: 1440 });
      await page.goto(page.url());
      await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible({
        timeout: 30_000,
      });
      await page.waitForTimeout(700);
      const rootPx = await page.evaluate(() => getComputedStyle(document.documentElement).fontSize);
      expect(rootPx, 'Page.setFontSizes did not move the root font size').toBe('32px');

      const targets = await sweep(page);
      expect(targets.length, 'no controls swept at 200 % text').toBeGreaterThan(15);
      expect(
        targets.filter((t) => !t.visible || !t.reachable),
        'a deck control cannot be reached at 200 % text',
      ).toEqual([]);

      const reading = await labelReading();
      expect(reading.deckWidth / 32, 'the deck should be 79.5 rem here').toBeGreaterThanOrEqual(79);
      for (const item of reading.items) {
        expect(item.labelWidth!, `${item.id} lost its label at 200 % text`).toBeGreaterThan(8);
      }
    } finally {
      await setFonts(1);
      await cdp.detach();
      await page.setViewportSize({ width: 1646, height: 1097 });
      await page.goto(page.url());
      await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
      await holdThePen(page);
    }
  });

  /**
   * **A choice of one is a track with one raised member, and the roving walk keeps its stops**
   * (toolbar-grid M2, SC-5 to SC-7).
   *
   * At 1912 the Colour set is on the LOOK row (L2) and Undo, Redo and Recent edits share a track on DO;
   * Diagram | Gantt is in the header at every width. Every track is read in the browser
   * (`deck-tracks.ts`): exactly one raised member per switch, raised by a fill AND an underline,
   * members still 36 px tall with a point one pixel inside each edge landing on that member, the 1 px
   * join belonging to the track, and no cluster wrapper with a role, a name or a tab stop (the header's
   * Plan view group is the one named wrapper and keeps both).
   *
   * Then the keyboard: the same stops in document order, a lap that never rests on a wrapper, Redo
   * before Recent edits (the order on screen), and pressing another Colour value moves the raise.
   *
   * **Verified red** by removing the `shadow-[…]` class from `TOOLBAR_TRACK_SWITCH` (the chosen
   * member then has a fill and no underline: "has no underline" names Colour and Plan view), by giving
   * `TOOLBAR_TRACK` `p-1` (the edge hits fail: padding takes the member's edge), and by listing Recent
   * edits before Redo in the registry (the order assertion fails).
   */
  test('a choice of one is a track with one raised member, and the roving walk keeps its stop count', async () => {
    test.setTimeout(180_000);
    await page.setViewportSize({ width: 1912, height: 1080 });
    await page.waitForTimeout(450);
    await holdThePen(page);
    // The cases share one page, and the one before may leave the Gantt up, where the colours are shaded.
    await page.getByRole('button', { name: 'Diagram', exact: true }).click();
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    await expect(deck.locator('[data-toolbar-item="colour-by-criticality"]')).toBeVisible();

    const read = await expectTracks(page, 'fine 1912', 36);
    // The pinned positive: Colour and Plan view are switches, Undo / Redo / Recent edits is joined.
    expect(read.switches, 'Colour and Plan view').toBeGreaterThanOrEqual(2);
    expect(read.joined, 'Undo / Redo / Recent edits').toBeGreaterThanOrEqual(1);

    // Names are exactly what they were: the set's name is in each ("Colour by: X").
    const colour = deck.locator('[data-toolbar-cluster="colour-by"] button');
    await expect(colour).toHaveCount(3);
    expect(
      await colour.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label'))),
    ).toEqual(['Colour by: Criticality', 'Colour by: Total float', 'Colour by: WBS group']);

    // The walk: the same stops in document order, one Tab stop, Redo before Recent edits.
    const stops = await deckStops(page);
    expect(await deck.locator('[tabindex="0"]').count(), 'the deck has one Tab stop').toBe(1);
    const visited = await lapDeck(page, stops.length);
    expect(visited).toEqual(stops);
    expect(stops.indexOf('redo')).toBe(stops.indexOf('undo') + 1);
    expect(stops.indexOf('undo-history')).toBe(stops.indexOf('redo') + 1);

    // CQ-1 (a): the search field keeps an outline, the quieter token rather than the shared one.
    // Swept over every field the class reaches (the disabled and the live control share it), and each
    // must sit inside `[data-surface=chrome]`. The token itself is declared at `:root`, so it would
    // resolve anywhere; what is chrome-only is the band and `--field` it was measured against (3.03:1 and
    // 3.44:1), so outside it the contrast is unmeasured. The deck is portalled into the band's slot, so the
    // ancestor is asserted rather than assumed.
    const outline = await page.evaluate(() => {
      const fields = [...document.querySelectorAll<HTMLElement>('input.deck-search-outline')];
      const probe = (name: string): string => {
        const el = document.createElement('i');
        el.style.cssText = `border:1px solid var(${name});position:fixed`;
        document.body.append(el);
        const colour = getComputedStyle(el).borderTopColor;
        el.remove();
        return colour;
      };
      return {
        count: fields.length,
        outsideChrome: fields.filter((f) => f.closest('[data-surface="chrome"]') === null).length,
        actual: fields.map((f) => getComputedStyle(f).borderTopColor),
        currentColour: fields.map((f) => getComputedStyle(f).color),
        quiet: probe('--chrome-input-quiet'),
        shared: probe('--chrome-input'),
      };
    });
    expect(outline.count, 'a deck search field renders').toBeGreaterThan(0);
    expect(outline.outsideChrome, 'a search field outside [data-surface=chrome]').toBe(0);
    for (const [i, actual] of outline.actual.entries()) {
      expect(actual, `search field ${String(i)} outline`).toBe(outline.quiet);
      expect(actual, `search field ${String(i)} outline is not currentcolor`).not.toBe(
        outline.currentColour[i],
      );
    }
    expect(outline.quiet).not.toBe(outline.shared);

    // Pressing another value moves the raise, and the track still holds exactly one.
    await deck.locator('[data-toolbar-item="colour-by-totalFloat"]').click();
    await expect(deck.locator('[data-toolbar-item="colour-by-totalFloat"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await page.mouse.move(2, 2);
    await expectTracks(page, 'fine 1912 after pressing Total float', 36);
    await deck.locator('[data-toolbar-item="colour-by-criticality"]').click();
    await expect(deck.locator('[data-toolbar-item="colour-by-criticality"]')).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  /**
   * **The milestone presets print their type, not "Add:", and still name the action** (toolbar-grid M3,
   * D-2, SC-13 (e)). "Add: Start milestone" is the accessible name (a set member is named with its set),
   * and the button prints "Start milestone": the Add control beside it already says what these are, and
   * the word cost 33.5 px a milestone. WCAG 2.5.3 holds because the printed text is contained in the
   * name, asked here of the real controls rather than of the registry.
   *
   * The two promote at different widths (Start at 119.5 rem on a mouse, Finish at 135), so this reads
   * 2560 px, where both are on the bar.
   *
   * **Verified red** by dropping `visibleLabel` from the entries in `promotion-entries.tsx`: the
   * buttons then print "Add: Start milestone" and the printed-word assertion fails.
   */
  test('Start and Finish milestone print their type without "Add:" and keep "Add: …" as their name', async () => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.waitForTimeout(450);
    const deck = page.getByRole('toolbar', { name: 'Plan commands' });
    for (const [id, printed, name] of [
      ['add-start-milestone', 'Start milestone', 'Add: Start milestone'],
      ['add-finish-milestone', 'Finish milestone', 'Add: Finish milestone'],
    ] as const) {
      const control = deck.locator(`[data-toolbar-item="${id}"]`);
      await expect(control, `${id} is not on the bar at 2560`).toBeVisible();
      await expect(control).toHaveAccessibleName(name);
      const words = await control.evaluate((el) =>
        [...el.querySelectorAll('span')]
          .filter(
            (s) => s.getAttribute('aria-hidden') !== 'true' && s.getBoundingClientRect().width > 2,
          )
          .map((s) => s.textContent?.trim() ?? ''),
      );
      expect(words, `${id} prints a different word`).toEqual([printed]);
      expect(name.toLowerCase(), 'label in name (WCAG 2.5.3)').toContain(printed.toLowerCase());
    }
  });

  /**
   * **Settings… closes the DO row from 79 rem, and stays after Analysis below it** (toolbar-grid
   * M3, owner decision 2026-10-12; SC-13 (f)). The rule before it is the section rule and exists only
   * where the gear has moved. What is asserted is geometry and order together: the gear is the last
   * DOM stop of the row AND its rightmost control (the DOM order is the reading order, WCAG 1.3.2),
   * and below 79 rem it is neither last nor behind a rule, so the 1024 floor keeps its line count.
   *
   * **Verified red** by deleting `groupTail: true` from the gear (it then sits mid-row at every cell)
   * and by making `useDeckTailRoom` answer `true` always (it then moves at 1024 and the below-79-rem
   * half fails).
   */
  test("Settings… is the DO row's last control from 79 rem, behind a rule, and not below it", async () => {
    test.setTimeout(180_000);
    await holdThePen(page);
    for (const cell of DIVIDER_CELLS) {
      await page.setViewportSize(cell);
      await page.waitForTimeout(450);
      const reading = await page.evaluate(() => {
        const row = document.querySelector(
          '[role="toolbar"][aria-label="Plan commands"] [data-deck-row="do"]',
        );
        if (!row) throw new Error('no DO row');
        const items = [...row.querySelectorAll('[data-toolbar-item]')];
        const box = (el: Element): DOMRect => el.getBoundingClientRect();
        const gear = items.find((el) => el.getAttribute('data-toolbar-item') === 'calendar');
        if (!gear) throw new Error('the gear is not on the DO row');
        const section = gear.closest('div.flex.flex-wrap');
        const ruleWidth = section
          ? Number.parseFloat(getComputedStyle(section, '::before').width)
          : Number.NaN;
        const rightmost = [...items].sort((a, b) => box(b).right - box(a).right)[0]!;
        const previous = items[items.indexOf(gear) - 1];
        return {
          last: items[items.length - 1]?.getAttribute('data-toolbar-item') ?? '',
          rightmost: rightmost.getAttribute('data-toolbar-item') ?? '',
          previous: previous?.getAttribute('data-toolbar-item') ?? '',
          alone: section?.querySelectorAll('[data-toolbar-item]').length ?? 0,
          ruleWidth,
        };
      });
      const at = `${String(cell.width)} px`;
      if (cell.width >= 1280) {
        expect(reading.last, `${at}: the gear is not the last stop`).toBe('calendar');
        expect(reading.rightmost, `${at}: the gear is not the rightmost control`).toBe('calendar');
        expect(reading.alone, `${at}: the gear shares its section`).toBe(1);
        expect(reading.ruleWidth, `${at}: no rule before the gear`).toBe(1);
      } else {
        expect(reading.last, `${at}: the gear moved below 79 rem`).not.toBe('calendar');
        expect(reading.previous, `${at}: the gear left its place after Analysis`).toBe('analysis');
      }
    }
  });

  /**
   * **Focus on Settings… survives a resize across 80 rem, both ways** (toolbar-grid M3, found by the
   * accessibility review in Chromium). Crossing moves the gear to another section, which re-mounts it
   * and blurs it; without the deck's refocus, focus fell to the toolbar and the handoff announced
   * "Settings… is no longer available" about a control that had not gone (WCAG 2.4.3, 4.1.3).
   *
   * **Verified red** by deleting the layout effect in `Deck.tsx` that re-focuses `standingOn`.
   */
  test('Settings… keeps focus across a resize over 80 rem, and nothing is announced as gone', async () => {
    test.setTimeout(120_000);
    await holdThePen(page);
    const gear = page
      .getByRole('toolbar', { name: 'Plan commands', exact: true })
      .getByRole('button', { name: 'Settings…', exact: true });
    for (const [from, to] of [
      [1100, 1300],
      [1300, 1250],
      [1250, 1300],
      [1300, 1100],
    ] as const) {
      await page.setViewportSize({ width: from, height: 800 });
      await page.waitForTimeout(400);
      await gear.focus();
      await page.setViewportSize({ width: to, height: 800 });
      await page.waitForTimeout(600);
      await expect(gear, `${String(from)} -> ${String(to)}`).toBeFocused();
      await expect(page.getByTestId('announcer')).not.toContainText('no longer available');
    }
  });

  /**
   * **Link keeps focus when an Add kind is promoted ahead of it, and nothing is announced as gone**
   * (`docs/TECH_DEBT.md` #504). Start milestone is promoted at `PROMOTION_LADDER.P2`'s stage; the run it
   * adds sat before Link's, whose position was its key, so the control was re-created under the reader
   * and the handoff announced "Link … is no longer available" about a control still on the bar.
   *
   * The announcer is checked to exist first, so the absence below is a claim about a live region that
   * carries handoff sentences (`peer-unmount-focus.spec.ts` asserts one there) and not about a locator
   * that matches nothing. **Verified red** is owed: it needs the keying removed in `toolbar-runs.tsx`.
   */
  test('Link keeps focus across a resize over the Add-milestone stage, and nothing is announced as gone', async () => {
    test.setTimeout(120_000);
    await holdThePen(page);
    const stage = PROMOTION_STAGES.find(({ name }) => name === PROMOTION_LADDER.P2.fine);
    if (!stage) throw new Error('P2 names a stage that PROMOTION_STAGES does not declare');
    const edge = stage.rem * 16;
    const link = page
      .getByRole('toolbar', { name: 'Plan commands', exact: true })
      .locator('[data-toolbar-item="link-tool"]')
      .first();
    const milestone = page.locator('[data-toolbar-item="add-start-milestone"]');
    const announcer = page.getByTestId('announcer');
    await expect(announcer).toBeAttached();
    for (const [from, to, promoted] of [
      [edge - 100, edge + 100, 1],
      [edge + 100, edge - 100, 0],
    ] as const) {
      await page.setViewportSize({ width: from, height: 800 });
      await expect(milestone).toHaveCount(1 - promoted);
      await link.focus();
      await page.setViewportSize({ width: to, height: 800 });
      await expect(milestone, `${String(from)} -> ${String(to)}`).toHaveCount(promoted);
      await expect(link, `${String(from)} -> ${String(to)}`).toBeFocused();
      // About Link, not about anything: the live region keeps the last sentence it was given, and an
      // earlier test in this file leaves a true one there ("Colour by: Criticality is no longer on the
      // toolbar. Moved into the View menu.").
      await expect(announcer).not.toContainText(/Link.*no longer/);
    }
  });

  /**
   * **Add and Undo carry an inset rule from 79 rem, and below it the rule does not exist** (toolbar-grid
   * M3, D-4). The wrapper is `display: contents` below the container, so it has no box and no pseudo
   * element; from it, it is a box with a 1 px mark. What it must not be is a stop, a role or a name.
   *
   * **Verified red** by dropping `contents` from `DECK_RULE_BEFORE` (the wrapper is then a box at
   * 1024) and by deleting `ruleBefore` from Undo (one wrapper, not two).
   */
  test('Add and Undo are each behind an inset rule from 79 rem, and none is drawn below it', async () => {
    test.setTimeout(180_000);
    await holdThePen(page);
    for (const cell of DIVIDER_CELLS) {
      await page.setViewportSize(cell);
      await page.waitForTimeout(450);
      const reading = await page.evaluate(() => {
        const wrappers = [...document.querySelectorAll('[data-deck-rule-before]')];
        return wrappers.map((w) => ({
          stop: w.querySelector('[data-toolbar-item]')?.getAttribute('data-toolbar-item') ?? '',
          display: getComputedStyle(w).display,
          rule: Number.parseFloat(getComputedStyle(w, '::before').width),
          role: w.getAttribute('role'),
          tabindex: w.getAttribute('tabindex'),
        }));
      });
      const at = `${String(cell.width)} px`;
      expect(
        reading.map((w) => w.stop),
        `${at}: the rules`,
      ).toEqual(['add-activity', 'undo']);
      for (const w of reading) {
        expect(w.role, `${at}: ${w.stop} wrapper has a role`).toBeNull();
        expect(w.tabindex, `${at}: ${w.stop} wrapper is a stop`).toBeNull();
        if (cell.width >= 1280) {
          expect(w.rule, `${at}: no rule before ${w.stop}`).toBe(1);
        } else {
          expect(w.display, `${at}: the ${w.stop} wrapper has a box below 79 rem`).toBe('contents');
          expect(Number.isNaN(w.rule), `${at}: a rule is drawn before ${w.stop}`).toBe(true);
        }
      }
    }
  });

  /**
   * **Nothing on the deck is saturated at rest** (toolbar-grid M3, SC-12; the held pen was the one
   * exception until 2026-12-30). With the pen held and
   * nothing armed, at the owner's 1912 × 1080, every colour a deck control paints (its ink, the ink of
   * each glyph and label inside it, and any fill) has OKLCH chroma at most 0.06. The
   * chroma is computed in the page from the real computed colours, through a canvas so any colour
   * syntax the browser keeps is read as the pixels it paints. An armed tool is then asserted to BE
   * saturated, so a reading that found nothing cannot pass.
   *
   * A chosen member (Colour by Criticality) is a state and not rest: it is read as well, because the
   * raised fill is the existing `--secondary` and this is what proves the track did not introduce a
   * colour.
   *
   * **Verified red** by giving the quiet glyph class an amber ink (`text-primary` in
   * `toolbarIconClass`): every labelled control's glyph then reads chroma above the bound.
   */
  test('no deck control is saturated at rest at 1912, the held pen included', async () => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 1912, height: 1080 });
    await page.waitForTimeout(450);
    await holdThePen(page);
    await page.mouse.move(2, 2);
    const read = () =>
      page.evaluate(() => {
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!deck) throw new Error('the deck was not found');
        const canvas = document.createElement('canvas');
        canvas.width = 1;
        canvas.height = 1;
        const g = canvas.getContext('2d', { willReadFrequently: true })!;
        const lin = (v: number): number => {
          const c = v / 255;
          return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        /** OKLCH chroma of a CSS colour, or null when it paints nothing. */
        const chroma = (css: string): number | null => {
          g.clearRect(0, 0, 1, 1);
          g.fillStyle = '#000';
          g.fillStyle = css;
          g.fillRect(0, 0, 1, 1);
          const px = g.getImageData(0, 0, 1, 1).data;
          if (px[3] === 0) return null;
          const lr = lin(px[0]!);
          const lg = lin(px[1]!);
          const lb = lin(px[2]!);
          const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
          const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
          const sCone = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
          const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * sCone;
          const b = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * sCone;
          return Math.hypot(a, b);
        };
        const painted: { id: string; part: string; chroma: number }[] = [];
        for (const control of deck.querySelectorAll('[data-toolbar-focusable]')) {
          const id = control.getAttribute('data-toolbar-item') ?? '(unnamed)';
          for (const el of [control, ...control.querySelectorAll('*')]) {
            if (el.getBoundingClientRect().width < 1) continue;
            const style = getComputedStyle(el);
            const ink = chroma(style.color);
            if (ink !== null)
              painted.push({ id, part: `${el.tagName.toLowerCase()} ink`, chroma: ink });
            const fill = chroma(style.backgroundColor);
            if (fill !== null)
              painted.push({ id, part: `${el.tagName.toLowerCase()} fill`, chroma: fill });
          }
        }
        return painted;
      });
    const reading = await read();
    expect(reading.length, 'the reading found no painted colour at all').toBeGreaterThan(50);
    const loud = reading.filter((r) => r.chroma > 0.06);
    expect(
      loud,
      `a deck control is saturated at rest: ${JSON.stringify(loud.slice(0, 6))}`,
    ).toEqual([]);
    // The pinned positive: an armed tool IS saturated, so the reading can find it.
    await page.locator('[data-toolbar-item="add-activity"]').click();
    await page.mouse.move(2, 2);
    const armed = (await read()).filter((r) => r.id === 'add-activity').map((r) => r.chroma);
    expect(Math.max(...armed), 'the reading cannot find a saturated control').toBeGreaterThan(0.06);
    // Pressed again, not Escape: an earlier test leaves the Gantt on screen, where Escape does not
    // disarm Add, and the next test presses it.
    await page.locator('[data-toolbar-item="add-activity"]').click();
    await expect(page.locator('[data-toolbar-item="add-activity"]')).toHaveText(/^Add$/);
  });

  // Last in the describe: its conflict state mutates the shared plan.
  test('no group paints a box, and no divider starts or ends a line, in every state, at every cell', async () => {
    test.setTimeout(600_000);
    await assertDividersInEveryState(page, orgSlugForDividers);
  });
});

/**
 * **The house rule under a coarse pointer: every command clears 44 × 44** (ADR-0118 M2).
 *
 * The sweep above is WCAG 2.2 §2.5.8's **24 px AA floor**, which is a different and much weaker
 * question. 44 px is §2.5.5 Target Size (Enhanced), level **AAA**, and it is this product's own
 * house rule (`docs/UX_STANDARDS.md`) — ADR-0118 D2 narrows it to the coarse pointer, because
 * measurement showed the input device is the axis that matters and the fine default stays 36 px.
 * So this is a **second** projection of the same sweep rather than a raised constant: the AA floor
 * has to keep binding on the fine path, where 44 is deliberately not required.
 *
 * **Its own context, and not `test.use({ hasTouch })`.** `hasTouch` is a context option that
 * configures the page the *fixture* builds; the describe above builds its page with
 * `browser.newPage()` in `beforeAll`, so a `test.use` here would configure a page nothing uses and
 * this whole file would measure a fine pointer while reading as a touch gate. That is not
 * hypothetical — `combobox-coarse.spec.ts` earned the rule by producing two plausible numbers
 * about the wrong pointer, and ADR-0118 M0 records four instruments caught lying in one epic.
 *
 * **So the `matchMedia` assertion below is non-negotiable and runs before any measurement.**
 * Without it a mis-built context yields a green run about nothing, which is strictly worse than no
 * gate: a green gate stops anyone looking (ADR-0110 D5).
 *
 * **Scope is the command deck.** The object-action bar, the plan header, the Project Explorer and
 * the panel chrome are M3's; `docs/TECH_DEBT.md` #153 carries what is still under the rule, and the
 * pinned count below is what stops this narrowing quietly.
 *
 * **Verified red** against `TOOLBAR_CARET_TARGET` with its coarse `min-w` removed: it named all
 * three carets at **31 × 44**, by accessible name rather than item id — the split button's caret is
 * deliberately not a `[data-toolbar-item]`, and is the exact control ADR-0110 D5 records shipping
 * at 23 × 36 past a gate that swept per item.
 *
 * **It also earned its place on its first run**, on something no read of the diff had found: the
 * TSLD search field exists as **two components** — a disabled "coming soon" control and the live
 * one behind the lenses flag — and `tsld-toolbar-items.tsx` carries a comment on each saying they
 * must move together, "fixing one is exactly how a correct pattern gets applied to a control and
 * not its neighbour". The token-axis commit changed one and left the other, so every deck control
 * measured 44 × 44 under coarse and the live field measured **240 × 36**. The sentence warning
 * against it was in the file being edited, three lines from the edit.
 */
const HOUSE_TARGET = 44;

/**
 * The surfaces this projection covers, with the floor each must clear so an empty one cannot pass.
 * `plan header` and `Project Explorer` join the deck at M3 — between them they held 15 of the 16
 * controls still under the house rule after M2, including the six Explorer destinations, which are
 * how a planner LEAVES a plan.
 */
interface CoarseSurface {
  name: string;
  root: string;
  atLeast: number;
  /** Every control is exempt, so the positive is the exemption markers, not a swept count. */
  markersOnly?: boolean;
  minWidth?: number;
  /** The plan view this surface is only drawn in. */
  view?: 'gantt';
  /** Narrows the sweep to controls matching this selector (see `sweep`'s `only`). */
  only?: string;
  /**
   * Also asserts every row-menu trigger lies inside its own row's box (`assertRowTriggersContained`).
   * A row that is smaller than the control in it is exactly the overflow `icon-sm` was kept at 28 px
   * to avoid, and the size sweep above cannot see it: it asks whether the control is 44, not
   * whether the row holds it.
   */
  contained?: true;
  /** The surface is the activities panel's table, which is collapsed until it is expanded. */
  activities?: true;
  /**
   * Skipped below this viewport height. At 1024 × 600 the activities panel is 140 px tall and sits
   * at y 497..625 on a 600 px viewport, so no row is painted inside the viewport and the sweep has
   * nothing to measure (`docs/specs/dense-row-touch-targets/m0-measurement.md` §2) — the floor is
   * asked for SIZE ONLY (`assertActivitiesRowMenuSizeOnly`); reachability there is covered by the
   * device sheet.
   */
  minHeight?: number;
  /**
   * A scroller that is swept at its top and again at its bottom. The sweep skips a control below a
   * scroller's fold, so at the floor — where the Explorer column scrolls as a whole — one position
   * sees only part of the column and the positive would count a viewport, not the surface.
   */
  scrollEnds?: string;
}

const COARSE_SURFACES: readonly CoarseSurface[] = [
  { name: 'command deck', root: '[role="toolbar"][aria-label="Plan commands"]', atLeast: 15 },
  // The cluster at the diagram's corner (toolbar-redesign M4): four buttons, swept where they live.
  {
    name: 'Diagram viewport cluster',
    root: '[role="toolbar"][aria-label="Diagram viewport"]',
    atLeast: 3,
  },
  { name: 'plan header', root: 'header', atLeast: 5 },
  // `minWidth` because below `lg` the pinned Explorer is not rendered at all — it becomes the
  // off-canvas Sheet `e2e-narrow-shell` drives. Stated as a width rather than made "optional":
  // an optional surface silently covers nothing the day its selector changes, which is the hole
  // this file's pinned positives exist to close.
  // 13, so 15 swept for the Org Admin this suite signs in as: the seven organisation destinations
  // (Export data joined the six, ADR-0194), the rail's two controls, and the tree's
  // three rows with their three `⋯` (dense-row-touch-targets M2 took the tree off the exemption
  // list). The tree has its own entry below as well, so a tree that sweeps to nothing cannot hide
  // behind the destinations; this aggregate is what proves the two surfaces are swept together.
  {
    name: 'Project Explorer',
    root: '[data-panel-border]',
    atLeast: 13,
    minWidth: 1024,
    // The rail's own scroller: the landmark is the column's wrapper now (#473), which does not scroll.
    scrollEnds: '[data-panel-border] > div',
  },
  // The virtualized tree on its own: the seeded client, project and plan, each a row with a `⋯`, so
  // 6 swept and a floor of 5 — measured at both widths, where the tree's scroller still holds all
  // three rows at 44 px (a row below the fold is skipped by the sweep, so a regression that cost
  // rows would fall under it). `contained`: a 44 px `⋯` in a row that did not grow overflows it.
  {
    name: 'Explorer tree',
    root: '[role="tree"]',
    atLeast: 5,
    minWidth: 1024,
    contained: true,
  },
  // The activities table (#215): swept for its row-menu triggers and its select labels (#470). Its
  // other controls (sort headers, name cells) are a different question. The select label used to be
  // a named exception; it is swept as a target now, and `assertRowSelectSwept` pins that the set
  // holds them, so a sweep that stopped seeing the labels could not read as cover.
  {
    name: 'activities table',
    root: 'table',
    atLeast: 0,
    only: '[aria-haspopup="menu"],[data-row-select]',
    activities: true,
    minHeight: 700,
    contained: true,
  },
  // Switched to in the test, not here. `minWidth` is the floor (1024): the pinned grid block is
  // 584 px, so below it the grid overflows its scroller and its controls sit outside the viewport,
  // where a reachability assertion would fail for a layout reason that is out of scope (#438,
  // closed by ADR-0179).
  // Every control in the grid is one of D4's four named kinds, so the swept set is EMPTY by design
  // and the positive is the marker counts (`assertGanttExemptionsPresent`): a grid that rendered
  // nothing has no markers, and a control that lost its marker is swept and fails the house rule.
  {
    name: 'Gantt grid',
    root: '[role="treegrid"]',
    atLeast: 0,
    markersOnly: true,
    minWidth: 1024,
    view: 'gantt',
  },
];

/**
 * **One named exception, excluded by an ANCESTOR SELECTOR rather than by a size threshold**, so it
 * can hide exactly the class it names and never a regression elsewhere.
 *
 * It is a breadcrumb crumb. See the projection's docblock — a truncated crumb's width IS the space
 * left over, so no CSS makes it clear a width floor, and a 44 px box was built, measured at
 * **16 × 44**, and withdrawn for making the failing axis worse. Compliant under WCAG 2.2 §2.5.8's
 * Inline exception; `breadcrumbs.tsx` carries the reasoning.
 *
 * **There used to be a second: the Project Explorer's virtualized tree**, whose rows and `⋯` were
 * 28 px on both pointers because `HierarchyTree`'s row height was a JavaScript constant. It follows
 * the pointer now (`treeRowHeight`, dense-row-touch-targets M2), so the tree is swept like any
 * other surface and a regression to a fixed 28 goes red here.
 */
const EXEMPT_WITHIN = 'nav[aria-label="Breadcrumb"]';

/**
 * **The Gantt grid's four named coarse exceptions** (ADR-0177 D4, swept entries), each excluded by
 * an attribute **inside `[role="treegrid"]`** and never by size. The list below is the whole of D4's
 * swept coarse list; an entry added there without a kind here goes red, and a kind with no element
 * is caught by `GANTT_EXEMPT_KINDS`' presence assertion.
 *
 * - `disclosure` — the summary-row arrow, 24 × 24 in a 28 px row (`docs/TECH_DEBT.md` #215).
 * - `row-menu` — the `⋯`, 28 × 28 (`icon-sm`); a press-and-hold on the row is the large route.
 * - `sort` — the column-header buttons, exactly 24 tall with the spacing test passed.
 * - `cell-input` — an open cell's field, 24 px; the activity editor is the large route.
 */
const GANTT_EXEMPT_KINDS = ['disclosure', 'row-menu', 'sort', 'cell-input'] as const;
const ganttExempt = (kinds: readonly string[] = GANTT_EXEMPT_KINDS): string =>
  kinds.map((kind) => `[role="treegrid"] [data-gantt-coarse-exempt="${kind}"]`).join(',');

/**
 * **The coarse list is the two designed extremes** (ADR-0179): the Surface at 1646 × 1097, and the
 * floor itself at 1024 × 600, where the Explorer is pinned at its default width and a finger has
 * the least room.
 *
 * **390 × 844 left this list because the product stopped being designed for a phone.** It was the
 * width ADR-0118 M4 repaired two plan-header controls at, and it stayed here for as long as the
 * layout owed a phone anything. Below 1024 the signed-in app now shows a "designed for larger
 * screens" page, and the obligation that remains is WCAG 1.4.10 reflow, which the narrow-shell
 * journey holds at 640 × 480 and 320 × 256 with axe's `target-size` on. The reflow check kept here
 * is `UPRIGHT_TABLET`, below: a tablet held upright, after Continue.
 *
 * The Explorer is skipped below `lg` by its own `minWidth`.
 */
const COARSE_WIDTHS = [
  { width: 1646, height: 1097 },
  { width: 1024, height: 600 },
];

/** An 11-inch tablet held upright: below the floor, so axe and overflow are asked, not the sweep. */
const UPRIGHT_TABLET = { width: 834, height: 1112 };

test.describe('The plan command surface, under a coarse pointer', () => {
  let page: Page;
  let context: BrowserContext;
  let orgSlugForSweep: string;

  test.beforeAll(async ({ browser }) => {
    // A context, not `browser.newPage()`: axe refuses a page that has no context of its own.
    context = await browser.newContext({
      viewport: { width: 1646, height: 1097 },
      hasTouch: true,
    });
    // The upright-tablet check below narrows this page to 834: a reader who got there pressed
    // Continue anyway first. (A `beforeAll` context is outside the fixture's reach.)
    await acknowledgeViewportNotice(context);
    await chooseActualSize(context);
    page = await context.newPage();
    const orgSlug = await onboard(page, Date.now() + 7);
    orgSlugForSweep = orgSlug;
    await createHierarchy(page);
    await newPlan(page, 'Riverside Quarter — Touch');
    await holdThePen(page);
    await seedActivities(page, orgSlug, [
      { name: 'Site setup', laneIndex: 0, durationDays: 12 },
      { name: 'Excavate to formation', laneIndex: 1, durationDays: 18 },
    ]);
    await seedWbsSummary(page, orgSlug);
    await recalculate(page, orgSlug);
    await holdThePen(page);
    await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
  });

  test.afterAll(async () => {
    await context.close();
  });

  async function showView(view: 'gantt' | 'tsld'): Promise<void> {
    const grid = page.getByRole('treegrid', { name: 'Schedule as a bar chart' });
    if (view === 'gantt') {
      if (!(await grid.isVisible())) await openGanttExpanded(page);
      return;
    }
    // By the view switch's own pressed state, not by the grid being visible: at the floor an
    // expanded activities panel hides the Gantt behind "Gantt hidden. Collapse to return.", the grid
    // reads as not visible, and the view is still the Gantt — which left the diagram (and so the
    // viewport cluster, toolbar-redesign M4) unmounted for the surfaces swept after it.
    const ganttSegment = page.locator('[data-toolbar-item="view-gantt"]').first();
    if ((await ganttSegment.getAttribute('aria-pressed')) === 'true') {
      await page.getByRole('button', { name: 'Diagram', exact: true }).click();
      await expect(grid).toBeHidden();
    }
    // And a panel left expanded takes the stage's place at the floor; the diagram is what is swept.
    const collapse = page.getByRole('button', { name: 'Collapse activities panel' });
    if (await collapse.isVisible()) await collapse.click();
  }

  /**
   * **Each exemption kind is exercised, so each can fail (ADR-0110 D5).** An exemption nothing
   * carries could never go red: the sweep would be excluding an empty set and reading as cover.
   * The marker counts are also the Gantt surface's pinned positive on the exempt side.
   * `cell-input` exists only while a cell is open, so one Duration cell is opened for the pass and
   * closed again with Escape.
   */
  async function assertGanttExemptionsPresent(width: number): Promise<void> {
    const count = (kind: string): Promise<number> => page.locator(ganttExempt([kind])).count();
    for (const kind of ['disclosure', 'row-menu', 'sort'] as const) {
      expect(
        await count(kind),
        `no '${kind}' exemption element in the Gantt at ${width}`,
      ).toBeGreaterThan(0);
    }
    await ganttRow(page, 'Site setup')
      .getByRole('gridcell')
      .filter({ hasText: /^12 ?d/ })
      .first()
      .dblclick();
    expect(
      await count('cell-input'),
      `no 'cell-input' exemption element in the Gantt at ${width}`,
    ).toBeGreaterThan(0);
    // Swept WITHOUT the `cell-input` exemption, so the open input is visible to the sweep: it must
    // be the one sub-44 target, which proves the kind covers a real under-size control rather than
    // excluding a set the sweep never saw (test-engineer review of M2-T4).
    const targets = await sweep(
      page,
      '[role="treegrid"]',
      ganttExempt(['disclosure', 'row-menu', 'sort']),
      true,
    );
    expect(
      targets
        .filter((t) => t.visible && (t.w < HOUSE_TARGET || t.h < HOUSE_TARGET))
        .map((t) => t.tag),
      `the open cell input is the only sub-44 control while a cell is open at ${width}`,
    ).toEqual(['input']);
    await page.keyboard.press('Escape');
    await expect(page.locator(ganttExempt(['cell-input']))).toHaveCount(0);
  }

  test('every command clears 44 × 44 and a pointer can reach it, at every width', async () => {
    test.setTimeout(240_000);

    // **First, and before anything is measured.** See the docblock: a context without a coarse
    // pointer makes every assertion below true of the wrong thing.
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(
      pointer,
      'this context did not report a coarse pointer — every assertion below would be about the fine path, and green. `hasTouch` must be passed to the context that builds THIS page, never via test.use().',
    ).toBe('coarse');

    for (const viewport of COARSE_WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);

      for (const surface of COARSE_SURFACES) {
        if (surface.minWidth !== undefined && viewport.width < surface.minWidth) continue;
        if (surface.minHeight !== undefined && viewport.height < surface.minHeight) {
          if (surface.activities) await assertActivitiesRowMenuSizeOnly(viewport);
          continue;
        }
        // The Gantt grid exists only in its own view; every other surface is swept in the diagram.
        await showView(surface.view === 'gantt' ? 'gantt' : 'tsld');
        if (surface.activities) await showActivities(page);
        const exempt = surface.view === 'gantt' ? ganttExempt() : EXEMPT_WITHIN;
        // A surface that mounts on a view switch (the cluster appears when the diagram does, through a
        // portal slot published a commit later) is awaited rather than raced.
        await page.locator(surface.root).first().waitFor({ state: 'attached' });
        let targets = await sweep(
          page,
          surface.root,
          exempt,
          surface.markersOnly === true,
          surface.only,
        );
        if (surface.scrollEnds !== undefined) {
          const scroller = page.locator(surface.scrollEnds);
          await scroller.evaluate((el) => el.scrollTo({ top: el.scrollHeight }));
          const atEnd = await sweep(page, surface.root, exempt, false);
          await scroller.evaluate((el) => el.scrollTo({ top: 0 }));
          // The same control is seen at both ends when the column fits; count it once.
          const key = (t: Target): string => `${t.tag}:${t.id}:${t.w}x${t.h}`;
          const seen = new Set(targets.map(key));
          targets = [...targets, ...atEnd.filter((t) => !seen.has(key(t)))];
        }

        // The pinned positive, per surface — the sweep passes just as happily against a surface
        // rendering nothing at all (the ADR-0093 shape).
        if (surface.markersOnly !== true) {
          expect(
            targets.length,
            `no controls swept on ${surface.name} at ${viewport.width}`,
          ).toBeGreaterThan(surface.atLeast);
          // A row of invisible targets would pass every visible-filtered check below vacuously.
          expect(
            targets.some((t) => t.visible),
            `${surface.name}: nothing swept is actually painted at ${viewport.width}`,
          ).toBe(true);
        }

        if (surface.contained)
          await assertRowTriggersContained(surface.name, surface.root, viewport.width);

        const belowHouse = targets.filter(
          (t) => t.visible && (t.w < HOUSE_TARGET || t.h < HOUSE_TARGET),
        );
        expect(
          belowHouse,
          `${surface.name}: below the ${HOUSE_TARGET}×${HOUSE_TARGET} house rule under a coarse pointer at ${viewport.width}: ${JSON.stringify(belowHouse)}`,
        ).toEqual([]);

        const invisible = targets.filter((t) => !t.visible);
        expect(
          invisible,
          `${surface.name}: painted at zero size at ${viewport.width}: ${JSON.stringify(invisible)}`,
        ).toEqual([]);

        const unreachable = targets.filter((t) => t.visible && !t.reachable);
        expect(
          unreachable,
          `${surface.name}: a pointer cannot reach these at ${viewport.width}: ${JSON.stringify(unreachable)}`,
        ).toEqual([]);

        if (surface.view === 'gantt') await assertGanttExemptionsPresent(viewport.width);
        if (surface.activities) assertRowSelectSwept(targets, viewport.width);
      }
    }
  });

  /**
   * **Every row-menu trigger lies inside its own row** (border box, ±0.5 px). Scoped to
   * `[aria-haspopup="menu"]` inside a `treeitem` or a table row, and the row is the nearest one, so a
   * trigger cannot satisfy it by sitting inside some other, taller row. A positive count is
   * required: a root with no such trigger would pass vacuously (ADR-0110 D5). Only rows that are
   * painted in their scroller are asked — a row below the fold is not on screen to overflow.
   */
  async function assertRowTriggersContained(
    name: string,
    root: string,
    width: number,
  ): Promise<void> {
    const reading = await page.evaluate((rootSelector) => {
      const surface = document.querySelector(rootSelector);
      if (!surface) throw new Error(`command-surface: no surface matched ${rootSelector}`);
      let checked = 0;
      const outside: string[] = [];
      for (const trigger of surface.querySelectorAll('[aria-haspopup="menu"]')) {
        const row = trigger.closest('[role="treeitem"], tr');
        if (!row || trigger.getClientRects().length === 0) continue;
        const t = trigger.getBoundingClientRect();
        const r = row.getBoundingClientRect();
        let clipped = false;
        for (let a = row.parentElement; a && !clipped; a = a.parentElement) {
          if (!/auto|scroll/.test(getComputedStyle(a).overflowY)) continue;
          const ar = a.getBoundingClientRect();
          clipped = r.top + r.height / 2 < ar.top || r.top + r.height / 2 > ar.bottom;
        }
        if (clipped) continue;
        checked += 1;
        const e = 0.5;
        if (
          t.top < r.top - e ||
          t.bottom > r.bottom + e ||
          t.left < r.left - e ||
          t.right > r.right + e
        )
          outside.push(
            `${trigger.getAttribute('aria-label') ?? '(unnamed)'}: trigger ${Math.round(t.width)}×${Math.round(t.height)} in row ${Math.round(r.width)}×${Math.round(r.height)}`,
          );
      }
      return { checked, outside };
    }, root);
    expect(reading.checked, `${name}: no row-menu trigger was checked at ${width}`).toBeGreaterThan(
      0,
    );
    expect(reading.outside, `${name}: a row-menu trigger overflows its row at ${width}`).toEqual(
      [],
    );
  }

  /**
   * **The floor's share of the activities table, SIZE ONLY.** At 1024 × 600 the panel sits at
   * y 497..625 on a 600 px viewport, so no row is hit-testable and the reachability half of the
   * sweep cannot run (`m0-measurement.md` §2). The `⋯` and the select labels are still laid out,
   * so their boxes are read and held to 44; that the row grows to fit (57 → 61) is the layout's
   * doing and is not asserted.
   */
  async function assertActivitiesRowMenuSizeOnly(viewport: {
    width: number;
    height: number;
  }): Promise<void> {
    await showView('tsld');
    await showActivities(page);
    const sizes = await page
      .locator('table [aria-haspopup="menu"], table [data-row-select]')
      .evaluateAll((els) =>
        els.map((el) => {
          const r = el.getBoundingClientRect();
          return { w: r.width, h: r.height };
        }),
      );
    expect(
      sizes.length,
      `no activities row menu is laid out at ${viewport.width} × ${viewport.height}`,
    ).toBeGreaterThan(0);
    expect(
      sizes.filter((t) => t.w < HOUSE_TARGET || t.h < HOUSE_TARGET),
      `activities table: row menu or select label below ${HOUSE_TARGET} at ${viewport.width} × ${viewport.height} (size only)`,
    ).toEqual([]);
    // At the floor an expanded panel hides the Gantt ("Gantt hidden. Collapse to return."), and the
    // next surface in the loop needs it.
    await page.getByRole('button', { name: 'Collapse activities panel' }).click();
    await expect(page.getByRole('button', { name: 'Expand activities panel' })).toBeVisible();
  }

  /**
   * **The select labels are in the swept set, so the sweep can fail on them (ADR-0110 D5).** The
   * header's select-all and one label per selectable row: a sweep that stopped matching
   * `[data-row-select]` would still be green over the row menus alone, and that is the quiet way
   * for the 24 px exception this retired to come back.
   */
  function assertRowSelectSwept(targets: readonly Target[], width: number): void {
    const labels = targets.filter((t) => t.tag === 'label');
    expect(
      labels.length,
      `the activities sweep saw ${labels.length} select labels at ${width}: the header's and a row's at least`,
    ).toBeGreaterThanOrEqual(2);
  }

  /**
   * **Every divider's grab strip is a finger wide, and a wider strip steals no neighbour's centre**
   * (`docs/TECH_DEBT.md` #476, ADR-0188 D3). The sweep above measures controls; a divider's target is
   * the `[data-resizer-hit]` child of a 1 px separator, which it never saw.
   *
   * Four things are asked of each separator on screen, at the Surface and at the floor:
   * - **wide**: the strip is at least 44 across its axis, unless the separator names itself
   *   `data-coarse-exempt="divider"` (and then it is counted, not measured);
   * - **live**: `elementFromPoint` a quarter and three quarters of the way across the strip, midway
   *   along the line, lands on the separator (where another divider's strip crosses the midpoint, a
   *   quarter or three quarters along instead: at a crossing one of the two has to win, and where the
   *   Gantt's grid divider meets the activities panel's depends on the grid's width). This is what fails without the stage-stacking `z-10`,
   *   under which the Explorer's right half was dead (M0 §2);
   * - **no theft**: every control whose box meets the strip is still hit at its own centre;
   * - **the exception is exercised**: the Gantt grid divider is the one `divider` exemption, and the
   *   inventory is read in the Gantt view, so a marker nobody carries could not read as cover.
   *
   * The activities panel's divider exists only where the panel is not swapped for the body (ADR-0180),
   * so it is asserted at 1646 and its absence is not read as a failure at the floor.
   */
  test("every divider is a finger wide, live across its strip, and takes no neighbour's centre", async () => {
    test.setTimeout(180_000);
    interface DividerReading {
      name: string;
      exempt: boolean;
      across: number | null;
      live: boolean[];
      stolen: string[];
    }
    const readDividers = (): Promise<DividerReading[]> =>
      page.evaluate(() => {
        const out: DividerReading[] = [];
        for (const sep of document.querySelectorAll<HTMLElement>('[role="separator"]')) {
          if (sep.getClientRects().length === 0) continue;
          const vertical = sep.getAttribute('aria-orientation') === 'vertical';
          const exempt = sep.getAttribute('data-coarse-exempt') === 'divider';
          const hit = sep.querySelector<HTMLElement>('[data-resizer-hit]');
          const box = hit?.getBoundingClientRect() ?? null;
          const live: boolean[] = [];
          const stolen: string[] = [];
          if (box && !exempt) {
            const others = [...document.querySelectorAll('[role="separator"] [data-resizer-hit]')]
              .filter((other) => other !== hit && other.getClientRects().length > 0)
              .map((other) => other.getBoundingClientRect());
            const pointAt = (along: number): { x: number; y: number } =>
              vertical
                ? { x: box.left + box.width / 2, y: box.top + box.height * along }
                : { x: box.left + box.width * along, y: box.top + box.height / 2 };
            const along =
              [0.5, 0.25, 0.75].find((candidate) => {
                const { x, y } = pointAt(candidate);
                return !others.some(
                  (o) => x >= o.left && x <= o.right && y >= o.top - 25 && y <= o.bottom + 25,
                );
              }) ?? 0.5;
            for (const f of [0.25, 0.75]) {
              const x = vertical ? box.left + box.width * f : pointAt(along).x;
              const y = vertical ? pointAt(along).y : box.top + box.height * f;
              const at = document.elementFromPoint(x, y);
              live.push(at !== null && sep.contains(at));
            }
            for (const el of document.querySelectorAll<HTMLElement>(
              'button,a,input,textarea,select,[role="button"],[role="tab"]',
            )) {
              if (sep.contains(el) || el.getClientRects().length === 0) continue;
              const r = el.getBoundingClientRect();
              if (r.right <= box.left || r.left >= box.right) continue;
              if (r.bottom <= box.top || r.top >= box.bottom) continue;
              if (r.width === 0 || r.height === 0) continue;
              const cx = r.left + r.width / 2;
              const cy = r.top + r.height / 2;
              if (cx < 0 || cy < 0 || cx > innerWidth || cy > innerHeight) continue;
              const at = document.elementFromPoint(cx, cy);
              if (at !== null && !(at === el || el.contains(at) || at.contains(el))) {
                stolen.push(
                  el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 24),
                );
              }
            }
          }
          out.push({
            name: sep.getAttribute('aria-label') ?? '(unnamed)',
            exempt,
            across: box ? Math.round(vertical ? box.width : box.height) : null,
            live,
            stolen,
          });
        }
        return out;
      });

    for (const viewport of COARSE_WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      await showView('tsld');
      if (viewport.height >= 700) await showActivities(page);
      // The notes dock: a right dock, resizable where the row has the room.
      const notes = page.locator('[data-toolbar-item="comments"]').first();
      if ((await page.getByRole('button', { name: 'Close plan notes' }).count()) === 0) {
        await notes.click();
      }
      await page.getByRole('separator', { name: 'Resize notes panel' }).waitFor();
      const diagram = await readDividers();
      const names = diagram.map((d) => d.name);
      expect(names, `the diagram's dividers at ${viewport.width}`).toEqual(
        expect.arrayContaining(['Resize Project Explorer', 'Resize notes panel']),
      );
      if (viewport.height >= 700) expect(names).toContain('Resize activities panel');

      await page.getByRole('button', { name: 'Close plan notes' }).click();
      await showView('gantt');
      const gantt = await readDividers();
      const grid = gantt.find((d) => d.name === 'Grid width');
      expect(grid, `the Gantt grid divider at ${viewport.width}`).toBeDefined();
      expect(grid?.exempt, 'the Gantt grid divider is the named exception').toBe(true);
      expect(
        [...diagram, ...gantt].filter((d) => d.exempt).map((d) => d.name),
        `the exempt dividers at ${viewport.width}`,
      ).toEqual(['Grid width']);

      for (const d of [...diagram, ...gantt].filter((r) => !r.exempt)) {
        expect(
          d.across,
          `${d.name}: strip across its axis at ${viewport.width}`,
        ).toBeGreaterThanOrEqual(HOUSE_TARGET);
        expect(
          d.live,
          `${d.name}: the strip is live across its width at ${viewport.width}`,
        ).toEqual([true, true]);
        expect(
          d.stolen,
          `${d.name}: the strip covers a control's centre at ${viewport.width}`,
        ).toEqual([]);
      }
    }
  });

  /**
   * **A coarse 1024 × 600 cell keeps its line bound, and the roomy labels follow the same width
   * rule** (toolbar-redesign M1). The owner accepted four deck lines on touch at exactly 1024
   * (OD-2: 44 px targets stay, ADR-0183), so the bound here is the reading M0 took and not the fine
   * pointer's: `{ max: 4 }`. It is asserted next to a pinned positive — a deck that rendered nothing
   * is one line tall and passes any bound — and next to the label rule, because a touch cell is
   * where the deck is tightest and where a label that should have gone icon-only would show.
   *
   * Two lines on touch is **not** asserted anywhere in M1: M0 measured DO 143.7 px over at this
   * cell whatever is compacted, so that is a later milestone's claim, if ever.
   */
  test('a coarse 1024 cell stays within four deck lines, Apply levelled dates… and Baseline are icon-only, and Comments never paints a word', async () => {
    test.setTimeout(120_000);
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(
      pointer,
      'this context is not a coarse pointer — the cell would measure the wrong thing',
    ).toBe('coarse');
    for (const viewport of COARSE_WIDTHS) {
      await page.setViewportSize(viewport);
      await showView('tsld');
      await page.waitForTimeout(500);
      const reading = await page.evaluate(() => {
        const deck = document.querySelector('[role="toolbar"][aria-label="Plan commands"]');
        if (!deck) throw new Error('the deck was not found — nothing to assert about');
        const tops = [...deck.querySelectorAll('[data-toolbar-item]')]
          .map((el) => el.getBoundingClientRect().top)
          .sort((a, b) => a - b);
        let lines = 0;
        let last = Number.NEGATIVE_INFINITY;
        for (const t of tops) {
          if (t - last > 4) lines += 1;
          last = t;
        }
        const labelOf = (id: string, text: string): number | null => {
          const control = deck.querySelector(`[data-toolbar-item="${id}"]`);
          const span = control
            ? [...control.querySelectorAll('span')].find((s) => s.textContent?.trim() === text)
            : undefined;
          return span ? span.getBoundingClientRect().width : null;
        };
        return {
          applyLabelWidth: labelOf('apply-levelling', 'Apply levelled dates…'),
          baselineLabelWidth: labelOf('baseline-overlay', 'Baseline'),
          lines,
          controls: tops.length,
          deckWidth: deck.getBoundingClientRect().width,
          commentsLabelWidth: labelOf('comments', 'Comments'),
        };
      });
      const at = String(viewport.width);
      // Owner decision 2026-10-09: Apply levelled dates… is `'roomy-fine'` — the word never shows
      // under a touch pointer, so touch keeps its row at 1280. In the tree (the name), 1 px to the eye.
      expect(
        reading.applyLabelWidth,
        `Apply levelled dates… has no label in the tree at ${at}`,
      ).not.toBeNull();
      expect(
        reading.applyLabelWidth!,
        `Apply levelled dates… shows its word under touch at ${at}`,
      ).toBeLessThanOrEqual(2);
      // Baseline overlay is `'roomy-fine'` as well (owner decision 2026-10-12, M0 §5): with the word on,
      // touch LOOK wraps at 1280, 1440 and 2160 with a conflict showing, so the word is a mouse's.
      expect(
        reading.baselineLabelWidth,
        `Baseline has no label in the tree at ${at}`,
      ).not.toBeNull();
      expect(
        reading.baselineLabelWidth!,
        `Baseline shows its word under touch at ${at}`,
      ).toBeLessThanOrEqual(2);
      expect(reading.controls, `no controls in the deck at ${at}`).toBeGreaterThan(15);
      expect(
        reading.lines,
        `the coarse deck sits on ${String(reading.lines)} lines at ${at}`,
      ).toBeLessThanOrEqual(viewport.width >= 1646 ? 2 : 4);
      // Comments is icon-only at every width (`'never'`, M6): no painted label in the tree at all, at
      // either side of 79 rem. Its name is the `aria-label`, asserted by the fine-pointer case above.
      expect(reading.commentsLabelWidth, `Comments paints a label under touch at ${at}`).toBeNull();
    }
  });

  /** **View ▾ at the floor under a finger too** — 44 px rows cost it height, and SC-13 holds on both. */
  test('View ▾ is at most 420 px at the floor with no inner scroll, under a coarse pointer', async () => {
    test.setTimeout(120_000);
    await showView('tsld');
    await assertViewPanelFitsTheFloor(page);
  });

  /**
   * **The list pages' `⋯`** (`RowActionsMenu`; Clients is the one swept). The loop above
   * runs on the plan page only, so this leaves it, sweeps the Clients table at both coarse widths
   * and returns to the plan URL it saved — a later test in this serial group needs the plan.
   */
  test('the Clients list row menu clears 44 × 44 under a coarse pointer', async () => {
    test.setTimeout(120_000);
    const planUrl = page.url();
    for (const viewport of COARSE_WIDTHS) {
      await page.setViewportSize(viewport);
      await page.goto(`/orgs/${orgSlugForSweep}/clients`);
      await expect(page.locator('main table')).toBeVisible();
      // The table paints before its rows' menus do: sweeping on the table alone found "no controls"
      // on a slow run. Wait for the first row menu, which is what this test measures.
      await expect(page.locator('main table [aria-haspopup="menu"]').first()).toBeVisible();
      const targets = await sweep(page, 'main table', undefined, false, '[aria-haspopup="menu"]');
      expect(
        targets.length,
        `no row menu swept in the Clients list at ${viewport.width}`,
      ).toBeGreaterThan(0);
      expect(
        targets.some((t) => t.visible),
        `no Clients row menu is painted at ${viewport.width}: the checks below would pass vacuously`,
      ).toBe(true);
      const belowHouse = targets.filter(
        (t) => t.visible && (t.w < HOUSE_TARGET || t.h < HOUSE_TARGET),
      );
      expect(
        belowHouse,
        `Clients list: below the ${HOUSE_TARGET}×${HOUSE_TARGET} house rule under a coarse pointer at ${viewport.width}: ${JSON.stringify(belowHouse)}`,
      ).toEqual([]);
      const unreachable = targets.filter((t) => t.visible && !t.reachable);
      expect(
        unreachable,
        `Clients list: a pointer cannot reach these at ${viewport.width}: ${JSON.stringify(unreachable)}`,
      ).toEqual([]);
    }
    await page.goto(planUrl);
    await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
    // A fresh navigation re-acquires the plan lock from scratch; do not leave a later test in the
    // serial group depending on the pen `beforeAll` took.
    await holdThePen(page);
  });

  /**
   * **Every part of a plan page sits inside a landmark** (`docs/TECH_DEBT.md` #493). The `rows`
   * chrome slot holds the command band and sat in a plain `div` outside `<main>`, so landmark
   * navigation skipped it and axe's best-practice `region` rule flagged it. `region` ships off, so it
   * is named here — a clean report cannot mean the rule was never run — and the band must be the one
   * named region, so a rename or a second landmark of the same name is caught too.
   */
  test('the command band is a named landmark and axe region is clean on a plan', async () => {
    await page.setViewportSize({ width: 1646, height: 1097 });
    await showView('tsld');
    const results = await new AxeBuilder({ page })
      .options({ rules: { region: { enabled: true } } })
      .analyze();
    expect(
      results.violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target) })),
    ).toEqual([]);
    expect(
      results.passes.some((r) => r.id === 'region'),
      'region was not run',
    ).toBe(true);
    const band = page.getByRole('region', { name: 'Plan command band' });
    await expect(band).toHaveCount(1);
    await expect(band.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
  });

  /**
   * **An upright 11-inch tablet is below the floor, so it is asked the reflow question and no
   * more** (ADR-0179): the document does not scroll sideways, and axe is clean with `target-size`
   * on — which it ships disabled and tags `wcag22aa`, so it is opted in by rule and by tag. The
   * 44 px house rule and pointer-reachability are designed-range obligations and are not asserted.
   */
  test('an upright tablet reflows: no sideways document scroll, axe clean', async () => {
    await page.setViewportSize(UPRIGHT_TABLET);
    await showView('tsld');
    await page.waitForTimeout(500);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(
      overflow,
      `the document overflows ${String(UPRIGHT_TABLET.width)} px`,
    ).toBeLessThanOrEqual(0);
    expect(
      (
        await new AxeBuilder({ page })
          .options({
            runOnly: {
              type: 'tag',
              values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22a', 'wcag22aa'],
            },
            rules: { 'target-size': { enabled: true } },
          })
          .analyze()
      ).violations,
    ).toEqual([]);
  });

  test('the Project Explorer is usable at the floor', async () => {
    await assertExplorerUsableAtFloor(page);
  });

  /**
   * **A long name still truncates beside the always-visible 44 px `⋯`, at the Explorer's 200 px
   * minimum** (dense-row-touch-targets M2; `m0-measurement.md` §4 measured the name box at 85 px
   * there). On a coarse pointer the `⋯` is never hidden and takes 16 px more than it did, so the
   * name has less room: this holds that it gives way (an ellipsis) rather than running under the
   * button, and that the button stays inside its row. The plan row is the deepest, so it has the
   * least room of the three.
   */
  test('a long name truncates beside the 44 px ⋯ at the minimum Explorer width', async () => {
    const KEY = 'schedulepoint-explorer';
    await page.setViewportSize({ width: 1646, height: 1097 });
    await page.evaluate((key) => localStorage.setItem(key, JSON.stringify({ size: 200 })), KEY);
    await page.reload();
    await holdThePen(page);
    const row = page.getByRole('tree').getByRole('treeitem', { name: /Riverside Quarter/ });
    await expect(row).toBeVisible();
    const reading = await row.evaluate((el) => {
      // The name's clipping box is the parent of the innermost text span; found by its text so a class rename
      // cannot turn this into a selector failure that reads as the defect.
      const text = [...el.querySelectorAll('span')].find(
        (span) => span.childElementCount === 0 && span.textContent?.startsWith('Riverside Quarter'),
      );
      const name = text?.parentElement;
      const more = el.querySelector('[aria-haspopup="menu"]');
      if (!name || !more) throw new Error('the plan row has no name span or no ⋯ button');
      const n = name.getBoundingClientRect();
      const m = more.getBoundingClientRect();
      const r = el.getBoundingClientRect();
      return {
        truncated: name.scrollWidth > name.clientWidth,
        // Clipped on ONE line, not wrapped: a name that wraps would also overflow a narrow box.
        singleLine: n.height < 24,
        nameClearsButton: n.right <= m.left + 0.5,
        buttonInRow: m.left >= r.left - 0.5 && m.right <= r.right + 0.5,
        panelWidth: Math.round(r.width),
        button: `${Math.round(m.width)}×${Math.round(m.height)}`,
      };
    });
    expect(reading, 'the plan row at a 200 px Explorer').toMatchObject({
      truncated: true,
      singleLine: true,
      nameClearsButton: true,
      buttonInRow: true,
      button: '44×44',
    });
    await page.evaluate((key) => localStorage.removeItem(key), KEY);
    await page.reload();
    await holdThePen(page);
  });
  /**
   * **The collapsed spine holds its controls at 44 and holds the stage to the spine's growth**
   * (dense-row-touch-targets M3). Folding the Explorer gains the stage the column's width less the
   * spine's, so the 19 px a coarse spine costs over the old 34 is the stage's whole loss: the
   * expanded and collapsed readings are taken in the same state and must differ by exactly
   * `expanded column − spine`. The overflow check is the same one the fine path is held to.
   */
  test('the collapsed spine clears 44 × 44 inside its own box and costs the stage only its width', async () => {
    test.setTimeout(120_000);
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(pointer, 'this context did not report a coarse pointer').toBe('coarse');
    await showView('tsld');
    for (const viewport of COARSE_WIDTHS) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const { expanded, collapsed, panel, outside } = await foldToSpine(page);
      const at = `at ${viewport.width}`;
      expect(collapsed.column, `the coarse spine's column ${at}`).toBe(SPINE_COARSE_WIDTH);
      expect(panel.scrollWidth, `the spine overflows its box ${at}`).toBeLessThanOrEqual(
        panel.clientWidth,
      );
      expect(outside, `a spine control lies outside the spine ${at}`).toEqual([]);
      expect(collapsed.stage - expanded.stage, `the stage's gain from folding ${at}`).toBe(
        expanded.column - collapsed.column,
      );
      // Polled, not read once: the canvas follows the column a frame or more later. The gain asked
      // for is unchanged; only the wait for it to arrive is new.
      await expect
        .poll(() => readColumn(page).then((r) => r.canvas - expanded.canvas), {
          message: `the canvas's gain from folding ${at}`,
        })
        .toBe(expanded.column - collapsed.column);
      const targets = await sweep(page, '[data-panel-border]');
      expect(
        targets.length,
        `the spine sweeps its button and seven links ${at}`,
      ).toBeGreaterThanOrEqual(8);
      const belowHouse = targets.filter(
        (t) => t.visible && (t.w < HOUSE_TARGET || t.h < HOUSE_TARGET),
      );
      expect(
        belowHouse,
        `the spine: below the house rule ${at}: ${JSON.stringify(belowHouse)}`,
      ).toEqual([]);
      const unreachable = targets.filter((t) => !t.visible || !t.reachable);
      expect(unreachable, `the spine: not reachable ${at}: ${JSON.stringify(unreachable)}`).toEqual(
        [],
      );
      await page.getByRole('button', { name: 'Show Project Explorer' }).click();
      await expect(page.getByRole('button', { name: 'Hide Project Explorer' })).toBeVisible();
    }
  });

  /**
   * **The same tracks under a finger: every member 44 px tall, every edge and join intact**
   * (toolbar-grid M2, SC-7; ADR-0118, ADR-0183). The 1 px join between Undo, Redo and Recent edits is
   * the one place the gap between two touch targets shrank (it was 4 px), and `device-checklist.md`
   * carries the on-device half. This is the part a browser can answer: no member is smaller for being
   * in a track, and a point inside each member's own edge lands on it.
   */
  test('a choice of one is a track with one raised member, and every member clears 44 px', async () => {
    test.setTimeout(180_000);
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(pointer, 'this context is not a coarse pointer — it would measure the wrong thing').toBe(
      'coarse',
    );
    await showView('tsld');
    await page.setViewportSize({ width: 1912, height: 1080 });
    await page.waitForTimeout(450);
    await holdThePen(page);
    await expect(
      page
        .getByRole('toolbar', { name: 'Plan commands' })
        .locator('[data-toolbar-item="colour-by-criticality"]'),
    ).toBeVisible();
    const read = await expectTracks(page, 'coarse 1912', HOUSE_TARGET);
    expect(read.switches, 'Colour and Plan view').toBeGreaterThanOrEqual(2);
    expect(read.joined, 'Undo / Redo / Recent edits').toBeGreaterThanOrEqual(1);
  });

  // Last in the describe: its conflict state mutates the shared plan.
  test('no group paints a box, and no divider starts or ends a line, in every state, at every cell (touch)', async () => {
    test.setTimeout(600_000);
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(pointer, 'this context is not a coarse pointer — it would measure the wrong thing').toBe(
      'coarse',
    );
    await showView('tsld');
    await assertDividersInEveryState(page, orgSlugForSweep);
  });
});

test.describe('The collapsed spine, under a mouse', () => {
  let page: Page;
  let context: BrowserContext;

  test.beforeAll(async ({ browser }) => {
    context = await browser.newContext({ viewport: { width: 1912, height: 948 } });
    await acknowledgeViewportNotice(context);
    await chooseActualSize(context);
    page = await context.newPage();
    await onboard(page, Date.now() + 11);
    await createHierarchy(page);
    await newPlan(page, 'Riverside Quarter — Mouse');
    await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
  });

  test.afterAll(async () => {
    await context.close();
  });

  /**
   * **A mouse's spine holds its links, and the stage changes only by that fix**
   * (dense-row-touch-targets M3, `m0-measurement.md` P4). The 34 px spine overflowed (`scrollWidth`
   * 39 against `clientWidth` 33); it is 45 now, the width its 36 px links need. That is the epic's
   * one mouse-visible change and a defect fix, so the stage's gain from folding is still exactly
   * the column less the spine, and the controls keep their fine size (36), which proves the touch
   * rule did not leak onto a mouse.
   */
  test('the collapsed spine holds its links and costs the stage only its width', async () => {
    test.setTimeout(120_000);
    const pointer = await page.evaluate(() =>
      window.matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine',
    );
    expect(pointer, 'this context reported a coarse pointer').toBe('fine');
    for (const viewport of [
      { width: 1912, height: 948 },
      { width: 1024, height: 600 },
    ]) {
      await page.setViewportSize(viewport);
      await page.waitForTimeout(500);
      const { expanded, collapsed, panel, outside } = await foldToSpine(page);
      const at = `at ${viewport.width}`;
      expect(collapsed.column, `the fine spine's column ${at}`).toBe(SPINE_FINE_WIDTH);
      expect(panel.scrollWidth, `the spine overflows its box ${at}`).toBeLessThanOrEqual(
        panel.clientWidth,
      );
      expect(outside, `a spine control lies outside the spine ${at}`).toEqual([]);
      expect(collapsed.stage - expanded.stage, `the stage's gain from folding ${at}`).toBe(
        expanded.column - collapsed.column,
      );
      // Polled, not read once: the canvas follows the column a frame or more later. The gain asked
      // for is unchanged; only the wait for it to arrive is new.
      await expect
        .poll(() => readColumn(page).then((r) => r.canvas - expanded.canvas), {
          message: `the canvas's gain from folding ${at}`,
        })
        .toBe(expanded.column - collapsed.column);
      const links = await page
        .locator('[data-panel-border] nav[aria-label="Organisation"] a')
        .evaluateAll((els) =>
          els.map(
            (el) =>
              `${Math.round(el.getBoundingClientRect().width)}x${Math.round(el.getBoundingClientRect().height)}`,
          ),
        );
      expect(links, `a mouse's spine links keep their 36 px size ${at}`).toEqual(
        Array(7).fill('36x36'),
      );
      await page.getByRole('button', { name: 'Show Project Explorer' }).click();
      await expect(page.getByRole('button', { name: 'Hide Project Explorer' })).toBeVisible();
    }
  });
});

/**
 * **The deck's dividers and clip hold at a fractional device scale** (toolbar-grid M1, SC-3).
 *
 * Every other sweep here runs at a device scale of 1, where a CSS pixel is a device pixel and a
 * divider that sits exactly on the clip edge cannot leak. The owner's Surface is 1.5 and 175 %
 * scaling is 1.75, where an edge lands between device pixels and a zero margin shaves or paints.
 * `deck-dividers.ts` asks for a real distance past the clip edge (not an exact `<=`) and this runs
 * it at both scales, on both pointers, with Add armed (DO wraps at 1280).
 *
 * **The below-`lg` seam is here too**, because it is the one deck mark that is a border on the row
 * itself rather than a pseudo-element, and a row's clip is the thing most likely to be mistaken for
 * what removes it. `lg` is 64 rem, so the seam exists only under 1024 — the floor itself has none —
 * and 1000 is where it can be read.
 */
const SCALE_CELLS = [
  { width: 1024, height: 600 },
  { width: 1280, height: 800 },
  { width: 1646, height: 1097 },
];

/** Resolves once the viewport is the requested width and the layout has had two frames to follow. */
async function settleAt(page: Page, size: { width: number; height: number }): Promise<void> {
  await page.setViewportSize(size);
  await expect.poll(() => page.evaluate(() => window.innerWidth)).toBe(size.width);
  await page.evaluate(
    () =>
      new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
  );
}

test.describe('The plan command surface, at a fractional device scale', () => {
  let seed: Awaited<ReturnType<BrowserContext['storageState']>>;
  let planUrl = '';

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(180_000);
    const context = await browser.newContext({ viewport: { width: 1646, height: 1097 } });
    await acknowledgeViewportNotice(context);
    await chooseActualSize(context);
    const seeded = await context.newPage();
    const orgSlug = await onboard(seeded, Date.now() + 41);
    await createHierarchy(seeded);
    await newPlan(seeded, 'Riverside Quarter — Device scale');
    await holdThePen(seeded);
    await seedActivities(seeded, orgSlug, [
      { name: 'Site setup', laneIndex: 0, durationDays: 12 },
      { name: 'Excavate to formation', laneIndex: 1, durationDays: 18 },
    ]);
    await recalculate(seeded, orgSlug);
    planUrl = seeded.url();
    seed = await context.storageState();
    await context.close();
  });

  /**
   * Runs `body` on the plan in a fresh context and ALWAYS closes it, releasing the pen first.
   *
   * **Closing in a `finally` is the point.** Each test used to close its own context as its last
   * line, so a failure or a timeout leaked the context with its page, its live session and its
   * heartbeat, still holding the pen. The next test then opened a plan whose lease was already
   * this user's, which draws `Stop editing` rather than `Start editing` (see `holdThePen`).
   * Releasing explicitly starts the next context from a free pen instead of racing the
   * best-effort keepalive release a closing page fires.
   */
  async function withPlan(
    browser: Browser,
    options: { deviceScaleFactor: number; hasTouch: boolean },
    body: (page: Page) => Promise<void>,
  ): Promise<void> {
    const context = await browser.newContext({
      storageState: seed,
      viewport: { width: 1646, height: 1097 },
      ...options,
    });
    try {
      await acknowledgeViewportNotice(context);
      await chooseActualSize(context);
      const page = await context.newPage();
      await page.goto(planUrl);
      await holdThePen(page);
      await expect(page.getByRole('toolbar', { name: 'Plan commands' })).toBeVisible();
      expect(await page.evaluate(() => window.devicePixelRatio)).toBe(options.deviceScaleFactor);
      try {
        await body(page);
      } finally {
        // Teardown must not mask the test's own failure, so a page that cannot release still closes.
        const stop = page.getByRole('button', { name: 'Stop editing' });
        if (await stop.isVisible().catch(() => false)) {
          await stop.click({ timeout: 5_000 }).catch(() => undefined);
          await page
            .getByRole('button', { name: 'Start editing' })
            .first()
            .waitFor({ timeout: 5_000 })
            .catch(() => undefined);
        }
      }
    } finally {
      await context.close();
    }
  }

  for (const options of [
    { deviceScaleFactor: 1.5, hasTouch: false },
    { deviceScaleFactor: 1.75, hasTouch: false },
    { deviceScaleFactor: 1.5, hasTouch: true },
  ]) {
    const pointer = options.hasTouch ? 'a finger' : 'a mouse';
    test(`no divider leaks past the clip, ${pointer} at ${options.deviceScaleFactor}x`, async ({
      browser,
    }) => {
      test.setTimeout(240_000);
      await withPlan(browser, options, async (page) => {
        let painted = 0;
        let headroom = Number.POSITIVE_INFINITY;
        const read = async (cell: (typeof SCALE_CELLS)[number], armed: boolean): Promise<void> => {
          await settleAt(page, cell);
          const reading = await expectDividersOnlyBetweenGroups(
            page,
            `${pointer} at ${options.deviceScaleFactor}x, ${cell.width}${armed ? ', Add armed' : ''}`,
          );
          painted += reading.painted;
          headroom = Math.min(headroom, reading.minClipHeadroom);
        };
        for (const cell of SCALE_CELLS) await read(cell, false);

        // DO wraps at 1280 with Add armed, which is where a trailing group opens a line of its own.
        await settleAt(page, SCALE_CELLS[1]!);
        await page.locator('[data-toolbar-item="add-activity"]').first().click();
        await expect(page.locator('[data-toolbar-item="add-activity"]').first()).toHaveText(
          /^Adding/,
        );
        await read(SCALE_CELLS[1]!, true);

        expect(
          painted,
          'no divider was painted anywhere — the sweep asked about nothing',
        ).toBeGreaterThan(0);
        // The clipped dividers that were read must lie clear of the clip edge by about a pixel.
        expect(
          headroom,
          'the closest clipped divider to the clip edge, in CSS px',
        ).toBeGreaterThanOrEqual(0.9);
      });
    });
  }

  test('the second-row seam below lg is painted, not clipped by its own row', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    await withPlan(browser, { deviceScaleFactor: 1, hasTouch: false }, async (page) => {
      await settleAt(page, { width: 1000, height: 600 });
      const second = page.locator('[data-deck-row]').nth(1);
      const seam = await second.evaluate((el) => {
        const cs = getComputedStyle(el);
        const box = el.getBoundingClientRect();
        return {
          width: parseFloat(cs.borderLeftWidth),
          style: cs.borderLeftStyle,
          x: box.left,
          y: box.top,
          height: box.height,
        };
      });
      expect(seam.style, 'the second row has no left border below lg').toBe('solid');
      expect(seam.width).toBeGreaterThan(0);
      const clip = { x: seam.x - 1, y: seam.y + 2, width: seam.width + 2, height: seam.height - 4 };
      const painted = await page.screenshot({ clip });
      // Hiding the border is the only thing that can change a strip this narrow and this inside the row.
      await second.evaluate((el) => (el.style.borderLeftColor = 'transparent'));
      const hidden = await page.screenshot({ clip });
      expect(painted.equals(hidden), 'the seam is not painted: its own row clips it').toBe(false);
    });
  });
});
