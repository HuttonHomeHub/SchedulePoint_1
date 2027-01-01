import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import AxeBuilder from '@axe-core/playwright';
import { drawnSpanDays } from '@repo/layout';

import { activityEditor } from '../e2e-support/activity-editor';
import { expect, test } from '../e2e-support/test';
import { openHealthCheck } from '../e2e-support/toolbar';

import {
  calendarXerFile,
  codesXerFile,
  crewXerFile,
  layoutXerFile,
  notesXerFile,
  onboard,
  openNewProject,
  showActivities,
  validMspdiFile,
  validXerFile,
  zeroDurationXerFile,
} from './support';

/**
 * **Schedule interchange (XER import)** journey (Stage C2 M1,
 * ADR-0050, `docs/specs/schedule-interchange/`). Proves the whole M1 import loop runs in a real browser:
 *
 * 1. A Planner/Org Admin creates a client + project, then opens the project's plan-create surface, where
 *    the "Import from file…" entry now sits beside "New plan" (self-gated on `interchange:import`, which
 *    the org-creating actor already holds).
 * 2. Clicking it opens the review `ImportScheduleDialog`; picking a valid `.xer` dry-runs it and renders
 *    the `InterchangeReportTable` with the mapped counts (2 activities, 1 relationship, 0 calendars —
 *    mirroring the API suite's `validXer()`), enabling **Confirm import**.
 * 3. An axe pass over the open dialog confirms it stays WCAG 2.2 AA before anything is committed.
 * 4. Clicking **Confirm import** commits the same file, creating the plan server-side and navigating to
 *    it (`/orgs/$orgSlug/plans/$planId`) — the loop's payoff, landing on the canvas-first plan workspace
 *    with the imported plan's name as its heading.
 *
 * Serial (the suite creates and navigates to one plan); Chromium only (TECH_DEBT #25a).
 */
test('a planner imports a schedule from a .xer file and lands on the new plan', async ({
  page,
}) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  // (1) The entry sits beside "New plan" on the project's plan-create surface.
  const importButton = page.getByRole('button', { name: 'Import from file…' });
  await expect(importButton).toBeVisible();
  await importButton.click();

  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await expect(dialog).toBeVisible();

  const confirmButton = dialog.getByRole('button', { name: 'Confirm import' });
  await expect(confirmButton).toBeDisabled();

  // (2) Picking the valid .xer dry-runs it; the report renders the mapped counts and enables Confirm.
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(validXerFile());

  const mappedCounts = dialog.locator('dl[aria-label="Mapped"]');
  await expect(mappedCounts).toBeVisible();
  await expect(mappedCounts.getByText('Activities')).toBeVisible();
  await expect(mappedCounts.getByText('Relationships')).toBeVisible();
  await expect(mappedCounts.getByText('Calendars')).toBeVisible();
  await expect(mappedCounts.locator('dd')).toHaveText(['2', '1', '0']);

  // The plan's name is the file's own, and the planner's to change.
  await expect(dialog.getByLabel('Plan name')).toHaveValue('Sample');
  await expect(confirmButton).toBeEnabled();

  // (3) The open dialog stays WCAG 2.2 AA before anything is committed.
  const results = await new AxeBuilder({ page })
    // The review UI uses the native <dialog> primitive (implicit dialog role, no role attribute),
    // so scope the scan to the open modal element itself rather than a [role="dialog"] selector.
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(results.violations).toEqual([]);

  // (4) Confirming commits the same file and opens the new plan.
  await confirmButton.click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Sample', level: 1 })).toBeVisible();
});

/**
 * **An imported remark arrives as a note** (notes-through-interchange M1, `docs/specs/interchange-notes/`).
 *
 * The file carries a P6 `TASKMEMO` on A1000 holding HTML with a `<script>` element. The dry-run report
 * counts **Notes 1** and says formatting was removed, before anything is committed. After the commit the
 * activity's Notes tab shows the remark as plain text, authored by the person who imported, and nothing
 * in the thread is an element the memo supplied (FC-5). The thread is read through the row's actions
 * menu, the route `e2e-notes` drives; the selection bar's Notes button opens the same tab.
 */
test('an imported P6 remark arrives as a plain-text activity note', async ({ page }) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(notesXerFile());

  const mappedCounts = dialog.locator('dl[aria-label="Mapped"]');
  await expect(mappedCounts).toBeVisible();
  await expect(
    mappedCounts.getByText('Notes', { exact: true }).locator('xpath=following-sibling::*[1]'),
  ).toHaveText('1');
  const approximations = dialog.getByRole('region', { name: /^Changed to fit/ });
  await expect(approximations).toContainText('formatting was removed from 1 note');

  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Sample', level: 1 })).toBeVisible();

  await showActivities(page);
  await page.getByRole('button', { name: 'Actions for Mobilise' }).click();
  await page.getByRole('menuitem', { name: 'Notes' }).click();
  const editor = activityEditor(page);
  await expect(editor.getByRole('tab', { name: 'Notes' })).toHaveAttribute('aria-selected', 'true');

  // The remark is text: the markup is gone and the script's content was never kept.
  const body = editor.getByText('Pour level 3', { exact: true });
  await expect(body).toBeVisible();
  await expect(editor.getByText('Interchange Tester', { exact: true })).toBeVisible();
  // The note body is the app's own paragraph; the memo's `<p>`, `<b>` and `<script>` made nothing.
  await expect(body.locator('*')).toHaveCount(0);
  await expect(editor.locator('b, script')).toHaveCount(0);
  await expect(editor.getByText('alert(1)')).toHaveCount(0);

  const axe = await new AxeBuilder({ page })
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(axe.violations).toEqual([]);
});

/**
 * **An import that carries P6 activity codes says so** (p6-activity-codes M1, ADR-0050).
 *
 * The file sets two code types ("Area", "Trade") on its activities. The plan cannot keep them yet, and
 * the report used to say nothing: the Left out section now names the types and counts the values, before
 * anything is committed, so a planner is not told a lossy import was clean.
 */
test('an import that carries P6 activity codes names them as not imported', async ({ page }) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(codesXerFile());

  const dropped = dialog.getByRole('region', { name: 'Left out (1)' });
  await expect(dropped).toBeVisible();
  await expect(dropped.getByRole('listitem')).toHaveCount(1);
  await expect(dropped).toContainText(
    '2 code types (Area, Trade) and 3 values set on activities were not imported',
  );

  const axe = await new AxeBuilder({ page })
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(axe.violations).toEqual([]);

  // The file is still importable: the codes are named, not a reason to refuse.
  await expect(dialog.getByRole('button', { name: 'Confirm import' })).toBeEnabled();
});

/**
 * **An imported zero-duration task is advised, not coerced** (ADR-0162, M5-T1).
 *
 * The file carries A1020 "Handover" as a task with no hours. The import keeps it as a task (the
 * advisory is the only thing that says anything), the report's **Worth checking** section names its code
 * before anything is committed, and once committed the plan's health check lists the same activity
 * in its own section. Two readers of one fact, from the one surface a planner sees both on.
 */
test('an imported zero-duration task is advised in the report and listed by the health check', async ({
  page,
}) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(zeroDurationXerFile());

  const advisories = dialog.getByRole('region', { name: 'Worth checking (1)' });
  await expect(advisories).toBeVisible();
  const items = advisories.getByRole('listitem');
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('A1020');
  await expect(items.first()).toContainText('imported as a task with no duration');
  // Advice is not a finding: the dropped/approximated sections do not gain a row for it.
  await expect(dialog.getByText('A1020')).toHaveCount(1);

  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  await openHealthCheck(page);
  const panel = page.getByRole('region', { name: 'Health check' });
  const advisory = panel.getByRole('region', { name: 'Beyond the DCMA assessment' });
  const toggle = advisory.getByRole('button', { name: /Zero-duration tasks/ });
  await expect(toggle).toHaveAccessibleDescription(
    /^1 zero-duration task out of 3 activities; none has resource assignments$/,
  );
  await toggle.click();
  await expect(advisory.getByRole('button', { name: /Handover/ })).toBeVisible();
});

/**
 * **An imported P6 programme opens with no bar overlapping another in its row**
 * (layout-interchange M1, FC-5; `docs/specs/layout-interchange/`).
 *
 * The import packed rows on EARLY dates while the canvas draws the visual-effective ones, and broke
 * ties on ids minted during the import, so the 144-activity torture file opened with 37 to 39
 * activities overlapping others in their rows, and differently each time (m0-measurement.md). The
 * two-activity file above cannot show that, so this step imports the torture file through the same
 * dialog and reads the result back through the API, never the DOM (the ADR-0070 rule), counting
 * overlaps with the span the canvas draws by (`@repo/layout`'s `drawnSpanDays`).
 */
test('an imported P6 programme opens with no row overlap on the canvas (FC-5)', async ({
  page,
}) => {
  const stamp = Date.now();
  const orgSlug = await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles({
    name: 'p6_torture_test_v1.xer',
    mimeType: 'application/octet-stream',
    buffer: readFileSync(
      join(
        import.meta.dirname,
        '..',
        '..',
        '..',
        'packages',
        'engine-conformance',
        'fixtures',
        'p6_torture_test_v1.xer',
      ),
    ),
  });
  const confirm = dialog.getByRole('button', { name: 'Confirm import' });
  await expect(confirm).toBeEnabled({ timeout: 20_000 });
  await confirm.click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/, { timeout: 30_000 });
  const planId = new URL(page.url()).pathname.split('/').pop()!;

  interface Row {
    code: string;
    type: string;
    laneIndex: number;
    visualEffectiveStart: string | null;
    visualEffectiveFinish: string | null;
  }
  const rows: Row[] = [];
  let cursor: string | null = null;
  do {
    const query: string = cursor === null ? '' : `&cursor=${encodeURIComponent(cursor)}`;
    const res = await page.request.get(
      `/api/v1/organizations/${orgSlug}/plans/${planId}/activities?limit=100${query}`,
    );
    expect(res.ok()).toBe(true);
    const body = (await res.json()) as {
      data: Row[];
      meta: { hasMore: boolean; nextCursor: string | null };
    };
    rows.push(...body.data);
    cursor = body.meta.hasMore ? body.meta.nextCursor : null;
  } while (cursor !== null);
  // 126 tasks and 18 WBS summaries (the import report's own `mapped` counts). More than one page, so
  // the paging above is exercised: a single `limit=100` read is how M0-T4 first mis-measured this.
  expect(rows).toHaveLength(144);

  const dayOf = (iso: string): number => Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000);
  const byLane = new Map<number, { code: string; start: number; end: number }[]>();
  for (const r of rows) {
    const span = drawnSpanDays(
      { type: r.type, start: r.visualEffectiveStart, finish: r.visualEffectiveFinish },
      dayOf,
    );
    if (span === null) continue;
    byLane.set(r.laneIndex, [
      ...(byLane.get(r.laneIndex) ?? []),
      { code: r.code, start: span.startDay, end: span.endDay },
    ]);
  }
  const overlapping = [...byLane.values()].flatMap((lane) =>
    lane.flatMap((a, i) =>
      lane
        .slice(i + 1)
        .flatMap((b) => (a.start <= b.end && b.start <= a.end ? [`${a.code}/${b.code}`] : [])),
    ),
  );
  expect(overlapping).toEqual([]);
});

/**
 * **A SchedulePoint XER restores its layout** (layout-interchange M2; `docs/specs/layout-interchange/`).
 *
 * The file carries a hand-placed start and a row per activity in two user-defined fields. The dialog
 * offers the option only because the dry-run found them, and unticking it re-runs the dry-run without
 * them while the option stays offered — the one behaviour a unit test can only approximate, since it
 * depends on the real server returning no layout counts for the IGNORE report. The restored values are
 * read back through the API, never the DOM (the ADR-0070 rule).
 */
test('a SchedulePoint .xer restores its placed starts and rows, and the option can switch them off', async ({
  page,
}) => {
  const stamp = Date.now();
  const orgSlug = await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(layoutXerFile());

  const mapped = dialog.locator('dl[aria-label="Mapped"]');
  const option = dialog.getByLabel('Restore the SchedulePoint layout');
  await expect(option).toBeChecked();
  await expect(mapped.getByText('Placed starts')).toBeVisible();
  await expect(mapped.getByText('Lanes')).toBeVisible();

  const results = await new AxeBuilder({ page })
    .include('dialog[open]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(results.violations).toEqual([]);

  // Off: the report re-runs without the layout, and says the file carried one it will not apply.
  await option.uncheck();
  await expect(mapped.getByText('Placed starts')).toBeHidden();
  await expect(
    dialog.getByText(/SchedulePoint layout for 2 activities; it was not applied/),
  ).toBeVisible();
  await expect(option).not.toBeChecked();

  // Back on, and import.
  await option.check();
  await expect(mapped.getByText('Placed starts')).toBeVisible();
  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  const planId = new URL(page.url()).pathname.split('/').pop()!;

  const res = await page.request.get(
    `/api/v1/organizations/${orgSlug}/plans/${planId}/activities?limit=100`,
  );
  expect(res.ok()).toBe(true);
  const rows = (
    (await res.json()) as {
      data: { code: string; visualStart: string | null; laneIndex: number }[];
    }
  ).data;
  const byCode = Object.fromEntries(rows.map((r) => [r.code, r]));
  expect(byCode['A1000']).toMatchObject({ visualStart: '2026-01-12', laneIndex: 2 });
  expect(byCode['A1010']).toMatchObject({ visualStart: null, laneIndex: 0 });
});

// The same review→commit loop for a Microsoft Project MSPDI .xml file, proving the format-agnostic
// importSchedule router (ADR-0050 M3) drives the `.xml` path through the identical UI + pipeline.
test('a planner imports a schedule from a .xml (MSPDI) file and lands on the new plan', async ({
  page,
}) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await expect(dialog).toBeVisible();

  const confirmButton = dialog.getByRole('button', { name: 'Confirm import' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(validMspdiFile());

  const mappedCounts = dialog.locator('dl[aria-label="Mapped"]');
  await expect(mappedCounts).toBeVisible();
  await expect(mappedCounts.locator('dd')).toHaveText(['2', '1', '0']);
  await expect(confirmButton).toBeEnabled();

  await confirmButton.click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Sample MSP', level: 1 })).toBeVisible();
});

/**
 * The **web export surface** (ADR-0050 M4d): import a `.xer` to seed a plan with activities, open the
 * plan's canvas Export ▾ menu, and export it back out as `.xer` — asserting the new "Primavera P6 (XER)"
 * item triggers a real browser download named from the plan. An axe pass over the open menu keeps it
 * WCAG 2.2 AA. Seeds via the import-commit path (rather than hand-building a plan) so the export has a
 * populated network to serialise. The export→re-import round trip itself is proven at the pure-package
 * and API-e2e layers (see the closing comment). Chromium only (TECH_DEBT #25a).
 */
test('a planner exports a plan to .xer from the canvas Export menu', async ({ page }) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);

  // Seed: import the fixture .xer to create a plan (the export needs a populated network to serialise).
  await page.getByRole('button', { name: 'Import from file…' }).click();
  const seedDialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await seedDialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(validXerFile());
  await expect(seedDialog.getByRole('button', { name: 'Confirm import' })).toBeEnabled();
  await seedDialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  await expect(page.getByRole('heading', { name: 'Sample', level: 1 })).toBeVisible();

  // Export: open the canvas Export ▾ menu and pick Primavera P6 (XER); assert a download is triggered
  // and its suggested filename ends `.xer`.
  // ADR-0090 M2-T4 folded Export, Print and Share into one `Share & export` trigger — three Row-2
  // stops for one act. The formats inside are unchanged, so only the way in changes here.
  await page.getByRole('button', { name: /^(Share & export|Export)$/ }).click();

  // The open Export menu (incl. the new Interchange group) stays WCAG 2.2 AA — mirrors the import
  // dialog's axe check above.
  await expect(page.getByRole('menuitem', { name: 'Primavera P6 (XER)' })).toBeVisible();
  const menuAxe = await new AxeBuilder({ page })
    .include('[role="menu"]')
    .withTags(['wcag2a', 'wcag2aa'])
    .analyze();
  expect(menuAxe.violations).toEqual([]);

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Primavera P6 (XER)' }).click(),
  ]);
  // The download is a real browser download named from the plan, with the .xer extension — the M4d
  // deliverable. The round trip itself (these exported bytes re-import to an equivalent plan) is proven
  // exhaustively at the pure-package layer (@repo/interchange export round-trip specs) and the API e2e
  // (apps/api/test/interchange-export.e2e-spec.ts imports → exports → re-imports against a real Postgres),
  // so this browser journey deliberately stops at the download rather than re-driving a second project
  // through the UI.
  expect(download.suggestedFilename()).toMatch(/\.xer$/);
  expect(download.suggestedFilename()).toMatch(/sample/i);
});

/**
 * **The SchedulePoint → SchedulePoint round trip** (layout-interchange M3, FC-1 in a browser).
 *
 * A plan whose bars were placed is exported through **Share & export ▾ → Primavera P6 (XER)**, and
 * the downloaded bytes are imported into a second project through **Import from file…** — the two
 * entry points a planner uses, with nothing in between. The restored values are read back through
 * the API (the ADR-0070 rule), per activity code, because the two plans share no ids.
 *
 * It carries a **note** too (notes-through-interchange M2): one is written on A1000 through the
 * Notes tab before the export, and after the re-import the second plan's A1000 holds the same text.
 */
test('an exported .xer re-imports with its placed starts and lanes', async ({ page }) => {
  const stamp = Date.now();
  const orgSlug = await onboard(page, stamp);
  await openNewProject(page);
  const projectUrl = page.url();

  // Seed a placed plan: the layout fixture restores A1000's placement and both rows.
  await page.getByRole('button', { name: 'Import from file…' }).click();
  const seed = page.getByRole('dialog', { name: 'Import schedule from file' });
  await seed.getByLabel('Schedule file (.xer or .xml)').setInputFiles(layoutXerFile());
  await expect(seed.getByRole('button', { name: 'Confirm import' })).toBeEnabled();
  await seed.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  // A remark on A1000, written the way a planner writes one: the row's Notes tab, compose, post.
  await showActivities(page);
  await page.getByRole('button', { name: 'Actions for Mobilise' }).click();
  await page.getByRole('menuitem', { name: 'Notes' }).click();
  const editor = activityEditor(page);
  await editor.getByLabel('Add a note').fill('Crane pad to be confirmed & signed off');
  await editor.getByRole('button', { name: 'Add note' }).click();
  await expect(editor.getByText('Crane pad to be confirmed & signed off')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();

  await page.getByRole('button', { name: /^(Share & export|Export)$/ }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Primavera P6 (XER)' }).click(),
  ]);
  const bytes = readFileSync(await download.path());
  expect(bytes.toString('utf8')).toMatch(/^%T\tUDFVALUE$/m);
  expect(bytes.toString('utf8')).toMatch(/^%T\tTASKMEMO$/m);

  // A second project, so the re-imported plan's name does not collide with the source's.
  await page.goto(projectUrl);
  await page.getByRole('link', { name: 'Northgate' }).click();
  await page.getByRole('button', { name: 'New project' }).click();
  await page.getByRole('dialog').getByLabel('Name').fill('Eastside');
  await page.getByRole('dialog').getByRole('button', { name: 'Create project' }).click();
  await page.getByRole('link', { name: 'Eastside' }).click();

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog
    .getByLabel('Schedule file (.xer or .xml)')
    .setInputFiles({ name: 'exported.xer', mimeType: 'application/octet-stream', buffer: bytes });
  await expect(dialog.getByLabel('Restore the SchedulePoint layout')).toBeChecked();
  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);
  const planId = new URL(page.url()).pathname.split('/').pop()!;

  const res = await page.request.get(
    `/api/v1/organizations/${orgSlug}/plans/${planId}/activities?limit=100`,
  );
  expect(res.ok()).toBe(true);
  const rows = (
    (await res.json()) as {
      data: { id: string; code: string; visualStart: string | null; laneIndex: number }[];
    }
  ).data;
  const byCode = Object.fromEntries(rows.map((r) => [r.code, r]));
  expect(byCode['A1000']).toMatchObject({ visualStart: '2026-01-12', laneIndex: 2 });
  expect(byCode['A1010']).toMatchObject({ visualStart: null, laneIndex: 0 });

  // The note came back on the same activity code, as text, from a different plan.
  const copied = await page.request.get(
    `/api/v1/organizations/${orgSlug}/activities/${(byCode['A1000'] as { id: string }).id}/notes`,
  );
  expect(copied.ok()).toBe(true);
  expect(((await copied.json()) as { data: { body: string }[] }).data.map((n) => n.body)).toEqual([
    'Crane pad to be confirmed & signed off',
  ]);
});

/**
 * **A re-imported revision reuses its unchanged calendar** (ADR-0208, amending ADR-0053 §5;
 * `docs/specs/import-calendar-tidy/`, M1).
 *
 * Two revisions of one programme are imported into one project. They differ in their plan name and
 * nothing else, so the second one's calendar is the first one's. The review report's Corrected section
 * says so BEFORE anything is committed, and after **Confirm import** the project's own calendar list
 * still holds exactly one "Site 6-Day" and no `(imported …)` copy. Before ADR-0208 every re-import
 * left another copy there.
 */
test('a re-imported revision reuses its unchanged calendar', async ({ page }) => {
  const stamp = Date.now();
  await onboard(page, stamp);
  await openNewProject(page);
  const projectUrl = page.url();

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const first = page.getByRole('dialog', { name: 'Import schedule from file' });
  await first.getByLabel('Schedule file (.xer or .xml)').setInputFiles(calendarXerFile('Rev A'));
  await expect(first.getByRole('button', { name: 'Confirm import' })).toBeEnabled();
  await first.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  await page.goto(projectUrl);
  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(calendarXerFile('Rev B'));

  const repairs = dialog.getByRole('region', { name: /^Corrected/ });
  await expect(repairs).toContainText('was matched to the existing calendar');
  await expect(repairs).toContainText('Site 6-Day');
  await expect(repairs).not.toContainText('was created as');

  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  await page.goto(projectUrl);
  const calendars = page.getByRole('table', { name: /^Calendars belonging to/ });
  await expect(calendars.getByRole('button', { name: 'Edit Site 6-Day', exact: true })).toHaveCount(
    1,
  );
  await expect(calendars.getByRole('button', { name: /\(imported/ })).toHaveCount(0);
});

/**
 * **A re-imported revision with a library crew leaves no copy of its calendar** (ADR-0208 D7,
 * `docs/specs/import-reused-resource-calendar/`, `docs/TECH_DEBT.md` #554).
 *
 * The first revision creates the crew "Site Crew" and its calendar "Crew Shift" in the shared
 * organisation library. The second revision carries the same crew (matched by code) with a different
 * working week for it. The review report's Changed to fit section says, BEFORE anything is committed,
 * that the calendar was not created, naming it; after **Confirm import** the organisation's Calendars
 * screen still holds the one "Crew Shift" and no `(imported …)` copy. Before D7 each re-import left
 * another copy there, bound to nothing.
 */
test('a re-imported revision with a library crew leaves no copy of its calendar', async ({
  page,
}) => {
  const stamp = Date.now();
  const orgSlug = await onboard(page, stamp);
  await openNewProject(page);
  const projectUrl = page.url();

  await page.getByRole('button', { name: 'Import from file…' }).click();
  const first = page.getByRole('dialog', { name: 'Import schedule from file' });
  await first.getByLabel('Schedule file (.xer or .xml)').setInputFiles(crewXerFile('Rev A', false));
  await expect(first.getByRole('button', { name: 'Confirm import' })).toBeEnabled();
  await first.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  await page.goto(projectUrl);
  await page.getByRole('button', { name: 'Import from file…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Import schedule from file' });
  await dialog.getByLabel('Schedule file (.xer or .xml)').setInputFiles(crewXerFile('Rev B', true));

  const approximations = dialog.getByRole('region', { name: /^Changed to fit/ });
  await expect(approximations).toContainText('was not created');
  await expect(approximations).toContainText('Crew Shift');
  await expect(approximations).toContainText('a different working week');
  await expect(approximations).not.toContainText('goes in the shared organisation library');

  await dialog.getByRole('button', { name: 'Confirm import' }).click();
  await expect(page).toHaveURL(/\/orgs\/[^/]+\/plans\/[^/]+$/);

  // The shared library holds the crew's one calendar, and nothing the second import added to it.
  await page.goto(`/orgs/${orgSlug}/calendars`);
  await expect(page.getByLabel('Search calendars')).toBeVisible();
  await expect(page.getByRole('cell', { name: /^Crew Shift/ })).toHaveCount(1);
  await expect(page.getByText(/Crew Shift \(imported/)).toHaveCount(0);
});
