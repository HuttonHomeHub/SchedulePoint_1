# Area 5: the Gantt

Reviewed 2027-01-02 on the development copy (`dev` after #1479, with #1480 on top), in Chromium.

**The owner's choice (2027-01-02):** fix all nineteen in one pull request on `claude/app-review-gantt`.

## What was done

- As Planner on a 15-activity plan made for it (two stages and a sub-stage, milestones, a level of effort, all four link
  types but start to finish, lags, an active baseline), the imported plan of 19 and the one of 2,175. At 1280 × 720,
  1440 × 900 and 1920 × 1080, not every step at every size. As Contributor and Viewer: opening, the row menu, trying to edit.
- Cells: rename, empty name, durations (6, 0, "2w", "abc"), start dates in six forms, clicking away, F2, Tab, undo.
- Bars: move, stretch either end, past logic, a summary, Escape part way, undo four times.
- Row menu: insert below, indent, outdent. Closing a stage, and a reload. Table width. Sorting.
- Every View switch that was not shaded, both colourings, baseline, late-start overlay, legend, search, critical only, go to
  date, the zoom buttons, and the toolbar's Add, Link, Select and Arrange.
- The logic pane: reading, following a name, folding, Edit links.

## Leave alone

- Moving and stretching bars, Escape, undo, and a summary saying why it will not move.
- Stage bands, colours and critical marks. Renaming and changing a duration in the table.
- The logic pane's layout, its links to other activities, and folding.
- Closed stages and the table width are remembered. The large plan zooms and searches quickly.
- People who cannot edit are told why when they try.

## Findings

Help: how much fixing it would help. Size: S under half a day, M about a day, as rough guesses.

| #   | Finding                                                             | Help | Size | Kind        |
| --- | ------------------------------------------------------------------- | ---- | ---- | ----------- |
| 1   | Zoom and Fit do nothing when a plan is opened straight in the Gantt | High | S    | Fault       |
| 2   | Names cannot be read on a laptop                                    | High | M    | Improvement |
| 3   | Add, Link, Select and Arrange do nothing in the Gantt               | High | M    | Fault       |
| 4   | A typed start stretches the activity                                | High | S    | Improvement |
| 5   | The reason a cell refuses is hidden behind the next row             | High | S    | Fault       |
| 6   | Clicking away throws away what was typed                            | High | S    | Improvement |
| 7   | Go to date says it jumped and does not move; no today               | Med  | M    | Fault       |
| 8   | Eleven View switches and two colourings have no effect              | Med  | M    | Fault       |
| 9   | Search and critical only barely show                                | Med  | S    | Improvement |
| 10  | The logic pane gives the wrong reason for a bar placed too early    | Med  | S    | Fault       |
| 11  | Zooming in loses the place and the month's name                     | Med  | S    | Improvement |
| 12  | The Baseline button does nothing                                    | Med  | S    | Fault       |
| 13  | An empty logic pane takes a third of a laptop's Gantt               | Med  | S    | Improvement |
| 14  | The legend describes the diagram                                    | Med  | S    | Fault       |
| 15  | Insert activity below opens the full form, cursor not in Name       | Med  | M    | Improvement |
| 16  | Link lines cross out names and have no arrowheads                   | Med  | M    | Improvement |
| 17  | Dragging a bar does not show the date                               | Low  | S    | Missing     |
| 18  | No way to close or open every stage at once                         | Low  | S    | Missing     |
| 19  | Viewers and Contributors see editing items they can never use       | Low  | S    | Improvement |

1. Opened from a link or reloaded, the chart stays at 6 px a day until the window is resized. `GanttPanel` measures its
   scroller in an effect that runs once, before the loaded chart exists. Coming from the Diagram works. Not released: `main`
   has no Gantt scale.
2. The Activity column opens about 105 px wide. Dragging the table from 474 to 641 px showed every name.
3. Add and Link light up, say "on the diagram" and "Esc to stop", and neither a click, a drag nor Escape did anything. Arrange
   opened nothing. The empty plan sends the reader to the diagram.
4. 1 Dec typed on a 6-day activity gave 66 days, and moved the plan's finish from April to June. A start after the finish is
   refused. This is ADR-0134 and ADR-0170 as decided: a typed start does what dragging the start edge does. 15/03/2027, 16/3
   and "2w" are refused.
5. `GanttCell` draws it below the field; the next row paints over it. Only its bottom border shows.
6. `onBlur` cancels. Tab saves, then focus leaves the table for the zoom buttons.
7. It announced "Jumped to 15 Mar 2027" and the chart stayed at its left edge, fitted or zoomed. Go to today is shaded as
   "Only in the diagram view".
8. The chart was compared before and after each: Labels, Dates, Feasible window, WBS band, Day, Month and Year grid, Month
   bands, Data date line, Today line, Non-working, Total float, WBS group.
9. Table text goes paler and the bars do not change. The row search goes to is not marked. Rows that do not match are also
   read out as "off the float path".
10. `why-here.ts` covers a bar placed later than its logic and not one placed earlier. The bar has no conflict mark either.
11. The left edge is kept. At three steps in no month is named, and a plan's first month never is.
12. The baseline bars and column are there whether it is on or off. The column reads "-39d early", cut short at that width.
13. About 190 px at 1280 × 720, for one sentence.
14. Carried from the Gantt work.
15. Typing "Trial holes" pressed the form's Close button at the space.
16. Seen with Logic links on, on the 15-activity plan.
17. Dropped on a weekend, the message gives the Sunday as 2027-03-21; the work starts on the Monday.
18. Each stage is closed one at a time. The large plan has over 2,000 rows.
19. Carried from area 3. Three shaded items with the same sentence.

Also seen, too small to list: the late-start overlay draws the float line after the latest dates; a start milestone's link
reads a gap of −1d while it is driving; a milestone on the first day is cut in half when the chart is fitted; a name near
the right-hand edge is left out instead of going on the bar's other side.

## What was changed

| #   | Now                                                                                                                                                      |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Zoom and Fit work however the Gantt was opened.                                                                                                          |
| 2   | The Activity column opens up to 270 px wide, within the three fifths of the box the table may take. A width the reader has set is kept.                  |
| 3   | Add puts in a row under the selected one. Link joins two rows pressed in turn. Select and Arrange are shaded: "Only in the diagram view".                |
| 4   | A typed start moves the activity and keeps its length. 05/03/2026, 5/3, 5 Mar and 2w are read, day first. Dragging the start edge still stretches.       |
| 5   | The reason is drawn over the rows below.                                                                                                                 |
| 6   | Clicking away saves. Tab saves and opens the next cell; at the end of the row it closes, so nobody is held in the table. Escape is how not to save.      |
| 7   | Both work. The date is marked for six seconds, and one the chart does not reach is said to be outside the plan's dates. Today has a line.                |
| 8   | Data date, Today and Non-working work. The rest are left out of the Gantt's View panel, and shaded where they are buttons on a wide bar.                 |
| 9   | The chart half of a row that does not match fades, and the row search is on has a line above and below.                                                  |
| 10  | "It was placed here by hand, before its logic allows", and a warning triangle beside the name of any activity with a conflict.                           |
| 11  | Zoom keeps the selected bar in the middle, or what was there. The month's name stays in view, and a plan's first month is named.                         |
| 12  | The button shows and hides the bars and the column, and is the same switch as the diagram's. **A plan's baseline is therefore off here until it is on.** |
| 13  | One line until something is selected.                                                                                                                    |
| 14  | The Gantt's own key, listing what the chart is drawing.                                                                                                  |
| 15  | A row with its name ready to type. It stays under the row it came from until the sort changes, and is given no start, so its links place it.             |
| 16  | Names sit on top of the lines, which have arrowheads and leave from the end the link's type names. They were all drawn finish to start before.           |
| 17  | The dates and length are beside the bar while it moves. The message names the working day it lands on.                                                   |
| 18  | One button in the Activity heading. An address can say "all but these", so it is remembered on a plan of any size.                                       |
| 19  | Left out of their menus.                                                                                                                                 |

Fixed on the way: a bar drawn at its latest dates no longer has float after it.

## Not tested

- Touch, a screen reader, Firefox and Safari. Two people in the Gantt at once.
- Printing (area 8). The Swimlane, Predecessors and activity code columns. Typing a finish date.
