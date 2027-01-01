import AxeBuilder from '@axe-core/playwright';

import { holdThePen } from '../e2e-support/pen';
import { expect, test } from '../e2e-support/test';

import {
  createHierarchy,
  isoDay,
  newPlan,
  onboard,
  openPlanId,
  recalculate,
  seedActivities,
} from './support';

/**
 * **A week reported in one save, and taken back in one step** (`docs/specs/weekly-progress-sheet/`).
 *
 * A journey because the promise spans the sheet, one request, the plan's data date, the recalculation
 * and the undo stack; each half is unit-tested and none of those tests can see the others agree.
 */
test('the weekly update saves rows and the data date together, and undoes together', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const orgSlug = await onboard(page, Date.now() + 7100);
  await createHierarchy(page);
  await newPlan(page, 'Weekly update');
  await holdThePen(page);
  await seedActivities(page, orgSlug, [
    { name: 'Dig footings', laneIndex: 0 },
    { name: 'Pour footings', laneIndex: 2 },
  ]);
  await recalculate(page, orgSlug);
  await holdThePen(page);
  const planId = openPlanId(page);
  const stored = (): Promise<{ dataDate: string | null; done: number[] }> =>
    page.evaluate(
      async ({ org, id }) => {
        const read = async (path: string): Promise<unknown> =>
          (
            (await (await fetch(`/api/v1/organizations/${org}/plans/${id}${path}`)).json()) as {
              data: unknown;
            }
          ).data;
        const plan = (await read('')) as { plannedStart: string };
        const rows = (await read('/activities?limit=100')) as {
          name: string;
          percentComplete: number;
        }[];
        return {
          dataDate: plan.plannedStart,
          done: rows.sort((a, b) => a.name.localeCompare(b.name)).map((r) => r.percentComplete),
        };
      },
      { org: orgSlug, id: planId },
    );

  await page.getByRole('button', { name: 'Update', exact: true }).click();
  const sheet = page.getByRole('region', { name: 'Weekly update' });
  await sheet.getByLabel('Progress up to').fill('2026-01-12');
  await sheet.getByLabel('Percent done, Dig footings').fill('100');
  await expect(sheet.getByLabel('Finished, Dig footings')).not.toHaveValue('');
  await sheet.getByLabel('Percent done, Pour footings').fill('140');
  await expect(sheet.getByText('Enter a whole percentage from 0 to 100.')).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .include('section[aria-label="Weekly update"]')
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(axe.violations).toEqual([]);

  // A look at the diagram loses nothing.
  await page.getByRole('button', { name: 'Diagram', exact: true }).click();
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(sheet.getByLabel('Percent done, Pour footings')).toHaveValue('140');
  await sheet.getByLabel('Percent done, Pour footings').fill('20');
  await sheet.getByRole('button', { name: 'Save update' }).click();
  await expect(sheet.getByText('Nothing changed yet.')).toBeVisible();
  const after = await stored();
  expect(isoDay(after.dataDate)).toBe('2026-01-12');
  expect(after.done).toEqual([100, 20]);

  // Tidying an overlap the new dates made is a step of its own, so undo until the update is back.
  const undo = page.locator('[data-toolbar-item="undo"]');
  await expect(undo).toHaveAttribute('aria-label', /Undo (progress|move)/);
  await expect(async () => {
    if ((await stored()).done[0] !== 0) await undo.click();
    await page.waitForTimeout(1000);
    expect((await stored()).done).toEqual([0, 0]);
  }).toPass({ timeout: 30_000 });
  expect(isoDay((await stored()).dataDate)).toBe('2026-01-05');
});
