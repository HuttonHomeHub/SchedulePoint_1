import {
  createClient,
  createPlan,
  createProject,
  ganttGrid,
  ganttRow,
  onboard,
  seedActivities,
  showGantt,
} from '../e2e-gantt/support';
import { holdThePen } from '../e2e-support/pen';
import { expect, test } from '../e2e-support/test';
import { recalculate } from '../e2e-support/toolbar';

/**
 * **Working in the Gantt** (app review area 5), against the real app: zoom on a plan opened straight into it,
 * Add and Link making rows and links there, and a refused entry whose reason can be seen. Each of these was
 * a control that lit up and did nothing, which a component test cannot tell from one that works.
 */
test('zoom, Add, Link and a refused date all work in the Gantt itself', async ({ page }) => {
  test.setTimeout(240_000);
  const orgSlug = await onboard(page, Date.now());
  await createClient(page, 'Northgate');
  await createProject(page, 'Riverside');
  await createPlan(page, 'Programme');
  await holdThePen(page);
  await seedActivities(page, orgSlug, 3);
  await recalculate(page);
  await showGantt(page);

  await test.step('a plan opened straight into the Gantt zooms', async () => {
    await page.reload();
    await expect(ganttGrid(page)).toBeVisible();
    const width = (): Promise<number> =>
      ganttGrid(page).evaluate((grid) => Number.parseFloat((grid as HTMLElement).style.width));
    const fitted = await width();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect.poll(width).toBeGreaterThan(fitted);
    await page.getByRole('button', { name: 'Fit to plan' }).click();
  });

  await holdThePen(page);
  const pick = (name: string): Promise<void> =>
    ganttRow(page, name).click({ position: { x: 40, y: 12 } });

  await test.step('Add puts in a row, and Tab goes on to its duration', async () => {
    await pick('Seeded 1');
    await page.locator('[data-toolbar-item="add-activity"]').first().click();
    await expect(page.getByRole('textbox', { name: 'Activity, New activity' })).toBeFocused();
    await page.keyboard.type('Trial holes');
    await page.keyboard.press('Tab');
    await expect(page.getByRole('textbox', { name: 'Duration, Trial holes' })).toBeFocused();
    await page.keyboard.type('1w');
    await page.keyboard.press('Enter');
    await expect(ganttRow(page, 'Trial holes')).toBeVisible();
  });

  await test.step('Link joins the two rows pressed', async () => {
    await page.locator('[data-toolbar-item="link-tool"]').first().click();
    const note = page.getByTestId('gantt-link-note');
    await expect(note).toContainText('Click the activity that comes first.');
    await pick('Seeded 1');
    await expect(note).toContainText('“Seeded 1” comes first.');
    await pick('Trial holes');
    await expect(ganttRow(page, 'Trial holes')).toContainText('Follows Seeded 1.');
    await page.keyboard.press('Escape');
    await expect(note).toBeHidden();
  });

  await test.step('the reason a date is refused is on top of the rows below it', async () => {
    const column = await ganttGrid(page)
      .getByRole('columnheader', { name: 'Start', exact: true })
      .getAttribute('aria-colindex');
    await ganttRow(page, 'Seeded 0').locator(`[aria-colindex="${column!}"]`).dblclick();
    await page.getByRole('textbox', { name: /Start, Seeded 0/ }).fill('soon');
    await page.keyboard.press('Enter');
    const reason = ganttGrid(page).getByText(/Enter a date like/);
    await expect(reason).toBeVisible();
    const onTop = await reason.evaluate((el) => {
      const box = el.getBoundingClientRect();
      const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
      return hit !== null && el.contains(hit);
    });
    expect(onTop, 'the refusal is covered by the next row').toBe(true);
    await page.keyboard.press('Escape');
  });
});
