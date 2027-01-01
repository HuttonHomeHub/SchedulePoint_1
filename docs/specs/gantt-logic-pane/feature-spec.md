# Feature Spec: The logic pane under the Gantt

- **Status:** Approved
- **Author(s):** Claude Code, for James Ewbank (product owner)
- **Date:** 2027-01-01
- **Related ADR(s):** amends ADR-0095. ADR-0101 stands: changing a link stays in the editor

## 1. Why

The second of the two pull requests the owner chose on 2026-12-31 (`docs/specs/gantt-polish/`). In the Gantt, seeing what
an activity waits for meant opening a dialog over the plan. The XER viewer the owner liked answers it in a pane beneath the
chart. They used this pane on the development copy on 2027-01-01 and chose to keep it, open the first time.

## 2. What it does

1. Under the chart, for the selected activity: **Why it sits here**, then its predecessors and successors side by side with
   type, lag, whether the link drives, how long it waits, and the date at the other end. Driving links come first.
2. A name goes to that activity: it is selected and its row brought into view.
3. **Edit links…** opens the existing editor on its links. A reader who may not edit gets the same button as
   **Open details…**.
4. It folds to one line and its height can be dragged. Both are remembered on the device.
5. It gives way to the Activities panel, and on a short window (`ws-short`) it is not shown.

## 3. The sentence

`model/why-here.ts`. It states a reason only where a stored field says so, in this order: finished; started; no dates; a
span takes its dates from what it spans; placed by hand later than its logic needs; the links the engine marked as driving;
a date from another plan; a constraint the activity is sitting on. Otherwise it says that nothing is driving it. It never
infers a cause.

**Gap** is the diagram's own measure (`slackByDependencyId`), so a link reads the same in both views.

## 4. Technical notes

Nothing new is fetched: the plan's activities and links are already loaded for the chart. No API, schema or permission
change. Every role may read it.

## 5. Left out

- Links to other plans are not listed. The sentence says when one is driving, and the editor lists them.
- Adding or changing a link in the pane.
