# Area 1: import and export

Reviewed 2027-01-01 on the development copy (web 1.18.0 plus the Gantt work, api 1.6.2), in Chromium.

**The owner's choice (2027-01-01):** fix 1 to 8, 10 and 12 to 15, in one pull request on the branch
`claude/app-review-map`. 9 (the PDF) moves to area 8, printing. 11 (P6 codes) keeps waiting for a real P6 file, as
`docs/specs/p6-activity-codes/` already said; the report must say so plainly. 14 is done by adding the parent's name,
"Level 0 (Block B)", because names are unique in the database.

## What was done

- Imported, through the dialog, P6-style files of 16, 506 and 2,018 activities and a Microsoft Project-style file of 7,
  as Planner at 1280 × 800; the small files again as Org Admin at 1920 × 1080.
- Ran every item in the Export menu except Print (area 8) as Planner on five plans (16 to 2,018 activities), and a
  sample of exports as Viewer and Contributor. Both can export; neither sees Import.
- Exported two plans to both formats and imported them back, comparing every activity in the database.
- Mistakes: an empty file, a text file, a cut-off file, a real-looking `.mpp`, broken XML, other XML, a file over the
  limit, the same plan twice, a clash of resource names, closing half way.

**The test files were written for this review, not saved by P6 or Microsoft Project.** They follow those programs'
layouts as documented and as remembered.

## Leave alone

- Import is quick: about one second for 500 activities and under two for 2,000. Four clicks, plus one per resource clash.
- Nothing is saved until Confirm, and the report says what will change first.
- The logic, lags, holidays, constraint and WBS tree in the P6 file came across; `£`, `–` and `ç` survived.
- Out to P6 format and back again is exact: dates, names, lanes, progress and critical path all matched (77 activities).
- A large import opens arranged in lanes, not as one pile. That earlier worry is settled.
- Importing the same calendar twice reuses it. A resource name clash asks, and "Import a copy" works.

## Findings

Help: how much fixing it would help. Size: S under half a day, M about a day, L several days, as rough guesses.

| #   | Finding                                                       | Help | Size | Kind         |
| --- | ------------------------------------------------------------- | ---- | ---- | ------------ |
| 1   | Exports fail on ordinary larger plans                         | High | M    | Fault        |
| 2   | Project files arrive with the wrong dates                     | High | S    | Fault        |
| 3   | The Microsoft Project export breaks Microsoft's format        | High | M    | Fault        |
| 4   | P6 exports carry no calculated dates, and use text IDs        | High | M    | Fault        |
| 5   | P6 progress arrives as 0%                                     | High | S    | Likely fault |
| 6   | The same programme cannot be imported twice into a project    | High | S    | Missing      |
| 7   | "&" arrives as "&amp;amp;" from Project files                 | High | S    | Fault        |
| 8   | Error messages hide the real reason                           | High | S    | Improvement  |
| 9   | The whole-plan PDF is one unreadable A4 page on a large plan  | High | L    | Improvement  |
| 10  | The import report is written for programmers                  | Med  | M    | Improvement  |
| 11  | P6 activity codes are thrown away                             | Med  | L    | Missing      |
| 12  | The CSV is in no order, and negative numbers are text         | Med  | S    | Fault        |
| 13  | The finish milestone is hidden after an import                | Med  | S/M  | Fault        |
| 14  | Repeated WBS names are changed ("Level 0" to "Level 0-2")     | Med  | M    | Improvement  |
| 15  | The plan is named after the file or project ID, not its title | Low  | S    | Improvement  |

1. **Exports fail on ordinary larger plans.** Export → Microsoft Project on the 506- or 2,018-activity plan, or either
   format on the 147-activity "P6 torture test": "Something went wrong. Please try again." Trying again never helps.
   The server log says the response header was too big (the report travels in `X-Interchange-Report`).
2. **Project files arrive with the wrong dates.** The project starts 11 January and was saved on 1 January; it was
   imported starting 1 January, so the first task moved from the 11th to the 1st. `mspdi-adapter.ts:301` uses
   `CurrentDate` (the day the file was saved) ahead of `StatusDate`, and never reads `StartDate`.
3. **The Project export breaks Microsoft's format.** Microsoft documents a task's `UID` as a whole number; ours is a
   36-character code. It also leaves out start and finish dates. Project may well refuse it. Not tried in Project.
4. **P6 exports carry no calculated dates or float** (already known), so other viewers draw an empty chart. Task IDs
   are also text codes, where P6 uses numbers, so P6 itself may refuse the file. Not tried in P6.
5. **P6 progress arrives as 0%.** Finished work shows "Complete, 0%" and half-done work 0%. Dates and remaining time
   are right. The importer reads a `complete_pct` column (`xer-adapter.ts:366`). Oracle describes duration percent
   complete as calculated from the durations, and we believe real files have no such column. One real P6 file would
   settle it.
6. **The same programme cannot be imported twice into a project.** "A plan with this name already exists for this
   project." There is no box to change the name. A monthly update of a programme meets this every time.
7. **"&" arrives as "&amp;amp;"** in names from Project files, and stays so in later exports.
   (`mspdi-parser.ts:178` turns decoding off for safety; names never get decoded afterwards.)
8. **Error messages hide the real reason.** The server says "export a .mpp to XML from Project first" or "the file is
   truncated"; the dialog replaces both with "This doesn't look like a Primavera P6 (.xer) or Microsoft Project
   (.xml) schedule file." An empty file says "Choose a file to import."
9. **The whole-plan PDF is unreadable on a large plan.** 506 activities become one picture, 1,003 dots wide, in a thin
   strip on one A4 page (12 MB; 23 MB for 2,018). The PNG is the same width, and cuts off names at the right edge.
   The width follows the browser window; a high-resolution screen may do better. Not tried.
10. **The import report is written for programmers**: "ADR-0053 §2", "N08", "clndr_type", 36-character IDs. The
    506-activity file lists 62 near-identical repairs. Harmless notes sit beside ones that matter.
11. **P6 activity codes are thrown away**, with "SchedulePoint cannot keep these yet". It now can: codes were added
    since. The import was not connected to them.
12. **The CSV is in no useful order** (codes come out shuffled), and negative float is written as `'-28`, which a
    spreadsheet treats as text.
13. **The finish milestone is hidden after an import.** "Practical completion" sits on top of the last bar, with a
    warning that two activities overlap. Seen in both small imports.
14. **Repeated WBS names are changed.** Each block had a "Level 0"; they became "Level 0-2", "Level 0-3" and so on.
15. **The plan's name** came in as "RIVERSIDE-SMALL" and "Enabling.mpp", not "Riverside Day Surgery" and "Enabling
    works MSP".

## What was done about them

Fixed on 2027-01-01 and re-run in the browser with the same files: 1 to 8, 10 and 12 to 15. Every export that failed now
works, including both formats of the 147-activity test plan. The P6 and Project round trips match on dates, names,
percentages and critical path. A P6 code is still left out, and the report says so (11). The PDF waits for area 8 (9).

Also fixed, at the owner's choice: the finished part of a critical or near-critical bar was drawn in white, so once P6
progress came in correctly, finished critical work vanished from the diagram. It now uses the dark colour green bars
already had.

Noticed while fixing, not done:

- A finished start milestone with no actual finish in the file is given the data date as its finish, so "Contract award"
  reads 2 November to 14 December. Its start would be right.
- Repeated WBS **codes** still take a number ("L1-2").

## Not tested

- Files saved by the real P6 or Microsoft Project, and opening our exports in either.
- Exports on a high-resolution screen; Firefox and Safari; a screen reader.
- Files near the 5,000-activity limit, files holding several projects, and losing the connection part-way.
- Undoing an import: there is no undo; deleting the plan works.
- "Matching activities only" in the export menu was seen (36 offered) but not downloaded.
