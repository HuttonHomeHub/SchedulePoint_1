# Feature Spec: The weekly update sheet

- **Status:** Approved
- **Author(s):** Claude Code, for James Ewbank (product owner)
- **Date:** 2027-01-01
- **Related ADR(s):** amends ADR-0059 (a third view), extends ADR-0176 (undo); ADR-0028 stands (a report needs no pen)

## 1. Why

App review area 2, finding 4 (`docs/reviews/app-review/02-progress.md`). A weekly update was one activity at a time, five
clicks each, with no list of what was due. In a plan of 2,175 activities, 18 were under way or due in a given week.

The owner saw three drawings on the real app on 2027-01-01 and chose the sheet as **its own view**, with Contributors
filling it in **up to the plan's current data date**.

## 2. What it does

1. **Update** stands beside Diagram and Gantt, for whoever may report progress. Nobody else is offered it, and its address
   opens the diagram for them.
2. **Progress up to** is the day being reported to. A Planner may move it later; saving then moves the data date. Anybody
   else reads it. Moving the data date back stays in the plan's own form.
3. It lists work **under way**, and work **due to start** by that day. A filter shows everything unfinished instead, and a
   search box narrows by code or name.
4. Each row takes when it started, how much is done, how much is left and when it finished. A milestone takes one date.
5. The sheet fills in what follows from what is typed, where it can be seen and changed: a percentage fills in the start;
   100% fills in the finish; a finish makes it 100%. A new percentage clears an old "left", which is then worked out.
6. **As planned** fills a row in from the plan: finished if it was due to finish by that day, otherwise part done by the
   working days gone. **Undo** puts the row back.
7. **Save update** saves every changed row and the data date together, or none of them. The plan is then calculated once.
   It is one step to undo, for whoever holds the edit control.
8. Typing survives a look at the diagram or the Gantt. Leaving the plan with unsaved rows asks first.

## 3. Rules

- A mistake is shown under its row, and nothing is sent while there is one.
- If somebody else changed a row meanwhile, nothing is saved and what was typed stays.
- WBS summaries, level of effort and hammocks are not listed: their dates come from other work.
- A suspended activity keeps its suspend and resume dates. They are changed in the editor.

## 4. Technical notes

`PATCH …/plans/:planId/activities/progress` takes `reports` (1 to 500 complete rows, each with its `version`) and,
optionally, `dataDate` with `planVersion`. One transaction. `activity:update_progress` for the reports and `plan:update`
as well when `dataDate` is present. No pen, like a single report and like the plan's own form. Each row goes through the
same rules as a single report (ADR-0035 §6); a refusal also names `activityId`.

No schema change. The web asks for nothing new: the plan's activities are already loaded.

## 5. Left out

Steps, suspend and resume, resource actuals, and printing the sheet.
