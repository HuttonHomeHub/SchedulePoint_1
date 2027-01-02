import { type Page } from '@playwright/test';

import { holdThePen } from '../e2e-support/pen';
import { expect, test } from '../e2e-support/test';

import {
  armLink,
  canvas,
  clearSelection,
  createHierarchy,
  dependencies,
  disarm,
  mapBars,
  newPlan,
  onboard,
  recalculate,
  requireBarPoint,
  seedActivities,
  selectedActivityId,
} from './support';

/**
 * **Working on the diagram with a mouse** (app review area 3): a link drawn by dragging from one bar to
 * another, changed on the card that clicking it opens, and a bar's actions on a right-click. Each of these
 * is a hit test on a painted canvas, so only a real one can say whether the pointer reached it.
 */

/**
 * The link's own pixels, found by the pointer it gives, since nothing in the page says where it runs. Swept
 * until it answers: the server holds the link before the diagram has read it back and drawn it.
 */
async function findLink(
  page: Page,
  from: { x: number; y: number },
): Promise<{ x: number; y: number }> {
  let found: { x: number; y: number } | null = null;
  await expect(async () => {
    const box = await canvas(page).boundingBox();
    if (!box) throw new Error('no canvas');
    // Just under the first bar's row, where the line has left it and not yet reached the next.
    for (const dy of [26, 32]) {
      for (let x = from.x; x < box.width; x += 6) {
        await page.mouse.move(box.x + x, box.y + from.y + dy);
        const cursor = await canvas(page).evaluate((el) => (el as HTMLElement).style.cursor);
        if (cursor === 'pointer') found = { x, y: from.y + dy };
        if (found !== null) return;
      }
    }
    throw new Error('no link under the pointer anywhere beside the first bar');
  }).toPass({ timeout: 20_000 });
  if (found === null) throw new Error('no link');
  return found;
}

test('a link is drawn by dragging, changed on its card and undone; a right-click opens the actions', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1920, height: 1080 });
  const orgSlug = await onboard(page, Date.now());
  await createHierarchy(page);
  await newPlan(page, 'By hand');
  await holdThePen(page);
  const [dig, pour] = await seedActivities(page, orgSlug, [
    { name: 'Dig', laneIndex: 0 },
    { name: 'Pour', laneIndex: 1 },
  ]);
  if (!dig || !pour) throw new Error('seeding returned fewer than two activities');
  await recalculate(page, orgSlug);
  await holdThePen(page);
  const map = await mapBars(page);
  const digAt = requireBarPoint(map, dig.id, 'Dig');
  const pourAt = requireBarPoint(map, pour.id, 'Pour');

  // Drag from bar to bar with Link on.
  await clearSelection(page);
  await armLink(page);
  await canvas(page).dragTo(canvas(page), { sourcePosition: digAt, targetPosition: pourAt });
  await expect.poll(async () => await dependencies(page, orgSlug)).toHaveLength(1);
  expect((await dependencies(page, orgSlug))[0]).toMatchObject({
    predecessorId: dig.id,
    successorId: pour.id,
  });
  await disarm(page);

  // Click it, and change its lag where it is.
  await canvas(page).click({ position: await findLink(page, digAt) });
  const card = page.getByRole('group', { name: 'Link from Dig to Pour' });
  await expect(card).toContainText('“Pour” can start once “Dig” finishes.');
  await card.getByLabel('Lag').fill('2d');
  await card.getByLabel('Lag').press('Enter');
  await expect(card).toContainText('“Pour” can start 2d after “Dig” finishes.');

  // Escape puts the keyboard back on the diagram, and undo takes the change back.
  await card.getByLabel('Lag').press('Escape');
  await expect(card).toBeHidden();
  await page.keyboard.press('ControlOrMeta+z');
  await expect(page.getByText(/Undid edit link/).first()).toBeVisible();

  // A right-click selects the bar and opens what can be done to it.
  await canvas(page).click({ position: digAt, button: 'right' });
  const menu = page.getByRole('menu', { name: 'Actions for Dig' });
  await expect(menu.getByRole('menuitem', { name: 'Delete' })).toBeVisible();
  expect(await selectedActivityId(page)).toBe(dig.id);
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
});
