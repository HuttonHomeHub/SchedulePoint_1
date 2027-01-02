# Whole-app review: the map

The owner asked on 2027-01-01 for a structured review of the whole app, one area at a time, in the real app, looking
for improvements as well as faults. This folder holds the map (this file) and one findings file per area, so any
session can carry on. Start at "Where we are".

## Where we are

| Step                                          | State                                                                                                                                   |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 1. The map                                    | Done. The owner agreed the order below on 2027-01-01, and to carry on without the November list.                                        |
| 2. Area 1, Import and export                  | Reviewed: [findings](01-import-export.md). Done: #1476, all but 9 and 11.                                                               |
| 3. Area 2, Progress                           | Reviewed: [findings](02-progress.md). Done: #1477, and #1478 for the weekly update sheet (4).                                           |
| 4. Area 3, Logic diagram: drawing and linking | Reviewed: [findings](03-drawing-and-linking.md). Done: #1479, all sixteen.                                                              |
| 5. Area 4, Logic diagram: reading and tidying | Reviewed: [findings](04-reading-and-tidying.md). Done: #1480, all fifteen.                                                              |
| 6. Area 5, Gantt                              | Reviewed: [findings](05-gantt.md). All nineteen fixed on `claude/app-review-gantt`, **waiting for the owner to try them** on port 3003. |

## How each area is done

1. **Review** every function in the area on the development copy (port 3003), never the live site: as each role that
   uses it, with a small and a large plan, at 1920 × 1080 and 1280 × 800. The normal way first, then mistakes, empty
   states and undo. Record: does it work (exact steps for a fault), is it easy (count the clicks), does it look
   finished, what would make it better. Report only what was done and seen, and list what could not be tested.
2. **Show** the owner a short illustrated report: what to leave alone, then findings ranked by help and size. Ask with
   clickable questions which to fix. **Change nothing until the owner chooses.**
3. **Fix** the chosen ones in ONE pull request for the area. The owner tries it on port 3003 before it merges.
4. Update this map and `docs/HANDOFF.md`, and go to the next area.

Fixed points: the free-placement logic diagram stays the main view; no whole-app redesign; commands stay visible.

## Where the map came from

The router, toolbar and selection-command registries, role table (`org-permissions.ts`) and dialogs in the code, then
the running app on 2027-01-01, opened at 1440 × 900 as Org Admin, Planner, Contributor, Viewer and a share-link
guest. It is an inventory, not a review: nothing was tested beyond opening it. Functions marked † were found in the
code and not reached in the browser.

**Earlier reviews, and what they leave out:**

- **November walkthrough** (2026-11-10/11): about 150 steps at 1440 × 900 and 1024 × 600, built from a list of every
  user-facing feature. Navigation, extra editing and activity details got no reviewer pass. Its list was last
  re-marked at web 1.16.0 by reading code: 66 problems open, 20 partly fixed. The list is an online page this
  development box could not open, so its rows are not copied here.
- **The owner's own runbook answers** (November): old chapters 1 to 8, and new section 1 (getting in).
- **Fresh look** (2026-12-30): first run, lists, diagram, selection, menus, as Org Admin, with a brief look as Viewer
  and guest. Ten fixes shipped in web 1.18.0.
- **Gantt work** (2026-12-31 and 2027-01-01): the look, print and logic pane, used by the owner.

The December look was not done as a Planner who is not an admin, or as a Contributor, and it did not try an imported
plan. "Covered" below is a judgement from these records of people or scripts using the app; the automated browser
suites are separate. "Everyone" means every signed-in member.

## The areas, in the suggested order

Ordered by how much an area matters, how little it was checked, and whether a fault there blocks real work.

| #   | Area                               | Who uses it                            | Matters | Covered before | Why here                                                             |
| --- | ---------------------------------- | -------------------------------------- | ------- | -------------- | -------------------------------------------------------------------- |
| 1   | Import and export                  | Planner, Admin; everyone can export    | High    | Lightly        | Two known faults, and it is how real plans get in and out            |
| 2   | Progress                           | Contributor, Planner, Admin            | High    | Lightly        | Used every week, and the Contributor's main job                      |
| 3   | Logic diagram: drawing and linking | Planner, Admin                         | Highest | Well           | The heart of the app; recently improved, so less likely to hide much |
| 4   | Logic diagram: reading and tidying | Everyone                               | Highest | Partly         | Large plans and the many view options were barely tried              |
| 5   | Gantt                              | Everyone                               | High    | Well           | Just reworked; three known gaps to close                             |
| 6   | Activity details and the table     | Planner, Admin; others read            | High    | Partly         | Eight tabs, codes and WBS; no reviewer pass in November              |
| 7   | Baselines and comparing            | Planner, Admin; others read            | High    | Lightly        | How a team sees slippage                                             |
| 8   | Printing                           | Everyone                               | High    | Lightly        | What leaves the office; only the Gantt print was reworked            |
| 9   | Sharing with a guest               | Planner, Admin make links; guests read | High    | Partly         | The client's only view of the product                                |
| 10  | Calendars, resources and cost      | Planner, Admin; others read            | Medium  | Partly         | Large and detailed; fewer people use it                              |
| 11  | Plan settings and health check     | Planner, Admin; others read            | Medium  | Partly         | Powerful, but full of specialist terms                               |
| 12  | Getting started and your account   | Everyone, once                         | Medium  | Well           | First impressions; the most reviewed area                            |
| 13  | Home, lists and finding your way   | Everyone                               | Medium  | Well           | Improved in 1.18.0                                                   |
| 14  | People, access and editing control | Admin; Planners for editing control    | Medium  | Partly         | Needs two people at once to test properly                            |
| 15  | Staff console                      | The owner only                         | Low     | Not at all     | Switched off on the development copy; needs a setting to try it      |

## What is in each area

### 1. Import and export

- Import a Primavera P6 (XER) or Microsoft Project (XML) file from a project page; choose whether its calendars join
  the organisation's library; read the import report; confirm†.
- Export a plan: schedule as CSV; P6 (XER); Microsoft Project (MSPDI).
- Export the diagram as PNG or PDF, whole plan or current view.
- What was lost on export (the export report)†.

Already known: an exported XER carries no calculated dates or float, so other viewers draw an empty chart. A plan with
a long export report fails with a 502. Importing into the project the plan came from was refused over the plan's name
in November, with no way to change it. A large import opens arranged in lanes (checked 2027-01-01).

### 2. Progress

- Percent complete, remaining duration, actual start and finish, suspend and resume (the Progress tab).
- Percent complete from the quick card on the diagram. (The Gantt's table has no progress column.)
- How earned value is measured; weighted steps.
- Moving the data date; how progress shows on the diagram and the Gantt; out-of-sequence progress.

Already known: a data date moved backwards past recorded progress is not checked (`docs/TECH_DEBT.md` #586).

### 3. Logic diagram: drawing and linking

- Add a task, start milestone, finish milestone or level-of-effort activity; draw it and name it in place.
- Move and resize bars, change lane; quick card (duration and percent); nudge with the keyboard.
- Link with the four types, by dragging or two clicks; lag; link a chain of selected activities†; edit a link.
- Select several; copy, paste, duplicate; delete; make a milestone†; dissolve a summary†.
- "Follow logic" for hand-placed bars, one or the whole plan; fix a conflict†.
- Undo, redo, recent edits; the empty plan's first step.

Already known: with an activity selected at 1440 × 900 the bars above and below leave the diagram under half the
screen. Logic, Progress and Notes open over the plan.

### 4. Logic diagram: reading and tidying

- Zoom (five presets, in, out, fit, to selection), go to today or a date, minimap, pan.
- View: day, month and year grids, month bands, WBS band, links, data date, today, non-working time, labels, codes,
  duration and float, dates, feasible window, link gaps, late-start overlay.
- Colour by criticality, total float or WBS group; legend.
- Search, filter (has constraint, has conflict), critical only, next conflict.
- Isolate a logic path (full, or driving only); float paths.
- Arrange: tidy or re-layout; swimlanes: set up†, rename†, delete†, move an activity to one†.

Already known: a plan with every activity in one lane opens as an unreadable pile until Arrange is found. Selecting an
activity takes about a quarter of a second at 2,000 activities (`docs/TECH_DEBT.md` #419).

### 5. Gantt

- The table: columns, widths, editing in cells, typed dates, indent, outdent, insert below, the row menu.
- The bars: move and resize, float line, baseline bar, optional links, zoom, today, colours.
- WBS rows: open, close, bands. The logic pane: what comes before and after, and why it sits here.

Already known: names are cut short in the table on a laptop. The legend describes only the diagram: for example, it
shows milestones as green triangles, and the Gantt draws dark diamonds. Escape does not switch off the Add tool here.

### 6. Activity details and the table

- The editor's tabs: General, Scheduling (constraints), Logic, Resources, Progress, Cost, Notes, History.
- Name, code, description, type, duration type, parent WBS summary; leaving with unsaved changes.
- Logic tab: add, edit, remove links; lag calendar; links to other plans†.
- The activities table under the diagram: new activity, row menu, code columns†.
- Activity codes: types and values, add, rename, delete†; set a code on a selection†. WBS summaries and members.
- Notes on an activity and on the plan.

### 7. Baselines and comparing

- Capture, make active, delete a baseline; the baseline overlay; "Start vs baseline" in the Gantt.
- Compare revisions: pick two, read the changes, show them on the diagram†.
- Movement against the baseline on the lists and home page.

Already known: a baseline's stored finish is the calculated one while its movement is measured from placed dates
(`docs/TECH_DEBT.md` #593).

### 8. Printing

- The whole-plan PDF and PNG on large plans (area 1, finding 9).
- Print the diagram and the Gantt; print the health report; headings, paper size, page breaks, long plans.

### 9. Sharing with a guest

- Make a link with a label and an expiry; copy it; revoke it; what an expired or revoked link says†.
- The guest's page: zoom, fit, what to show, legend, picking an activity.

### 10. Calendars, resources and cost

- Calendars: organisation library and project calendars; working hours, presets, night shifts, copy a day; holidays;
  archive, delete, restore; remove unused†.
- Resources: people, equipment and materials; groups, calendar, maximum, cost; archive and restore.
- Assigning to an activity: units, curve, driving, joins after, costs.
- Resource view under the diagram, resource histogram, over-allocation flag†, levelling and "Apply levelled dates"†.
- Earned value report; expenses and how cost accrues.

Already known: the calendar editor scrolls sideways at phone width and with enlarged text (`docs/TECH_DEBT.md` #592).

### 11. Plan settings and health check

- Plan details: name, status, data date. Settings: calendar, what counts as critical, how float is measured, progress
  rule, expected finish, levelling, other projects' dates, currency, cost forecast.
- Health check: each test, its list of activities, the critical path test. Plan summary.
- Links to other plans, and recalculating a whole programme†.

### 12. Getting started and your account

- Create an account, confirm the email†, sign in, sign out, forgotten password†; accept an invitation.
- Create an organisation, then the first client, project and plan.
- Account page, change password, my activity, shortcuts and gestures.

Already known: signing up from an invitation does not fill in the address. First run is one box at a time, with no
sample plan. The development copy sends no email, so email steps need a test mailbox set up first.

### 13. Home, lists and finding your way

- Home: jump back in, needs your attention, where the work stands, recently changed.
- The explorer tree: open, create, rename, delete; hide and resize.
- Client, project and plan lists: search, edit, delete, finish and movement.
- Recently deleted: filter, restore, and what blocks a restore†. Switching organisation; "Page not found".

Already known: the home page is four text cards that repeat the same few plans.

### 14. People, access and editing control

- Members, roles, invitations (send, withdraw, expire†), removing someone; what each role can do.
- Editing control: one editor at a time; request, hand over, take over†, letting go when idle†.
- Audit log and its filters; export all the organisation's data.

Already known: an admin's take-over can be undone by the other person's open tab within about 30 seconds
(`docs/TECH_DEBT.md` #587), and a greyed-out "Take over now" does not say why (#589).

### 15. Staff console

- Readings, error reports, performance probe and diagnostics†. Not visible to any customer.

## Noticed while making the map

Seen once in passing. Each is checked properly when its area comes up.

- **A Contributor sees the planner's editing buttons switched off** (Add, Link, Arrange, Start editing, Share, and
  Edit, Duplicate, Delete and Follow logic on a selection). Web 1.18.0 removed these for Viewers only. Areas 2 and 3.
- **The open legend covers about a fifth of the diagram**, and most of the Gantt's table. Areas 4 and 5.

## Test set-up on the development box

- Browser scripts live in `~/sp-ux` (outside the repository); this review's are in `~/sp-ux/review/`:
  `inventory.js` and `inventory2.js` made this map and wrote `inventory.json` and `inventory2.json`. Pictures:
  `~/sp-ux/shots/map/`.
- Test people in "Harbour & Vale Construction": one each of Org Admin, Planner, Contributor and Viewer; saved
  sign-ins sit beside the scripts.
- Small plan: the 58-activity power plant. The largest plan there now has 147 activities, so **a large one (500 and
  2,000) must be seeded before area 1** (`docs/TEST_PLAYBOOK.md`, tier 4).
