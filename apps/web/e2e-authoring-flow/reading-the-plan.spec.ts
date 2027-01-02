import { type Page } from '@playwright/test';

import { holdThePen } from '../e2e-support/pen';
import { expect, test } from '../e2e-support/test';

import {
  canvas,
  clearSelection,
  createHierarchy,
  diagramList,
  newPlan,
  onboard,
  recalculate,
  seedActivities,
} from './support';

/**
 * **Reading a plan that is taller than the window** (app review area 4): Fit squeezes every row on screen
 * and a click opens one, pointing at a bar names it, scrolling off the plan offers the way back, and the
 * diagram comes back as it was left. All of it is a picture or a pointer, so only a real canvas answers.
 */
const fit = (page: Page) => page.getByRole('button', { name: 'Fit to plan' }).last();
const note = (page: Page) => page.getByTestId('tsld-overview-note');

test('fits every row, names a bar, finds the way back and remembers the view', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const orgSlug = await onboard(page, Date.now());
  await createHierarchy(page);
  await newPlan(page, 'Tall');
  await holdThePen(page);
  await seedActivities(
    page,
    orgSlug,
    Array.from({ length: 16 }, (_, i) => ({ name: `Row ${String(i + 1)}`, laneIndex: i })),
  );
  await recalculate(page, orgSlug);
  await expect(diagramList(page).getByRole('option')).toHaveCount(16);
  await clearSelection(page);

  // Every row, then the dates alone.
  await fit(page).click();
  await expect(note(page)).toContainText('16 rows');
  await fit(page).click();
  await expect(note(page)).toBeHidden();

  // A row opened from the squeezed view.
  await fit(page).click();
  const whole = page.getByTestId('tsld-overview');
  const box = await whole.boundingBox();
  if (!box) throw new Error('no overview');
  await whole.click({ position: { x: 300, y: box.height - 30 } });
  await expect(note(page)).toBeHidden();

  // Pointing at a bar says its name. The first row is at the top again once it is fitted.
  await fit(page).click();
  await fit(page).click();
  await canvas(page).hover({ position: { x: 120, y: 62 } });
  await expect(page.getByTestId('tsld-bar-tip')).toContainText('Row 1');
  await expect(page.getByTestId('tsld-bar-tip')).toContainText('5 working days');

  // Past the end of the plan, and back.
  await page.getByRole('button', { name: 'Go to date' }).click();
  await page.locator('input[type="date"]').last().fill('2035-01-01');
  await page.keyboard.press('Enter');
  await page.keyboard.press('Escape');
  const back = page.getByRole('button', { name: 'Back to the plan' });
  await back.click();
  await expect(back).toBeHidden();

  // The colours are there after a reload, with nothing saved on the server.
  const view = page
    .getByRole('toolbar', { name: 'Plan commands' })
    .locator('[data-toolbar-item="view"]');
  await view.click();
  await page.getByRole('dialog', { name: 'View' }).getByLabel('WBS band').check();
  await page.keyboard.press('Escape');
  await page.reload();
  await view.click();
  await expect(page.getByRole('dialog', { name: 'View' }).getByLabel('WBS band')).toBeChecked();
});
