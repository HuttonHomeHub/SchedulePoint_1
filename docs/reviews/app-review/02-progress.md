# Area 2: progress

Reviewed 2027-01-01 on the development copy (`dev` after #1476), in Chromium.

**The owner's choice (2027-01-01):** fix 1 to 3 and 5 to 12 in one pull request (merged as #1477). 4 (a
weekly update sheet) comes after it, as its own pull request: draw it on the real app and get it approved before building.
2 lets a Contributor's save trigger the calculation. 11 reverses the decision to leave progress out of undo.

## What was done

- As Contributor, Planner and Viewer, with a 16-activity plan and one of 2,018, at 1280 × 800, 1440 × 900 and
  1920 × 1080 (not every step at every size).
- The Progress tab: percent, remaining, actual start and finish, suspend, resume, weighted steps. The quick card.
- Mistakes: percentages over 100, blank and with decimals; words and weeks in the duration; a finish with no start or
  before it; an actual after the data date; a resume before its suspend.
- The data date moved forward, back past reported work, and forward again. Two people at once. Undo.
- How progress looks on the diagram, the Gantt and the activities table.

## Leave alone

- Every mistake was refused beside its field, in plain words, and what was typed stayed.
- A date after the data date says who must do what: "A planner needs to move the data date to 01 Jan 2027 or later first."
  The owner chose to keep that rule in November.
- A Contributor can report while a Planner is editing. Saving took under a tenth of a second on the server, even with
  2,018 activities.
- Suspend and resume worked, steps rolled up correctly (75%), and the Gantt shows done and to-do work clearly.
- A double-click on a bar opens the quick card for a Contributor too.

## Findings

Help: how much fixing it would help. Size: S under half a day, M about a day, L several days, as rough guesses.

| #   | Finding                                                     | Help | Size | Kind        |
| --- | ----------------------------------------------------------- | ---- | ---- | ----------- |
| 1   | Saving on the Progress tab does not update the dates        | High | S    | Fault       |
| 2   | A Contributor's report changes nothing until a Planner acts | High | M    | Improvement |
| 3   | Work can be 50% done and still start in the future          | High | M    | Fault       |
| 4   | A weekly update is one activity at a time                   | High | L    | Improvement |
| 5   | Progress vanishes when a large plan is zoomed to fit        | High | S    | Improvement |
| 6   | Moving the data date neither recalculates nor warns         | Med  | S    | Fault       |
| 7   | Finished work is still called critical                      | Med  | M    | Improvement |
| 8   | WBS summaries always say "Not started"                      | Med  | M    | Missing     |
| 9   | Lists of activities are in no useful order                  | Med  | M    | Fault       |
| 10  | A Contributor sees the planner's buttons, switched off      | Med  | S    | Improvement |
| 11  | Progress cannot be undone                                   | Med  | M    | Missing     |
| 12  | The Gantt's table has no progress column                    | Low  | S    | Missing     |

1. **Saving on the Progress tab does not update the dates.** As Planner: select an activity, Progress, set 12 days
   remaining, Save. Ten seconds later the finish is unchanged and the footer says "Edited since it was last calculated".
   The same change in the quick card, and any other edit, recalculates by itself. The tab says "Moves the activity's
   dates."
2. **A Contributor's report changes nothing until a Planner acts.** They see "Saved", with the old finish above it, and a
   Recalculate button they may not use. The Planner had the plan open for 70 seconds and was not told; opening it again
   shows the notice, and they must press Recalculate.
3. **Work can be 50% done and still start in the future.** Type only a percentage and no actual start is asked for. The
   activity says "In progress", but the bar stays where it was planned: "Floor finishes" was 5% done and starting 18 March.
4. **A weekly update is one activity at a time.** Select, Progress, click the field, type, Save, Close: five clicks each.
   The quick card takes three but holds no dates. There is no list of what was due by the data date, and no next button.
5. **Progress vanishes when a large plan is zoomed to fit.** Below 4 pixels a day it is not drawn
   (`PROGRESS_MIN_PX_PER_DAY`), so a 2,018-activity plan opens with finished work looking untouched.
6. **Moving the data date neither recalculates nor warns.** The line moves and the dates stay, until Recalculate is
   pressed. Moving it back before finished work says nothing (`docs/TECH_DEBT.md` #586).
7. **Finished work is still called critical.** A 100% complete activity reads "Critical" with 0 days float, and counts
   among the critical activities.
8. **WBS summaries always say "Not started"**, though work inside them is finished.
9. **Lists of activities are in no useful order.** The activities table and the Gantt's rows were shuffled in an imported
   plan: External walls, Commissioning, Ceilings. (Belongs to areas 5 and 6 as well.)
10. **A Contributor sees the planner's buttons, switched off**: Add, Link, Arrange, Edit, Delete and more. Viewers were
    spared these in web 1.18.0.
11. **Progress cannot be undone.** The undo button stays grey after a progress change. Left out on purpose when undo was
    built (`docs/specs/undo-redo/`).
12. **The Gantt's table has no progress column**, though the bars show it.

## What was changed

| #   | Now                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------- |
| 1   | Saving on the Progress tab recalculates, like every other edit.                                                     |
| 2   | A Contributor's save recalculates too. Others with the plan open see it in about 20 seconds, with a line saying so. |
| 3   | A percentage fills in the actual start, visibly, and it can be changed.                                             |
| 5   | Progress is drawn at every zoom.                                                                                    |
| 6   | Moving the data date recalculates, and says how many activities have work reported after the new date.              |
| 7   | Finished work is never critical.                                                                                    |
| 8   | A summary shows the progress of the work inside it, weighted by duration.                                           |
| 9   | Activities are in date order within each WBS level, in the table, the Gantt and the CSV.                            |
| 10  | A Contributor's selection bar holds Progress and Notes, not the editing buttons. Row menus still shade them.        |
| 11  | Progress can be undone and redone by whoever is editing.                                                            |
| 12  | The Gantt's table has a Done column. It can be hidden and sorted, and starts hidden on a small laptop.              |

| 4 | **Update**, beside Diagram and Gantt: the week's work in one list, one save, one undo (`docs/specs/weekly-progress-sheet/`). |

Left: summaries exported to P6 or Project still carry no progress. A remaining duration typed on work that has not started
is saved but moves nothing, because the calculation uses it only once work has started.

## Not tested

- The effect on earned value, and the three rules for out-of-sequence work (area 11).
- Reordering steps by keyboard, touch, a screen reader, Firefox and Safari.
- Whether the Planner's page updates when they really switch back to its tab; only a simulated switch was tried.
- Two people reporting on the same activity at the same moment.

## Met on the way, for a later area

- **A large plan can use up the request limit.** Opening the 2,175-activity plan three times within a minute by script was
  refused with a 429 (the default is 100 requests a minute, and the plan is read 100 rows at a time). The diagram then
  stayed blank and Search said "Add an activity first". Look at it with a large plan in area 3.
