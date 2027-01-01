# Area 3: logic diagram, drawing and linking

Reviewed 2027-01-01 on the development copy (`dev` after #1478), in Chromium.

**The owner's choice (2027-01-01):** fix 1 to 15, all but 16, in one pull request on `claude/app-review-diagram`. Draw 4
(editing a link) and 11 (a smaller button area) for approval before building them. Every button stays visible (the owner,
2026-12-30).

## What was done

- As Planner on blank plans, on a fresh import of the 16-activity plan and on the one of 2,175 activities, at 1280 × 800,
  1440 × 900 and 1920 × 1080 (not every step at every size). As Contributor and Viewer: dragging, deleting and
  double-clicking.
- Drawing tasks by dragging and by one click, over a weekend, before the data date, over another bar and with no name.
  Both milestones and a level of effort.
- Linking by two clicks; the same link twice, a loop, an activity to itself. Changing a type and a lag. Linking in sequence
  was opened and not finished.
- Moving, changing lane, resizing both ends, dropping on another bar, Escape during a drag, dragging to the edge. The
  quick card. Alt and Shift with the arrow keys.
- Selecting several with a box and with Ctrl; moving them together; copy, paste, duplicate; delete and undo; redo.
- Dissolving a summary and undoing it. Turning a task of no duration into a milestone. Follow logic, for one bar.

## Leave alone

- Drawing is quick: press Add, drag, type a name, Enter. The tool stays on for the next one, and a click away keeps a
  half-typed name.
- A bar drawn over another moves to a free lane and says so. Nothing can be drawn before the data date.
- Every link mistake was refused and nothing was lost. Escape cancels a drag.
- Moving a bar before its logic allows leaves it there, counts a conflict and offers Follow logic.
- Undo and redo name each step and put links back. Dissolve says what will happen, and undo restores it.
- The quick card, the keyboard steps and Make milestone all worked. Contributors and Viewers cannot move or delete anything.

## Findings

Help: how much fixing it would help. Size: S under half a day, M about a day, L several days, as rough guesses.

| #   | Finding                                                     | Help | Size | Kind        |
| --- | ----------------------------------------------------------- | ---- | ---- | ----------- |
| 1   | On a large plan, the fourth edit in a minute is refused     | High | M    | Fault       |
| 2   | Dragging a bar leaves another one selected                  | High | S    | Fault       |
| 3   | Dragging a boxed selection moves nothing                    | High | S    | Fault       |
| 4   | A link cannot be changed on the diagram                     | High | L    | Missing     |
| 5   | With Link on, dragging bar to bar moves the diagram instead | High | M    | Improvement |
| 6   | A level of effort stops short of its finish                 | Med  | M    | Fault       |
| 7   | The label while drawing says 14 days and makes 10           | Med  | S    | Fault       |
| 8   | Undo moves the whole view                                   | Med  | S    | Improvement |
| 9   | A bar dragged to the edge does not scroll the diagram       | Med  | M    | Missing     |
| 10  | Right-clicking a bar does nothing                           | Med  | M    | Missing     |
| 11  | The buttons for a selection take up to 29% of the diagram   | Med  | M    | Improvement |
| 12  | A level of effort is never asked for a name                 | Med  | S    | Fault       |
| 13  | After a resize, a screen reader is told the wrong dates     | Med  | S    | Fault       |
| 14  | Link refusals use jargon and name nothing                   | Low  | S    | Improvement |
| 15  | Select, then Ctrl+A, highlights the page's text             | Low  | S    | Fault       |
| 16  | Deleting an activity does not say its links go too          | Low  | S    | Improvement |

1. **On a large plan, the fourth edit in a minute is refused.** Each edit reads the whole activity list again, up to three
   times, at 22 requests a time; the server's default limit is 100 a minute for each kind of request. Five nudges of one
   bar over about ten seconds: 108 list reads, seven refused, one move lost. The planner was told "This plan changed since
   you opened it — your move wasn't applied", though nobody else was there. Opening such a plan several times in a minute
   hits the same limit and leaves the diagram blank. The live setting was not looked at.
2. **Dragging a bar leaves another one selected.** Select Dig, then drag Roof. The buttons still act on Dig: Delete asked
   to delete "Dig". After a move that breaks logic there can be two Follow logic buttons, for two different bars.
3. **Dragging a boxed selection moves nothing.** Press Select, draw a box round three bars, drag one. Select is still on, so
   this draws a new box: the three are dropped and nothing moves. A screen reader has just been told that dragging moves
   all three. Selected with Ctrl and the tool off, the same drag works.
4. **A link cannot be changed on the diagram.** Clicking, double-clicking and right-clicking one do nothing. Changing a lag
   is: click the bar, Logic, Edit, type, Save, Close, in a window over a window that covers the plan.
5. **With Link on, dragging bar to bar moves the diagram instead.** No link and no message. Two clicks work, but no line
   follows the pointer after the first.
6. **A level of effort stops short of its finish.** Spanned from Dig to Walls, which finishes 22 January where it was placed,
   it ended on 8 January. It appears to use the finish Walls would have if nobody had placed it.
7. **The label while drawing says 14 days and makes 10.** "18 Jan – 31 Jan · 14d" became 10 working days, ending 29 January.
   The label counts weekends.
8. **Undo moves the whole view.** Undoing a move slid the diagram 337 px sideways with the bar already in sight, so the next
   thing to click is somewhere else.
9. **A bar dragged to the edge does not scroll the diagram.** Held there for a second and a half, nothing moved.
10. **Right-clicking a bar does nothing.**
11. **The buttons for a selection take up to 29% of the diagram.** At 1280 × 800 they fill three rows and take 76 px of its
    562; with a message under them, up to 164. (Known since the map was made.)
12. **A level of effort is never asked for a name.** Everything else is. Typing a name anyway works the diagram's shortcut
    keys: typing "Site management" made a task called "agement".
13. **After a resize, a screen reader is told the wrong dates**: "Roof now 04 Jan to 12 Jan" for a bar on 25 January to
    2 February. Not shown on screen.
14. **Link refusals use jargon and name nothing**: "This dependency would create a cycle in the schedule", for a loop and for
    an activity linked to itself alike.
15. **Select, then Ctrl+A, highlights the page's text** instead of the activities, and Delete then does nothing.
16. **Deleting an activity does not say its links go too**, and a chain is left broken in the middle.

## Not tested

- Touch, a screen reader, Firefox and Safari. Finding 13 was read from the page, not heard.
- Dragging the lag mark on a link, which the code supports. Follow logic for the whole plan. The list of recent edits.
- Two people drawing at once: only one can hold the editing control.
