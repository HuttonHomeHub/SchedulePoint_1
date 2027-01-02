# Area 4: logic diagram, reading and tidying

Reviewed 2027-01-02 on the development copy (`dev` after #1478, with #1479 on top), in Chromium.

**The owner's choice (2027-01-02):** fix all fifteen in one pull request on `claude/app-review-reading`. Drawings approved the same day: 3 = A, Fit squeezes every row
on screen and a click opens one at reading size; 11 = A, one narrow column under the View button (`~/sp-ux/serve/reading.html`).

## What was done

- As Planner on a 10-activity plan made for it (float, a constraint, two conflicts), the imported plan of 19 and the one of
  2,175, at 1280 × 800, 1440 × 900 and 1920 × 1080 (not every step at every size). As Contributor and Viewer: which tools
  are offered, and the View panel.
- All five zoom presets, in, out, fit, the wheel, to selection; today, a date, one far off the plan; panning off the plan;
  the minimap.
- Every View switch that was not shaded; the three colourings; the late-start overlay; the legend.
- Search, both filters, critical only, next conflict, isolate, float paths.
- Arrange: Tidy and Re-layout applied and undone on the small plan, read and cancelled on the large one.
- Swimlanes by hand: set up, move three activities in, rename, delete, undo, reload.
- Leaving and coming back: reload, another page, the Gantt.

## Leave alone

- The zoom buttons, the wheel, today, a date and the minimap do what they say. Every View switch tried had an effect.
- Search steps through matches with Enter and brings each into view. Next conflict selects each and says why it conflicts.
- Arrange states what each choice would do before it is chosen, and undo puts it back.
- Swimlanes are easy to set up, survive a reload, and their deletion says what happens to the work and can be undone.
- Selecting a bar on the large plan showed its buttons at once.
- Viewers and Contributors have all the reading tools and none of the editing ones.

## Findings

Help: how much fixing it would help. Size: S under half a day, M about a day, L several days, as rough guesses.

| #   | Finding                                                                | Help | Size | Kind        |
| --- | ---------------------------------------------------------------------- | ---- | ---- | ----------- |
| 1   | Isolate, critical only, filter and search barely make things stand out | High | M    | Fault       |
| 2   | The diagram forgets how it was left                                    | High | M    | Missing     |
| 3   | Fit to plan shows a tenth of a large plan                              | High | M    | Improvement |
| 4   | Pointing at a bar does not say what it is                              | High | M    | Missing     |
| 5   | On a large plan, clearing a few overlaps moves nearly everything       | Med  | M    | Missing     |
| 6   | Links run through names and dates                                      | Med  | L    | Improvement |
| 7   | Colour by total float paints finished work and summaries red           | Med  | S    | Fault       |
| 8   | The WBS band cannot be read on a large plan                            | Med  | M    | Fault       |
| 9   | The conflict mark on a bar is too small to see                         | Med  | S    | Improvement |
| 10  | Zooming in by a preset lands away from the work                        | Med  | S    | Improvement |
| 11  | The View panel hides what it changes                                   | Med  | M    | Improvement |
| 12  | Scrolled off the plan, the page is blank                               | Low  | S    | Missing     |
| 13  | When nothing matches, nothing on screen says so                        | Low  | S    | Fault       |
| 14  | The legend lists every mark, used or not                               | Low  | S    | Improvement |
| 15  | Arrange says it never adds lanes, above "Lanes 1 → 3"                  | Low  | S    | Fault       |

1. Only the bar's own line fades. Names, dates, end circles and every link stay at full strength, so a path of 19 isolated on
   the large plan cannot be picked out.
2. Zoom and position are lost on a reload, on visiting another page, and on a look at the Gantt. Colouring and the View
   switches are lost on the first two (the Gantt trip was checked for zoom only). Swimlanes are kept.
3. It fits the dates only: about 13 of 127 lanes at 1920 × 1080. Nothing fits to what is isolated or filtered either.
4. Names are cut to "C…" and "Ex…" at the zoom a large plan opens at. Pointing draws an outline and the date, no name.
5. The strip says 8 activities overlap and offers Arrange. Tidy is offered up to 300 activities. Re-layout would move 1,961,
   taking overlaps from 4 to 0 and crossings from 1,332 to 1,386. (The strip's 8 and the dialog's 4 count activities and
   pairs, it appears; not confirmed.)
6. Seen on the 19-activity plan as it opens: "Decoration" and "Floor finishes" each have a link through the name.
7. A finished milestone and every summary have a float of 0 and take the "Critical / ≤ 0 days" red. Finished work stopped
   counting as critical in area 2.
8. Summaries at one level share one row, so those that overlap in time cover each other and their names collide. On the small
   plan the band is clear.
9. A dark triangle a few pixels wide, on the bar beside its start circle. Carried from area 3.
10. A preset zooms about the middle of the screen. From the whole large plan, Week landed in late July 2027 with one task in
    sight.
11. About 700 × 350 px over the diagram at 1440 × 900, and it stays open after a choice.
12. Panning or Go to date past the plan's end leaves an empty grid.
13. Search for "zzz", or Has conflict with none: everything fades, and "No activities match" is said only to a screen reader.
    The count that shows when there are matches touches the search box.
14. About 25 lines at once, over the left of the diagram.
15. Both Arrange choices took one lane to three. Re-layout says it uses no more lanes than there are now.

Also seen, too small to list: deleting a swimlane is read out as a run-together sentence ("…is no longer available. the
swimlane was deleted Focus moved to Swimlanes."), and turning on the late-start overlay pushes the diagram down 42 px.

## What was changed

| #   | Now                                                                                                                                                                  |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Everything that does not match fades, links, names and nodes included.                                                                                               |
| 2   | Each plan comes back with its zoom, place, colours and switches, after the Gantt, a reload or another page. On that device only.                                     |
| 3   | Fit shows all 127 rows as thin bars; click one to open it, or press Fit again for the dates. With something isolated or filtered, it frames that.                    |
| 4   | Pointing at a bar for a third of a second shows its name, code, duration, dates, float and progress.                                                                 |
| 5   | Arrange has Fix overlaps: 4 activities moved on the large plan, not 1,961. It adds a row there, and 143 link crossings.                                              |
| 6   | A link breaks either side of a name or date. Where a link ends at a node under a name its arrowhead can be hidden; a link too short to carry another arrow keeps it. |
| 7   | Finished work and summaries are grey, and the legend says why.                                                                                                       |
| 8   | Groups that overlap have a row each, up to six rows. On the large plan that is the plan's own line only, and the blocks stay in the diagram.                         |
| 9   | The triangle is 14 px and not 6, with a "!".                                                                                                                         |
| 10  | A preset keeps the selected bar in view, or today when the whole plan was in sight.                                                                                  |
| 11  | One column, 322 px wide and not 703. Two columns on a short window.                                                                                                  |
| 12  | "Back to the plan" appears when none of it is in sight.                                                                                                              |
| 13  | "No matches", where the count would be.                                                                                                                              |
| 14  | Only the marks this plan draws, with Show all. A large plan draws most of them.                                                                                      |
| 15  | Tidy says it adds a lane only where an overlap needs one.                                                                                                            |

Found on the way and fixed: Enter in the search box centred on an activity's calculated dates, so a placed bar could be off
screen.

## Not tested

- Touch, a screen reader, Firefox and Safari.
- Swimlanes from WBS groups or codes; dragging a bar between swimlanes.
- Levelled placement, over-allocation and Compare on diagram, which had nothing to show here (areas 7 and 10).
- Re-layout carried out on the large plan.
