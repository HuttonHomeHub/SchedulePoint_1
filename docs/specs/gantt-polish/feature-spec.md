# Feature Spec: A Gantt that reads across and down

- **Status:** Approved
- **Author(s):** Claude Code, for James Ewbank (product owner)
- **Date:** 2026-12-31
- **Related ADR(s):** amends ADR-0095

## 1. Why

The owner: the Gantt "is weak"; make it lean into the XER viewer they had been shown
(<https://insightservices.ie/downloads/xer-viewer/insight-xer-viewer.html>). Compared side by side on 2026-12-31 with the
same plan, ours could do more (it edits, drags and compares a baseline) and was harder to read: no lines to follow across
or down, washed-out bars, months only, unnamed milestones, stages that barely stood out, and bars off screen on opening.

Two pull requests. **This is the first.** The second adds a logic pane under the Gantt and has its own spec.

## 2. What the owner chose (2026-12-31)

| Question     | Answer                                                        |
| ------------ | ------------------------------------------------------------- |
| Stage rows   | Soft blue bands: navy for the top level, paler blues below    |
| Bar colours  | Blue for done, green to do, red for critical work still to do |
| Opening view | Opens on the whole plan, with a Fit button                    |
| Print        | Gets the same look, in this pull request                      |

They used it on the development copy before the opening view and print were added, and said "Looks good".

## 3. What it does

1. **Table.** Lines between columns and rows. Stage rows are bands. A critical row has a red mark at its edge and its float
   in red. Where the view opens at least 1,500 px wide, the Activity column starts at 270 px.
2. **Timeline.** Weeks beneath the months, on every Monday, named every one or every second one, and gone when they would be
   too close. Month and week lines run down the chart, and the data date has a line of its own.
3. **Bars.** Solid. A light edge separates done from to do, because blue and red are close in lightness; critical also has a
   dark outline and the row's mark, so it is never carried by hue alone.
4. **Milestones** have their name beside them and are red when critical.
5. **Scale.** The Gantt has its own (`layout/gantt-scale.ts`): the whole plan, or the shared preset, times how far the reader
   has stepped. It opens fitted. Zoom out, Zoom in and Fit to plan are in the chart's corner and work from `View` too.
   Choosing a preset, in either view, puts the Gantt at that preset. While fitted, no preset is shown as chosen.
6. **Print** carries all of it, and asks the browser to print fills, which it otherwise leaves out.
7. **A cell you may not edit is no longer filled grey.** For a Viewer the fill striped the whole table. `aria-readonly`, the
   pointer, and the reason on hover, double-click and F2 carry the state, as they already did.

**Unchanged:** what can be edited, dragged, sorted or resized; keyboard; the logic diagram.

## 4. Left out

- Names are still cut short on a small laptop, where the table has the least room.
- The legend panel describes the diagram's marks, not the Gantt's.
