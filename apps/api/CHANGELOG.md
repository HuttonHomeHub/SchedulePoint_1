# @repo/api

## 1.7.0

### Minor Changes

- [#1470](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1470) [`7d42229`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7d4222928b2d02086f55fda8b88b7233105d0dd0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A project's list of plans now shows when each one finishes and how that compares with its baseline. A client's list of projects shows how many plans each has, their latest finish, and how many are running later than their baseline.

## 1.6.2

### Patch Changes

- [#1443](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1443) [`996d833`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/996d833feb0fb4e2b3e851b232665ed210b6ad47) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Dependency updates: nestjs-pino 5.3.2, react-hook-form 7.93.0, lucide-react 1.89.0, @tanstack/react-virtual 3.14.32 and @hookform/resolvers 7.0.12. No change in behaviour is intended.

- [#1461](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1461) [`5af780c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5af780cb61ec287a56f8d61afb246de06538d345) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Dependency updates: NestJS 12.7.6 (with @nestjs/config 12.1.2, @nestjs/swagger 12.2.0 and @nestjs/terminus 12.2.1), helmet 9.0.0, better-auth 1.7.32, @tanstack/react-router 1.172.1, @tanstack/react-query 5.108.9, @tanstack/react-virtual 3.15.4, react-hook-form 7.94.0, @hookform/resolvers 7.0.29, lucide-react 1.96.0 and fast-xml-parser 5.12.2. No change in behaviour is intended.

## 1.6.1

### Patch Changes

- [#1435](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1435) [`8523763`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8523763a7c5ca8818870d7c78804c322d145ebf3) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Dependency updates from December 2026: better-auth 1.7.29, the NestJS 12.6 group, nodemailer 10.6.3, @tanstack/react-query 5.108.4, lucide-react 1.83.0, @hookform/resolvers 7.0.10, tailwind-merge 3.7.3 and fast-xml-parser 5.12.1. No change in behaviour is intended.

## 1.6.0

### Minor Changes

- [#1404](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1404) [`c8e1fa3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c8e1fa33e80f6e350dae9287d39deb6fa969cb01) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A new public endpoint, `POST /api/v1/password-reset/check`, tells the password-reset page whether an emailed link can still be used. It never uses the link up and answers the same way whether the link was spent, expired or never existed.

### Patch Changes

- [#1404](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1404) [`c8e1fa3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c8e1fa33e80f6e350dae9287d39deb6fa969cb01) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The automatic emails (invitation, confirm your email, reset your password) now look like SchedulePoint: a dark header with the logo, a card with a clear button, and the link written out underneath in case the button does not work. A plain-text copy still goes with each one. The wording and links are unchanged, except that the emails now say the link lasts "an hour" to match the screens.

## 1.5.0

### Minor Changes

- [#1370](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1370) [`74cf99c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/74cf99c796f0e13d1579221e655c6a7a36b01b2b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add endpoints that let a person with a confirmed address see and accept invitations sent to it.

### Patch Changes

- Updated dependencies [[`74cf99c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/74cf99c796f0e13d1579221e655c6a7a36b01b2b)]:
  - @repo/types@0.46.0

## 1.4.0

### Minor Changes

- [#1368](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1368) [`755d4c5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/755d4c52348840961ce0bc5134c03ec430d0969f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The baseline variance read reports how far the plan's finish has moved, in working days.

### Patch Changes

- Updated dependencies [[`755d4c5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/755d4c52348840961ce0bc5134c03ec430d0969f)]:
  - @repo/types@0.45.0

## 1.3.1

### Patch Changes

- [#1366](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1366) [`ab2bb37`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ab2bb374ed3614549528461bd696fbda26f6d4ad) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Compare revisions and the health check now show durations, leads and lags in working days and hours (for example "2d 4h" or "lag of 1d") instead of minutes.

## 1.3.0

### Minor Changes

- [#1352](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1352) [`8cf4ed8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8cf4ed8083d8446517b35c11115c01f9f3fb7503) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Withdraw a pending request for control of a plan. A planner who asked for the pen can now take the
  request back; it clears only their own request and leaves the current holder's pen untouched.

## 1.2.0

### Minor Changes

- [#1327](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1327) [`7888f7b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7888f7b751a6e65f95b90833eda4c53dda93e75d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A refused progress save now says which date field it refused and, for an actual date after the plan's data date, what the data date and the latest actual date are.

## 1.1.1

### Patch Changes

- [#1297](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1297) [`8ee9c0a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8ee9c0a4a0607fd86fb6b69b3004976cc88ced71) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The boot database check now refuses a `DATABASE_URL` whose `schema` parameter names anything other than `public`
  (reason `other_schema`, the usual three-line refusal, nothing read or written). The check reads the `public` schema
  only, so a pre-1.1 database living in another schema used to read as an empty one and be accepted as fresh. The
  shipped compose files use `schema=public` and are unaffected.

## 1.1.0

### Minor Changes

- [#1292](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1292) [`1deffb7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1deffb7ebe5d5f3799c751d9620b6fa085729e84) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - SchedulePoint 1.1.0 — the first public release. **Needs a fresh, empty database**: this version refuses to start on
  a database made by 1.0 or earlier and leaves it untouched. Follow `docs/guides/start-fresh-on-1-1.md`.
  
  What changed (ADR-0215): the database history is one clean starting point; code that only existed for data saved by
  older versions is gone, along with the published fields, values and export columns that could no longer occur (the
  placement-migration report route, five organisation-export columns and three record files — the export format is
  now 3.0), recorded as a one-time exception to ADR-0190 because nothing outside SchedulePoint uses them; and every web
  feature switch is retired (each was already on in every published image). Going back to 1.0 means restoring the old
  database volume or the backup taken first — pinning the image tag alone does not cross this release.

## 1.0.0

### Major Changes

- [#1279](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1279) [`fd3195a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fd3195adb80fcb63f5afd5fbf5742dace09e64d6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - SchedulePoint 1.0. From this release, the web API under `/api/v1`, the file formats SchedulePoint writes and reads
  (including the organisation export and the SchedulePoint layout field inside exported schedules), and the operator
  settings in `.env.example` and the Docker Compose files are a promise: a change that breaks any of them moves the
  first version number (ADR-0190, `docs/RELEASE_1_0.md`). This release changes no behaviour; it is the version number
  and the promise. What 1.0 knowingly ships without is listed under "Known limits at 1.0" in `docs/RELEASE_1_0.md`.

## 0.106.0

### Minor Changes

- [#1277](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1277) [`d831d3b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d831d3b18f7604f8bc553d8d3f54c71be52676d7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Float is now compared in working minutes, so changing how long a working day is no longer shows as float movement against a baseline or between two plans. Compare revisions reads "Float down 2 days (16 h)" (days on the earlier revision's plan working day, with the exact hours beside), "Float unchanged" only when nothing moved, and "Float movement unknown" where it cannot tell; a quiet note says how many activities' float could not be compared. The activities table's Total float variance column and the "Criticality changed" change list follow the same rule. A baseline captured before this release, and a plan not recalculated since, show the unknown reading until recalculated or replaced.
  
  API: each moved row of `revision-compare` and `cross-plan-revision-compare` gains `fromTotalFloatMinutes`, `toTotalFloatMinutes` and `floatMovementMinutes`, and its `fromTotalFloatDays`, `toTotalFloatDays` and `floatMovementDays` are now derived from them on `dayFactorMinutes` (null where a side has no minutes). Both responses gain `floatNotComparableCount`. The baseline variance read gains `floatVarianceMinutes` per row and `floatNotComparableCount` in `meta`, and `floatVarianceDays` is re-derived from minutes. The organisation export is format 2.5 (two appended `totalFloatMinutes` columns).

- [#1275](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1275) [`f159db6`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f159db64834fdca0ccac87f91a3a8633e714630d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Breaking: the four deprecated date fields on each moved row of the revision comparison (`criticalPath.entered[]` and `.left[]` of `revision-compare` and `cross-plan-revision-compare`) are removed. `fromEarlyStart`, `toEarlyStart`, `fromEarlyFinish` and `toEarlyFinish` carried the same values as `fromStart`, `toStart`, `fromFinish` and `toFinish`, which stay. A program that still reads the old names must read the new ones.

### Patch Changes

- [#1274](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1274) [`19f7ff0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/19f7ff032ebe9ab310ec408c3b404620baa2e8a2) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update body-parser to 2.4.0, which fixes a denial-of-service advisory on API request parsing.

## 0.105.0

### Minor Changes

- [#1267](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1267) [`5ab4811`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5ab4811ce9ac8c7f21a2c9fc37dcb42b4360c242) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Organisation export format 2.4: each activity now carries the exact working instant behind its placed and late dates, and each plan says when those instants were written. Nothing is renamed, so a reader written for 2.3 reads 2.4.

- [#1269](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1269) [`204c5f7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/204c5f7f98ab99cfe75f217ca11b74459b2df697) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Linked plans now give the dates the same logic gives in one plan. Where two plans meet at a milestone next to weekend work, or at work that finishes part-way through a day, the downstream work starts when the upstream work actually hands over, and the upstream work keeps the float it has in one plan. Some downstream dates move earlier and some upstream work regains float. One case moves later: a hand-placed finish milestone upstream now hands over at the end of its typed day, as it does in one plan. Linked plans are recalculated once, upstream first, when the update starts, so the corrected dates appear without anyone pressing recalculate.

### Patch Changes

- [#1261](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1261) [`68c4391`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/68c43916de34a51c2e2013315ecf67a383259e47) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An import now says so when a resource matched by code keeps the library's rate or capacity because the file's differs, and stays quiet when they agree.

- [#1260](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1260) [`dc6b7e7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dc6b7e722b85734eb524f53ce60892408b0c5057) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Make the MSPDI import report say that a calendar an imported resource holds goes to the shared organisation library, instead of saying every calendar was created in the project.

- [#1269](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1269) [`204c5f7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/204c5f7f98ab99cfe75f217ca11b74459b2df697) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A constraint dated so far ahead that the schedule cannot hold the resulting date is now refused with a clear `SCHEDULE_DATE_OUT_OF_RANGE` message (HTTP 422) instead of an opaque server error.
- Updated dependencies [[`dc6b7e7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dc6b7e722b85734eb524f53ce60892408b0c5057)]:
  - @repo/interchange@0.16.2

## 0.104.0

### Minor Changes

- [#1257](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1257) [`59522ea`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/59522eab42d660b282fa6a625061b0d3146076e9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add `GET /api/v1/staff/crash-reports`, the staff read of reported screen crashes, newest first with a cap-reached flag and a seven-day count.

- [#1256](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1256) [`ffd8a88`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ffd8a8868cbe22c3cb42b81d64958b3f925675f5) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An import no longer creates a calendar that only reused resources would hold. When a re-imported file's crews are already in the library, the library crew is used as it is and the file's own calendar for it is not added to the shared organisation library; the review report says the calendar was not created, and whether the file's working week differed.

### Patch Changes

- [#1244](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1244) [`fac2fe6`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fac2fe6052bbe079babf6389c284f39017c45168) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A start milestone or zero-duration task that follows a cross-plan link now starts at the instant the link gives it, as it does in one plan, instead of being moved to its own calendar's next working minute. A start milestone on a weekend calendar after weekend work in another plan no longer pushes the weekday work after it a week late. Plans with such a link are recalculated on their next recalculation.

- [#1240](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1240) [`d473b18`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d473b18ad72887fdead6dbb3d4c8afaf36ae39b6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The redundant-links health check now also lists a link whose other route passes through an activity that starts together with the next one, when that activity shares the first activity's calendar. Removing the link was already shown to change no date or float; the check was withholding it.

## 0.103.4

### Patch Changes

- [#1230](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1230) [`5c81547`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5c815472960dc7d99d413cdaad9113c93cd6a72d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A note added at the same moment its activity or plan is deleted is no longer saved under the deleted item; the request now answers "not found" instead.

## 0.103.3

### Patch Changes

- [#1223](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1223) [`38bfa27`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/38bfa270f2a816763a1cc5d731d2b02195c4e8e0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An export now says when it leaves out a plan's codes. A P6 (XER) or MS Project file does not carry codes yet, and a plan whose swimlanes are made from a code is written as having no swimlanes; until now the export report said nothing about either. It now names how many code types were left out and which code the swimlanes come from. The exported file itself is unchanged.
- Updated dependencies [[`38bfa27`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/38bfa270f2a816763a1cc5d731d2b02195c4e8e0)]:
  - @repo/interchange@0.16.1

## 0.103.2

### Patch Changes

- [#1212](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1212) [`bceae2e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/bceae2ebb0fdaa4b15f61f8bb7efa6ec909ece4a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Activities can be created with codes, and code writes and lane writes are ready for swimlanes drawn from a code.

- [#1214](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1214) [`19fc706`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/19fc706f0cedad1264d9873014b30d9fdb492656) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A plan's swimlanes can come from a code, and such a plan can be baselined. Plan responses carry a new
  `swimlaneCodeTypeId`.

- [#1218](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1218) [`afed942`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/afed94293ad2476ab717770a75d3dae94121eaa9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Comparisons draw removed work in its code swimlane, and guests see swimlanes drawn from a code by name. When swimlanes are made from a code, a comparison against a baseline taken under the same code draws removed work in the band and lane it held; against a baseline taken under another code, or before codes existed, it counts what it cannot place, as it always has. A share link to such a plan shows the bands by name, with "No" and the code's name last, and never the codes themselves. The test catalogue gains a plan with 101 values in use, to prove a code with more values than a swimlane can draw is refused.
- Updated dependencies [[`b70af2a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/b70af2ac13609a644640c437d814f38fc059e541)]:
  - @repo/layout@0.2.1

## 0.103.1

### Patch Changes

- [#1204](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1204) [`5888d41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5888d41b5da7101224b7cc44462c7f0582d7d3cd) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Codes load a code's values when they are needed, so the Codes window opens quickly even on a plan at the limits.

## 0.103.0

### Minor Changes

- [#1198](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1198) [`9f3396a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f3396acc39790f35b07fd8034fb8b0ea89d4ee7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Adds the API for a plan's P6 activity codes. A plan can now hold code types (Area, Trade) with their values, and a planner holding the pen can add, rename, reorder, delete and restore them under `/plans/:planId/code-types` and `/code-values`, up to 100 types per plan and 1,000 values per type. `PATCH /plans/:planId/activities/codes` sets or clears a value on many activities in one write, and the activity list gains a per-page `codes` field that is left out entirely when the plan has no code type, so plans that never use codes answer exactly as before. Deleting a code type or value, and restoring one, is recorded in the audit log, and setting a value is recorded in the activity's history. Nothing in the screens uses these yet.

### Patch Changes

- [#1199](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1199) [`f301584`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f30158422a80c70130c91412de54526b2c5382d2) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Deleting a plan, project or client now takes its code types and values with it, and restoring brings back exactly those, leaving any type or value that was deleted on its own earlier still deleted.

- [#1196](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1196) [`6d07a31`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6d07a31a787542d54cb9ec491b56e1fbdfbf4996) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Adds the database tables that will hold a plan's P6 activity codes, and lets a baseline remember each activity's code for the code its swimlanes are drawn from. Nothing uses them yet, and nothing changes for existing plans or baselines; the update adds well under a second to the first start after it. The organisation export (format 2.3) lists the new files, `code-types`, `code-values`, `code-value-assignments` and `code-swimlane-lanes`, which are empty until codes can be created, and a permanent delete of an expired plan now removes its codes with it.

- [#1200](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1200) [`cba92dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cba92dc25d6c4f296a4073bd3f6c44de97861433) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add a coded seeded plan to the test catalogue (`capability-codes`: three activity-code types, eight
  activities, every state of "no value"), created through the public code routes, with a REST-level
  end-to-end test that reads it back.

- [#1201](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1201) [`93d703f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/93d703ff69e01edfe26247bf997bcda4b3cb4a8d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A swimlane name containing a line or paragraph separator or an interlinear annotation mark is now refused with a validation error instead of failing with a server error.

## 0.102.2

### Patch Changes

- [#1190](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1190) [`ad52ea7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ad52ea7fd99f2c4d1a38c159243512a085153c11) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Creating a dependency can no longer land a live link on an activity, or in a plan, that was deleted while the request waited for the plan lock.

- [#1193](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1193) [`40c3bae`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/40c3bae1788f92ea2f5c0109ef1c85a871b6ea52) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a Primavera P6 file that carries activity codes now says so in the import report: the Dropped section names the code types in use and counts the values set on activities, instead of leaving them out without a word. The codes themselves are still not kept.

- [#1188](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1188) [`c8af199`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c8af1998033a90c8d16ce0235d82431b601a2b8c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Creating a plan can no longer bind the organisation's Standard calendar while that calendar is being deleted, and it no longer binds an archived or project-scoped calendar named Standard.

- [#1194](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1194) [`12f532b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/12f532b57c8af1e6734e21eeded31af7611a4a9d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Prepares the database for swimlanes drawn from activity codes; nothing changes for existing plans. The organisation export is now format 2.2, which only adds the new swimlane source to the list of values a plan or baseline may hold.

## 0.102.1

### Patch Changes

- [#1179](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1179) [`4c26208`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4c2620898ef539e3946528f623e02adf3f6ce678) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Routine update of the sign-in library to 1.7.12. It carries security fixes for sign-in methods SchedulePoint does not use (social and single sign-on, web tokens); email-and-password sign-in works as before.

- [#1183](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1183) [`3657047`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3657047909b755a3171b5da12031fe9a8891dea6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update the web-server library (express) to 5.3.0. Nothing about how the API behaves changes.

- [#1175](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1175) [`909fded`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/909fdedee8315aca35a0d2f6972f8dae4107c44d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Routine update of the server framework (NestJS) to 12.2.0 and its API-docs module to 12.0.3. Nothing a planner sees changes.

- [#1182](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1182) [`60824b3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/60824b36dbe334b4a8a789da0bea6ba3f30e1d8c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update the email-sending library (nodemailer) to 10.2.1. Nothing about how mail is sent changes.

## 0.102.0

### Minor Changes

- [#1168](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1168) [`13025e4`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/13025e452727b647fe7003c9b7e4ab784beec33b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a schedule into a project now reuses an existing calendar when a copy would differ only in its name, instead of creating `<name> (imported <date>)` every time. The calendar must be active, unarchived, in the same tier and project, carry the file's name or the importer's own variant of it, and match in hours per day, weekly shifts and exceptions (dates, windows and labels). The review report names each reuse as a repair, and the `interchange.imported` audit event records `calendarsReused`. A calendar that differs in anything, or is archived, is still created as before. See ADR-0208.

- [#1171](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1171) [`1ca4c14`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1ca4c147212fbf4c133f51814be6705c3b693b4e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A milestone between weekend or shift work and weekday work now stays where its logic puts it, instead of
  being pushed onto its own calendar. A milestone or zero-duration task no longer pushes the weekday work
  after it a week, and no longer charges the work before it a false negative float. Every plan with a
  milestone or zero-duration task (or linked across plans to one) is recalculated once, the first time this
  release starts, so dates, float and criticality change on plans nobody has edited. What moves:
  
  - A finish milestone after weekend work on a weekday calendar reads the Sunday the work ends, early and
    late, where it read the Friday before the work started.
  - Weekday work after such a milestone starts the next working morning, not the week after.
  - The weekend work before it carries no negative float, and the weekday work before that has the float it
    has earned.
  - A constraint, placement or external date on a finish milestone no longer pushes a successor on another
    calendar a calendar period; a Friday placement after Sunday work is flagged as earlier than logic allows.
  - A finish milestone placed on a Sunday, including one an earlier release moved there, reads Sunday where
    it read the Friday before; a diamond drawn on the diagram moves to the end of that Sunday.
  - A successor of a finish milestone through an elapsed (24-hour) lag can start earlier, because the lag now
    counts from the moment the work ended.
  - Plans linked across plans match the same plan built as one.
  
  A baseline captured before this release shows the correction as variance on the affected milestones and the
  activities around them; frozen baseline dates are never rewritten. If you roll the application back, follow
  "Rolling back past the milestone cross-calendar release" in `docs/DEPLOYMENT.md`.

- [#1173](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1173) [`a09ffc7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a09ffc7fcf6a9ed80c996411411d650bcb6b6566) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Exporting a plan to P6 XER or MS Project XML now includes its activity notes. Soft-deleted notes, and notes on deleted activities, are left out; plan-level notes are counted in the export report rather than written. The export report header gains the notes count.

- [#1173](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1173) [`a09ffc7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a09ffc7fcf6a9ed80c996411411d650bcb6b6566) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a P6 XER or an MS Project file now brings its activity remarks across as activity notes. They are written in the same transaction as the plan, are authored by the person who imported (so only they can edit or delete them), and are removed with the plan if the import cannot finish. The import report gains a `mapped.notes` count, and the audit entry for an import records `noteCount`.

- [#1172](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1172) [`206b3e3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/206b3e3d491dde4ec5fa5a5e3ba70f47a885055f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Two new calendar endpoints back clearing a project's leftover calendars. `GET /organizations/:orgSlug/projects/:projectId/calendars/unused` lists the project's own calendars that no active plan, activity or resource uses, with the deleted plans and activities still pointing at each. `POST /organizations/:orgSlug/calendars/bulk-delete` deletes up to 200 at once, all or nothing, under the single delete's permission and in-use rules; each calendar goes to Recently deleted in its own batch with its own audit event and can be restored alone. See ADR-0208.

### Patch Changes

- [#1164](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1164) [`095c85c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/095c85c1018831038bee213554c45df0b65fe1e4) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Creating an activity can no longer land under a plan that is being deleted at the same moment.
- Updated dependencies [[`a09ffc7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a09ffc7fcf6a9ed80c996411411d650bcb6b6566), [`a09ffc7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a09ffc7fcf6a9ed80c996411411d650bcb6b6566)]:
  - @repo/interchange@0.16.0

## 0.101.1

### Patch Changes

- [#1150](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1150) [`340b777`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/340b7772387020a781ea7391ffa397e85f8d3cfa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Swimlanes gate pass. When a plan's swimlanes follow its WBS, the note above the Activities table and
  the Gantt's Swimlane cell now say how to move an activity (file it under another summary in
  Breakdown), and the table's note is hidden on narrow screens where the column is. The API
  documentation now gives the swimlane list's real default page size (100) and the order in which a
  swimlane request is refused.

## 0.101.0

### Minor Changes

- [#1147](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1147) [`d39706a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d39706a659485e92abd30b2c238d8b7e8b8dbb95) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Exporting a plan as XER now includes its swimlanes: the export reads the plan's active swimlanes and the lane each activity holds inside its swimlane, so importing the file into another project restores them under "restore layout". A plan without swimlanes exports as before.

### Patch Changes

- Updated dependencies [[`d39706a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d39706a659485e92abd30b2c238d8b7e8b8dbb95)]:
  - @repo/interchange@0.15.0

## 0.100.0

### Minor Changes

- [#1146](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1146) [`0341339`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/03413390d789a46cb183570204e4a6e00f50b56e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A shared plan link now carries the plan's swimlanes. The shared plan view lists them (name only, in order), and each shared activity says which swimlane it is drawn in and its lane there, worked out by the same rule the planner's own diagram uses. The planner's raw swimlane assignments, the plan's swimlane source and any WBS settings are not shared. This applies to every link already issued; a plan whose swimlanes follow its WBS is still shared without them.

- [#1144](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1144) [`d095060`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d0950605bd232957d3d9e6b9d6ae58e4a2825d06) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a SchedulePoint XER that carries swimlanes now restores them. With "Restore the SchedulePoint layout" on (the default), the new plan gets the swimlanes by name in the file's order, the plan's swimlane source, each activity's membership, and a lane for every member inside its swimlane (a lane the file carried is kept; the rest are packed within the swimlane). Names are held to the same rules as a swimlane made by hand, spellings that differ only by case are merged, at most 100 are kept, and anything refused is counted in the report, which also gains `swimlanes` and `swimlaneMembers` counts. No SchedulePoint release writes these fields yet, so only a hand-edited file carries them.

### Patch Changes

- Updated dependencies [[`d095060`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d0950605bd232957d3d9e6b9d6ae58e4a2825d06)]:
  - @repo/interchange@0.14.0

## 0.99.1

### Patch Changes

- [#1129](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1129) [`ee8ff7b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ee8ff7b314da9996d5542c7d6ca44d9b16594973) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix the swimlane lane write in `PATCH …/activities/positions`: a row's `swimlane.swimlaneId: null` now clears the activity's membership ("No swimlane") and stores the lane against that basis, where it was silently ignored; and a member whose swimlane has been deleted can have a lane written (as "No swimlane", keeping its remembered swimlane for a restore) instead of failing the whole batch with 404.

## 0.99.0

### Minor Changes

- [#1123](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1123) [`888f5a1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/888f5a11d011fa91af5229288e23cd6cef83aa85) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A plan can now say where its swimlanes come from, and an activity can be placed in one. The plan update takes `swimlaneSource` (none, hand-made or WBS) and a WBS level of 1 to 3. Activity create and update take `swimlaneId`, and the batch lane-position write takes an in-swimlane lane per activity; the server works out which swimlane or WBS group the lane belongs to. Every activity response now carries its `swimlaneId` and its stored `swimlaneLanes`. Moving an activity into another swimlane appears in its change history. Nothing in the web app uses them yet.

- [#1119](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1119) [`315e95c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/315e95cd47aca85d89f765696e180aa98fb02e3d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The organisation export is now format 2.1. It gains three files, `swimlanes`, `activity-swimlane-lanes` and `baseline-activity-swimlane-lanes`, and seven columns at the end of existing files: `plans.swimlaneSource`, `plans.swimlaneWbsLevel`, `activities.swimlaneId`, `baselines.swimlaneSnapshotLevel`, `baselines.swimlaneSource`, `baselines.swimlaneWbsLevel` and `baseline-activities.swimlaneId`. Nothing existing is renamed or changed, so a reader written for 2.0 still reads it. A new baseline now freezes the plan's swimlanes with the rest of the snapshot (`swimlaneSnapshotLevel` is `FULL` on it, `NONE` on every earlier baseline), so a later comparison can place work that has since been removed. Permanently clearing out a deleted client, project or plan now also removes its swimlanes, and counts their lane rows against each hourly run's budget.

- [#1121](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1121) [`6d67043`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6d670432f949779197685d7395fd8ea86d3e888e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A plan can now have swimlanes. New routes under `/plans/:planId/swimlanes` list, create (optionally after another), rename, reorder, delete and restore a plan's hand-made swimlanes. Names are unique within a plan ignoring case, a plan holds at most 100, and every write needs Planner or Org Admin and the plan's edit-lock. Deleting and restoring a swimlane are recorded in the audit log. Nothing in the web app uses them yet.

### Patch Changes

- Updated dependencies [[`888f5a1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/888f5a11d011fa91af5229288e23cd6cef83aa85), [`6d67043`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6d670432f949779197685d7395fd8ea86d3e888e)]:
  - @repo/types@0.44.0

## 0.98.1

### Patch Changes

- [#1109](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1109) [`d448c52`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d448c529a4661095d15c59aeabd55e99642a7fae) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing the same programme into one project more than once in a day no longer fails at commit with "That would duplicate an existing record". Each import's calendars now get a free "(imported date)" name.

- [#1109](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1109) [`d448c52`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d448c529a4661095d15c59aeabd55e99642a7fae) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a schedule whose plan name the project already uses is now refused at the preview, and at commit, with "A plan with this name already exists for this project." instead of the generic "That would duplicate an existing record".

- [#1107](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1107) [`886a81c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/886a81c4b35cd90d0d9e155b2b23f4e0f210ddfc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The Audit log names SchedulePoint's own work (the retention clear-out) "System" instead of "Unknown", and the clear-out preview counts whole days left rounded down, so it agrees with Recently deleted.
- Updated dependencies [[`d448c52`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d448c529a4661095d15c59aeabd55e99642a7fae), [`d448c52`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d448c529a4661095d15c59aeabd55e99642a7fae)]:
  - @repo/interchange@0.13.1

## 0.98.0

### Minor Changes

- [#1096](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1096) [`2d5aaed`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/2d5aaed910a461bb1acbf576b6c76b8635588245) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The password-reset link in the email now opens the app's own "Choose a new password" page directly, and the reset token is no longer sent to the server until you submit the new password. Links from earlier emails keep working. If a link has already been used or has expired, you are told so when you submit, with a way to request a new one.

## 0.97.0

### Minor Changes

- [#1087](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1087) [`d01ea25`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d01ea259f4b3c03b651d8a4563e73c0059faeebc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The link in the verification email now opens a page with a **Confirm my email address** button, and
  your address is only confirmed when you press it. Before, anything that merely opened the link, such as
  an email security scanner, could confirm the address for you. Links from emails sent earlier still work:
  they take you to the same page. If a link has expired, the page offers to send a new one.

## 0.96.2

### Patch Changes

- [#1076](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1076) [`9b0102c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9b0102c7e9edebc009817886666829735b61ae63) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A calendar that something in Recently deleted still uses can no longer be narrowed to a single project; the refusal says to restore that item and move it to another calendar first, instead of letting the project's later clear-out fail on it. Creating a plan or project, or importing a schedule, inside one that is being deleted is now refused cleanly, instead of leaving the new item active under a deleted parent.

- [#1074](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1074) [`d6b6af2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d6b6af2046bca1ba9ed361ea9e9c12201946b227) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Near-critical now means five working days of the activity's own calendar, so on calendars with
  shorter working days fewer activities are flagged. It used to be a fixed 7,200 working minutes, which
  is fifteen working days on an eight-hour calendar. A plan's near-critical flags and count change the
  next time it is recalculated.

## 0.96.1

### Patch Changes

- [#1063](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1063) [`84b1aae`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/84b1aae457166e271c16419d9893b994ba69cd48) Thanks [@dependabot](https://github.com/apps/dependabot)! - Routine update of the sign-in library to 1.7.10. A password reset now signs you out everywhere before saving the new password.

- [#1058](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1058) [`8e04f49`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8e04f499ebf65a7afd3f2a53ab5a00d62b116163) Thanks [@dependabot](https://github.com/apps/dependabot)! - Routine update of the email-sending library to 10.1.1. It is stricter about time limits while connecting to the mail server and gives clearer error codes; how mail is sent does not change.

- [#1059](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1059) [`efdd573`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/efdd5732b98c5b5e405c6affe260c31cb40fb6dc) Thanks [@dependabot](https://github.com/apps/dependabot)! - Routine update of the data-checking library to 4.6.7. A list that is too long is now rejected with one clear message instead of one per item; nothing else changes.

## 0.96.0

### Minor Changes

- [#1050](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1050) [`a28cd8e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a28cd8ea592379d2faccdc1b27e18fb475ed700e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restoring a client, project, plan or activity (and the batch restore that undo uses) is now refused
  with 409 `CALENDAR_DELETED` when a plan or activity it brings back uses a calendar that has been
  deleted, instead of silently scheduling that work round the clock. `details.calendar` names the
  calendar to restore first. A project's own calendars, deleted with it, still come back with it. Recently
  deleted now reports the same blocker on plan, project and client rows (`blockedBy.relation: "calendar"`).

- [#1050](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1050) [`a28cd8e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a28cd8ea592379d2faccdc1b27e18fb475ed700e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restoring a plan or activity is now refused with 409 `CALENDAR_OTHER_PROJECT` when the calendar it uses
  has been narrowed to a different project while it sat in the bin. `details` names the calendar and
  the project it now belongs to.

- [#1046](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1046) [`9c2faa5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9c2faa576b7619d6817da95d6ee5166a615c8a44) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A share link now also returns whether each activity is near-critical (`isNearCritical`) and whether each dependency drives its successor (`isDriving`), the same values a member reads (ADR-0198). Every live share link gains both fields on release. Resource-assignment driving flags stay excluded.

### Patch Changes

- [#1044](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1044) [`6c53933`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6c53933edd5ba7836ed375d8a4d4f8de7edeaa1a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Plan responses now carry `canReadCost`, the caller's own cost permission, and the activity editor's Cost tab follows it instead of deriving it from the role. Who can see cost is unchanged.

- [#1050](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1050) [`a28cd8e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a28cd8ea592379d2faccdc1b27e18fb475ed700e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A restore and a delete of its client or project no longer interleave into an active plan, project or
  project calendar under a deleted ancestor: restores lock their ancestors top-down and a client or
  project delete locks its own row before it reads its contents, so whichever goes second waits and sees
  the first one's result.

- [#1050](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1050) [`a28cd8e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a28cd8ea592379d2faccdc1b27e18fb475ed700e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restoring a project or client now also brings back a project calendar that was deleted on its own
  before the project was, when a plan in the restore uses it. Previously neither could be restored first.

- [#1045](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1045) [`2af0c62`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/2af0c62f23e72ca0904d7f1a376aad4d1c693604) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Levelling a plan where one crew or machine carries thousands of activities is much faster. A 16,000-activity single-crew plan that took about two and a half minutes to level now takes about three seconds, and the levelled dates are exactly the same as before.

- [#1043](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1043) [`8831d36`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8831d3642ae5ad5c8cc639dce518dbc050dc0211) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff performance history now says how many readings exist ("Showing the most recent 50 of 312 readings") instead of silently listing a capped page. The history read returns `meta.total`, and the oldest sitting only hedges its missing-readings note when rows were really withheld.

- [#1040](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1040) [`c1c1006`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c1c10069ba15ddedd9732f06bb0dd6d5425699ff) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Make the staff Retention panel's table labels total over the retention sweep's tables, so a table added to the sweep cannot reach the panel as a raw identifier.
- Updated dependencies [[`6c53933`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6c53933edd5ba7836ed375d8a4d4f8de7edeaa1a)]:
  - @repo/types@0.43.1

## 0.95.0

### Minor Changes

- [#1034](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1034) [`23e1b41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23e1b412e915d62ef5ee542fefbf89be9c522f9e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Every activity read, and the shared-plan read, now carries `derivedDurationMinutes` and `derivedDurationDays`: the working time a WBS summary's or Level-of-Effort activity's calculated span covers, written by the scheduling engine on each recalculation. They are empty for every other activity type, for a summary with no children, for a Level-of-Effort with no resolvable span, and until the plan is next recalculated.

- [#1034](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1034) [`23e1b41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23e1b412e915d62ef5ee542fefbf89be9c522f9e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The organisation export's format moves to `1.1`: `activities` gains `derivedDurationMinutes`, appended as its last column — the working minutes a WBS summary's or level-of-effort activity's calculated span covers. It stays empty until the scheduling engine writes it and the plan is recalculated, and is empty for every other activity type. The database gains the matching `activities.derived_duration_minutes` column (nullable, never negative); no existing data changes.

- [#1034](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1034) [`23e1b41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23e1b412e915d62ef5ee542fefbf89be9c522f9e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The organisation export is now format 2.0. Its float columns were labelled as minutes (`totalFloatMinutes`, `freeFloatMinutes`, `remainingFloatMinutes`, and the baseline's `totalFloatMinutes`) but hold working days on the activity's calendar, so they are renamed `totalFloatDays`, `freeFloatDays` and `remainingFloatDays` and documented as working days. The values are unchanged; renaming a column is a major format change. The format also carries 1.1's `derivedDurationMinutes` on activities.

- [#1033](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1033) [`0e5c9c1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/0e5c9c1255f7d36d22d0a3ca56cbf7f267dec101) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The health check now lists redundant links under "Beyond the DCMA assessment": links already
  implied by a longer chain, so that deleting one cannot change any activity's dates or float whatever
  the durations. It also counts the links it could not check, and says when a very large plan stopped it
  early. The fourteen DCMA rows and the summary are unchanged. The report's `advisories` entries are now
  discriminated on `id`, and the new row's denominator is the plan's relationships.

- [#1035](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1035) [`4986c1e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4986c1eb5a10787bddb393cff9cc4381f11c9383) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Deleted resources and calendars can now be restored (ADR-0195). `POST …/resources/:resourceId/restore`
  brings back a resource, or a resource group with everything deleted with it; `POST
  …/calendars/:calendarId/restore` brings back a calendar with the exceptions deleted alongside it and
  marks the plans that already use it "edited since calculated". Both are all-or-nothing and refuse
  with a reason the caller can act on: the parent group or project is still deleted, a resource's
  calendar is deleted, a live row holds the name or code (archived ones included), or the parent is no
  longer a group or sits too deep. They need the new `resource:restore` and `calendar:restore`
  permissions (Planner and Org Admin), and restoring an organisation calendar also needs
  `calendar:manage_org`. Each is audited (`resource.restored`, `calendar.restored`).
  
  `GET …/deleted` now lists resources and calendars too. Its items gain `subtype` and `expiresAt`
  (null for a row no timer ever removes), `kind` widens to `resource` and `calendar`, and `blockedBy`
  gains `relation` (`parent` or `calendar`) and can name a resource group or a calendar.

### Patch Changes

- Updated dependencies [[`23e1b41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23e1b412e915d62ef5ee542fefbf89be9c522f9e), [`23e1b41`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23e1b412e915d62ef5ee542fefbf89be9c522f9e), [`4986c1e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4986c1eb5a10787bddb393cff9cc4381f11c9383)]:
  - @repo/types@0.43.0
  - @repo/interchange@0.13.0

## 0.94.2

### Patch Changes

- [#1013](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1013) [`4f9942a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4f9942ab37387d723096ba92ef391329b00db405) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A malformed id in a request path is now rejected by Nest's own UUID pipe, so the 400 message reads `Validation failed (uuid is expected)` instead of `Parameter must be a valid UUID.`; the status, the error envelope and the ids accepted (including v7) are unchanged.

- [#1016](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1016) [`5aa4bff`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5aa4bff635b95f418e88cb0c8d92389c34226cfe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Upgrade the API framework from NestJS 11 to 12 (common, core, platform-express, swagger, terminus, config, testing, CLI). No endpoint, envelope or DTO changes.

## 0.94.1

### Patch Changes

- [#1007](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1007) [`bd93a53`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/bd93a5320ebf59bc26d1f41f3ba141e41d137848) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restarting or stopping the API no longer logs a false "retention sweep failed" error. The sweep that runs at start-up used to be cut off mid-delete when the app shut down quickly, which looked exactly like a real database failure and counted towards the retention alert. The sweep now finishes the statement it is running, stops, and reports itself as stopped by shutdown; a real failure is still reported as before.

- [#1010](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/1010) [`3c74007`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3c740075bfda71ce82b1aea6fa891ddcb8d94753) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The API now logs a warning at start-up when the database password is still the built-in default. Nothing stops or changes; the backup guide's "Set a database password" section says how to check and how to change it.

## 0.94.0

### Minor Changes

- [#998](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/998) [`8f7420c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8f7420cd3017de4c5f353d4a31db08854d488dc4) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An Org Admin can export everything an organisation holds: `POST /organizations/{orgSlug}/export` streams one ZIP of JSON and CSV files (clients, projects, plans, activities, links, calendars, resources, baselines, notes, history, share links, members and the audit log, including the recycle bin), a plain-English `README.txt` and a `manifest.json` with every file's row count, size and checksum. It never includes passwords, sign-in sessions, invitation or share-link tokens, or the audit log's IP addresses and browser details. One export runs at a time per organisation (a second answers 409), three are allowed per ten minutes (then 429), nothing is stored on the server, and every export is recorded in the audit log as `privacy.exported`. The route has no screen yet; the format is described in `docs/ORGANISATION_EXPORT_FORMAT.md`.

## 0.93.0

### Minor Changes

- [#996](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/996) [`1293204`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/129320416bf1d065514c69835ac7172b4433be41) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Every organisation response (`GET /organizations`, `GET /organizations/{orgSlug}`, and the create and accept-invitation replies) now carries `retentionActive` and `retentionDays`: whether the recycle bin's clear-out is on for this server, and its period in days. Both are additive and need a signed-in user; the public `/version` route does not carry them.

### Patch Changes

- [#993](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/993) [`c48f142`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c48f1429d183c9997ba04d54caebf4a615744b45) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A second `backup restore` within the same minute no longer fails. The database kept aside from before a restore is named by the minute, and two restores in one minute both tried to use the same name, so the second one stopped at the swap (nothing was lost; it simply refused). The kept name now moves on a minute when the first is already taken.

## 0.92.0

### Minor Changes

- [#991](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/991) [`be55763`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be557631f80c7b3dc36320b91f4095c9527dc252) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The recycle bin's 90-day clear-out can now be previewed before it is switched on, and a restore can no longer lose to it. Run `docker compose exec api node dist/cli/clear-out-preview.js` in the stack folder to list, without changing anything, every deleted client, project and plan that is past its period (what the first run would permanently remove), what falls due in the next 7 days, and whether the clear-out is on or off on this server. Nothing is switched on: `RETENTION_HIERARCHY_ENABLED` still defaults to `false`. When the clear-out is off, the API log's `hierarchy_expiry.disabled` line now also says how many items are already past their period. When the clear-out is on, an item restored while a run is in progress is no longer deleted, and a restore that loses that race now leaves no "restored" entry in the audit log. The "Permanently deleted" audit entry now also records how many history entries went with the item.

## 0.91.0

### Minor Changes

- [#987](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/987) [`306a558`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/306a5582858c17c2b41516e8d923ac86bf3769ed) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Database backups are now part of the release stack. Add the new `backup` service to your compose file for a nightly copy kept 30 days, and the backups folder to the `api` service for a copy before every update that changes the database. If that copy cannot be made, the update waits and your data is not changed; once the cause is fixed (usually disk space) the update carries on by itself. Without the folder on the `api` service nothing changes: it updates exactly as before and logs a warning saying no copy was taken. Create the folder first, owned by the containers' user (`sudo install -d -o 1000 -g 1000 -m 700 backups`), or Docker creates it owned by root and the first update with a database change is held.
  
  The release compose file no longer publishes the database port (5432): a database tool connected from another computer will stop working. `docker compose exec db psql` and the new `backup check` command still work. Two settings join the stack: `BACKUP_DIR` (the host folder, default `./backups`) and `BACKUP_KEEP_DAYS` (default 30). See `docs/guides/back-up-and-restore.md`.

## 0.90.0

### Minor Changes

- [#985](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/985) [`88ac701`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/88ac701b14b2b9746bb941fe2be9cbbfe68a8fdc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The API image now carries a database backup command (`schedulepoint-backup`) and the PostgreSQL 17 client tools it runs: a copy every night kept 30 days, `check` to load a copy into a scratch database without touching live data, `restore` to swap a copy in while keeping the current database aside, and a copy taken before an update that changes the database. Nothing runs it yet; the compose service and the start-up call arrive with the next release's changes.

## 0.89.4

### Patch Changes

- [#976](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/976) [`057d6ba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/057d6ba88d31e4badf4f29994db66fb7b3ef1eb0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Undoing or redoing the deletion of a summary activity no longer fails with a server error while a bar move is still saving.

## 0.89.3

### Patch Changes

- [#964](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/964) [`4436b76`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4436b7640c9fca84dbe447a596beb8a6aad75acf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Deleting a plan, project or client no longer fails with a server error when a recalculation is running or someone is dragging bars at the same moment. The delete now waits its turn instead, and restoring a single activity does the same.

## 0.89.2

### Patch Changes

- [#958](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/958) [`5e852d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5e852d30d69d7e8ec5dc173863f49e746f958d16) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Updated the sign-in library to pick up a security fix, along with routine updates to the logging and email libraries.

## 0.89.1

### Patch Changes

- [#926](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/926) [`18fef94`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/18fef94641d1df1b2f44ece6bb17a20d947f42b7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Two reads got cheaper with no change to what they return. A batch's history probe (a delete, restore or group
  move over many activities) no longer fetches the latest history entry's change document, which a batch never
  reads, and a plan's baseline list counts snapshot rows for the baselines on the page instead of grouping every
  organisation's snapshot rows.

## 0.89.0

### Minor Changes

- [#918](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/918) [`58147dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58147dcd439004e116d5d301228241c62888aa99) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The revision comparison's moved activities now carry `fromStart`, `toStart`, `fromFinish` and `toFinish`, named for the dates the comparison actually used (placed dates when `datesBasis` is `PLACED`). The `fromEarlyStart`, `toEarlyStart`, `fromEarlyFinish` and `toEarlyFinish` fields carry the same values, are marked deprecated and will be removed at the next breaking API change. The OpenAPI description of `placementNotAssessableReason` no longer says placement comparison is unimplemented.

- [#918](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/918) [`58147dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58147dcd439004e116d5d301228241c62888aa99) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Deleting a single activity, link or resource assignment, and dissolving a summary, now accept an optional version. When it is sent and the row has changed since, the request is refused with 409 and nothing is deleted. Without it the routes behave exactly as before. The audit entry for a dissolved summary now records the batch it can be restored from.

### Patch Changes

- [#918](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/918) [`58147dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58147dcd439004e116d5d301228241c62888aa99) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Editing a calendar's working time (its working week, shifts, hours per day or an exception) or a resource's calendar or capacity limit now marks every plan that uses it as edited since it was calculated, so the overview and the plan's status bar no longer read as current over dates the edit has moved.

- [#918](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/918) [`58147dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58147dcd439004e116d5d301228241c62888aa99) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Moving, arranging or applying levelling to many activities while the plan recalculates can no longer fail with an unexplained error: both now take their activity row locks in the same order. Deleting a single summary activity also waits for an in-flight recalculation instead of racing it. Other bulk deletes and dissolve are not yet covered.

- [#918](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/918) [`58147dc`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58147dcd439004e116d5d301228241c62888aa99) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff console's Run diagnostics now takes one consistent, read-only snapshot and gives up on any single statement that runs past three seconds, instead of running thirty-two separate unbounded queries.

## 0.88.1

### Patch Changes

- [#868](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/868) [`6e68024`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6e68024c630898ace8ab3bcdb134e79f3636307b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A request to a route that does not exist now answers `{"error":{"code":"NOT_FOUND","message":"Not found"}}` instead of echoing the method and path, so it matches what a non-staff caller gets from the staff routes.

## 0.88.0

### Minor Changes

- [#839](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/839) [`6c99762`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6c997621d9d6b708e078f131cf6f6cb4c4241b45) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff diagnostics read now also counts activity history: how many entries exist, how many began in the last 28 days (with the plans and organisations they fall in), how many of those are link and resource entries, and how many entries are larger than 0.5 KB. Counts only; nothing of an entry is returned.

## 0.87.1

### Patch Changes

- [#829](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/829) [`cd2cf44`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cd2cf44a96d027d6b9de4345de4a43243696404e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An opened plan now says "Edited since it was last calculated", with a Recalculate button, whenever the organisation overview says it. The plan used to know only about edits made in that browser tab, so a plan edited elsewhere could be flagged on the overview while the plan itself offered no way to recalculate. The plan response gains an `editedSinceCalculated` field.

## 0.87.0

### Minor Changes

- [#803](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/803) [`6e2bbbf`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6e2bbbf728240f545f492f6db12d27ad162ba74b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Dissolving a WBS summary now also returns `deleteBatchId`, the batch its own soft-delete was stamped with, so the dissolve can be undone through `restore-batch`.

## 0.86.2

### Patch Changes

- [#799](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/799) [`a5f70b5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a5f70b5d4657e996330bf0659719edaca248f769) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - fix(api): the overview says a plan was "edited since it was calculated" only when a scheduling input changed. Moving a bar to another row, Arrange, the overlap fix, a rename and cost or steps edits no longer raise the warning after a recalculation. A plan where an activity or link was deleted after its last calculation will now correctly show the warning, which it did not before. Calendar and resource-limit edits still do not raise it.

## 0.86.1

### Patch Changes

- [#789](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/789) [`3a9bfb7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3a9bfb77a9f4de31d9476bb3831a7eff5f449fa5) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Permanent deletion of old deleted work now counts an activity's change history at its measured cost. A
  history row is charged at a fifth of an activity's cost to delete, so one hourly run now clears five
  times as many history rows before it stops and waits for the next one. Nothing changes for planners.

## 0.86.0

### Minor Changes

- [#787](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/787) [`1deab9d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1deab9dd239c224f93664d26e13f37e9eb602e9e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Record the changes that touch several activities at once, and the ones somebody else's action causes. A
  group move, levelling's apply, a batch re-parent and a dissolve now write one history entry per activity,
  saved together and never merged; a cross-plan link is recorded on both of its activities, each in its own
  plan; and when an activity is deleted or restored, every surviving activity that was linked to it gets an
  entry saying its link went or came back (the deleted activity itself stays in the audit log). The history
  route returns these entries with their `batch` and a new `origin`, and `xlink:` items for cross-plan links.
  A batch holds its plan's history lock exclusively and issues the same three recorder statements for one
  row or two thousand.

### Patch Changes

- Updated dependencies [[`1deab9d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1deab9dd239c224f93664d26e13f37e9eb602e9e)]:
  - @repo/types@0.42.0

## 0.85.0

### Minor Changes

- [#784](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/784) [`8454c39`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8454c396f378cf2396b65d7e04e83d6c2db29bc9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Record who changed an activity, and when. Every single-activity write now writes its change, in its own
  transaction, to a per-activity history: the editor's definition and progress saves, a link created, edited
  or deleted (on both of its activities) and a resource assignment created, edited or removed, including the
  duration the units triad derives in the same request. Consecutive saves by one person merge, and a change
  undone inside the window leaves no entry. `GET /organizations/:orgSlug/activities/:activityId/history`
  serves it to every member, with money withheld from anyone without `cost:read`. This is working memory, not
  an audit trail (ADR-0174). Permanent deletion of an activity now removes its history first and counts it.

### Patch Changes

- Updated dependencies [[`8454c39`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8454c396f378cf2396b65d7e04e83d6c2db29bc9)]:
  - @repo/types@0.41.0

## 0.84.2

### Patch Changes

- [#776](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/776) [`e09558c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/e09558c359f7f9ec7308d2f7817cbb3fd9f0eed9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A baseline's activity count now counts only live snapshot rows. The count read every row, relying on
  the snapshot being stamped deleted together with its baseline; stating the filter makes the number
  mean the same thing as the baseline's detail view and cannot drift from it.

## 0.84.1

### Patch Changes

- [#772](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/772) [`f780ea6`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f780ea63135239dba0ed51165494bdc341c3cece) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A removed member's name no longer appears on the organisation overview, and the staff console no longer counts a removed membership.

## 0.84.0

### Minor Changes

- [#764](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/764) [`7d0acfe`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7d0acfec8146188ccd0e4815295a2bff181cf57b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A resource group can now be dissolved through the API: `POST /api/v1/organizations/:orgSlug/resources/:resourceId/dissolve` removes the group and keeps everything directly inside it, moving those resources up to the group's own parent (or the top level). Planners and Org Admins can do it; a resource that is not a group is refused. Unlike deleting a group, nothing inside it is lost, and no plan's dates can change. Resources have no recycle bin, so a dissolved group cannot be restored, only created again. Each dissolve is written to the organisation audit log as "Group dissolved", with how many resources were kept and where they went. No screen offers it yet.

### Patch Changes

- Updated dependencies [[`7d0acfe`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7d0acfec8146188ccd0e4815295a2bff181cf57b)]:
  - @repo/types@0.40.0

## 0.83.1

### Patch Changes

- [#755](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/755) [`60a50a6`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/60a50a6ecac9b4d096ed3209cb698f1029226bee) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An import report now truncates an over-long code, name or sentence from the uploaded file instead of passing it through unbounded. The import dialog's layout and calendar checkboxes report themselves busy while the dry-run re-runs. A tooltip on a trigger in a very short window no longer covers the trigger when neither side has room for it.
- Updated dependencies [[`60a50a6`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/60a50a6ecac9b4d096ed3209cb698f1029226bee)]:
  - @repo/interchange@0.12.1

## 0.83.0

### Minor Changes

- [#751](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/751) [`73f1aa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/73f1aa0d79cbe1db7e55388a998874d4cc269624) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Levelling now pushes the work that follows a delayed activity: followers have levelled ghosts, the
  levelled finish includes them, and Apply levelled dates lets them follow by their links. Existing
  levelled plans will show new ghosts and a later levelled finish at their first recalculation after this
  release. Apply levelled dates writes no row for a bar that only moved because the work before it moved
  (it follows its links), and a hand-placed one moves with it; the preview reports the first as
  `followingLinks` and each row's `reason`.

### Patch Changes

- [#751](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/751) [`73f1aa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/73f1aa0d79cbe1db7e55388a998874d4cc269624) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The summary's "Levelled finish" now counts a hand-placed bar where it is drawn and ignores
  level-of-effort and summary activities, so it is never earlier than "Finish". A plan whose last bar was
  dragged late will read a later levelled finish than before.

- [#751](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/751) [`73f1aa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/73f1aa0d79cbe1db7e55388a998874d4cc269624) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Recalculating a plan with levelling on is faster, most of all when one resource carries most of the plan:
  the worst case at 2,000 activities (one resource on every activity, capacity 8) drops from about 0.87 s to
  0.18 s, and an ordinary levelled plan recalculates about 2.5 times faster. Every date is unchanged.
- Updated dependencies [[`73f1aa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/73f1aa0d79cbe1db7e55388a998874d4cc269624)]:
  - @repo/types@0.39.0

## 0.82.0

### Minor Changes

- [#744](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/744) [`98e43c7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/98e43c7da342ec8dc8e33baac32ac96e528a7aff) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - New read `GET …/plans/:planId/schedule/levelling-application` previews applying a plan's levelled positions as placements: the exact rows to send to the batch placement route, and what writing them would do. Nothing is written by the read. Each target is a working day on the activity's own calendar, and a target the plan's links refuse is left out and reported.

### Patch Changes

- Updated dependencies [[`98e43c7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/98e43c7da342ec8dc8e33baac32ac96e528a7aff)]:
  - @repo/types@0.38.0

## 0.81.2

### Patch Changes

- [#742](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/742) [`6ea406e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6ea406e084b4cf3810d70940c369fe1b1e7cd7b4) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Earned Value's planned value now counts each activity's last day.

## 0.81.1

### Patch Changes

- [#740](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/740) [`36c1172`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/36c11720824fa3ab42e3fe5e4c6e8462c2d23c5f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The resource histogram now counts the last day of every bar, so a five-working-day bar loads all five days instead of spreading its units over the first four.

## 0.81.0

### Minor Changes

- [#737](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/737) [`e7f088c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/e7f088c458a163ed8c66f93d80548ec1acc6dd94) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The resource histogram and the canvas resource strip now count load where each bar is drawn, so a
  bar you drag later moves its load with it. An activity with no placed dates is counted on its
  earliest dates, as before, and the total units per resource are unchanged.

- [#737](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/737) [`e7f088c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/e7f088c458a163ed8c66f93d80548ec1acc6dd94) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Resource levelling now works from where each bar is drawn; plans with hand-placed bars level
  differently. A clash you have separated by hand is no longer reported, one you have made by hand is,
  and the levelled start, finish and delay are measured from the drawn bar. Levelling order now
  breaks ties on the float a placement has left. The critical-path health test still judges the logic
  network. Plans with no placed bars level exactly as before.

## 0.80.3

### Patch Changes

- [#735](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/735) [`6bd14bb`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/6bd14bbabded4004078ed23bad075e9b5659be46) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix: tasks that follow started, finished or expected-finish work are now drawn at the right dates.
  Previously they were drawn after the earlier task's full planned duration, so some bars sat too late
  and, where remaining work runs longer than planned, some too early. Some bars move, and the stated
  project finish can change. Existing plans are corrected once, when the new version starts. A baseline
  taken before this release shows the correction as variance.

## 0.80.2

### Patch Changes

- [#733](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/733) [`a60e14f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a60e14f9c84b3722e0629959e3264bcb9d247000) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Sign-in, sign-up and the other account routes now refuse a request body larger than 64 KB with the same "too large" error as the rest of the API. Before, an anonymous caller could make the server read a body of any size on those routes.

## 0.80.1

### Patch Changes

- [#729](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/729) [`9853228`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9853228456c1c5786a4f8e8ee961348ff52006f1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A request body the API cannot read (truncated or malformed JSON, an aborted upload, a corrupt
  gzip/br/deflate body, an unsupported charset or content encoding) now answers a 400 or 415 in the standard error envelope with a fixed message. Malformed JSON
  was already a 400 but repeated the parser's own error text; the other cases were an opaque 500
  logged as a server fault. The API also no longer parses
  `application/x-www-form-urlencoded` bodies, which nothing used and which took up to 100 KB from
  anonymous callers.

## 0.80.0

### Minor Changes

- [#724](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/724) [`667f1e5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/667f1e5ae8021eead8c310ea8dd3faba1a6b90a9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Earned Value now phases planned value over placed dates; SV and SPI change for plans with hand-placed
  activities (and EAC, ETC and VAC under the `CPI_TIMES_SPI` method). A baseline that recorded placements
  uses its frozen placed span, one that never did keeps its early span, and with no baseline the live
  budget follows the bars as drawn. A plan with no placement reads exactly as it did.

- [#724](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/724) [`667f1e5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/667f1e5ae8021eead8c310ea8dd3faba1a6b90a9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The revision comparison now compares where bars are drawn. A bar moved by placement alone — its
  network dates unchanged — is reported as re-dated and its ghost sits at the old placed span, when
  every baseline in the comparison recorded its placement. A baseline captured before placement was
  recorded falls back to earliest against earliest, as before. Both comparison routes gain a
  `datesBasis` field (`PLACED` or `NETWORK`) saying which dates the read compared, chosen once per read.

### Patch Changes

- [#724](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/724) [`667f1e5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/667f1e5ae8021eead8c310ea8dd3faba1a6b90a9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A request body over the size limit is now refused with a 413 and the standard error envelope
  (`PAYLOAD_TOO_LARGE`) instead of an opaque 500, and the batch endpoints that accept up to 2,000
  activities (positions, placements, parents, bulk delete) now accept a full batch: the limit under
  `/api/v1/organizations` is 512 KB, while routes reachable without a session keep 64 KB.

- [#724](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/724) [`667f1e5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/667f1e5ae8021eead8c310ea8dd3faba1a6b90a9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The landing's "where each programme stands" now compares placed finishes. It set today's earliest
  finish against the baseline's earliest finish, so a bar moved by placement alone never showed as
  movement. A baseline that recorded placement is compared on placed finishes, and one captured
  before that on earliest finishes, as the baseline variance already does.

- [#724](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/724) [`667f1e5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/667f1e5ae8021eead8c310ea8dd3faba1a6b90a9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - "Project finish" now states the placed finish. The schedule summary — the member strip, the
  recalculate response and a share link's plan header — reported the network's earliest finish, so a
  bar hand-placed past it left the header naming a date earlier than the last bar on screen. It is
  now the latest drawn finish (ADR-0148), falling back to the early finish where a row has none.

## 0.79.0

### Minor Changes

- [#721](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/721) [`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Share links now include where each bar is placed. `GET /api/v1/share/activities` gains
  `visualEffectiveStart`/`visualEffectiveFinish` — the same placed span the member view has drawn
  since ADR-0148 — so a guest's copy of the plan agrees with the planner's (ADR-0163). Four
  neighbouring fields (`visualStart`, `visualConflict`/`Reason`, `visualDriftDays`,
  `remainingFloat`) stay excluded from the guest scope.

- [#721](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/721) [`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **Baseline variance now measures where bars are placed, on any baseline captured since
  `api-v0.70.0`** (`docs/TECH_DEBT.md` [#359](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/359)). `GET …/plans/:planId/baselines/variance` reads
  `meta.basis` to say which dates it compared: `PLACED` reads the frozen placed span against the
  live placed span (the bars as drawn, ADR-0148) — a bar dragged after capture now reads as moved,
  and removing a binding constraint and placing the bar exactly where the constraint held it no
  longer reads as "ahead". `NETWORK` is the network-vs-network comparison every baseline gave
  before this release, kept for any baseline captured before placement capture existed
  (`placementSnapshotLevel: 'NONE'`) — the only honest comparison such a baseline can make.
  `basis` is `null` only when there is no active baseline. Float variance stays total float on both
  bases, unchanged.
  
  `GET …/baselines` and `GET …/baselines/:baselineId` gain `placementSnapshotLevel` on the
  baseline and `placedStart`/`placedFinish`/`visualStart` on each activity snapshot, so a consumer
  can tell which basis a variance read against a given baseline will use before making it.
  
  Additive in shape and behaviourally breaking on a `FULL` baseline: a consumer that assumed
  `baselineStart`/`baselineFinish`/`currentStart`/`currentFinish` were always network dates should
  read `meta.basis` and the two new fields.

### Patch Changes

- [#721](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/721) [`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - `/request-password-reset` no longer answers a known address more slowly than an unknown one. Better
  Auth's mail sends (password reset, email verification) now dispatch off the request path instead of
  being awaited, so the endpoint's identical response body is no longer paired with a clock a caller
  could read to tell the two cases apart. A rejection that somehow escapes the mail adapter's own
  catch is still logged, never surfaced to the caller.

- [#721](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/721) [`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Changing an activity's type into or out of WBS summary is now refused when it would break the
  schedule's structure: a summary that still has children can no longer be turned into a plain
  activity (leaving its children pointing at a non-summary parent), and an activity that still has a
  dependency can no longer be turned into a summary (which is not allowed to carry logic). Both
  refusals name how many children or dependencies stand in the way.

- [#721](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/721) [`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The DCMA metric-12 what-if (critical-path test) now levels both its control and perturbed
  passes on a plan with `levelResources` set, through the same rule `recalculate` uses
  (`docs/TECH_DEBT.md` [#248](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/248)). Previously it measured against the pure-network schedule even on a
  levelled plan, which a recalculation no longer persists or displays — so the completion carrier
  and its reported movement could be wrong on such a plan. Off `levelResources`, the route is
  byte-identical to before.
- Updated dependencies [[`4723936`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4723936d34acabb9e91214aa8a4c72c25f75e533)]:
  - @repo/types@0.37.0

## 0.78.1

### Patch Changes

- [#719](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/719) [`fef85fe`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fef85fe89b745c741b5c8e92a06b8aa51290ed47) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A share-link viewer now sees a relationship's lag in the same working days a member sees, measured
  on that relationship's own lag calendar rather than on a fixed 24-hour day.

- [#719](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/719) [`fef85fe`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fef85fe89b745c741b5c8e92a06b8aa51290ed47) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Searching calendars, resources or clients by name (or a resource's code) now matches `%` and `_` literally, so a row named e.g. `50%` is found by searching for `50%` instead of the characters being read as wildcards.

## 0.78.0

### Minor Changes

- [#716](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/716) [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Activity responses now carry `resourceAssignmentCount`: for a task with no duration, the number of
  live resource assignments it holds, counting neither a removed assignment nor one to a deleted
  resource. It is `null` for every other activity, meaning it was not counted for that kind of row, so
  a page without such a task costs no extra query. After you assign or unassign a resource, the web
  refetches the plan's activities so the count stays current.

- [#716](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/716) [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff console's Diagnostics panel reports two more counts: how many tasks have zero duration,
  and how many of those hold a live resource assignment. A zero-duration task is dated at the start
  of its day, where a finish milestone at the same point is dated at the end of it; these counts size
  how many activities a coming change to that behaviour will reach. Both are prospective: they count
  tasks as they are now, not stored numbers that went wrong, and a zero-duration task is not
  necessarily a mistake.

- [#716](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/716) [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The schedule health check now reports zero-duration tasks in a new `advisories` array beside its
  fourteen DCMA metrics. A zero-duration task is usually a milestone entered as a task. The advisory
  lists each one with how many resource assignments it holds, gives the count out of the plan's
  activities, and says how many of them are resourced. It reads stored durations, so a plan that has
  never been calculated is still assessed. It is never counted in the summary, and the fourteen
  metrics and their order are unchanged. The health check makes no extra query for it.

- [#716](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/716) [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An import now names each activity it brought in as a task with no duration, under **Advisories** in
  the import review, from both P6 (`.xer`) and Microsoft Project (`.xml`) files. The activity is
  imported unchanged; the advisory suggests converting it to a milestone afterwards. The import
  report's API response documents the optional `advisories` array, which is absent when there is
  nothing to advise.

- [#716](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/716) [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Changing a zero-duration activity's type into or out of a finish milestone no longer moves it. A
  finish milestone reads a date as the end of that day and every other type as the start, so the same
  stored date used to mean a later point after the change: a zero-duration task pinned to a Monday
  became a milestone at the end of that Monday, and its successors moved a working day later. The API
  now moves each stored placement, constraint and external date that the request did not send by one
  calendar day, so a task, a milestone or a hammock keeps its point in the schedule and its
  successors and float are unchanged. A level of effort, a WBS summary or a resource-dependent
  activity has its dates re-expressed too, but can still move, because it takes its position from its
  span, its branch or its driving resource's calendar. A date sent in the same request is read the new type's way and is not moved, and the
  external-date ordering check now runs on the dates that will actually be saved.

### Patch Changes

- Updated dependencies [[`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa), [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa), [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa), [`da50bf8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da50bf8cff0d7ff99d666499ca594ee7d1f7f4fa)]:
  - @repo/interchange@0.12.0
  - @repo/types@0.36.0

## 0.77.0

### Minor Changes

- [#706](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/706) [`1163e89`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1163e89c4dadfb97c6a1924ddac01707b8f4715f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **A cross-plan link now gives the dates the same link gives inside one plan** ([#385](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/385)). Linked
  plans' dates change on this release, in both directions: most downstream plans move later, but
  where leads or finish-to-finish links cross a weekend some move earlier (of 1,728 test cases, 477
  moved later and 442 earlier). The API recalculates every linked plan once when it starts,
  upstream first, so nobody has to press Recalculate to see the new dates.
  
  - **The upstream's finish means the end of its day.** A finish-to-start link with no lag used to
    let the downstream activity start on the upstream's last day; it now starts at the first working
    moment after it, as in one plan. The backward bound had the mirror overlap and loses it too.
  - **The lag counts working time on its lag calendar.** It was stored as whole calendar days of
    1,440 minutes whatever the calendar, so a two-day lag across a weekend landed short and a
    one-day lag on an eight-hour calendar meant three working days. A migration re-encodes every
    stored link to working minutes on its resolved lag calendar, and every read divides by that
    calendar's hours-per-day. `PROJECT_DEFAULT` means the **successor activity's plan's** calendar.
  - **Finish-to-finish and start-to-finish durations walk the successor's calendar**, and a
    `TWENTY_FOUR_HOUR` lag counts elapsed time, as in one plan.
  - **A Level-of-Effort activity never bounds a linked activity in another plan**, as it never does
    in one plan, and is not reported as a never-calculated upstream.
  - **The cross-plan response gains `lagMinutes`** (read-only, the stored working minutes), also on
    `CrossPlanDependencySummary`. Creating a link still takes whole `lagDays` only.
  
  Residuals, stated rather than fixed: an upstream that finishes mid-day is read as the end of that
  day, because persisted dates carry no time; and a hand-placed upstream bounds its downstream on
  its placed dates (ADR-0148 M-H).

### Patch Changes

- Updated dependencies [[`1163e89`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1163e89c4dadfb97c6a1924ddac01707b8f4715f)]:
  - @repo/types@0.35.0

## 0.76.0

### Minor Changes

- [#687](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/687) [`2720097`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/27200974f0dae33fcb80c35c872d1530c7dba1f9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A P6 (XER) export now carries each activity's hand-placed start and lane, so exporting a plan and importing the file back gives the same picture: every bar where it was placed, in the lane it sat in. The two values travel as SchedulePoint's own user-defined fields. P6 and other tools ignore them and show each activity at its computed dates, and the export report says so in one line. Every other part of the file is byte for byte what it was before. An MSPDI export does not carry them yet and reports the placements as dropped, as before.

### Patch Changes

- Updated dependencies [[`2720097`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/27200974f0dae33fcb80c35c872d1530c7dba1f9)]:
  - @repo/interchange@0.11.0

## 0.75.0

### Minor Changes

- [#685](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/685) [`a6c8f3f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a6c8f3fd22e19c39839ba45e250ca6da84f6613d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Importing a SchedulePoint XER now restores its layout: each activity's hand-placed start and lane, read from two user-defined fields only SchedulePoint writes. Lanes the file carried stay where they were, and activities without one are placed around them. The import dialog shows how many placed starts and lanes it will restore, and offers **Restore the SchedulePoint layout** so a planner can switch it off. The report names placements the logic no longer allows and carried lanes whose bars overlap. A file from another tool imports exactly as before, apart from one new finding counting any user-defined fields it carried that were not imported.
  
  Export does not write these fields yet; that ships in the next release, so this reader is already deployed when the first layout-carrying file exists. A browser tab still running an older SchedulePoint cannot read the two new report counts, which is why the reader ships first.

### Patch Changes

- Updated dependencies [[`a6c8f3f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a6c8f3fd22e19c39839ba45e250ca6da84f6613d)]:
  - @repo/interchange@0.10.0
  - @repo/layout@0.2.0

## 0.74.1

### Patch Changes

- [#683](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/683) [`da523b2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da523b2331351c0a04f0de305d3485627c371f2d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An imported schedule now opens with no bar overlapping another in its row, and the same file lays out the same way every time. The importer arranged rows by each activity's earliest dates while the diagram draws where each bar actually sits, and it broke ties by chance, so a large P6 file could open with dozens of bars on top of each other, differently on every import.
- Updated dependencies [[`da523b2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/da523b2331351c0a04f0de305d3485627c371f2d)]:
  - @repo/layout@0.1.0

## 0.74.0

### Minor Changes

- [#680](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/680) [`2025042`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202504235ae03e711a3960dc9789cdc8673b02cc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Each ghost in a revision comparison now carries the old side's activity `type`, so a client can place a milestone ghost where its diamond is drawn. The field is additive; `isMilestone` is unchanged.

### Patch Changes

- [#680](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/680) [`2025042`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202504235ae03e711a3960dc9789cdc8673b02cc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Routine dependency updates: NestJS 11.2.6, the rate limiter 6.7, the sign-in library 1.7.5, TanStack Query and Virtual, the icon set and tailwind-merge. No behaviour change is intended; every place the code relies on those libraries' internals was re-checked against the new versions.

- [#680](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/680) [`2025042`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202504235ae03e711a3960dc9789cdc8673b02cc) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An MS Project import now lists every milestone whose start-or-finish type it had to guess, since MS Project records only that a task is a milestone. The guess itself is unchanged.
- Updated dependencies [[`2025042`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202504235ae03e711a3960dc9789cdc8673b02cc)]:
  - @repo/interchange@0.9.2

## 0.73.0

### Minor Changes

- [#679](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/679) [`e150358`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/e1503588ba19f654b3bebcdd269e721de78466e1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A finish milestone is now dated by the day it closes (ADR-0155). After a task ending Friday it reads
  Friday, not the following Monday, which is how P6 and NetPoint print it. Every date given for a
  finish milestone (its placement, constraints and external dates) means the end of that day, so
  placing one on its predecessor's last day is no longer a conflict, and "finish no later than" on
  that day gives zero float. A migration moves each stored finish-milestone placement one day earlier,
  which keeps its instant unchanged, and records each row for the documented reverse. On first start
  the API recalculates, once, every plan last computed under the old rule.

## 0.72.1

### Patch Changes

- [#675](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/675) [`3f4d2d5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3f4d2d5e316134ba42462830d597697efe58564e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff diagnostics API's description of `nature: prospective` now says it counts the installation as it stands now, not that it counts a defect. Several prospective diagnostics count ordinary use.

## 0.72.0

### Minor Changes

- [#654](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/654) [`b35c308`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/b35c30803a27eab81fd92b4bd70765960d876121) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - fix(api): the staff diagnostics sentence names the unit each question counts
  
  Two of the eleven registry entries do not count activities — `visual-placement-plans` asks
  `FROM plans`, `baselines-over-placed-plans` asks `FROM baselines` — and the sentence beneath every
  row said "activities" regardless. On the one screen whose whole purpose is to give a count its
  denominator, the denominator was described wrongly for two of the questions
  (`docs/TECH_DEBT.md` [#362](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/362)).
  
  The registry entry now carries a `unit`, a closed literal union (`activity | plan | baseline`)
  served on the row beside `id`, `label` and `nature`. A closed union rather than a free-text noun
  pair keeps the structural gate able to tell a registry literal from a value somebody interpolated,
  and the web renderer maps it through a total record so a fourth grain is a typecheck failure rather
  than a silent fallthrough.
  
  The "across N plans" clause is withheld when the unit IS a plan, where that count can never differ
  from `affected` and therefore reads as information without being any.

## 0.71.0

### Minor Changes

- [#651](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/651) [`5a53722`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5a53722d989f8b6d16361b986be38196b2e961e0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Drop `plans.scheduling_mode` and the `SchedulingMode` enum, one release after the collapse.
  
  ADR-0148 made every bar draw from the placed basis and removed `schedulingMode` from the DTOs,
  `@repo/types` and `apps/api/src`; the column has been write-only dead weight since `api-v0.70.0`.
  This removes it, and retires the `placement-on-early-plan` staff diagnostic in the same commit
  because it was the column's last reader — dropping the column without it would have broken the
  diagnostics route outright rather than degrading a reading. That coupling is stated in the
  migration's own header so a reader reverting the file knows what else must come back.
  
  **It ships one release after the collapse deliberately.** Had both landed together, the
  single-step rollback target would be an image that still selects the column.
  
  **Rolling back this release is a compensating migration plus the previous image — never the
  previous image alone, and the failure is silent rather than loud.** An `api-v0.70.0` image still
  selects `scheduling_mode`. Its `prisma migrate deploy` exits 0, because Prisma does not fail on an
  applied-but-unknown migration, so the container starts; `/health/ready` is a bare connectivity
  ping that never touches `plans`, so it reports healthy to Watchtower; and then every plan read
  500s. Nothing announces it. The compensating SQL is written out in the migration's header.
  
  Three claims in the approved plan were disproved while designing this and are corrected in place
  rather than carried forward. A two-file split would NOT have failed on the dependency — Prisma
  commits each migration file before the next, so one file is right for **atomicity** instead. The
  plan's literal `BEGIN; … COMMIT;` is a hazard if written into a file, because it ends Prisma's own
  transaction early and can leave the schema changed while the migration is recorded failed. And
  "a restore, not a redeploy" overstates the remedy that `docs/DATABASE.md` already prescribes.
  
  The migration is metadata-only: measured at 200,000 rows, `ALTER TABLE` 0.318 ms and `DROP TYPE`
  0.135 ms, with the relfilenode and table size unchanged. The honest risk is lock queuing behind an
  open reader, not lock duration.

## 0.70.0

### Minor Changes

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Detect and report the other side of a placement conflict: a bar placed PAST an explicit bound.
  
  `activities.visual_conflict` has fired for one condition since it shipped — `placed < logicEarliest`
  — so a hand-placed bar sitting past a `START_NO_LATER_THAN`, `FINISH_NO_LATER_THAN`,
  `MANDATORY_START` or `MANDATORY_FINISH` ceiling was not a conflict at all. The engine now derives
  that flag from a new nullable `visualConflictReason` (`EARLIER_THAN_LOGIC` / `LATER_THAN_BOUND`),
  exposed on the activity response and withheld from the guest share scope.
  
  **This is a live change, not a dark one.** `VITE_SCHEDULING_MODES` is default-on, so on any plan in
  Visual mode a breaching placement now counts toward the conflict total, is highlighted, is reachable
  by _Next conflict_, and matches the "Has conflict" filter. It is a correction — the bar was always
  breaching the bound and the product was silent about it — but nobody's plan data changes and no date
  moves.
  
  **Why a reason and not a second boolean.** The spec's own justification was wrong and was measured
  before the field was built: it argued the mandatory pair needed a flag "because remaining float does
  not cover them", and remaining float covers all four, because a mandatory pin collapses total float
  to zero so any drift takes the remainder negative exactly as a "no later than" ceiling does. What
  the number cannot say is which of two things happened — a planner overran their **own slack**, which
  is theirs to spend, or they overran a **commitment somebody recorded**. Same sign, different
  sentence. A placement past an activity's own float with **no** constraint gets no reason at all;
  there is no bound to breach, and flagging it would fire on every deliberate over-placement.
  
  **The conflict key splits with it, so the surface keeps the distinction.** The two sides do not share
  a remedy: an early placement is answered by clearing it, which the selection bar already offers, and
  a late one routes to the constraint the planner may not know exists — and because clearing stays
  available regardless, that route is added rather than substituted. Collapsing them would have carried
  the fix as far as the count and discarded it at the thing a planner presses.
  
  The boolean is now a derived column and the database says so: a CHECK refuses any row where the flag
  and the reason disagree, which turns an invisible wiring defect — a column dropped from the batched
  `UPDATE SET`, which a unit test mocking the raw statement cannot see — into a loud failure on the
  first recalculation of a plan that has a conflict.
  
  The migration backfills `EARLIER_THAN_LOGIC` where the flag is already set. That is a transcription
  rather than a claim about unknowable history: the boolean has meant that one condition for its whole
  life. It is also required — without it the constraint's `VALIDATE` fails on any populated host while
  succeeding on the empty database CI provisions, which is the API failing to boot. Proved both ways
  against a populated database, with every assertion made to fail first.
  
  The pure forward and backward passes are untouched: early and late dates, float, criticality and the
  project finish are byte-identical.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Compute and expose remaining float: the float a hand-placed bar has not already spent.
  
  `totalFloat` is measured from the pure-network early finish, so once a planner places a bar the room
  it still has is `totalFloat − drift`. The engine now emits that in working minutes and the
  recalculation's batched write converts it **once**, on the activity's own calendar, into
  `activities.remaining_float`. It is exposed as `remainingFloat` on the activity response and is
  withheld from the guest share scope, like its two ADR-0033 neighbours.
  
  **The single rounding is the whole feature.** A client subtracting the two day-denominated columns
  computes `round(T/f) − round(d/f)`, and that is not `round((T − d)/f)` wherever the drift is not a
  whole multiple of the activity's hours-per-day — which a sub-day duration makes ordinary, because a
  successor of a four-hour task starts half an eight-hour day in. On a critical bar nudged a day and a
  half, the naive form reports two days past its float and the correct one reports one. No client can
  compute the right answer at all: minutes are persisted for neither input.
  
  Negative is the feature, not an error. A bar placed past what its own float allows has negative
  remaining float, and that is exactly what it is for; there is no CHECK constraint refusing it.
  
  Nothing reads it yet — no screen, no column, no lens. The pure forward and backward passes are
  untouched, so early and late dates, float, criticality and the project finish are byte-identical.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Record whether two revisions' placements COULD be compared, so a later reader is not misled.
  
  A baseline captured before placements were frozen holds no `placed_start`, `placed_finish` or
  `visual_start`, and no backfill is possible — writing one would state as history a placement that
  baseline never saw. The revision comparison now reports that on both routes as
  `placementNotAssessableReason`, null when both sides recorded a placement.
  
  It is a nullable REASON and deliberately not a three-valued verdict. A verdict is a thing you can
  default, and `?? 'MATCH'` is a defensible-looking line to write beside one; absence of a reason is
  the only thing that can mean "comparable", and absence cannot be defaulted into existence. The
  mistake is closed by making the shape wrong for it rather than by remembering not to make it.
  
  The flag is a second one beside the existing shape-snapshot flag rather than a widening of it. The
  two levels are written by different milestones, so a baseline can carry either without the other,
  and folding them is wrong in both directions and silently: a shape-complete baseline would report
  its placement as recorded when it is not, and a placement-complete one would report its logic as
  unrecorded.
  
  The reason fires whether or not either plan holds a placement. That is the rule all three snapshot
  levels are written under — a reason that appeared only when there was something to compare could
  not separate "nobody looked" from "we looked and there was nothing". Every comparison against an
  existing baseline therefore now carries it, which is correct rather than noisy.
  
  **Nothing renders it, and nothing compares placements yet either** — the ghosts and the delta still
  run on the early dates on both sides. So `null` means "nothing prevents a comparison", never "one
  was done", and both DTOs say so. The field ships ahead of its consumer deliberately: what it
  records is **unrecoverable after the fact**, because a baseline captured without the placement
  columns can never be told what they held.
  
  The CPM engine is not imported and no migration runs.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the placement schema, dark: three placement columns and a snapshot level on the baseline tree,
  `activities.remaining_float`, and the `placement_migrations` record.
  
  Nothing reads or writes any of them yet — no DTO, no service, no engine input — so the API's
  behaviour is unchanged and the ADR-0034 recalculation parity gate is untouched by construction.
  The migrations ship ahead of their consumers deliberately, so a schema failure and a behaviour
  failure land in separate releases (the ADR-0125 precedent).
  
  `baselines.placement_snapshot_level` defaults to `NONE`, which is the literal truth of every
  existing row: a baseline captured before this migration froze no placement, and `NONE` says
  nobody looked rather than claiming there was nothing to look at (ADR-0126). None of the seven
  new nullable columns takes a `DEFAULT`, for the same reason — a value that cannot be known for
  a pre-existing row must not be fabricated for it.
  
  Proved against a POPULATED database rather than a pristine one (ADR-0107): all three migrations
  commit, no heap is rewritten, no existing value changes, and each assertion was made to fail
  first. The committed `placement-schema.e2e-spec.ts` asserts only what `prisma:check-drift`
  structurally cannot see — the absence of CHECK constraints — and carries its own negative
  control.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat!: one planning surface — `schedulingMode` leaves the API and the toolbar
  
  A bar is drawn where it is placed, on every plan. ADR-0033's `EARLY` / `VISUAL` split is collapsed:
  the Early | Visual selector is gone from the command surface, and `schedulingMode` is gone from
  `CreatePlanDto`, `UpdatePlanDto` and `PlanResponseDto`.
  
  BREAKING CHANGE: `POST …/projects/:projectId/plans` and `PATCH …/plans/:planId` now answer **422**
  to a body naming `schedulingMode`, and `PlanResponseDto` no longer carries it. A client that still
  sends the field is refused rather than silently ignored, which is deliberate: a silently-dropped
  field would let an old client go on "setting the mode" for ever, succeeding, and changing nothing.
  The Prisma column and its enum are untouched in this release.
  
  Three capabilities that shipped beside the mode are **kept and ungated** — the read-only Late-start
  overlay, the Visual-conflict legend key, and the display-only Go-to-date control — because none of
  them ever read `schedulingMode`. `VITE_SCHEDULING_MODES` is retired with the capability it gated.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A baseline freezes the placement, not just the network's answer.
  
  A capture recorded where the network said work could go and never where a planner had actually put
  it. `baseline_activities` now freezes the engine's effective-Visual span (`placed_start` /
  `placed_finish`) and the planner's own hand-placement (`visual_start`) beside the early and late
  columns, and `baselines.placement_snapshot_level` records that it looked.
  
  The third column is not redundant with the other two. After the mode collapse the placed span is
  what every view draws, so a variance read needs it frozen — but "did a planner put this here, or did
  the engine?" is answerable only from `visual_start`, and an activity nobody moved has a placed span
  identical to its early one.
  
  The level is written unconditionally, for the third time in this table and for the same reason as
  `cost_snapshot_level` and `revision_snapshot_level`: zero placements on a FULL baseline means there
  genuinely were none, and the same nulls on a NONE baseline mean nobody looked. A row count cannot
  separate those. It is the likelier slip here than for its two siblings, because an unplaced plan's
  placement columns are all null and look like nothing worth recording.
  
  It depends on the effective-Visual pass having been taught the pure pass's branches first. Before
  that, a progressed activity's placed span ran at full duration from the data date and an LOE or WBS
  summary collapsed to a point — and a capture taken then would have frozen all of it immutably. The
  new e2e uses exactly that fixture for that reason; a plain five-task plan passes against the defect.
  
  Its sibling case is the one that earns its keep: on an unplaced plan the placed and early spans are
  equal by definition, so freezing the early span twice satisfies every assertion. A second fixture
  with one hand-placed bar makes that a failing state instead of an indistinguishable one.
  
  Nothing reads the new columns yet. No DTO exposes them, the CPM engine is not imported, and the
  recalculation parity gate is untouched.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Derive a cross-plan interface from the upstream predecessor's **placed** dates, not its earliest.
  
  A live cross-plan dependency's forward bound (ADR-0045 §2) folded the upstream predecessor's
  persisted `earlyStart`/`earlyFinish` into the successor's ADR-0043 external instants. It now folds
  its **placed** span — the effective-Visual start/finish the engine writes for every activity. A
  programme interfaces on where the upstream work is planned to happen, not on the earliest the
  network would allow it to, and that is the answer a downstream planner would give if you asked them
  when the handover is. Before this epic collapsed the `EARLY`/`VISUAL` split there was no single
  column that meant that, which is why the derivation read the earliest one.
  
  **The backward direction is deliberately NOT the mirror of it.** `successorLate*` stays
  `successorLate*`: a placement is a statement about where work is planned to start, there is no such
  thing as a placed late finish, and the latest a network tolerates is a question a hand-placement is
  not an input to. The symmetry is tempting enough that a structural test asserts the negative rather
  than leaving it to a comment — and that test was verified red both ways, so renaming the backward
  side fails it and switching only one of the two forward producers fails it.
  
  **Both recalculate routes carry the change**, because the derivation runs inside ordinary
  single-plan recalculation whenever the plan has any active cross-plan edge — not only inside
  `…/recalculate-programme`. A plan with no cross-plan edges is unaffected in either route, and no
  request or response shape changes.
  
  The fields are renamed with the switch rather than left reading `predecessorEarly*`. A name that
  says "early" over a column holding placed dates is the silent redefinition this epic refuses
  everywhere else, and it is the defect most likely to survive review: every call site keeps
  compiling and every test keeps passing while the word stops being true.
  
  The pure engine is untouched — `computeSchedule` still never sees a cross-plan edge, its arguments
  are assembled exactly as before, and the change is entirely in which persisted column feeds them.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Convert the drag-created constraints into hand-placements, once, and tell the planner what changed.
  
  Before this epic, dragging a bar in Early mode wrote a binding `START_NO_EARLIER_THAN` at the drop
  date. The collapse replaced that with a first-class `visualStart` — `apps/web/src` now contains zero
  live `SNET` writes — so the estate carries constraints that are really hand-placements wearing a
  constraint's clothes. A one-time SQL migration converts the **binding** ones and leaves the other
  three classes alone.
  
  **The bars do not move**, and that is derived from the engine rather than asserted: before, the
  forward clamp put the bar at the constraint date and the placed pass applied the same clamp; after,
  the placed pass reads the `visualStart` the migration wrote. Identical, and successors do not move
  either. What does change is the network pass downstream — a successor's earliest falls, its float
  rises and its criticality can change. That is the point: **the float that was never genuinely
  constrained comes back.**
  
  **Three classes are deliberately untouched.** An _inert_ constraint (logic already overtook it)
  would place the bar earlier than logic allows. An _unclassified_ one is unmeasured against its
  constraint, and one of the two ways that arises never clears — a started activity's actual start
  bypasses the clamp, so it reads below its constraint in a schedule computed seconds ago. And an
  activity **already carrying a placement** is excluded because a row can hold a stale placement _and_
  a binding constraint: measured, removing that one clause destroys 706 hand-placements on a
  102,000-activity estate.
  
  **It bumps `version`, departing from every other data migration in this repository, and the
  departure is the load-bearing part.** The convention exists so an _engine_ write stays invisible to
  optimistic locking; this writes a _planner-owned input_ and wants the opposite. The activity editor
  resends the constraint on every definition save, seeded from the row the dialog was opened with, and
  the batch placement route additionally resends `visualStart` — so a tab left open across the deploy
  would otherwise silently re-write the stripped constraint, and through the batch route would clear
  the placement the migration had just written. The bump turns both into the existing non-destructive
  conflict message.
  
  **The act is irreversible and permanently unauditable** — the activity PATCH route is classified as
  plan content and excluded from the audit log by design — so every conversion is recorded in
  `placement_migrations` with the constraint and the label it replaced, and a new read route
  (`GET …/plans/:planId/placement-migration`, any member) surfaces it. The plan workspace shows a
  dismissible notice naming the count and the consequence. It says the float **will** change at the
  next recalculation rather than that it already has: the migration cannot touch the computed columns,
  and the notice appears the first time the plan is opened, which is before any recalculation.
  
  The notice is the canvas dock's lowest-precedence strip, so it never covers a failed write, an armed
  tool or the empty-plan prompt — it waits, and costs the diagram no height.
  
  **Measured, against a real database with every prior migration replayed:** 116–143 ms converting
  2,826 rows on a 102,000-activity estate, and 5.4 ms on the deployed one. It sequentially scans
  `activities` once, which is the correct plan — the predicate is a whole-table question with no
  selectivity any index can offer, and forcing the index-driven shape instead measures 211 ms, 1.5–1.8×
  slower. So there is no new index, and that decision rests on a measurement rather than an instinct:
  an index for a once-ever statement would cost every activity write for ever, and would not even win
  the once.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Teach the effective-Visual pass the branches the pure pass has: actuals, derived spans, and the WBS
  rollup.
  
  The epic that introduced Visual mode claimed "Early is Visual's resting state" and cited a fixture of
  five plain unprogressed tasks — true of that fixture, false of any plan anybody has reported progress
  on. Pass 1 freezes on a reported actual, schedules the **remaining** work, derives a Level of
  Effort's span from its hammock and rolls a WBS summary's up from its children; Pass 2 had none of
  those, so a progressed or grouped activity rendered in two different places depending on which basis
  a view read.
  
  Four things are corrected, all in the placed basis only. A reported actual freezes the placed bar
  exactly as it freezes the early one, so a placement is inert against it. The placed bar's length is
  now read the way the early bar's is — from the computed instants, not the input duration — so an LOE
  and a WBS summary stop collapsing to a point wherever they are drawn and a progressed activity stops
  being drawn at full length. And an unplaced summary now renders at its rolled-up start rather than at
  the data date.
  
  Nothing about the pure forward/backward pass changes: early and late dates, float, criticality and
  the project finish are byte-identical, and all 264 pre-existing engine tests pass unedited, which is
  the before/after oracle. Pass 2's propagation is unchanged too — the summary correction is a display
  read, and a summary is never a predecessor.
  
  Every clause is pinned by a mutation verified to fail against the defect it guards, including the
  careless port that would collapse a zero-duration task by re-deriving a rule instead of sharing it.

### Patch Changes

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Say where a bar is, in the sentence a screen reader hears and in the mark on the bar.
  
  The parallel accessible listbox is the only route a screen-reader user has to a bar on the diagram,
  and it announced the **network's** dates while every bar has been drawn at its **placed** dates
  since the collapse. A planner with a hand-placement saw one span and was told another. It now
  resolves through the same shared function the painter, the Gantt and the print document use, which
  makes the read-only Late overlay correct for free.
  
  The warning triangle on a conflicting bar marked the **start** for both kinds of conflict. A
  placement that has overrun a deadline is a breach of the bar's **finish**, so the mark pointed at
  the end of the bar nothing is wrong with — typically with the pin for the overrun bound sitting at
  the other. It now marks the edge that was breached.
  
  Neither defect was visible in the tests, for the same reason: every fixture had the placed dates
  null beside a real network date, which is a row the product cannot produce, so the two bases were
  indistinguishable in every case.
  
  Also: the baseline variance read is recorded as **not** placement-aware (`docs/TECH_DEBT.md` [#359](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/359)) —
  after the constraint strip it reports a converted activity as ahead of baseline when its bar has not
  moved, and the honest fix changes a public contract, so it is filed rather than folded in.

- [#639](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/639) [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - An export now says when a plan's hand-placed bars will not survive the file.
  
  No interchange format encodes a hand-placement, so the receiving tool reads every activity
  at its computed dates. The export report names how many activities are affected, once,
  rather than leaving the reader to discover it in the other tool. Nothing changes for a plan
  nobody has hand-placed, and no exported byte changes either way.
- Updated dependencies [[`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6), [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6), [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6), [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6), [`3ce6ed5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3ce6ed5d0dafac9ea8e26eb499ca8d24fc60cef6)]:
  - @repo/types@0.34.0
  - @repo/interchange@0.9.1

## 0.69.0

### Minor Changes

- [#637](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/637) [`fcaba7c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fcaba7c7d9588f838bcfeaa5bb99a5438de091d7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Staff diagnostics gains eight entries sizing the estate ahead of the
  one-planning-surface epic: hand-placed plans and activities, baselines captured
  over a placed plan, the Start-No-Earlier-Than population split by what each
  constraint currently does, how many of those a full baseline could restore, and
  how many placements sit on a plan still in Early mode. Read-only counts with no
  caller input, like every other entry in the registry.

  _(This entry said "seven" and named three of the four constraint-population
  counts when it shipped in `0.69.0`. The changeset was written before the
  Early-mode reading was added and was never re-read against what landed —
  a count nobody re-derived, in a permanent user-facing artefact.)_

## 0.68.0

### Minor Changes

- [#630](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/630) [`c4a65a8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c4a65a8f66619ea279af40bd461f9ece052f1c52) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Client and Project detail state how much they hold, and the audit log's empty column is gone.
  
  A client's header now says "4 projects"; a project's says "16 plans · 2,880 activities across its
  plans". Each count is **absent rather than zero** when it could not be taken, because a zero is a
  claim that there are none and nothing on the screen can tell a fabricated one from a real one. The
  activity figure counts every activity row — WBS summaries, levels of effort and milestones as well
  as tasks — and says so.
  
  The counts are on the detail reads only. Adding them to the list routes was measured at 14.5 ms
  against 0.034 ms and, worse, abandons the keyset index, so a page of clients would cost
  O(all projects in the installation) rather than O(page).
  
  A plan count on a client was built and withdrawn on its own measurement: it plans as a sequential
  scan once the client holds a substantial share of the projects table.
  
  The audit log loses its `Outcome` column, whose every cell was empty on a healthy installation — the
  outcome now rides on the event row, with success still announced to a screen reader. Recently
  deleted's blocked-restore control names the blocker under the row rather than mid-sentence in its own
  label.

### Patch Changes

- Updated dependencies [[`c4a65a8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c4a65a8f66619ea279af40bd461f9ece052f1c52)]:
  - @repo/types@0.33.0

## 0.67.0

### Minor Changes

- [#626](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/626) [`f3b13b5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f3b13b53ccf6ec031fb2741563d8aea660c81fe2) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The clients list can be searched. It was the only one of the three organisation lists with no way
  to narrow it — 123 clients is six and a half screens of scrolling with nothing to type into — and
  the search now works the way the calendars and resources libraries already do: case-insensitive,
  in the URL so a narrowed view survives a reload and can be pasted to a colleague, with the same
  always-present `Clear filters` beside it.
  
  The API gains an optional `q` on the clients list. Sending nothing returns exactly the page it
  returned before.

### Patch Changes

- [#626](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/626) [`f3b13b5`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f3b13b53ccf6ec031fb2741563d8aea660c81fe2) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Seventeen buttons visibly dim again while they are saving. Converting them away from the browser's
  own disabled attribute — so that pressing Save with the keyboard no longer throws you to the top of
  the page twice per save — silently took the greying-out with it, because the styling was attached to
  that attribute and nothing else. Since then, pressing Save, Create or Sign in changed one word and
  gave no other sign that anything was happening. All six sign-in and account forms were affected.
  
  The clients list now says how many clients your search found. Both other library screens have
  announced that for months and this one never did, so anyone using a screen reader typed into the
  search box and heard nothing at all.
  
  Clearing a search from the "no clients match this search" message no longer loses your place on the
  page. The same fix applies on the calendars and resources libraries.
  
  Changing a colleague's role on the Members screen keeps your place while it saves, and a second
  change made before the first finishes is ignored rather than queued.
  
  The audit log and My activity announce what they record to a screen reader while the "What this
  records" section is still closed. They did not before: a collapsed disclosure is skipped when a
  browser works out a description, so the rule was only ever announced once it was already on screen.

## 0.66.0

### Minor Changes

- [#618](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/618) [`ecc3f8e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ecc3f8e9d9e73d4ad8d9a877030768c2b35e22f8) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - "Where the work stands" puts flagged programmes first, so a broken constraint is the first thing the
  landing says rather than the sixth.
  
  The section borrowed its order from "Recently changed" — deliberately, with a written argument that
  "a second ordering rule would be a second opinion about which work matters most". That treats a
  borrowed rule as a neutral one, and it is not: recency is **intrinsic** to the section answering
  _what happened and who_, and merely **inherited** by the section answering _is the programme
  healthy_. So the only place on the landing reporting programme health had no say in what its reader
  saw first, and the one plan with a broken constraint sat under five healthy ones that happened to
  have been touched more recently.
  
  Measured before and after in one sitting on one fixture: the flag moves from **y = 1398 to 831** at
  1646, and **1378 to 811** at 1920, against a 1,000 px fold — so the landing now answers **all seven**
  of the questions it claims to, at both widths, for the first time since that condition was written.
  Page height, both sections' geometry, every measured section width and the single `…/overview`
  request are **identical** either side: the change reorders at most eight rows and costs no layout.
  
  The rank is a **boolean**, not a count or a severity — a plan with four visual conflicts is not more
  urgent than one with a broken constraint, and the flag kinds are not comparable — and the sort is
  stable, so within each group the recency order survives untouched. The order is now stated on the
  `planStanding` DTO, because it is a contract a consumer could reasonably rely on.
  
  The two sections now disagree about order where a reader can see both at once, which the two-column
  landing made visible. Accepted: they answer different questions, and matching orders bought
  agreement by making one of them answer neither.

## 0.65.0

### Minor Changes

- [#614](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/614) [`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Every row of the organisation landing's "Recently changed" now says whether its plan's figures are
  current.
  
  Three states, deliberately not one flag: a plan that has **never been calculated** reports a null
  `scheduleComputedAt`; one **edited since** it was calculated reports `editedSinceCalculated`; and a
  current plan renders nothing at all, because silence is the healthy state and a line saying
  otherwise would claim more than the check can know.
  
  It costs no extra query — one more column on the read that already runs, compared against the
  `GREATEST(plan, newest activity, newest dependency)` that read already computes.

- [#614](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/614) [`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The organisation landing separates live invitations from expired ones, and the two counts now
  agree with the list they link to.
  
  `pendingInvitationCount` is **replaced** by `liveInvitationCount` and `expiredInvitationCount`.
  It summed two facts a reader acts on differently — one they chase, one they must re-send, since
  `accept()` refuses an invitation past `expiresAt` — and it filtered on `status` alone, so it
  counted soft-deleted rows that `GET …/invitations` excludes. That is why the landing could say an
  invitation was pending while Members showed none.
  
  Both counts and the list now use one shared predicate, computed against a single instant, so they
  cannot mean different things by "pending". Both fields are omitted together for a reader without
  `invitation:read`, never sent as `0`.

- [#614](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/614) [`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The organisation landing now says **where each recently-changed programme stands** — its finish, how
  far that has moved against the active baseline, and anything the last recalculation flagged.
  
  Movement is a **three-valued union, never a nullable number**. `MOVED` carries signed working days
  (positive is later), `UNCHANGED` names the baseline it matched, and `NOT_ASSESSABLE` carries one of
  five reasons — no activities, not yet calculated, no baseline, a baseline with no finish, or a plan
  calendar with no working time. A `?? 0` would have told a reader their unbaselined programme is
  exactly on the plan they never captured, so the union has no numeric fallback and the compiler
  refuses that shape. Each reason has a different remedy, and each is rendered as a **sentence** rather
  than a dash: a row of em dashes reads as breakage, not as absence.
  
  The measurement frame is the revision comparison's, not a second one — working time on the plan's own
  calendar, divided by the baseline's frozen hours-per-day factor. Two numbers on one product derived
  on different calendars is a worse defect than any residual in either. A calendar that cannot be built
  or walked makes **that plan's** movement unassessable rather than failing the whole landing, because
  one bad calendar among eight must not answer the first screen after sign-in with an error for
  everybody in the organisation.
  
  **The CPM engine is not invoked.** Every figure is a column the last recalculation already persisted,
  so `computeSchedule` is neither called nor imported by the read or by the pure derivation beside it —
  pinned structurally — and the recalculation parity gate is untouched by construction. The section is
  **omitted rather than emptied** for a caller who may not read schedules, and the gate runs before the
  read is issued rather than after it returns.
  
  Measured before it shipped: at 3,000 plans and 120,000 activities the endpoint's p95 is 59.3 ms
  against a 200 ms bar, and the standing query's estimated cost is flat across every shape — 642 at the
  largest — which is the signature of a read driving off its plan-id filter rather than scanning the
  organisation.
  
  **Flat is a property of the estimate and not of the wall clock**, and the distinction is stated
  rather than glossed: `activities.plan_id` is a high-cardinality UUID, so Postgres assigns it one
  blended per-value row estimate whatever a plan actually holds. Measured against a 2,000-activity
  plan the aggregate really does 2,000 rows per plan and 43 ms, under an estimate that reads like the
  40-activity shapes'. The read is bounded by the **number of plans** on the page (at most eight, which
  is the property that matters) and not by how large each one is.

### Patch Changes

- Updated dependencies [[`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33), [`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33), [`202727e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/202727e496ad2f005f3ba1f2fd8a75ffbf9bdb33)]:
  - @repo/types@0.32.0

## 0.64.0

### Minor Changes

- [#582](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/582) [`e2fcc81`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/e2fcc8146e3fe3d23cfc281d5b9db0906898635b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add `GET /api/v1/staff/diagnostics` — counts, and nothing else (ADR-0140).
  
  The question that decides whether a defect is worth chasing — how many activities, across how many
  plans — has never been answerable without `docker compose exec db psql`, which is wider, unaudited,
  unrated and unreachable by the person who needs the number. The route returns integers: how many
  rows each named question was asked of, how many answer it, and how many plans and organisations
  those rows fall in. No plan, client, project or activity is ever named, at any size.
  
  It narrows ADR-0086 D6 rather than claiming to sit outside it — the SQL reads `activities`, `plans`,
  `calendars`, `resource_assignments` and `resources` — and says so. ADR-0086 D1 is untouched: no
  `Principal` is minted, no member service is called, and the three structural assertions that hold
  that property pass unedited.
  
  Two diagnostics ship: the driving-resource day-factor divergence `docs/TECH_DEBT.md` [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/86)'s M0-T3
  asks for, and the inherited-plan-calendar half ADR-0139 fixed. Both are retrospective — they size
  whose stored numbers changed meaning, not a live defect.
  
  The route accepts no parameter of any kind. That is the decision rather than a small API: a
  parameterless aggregate cannot be used to ask about anybody in particular, and a filter would make
  it a differencing oracle. A structural gate refuses an input decorator on the handler.
  
  It also carries the staff surface's first per-handler rate limit, 6 / 60 s against the 30 / 60 s
  every other route there inherits: the others read a small table and cost single-digit milliseconds,
  this one runs four aggregates over every activity in the installation, measured at 327 ms a press at
  102,000 activities. The structural gate that pinned "exactly one `@Throttle`" now admits a strictly
  tighter override, enumerated with its reason, and still refuses a widening one.
  
  Each row carries a `nature` — `retrospective` or `prospective` — saying whether a non-zero count
  describes work that is wrong now or work whose stored numbers changed meaning when a release landed.
  Both entries are retrospective today.

## 0.63.0

### Minor Changes

- [#580](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/580) [`0db3493`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/0db3493b6e74704997ef2e37693f435214604651) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Float is measured in the same days as the duration beside it.
  
  An activity that inherits its plan's calendar — the default, since `calendar_id` is only set when
  somebody chooses a different one — had its float converted to days against a 24-hour day, while its
  duration was converted against the plan's real one. The same activity therefore reported five days
  of work and two days of float over a five-day window, on two different day lengths.
  
  `total_float`, `free_float` and `visual_drift_days` now use the calendar the activity actually
  schedules on. Dates, stored minutes and criticality are unchanged: the engine computes in minutes
  and was always right; only the day-denominated read-out was wrong.
  
  **One number changes for readers, and it goes up.** The product was UNDERSTATING float on any plan
  whose calendar is not a 24-hour one — a five-day window read as two days of slack. It now reads
  five. Nothing became tighter; slack that was always there is now visible.
  
  **A stock plan is unaffected.** A calendar built from full working days derives a 1,440-minute
  standard day, for which the old conversion was already correct. What is affected wholesale is any
  plan on a shorter working day — which every schedule imported from P6 is, because an XER file's
  calendar carries its own hours-per-day and eight hours is the usual figure.
  
  One consequence worth knowing before it surprises anyone: comparing a baseline captured before this
  release against live afterwards will show float as having changed, because the baseline froze the
  old figure. No date moved and no work moved. The same is true today of any edit to a calendar's
  hours-per-day, and it is recorded in the debt register rather than fixed here.

## 0.62.0

### Minor Changes

- [#578](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/578) [`13f8329`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/13f8329fce7256c18f1b2ce50d4f718fe8af971e) Thanks [@claude](https://github.com/apps/claude)! - A duration is measured on the calendar the work happens on.
  
  For a resource-dependent activity whose driving resource works to a different calendar, the day-
  denominated fields — duration, remaining duration, levelling delay, and relationship lag — were
  measured on the activity's own calendar while its float was already measured on the driver's. One
  activity could therefore report a five-day duration and two days of float on the same row, on two
  different day lengths.
  
  They now all use the calendar the activity schedules on (driving resource → activity → plan), which
  is the rule the engine has used since resource-dependent scheduling shipped.
  
  **One number changes for readers, with no stored value and no date moved.** A resource-dependent
  activity driven by a resource on a different calendar will report a different `durationDays`,
  `remainingDurationDays` and `levelingDelayDays` — for example 2,400 stored minutes on a 24-hour
  driving calendar now reads `2 d` where it read `5 d`. The stored minutes are unchanged, the dates
  are unchanged, and the new number is the one that describes what the programme actually reserves.
  Only an activity of type `RESOURCE_DEPENDENT` with a driving resource whose calendar's hours-per-day
  differs from its own is affected.
  
  The activity read gains `drivingResourceCalendarId`, so a client can tell which day length a
  duration is expressed in without one request per row. It is `null` for every other activity, and
  for one whose driver is missing or inherits. External guests adopt the corrected figures; the
  resource itself stays invisible to them.

## 0.61.1

### Patch Changes

- [#500](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/500) [`2fb3be7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/2fb3be76388830cb26704bc3c99db58abb653311) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A performance reading records which sitting it belongs to, and the protocol it was taken under.
  
  `perf_probe_results` gains two additive nullable columns — `sweep_id`, so the readings from one
  press of **Run all measurements** are recoverable as one sitting, and `frames_per_phase`, the frame
  budget a phase actually ran for. Neither is backfilled: a NULL `sweep_id` means the reading was a
  single press, which is true of every row taken before this, and a NULL `frames_per_phase` means the
  protocol was not recorded rather than that it was the default.
  
  The columns shipped dark. This releases the API that accepts them, which has to reach a host before
  any client writes them: the global pipe rejects an unknown property with a 422 that loses the whole
  POST, and `apps/web` and `apps/api` are independent images pulled independently.

- [#501](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/501) [`cb38638`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cb38638ad3e9b2c4566b0d4b9755c0b778bba452) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The performance panel's gate pass, and four corrections that reach a reader.
  
  The full-screen measurement overlay now takes the whole page out of the keyboard's reach while it
  covers it, rather than only this panel's own controls — six other panels sit beside it on the staff
  console, and Tab from Stop was landing on a control hidden behind the canvas.
  
  A complete sweep is **six readings**, not four: the caption and the partial notice were counting
  steps and calling them readings, over a table that shows one row per reading.
  
  The API's published spec is corrected in two places. `counts` and `thresholds` are named on the
  response with the same shapes the request already names, both history reads declare the 422 an
  out-of-range `limit` reaches, and `framesPerPhase`'s description no longer halves the frame count
  for a paired measurement.
  
  Each sitting's Copy button, its own machine facts and its warnings are now reachable to assistive
  technology from inside the table they belong to, and a retry announces that it is running.

## 0.61.0

### Minor Changes

- [#491](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/491) [`5d84bd0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5d84bd051d0606a95db589e5fb9365c3414886af) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the cross-plan revision comparison: compare a revision of one plan against a
  revision of another, matched on activity code.
  
  An import always targets a new plan, so a re-issued programme arrives as a sibling
  plan rather than a baseline — and the existing comparison, which matches on
  activity id, has nothing to say about two plans whose ids name nothing in common.
  
  The new org-scoped `GET …/cross-plan-revision-compare` reports the correlation
  coverage first, then the same delta, change list and geometry the plan-nested
  route returns. Two plans that share no codes get a 200 with a typed reason and no
  delta rather than a fabricated one. Every activity id resolves in the anchor plan;
  a row that exists only in the other plan carries a null id, so a client omits its
  reveal control rather than offering one that navigates nowhere.
  
  The plan-nested route is unchanged.

### Patch Changes

- Updated dependencies [[`5d84bd0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5d84bd051d0606a95db589e5fb9365c3414886af)]:
  - @repo/types@0.31.0

## 0.60.0

### Minor Changes

- [#483](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/483) [`39de20b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/39de20bc5fbaada1804c752fbe96b5af9f58e8f1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Measure the canvas on the machine somebody actually uses.
  
  `docs/TECH_DEBT.md` [#75](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/75) has one real-hardware reading, and it exists because a
  person ran a terminal command once. The staff console now has a control that
  takes the same measurement in the operator's own browser and records it — the
  scenario, the framing, the machine, the numbers and the bars they were judged
  against.
  
  The measurement runs in the browser and a server-side job is refused. The API
  runs headless in a container where Canvas 2D can come from a software
  rasteriser, and that container's own no-change baseline moved more than tenfold
  between two runs an hour apart. An authoritative-looking number from the wrong
  machine is worse than none, because somebody acts on it.
  
  The server stores the samples and the thresholds, and does not judge. The
  verdict is derived on read by the same judge the command-line driver uses, so a
  reading stays readable against the bar it was actually taken under rather than
  the bar in force when somebody reads it. `INDETERMINATE` is a first-class
  verdict: a machine that cannot resolve the question says so instead of guessing.
  
  Two new staff routes, both audited — `POST /api/v1/staff/probe-results` is the
  console's first write — and a 365-day retention period that is swept like the
  other two tables.

## 0.59.0

### Minor Changes

- [#479](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/479) [`d4270f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d4270f22e23f26fea265e1bf8224fb0dd50dcd52) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Say what changed between two revisions, in words and on the diagram.
  
  A comparison already reported what entered and left the critical path and how
  far the completion moved. It now also reports what somebody **edited**: added,
  removed, renamed, re-coded, re-typed, re-durationed, re-dated and criticality
  fall out of what a baseline already froze, and logic, constraints, calendar,
  WBS parent, lane and progress needed the snapshot extended — because a baseline
  froze the engine's output and almost none of its input.
  
  Two things are worth knowing before reading a comparison. Those six new classes
  are **permanently unavailable on any baseline captured before this release**: no
  backfill is possible, because writing today's logic into a historic snapshot
  would state as history a graph that baseline never saw, and the product says so
  in words rather than reporting "no change". And the list is ordered by **time,
  never by size** — a list sorted biggest-first, beside a completion that slipped,
  is a ranking of blame, which is the causal claim this feature deliberately does
  not make.
  
  `View ▾ ▸ Compare on diagram` puts the same comparison on the picture, off by
  default: where the changed bars were, what was removed — drawn in its recorded
  lane, which is the only reason removed work can be drawn at all — and which
  links changed. It states what it could not draw, because a diagram has no
  "showing N of M", and it says that logic changes are listed in words under
  Changes, because a link is not something the diagram can describe to a screen
  reader.

## 0.58.0

### Minor Changes

- [#476](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/476) [`5953f4a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5953f4a79deeff6d581c793f9c03ca8d1863659e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the revision comparison read model and its route: what entered and left the critical path
  between two computed schedules of one plan, and how far the completion moved.
  
  The route (`GET …/schedule/revision-compare`) ships **dark** — nothing in the web client calls it
  yet, and its entry point lands with the comparison dock. The CPM engine is not invoked: both sides
  are already-computed persisted output, so the recalculation parity gate is untouched by
  construction. It reports what moved and never what caused it.

### Patch Changes

- Updated dependencies [[`5953f4a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5953f4a79deeff6d581c793f9c03ca8d1863659e)]:
  - @repo/types@0.30.0

## 0.57.0

### Minor Changes

- [#474](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/474) [`57da30b`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/57da30b7c2e288104b4651a894b2f4ddb298b80a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Freeze the criticality rule a baseline's snapshot was computed under. Four nullable columns on
  `baselines`, copied at capture from the plan's engine-owned mirrors inside the plan advisory lock
  the capture already holds — never from the plan's client-settable options, which a settings edit
  writes without recalculating. `baseline_activities.is_critical` and `.total_float` are the output
  of a rule, so until now a baseline froze the output and not the rule, and a comparison against an
  older baseline reported a definition change as activities entering the critical path. NULL means
  the rule is unknown — captured before this shipped, or from a plan whose last recalculation
  predated the mirror — and is never a claim.

## 0.56.0

### Minor Changes

- [#472](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/472) [`5a5f00d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5a5f00dad951da2658a7814d6da73a06d7625e3f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Record the criticality rule each recalculation actually ran with. Four nullable engine-owned columns
  on `plans`, written by the recalculation's own freshness stamp from the same object spread into the
  engine's options. The plan's `criticalPathDefinition` / `criticalFloatThresholdMinutes` /
  `totalFloatMode` / `makeOpenEndsCritical` columns are its configuration and a settings edit writes
  them without recalculating, so they were never evidence of which rule produced the persisted
  `is_critical` and `total_float`. NULL means the rule is unknown — never recalculated, or
  recalculated before this shipped — and is never a claim.

## 0.55.4

### Patch Changes

- [#465](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/465) [`a953c35`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a953c357303d14c100587288203e12b4c2568814) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restoring a very large deleted phase no longer reports a failure for a restore that succeeded. The response read the restored rows back in one statement, which exceeds Postgres' bind-parameter ceiling above roughly 32,767 activities — sixteen times the largest case anyone has measured, but the restore itself had already committed by then, so the error described the wrong outcome. It now reads them in chunks.

## 0.55.3

### Patch Changes

- [#458](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/458) [`193e740`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/193e7408b2dc3a5fe369208804492de86da0ecf9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Restoring a deleted WBS phase no longer depends on the order Postgres happens to return its rows in. A cascade delete stamps one batch id across the whole subtree, and the restore now anchors on the batch's root — the only member whose parent is active at that moment — rather than on whichever row came back first.

## 0.55.2

### Patch Changes

- [#414](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/414) [`ae07681`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ae07681f5ab637d18631923a5a37430953fe4fa8) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The working-time horizon guard now maps to the typed 422 (`CALENDAR_WORKING_TIME_UNREACHABLE`) at
  every seam that reaches the engine's walk — float-paths, earned-value and resource-histogram
  previously answered a raw 500 on the identical error the recalculate and critical-path-test routes
  already mapped. The seam enumeration is now computed by a structural gate rather than remembered.

## 0.55.1

### Patch Changes

- [#410](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/410) [`f10762c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f10762ce5f37a1d235eaafcb9ca4741b54a4c1a5) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Correctness pass, phase 1 (api/seed): a calendar whose working time the schedule cannot reach
  now answers recalculate and the critical-path test with a typed
  `422 CALENDAR_WORKING_TIME_UNREACHABLE` instead of an unhandled 500 ([#205](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/205), the ADR-0071
  pattern), and the seeder sends a holiday exception as `isWorking: false` rather than the
  `windows: []` the API deliberately refuses — so the catalogue's non-working seasons are seeded
  instead of silently dropped.

## 0.55.0

### Minor Changes

- [#406](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/406) [`febf49d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/febf49d459f656cc9f05fe3988ccf7f6b98bb2b7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - DCMA metric 12, the Critical Path Test, computed for real (health M6): `GET
  …/schedule/health-check/critical-path-test` runs a read-only what-if — 600 working days injected
  into the front of the critical path on an in-memory copy of the graph — and reports whether the
  control run's completion carrier moved in step. Persists nothing (proved by an e2e reading every
  engine-owned column back), carries its own measured throttle (14/60 s), and returns the upgraded
  metric-12 row in the report's own shape. Adds the `NO_CRITICAL_PATH` not-assessable reason.

### Patch Changes

- Updated dependencies [[`febf49d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/febf49d459f656cc9f05fe3988ccf7f6b98bb2b7)]:
  - @repo/types@0.29.0

## 0.54.0

### Minor Changes

- [#404](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/404) [`55706c9`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/55706c9c11dc14d2263dc6d237161bf80883bdda) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The DCMA 14-point schedule health check: `GET …/schedule/health-check` computes all fourteen
  metrics from the persisted rows — no engine run, no lock, nothing written. The response is always
  exactly fourteen rows in ordinal order; a metric that cannot be computed says so with a typed
  reason instead of disappearing or failing the request. Thresholds and the offender cap travel in
  the payload, and the report carries no cost field at any depth, so one URL produces one document
  whoever reads it.

### Patch Changes

- Updated dependencies [[`55706c9`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/55706c9c11dc14d2263dc6d237161bf80883bdda)]:
  - @repo/types@0.28.0

## 0.53.1

### Patch Changes

- [#390](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/390) [`23497ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/23497ca242f5040965ad51e15cef46604553b8ad) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add `--cache --cache-strategy content` to every workspace lint script. Measured on `@repo/web`:
  114,951 ms cold to 8,032 ms with one file changed — a 14x win and 107 seconds off the local
  pre-push gate, with no change to what is linted. CI is unaffected in either direction, since a
  fresh runner has no cache file and always performs the full lint.

## 0.53.0

### Minor Changes

- [#367](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/367) [`4f7071a`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4f7071a13bde17ab492a8a3b42d28ba68ef22a37) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Move Better Auth from `~1.6.28` to `^1.7.1`, lifting the deliberate hold.
  
  The pin existed to stop 1.7 arriving unattended, because 1.7 scopes account identity by an `issuer`
  column and reads it in the sign-in predicate. That column shipped in the previous release, so the
  library can now follow. Verified with the suite that found the problem: `scripts/e2e-local.sh api`
  goes from the recorded 522-of-559 failures at 1.7 without the column to **565/565**, plus the three
  account journeys (public screens, password reset with session revocation, change password,
  verification enforcement) against a real API.
  
  Both workspaces move together. That was the intended default, but it is also **forced**: the
  dependency-claims register holds one verified version per package and resolves a package by the
  first matching store directory, so a split estate makes the gate verify the API's claims against the
  web client's copy — which it did, silently and green, while the API ran 1.7.1. The bundle
  falsification condition was measured anyway and passes with room: **+74 bytes gzip** on the initial
  bundle against a 5,120-byte threshold.
  
  All 37 `better-auth` citations were re-anchored at 1.7.1. Seven were unchanged, 25 moved, and five
  could not be placed mechanically and were read by hand — two of those are refactors that preserve
  the behaviour but need new anchors rather than shifted line numbers.

## 0.52.0

### Minor Changes

- [#365](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/365) [`15ceba8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/15ceba8e239d6500e76a56c0aae059627d315bfe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add `accounts.issuer` ahead of the Better Auth 1.7 upgrade.
  
  Better Auth 1.7 scopes account identity by issuer and reads the column in its sign-in predicate.
  The column lands **before** the library bump so the two halves fail separately: this release still
  runs 1.6.28, which never reads the column, and a database default lets a rollback to a pre-1.7
  image keep inserting.
  
  The migration is guarded rather than generated. Prisma's generated form for the model change is a
  single `ADD COLUMN "issuer" TEXT NOT NULL`, which succeeds on an empty table — so CI, which
  provisions a pristine database, cannot catch that it fails on a populated one, and the failure would
  land unattended inside the API's self-migrating entrypoint. It is five steps instead: repair any credential
  row whose `account_id` is not the user's id, add the column nullable, backfill guarded on
  `provider_id`, `SET NOT NULL` (which aborts loudly on anything the guard missed), then the default
  and Better Auth's declared `UNIQUE (issuer, account_id)`.
  
  The repair is not about `issuer` at all. 1.7's sign-in predicate also requires
  `accountId === user.id`, and a row failing that is told its password is wrong — after which
  reset-password writes the user a second account row rather than repairing the first, so the product
  appears to heal itself while the data goes wrong. It is guarded so it cannot itself create the
  duplicate the unique index would then refuse: it repairs only a user who has exactly one credential
  row, because a user with two wrong ones would otherwise have both rewritten to the same value and
  the index would abort the migration.

## 0.51.2

### Patch Changes

- [#363](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/363) [`c18f3f7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c18f3f76a2f02b5ba5b0764a60100dc931f6ae03) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update @changesets/changelog-github to 1.0.0.

- [#364](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/364) [`712971e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/712971efa3ffa6898f1feaed75dd350c2f726168) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Migrate the release workflow to changesets/action v2.

- [#361](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/361) [`1ea04a1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1ea04a1c64cd790bba657e62ce97dba2454167b7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update @changesets/cli to 3.0.1 and opt private packages back in to versioning.

## 0.51.1

### Patch Changes

- [#356](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/356) [`592ef63`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/592ef63289273a9d34738263f13c13495456149c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Update Better Auth to 1.6.28 and pin it to patch releases until the 1.7 account-issuer migration is designed.

## 0.51.0

### Minor Changes

- [#333](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/333) [`44f1c59`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/44f1c5951e010515e8e202c1efbb566d7701c37a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - "Jump back in" — the organisation landing now offers the plans you were recently working in.

  Up to five, most recent first, for **every** role: it is the one personalised section a Viewer or
  Contributor gets, because it is your own history rather than a list of things to act on. Opening a
  plan puts it at the top; opening one already listed moves it rather than adding it twice.

  It costs **no extra request** — the remembered ids ride on the overview call the landing already
  makes (`?recentPlanIds=`), which is what made it acceptable on the first screen after every sign-in.

  The browser remembers **ids only, never a name**. That is what makes a renamed plan show its
  current name, a deleted one simply disappear, and a plan you have lost access to vanish silently
  rather than 404 when you click it. The list is per-account and cleared when you sign out, so a
  shared machine never hands the next person your plan names.

## 0.50.0

### Minor Changes

- [#331](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/331) [`9577f68`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9577f68e8dbcc79e5e82227b3d3e6b163aba949c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Arm the retention expiry: deleted clients, projects and plans are permanently removed once they pass
  the retention period (ADR-0096 D2). Off by default — `RETENTION_HIERARCHY_ENABLED=true` arms it, and
  the clock is retroactive, so read the Recently deleted countdown before doing so. Each permanent
  deletion writes one `hierarchy.expired` audit event inside the deleting transaction, naming the item
  and its blast radius.

  Fixes a defect in the arming switch itself: it was declared with `z.coerce.boolean()`, which reads
  the string `'false'` as **true**, so the documented way to turn off the product's only aimable hard
  delete turned it on. It is now an enum that refuses any value it cannot read as a decision.

## 0.49.0

### Minor Changes

- [#282](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/282) [`4c77257`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4c7725737814d1e8566aa210718f87d24e4559fe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the Retention section to the staff console (ADR-0087 M3).

  `GET /api/v1/staff/health` gains a `retention` object — no new route, so no route-census entry and
  no second `staff.panel_read` row per page load — and `/staff` renders it below Mail health.

  The leading answer is **derived from the data, not reported by the sweep**: the age of each table's
  oldest surviving row against its configured period, which is true whether or not any sweep has ever
  run. The sweep's own bookkeeping resets on restart, so a last-run timestamp alone cannot separate
  "working" from "never armed". The section keeps three pairs of states distinct that a careless
  sentence collapses: an empty table ("no rows") from one whose oldest row is new; a process that has
  not swept from one that swept and deleted nothing; and a disabled sweep — which shows no last-run
  time at all, because a timestamp beside "disabled" reads as health.

- [#282](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/282) [`4c77257`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4c7725737814d1e8566aa210718f87d24e4559fe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Alert the operator when the retention sweep keeps failing (ADR-0087 M4).

  After three consecutive failed runs, one message is POSTed to `MAIL_ALERT_URL` — the existing
  webhook, reached through a `postAlert` function extracted verbatim from `OperationalAlertService`.
  Three rather than one, because a single failed sweep is usually a connection the next tick will have
  and the next tick is the retry; a channel that cries wolf gets muted. One message per incident, not
  per tick, and a clean run closes the incident so a later outage alerts again.

  The body carries counts and table names only — this POST leaves the system for a third-party chat
  service, and one of these tables holds attacker-controlled strings while the other holds customer
  addresses.

  Also fixes a sweep that **throws** being recorded as a clean run: `record([])` found no failed table
  and reset the counter, so a sweep crashing on every tick silenced this threshold and painted the
  staff console healthy. `recordFailedRun` now says so explicitly.

## 0.48.1

### Patch Changes

- [#280](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/280) [`5f0cd62`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5f0cd627ded0dd6b34f1788b549d2193f6d40cd9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The staff console is reachable from the account menu, and the Content-Security-Policy the image
  ships now matches the one the compose files state.

  **A Staff console item appears in the account menu** for allowlisted, verified accounts. Everyone
  else sees no such item — omitted rather than shaded, so it is indistinguishable from a product with
  no console at all. The gate is a live check against the API, not a build-time flag: staff-ness is
  read from `STAFF_EMAILS` on the server, which the browser cannot see and an operator changes without
  a release. The console shipped reachable only by typing `/staff`, which meant it could be deployed,
  working and unfindable.

  Refusals of that identity check are deliberately **not** audited. It is asked by the app for every
  reader, so a refusal is the expected answer rather than evidence, and recording it would fill the
  audit log with "somebody opened a menu" and bury the refusals that mean something — a caller who
  knows the console's panel URLs and is trying them. Those are still recorded.

  **Fixed: the web image's default policy carried no violation reporting.** The directives were added
  to the compose files when the report sink shipped and not to the image, so a deployment whose own
  compose omits the web environment block ran a policy that reported nothing — every page loading
  normally while the staff console's Security panel stayed permanently empty, which reads as "the
  policy is clean". The image's defaults now match, and a check asserts all three sources agree.

## 0.48.0

### Minor Changes

- [#269](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/269) [`862b232`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/862b232ece7c6a1cbd13a1273c62cdde2e860d37) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Staff console (ADR-0086) — SchedulePoint's own operations surface, plus mail alerting and a CSP
  report sink.

  The most privileged operations in this product were the only unaudited ones: checking whether mail
  is delivering, whether an account is stuck unverified, or what the Content-Security-Policy is
  blocking all meant `psql` on the host, leaving no record that anyone had looked. `/staff` answers
  those questions on a screen and records that it did.

  Staff operate the **installation** and reach no customer data — no clients, projects, plans,
  activities or notes, and no impersonation. That is structural rather than a rule: `StaffPrincipal`
  carries no memberships, no `can()`, no organisation and no role, so passing one to a member service
  is a compile error, and the cross-org 404 invariant is untouched because no code on that path
  changed. Staff-ness is an environment allowlist (`STAFF_EMAILS`) plus a verified address, and every
  refusal is the same 404 an unmapped route gives — including for an Org Admin — so the console is not
  an oracle for which addresses are staff. Refusals are audited too.

  Also in this release: mail failures become a durable row and an alertable webhook (`MAIL_ALERT_URL`)
  with a coalescing window, an optional external heartbeat (`HEARTBEAT_URL`), and an endpoint that
  collects browser CSP violation reports so the policy shipped in the previous release can be watched
  rather than assumed.

### Patch Changes

- Updated dependencies [[`862b232`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/862b232ece7c6a1cbd13a1273c62cdde2e860d37)]:
  - @repo/types@0.27.0

## 0.47.1

### Patch Changes

- [#266](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/266) [`3cf27de`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3cf27de4ea1fe34a4dbcd56038c03c3b8fa53fb3) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A large bulk delete no longer blocks everyone else on the plan.

  Deleting activities in bulk swept them one at a time — five statements per activity, up to about
  ten thousand of them, every one holding the lock that serialises structural writes on the plan. For
  the duration, nobody else could recalculate, edit or regroup anything in that plan. It is now four
  statements for the whole batch.

  Transactions also gained explicit timeouts, which the API had never had: a 15-second ceiling
  generally, and 60 seconds on the deliberately batched writes.

## 0.47.0

### Minor Changes

- [#264](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/264) [`d8d8c34`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d8d8c3455138654ae3e404d5f9657ef9b6c250e9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - `DELETE …/activities/:activityId` returns the delete batch id.

  The route answered `204 No Content`; it now answers `200 { deleteBatchId }`. Nothing about the
  delete changed — a cascade has always assigned that id, covering the whole subtree when the activity
  is a WBS summary — but a bodiless response meant a client could not call `restore-batch` on the rows
  it had just deleted. That is why undoing a copied WBS band had no redo: the undo deletes the copy's
  root and lets the cascade run, and the redo needs an id nobody was told.

  The **status code moves**, 204 → 200. A caller that reads the body is unaffected; a caller that
  branches on the status, or a generated client that treats 204 specially, is not — five of this
  repository's own e2e specs had to change `.expect(204)` to `.expect(200)`. Pre-1.0, that is a minor
  bump (CLAUDE.md §10).

## 0.46.0

### Minor Changes

- [#259](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/259) [`1d260f1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1d260f12002f52f7e19477aa1cbf3c72131d5696) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Batch activity operations: placements, bulk delete, and an id-stable batch restore.

  `PATCH …/plans/:planId/activities/placements` moves several activities in time (and
  optionally lane) all-or-nothing; `POST …/activities/bulk-delete` soft-deletes several as
  one act under one `deleteBatchId`; `POST …/activities/restore-batch/:batchId` reverses it
  with the original ids, so the dependencies between the deleted activities come back too.

  Every placement field is required but nullable — an omitted field is a validation error,
  never a silent clear — and the write seam names four placement columns and no others, so a
  bulk move cannot reach a definition field. A `WBS_SUMMARY` is refused by both batch routes.

## 0.45.0

### Minor Changes

- [#242](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/242) [`8b993ab`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8b993ab9dabb650fd0c41d29135fcd31e6c44df7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Bound every SMTP send at 10 seconds, and make wrong claims a gated defect class (ADR-0076).

  **The mail fix corrects ADR-0075's own central claim.** That ADR's risk table said mail delivery
  has "no request-path cost". It does: Better Auth's `runInBackgroundOrAwait` **awaits** the send
  unless `advanced.backgroundTasks.handler` is configured, nothing here configures one, and
  `InvitationsService` awaits its send in the handler outright. So sign-up, password-reset requests,
  verification resends and invitation creation each blocked on a live SMTP round trip bounded only by
  nodemailer's defaults — **up to ten minutes** on a socket that connects and then goes quiet. Every
  send now races a 10 s timeout it controls, taking the same swallow-and-log path as a refusal, so no
  caller-visible behaviour changes and every enumeration-uniformity property is untouched. The
  abandoned send gets its own handler, without which a late rejection would be _unhandled_ and Node
  would terminate the process — a bound added to stop an outage hanging a request would otherwise
  have converted that outage into a crash loop.

  **Operators: two log fields were renamed.** `mail.transport_unreachable` is now
  `mail.transport_check_failed`, and the failure record's `message` field is now `kind`. Update any
  alert built on the previous names. A new `abandoned: true` warn record marks a send that exceeded
  the bound and then failed anyway — filter it out when counting failures.

  **Sign-out now clears the cache on `onSettled` rather than `onSuccess`**, so a sign-out whose
  request fails (offline, proxy error, API restarting) no longer leaves the previous user's
  organisations, plans and activities in memory and on screen.

  **Two new CI gates, both pure filesystem reads.** `pnpm check:counts` re-derives `CLAUDE.md`'s six
  stage-banner figures — every one was wrong at a reconciliation pass, the correction told readers to
  re-run `ls | wc -l`, and five of six were wrong again a day later. `pnpm check:claims` pins the 34
  file-and-line citations this repository makes into `better-auth` and `better-call`: the version each
  was verified against, an anchor from the code at each cited line, and that no citation exists
  outside `scripts/dependency-claims.json`. Those citations are load-bearing — ADR-0074 hashes reset
  identifiers and ADR-0075 rejects an abort design because of them — and a minor bump moves every one
  while the prose keeps reading as authoritative. **A Dependabot bump of either package now fails
  CI**, which is the intended cost rather than a side effect.

  Also recorded: `docs/TECH_DEBT.md` [#99](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/99) (`/request-password-reset` leaks account existence through
  timing — narrowed from ten minutes to ten seconds, not closed) and [#98](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/98) (the guest share view scrolls
  sideways at 320 px, pre-existing and only observable once the canvas had height).

## 0.44.1

### Patch Changes

- [#240](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/240) [`dbee13e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dbee13e87830124873c1b39c0a17e62d34cca15c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **Waiting to verify your email now reads honestly.** The screen said "We sent you a link to confirm
  your address" — a claim the app cannot actually make, because a failed send never reaches the page.
  Somebody staring at an empty inbox was being told flatly that it had been sent. It now says a link
  _should_ arrive, shows the address it went to (a typo at sign-up is the commonest reason nothing
  turns up), and — if a new link does not help either — says to ask whoever set up your organisation,
  because at that point the problem is at our end and resending will not fix it.

  **For anyone running SchedulePoint themselves:** the API now checks the mail server is reachable
  once at start-up and logs `mail.transport_verified` or `mail.transport_unreachable`, with the host
  and port and never the password. It will not stop the API starting if the mail server is down — a
  relay blip overnight should not take the whole application with it — and it is deliberately not part
  of the health check. It cannot tell you everything: a key that can log in but not send, or mail that
  is accepted and then bounced, still only show up when a message is actually sent. Completing one
  real sign-up to a real mailbox remains the check that matters.

- [#240](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/240) [`dbee13e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dbee13e87830124873c1b39c0a17e62d34cca15c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **If you run this yourself, the term to alert on for mail failures has changed.** Every failed
  send now logs `event: "mail.send_failed"`, with a field naming which message it was (invitation,
  email verification or password reset), the recipient, and the error — never a URL or token.

  This matters because the previously documented signal could not fire. `docs/DEPLOYMENT.md` told
  you to watch for Better Auth's `Failed to run background task`; a change one day earlier made the
  mail adapter handle its own errors, so that line stopped being reachable from a mail failure. An
  alert set up exactly as documented would have stayed quiet through a complete mail outage. The
  deployment guide is corrected, along with a section that still claimed there was no password-reset
  flow.

  Nothing changes for people using the app. Delivery of these messages remains best-effort by
  design: a sign-up still succeeds even if its verification email cannot be sent, so the log is the
  place a broken mail server shows up.

## 0.44.0

### Minor Changes

- [#234](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/234) [`4013dcd`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4013dcd462eef2862fe51ae679de5b29b4ead184) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Account recovery: password reset now exists, and two blocking auth-wiring gaps are closed.

  `POST /api/auth/request-password-reset` used to answer `RESET_PASSWORD_DISABLED` — the product
  had no recovery path at all, not merely no screen for one. It now sends a reset link through the
  `MailService` port, which gains a `sendPasswordReset` message on both adapters.

  Two security fixes ship ahead of it, in that order deliberately:

  - Verification identifiers are **hashed at rest** with this app's own `hashToken`. Unconfigured,
    Better Auth stores them in the clear, so a reset row would have held a usable
    account-takeover credential for an hour. Landing the hash before the endpoint makes that window
    empty rather than short.
  - A completed reset now **revokes every other session**. It previously left them all alive,
    including a compromised one — and a compromise is a common reason to reset.

  Three credential events (`auth.password_changed`, `auth.password_reset_requested`,
  `auth.password_reset_completed`) join the audit vocabulary. The reset-request row takes the
  attempted-address attribution shape, so it is readable by the account it named and by nobody else.

  Better Auth's own logging is routed into Pino, so a swallowed mail-send failure reaches the
  structured stream instead of stdout.

  Also: the auth origin check is now explicitly enabled in every environment. Better Auth disables it
  under `isTest()`, which meant the e2e suite had been proving a weaker posture than production ships.

- [#234](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/234) [`4013dcd`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4013dcd462eef2862fe51ae679de5b29b4ead184) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Stop blocking every invitee from accepting an invitation (ADR-0074 M5).

  The accept screen refused anyone whose address was unverified — but unless a deployment enforces
  verification, **no** address is verified, so it refused everyone, telling them to confirm an address
  the server did not require and hiding Accept behind it.

  The invitation preview now reports whether this server actually enforces verification, and the
  screen refuses only when it does. The client had no other way to know, and guessing was the defect.

### Patch Changes

- [#234](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/234) [`4013dcd`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4013dcd462eef2862fe51ae679de5b29b4ead184) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fold the ADR-0074 M5 gate pass — six specialist reviews over the combined epic diff, and the
  flag-on recovery journey.

  The sharpest finding is a **server-side enumeration oracle**: Better Auth's anonymous
  `/send-verification-email` equalises timing to 500 ms and mints a throwaway token for the
  unknown-address branch so the work matches — and then rethrows a transport error, which
  `better-call` turns into a bare 500. A caller submitting a candidate address therefore got a
  distinguishable answer for "exists, unverified, and delivery just failed". `SmtpMailService` now
  swallows and logs, matching `sendInvitation`; the reset send does the same, holding the property
  rather than depending on a library internal for it.

  The rest are client-side: the same outcome was announced twice through two live regions in four
  components; focus was dropped to `<body>` whenever a form was replaced by its outcome; the sign-in
  `EMAIL_NOT_VERIFIED` state had no way back to the form; the invitation-accept flow lost the status
  announcement the old `InviteShell` carried; and `/verify-email` named "that link has been used" as
  the cause — the one cause that cannot produce that state, since a second visit to an
  already-verified address takes the library's success branch.

- Updated dependencies [[`4013dcd`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4013dcd462eef2862fe51ae679de5b29b4ead184), [`4013dcd`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4013dcd462eef2862fe51ae679de5b29b4ead184)]:
  - @repo/types@0.26.0

## 0.43.1

### Patch Changes

- [#232](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/232) [`1657e38`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1657e38b52a4dfd37b27e8e6a6f7de7d06012779) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Reconciliation pass at the ADR-0073 epic boundary (`docs/RECONCILE.md`, ADR-0058), and the two
  defects its step-7 review found.

  **Fixed: the email-verification token no longer reaches production logs.** `LoggingMailService` is
  selected whenever `MAIL_SMTP_URL` is unset — which its docblock called "i.e. development" but is
  equally the state of a production host whose operator has not configured SMTP. It logged the full
  verification URL, and Better Auth mints that token on every sign-up regardless of
  `AUTH_REQUIRE_EMAIL_VERIFICATION`, so a live single-use token that marks an address verified was
  being written to a retained log stream. The stub now withholds the link in production and names the
  missing configuration instead; outside production it still logs it, because locally the link exists
  nowhere else. `RATE_LIMIT_TTL` / `RATE_LIMIT_LIMIT` are also now listed in both compose files — they
  were in the env schema and could never reach the container.

  **Corrected: "a verification failure fails the sign-up" was false.** Better Auth invokes the mail
  port through `runInBackgroundOrAwait`, which catches and logs the rejection without rethrowing, so
  delivery is best-effort. Three places asserted otherwise and are now accurate; the remaining gap —
  that a broken relay is visible only as an unstructured log line — is `docs/TECH_DEBT.md` [#94](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/94).

  Documentation across the repository is brought back into line with the code: the audit log, three
  data-export paths and a real SMTP transport all existed while `CLAUDE.md` §17 listed them as
  missing; hosting was settled on 2026-08-01 while four documents still called it the open question;
  ADR-0006's shadcn/ui + Radix clause was never adopted and nothing said so; and `apps/web/README.md`
  described the client as "foundation only" beside 748 source files. Every headline count is
  re-derived and dated, five tech-debt rows are rewritten to be about what is actually left, and four
  `.claude/agents/` files stop asserting libraries and files that do not exist.

## 0.43.0

### Minor Changes

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - fix: filtering the audit log by two categories at once no longer fails

  Choosing **Deletions** and **Access** together — or Deletions and Settings — was rejected by the
  API. The limit on how many event kinds one request may name was written down as a number when the
  log had twenty of them; the log now has thirty-nine, and two ordinary chips came to more than the
  old limit allowed. The limit is now worked out from the list of events itself, so it cannot fall
  behind again.

  Also from the same review pass:

  - An import that succeeded could return an error if its own log entry failed to save — and leave the
    plan locked for editing. The entry is now written on a best-effort basis, matching what the code
    around it already said it did: a missing line in the log, never a failed import.
  - The audit log's description of what it records had fallen a milestone behind what it actually
    records — it named deletions inside a plan but not scheduling settings, baselines, calendar and
    resource changes, or imports. It now describes the rule rather than listing examples.
  - "Clear filters" looked unavailable while still reacting to the mouse.
  - The filter row is no longer boxed, matching every other filtered list in the app.
  - The Outcome control is no longer announced twice by a screen reader.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Make a failed sign-in readable by the account it was aimed at (ADR-0073 C2, closing TECH_DEBT [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/91)).

  `auth.sign_in_failed` was the one audited event with neither an organisation nor an actor, and both
  read endpoints filter on exactly those columns — so the single most useful row an audit log has to
  offer, somebody trying to get into your account, was reachable only from `psql`.

  The attempted address is now resolved to a user id at **write time**, into `subject_id`, and
  `GET /api/v1/me/audit-events?include=attempts` returns those rows to that account holder and to
  nobody else. Not at read time: addresses get reassigned, so a read-time join would silently move one
  person's history into another person's account as the mapping changed. Attribution is therefore
  forward-only — the table refuses `UPDATE` by design, so rows written before this cannot be
  attributed later.

  The sign-in response is unchanged whether or not the address exists, so this is not an
  account-existence oracle. Omitting `include` returns exactly the response the route gave before.

  `VITE_AUDIT_SELF_SECURITY` gates the **My activity** surface, which explains what a "Not signed in"
  row means and — as importantly — what it does not prove.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: record changes to the rules a plan is judged by in the audit log

  Five new audit events (ADR-0073 C3.2, family E): a plan's scheduling settings changed, a calendar's
  working time changed, and a baseline captured, activated or deleted.

  These are **updates**, which the log deliberately does not record in general — they earn a row
  because they change how _other people's_ work is evaluated. Moving a plan's data date, editing a
  shared calendar's working week, or activating a baseline re-dates or re-measures work owned by
  people who did not make the change and are not told.

  A plan row is emitted **only when a governance field actually moved**, and names the fields: a
  rename writes nothing, and resending the settings form unchanged writes nothing. A calendar row
  names _which kind_ of working time changed — the working week, the hours-per-day factor, or a dated
  exception — rather than dumping the hours, so the fact a reader needs is not buried. All three
  exception routes fold into the one action, because an exception is working time.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: record where an imported programme came from in the audit log

  Importing a schedule now writes an audit event naming the file, the format, how many activities and
  links arrived, and how many findings the import report raised.

  A plan somebody built is a sequence of choices with a person behind each one. An imported plan
  arrived whole, from a file, and the file is not kept — so a week later nothing distinguishes five
  hundred imported activities from five hundred typed ones, and "where did this programme come from?"
  had no answer at all. Now it does, with a name and a time against it.

  A dry-run records nothing: it reads a file and changes nothing. A failed import records nothing
  either — including one that gets as far as creating the plan and is then rolled back.

  This completes the audit log's mutation coverage. Every route in the API is now either audited or
  explicitly and permanently excluded for a stated reason; there is no longer any route parked as
  "we'll decide later".

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: record what the shared calendar and resource libraries offer in the audit log

  Seven new events (ADR-0073 C3.3): a calendar deleted, retired, restored to use or moved between the
  shared and project tiers, and a resource deleted, retired or restored.

  **Retiring is the change this exists for.** An archived calendar or resource keeps scheduling
  exactly as it did, keeps every plan and assignment already using it, and refuses only a _new_ use.
  Nothing breaks and nobody is told — so the first anybody hears of it is a colleague asking why they
  can no longer pick something they used last month. That question now has an answer with a name and
  a time against it.

  Retiring and restoring are separate events rather than one with a flag, because the question a
  reader asks is "what was retired?". A single edit that changes a calendar's working week _and_ its
  tier records both, linked together, so neither fact hides inside the other. Deleting a resource
  group records one event carrying how many resources went with it, not one per resource.

  The web copy says "retired" rather than "archived" throughout, because nothing was deleted.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Let the audit reads be narrowed by action, outcome and date range.

  Both endpoints took `PaginationQueryDto` and nothing else, so seven distinct kinds of event arrived
  in one undifferentiated reverse-chronological stream. They now accept optional `action` (repeatable),
  `outcome` (repeatable), `from` and `to`. Omitting all four returns exactly the page it returned
  before.

  An unmatchable value is a **422 naming it**, never a 200 with an empty page — an audit log answering
  "no events" to a misspelled filter reads as evidence that nothing happened. That now includes an
  `auth.*` action on the organisation route: those rows carry no organisation and could only ever
  return nothing there. Read your own sign-in history on `/me/audit-events`.

  No index ships with this, on a measurement rather than an assumption (ADR-0073). At 1M rows every
  ordinary filtered read is 0.1–3 ms unindexed; the one expensive shape is a combination that matches
  nothing, which must walk the whole organisation partition to prove the absence (681–954 ms). That is
  three orders of magnitude above where today's vocabulary puts a busy tenant, and it is exactly what
  the coverage milestone changes — so the composite index is decided there, per slice, on a fresh
  `EXPLAIN`.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Filter the audit log by category, outcome and date range (ADR-0073).

  Both audit reads accept `action`, `outcome`, `from` and `to`. An unknown value is a 422 naming it
  rather than an empty page — an audit log answering "no events" to a misspelled filter reads as
  evidence that nothing happened. The organisation route additionally refuses `auth.*` actions, whose
  rows carry no organisation and could only ever return nothing there.

  The web bar puts the chosen filter in the URL, so a narrowed view survives a reload and can be
  pasted to a colleague. The API takes actions, never categories: categories are a reading aid the
  client expands before it builds the request, so renaming one for legibility is not a breaking API
  change. `VITE_AUDIT_FILTERS` is on by default; setting it to `false` restores the prior screens
  byte-for-byte.

- [#231](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/231) [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: record deletions and structural changes inside a plan in the audit log

  The audit log now answers "who removed this?" for work inside a plan, not only for clients,
  projects and plans themselves. Six new events (ADR-0073 C3.1, family D): an activity deleted or
  restored, a WBS summary dissolved, activities regrouped, and a logic link added or removed.

  Each is **one row per action, not per swept row** — deleting a summary with forty-one descendants
  records one event carrying the counts, so a reader can see that one person did one thing. A link
  records its **direction** by name, which is the fact planners most often need settled. Nothing is
  written when the write is refused by the edit-lock or rolled back.

  Also fixes a promise the log had never kept: a cascade delete of a client, project or plan recorded
  its batch id and not its **size**. All four levels now carry scalar counts.

  Editing an activity's own fields stays deliberately unrecorded — it changes nothing outside that
  activity, and the row already carries who last changed it. Both audit screens now say so instead of
  saying "not recorded yet".

### Patch Changes

- Updated dependencies [[`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962), [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962), [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962), [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962), [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962), [`746220c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/746220c412ebd4f28370f0b41c131b6f8792b962)]:
  - @repo/types@0.25.0

## 0.42.0

### Minor Changes

- [#227](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/227) [`ec31372`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ec31372edc9fd8534a7eee71670fc50660dfbaf1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the append-only audit log (ADR-0072), closing `docs/TECH_DEBT.md` [#14](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/14)(a)/(a2).

  Twenty events are recorded into a table the database itself refuses to update or delete —
  membership role changes and removals, invitations created, revoked and accepted, organisations
  created, guest share links minted and revoked, five authentication events, and hierarchy deletes
  and restores carrying the cascade's own batch id, so one user action reads as one row rather than
  forty.

  A share link is the widest permission change the product offers — it grants a read of plan data to
  somebody with no account, and revocation is the only way that grant ever ends — so it is recorded
  with the plan it exposed and how long for. Neither the raw token nor its hash goes anywhere near
  the payload: the token IS the credential and the hash is what the guard compares against, so either
  would turn an Org-Admin-readable log into a key store. The allow-list does not name them and the
  substring ban catches both words, and a test asserts the outcome against the stored row.

  Membership and hierarchy events are written **inside the caller's transaction**: an action that
  cannot be recorded does not happen. Authentication events invert that deliberately — there is no
  transaction to roll back, and refusing every sign-in because the audit table is unavailable would
  turn a logging fault into an outage.

  Two reads: `GET …/organizations/:slug/audit-events` for an Org Admin, and `GET /me/audit-events`
  for anyone. The self route takes no user id at all, so there is nothing to tamper with and no
  permission to hold — an ordinary member can see their own sign-in history without asking.

  Two screens behind `VITE_AUDIT_LOG` (**on by default**; set it to `false` to roll back to the prior
  product exactly — there is no write path here to leave behind): **Audit log** in the organisation
  nav for an Org Admin, and **My activity** in the account menu for everyone. Both render from one list component,
  so the two views cannot drift about how an event reads. A caller without `audit:read` is told so
  rather than shown an empty table — "no events" and "you may not see these" are the one distinction
  an audit log must never blur.

  Every route in the API is now gated on an audit decision: a new endpoint that is neither audited nor
  explicitly excused with a named reason fails CI.

### Patch Changes

- Updated dependencies [[`ec31372`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ec31372edc9fd8534a7eee71670fc50660dfbaf1)]:
  - @repo/types@0.24.0

## 0.41.0

### Minor Changes

- [#225](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/225) [`c6f789f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c6f789ff66927c468cf8b363786cedf2fe72522f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Invitation emails can now actually be sent, over SMTP.

  `common/mail/` has been a logging stub since it was built, so invitations were logged and never
  delivered. It now binds an SMTP adapter when `MAIL_SMTP_URL` is configured, and keeps the stub
  when it is not — so nothing changes for an operator who does not set it.

  SMTP rather than a provider SDK: Postmark, SES, Resend, Fastmail and a self-hosted relay all
  speak it, so which provider you use is configuration rather than a dependency. A send failure is
  logged and swallowed, because the accept URL is also returned in the create response and shown in
  the app — a mail outage must never make an invitation fail.

- [#225](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/225) [`c6f789f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c6f789ff66927c468cf8b363786cedf2fe72522f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Send the email-verification link (Theme B2). `AUTH_REQUIRE_EMAIL_VERIFICATION` has existed since
  ADR-0016 and the accept-time `emailVerified` gate was already wired to it, but no verification email
  was ever sent — so the switch could only lock people out, and the docblock claiming the message "is
  sent but not blocking" was wrong on both halves. Better Auth now sends it on sign-up through the
  `MailService` port.

  The two messages fail differently, deliberately. An invitation swallows a send error because its
  accept URL is also returned in the create response and shown in the admin UI; a verification failure
  propagates and fails the sign-up, because the verify URL exists only in that email and a silently
  unusable account is worse than a sign-up you can retry.

  In production the API now refuses to boot with `AUTH_REQUIRE_EMAIL_VERIFICATION=true` and no
  `MAIL_SMTP_URL` — without a transport the link is written to the server log and nowhere else.

### Patch Changes

- [#225](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/225) [`c6f789f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c6f789ff66927c468cf8b363786cedf2fe72522f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Let the mail credential actually reach the API container. `MAIL_SMTP_URL` and `MAIL_FROM` were added
  to the environment schema and documented, but neither compose file listed them under the api
  service's `environment:` — and a variable reaches a container only by being listed there, not by
  living in a `.env` beside the compose file, which is used for interpolation. So the transport was
  configurable in theory and unreachable in practice on the deployment that runs these files.
  `TRUSTED_PROXY_IPS` had the same gap while `docker-compose.release.yml`'s own header names it as
  required in production; `PLAN_EDIT_LOCK_ENFORCED` and `LOG_LEVEL` are forwarded for the same reason.

  An empty optional variable now means **absent** rather than invalid. `MAIL_SMTP_URL: ${MAIL_SMTP_URL:-}`
  always defines the variable, so a plain `.min(1).optional()` would refuse to boot on the ordinary
  "mail is not configured yet" case — the opposite of optional.

- [#225](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/225) [`c6f789f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c6f789ff66927c468cf8b363786cedf2fe72522f) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Treat an empty optional variable as absent at the config **read** seam, not only in the schema. The
  env schema mapped a blank `MAIL_SMTP_URL` to `undefined` correctly — and `ConfigService.get` then
  fell through to `process.env`, where the empty string a compose file always defines still sat. So
  `mailSmtpUrl` returned `''`, which is not `undefined`, and `MailModule` bound the SMTP adapter with
  no URL: the API booted into `createTransport('')` and died. The rule now holds on both sides of that
  boundary, pinned by a test built through the real `ConfigModule` rather than a stubbed config
  service — a stub returns what it was told and could never have shown this.

## 0.40.0

### Minor Changes

- [#223](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/223) [`8781957`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8781957f4d2399215ac00915599354c3ab5621c3) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Import: repair duplicate activity **names**, not just codes.

  An activity's name is unique per plan, but the interchange validate/repair step only
  de-duplicated codes — so a file with repeated names passed the whole pipeline reporting zero
  repairs and then failed on the unique index inside the commit, rolling the entire import back.
  That is the normal shape of a real P6 export, which makes the code unique and repeats names per
  zone and per level. Later duplicates are now suffixed and reported like every other repair, and
  both the code and name repairs honour their field's length ceiling.

  The generic conflict message no longer says "A resource with these details already exists" — it
  meant a REST resource, but this product has a resource library, so the message sent readers to a
  panel with nothing in it.

### Patch Changes

- Updated dependencies [[`8781957`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8781957f4d2399215ac00915599354c3ab5621c3)]:
  - @repo/interchange@0.9.0

## 0.39.0

### Minor Changes

- [#221](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/221) [`2788c77`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/2788c77e7866b9d722ca00635f7afafa08a5b86c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **Breaking:** remove the day-denominated `relativeFloat` from the float-paths response.

  `GET …/schedule/float-paths` shipped in `api-v0.38.0` carrying two float figures: `relativeFloatMinutes`
  (the engine's, correct) and `relativeFloat` (days, computed as a flat `minutes / 1440` and marked
  deprecated). The day field is now gone. Read `relativeFloatMinutes` and convert against the calendar
  you are presenting on.

  It was retained one release on the argument that "deleting it breaks an existing reader for no gain".
  There are no readers — the web client has only ever read the minutes field — so that argument had
  nothing behind it, and what remained was a field returning a **plausible wrong number**: on an
  eight-hour calendar one working day of relative float (480 minutes) came back as `0`, which does not
  read as an error, it reads as "on the driving path". A wrong value that looks right is worse than an
  absent one, because the only thing between it and the next consumer is a description nobody has to
  read. Deprecation warns whoever looks; removal is checked by the compiler.

  There is deliberately no replacement day field. A float path can span activities on different
  calendars, and after ADR-0068 a day is a per-calendar quantity — so the envelope has no single factor
  to divide by. Picking one and being wrong for the rest is exactly what the removed field did.

  Also in this change, on the web side:

  - **The derived-duration preview in the resource assignment row was measuring days at a flat 1440**
    — the same defect one surface along, still live. "Duration becomes …" told a planner on an
    eight-hour calendar that a one-working-day derivation was **"0.3 days"**. It now takes the
    activity's `hoursPerDay` as a required, never-defaulted parameter (ADR-0070's rule) and renders in
    the same `d`/`h`/`m` grammar the duration field itself uses, degrading to hours and minutes when
    the calendar has not resolved rather than guessing a factor.
  - The "spell minutes without a day factor" arithmetic had been written out in **three** places. It is
    now one shared `formatWorkingMinutesNoDays`; the assignment-lag field and the float-paths panel
    both delegate to it.
  - A stale docblock on `ScheduleService.floatPaths` still described the return as "working days
    (÷1440)" — it had gone on saying so after the behaviour changed underneath it, which is the
    ADR-0058 failure one method along from the fix.

### Patch Changes

- Updated dependencies [[`2788c77`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/2788c77e7866b9d722ca00635f7afafa08a5b86c)]:
  - @repo/types@0.23.0

## 0.38.0

### Minor Changes

- [#219](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/219) [`874037f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/874037facb4de56143f98e120df8dd655fbdad31) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Report float-path relative float in working **minutes**, and say when the list was truncated.

  `GET …/schedule/float-paths` divided the engine's working minutes by a flat 1440. Total float is
  measured on the **activity's own** calendar (ADR-0037 §4, ADR-0068), so on an eight-hour calendar one
  working day of relative float — 480 minutes — rounded to **0**, indistinguishable from the driving
  path, and larger figures were understated threefold. Six working days read as "2 days".

  Nothing consumed the field, which is the only reason it never bit; the audit's F8 had named this
  exact conversion as unchecked. Building a surface for it is what would have made it bite, so the fix
  lands first and on its own.

  - **`relativeFloatMinutes`** carries the engine's figure with no conversion. Convert for display
    against the calendar you are presenting on — never against a flat 1440.
  - **`relativeFloat`** (days) is retained and deprecated rather than removed: deleting it breaks any
    existing reader for no gain. Its description now states the arithmetic that makes it wrong.
  - **`hasMorePaths`** on the envelope, so a reader can honestly say "the first N" instead of implying
    the list is every path into the target. Derived by asking the analysis for `maxPaths + 1` and
    slicing.

  **The CPM engine is not modified** — `hasMorePaths` is a service-level probe rather than a new engine
  field, and a structural test now fails CI if `computeSchedule`'s or `computeFloatPaths`'s signature
  moves. The ADR-0034 recalc parity gate is untouched, and the existing engine goldens pass unedited.

  The unit is pinned by an API e2e on a real eight-hour calendar, built as a twin of the existing
  24-hour case so the two differ in exactly one thing.

### Patch Changes

- [#219](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/219) [`874037f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/874037facb4de56143f98e120df8dd655fbdad31) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Turn the **Float paths** panel on by default (`VITE_FLOAT_PATHS`) — audit F4, M4.

  The engine has computed multiple float paths since ADR-0035 §19 and the endpoint has exposed them
  since the reconciliation pass; nothing in the web client referenced either. A planner asking the
  compression-planning question — "if I shorten the critical path, what binds next, and by how much?" —
  can now ask it in the product: pick a target, read the ranked chains with the relative float on each,
  and expand one to recede everything off it in whichever view is showing.

  Enabling it ran the five specialist gates over the combined M0–M3 diff, which found **twelve**
  blocking defects in code that had already passed a human read — the recurring shape (ADR-0064 §7) of
  a correct pattern applied to one control and not its neighbour. The ones worth naming:

  - A chain member the client does not hold was styled unactivatable with `pointer-events-none`, which
    styles a refusal without enforcing it — a keyboard `Enter` walked straight past it into a selection
    of an activity that is not there. Now a real click guard.
  - The Gantt's de-emphasis was carried by **opacity alone** (WCAG 1.4.1) and announced on the activity
    rows but not on the WBS bucket rows. Both fixed; the marker's wording is single-sourced, because
    the canvas listbox renders it too.
  - The Gantt never fed the workspace selection at all — a **pre-existing** defect this epic did not
    introduce. Clicking a bar in the chart set the logic activity but not the workspace's selected
    activity, so every surface derived from it (this panel's target suggestion among them) was blind to
    a click in one of the app's two views.

  The API change is the security gate's one hardening suggestion, taken: a per-IP throttle (20 requests
  / 60 s) on `GET …/schedule/float-paths`, declared in OpenAPI. Unlike the earned-value and histogram
  reads beside it, this endpoint is **not** a persisted read-model — it runs a full `computeSchedule`
  per request.

  A flag-on Playwright journey (`apps/web/e2e-float-paths/`, its own CI step) drives the panel against
  a real API with the pen enforced on an eight-hour calendar, asserting the stored
  `relativeFloatMinutes` from the API alongside the `+1d` the planner reads — the only place the
  per-calendar conversion this epic exists to have fixed can be checked end to end. The flag-off parity
  suite is kept unchanged: it is the rollback contract.

- Updated dependencies [[`874037f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/874037facb4de56143f98e120df8dd655fbdad31)]:
  - @repo/types@0.22.0

## 0.37.0

### Minor Changes

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Freeze per-assignment cost in a baseline, so a lagged planned value is exact

  A cost baseline froze **one number per activity**. That is enough to time-phase a whole activity's
  cost and not enough to time-phase it **per resource** — which is what a per-assignment join lag asks
  for, because a crane arriving on day four spends its share of the money over a different window from
  the crew that started on day one. Splitting a frozen total by **live** budget shares reallocates
  committed money using a mix that has changed since the commitment.

  Capturing a baseline now also records, per active assignment, its resolved budgeted cost **and its
  join lag at capture**. The lag is frozen for the same reason the cost is: a snapshot holding frozen
  money while reading the live lag would phase committed cost through a window somebody edited
  afterwards. The components come from the same expression that sums the activity total, so the
  decomposition adds up to its own total by construction rather than by two spellings agreeing.

  **Baselines captured before this cannot be back-filled** — a breakdown that was never recorded is not
  recoverable from a frozen total. Those keep the approximate split for the life of the baseline, and
  the Earned-Value response now says so: the new `costPhasingApproximatedCount` counts the activities
  whose lagged split was approximated rather than read from the baseline's own breakdown, and
  re-capturing the baseline is what clears it. It is `0` when there is no cost baseline at all, because
  a live-budget planned value has nothing to approximate.

  Which path a baseline is on is read from a stored discriminator and never inferred from whether
  component rows exist: an assignment-free plan's baseline has zero component rows and is nonetheless
  exact, while a pre-feature baseline has zero rows and can only be approximated — the same observation
  with opposite answers. Capturing components does not by itself move any planned value; a baseline
  whose components all joined with their activity is byte-identical to before.

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Phase a late-joining resource's cost from the day it arrives

  Earned Value time-phased a leaf activity's planned value with **one** percentage over **one** window,
  so a crew joining three days into a fortnight had its cost recognised as if it had been there from the
  first day. PV now splits into cost components: the activity's own expense keeps the activity's window
  (it belongs to no resource), and each assignment phases over `[start + lag, finish)` on the activity's
  calendar.

  **The zero-lag path takes the previous expression verbatim, and that is a hard requirement rather than
  an optimisation.** Summing rounded per-component values can differ from rounding one total by a minor
  unit, and a silent ±1 on the planned value of every plan already in the system is exactly the class of
  defect that survives review. An activity reaches the component sum only when a lag asks it to, and the
  new `costPhasingLaggedCount` on the Earned-Value response is the observable proof of which path ran —
  `0` on every plan with no lag.

  Accrual stays a property of the **activity** (ADR-0044 §32), which produces one asymmetry worth
  knowing before writing a test against it: under `END` a lag is a **no-op**, because everything is
  recognised at the finish whatever time the resource arrived; under `START` a lagged assignment
  recognises when its resource joins, not when the activity starts. Same enum, opposite sensitivity. A
  lag at or past the span collapses the component to a point and then behaves exactly like an existing
  zero-duration activity — reusing that convention rather than inventing a rule for the degenerate case.

  A lag phases PV and nothing else: earned value, actual cost and budget at completion are unchanged for
  a lagged plan, and there is a test that says so. Wiring a lag into the performance percent would make
  a late crew look like less work done, which is a different and wrong claim.

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Show a resource's join lag in the loading histogram

  The histogram read-model built its input with a hard-coded `lagMinutes: 0` under a comment stating
  that SchedulePoint does not model a per-assignment lag column. That column landed in the previous
  change, so the comment was already false — it would have outlived the column by a milestone had the
  findings register not named it. The repository now selects the stored lag and the caller passes it
  through, measured on the same activity calendar the span is.

  The seed catalogue closes the matching gap. `res_assignment_lag` was one of the two capabilities
  `seed --coverage` reported as **excepted** with the reason "an assignment has no lag field: work
  starts with its activity" — true of the data model at the time and badly underselling the position,
  since the engine half was already built and tested. That exception is deleted and the key is now
  **reached** by `A_LAG` in `plan:capability-resources`: a twin of `A_BELL` differing in exactly one
  thing, so the two histograms are a controlled contrast rather than two unrelated pictures.
  `docs/TEST_PLAYBOOK.md` says what right and wrong look like for the pair, and the fixture's
  `assignment_lag_h` now maps into the seeded plan instead of being dropped.

  Two tasks the plan asked for were **not** built, because measuring their premises showed both to be
  false, and both are recorded in the plan rather than quietly skipped. A typed "lag unreachable" error
  mapped to a 422 was written and reverted: the working-time port does not throw for any legal lag — a
  calendar working one minute per week walks the full ten-year ceiling and returns a date in the year
  102,759 — so the `catch` would have been permanently dead code carrying a docblock asserting a defect
  that does not exist. And the N34 hostile cases do not belong in the seed negative tier, which is
  pinned to the conformance fixture's own case list; they live at the DTO boundary and in the API e2e,
  where they run.

  **The CPM engine is not modified and the ADR-0034 recalculation parity gate is untouched** — the
  histogram is a read-model and `computeSchedule` has never seen an assignment.

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Report the per-assignment join lag as an interchange gap instead of losing it silently.

  A join delay authored in SchedulePoint (ADR-0071) has no counterpart in any interchange format this
  repository has verified, so an export cannot carry it and an import cannot recover one. That was
  already true before this change — what was missing is that nobody was told.

  The canonical model now carries `lagMinutes` on an assignment, and both halves of the asymmetry are
  stated in the `InterchangeReport`:

  - **Export** knows exactly what is lost, so it reports a `drop` finding **only when** assignments
    actually carry a delay, counting them.
  - **Import** cannot know whether the source file held one, so it reports the gap **unconditionally**
    whenever a file brings assignments at all — for XER, that P6's own export was checked and carries
    no such field; for MSPDI, that no equivalent has been verified.

  The ADR-0050 mapping-contract table moves in lock-step. No schedule dates change: `lagMinutes` is
  read by no parser and written by no emitter, deliberately, and the CPM engine is not involved.

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Stop levelling from reserving a resource for days it never takes

  The levelling pass held a resource for the **whole** of an activity, so a crew that only joins on day
  three was nevertheless reserved from day one. Anything else needing that resource was pushed out for
  capacity nobody was using — safe, but pessimistic, and it produced a levelled programme longer than
  the resources actually require.

  With a stored join lag (ADR-0071 §1) the pass now demands each resource only over
  `[start + lag, finish)` on the activity's own calendar. A lag at or past the span reserves nothing at
  all, which is the honest reading of a window with no working time in it.

  The placement search had to change with it. One merged feasible/blackout timeline could answer for
  every resource on an activity while they all shared the activity's span; once two resources on one
  activity ask about **different** windows, it cannot. The search now works on per-resource candidate
  starts — the earliest start, plus each blackout end translated back by that resource's own lag — and
  takes the first that clears every resource's own window. Termination is still inherent (the largest
  candidate lies past every blackout) and the `O(k log k)` bound is preserved.

  **ADR-0041's parity argument is restated rather than repeated, and that is the substantive part.** It
  was one sentence; it is now two claims of different strength. Gate A — with `levelResources` off the
  pass never runs and the lag is never loaded — is unchanged and still structural. Gate B — with
  levelling on and every lag zero, output is byte-identical to before — is **no longer structurally
  impossible to break**, because both the occupancy model and the search were rewritten. It is held
  instead by a corpus of snapshots captured **before** `level.ts` was touched, across the eight shapes
  the pass branches on. A snapshot taken afterwards would have asserted the refactor against itself.

  The `O(k log k)` boundedness now has a calendar-port **call-count** gate beside the wall-clock assert:
  a candidate list that grew with the span rather than with the placed intervals would still be correct,
  still pass every behavioural test, and quietly reintroduce the per-minute scan ADR-0041 §F forbids.
  Measured 477 calls unlagged and 634 lagged over 40 contending activities, against ~1,600 for quadratic
  and ~57,600 for a per-minute scan.

  **`computeSchedule` is not modified and the ADR-0034 recalculation parity gate is untouched** — the
  CPM network pass has never seen an assignment.

- [#211](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/211) [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Store a resource's join lag — the delay before a crew arrives on an activity

  The CPM engine's resource-histogram read-model has taken a per-assignment `lagMinutes` since the
  ADR-0044 rung-5 slice, shifts the effective span by it, and is scored against the fixture's own
  24-hour lag case — and **nothing in the product could store one**. This is the surface audit's
  inverted finding (F6): normally storage supports what no write path can produce; here the engine
  supported what no storage could hold, with the coverage report recording the omission as if it were a
  design decision ("an assignment has no lag field: work starts with its activity").

  `resource_assignments.lag_minutes` now exists — working minutes, measured on the **activity's own**
  calendar (ADR-0037), on both write DTOs, on the assignment response and on
  `ResourceAssignmentSummary`. Constant `DEFAULT 0`, so every existing assignment keeps today's
  behaviour exactly: the resource joins with the activity.

  The column is **unsigned**, deliberately unlike a dependency's signed lag. A negative dependency lag
  is a lead and means something; a resource joining before the work starts does not. More to the point,
  a signed column would be a trap rather than harmless symmetry — the read-model applies the lag only
  when `> 0` (a parity fast path for the common zero case), so a stored negative would be silently
  discarded and the assignment would behave as unlagged with the API having said yes. The DTO's
  `@Min(0)` is the primary reject (N34); the database CHECK is defence in depth.

  `lagMinutes` is **never cost-gated**. A lag is a scheduling fact, not money, so a Viewer reads a real
  value while `budgetedCost`/`actualCost` are withheld — pinned by an e2e case rather than asserted,
  because gating it would make a Viewer's picture of when the resource arrives disagree with a
  Planner's.

  This is ADR-0071 M0: storage and the API. The histogram, levelling and earned-value passes read the
  stored lag in M1–M3; the planner-facing control lands in M4. **The CPM engine is not modified and the
  ADR-0034 recalculation parity gate is untouched.**

### Patch Changes

- Updated dependencies [[`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985), [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985), [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985), [`5acf551`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5acf551ee0891948440798a74662e40d9917b985)]:
  - @repo/types@0.21.0
  - @repo/interchange@0.8.0

## 0.36.0

### Minor Changes

- [#209](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/209) [`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The critical float threshold is stored in working minutes, not days

  `criticalFloatThreshold` was documented and validated as whole working **days**, and the service
  converted it for the engine at a flat `× 1440`. The engine then compared that against a total float
  measured in working minutes on the **activity's own** calendar. On a 24-hour calendar those agree;
  on an eight-hour one a planner asking for a 1-day threshold got three working days of float treated
  as critical. ADR-0068's defect one field along (surface audit F8).

  The field becomes `criticalFloatThresholdMinutes` — working minutes, stored as compared, no lossy
  conversion in between. A plan-level _day_ threshold is unfixable by choosing a better factor: a
  mixed-calendar plan compares one threshold against floats measured on several different day lengths,
  so there is no correct scalar. Minutes is the only representation that is unambiguous for every
  activity.

  **Breaking:** the field is renamed on the update DTO, the plan response and `PlanSummary`. Pre-1.0,
  so a minor bump. `forbidNonWhitelisted` is on, so a client still sending `criticalFloatThreshold`
  gets a 422 naming the property rather than a quietly wrong schedule — which is the point of renaming
  rather than redefining in place.

  Existing data is backfilled at `× 1440`, the same factor the service applied on every recalculation
  since the column shipped, so the engine receives an identical number and no plan's persisted
  criticality changes. The backfill multiplies in `bigint` and clamps at the ten-year ceiling, because
  the DTO carried no upper bound and an overflow would abort the migration — which on a self-migrating
  image means the API does not boot.

  It also fixes a latent disagreement in the ADR-0066 pairwise harness, which fed the seed spec's day
  number straight into the engine's minutes option with no conversion while the service multiplied.
  The differential has been comparing two different thresholds, and stayed green only because the
  default is 0.

- [#209](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/209) [`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - One calendar exception can cover a shutdown, instead of fourteen separate days

  `calendar_exceptions` has stored a **range** since the table was created — `start_date`, `end_date`,
  and a Postgres exclusion constraint over `daterange(start_date, end_date, '[]')` to stop two
  exceptions overlapping — the read DTO has always returned `endDate`, and the CPM engine has always
  scheduled across the whole span. Only the write paths collapsed it, so a Christmas fortnight, a
  two-week turnaround or a plant shutdown had to be entered as ten to fourteen separate one-day
  exceptions, one at a time, on a schema and a read model that both described the range the planner
  actually meant (surface audit F2).

  The exception editor now takes **From** and **To (optional)** — empty still means a single day,
  which is what a date on its own has always meant, so nothing a planner already knows how to enter
  changes. Existing exceptions read back exactly as before.

  An exception's **last** day is also editable. Its **first** day still is not: moving an exception is
  indistinguishable from deleting one and adding another, which the neighbouring actions already do
  visibly — but extending a shutdown by two days is not moving anything, it is the edit a planner most
  often needs, and the alternative is the delete-then-recreate the edit endpoint exists to remove
  (there is a window in between during which a holiday is an ordinary working day, and a
  recalculation landing in it schedules work).

  A range that ends before it starts is a 422 naming both dates — an empty range is the one shape the
  overlap constraint cannot express, because it overlaps nothing. A span that would collide with the
  next exception along is the same 409 as adding a duplicate day, from the same translation of the
  same constraint. A span longer than 10,000 days is refused: a year typed as 2226 rather than 2026 is
  a typo, and it is also the bound the engine's calendar build now relies on, since it expands each
  exception once per recalculation and the "single day, so O(E)" premise no longer holds.

- [#209](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/209) [`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Report a four-hour remainder, instead of rounding it to "no work left"

  ADR-0070 made an activity's **duration** sub-day authorable and left its **remaining work** a
  whole-number days box. So a planner could type `4h` for the duration, report progress, and then
  state the remainder only as `0` or `1` day — and on an incomplete activity `0` is not a rounding
  artefact, it is also the value that means _no work left_. The asymmetry sharpened it: the derived
  remaining (percent × duration) is minute-exact, so stating the remainder explicitly was **less**
  precise than saying nothing (surface audit F3).

  `remainingDurationMinutes` joins the progress DTO as the mutually-exclusive sibling of
  `remainingDurationDays` — the same pair `api-v0.34.0` gave duration and lag — and the activity
  response and `ActivitySummary` now carry it, so a sub-day remainder can be read back exactly rather
  than as the `0` its day field rounds to.

  The progress editor's field takes the same `d`/`h`/`m` grammar as a duration, reusing that field's
  predicate, degrade rule and flag rather than a second reading of `2d 4h`. Blank still means "derive
  it from percent complete" — which is the one thing this field has that a duration does not, and the
  only part the shared module does not own. Where the calendar's working hours cannot be resolved it
  degrades to whole days, which is the same code path as flag-off, so the rollback contract and the
  not-yet-loaded state cannot rot apart.

  The seeder now sends the minutes its spec already held, instead of rounding them and recording the
  loss as an approximation — a sub-day remainder in a seeded plan was never what the spec asked for.

  With this, `pnpm check:surface-contract` reports **zero gaps**: every writable field on a scheduling
  DTO and every CPM engine input has a surface a planner can reach, or a written reason why not.

### Patch Changes

- Updated dependencies [[`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a), [`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a), [`be6d973`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/be6d9734df22b68d863bbb746250a5942983f39a)]:
  - @repo/types@0.20.0

## 0.35.0

### Minor Changes

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A baseline freezes the calendar's hours-per-day, so a snapshot stays a snapshot

  ADR-0025's central call is that a baseline is a frozen **copy**, not a reference. With the day↔minute
  factor living only on `calendars`, editing a calendar's hours-per-day would have retroactively
  changed what a two-year-old baseline reported as its captured durations and its variance — a
  snapshot that moves is not a snapshot.

  `baselines.hours_per_day_minutes` is captured at freeze alongside the data date and the project
  finish, and both the snapshot DTO and the variance calculation read **it**, never the live
  calendar's. So a baseline taken on a 24-hour calendar keeps reporting 24-hour days even after the
  calendar moves to an 8-hour week, which is the only reading under which "we planned 10 days and took
  12" means anything a year later.

  Every existing baseline carries the 24-hour default, so nothing any of them reports changes.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - A calendar carries an hours-per-day (ADR-0068, schema + write seam)

  `durationDays` has always been converted to stored minutes by multiplying by 1440. That was correct
  for every calendar in the system, because until `api-v0.34.0` nothing could author a weekly pattern
  that was not full days. Now that an 08:00–17:00 week is authorable, an activity entered as "1 day"
  on one is 1440 working minutes — **2.67 working days**, because the calendar only supplies 540 a day.

  `calendars.hours_per_day_minutes` is Primavera P6's `day_hr_cnt`, and it becomes the day↔minute
  factor for every day-denominated field measured on that calendar. `POST`/`PATCH` accept an explicit
  `hoursPerDay` in hours (fractional allowed — 7.5 is 450 minutes exactly); the read exposes
  `hoursPerDay` beside `hoursPerDayMinutes`, the pair an activity already exposes for its duration.

  Omit it and the service derives a default **from the pattern being written, once, and stores it** —
  the modal working day among the days that work. It is deliberately not derived on read: that would
  make the factor a function of the shift rows, so shortening one Friday would silently reinterpret
  the stored duration of every activity on the calendar, with no pen held and no recalculation asked
  for. It also has no answer for a window-only calendar, where every candidate rule derives zero and
  `durationDays × 0` zeroes the activity.

  `baselines.hours_per_day_minutes` captures the factor at freeze, applying ADR-0025's snapshot-copy
  rule — otherwise a later calendar edit would rewrite what a two-year-old baseline reports.

  **Nothing changes yet.** The default is 1440, the constant the services already multiply by, so every
  existing calendar, plan, activity and baseline reads exactly as before; and the CPM engine cannot see
  the column at all — its calendar port is built from shift and exception rows — so the recalculation
  parity gate is structurally untouched. Wiring the factor through the duration, lag, float and
  interchange seams is the next slice.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Durations are measured on the calendar's working day, not on a 24-hour one

  An activity entered as "1 day" was stored as 1440 working minutes on every calendar. On an
  08:00–17:00 week — 540 working minutes a day — the engine correctly scheduled that across **2.67
  working days**, so a five-day activity drawn as five columns on the canvas snapped to thirteen after
  the next recalculation.

  `durationDays` and `remainingDurationDays` now convert on the activity's **effective calendar**
  (its own if it names one, otherwise the plan's) using that calendar's `hoursPerDay` — ADR-0068,
  Primavera P6's `day_hr_cnt`. The write resolves the factor **inside the transaction**, after the
  calendar guard, so a PATCH that changes the calendar and the duration together cannot convert
  against the old week.

  Reads use the same factor, because they have to: with only the write converted, saving "2 days"
  would store the right minutes and read back as "1". The service attaches the factor to each row and
  the response mappers use it — a required property, so a service that forgets to decorate is a
  compile error rather than a response quietly reporting every duration against 24-hour days. The
  guest share view resolves it the same way, so a guest and a member can never see a different number
  of days for the same activity.

  Every existing calendar carries the 24-hour default, so **nothing changes for any existing plan**;
  and the CPM engine still cannot see the column, so the recalculation parity gate is untouched.
  Dependency lag, the persisted float columns and baseline durations still use the old constant and
  are the next slice.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Edit a calendar exception instead of deleting and recreating it

  An exception could be created and deleted, never edited. Correcting a day's hours meant
  delete-then-recreate: two writes, a new id, and a window in which a holiday had become an ordinary
  working day — one a recalculation landing between them would have scheduled work on.
  `CalendarException.version` existed in the schema, was returned on every read, and was never used for
  a write.

  `PATCH …/calendars/:calendarId/exceptions/:exceptionId` replaces the day's windows as a set, or edits
  only the label when neither `windows` nor `isWorking` is sent. It refuses the same contradictions the
  create refuses — both spellings at once, an empty array, unsorted or overlapping windows — through the
  same shared validator, so an edit can never reach a state a create could not.

  Two versions are in play and both matter. The write is gated on the **exception's** version: a stale
  one is a 409, because someone else changed those hours since they were read. It then bumps the
  **calendar's**, exactly as create and delete already do, so a client holding a stale calendar is told
  as well.

  The date is deliberately not editable — moving an exception is deleting one and adding another, which
  the two surrounding endpoints already do visibly.

  Anti-IDOR by shape rather than by check: the exception is reached only through a lookup that requires
  its calendar id too, and that calendar has already been resolved inside the caller's organisation. An
  exception belonging to a different calendar is a 404 even when the caller may write to both, and the
  e2e suite asserts exactly that case.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Author a dated exception's hours, and stop answering 500 for an empty calendar (TECH_DEBT [#79](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/79)/[#80](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/80))

  `api-v0.34.0` made the weekly pattern authorable as intraday shift windows. The dated-exception half
  was the same defect one table over: `createException` derived a day's windows from the `isWorking`
  boolean, so a worked exception was always a **whole** worked day. A half-day before a holiday, a
  short-crew shutdown day, and the hours a window-only calendar exists to carry were all unauthorable,
  while `calendar_exception_windows` sat in the schema and the engine read it every recalculation.

  `windows` now joins `isWorking` on the exception DTO — mutually exclusive, since `isWorking` is
  shorthand for the whole-day case and sending both would be two answers to one question. An empty
  `windows` array is refused so "no working time" has exactly one spelling. Both forms resolve through
  one `exceptionWindowRowsFor` shared with the interchange batch, which previously carried its own
  inline copy of the rule. `windows` is on the read DTO too: without it an authored half-day would be
  invisible the moment it was saved.

  `endDate` is exposed on the exception read. Storage has always held a range and the DTO returned
  only `startDate` — an end date the client could not see is one it could not be told changed. Only a
  single day is authorable, so it equals `date` for every exception this API creates; the point is
  that the contract stops hiding a column.

  **A live 500 is fixed with it.** Accepting `workingWeekdays: 0` in `api-v0.34.0` (TECH_DEBT [#79](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/79))
  lifted the DTO bound without mapping the engine guard it had been standing in for. A brand-new
  window-only calendar has no working time until it carries an exception, and recalculating a plan on
  one threw out of `buildWorkingTimeCalendar` into an opaque `INTERNAL_ERROR` — a user-caused,
  user-fixable state reported as a server fault, naming neither the calendar nor the fix, reachable in
  two clicks with no flag. It is now a 422 `CALENDAR_HAS_NO_WORKING_TIME` carrying the calendar's name
  and what to add, raised as a named `EmptyWorkingTimeCalendarError` (the engine is the only layer that
  sees both the weekly pattern and the exceptions; the service is the only one that can phrase the
  rejection). The window-only shape stays valid — the second regression test recalculates the same
  calendar successfully once one working exception gives it hours.

  `@repo/types` gains `CalendarWindow`/`CalendarShift`, `shifts` on `CalendarSummary`, and
  `windows`/`endDate` on `CalendarExceptionSummary`, plus `WorkingWeekdays.toFullDayShifts` — the one
  statement of what a weekday mask means in the storage form the engine schedules on, now shared by
  the API's write path and the client instead of restated on each side.

  The CPM engine's scheduling is unchanged: it has read shift and window rows since ADR-0036, so the
  recalculation parity gate is untouched. Every field is additive and existing clients keep today's
  behaviour.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Float is persisted in the activity's own calendar days

  `total_float`, `free_float` and `visual_drift_days` are stored **in days**, converted from engine
  minutes by the recalculation's own batched write. They divided by a flat 1440 while durations had
  just moved to the calendar's working day — so one span would have read as "3 days of work with 1 day
  of float", which is not a smaller change than converting them but an incoherent one.

  They now take the factor of the calendar each activity actually schedules on, which is where
  ADR-0035 already says its total float is measured — so the unit and the measurement finally agree.
  The factor is resolved once per distinct calendar in the plan, so a 2,000-activity plan on three
  calendars costs three rows.

  The **cross-plan derivation deliberately keeps a fixed 1440**, and now says so in a comment. It is
  the one place a day-denominated value becomes engine input, and its arithmetic walks _calendar_ days
  over a date-only value — feeding it a working-hours-scaled number would compound two approximations
  exactly where the result moves dates. ADR-0068 §3b originally said the opposite; building it showed
  that to be wrong and the ADR is corrected rather than quietly followed.

  Every existing calendar carries the 24-hour default, so no existing plan's float changes.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Round-trip a P6 calendar's standard working day, and store its shift windows verbatim.

  `day_hr_cnt` was read on import and thrown away, and hard-coded as `8` on export. It is the
  day↔minute factor for every duration measured on that calendar (ADR-0068), so importing an 8-hour
  P6 calendar re-read the file's own durations at 24 h/day — a 5-day task arriving as 2 — and
  exporting a 24-hour calendar claimed an 8-hour day, so the same plan came back three times longer.
  It now maps both ways in XER (absent ⇒ the target derives it); MSPDI has no per-calendar
  equivalent, so an MSPDI export reports the drop rather than inventing a figure.

  The import also stops flattening calendars. It wrote a weekday mask as full-day shifts and reduced
  each exception to worked/not-worked, because nothing could store or author a partial day; ADR-0036's
  shift rows and ADR-0067's window editor removed that constraint. A P6 07:00–15:30 calendar now
  imports as a 07:00–15:30 calendar.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Relationship lag is measured on its lag calendar's working day

  `lagDays` converted at a flat 1440 minutes, so a "1 day lag" on an 08:00–17:00 calendar was three
  working days of delay — the same defect durations had, on the other half of the network.

  It now converts on the calendar the relationship's `lagCalendar` names (ADR-0068 §4): the
  predecessor's, the successor's, the plan's, or — for `TWENTY_FOUR_HOUR` — a **hard-pinned 1440**,
  because escaping working-time arithmetic is the entire meaning of that option.

  The factor therefore varies **per dependency row**, not per plan, so one page of a plan's logic can
  need several. The endpoint calendars ride on the join the read already does, and a page costs one
  extra lookup. A PATCH that switches `lagCalendar` and edits `lagDays` in the same call converts
  against the option it is switching **to**.

  Every existing calendar carries the 24-hour default, so no existing plan changes.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Imported programmes now open laid out, instead of one activity per lane (ADR-0069).

  An import gave each activity a lane matching its position in the source file, so a 500-activity XER
  opened as 500 lanes holding one bar each — nothing wrong with the data, but the first diagram a
  planner sees of a schedule they have just brought over from P6 was unreadable. The commit now packs
  lanes after recalculating, using the same packer the canvas's Auto-arrange has always used, which is
  extracted to a shared package so the two cannot drift apart. A layout failure leaves the imported
  plan in place rather than discarding it.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Close the shift editor's seven deferred findings (TECH_DEBT [#82](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/82)).

  An import's calendar windows are now sorted, de-duplicated of empty spans and merged where they
  overlap — each one a reported repair rather than an opaque 500 from a recalculation days later —
  and a standard working day below the domain's floor is raised instead of rounding to zero stored
  minutes. The calendar library table stops showing a two-shift calendar and a plain Mon–Fri one as
  the same row. Window problems clear as you correct them once they are on screen, an overlapping
  pair flags both of its rows, and adding or removing a dated exception on an organisation calendar
  takes the same `calendar:manage_org` capability that editing one already did.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Read activity durations in days, hours and minutes (ADR-0070, behind `VITE_SUB_DAY_DURATIONS`)

  The engine has scheduled sub-day work for a year and the API has accepted `durationMinutes` since
  `api-v0.34.0`, but the activity editor offered a whole-number **days** box — so a four-hour lift or a
  90-minute commissioning step could be imported, scheduled and exported, and never typed.

  Behind the new flag the duration field reads text with a `d`/`h`/`m` grammar (`2d 4h`, `90m`,
  `1.5d`); a bare number still means days, so every value already in use keeps its meaning. The
  day↔minute factor comes from the calendar the form currently selects (ADR-0068), and where it is not
  known the field stays in whole working days rather than guessing.

  Also fixed, unflagged: a canvas move resent the activity's **rounded** duration, silently flattening
  a sub-day activity to zero days; it now round-trips the exact stored minutes. `durationMinutes` and
  `lagMinutes` join the shared `@repo/types` shapes and the guest share DTOs, so a shared programme no
  longer shows a four-hour activity as `0 d` with no way to tell it from a milestone.

### Patch Changes

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Build `@repo/layout` in the images and in CI, and gate the build contract

  ADR-0069 added a third shared workspace package and its own Consequences section named the
  obligation that comes with one (ADR-0019: a shared package ships compiled output, so every consumer
  must build it first). The three lines that discharge it — the `COPY` and the `pnpm --filter … build`
  in each app's Dockerfile, plus the CI e2e job's direct "Build shared packages" step — were never
  added, so both images and the Playwright web server failed with
  `Cannot find module '@repo/layout'`: an error naming a module that plainly exists.

  Nothing local could see it. A developer's checkout already has `packages/layout/dist` from an
  earlier build, so the whole pre-push gate passes — lint, typecheck, 3,323 unit tests, the API e2e
  against a real Postgres, and both flag-on journeys — and the failure appears only on a clean
  machine, minutes into CI, inside `nest build`.

  `pnpm check:build-contract` now asserts it: every `@repo/*` an app lists in `dependencies` is
  COPYd and built in that app's Dockerfile and built in the CI step. It runs in the quality job
  beside the doc-link and playbook checks, needs no database, and was verified to fail against the
  exact defect before being wired in.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Reject an empty calendar at the baseline-variance seam too, not just at recalculation

  The `CALENDAR_HAS_NO_WORKING_TIME` mapping shipped a moment ago at
  `ScheduleService.resolveCalendar`. `BaselinesService.resolveCalendar` builds a calendar port the same
  way, from the same rows, and still threw — so a variance read on a calendar with no working time
  answered the same opaque 500 the recalculation had just stopped answering.

  Both now go through one `buildPlanCalendarOrReject` in `plan-calendar.ts` rather than a catch at each
  seam. Two copies of the rule would be free to drift, and the half that drifted would be the one
  nobody exercises — which is precisely what the first version of this fix did, silently, until the
  second seam got a test of its own.

  Worth recording how that test behaved: its first version passed with a 200, because variance
  short-circuits to an empty result before resolving a calendar when the plan has no active baseline.
  A green test that never reaches the code it names is worse than no test, and the fix was to the test,
  not the product.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Seed calendars with their real shift windows, and add the `capability-shift-calendars` plan.

  The seeder sent a weekday mask and an `isWorking` flag, so a `SeedSpec` two-shift calendar was
  created as a 24-hour one: the intraday half of ADR-0036 was demonstrated by nothing, and the
  coverage report excepted six capability keys for a cause (`no write path accepts shift windows`)
  that stopped being true in api-v0.34.0. It now sends `shifts` and exception `windows` verbatim,
  plus the calendar's `hoursPerDay` (ADR-0068).

  `capability-shift-calendars` is the plan that could not previously exist: nine calendars whose
  working **days** are identical and whose **hours** are not — eight-hour, two-shift, twelve-hour,
  round-the-clock, split-day, short-Friday, nights across midnight, window-only, and one whose stated
  standard day deliberately disagrees with its week. Two of them agreeing means the hours are not
  being read. Its `docs/TEST_PLAYBOOK.md` row says so, and the six excepted keys are now reached.

- [#207](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/207) [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fold the ten blocking findings from the shift-editor epic's five specialist gates (ADR-0067 M4).

  The largest was a **dead end**: a calendar with no working week — the shutdown/turnaround shape the
  epic exists to make authorable — could be created by the Window-only preset and then never saved
  again, because the form kept a hidden `workingWeekdays >= 1` rule that the shift editor does not
  render. Save was refused by a control that was not on screen.

  Also folded: the night-shift affordance the ADR describes now exists (it wrote instructions for
  doing the arithmetic by hand, and left the helper that does it with no callers); focus is claimed on
  opening a per-row exception edit and handed back on closing it; three Save/Add buttons move off the
  native `disabled` attribute onto the `aria-disabled` + inert-class pair, including one that
  announced as unavailable while staying fully clickable; the hours-per-day advisory and warning are
  `aria-describedby`-linked to the field and the warning stops interrupting on every keystroke;
  adding and removing a period announces the settled result; a read-only week says why it is
  read-only; the two menu triggers use the shared `Button` instead of re-declaring its recipe by hand;
  the create dialog widens to fit the week editor it now carries; and one duplicate element id.

  On the API side this is documentation accuracy, not behaviour: `docs/API.md` gains the
  standard-working-day section and the `CALENDAR_HAS_NO_WORKING_TIME` 422, which is now declared on
  the three routes that can return it, and every `…Days` field's OpenAPI description says which
  calendar's day it is measured in.

- Updated dependencies [[`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581), [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581), [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581), [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581), [`90151d3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90151d3516d60706ef2881b395b423898d24e581)]:
  - @repo/types@0.19.0
  - @repo/interchange@0.7.0

## 0.34.0

### Minor Changes

- [#205](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/205) [`8e106b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8e106b1f65d0fae50bb98a1a9dffdf4771f8b92d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Author intraday shift patterns through the public API (TECH_DEBT [#80](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/80))

  ADR-0036 shipped split shifts, night shifts crossing midnight and asymmetric weeks in the engine
  and in storage. Nothing in the product could create one: the repository derived every calendar's
  shifts from a 7-bit weekday mask, so every calendar in every database was a whole-day calendar and
  the minute-granular machinery underneath was exercised only by unit tests and the conformance
  adapter. A planner on a two-shift site could not describe their working week at all, and the
  schedule they got was silently a whole-day approximation of it.

  The calendar create/update DTOs take a `shifts` array of `{weekday, startMinute, endMinute}` —
  the storage form — mutually exclusive with `workingWeekdays`, which is shorthand for full-day
  windows on the named days. Either replaces the whole week as a set. `shifts` is also on the read
  DTO: `workingWeekdays` is derived from it and can only say whether a day works at all, so without
  that a saved split shift would be invisible the moment it was stored.

  Windows are validated at the boundary — sorted, non-overlapping within each day, `start < end`.
  The engine asserts the same thing, but at _recalculation_ time, which surfaces an overlap authored
  on Monday as a failed schedule run on Wednesday pointing at the plan rather than the calendar.
  An unsorted array is rejected rather than quietly sorted: storage is order-sensitive, and
  reordering an author's input hides which pair they got wrong.

- [#205](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/205) [`8e106b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8e106b1f65d0fae50bb98a1a9dffdf4771f8b92d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Author sub-day durations and lags through the public API (TECH_DEBT [#78](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/78))

  ADR-0036 moved storage and the CPM engine to working-**minutes** and shipped intraday shift
  calendars, but the public DTOs exposed only whole days. The asymmetry was the defect: the
  interchange commit writes `duration_minutes` directly, so a 4-hour activity **imported and scheduled
  correctly** — and then no client, including the web app, could create a comparable one, and any edit
  touching the duration silently rounded it to whole days.

  `durationMinutes` joins `durationDays` on the activity create/update DTOs, and `lagMinutes` joins
  `lagDays` on the dependency ones. Each pair is mutually exclusive: sending both is a 422 naming the
  pair, not a silent preference for one — a client sending `durationDays: 2` and `durationMinutes: 240`
  has a bug, and picking a winner hides it behind a schedule that is quietly not what was asked for.

  Both minute fields are also exposed on the **read** DTOs. Without that, a client could author a
  4-hour activity and only ever see it as `durationDays: 0` — a write path that is technically present
  and practically useless.

  Two things the debt entry did not anticipate, both found while wiring it:

  - The milestone-must-be-zero rule keyed off `durationDays` alone, so a milestone could have acquired
    a duration by being asked for in minutes. It now covers both fields and names whichever it fired on.
  - The ADR-0040 duration-type recompute used `durationDays !== undefined` as its "is this a duration
    edit?" test. A minutes-only edit would have skipped it silently, leaving
    `Units = Duration × Units/Time` false with nothing saying so. It now takes an explicit boolean.

  The day fields are unchanged for every existing client, and the CPM engine is untouched — minutes
  were always the unit it schedules on.

- [#205](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/205) [`8e106b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8e106b1f65d0fae50bb98a1a9dffdf4771f8b92d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Accept a window-only calendar (TECH_DEBT [#79](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/79))

  ADR-0036 §2 made a window-only base week valid — every weekday non-working, all working time
  arriving from dated exception windows, the shape a plant turnaround or a shutdown programme needs —
  and said the old "mask must be non-zero" guard was replaced by the engine's
  `buildWorkingTimeCalendar` check. That check is strictly stronger: it counts the exception windows
  as well as the base week, so it can tell a turnaround calendar apart from a calendar on which
  nothing can ever be scheduled, which a weekday mask alone cannot.

  The DTO's `@Min(1)` was never relaxed to match, so for a year the engine supported the shape and the
  API answered 422 with no workaround. This is that unfinished migration, not a new capability.

  `MIN_WORKING_WEEKDAYS_MASK` moves 1 → 0 and both calendar DTOs pick it up through the shared
  constant. The calendar **form** keeps its own "at least one working day" rule, stated locally rather
  than borrowed from the shared helper: it cannot author the exception windows a window-only calendar
  needs, so offering the empty week there would build a calendar that fails at the next
  recalculation. That bound lifts with the shift-pattern editor ([#80](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/80), web slice).

### Patch Changes

- Updated dependencies [[`8e106b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8e106b1f65d0fae50bb98a1a9dffdf4771f8b92d)]:
  - @repo/types@0.18.0

## 0.33.0

### Minor Changes

- [#202](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/202) [`d118978`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d118978979e50385c28234198cc06c2606d952ff) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Import: ask about a resource-name collision instead of blocking on it

  Importing a file that names a resource the organisation already has — under that name but not
  under a code that identifies it as the same row — used to fail with a bare
  `409 A resource with these details already exists.`, with no way forward short of renaming or
  deleting the library row by hand.

  The dry-run now reports each collision (`report.resourceCollisions`), naming the incoming
  resource and the library row it clashes with, and the commit takes an answer per resource in a
  new `resourceResolutions` field: `REUSE_EXISTING` binds the imported assignments to the row
  already there, `CREATE_COPY` creates a separate resource under a disambiguated name so the
  file's own rate and calendar survive. Both answers are recorded as `repair` findings on the
  post-commit report — "reuse" silently drops the file's rate and calendar for that resource, and
  that is worth saying out loud.

  A collision left unanswered fails the commit with a named list
  (`422 UNRESOLVED_RESOURCE_COLLISIONS`) rather than being guessed: a resource library is
  org-global, and levelling, over-allocation and Earned Value all read from one pool, so reusing
  the wrong row and duplicating one crew are both wrong in ways a report line cannot undo. A code
  match is still an identity match and asks nothing.

  The import dialog gains a third step listing each clash with the library row it clashes with,
  and a choice per resource. Confirm stays shaded with the reason attached to it (`aria-disabled`,
  not the native attribute — a natively-disabled button leaves the tab order and takes the reason
  with it) until every one is answered. Answers are discarded whenever the report is re-fetched:
  an answer belongs to the report that raised it.

  `SegmentedControl` now accepts `value={null}` for a question with no answer yet, and gives the
  first option the group's tab stop — otherwise every option is `tabIndex={-1}` and an unanswered
  group is unreachable by keyboard (WCAG 2.1.1).

### Patch Changes

- [#202](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/202) [`d118978`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d118978979e50385c28234198cc06c2606d952ff) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Import and export P6 Level-of-Effort activities instead of flattening them to tasks

  `CANONICAL_ACTIVITY_TYPES` omitted `LEVEL_OF_EFFORT`, so an XER's `TT_LOE` was coerced to `TASK`
  (reported as an approximation) and export had no mapping back. The comment called it "out of scope" —
  true when written, and untrue from the day the LOE engine shipped (ADR-0035 §21).

  The cost was not a missing feature but a wrong one. An LOE derives its span from its logic (earliest
  SS-predecessor start → latest FF-successor finish) and never drives anything; a `TASK` schedules from
  a duration and does. So an imported supervision or site-management LOE became an ordinary task and
  changed the schedule around it.

  XER now round-trips it exactly, duration included — P6 writes one and the engine consumes it as a lag
  bound, so dropping it would be lossy for no gain. MSPDI has no equivalent, so an LOE still writes as
  an ordinary task there, but is now **reported per activity** rather than silently. `HAMMOCK` stays
  out of scope on the honest test: the enum has the label, but no engine code consumes it.

- [#204](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/204) [`745e7a3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/745e7a3264eb65cf94dce6547573cacca9e1187a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix: exporting a plan no longer turns every Level of Effort activity into a task. `export.service.ts` coerced `LEVEL_OF_EFFORT` to `TASK` before the emitter saw it, justified by a docblock that stopped being true when the importer was fixed. XER has `TT_LOE`, the adapter reads it and the emitter writes it — only this function stood in the way, so export → re-import silently downgraded every LOE. Found by the new ADR-0066 M5.4 round-trip diff.

- [#204](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/204) [`745e7a3`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/745e7a3264eb65cf94dce6547573cacca9e1187a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the seed catalogue's foundation: the pure `SeedSpec` model and the HTTP seeder (ADR-0066)

  Internal tooling — no runtime behaviour changes. The API gains one unit test pinning its enums
  against `@repo/seed`'s hand-maintained copy, so a new enum member cannot silently make a
  capability unseedable.

- Updated dependencies [[`d118978`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d118978979e50385c28234198cc06c2606d952ff), [`d118978`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d118978979e50385c28234198cc06c2606d952ff)]:
  - @repo/interchange@0.6.0

## 0.32.1

### Patch Changes

- [#200](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/200) [`1943e0e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1943e0efb7ebb7bf7c428625126a5be577fd28f0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix WBS summary rollup: the activity's WBS parent never reached the CPM engine

  `loadActivities` did not select `parentId` and `toEngineActivity` did not pass it, so every
  `WBS_SUMMARY` arrived at `computeSchedule` with no visible children and took the ADR-0035 §24
  empty-summary branch — collapsing to a zero-length point on the project data date. On an imported
  P6 programme that meant every phase bar drew as a 2px sliver on the project start instead of
  spanning its work.

  Nothing errored, because the empty-summary collapse is a defined answer, and the engine's own
  rollup suite passes `parentId` in directly so it stayed green. The regression test therefore sits
  at the service seam, nested two levels deep so it also covers the deepest-first ordering.

## 0.32.0

### Minor Changes

- [#195](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/195) [`22bc960`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/22bc960b641afd5426dc1d383d4ae7a64d069c73) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - WBS improvements: table multi-select, the band in the exported picture, and default-on.

  The epic's last three milestones. **M4b** adds bulk assign to the activities table — a selection
  column and a bar that files the ticked activities under one summary (or back to the top level),
  sharing the same minimal, version-carrying batch the Members panel sends. **M5** puts the pinned WBS
  band into the exported PNG/PDF and the derived Unassigned bucket into the printed programme, so the
  picture matches the screen; the band's derivation is now a single shared function rather than one
  copy per surface. **M6** ran the deferred specialist gates over the whole epic diff and flips
  `VITE_WBS_IMPROVEMENTS` **default-on**.

  The gates found four defects that had passed a human read, each folded with a regression test:

  - selecting a summary while the band was on lost the entire canvas selection-actions bar — the band
    lifts summaries out of the scene, and the anchor lookup only consulted the scene, so Dissolve and
    Edit left the screen _and_ the tab order for exactly the objects the band exists to show;
  - the Assign button used the native `disabled` attribute, which blurs to `<body>` the instant it
    flips, on a control that flips twice per save;
  - `POST …/activities/:id/dissolve` mutated its children's optimistic-lock `version` and returned
    `204`, leaving every cached child silently stale — it now returns the promoted rows at their new
    versions (**a breaking change to that endpoint's response**);
  - and it read those children's new parent from a snapshot taken _before_ the lock it takes to make
    that read safe.

  `PATCH …/activities/parents` also makes `parentId` required-but-nullable, so a forgotten field is a
  validation error rather than a silent promotion to the top level, and a row naming itself as its
  parent is now `422 SELF_PARENT` rather than sharing `PARENT_CYCLE` with the `409` case.

  Rollback: `VITE_WBS_IMPROVEMENTS=false`. Every flag-off parity suite is kept and pinned.

## 0.31.0

### Minor Changes

- [#193](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/193) [`8f94a06`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8f94a06a11b5ae35775196e8e0dfdcdb95cab09d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the batch WBS membership write, `PATCH …/plans/:planId/activities/parents`.

  Files one or more of a plan's activities under a summary — or, on a null `parentId`, back at the
  top level — in a single all-or-nothing transaction, so managing a summary's whole membership in one
  place either lands wholesale or not at all. Modelled on the existing `positions` batch, but
  structural: `parentId` feeds the engine's WBS rollup, so a committed batch leaves the plan's
  computed dates stale until the next recalculation.

  Validated against the **resulting** tree rather than the current one. A row-by-row check against
  pre-state would accept a batch like "A under B" plus "B under A" — each row files a childless
  top-level summary under another, so each passes alone, while together they close a cycle. The batch
  is overlaid on the plan's current edges and the whole result is walked, which is also cheaper than
  a per-row ancestor walk.

- [#193](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/193) [`8f94a06`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8f94a06a11b5ae35775196e8e0dfdcdb95cab09d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add `POST …/activities/:activityId/dissolve` — remove a WBS grouping, keep the work.

  Promotes the summary's direct children to its own parent (or the top level), then soft-deletes the
  now-childless summary, in one transaction under the plan advisory lock, so a child can never be
  stranded between the two writes: the count of active activities falls by exactly one.

  Deliberately a separate endpoint rather than a flag on `DELETE`, which cascades to the whole
  subtree. That cascade is right when the work is genuinely cancelled and catastrophic when the
  planner only meant to drop a level of grouping, so the destructive reading must never be the
  default. A nested branch keeps its shape — a grandchild stays under its own parent, which simply
  moves up a level. Restoring a dissolved summary brings back the summary alone.

### Patch Changes

- [#193](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/193) [`8f94a06`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8f94a06a11b5ae35775196e8e0dfdcdb95cab09d) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Serialise WBS re-parenting with the plan advisory lock.

  `assertValidParent` walks an activity's ancestor chain and then writes on the strength of what it
  read, but its two callers — activity create and activity update — ran that read-then-write without
  the per-plan advisory lock ADR-0038 invariant (a) assumes. Two concurrent mirror re-parents (A under
  B, B under A) could each read a still-acyclic tree, both pass, and leave the WBS parent tree cyclic;
  optimistic `version` cannot catch it, because each request writes only its own row at exactly the
  version it read.

  Both callers now take `acquirePlanWriteLock` — only on the branch that sets a non-null parent, so an
  ordinary edit and a top-level create are unchanged, and before the calendar guard's lock so this
  service has one acquisition order.

## 0.30.1

### Patch Changes

- [#191](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/191) [`75d1069`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/75d1069c2e8c4e7621ba46fda57d559d889cc070) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Declare the 423 the resource-assignment routes can already return

  `ResourceAssignmentService` asserts the plan edit-lock on create, update and delete, and an e2e case
  pins it — but none of the three routes carried `@ApiLockedResponse`, so the OpenAPI document did not
  mention the status. A client generated from the spec had no branch for it. Documentation only: no
  behaviour, permission or schema change. Closes TECH_DEBT [#61](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/61).

## 0.30.0

### Minor Changes

- [#185](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/185) [`8a9ae73`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/8a9ae730b7b03d46d12be6bc0a5443c801e91863) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The weighted-steps replace now requires the plan edit-lock

  `PUT …/activities/:activityId/steps` asserts `assertHoldsPen` like every other
  activity write (ADR-0028, ADR-0060 §5). A steps replace bumps the parent
  activity's `version` and moves the physical %-complete rollup, so it is a
  structural write; until now the client required the pen and the server did not.
  The route declares its `423` in OpenAPI. The `GET` is unchanged and stays
  member-level.

  Two qualifications on the impact. `PLAN_EDIT_LOCK_ENFORCED` defaults to `false`
  and `assertHoldsPen` no-ops while it is off, so a default deployment sees no
  change today — it bites where enforcement is already on, and at the moment an
  operator enables it. And no user loses a visible affordance: every web path to
  this write already required the pen, so the change closes a gap between the
  client and the server rather than removing a capability.

## 0.29.0

### Minor Changes

- [#180](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/180) [`bd011eb`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/bd011eb9e99a233081096dfca0b21990d77ddf91) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - List endpoints no longer advertise a sort-direction param they ignore.

  `PaginationQueryDto` carried an `order` field, so every cursor-paginated list documented
  `?order=asc|desc` in its OpenAPI — while exactly one of them (a plan's baselines) actually read it.
  Everywhere else the value was accepted and discarded: a client sending `order=desc` got a `200` and
  the wrong page, with nothing in the response to suggest otherwise. A documented no-op is worse than
  an absent feature, because it looks like a contract.

  `order` now lives only on `ListBaselinesQueryDto`, the one list that honours it. Every other list
  keeps its fixed direction — which was always a product decision (a member roster reads oldest-first,
  a note thread newest-first) — and simply stops claiming otherwise.

  **Behaviour change:** because the API rejects unknown query params, sending `order` to a list that
  does not declare it is now a `422` rather than being silently ignored. No SchedulePoint client sends
  it. A list can opt back in by declaring `order` in its own query DTO and threading it into its
  `orderBy`; a `(created_at, id)` keyset reverses correctly provided both terms flip together.

### Patch Changes

- [#180](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/180) [`bd011eb`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/bd011eb9e99a233081096dfca0b21990d77ddf91) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - The recycle bin reads one page instead of three.

  It paginated the union of the client, project and plan tables by fetching each table's own top page
  and merge-sorting in the service — reading three times as many rows as it returned. That cost was
  paid on every page, not once, because the recycle-bin screen follows the cursor to the end.

  One `UNION ALL … ORDER BY (deleted_at DESC, id ASC) LIMIT` now does the merge in the database and
  returns exactly the page asked for. Same rows, same order, same restorability.

## 0.28.0

### Minor Changes

- [#156](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/156) [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): give calendars a project scope tier (ADR-0053, M1 — backend only, no user-visible change yet)

  A calendar now belongs to one of two tiers: `ORG` (the shared organisation library — what every
  calendar was before, and still the default) or `PROJECT` (local to one project), so a one-off
  shutdown calendar no longer permanently pollutes the library every other project picks from.

  - `POST/PATCH …/calendars` accept `scope` + `projectId`; every calendar response carries them.
  - `GET …/calendars?scope=org|project|all` (default `org`, today's result set) and a new
    `GET …/projects/:projectId/calendars` returning the calendars usable in a project (its own
    plus all organisation ones).
  - A calendar can be promoted to the shared library at any time; narrowing it to one project is
    refused with 409 `CALENDAR_SCOPE_NARROWING_BLOCKED` while anything outside that project still
    uses it.
  - Assigning a project calendar outside its project is refused with 422 `CALENDAR_WRONG_SCOPE`
    (a resource may only hold an organisation-wide calendar: 422 `RESOURCE_REQUIRES_ORG_CALENDAR`).
  - Deleting a project now soft-deletes its project calendars with it, and restoring brings them
    back; shared calendars are never touched.
  - New `calendar:manage_org` permission gates writes to the shared library, granted to Planner and
    Org Admin — no role loses a capability.

  Existing data is entirely unaffected: every existing calendar is `ORG`-scoped and behaves exactly
  as before. The CPM engine is untouched and recalculation output is unchanged.

- [#156](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/156) [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(interchange): import calendars into the target project instead of the shared library (ADR-0053, M5)

  Importing a P6 or MS Project file used to create every one of its calendars in the shared
  **organisation** library, so importing three files could silently add a dozen `Standard 5 Day`
  calendars that every other project then had to scroll past. An import now creates its calendars **in
  the project you imported into**, where they belong — and where they are deleted with it.

  - A fresh import adds **zero rows** to the organisation calendar library.
  - A calendar an imported **resource** uses is still created organisation-wide (a resource can only
    hold an organisation calendar), and the report says so.
  - A file's **global** calendars land in the project with a "promote it to the library if other
    projects need it" note — or in the shared library outright if you send the new optional
    `globalCalendarScope=ORG` field with the upload.
  - P6's calendar type (`clndr_type`) is now **read on import and written on export**, so exporting a
    plan and importing it again preserves each calendar's tier. MS Project's format has no equivalent
    field, so an MSPDI export reports the tier as dropped rather than losing it silently.
  - A calendar name the project (or library) already holds is imported as
    `"Site 6-Day (imported 2026-07-26)"` and reported — never silently merged into the existing one,
    because two calendars sharing a name can have completely different working weeks. This also fixes
    importing two files that share a calendar name into the same project, which previously failed.

  Every decision above appears in the interchange report you review on the dry-run, so nothing about
  where a calendar went is a surprise. The CPM engine is untouched and recalculation output is
  unchanged.

- [#156](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/156) [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): archive, search and filter the calendar & resource libraries (ADR-0053, M4)

  Both shared libraries gain a **retire** action that is not a delete, and server-side search so a
  library stays usable past a page of rows.

  - **Archive / unarchive** — `POST …/calendars/:id/archive` · `…/unarchive` and
    `POST …/resources/:id/archive` · `…/unarchive` (204, version-gated). An archived calendar or
    resource is still entirely valid: it keeps every existing plan, activity, resource and
    assignment binding, and **keeps scheduling, levelling, loading the histogram and earning value
    exactly as before**. It is simply hidden from the libraries' default lists and from every
    picker.
  - **Archiving is deliberately not blocked by use** — that is the whole point, and the contrast
    with delete. It is the only way to retire a calendar that "this calendar is in use" (correctly)
    refuses to delete, and a resource can be retired while it still drives a live activity.
  - **Only new usages are refused** — assigning an archived resource to an activity is 422
    `RESOURCE_ARCHIVED`, and binding an archived calendar to a plan, activity or resource is 422
    `CALENDAR_ARCHIVED`. Editing an **existing** assignment still succeeds, and something already
    bound to a calendar that was archived afterwards stays fully editable.
  - **Search and filter** — `?q=` on both list endpoints (calendars by name; resources by name or
    code, case-insensitive), plus `?archived=exclude|include|only` on both and `?kind=` on
    resources, all cursor-paginated and combinable with the existing `scope` / `parentId` filters.
  - **Import matching** — an import that matches an archived resource now unarchives it and says so
    in the report, instead of silently creating assignments to a retired row.

  Every list default reproduces today's result set, `archivedAt` is an additive response field, and
  an archived row keeps its name and code so unarchiving can never fail. The CPM engine is untouched
  and recalculation output is unchanged.

- [#156](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/156) [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): organise the resource library into groups (ADR-0053 §3, M3)

  A resource pool of hundreds is now navigable. Resources can be nested under **groups**, without
  fragmenting the pool itself — it stays a single organisation-wide pool, which is what makes
  cross-plan over-allocation detection and resource levelling meaningful.

  - A new resource kind, **`GROUP`**, is a grouping node rather than a resource: it has no calendar,
    no capacity ceiling and no cost rate, and it can never be assigned to an activity (422
    `GROUP_NOT_ASSIGNABLE`).
  - Every resource carries a `parentId` (null = top level), settable on create and update.
    `GET …/resources?parentId=<id>` lists a group's contents and `?parentId=null` the top level;
    omitting it returns the whole library exactly as before.
  - Moves are validated server-side: a group can't contain itself (409 `RESOURCE_PARENT_CYCLE`),
    only a group can contain resources (422 `RESOURCE_PARENT_NOT_GROUP`), a parent in another
    organisation is simply not found, and nesting stops at 10 levels (422 `RESOURCE_TREE_TOO_DEEP`).
    Two people re-organising at once can't combine their moves into a loop.
  - Deleting a group deletes its whole contents together, unless something inside it is still
    assigned — in which case it is refused with the count of assigned resources in the group.
  - An assigned resource can't be turned into a group, and a group that still holds resources can't
    be turned back into one.

  Existing data is entirely unaffected: every existing resource is top-level and no resource is a
  group. The CPM engine, the levelling pass, the resource histogram and Earned Value are untouched
  and all read the same inputs as before — a group has no assignments, so it cannot appear in demand,
  capacity or cost. Recalculation output is byte-identical.

### Patch Changes

- Updated dependencies [[`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e), [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e), [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e), [`f2de423`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f2de42312711bf94864983a43bc96d06285f150e)]:
  - @repo/types@0.17.0
  - @repo/interchange@0.5.0

## 0.27.0

### Minor Changes

- [#140](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/140) [`bc4522f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/bc4522f1b254bd924d1f77a57cc8a4b12b65a7ad) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: show the running API + web version in the app shell

  Adds a public `GET /api/v1/version` endpoint (unauthenticated, like `/health`) returning
  `{ data: { version } }` — the API's own package version, read once at startup. The web app bakes its
  own version at build time and renders a subtle `web x.y.z · api x.y.z` line in the Project Explorer
  rail footer (muted, non-interactive, screen-reader labelled), fetching the API version via a cached
  query. Makes the deployed versions visible in-product for support/debugging.

## 0.26.0

### Minor Changes

- [#138](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/138) [`7889f5c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7889f5cde753754511a9b4aa6712d55fb1f715c7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: show the running API + web version in the app shell

  Adds a public `GET /api/v1/version` endpoint (unauthenticated, like `/health`) returning
  `{ data: { version } }` — the API's own package version, read once at startup. The web app bakes its
  own version at build time and renders a subtle `web x.y.z · api x.y.z` line in the Project Explorer
  rail footer (muted, non-interactive, screen-reader labelled), fetching the API version via a cached
  query. Makes the deployed versions visible in-product for support/debugging.

## 0.25.0

### Minor Changes

- [#134](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/134) [`9017272`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/90172724fee87b2930998168e4ddd7532c797549) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): session-less External-Guest read surface (ADR-0051 F-M3)

  Adds the app's **first unauthenticated data-read** endpoints — the session-less guest read path for a
  share link. Every route is `@Public()` (bypasses the session guard) and instead resolves an
  `Authorization: Bearer sp_share_<token>` header to its **one plan** via the existing `ShareTokenGuard`
  (uniform 404 on any dead / revoked / expired / deleted-plan token — no oracle).

  - `GET /api/v1/share/plan` — the plan header + its calendar (for the time axis) + the schedule summary
    (project finish, activity / critical / near-critical counts).
  - `GET /api/v1/share/activities` — the plan's activities, **cursor-paginated**: id, code, name, type,
    duration, CPM early/late + actual dates, total float, `isCritical`, lane, and progress
    (`status`, `percentComplete`).
  - `GET /api/v1/share/dependencies` — the plan's logic ties, **cursor-paginated**: id, predecessorId,
    successorId, type, lag.

  **Anti-IDOR by construction:** the handlers take **only** the `GuestPrincipal` the guard resolved — the
  plan id and organisation id come solely from the token, never from a request param/query/body (there are
  none). Reads go through the existing org-scoped domain repositories, scoped only by the token's
  `planId` + `organizationId`, and return **field-stripped, read-only** DTOs that carry **no**
  cost / Earned-Value / money, resources / assignments, baselines / variance, notes, audit columns,
  user identity, plan-lock holder, or token. Every response is served `X-Robots-Tag: noindex, nofollow`
  and `Referrer-Policy: no-referrer`, and the surface carries a **tighter per-IP rate limit** (30 / 60 s)
  than the global default (100 / 60 s), scoped to `/api/v1/share/*` only.

  **Read-only, write-free of engine state:** it reads the persisted CPM columns (no engine invocation), so
  the recalc parity gate is untouched. The single write is a best-effort, **coalesced** `last_accessed_at`
  telemetry touch (`touchLastAccessedIfStale`, at most once per 5 min per link), fired-and-forgotten so it
  never blocks or fails a read. A flagged web surface is F-M4.

  **Rate-limit hardening (from the F-M3 security review):** the per-IP guest limit relies on Express
  resolving the real client IP, so `configureHttpApp` now sets `trust proxy` from the existing
  `TRUSTED_PROXY_IPS` config (the same source Better Auth already trusts) — without it, behind a reverse
  proxy every request collapses onto the proxy IP and the per-IP bucket degrades into one shared global
  bucket. Set only when proxies are declared (production); off in dev/test. The remaining multi-replica
  gap (Nest `ThrottlerGuard` uses in-memory storage) is logged as tech-debt [#49](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/49).

## 0.24.0

### Minor Changes

- [#132](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/132) [`c44e4ae`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c44e4ae33eaadbfc9854684f3ee9091af9b97dab) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): External-Guest share-link management API + `plan:share` (ADR-0051 F-M2)

  Adds the authenticated management surface for per-plan share links, nested under a plan:

  - `POST …/plans/:planId/shares` — create a revocable, optionally-expiring link. Returns **201**
    `{ url, share }`; the raw `sp_share_…` token is returned **once** in the URL's fragment
    (`…/share#<token>`) and never again (only its SHA-256 hash is stored). A non-future `expiresAt`
    is a **422** (`SHARE_EXPIRY_IN_PAST`).
  - `GET …/plans/:planId/shares` — list a plan's links, newest-first, **metadata only** (never a token).
  - `DELETE …/plans/:planId/shares/:shareId` — revoke, immediate and **idempotent** (204).

  Introduces the `plan:share` permission, granted to **Planner + Org Admin only** — sharing a plan
  outside the organisation is a governance act, deliberately not a Contributor/Viewer capability. Every
  method resolves the org from the caller's memberships (404 non-member), asserts `plan:share` (403), and
  scopes the target plan to that org (404 anti-IDOR); `organization_id` is copied from the resolved plan,
  never from client input. Non-scheduling and write-free of engine state — the CPM engine, the pen model
  (ADR-0028), and the recalc parity gate are untouched, and share writes are not pen-gated.

  The session-less guest read path and its rate-limiter are F-M3; a flagged web surface is F-M4.

## 0.23.0

### Minor Changes

- [#130](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/130) [`a56dcaf`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a56dcafb4dc5c6ebc8e9fc8b250706807c78d880) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(api): External-Guest share-link foundations — schema, token helper & guest-auth seam (ADR-0051 F-M1)

  The dark foundations for Stage F (per-plan share links). Adds a `plan_shares` table + migration: an org-scoped,
  soft-deleted, hashed-token grant to exactly one plan (`token_hash` stores only the SHA-256 of the raw bearer
  token, unique across all rows), with a `PlanShareRepository`. Extracts the invitation hashed-token util to a
  shared `common/tokens/token.ts` (`generateOpaqueToken(prefix)`/`hashToken`); invitations reuse it with an empty
  prefix, so their token format and stored hashes are byte-identical.

  Introduces the guest identity seam: `GuestPrincipal` — structurally distinct from the member `Principal` (no
  memberships, no `can()`), so a guest can never flow into a member service method — plus a `ShareTokenGuard` that
  resolves an `Authorization: Bearer sp_share_…` token to a live grant (not revoked / expired / soft-deleted) and
  re-checks the referenced plan is active, with a uniform 404 on every failure (no existence oracle). The plan
  soft-delete cascade (`HierarchyLifecycleService`) now sweeps and restores a plan's share links in the same batch.

  No routes are wired yet (management API is F-M2, guest reads are F-M3), so behaviour is unchanged. Read-only and
  write-free: the CPM engine, the pen model (ADR-0028), and the recalc parity golden suite are untouched.

## 0.22.0

### Minor Changes

- [#127](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/127) [`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(interchange): read-only XER schedule export endpoint + `interchange:export` permission (ADR-0050 M4a)

  Adds `GET /api/v1/organizations/:orgSlug/plans/:planId/interchange/export/:format` (M4a: `format = xer`),
  a thin, read-only NestJS surface over the pure `@repo/interchange` exporter. It resolves the org from the
  caller's memberships (anti-IDOR), scopes the target plan to that org, reads the plan's core network
  (activities, dependencies, calendars — plus resources/assignments/constraints/progress, honestly reported as
  out-of-M4a-scope drops) into an `ExportGraph`, and streams the serialised `.xer` as an attachment. The
  interchange report rides in an `X-Interchange-Report` response header (compact JSON). No database writes, no
  migration, and the CPM engine + recalc parity golden suite are untouched.

  Introduces the `interchange:export` permission, granted to **every member** (Viewer upward) — export is a
  read-egress of on-screen-readable schedule data, unlike the Planner/Org-Admin-only `interchange:import`.

  The global response-envelope interceptor now passes binary `StreamableFile` responses through unwrapped, and
  CORS exposes `Content-Disposition` + `X-Interchange-Report` so a browser client can read them.

### Patch Changes

- [#127](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/127) [`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(interchange): MS Project MSPDI export serialiser + format-agnostic export dispatch (ADR-0050 M4b)

  Proves, in reverse, ADR-0050's claim that "a format is a serialiser, not a second pipeline": the **same**
  canonical export model the M4a XER path serialises now also serialises to a valid Microsoft Project **MSPDI**
  `.xml`. Adds to the pure `@repo/interchange` package:

  - `mspdi-emit.ts` — the canonical → MSPDI `<Project>`/`<Calendars>`/`<Tasks>`/`<PredecessorLink>` element
    emitter (the inverse of the MSPDI adapter): activity type → `<Milestone>`/`<Duration>`, working-minutes →
    ISO-8601 `PT#H#M#S`, relationship type → link `<Type>` (`0=FF, 1=FS, 2=SF, 3=SS`), minutes lag →
    tenths-of-a-minute `<LinkLag>`, canonical calendar → `<WeekDays>/<WeekDay>` (`DayType` 1=Sunday…7=Saturday,
    `<WorkingTimes>`, `<TimePeriod>` exceptions). WBS summaries, constraints, progress, ALAP and
    resources/assignments are **dropped and reported** (M4c) reusing the XER emitter's finding shapes.
  - `mspdi-serialiser.ts` — serialises the element tree to UTF-8 XML bytes with the MS Project namespace + an
    XML declaration. All leaf text is XML-escaped (`& < > "`) so untrusted plan text can never break or inject
    structure; the output re-parses through the real `fast-xml-parser`-based `parseMspdi`.
  - `export-mspdi.ts` — the `exportMspdi` orchestrator (validate → limit → map → emit → serialise → report),
    reusing the shared graph-size ceilings and the format-agnostic `mapExportGraphToCanonical` unchanged.
  - `export-schedule.ts` — `exportSchedule({ graph, format })` dispatch (`xer` | `mspdi`), the write-direction
    mirror of `importSchedule`, so the caller stays format-blind.

  The CPM engine and its recalc parity golden suite are untouched (export never invokes the engine).

  The `@repo/api` export endpoint (`GET …/plans/:planId/interchange/export/:format`) now accepts
  `format = mspdi` (streamed as `application/xml`, `<slug>.xml`) alongside `xer`, via `exportSchedule`. The
  OpenAPI `format` enum and the 422 unsupported-format message are updated; everything else is identical.

- [#127](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/127) [`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat(interchange): rich-scope export parity (WBS, constraints, progress, resources) for XER + MSPDI (ADR-0050 M4c)

  Both exporters now serialise the **full plan**, not just its core network. `emitXerFromCanonical` and
  `emitMspdiFromCanonical` reverse the import adapters field-for-field so a rich plan round-trips (export →
  re-import → structural equivalence):

  - **WBS** — `PROJWBS` rows + `wbs_id` parentage (XER, reversing the `wbs:<id>` key convention) and
    `<Summary>` + `<OutlineLevel>` pre-order tasks (MSPDI).
  - **Constraints** — `cstr_type/date` (+ `cstr_type2/date2`), ALAP and expected-finish (XER — all 8 types
    exact); MSPDI's single `<ConstraintType>` slot + `<Deadline>` (mandatory types + a secondary constraint
    reported as approximations).
  - **Progress** — status/percent/physical/actuals/suspend/resume/expected-finish/remaining (XER — exact);
    MSPDI progress fields (no suspend/resume/expected-finish, one percent-complete measure — reported).
  - **Resources + assignments** — `RSRC`/`TASKRSRC` with the driving flag + production rate (XER — exact);
    MSPDI `<Resources>`/`<Assignments>` (no driving flag / rate — reported).

  The obsolete M4a/M4b **drop** findings for these categories are removed; a category reports a finding only
  when it is genuinely lossy. The API export path was already reading the rich fields into the export graph,
  so no service change was needed. The CPM engine and recalc parity golden suite are untouched (export is a
  pure read).

- Updated dependencies [[`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548), [`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548), [`dcfeb5f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/dcfeb5f6a8f84c0a3201a400c36b0c2bae215548)]:
  - @repo/interchange@0.4.0

## 0.21.0

### Minor Changes

- [#125](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/125) [`1886e03`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1886e03cf6c79070abc07dd3f211e690193981c4) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Wire Microsoft Project MSPDI import through the stack (ADR-0050, Stage C2 M3). A new format-agnostic
  `importSchedule` entry point in `@repo/interchange` detects the interchange format (Primavera P6 XER vs
  MS Project MSPDI XML) from the bytes and routes to the matching orchestrator — both produce the same
  import graph + report, so callers stay format-blind. The interchange commit/dry-run endpoints now call
  `importSchedule` instead of the XER-specific path, so an uploaded `.xml` MSPDI file imports through the
  exact same review→commit pipeline as `.xer` (an unrecognised file gets a single user-safe rejection). The
  web **Import from file…** dialog accepts `.xer` **or** `.xml`, with updated copy and the unparseable-file
  message naming both formats. On by default under the existing `VITE_SCHEDULE_INTERCHANGE` flag.

### Patch Changes

- Updated dependencies [[`1886e03`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1886e03cf6c79070abc07dd3f211e690193981c4), [`1886e03`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1886e03cf6c79070abc07dd3f211e690193981c4), [`1886e03`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1886e03cf6c79070abc07dd3f211e690193981c4)]:
  - @repo/interchange@0.3.0

## 0.20.0

### Minor Changes

- [#123](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/123) [`522b838`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/522b838be2b3fc3ff94c36b6b4fc9d7e77d310a6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Persist the Stage C2 M2 import graph (ADR-0050): the XER commit now creates a materially-complete P6
  import — the **WBS tree** (`WBS_SUMMARY` activities + `parentId`), **activity constraints** (primary +
  secondary + As-Late-As-Possible), **progress** (status, actual dates, remaining duration, physical %,
  suspend/resume, expected finish), and **resources + assignments**. Resources are org-scoped, so the
  importer **resolves-or-creates** — reusing an existing active org resource by code (else name) rather than
  blind-creating (which would collide with the org-unique partial-uniques and abort the import). All new
  rows go in via batched `createManyForImport` inside the existing single commit transaction (activities in
  one `createMany` so the WBS self-FK resolves at statement end), and `compensate` now unwinds assignments
  and import-created resources FK-safely on a phase-2 recalc failure. The pure pipeline already guarantees
  the invariants the domain services would (one-driver-per-activity, MATERIAL-never-drives, WBS acyclicity,
  progress consistency), so the batched writes never trip a DB constraint. The CPM engine and recalc are
  only invoked, never modified.

### Patch Changes

- Updated dependencies [[`522b838`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/522b838be2b3fc3ff94c36b6b4fc9d7e77d310a6)]:
  - @repo/interchange@0.2.0

## 0.19.0

### Minor Changes

- [#121](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/121) [`58c9c85`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58c9c85a5dcbcb2ab2474efafe6cc1bdbb7afedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the schedule-interchange **commit** endpoint (ADR-0050, Stage C2, Task 1.5).
  `POST …/organizations/:orgSlug/projects/:projectId/interchange/commit` re-accepts the multipart upload,
  re-parses it with the pure `@repo/interchange` pipeline (deterministic — the graph equals the reviewed
  dry-run), and in **one transaction** creates the plan with its calendars, activities and dependencies via
  the existing repositories (the same transaction-composition the domain services use), then **recalculates**
  the new plan (ADR-0022 — the CPM engine is only invoked, never modified) and returns
  `201 { data: { planId, report } }`. Same `interchange:import` permission, target-project org-scope
  (anti-IDOR) and 16 MiB byte cap as the dry-run. **Atomicity:** an unparseable file (422 before any write),
  a persistence rejection (duplicate plan/calendar name, duplicate/cyclic dependency — the whole transaction
  rolls back), or a recalculation failure (compensated) leaves **nothing created**. Calendars are imported to
  the M1 weekday-mask contract (intraday shifts approximated to worked weekdays); activities take a
  deterministic lane per source order.

- [#121](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/121) [`58c9c85`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58c9c85a5dcbcb2ab2474efafe6cc1bdbb7afedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the `interchange` NestJS module and the stateless schedule-interchange **dry-run** endpoint
  (ADR-0050, Stage C2, Task 1.4). `POST …/organizations/:orgSlug/projects/:projectId/interchange/dry-run`
  accepts a multipart file upload, enforces the new **`interchange:import`** permission (Planner + Org
  Admin) plus an org-scope check on the target project (anti-IDOR), caps the upload size at the HTTP
  boundary (16 MiB → 413), and runs the pure `@repo/interchange` pipeline to return the pre-commit
  `InterchangeReport` (mapped counts + approximation/repair/drop findings) — **without persisting anything**.
  An unrecognised/malformed file is a user-safe 422. The transactional commit endpoint (create the plan +
  recalculate) lands in a follow-up task.

### Patch Changes

- Updated dependencies [[`58c9c85`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58c9c85a5dcbcb2ab2474efafe6cc1bdbb7afedb), [`58c9c85`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58c9c85a5dcbcb2ab2474efafe6cc1bdbb7afedb), [`58c9c85`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/58c9c85a5dcbcb2ab2474efafe6cc1bdbb7afedb)]:
  - @repo/interchange@0.1.0

## 0.18.0

### Minor Changes

- [#98](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/98) [`c0e7cc2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c0e7cc2864535bb85b621da481bcb76d092845fe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Notes M1 — schema, permissions, shared types & cascade wiring (dark) (the Notes feature, ADR-0046).
  The storage + authorisation foundation for attributed, time-ordered note threads on entities (plans and
  activities in v1; client/project reserved). Nothing consumes it yet — no controller, no route, no UI —
  so `main` stays byte-identical: the API surface and the CPM engine are untouched.

  - **Schema (`@repo/api`)** — a new polymorphic `notes` table (`entity_type` discriminator + nullable
    typed FKs `plan_id`/`activity_id`) with an exactly-one-parent CHECK, a 1–5000-char plain-text body
    CHECK, and indexes for the plan/activity threads, the batch note-counts badge, and the cascade sweep.
    Every note carries a denormalised `plan_id` (an activity note copies its activity's), so a single
    sweep by `plan_id` catches PLAN + ACTIVITY notes with no double-count. See ADR-0046.
  - **Permissions (`@repo/api`)** — `note:read` (every member, part of `HIERARCHY_READ`) and a
    `note:create`/`note:update`/`note:delete` write group granted **Contributor upward** (like
    `activity:update_progress`): annotating an entity is non-structural, so it needs neither the
    hierarchy write nor the plan edit-lock pen. Author-ownership of edit/delete is a service-layer check.
  - **Lifecycle (`@repo/api`)** — `HierarchyLifecycleService` now sweeps and restores a plan/activity's
    notes as part of its soft-delete batch (no endpoint guard — a note has exactly one parent).
  - **Types (`@repo/types`)** — `NoteEntityType`, `NoteSummary`, and `ActivityNoteCount`.

- [#98](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/98) [`c0e7cc2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c0e7cc2864535bb85b621da481bcb76d092845fe) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Notes M2 — the note-thread API (the Notes feature, ADR-0046). A new org-scoped `notes` NestJS module
  (copied from the reference template) exposing attributed, time-ordered note threads on plans and
  activities. Non-structural, so — like the activity-progress path — it is **not** plan-edit-lock ("pen")
  gated: a Contributor can annotate without seizing the editor lock.

  - **Routes** (`/api/v1/organizations/:orgSlug/…`): `GET/POST …/plans/:planId/notes`,
    `GET …/plans/:planId/notes/activity-counts` (the batch row-badge counts), `GET/POST
…/activities/:activityId/notes`, `PATCH …/notes/:noteId`, `DELETE …/notes/:noteId`. Lists are
    newest-first and paginated (`{data, meta}`).
  - **RBAC**: `note:read` for every member; `note:create/update/delete` Contributor-upward. Update and
    delete are further constrained to the note's **own author** (a service-layer row check → 403), so
    holding the permission is not enough to touch someone else's note.
  - **Invariants**: `organization_id`/`entity_type`/`plan_id`/`activity_id` are derived from the resolved
    parent, never from client input (`whitelist`/`forbidNonWhitelisted`); body is trimmed-then-validated
    (whitespace-only → 422, 1–5000 chars); optimistic `version` guard → 409; uniform 404 anti-IDOR on a
    foreign/other-org/deleted parent or note. A note deletes softly under its own batch.

  Covered by unit + Supertest e2e (RBAC, cross-author 403, 409, 422, anti-IDOR 404, not-pen-gated writes,
  grouped counts, and cascade-with-parent). The CPM engine and recalc parity gate are untouched.

### Patch Changes

- Updated dependencies [[`c0e7cc2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c0e7cc2864535bb85b621da481bcb76d092845fe)]:
  - @repo/types@0.16.0

## 0.17.0

### Minor Changes

- [#96](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/96) [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Cross-plan dependency CRUD + the plan-level DAG invariant + authz (inter-project M2, ADR-0045 §3/§6,
  F3). A new `cross-plan-dependencies` NestJS module — a dark sibling of `dependencies` — lets a Planner
  draw a **live inter-project link** between two activities in **different plans of the same
  organisation**. Nothing consumes the edges yet (the derivation seam + programme recalc are F4/F5), so
  `main` stays byte-identical: the engine and schedule service are untouched.

  - **API (`@repo/api`)** — org-scoped `POST/GET/DELETE …/cross-plan-dependencies` (create derives both
    plan ids from the endpoint activities; never from input) plus per-plan (incoming) and per-activity
    (both-direction) list routes. Create loads **both** endpoints active in-org (anti-IDOR uniform 404),
    rejects a same-plan edge (**422 `CROSS_PLAN_SAME_PLAN`**, N31), and — under a new **org-scoped**
    advisory lock (a distinct key namespace from the per-plan write lock) inside one transaction —
    enforces the **plan-level DAG** (**409 `CROSS_PLAN_CYCLE_DETECTED`**, N30), asserts the pen on the
    **successor** plan (ADR-0028), and rejects a duplicate `(pred, succ, type)` (**409
    `DUPLICATE_CROSS_PLAN_DEPENDENCY`**, N33). Delete is pen-gated and soft. A new
    **`dependency:link_cross_plan`** permission (Planner + Org Admin) gates linking; reads reuse
    `dependency:read`.
  - **Types (`@repo/types`)** — `CrossPlanDependencySummary` (carries both plan ids, no `isDriving`) and
    `CROSS_PLAN_DEPENDENCY_CONFLICT_MESSAGES` (the one-voice N30/N31/N33 copy).

- [#96](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/96) [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Live cross-plan derivation seam + PARITY gate (inter-project M2, ADR-0045 §2 / ADR-0035 §30.5, F4). At
  recalc time the schedule service now derives each activity's effective external early-start /
  late-finish bounds from its **live** cross-plan edges' upstream **persisted** computed dates and folds
  them into the existing M1 `externalEarlyStart` / `externalLateFinish` inputs — so a downstream plan can
  track dates that live in another plan. The **pure CPM engine is untouched** (`compute.ts` / `level.ts` /
  `constraints.ts` unchanged): the derivation lives ABOVE the engine as a pure, engine-free helper
  (`cross-plan-derivation.ts`).

  - **Derivation (`deriveExternalInstants`)** — day-granular, mirroring the engine's forward/backward
    bound shapes: forward (external early start) from each **incoming** edge (FS→predEF+lag, SS→predES+lag,
    FF→predEF+lag−succDur, SF→predES+lag−succDur), composed with the M1 column by **later-of** (§30.1);
    backward (external late finish) from each **outgoing** edge (FS→succLS−lag, SS→succLS−lag+predDur,
    FF→succLF−lag, SF→succLF−lag+predDur), composed by **tighter-of** (§30.2). A never-calculated upstream
    contributes **no** bound and is counted (`crossPlanUpstreamMissingCount`, N32) — never an error.
  - **PARITY gate** — the cross-plan loads run **only** when a plan has ≥1 active cross-plan edge
    (`countActiveForPlan`); a plan with none takes the unchanged M1-column path, so the engine input — and
    therefore its output — is **byte-identical**. The whole existing engine + conformance golden suite
    passes unchanged.
  - **Observability** — `crossPlanUpstreamMissingCount` is threaded into the recalc structured log
    (absent/`null` on the no-cross-plan path, so existing summaries and goldens do not move).

  Inert on existing plans (no cross-plan edge ⇒ no behaviour change); `main` stays releasable.

- [#96](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/96) [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Cross-plan schedule staleness tracking (inter-project M2, ADR-0045 §5 / ADR-0035 §30.7, F6). Every CPM
  recalculation now stamps the plan's `schedule_computed_at` freshness cursor, and the schedule summary
  read tells a planner whether their plan is **stale** relative to its cross-plan upstreams — so they know
  to run a programme recalculate. Pull-only (no background push job); the pure engine is untouched.

  - **API (`@repo/api`)** — `recalculatePlan` stamps `schedule_computed_at = now()` inside the same
    engine-owned write path as the per-activity results (a raw `UPDATE plans …`, so it does **not** bump
    the plan's optimistic `version`/`updated_at`, ADR-0022). Both the single-plan recalc and the programme
    solve (which loops that unit, upstream-first) stamp every plan they write. `GET …/schedule/summary`
    computes staleness **on read**: guarded on the plan having ≥1 cross-plan edge, it resolves the plan's
    upstream closure (reusing `resolveProgrammeOrder`) and compares each upstream's cursor against the
    plan's in one batched query — flagging the plan stale iff any upstream is newer (or the plan was never
    computed while an upstream has).
  - **Types (`@repo/types`)** — two new **optional** fields on `PlanScheduleSummary`: `scheduleStale`
    and `staleUpstreamPlanIds`. They are **absent** for a plan with no cross-plan edges, so an ordinary
    single-plan summary response is byte-identical to before M2 (the parity gate holds). A programme
    recalculate — which recomputes the closure upstream-first — clears the staleness.

- [#96](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/96) [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Synchronous programme-recalc orchestration (inter-project M2, ADR-0045 §4 / ADR-0035 §30.8, F5). A new
  endpoint recalculates a target plan's **upstream cross-plan closure** in dependency order so the target's
  derived inter-project bounds (F4) read fresh upstream dates. The **pure CPM engine is untouched** and each
  plan is recalculated with the **existing** single-plan recalc transaction — no recalc body is duplicated.

  - **API (`@repo/api`)** — `POST …/plans/:planId/schedule/recalculate-programme` (`schedule:calculate`,
    Planner + Org Admin). A pure `resolveProgrammeOrder(targetPlanId, edges)` resolves the target's upstream
    closure in **topological order, upstream-first** (the target last), tie-broken by plan id so the order —
    and thus the per-plan advisory-lock acquisition order — is **stable and deadlock-free**. The
    orchestrator (`ScheduleService.recalculateProgramme`) loops the closure, invoking the shared single-plan
    recalc unit per plan (each its own ADR-0022 transaction + advisory lock + pen), so every downstream plan
    reads its upstreams' freshly-written dates. A residual plan-level cycle (unreachable given the F3 DAG
    invariant) fails loud (`ProgrammeCycleError` → alarm 500, nothing written).
  - **Fail-fast pen pre-check (default, ADR-0045 CQ-3)** — before any write, the pen is asserted on **every**
    closure plan, **collecting all** blocked plan ids in one pass; if any is held by another editor the whole
    solve is refused with a single **423 `PROGRAMME_PLANS_LOCKED`** carrying the `blockedPlanIds` list —
    nothing is written. Inert unless `PLAN_EDIT_LOCK_ENFORCED` is on.
  - **Result + roll-up** — the `200` response returns per-plan summaries (in recalculation order) plus a
    programme roll-up (`planCount`, and the summed **N32** `crossPlanUpstreamMissingCount`).
  - **Types (`@repo/types`)** — `ProgrammeScheduleResult` / `ProgrammeSchedulePlanResult` and the
    `ProgrammeScheduleLockedDetails` (`PROGRAMME_PLANS_LOCKED`) 423 payload.

  A programme with no cross-plan edges has a closure of just the target, so this is byte-identical to a
  single-plan recalc; `main` stays releasable.

### Patch Changes

- Updated dependencies [[`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22), [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22), [`7aa0132`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7aa0132662097a928224901833896b07df583f22)]:
  - @repo/types@0.15.0

## 0.16.0

### Minor Changes

- [#94](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/94) [`4e78ff1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4e78ff11f9468ed8511f2e780dc2072abacc7050) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Turn on the remaining eight off-by-default web surfaces (Resources, Duration types, Resource
  levelling, Earned Value, Cost accrual, Activity steps, Resource curves, Inter-project external dates)
  by flipping their `VITE_*` flags from default-off to default-on — after clearing every documented
  pre-flip blocker. The engine/API behind each surface was already live; this exposes it in the UI by
  default.

  Pre-flip remediation (TECH_DEBT [#38](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/38)/[#39](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/39)/[#40](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/40)/[#41](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/41)/[#44](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/44)):

  - **API (`@repo/api`)** — **Pen-gate resource-assignment writes** ([#39](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/39)): assign / edit / unassign now
    call `PlanEditLockService.assertHoldsPen` like the activity write path (a units/rate edit persists the
    owning activity's derived duration, a scheduling mutation), returning **423** to a non-holder when
    `PLAN_EDIT_LOCK_ENFORCED` is on; 423 e2e added. **Money overflow guards** (#40a): every integer
    minor-unit money field (`budgetedExpense`/`actualExpense`/`budgetedCost`/`actualCost`) gains
    `@Max(MONEY_MINOR_UNITS_MAX)` and every `Decimal(18,4)` field
    (`costPerUnit`/`maxUnitsPerHour`/`budgetedUnits`/`unitsPerHour`/`actualUnits`) `@Max(DECIMAL_18_4_MAX)`,
    so an over-range value is a clean **422** rather than a precision-loss / column-overflow 500; boundary
    specs added. **Engine-owned `external_driven`** ([#41](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/41)): a new per-activity boolean column mirroring
    `constraint_violated` (metadata-only migration), written by the recalc batched `unnest` UPDATE and
    aggregated in the read-summary so `externalDrivenCount` is truthful on a plain summary read.
  - **Types (`@repo/types`)** — `ActivitySummary` gains `externalDriven: boolean`; new
    `MONEY_MINOR_UNITS_MAX` / `DECIMAL_18_4_MAX` bounds.
  - **Web (`@repo/web`)** — **Row-actions `Menu`** ([#38](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/38)): the activities table's per-row actions move from
    a spread of ghost buttons to a single overflow `⋯` trigger opening the APG `Menu`
    (Logic/Progress/Resources/Steps/Edit/Delete, role-gated) — meeting the "dense row actions use a Menu,
    never hover-only" standard. **External badge** ([#41](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/41)): an "External" row badge in the Name cell mirrors
    the "Conflict" badge, driven by the engine's per-activity `externalDriven`. **Context gating** ([#44](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/44)):
    the Steps row action is coupled to Earned Value (its only consumer), and the resource loading-curve
    picker is hidden for zero-span milestones. Then all eight `flagDefaultOff` flags become `flagDefaultOn`.

  Parity: `compute.ts` and `level.ts` are untouched; `external_driven` is engine-owned output written on
  every recalc (false when not external-driven), so absent-data byte-parity holds and existing engine / EV
  goldens do not move. Not addressed here (documented follow-ups): #40b Contributor cost-progress wiring,
  [#42](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/42) shared `SelectField`, [#43](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/43) histogram bucket in URL.

### Patch Changes

- Updated dependencies [[`4e78ff1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/4e78ff11f9468ed8511f2e780dc2072abacc7050)]:
  - @repo/types@0.14.0

## 0.15.0

### Minor Changes

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Cost accrual (M7 rung 5, ADR-0044 F1 / ADR-0035 §32). Each activity gains a settable `accrualType`
  (`START` / `UNIFORM` (default) / `END`) that governs **when** its cost lump-sum is recognised in the
  Earned-Value read's Planned-Value time-phasing — `START` at the activity start, `END` at its finish,
  `UNIFORM` linearly — reshaping the cost / cash-flow S-curve. It **never changes a CPM date**, feeds the
  scheduler nothing, and is a pure read-model extension of `earned-value.ts`: `UNIFORM` (or absent) is
  byte-identical to the pre-ADR-0044 phasing (the parity gate), so the existing Earned-Value goldens stay
  green. The engine (`compute.ts`) and the levelling pass (`level.ts`) are untouched.

  - **API (`@repo/api`)** — the create/update activity DTOs, the activity response DTO, and the EV read
    path (`schedule.service.getEarnedValue` + `loadEarnedValueActivities`) all carry `accrualType`
    (reuses `activity:update`; the EV read stays `cost:read`-gated). `AccrualType` / `ACCRUAL_TYPES`
    round-trip through `@repo/types`.
  - **Types (`@repo/types`)** — `ActivitySummary` gains `accrualType: AccrualType`.
  - **Conformance** — the EV adapter reads the fixture's `expenses.accrual_type` and collapses per-expense
    → one activity value (ADR-0044 §Q4); new first-principles goldens assert the phased PV to the minor
    unit for **E001** (£45,000 crane mobilisation, `START` — full PV at the start), **E002** (£68,000,
    `UNIFORM` — 50% at mid-window) and **E004** (£3,500 retention, `END` — nothing until the finish), plus
    a `UNIFORM`→`START` flip differential. The `accrual_start` / `accrual_uniform` / `accrual_end`
    capability tags flip ✅ (32 ✅ / 1 ⚪); ADR-0035 gains an **Accepted §32**.
  - **Web (`@repo/web`)** — a **Cost accrual** select (Start / Uniform / End) in the activity form's
    "Cost & earned value" fieldset, behind the new **off-by-default** `VITE_COST_ACCRUAL` flag; wired
    through the create/update mutation and seeded from the row so a stored value round-trips when hidden.

  Deferred (later ADR-0044 slices, not in this change): the period-trend cost **S-curve** chart series
  (read-model + web), weighted **activity steps** (F2), and **resource loading curves** (F3).

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`272eb42`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/272eb420313809d0867ef81753ae4c705f631005) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - CPM **duration types** now drive the resource-units triad (M7 rung 4, ADR-0040). An activity carries a
  `durationType` (FIXED_DURATION_AND_UNITS_TIME (default) / FIXED_DURATION_AND_UNITS / FIXED_UNITS /
  FIXED_UNITS_TIME) and a driving resource assignment carries a `unitsPerHour` rate; editing any one of
  {duration, units, units/time} recomputes the correct **other** field via the pure `resolveTriad`
  function so `Units = Duration × Units/Time` stays true — and for FIXED_UNITS / FIXED_UNITS_TIME the
  **duration is derived** from the driving resource's units ÷ rate and fed to the CPM engine unchanged
  (the engine is untouched; the no-rate path is byte-identical). The recompute runs at the write boundary,
  in one optimistic-locked transaction spanning the activity + its driving assignment: an activity duration
  edit recomputes the assignment's units/rate; an assignment units/rate edit (with an `editedField`) can
  recompute the owning activity's duration — each bumping the sibling's `version`, documented per-endpoint.
  Boundary rejects: negative `unitsPerHour` (N19, `@Min(0)` + DB CHECK) and a zero rate on a units-driven
  recompute (N20, 422 `UNITS_PER_HOUR_ZERO`, before any division). Additive DTO fields (`durationType`,
  `unitsPerHour`, `editedField`) + response exposure; new shared types `DurationType` / `EditedField`.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - EV2a: make the EV1 cost & percent-complete-type fields (ADR-0042) settable via the API. Passthrough only
  — no earned-value computation and no new endpoint (that is EV2b). Threads the already-landed schema columns
  through the create/update DTOs and the service/repository write paths so they persist without changing any
  behaviour. Client-settable inputs (all Planner/Org-Admin-gated writes): activities `percentCompleteType`
  (`DURATION` default / `UNITS` / `PHYSICAL`), `physicalPercentComplete` (0–100, N23), `budgetedExpense` /
  `actualExpense`; resources `costPerUnit` (cost rate, N22); assignments `budgetedCost` (null = derive later),
  `actualCost`, `actualUnits`; plan `eacMethod` (`CPI` default) / `currencyCode` (ISO-4217, nullable to clear).

  **Cost reads are Planner/Org-Admin only.** The commercially sensitive money **amounts** (`costPerUnit`,
  `budgetedCost` / `actualCost`, `budgetedExpense` / `actualExpense`) are deliberately NOT returned by the
  general entity GETs or in `@repo/types` summary types — they will be served only by the dedicated
  `cost:read`-gated Earned-Value read endpoint (EV2b), so a Viewer/Contributor can never read cost through a
  schedule read. The non-sensitive fields (`percentCompleteType`, `physicalPercentComplete`, `actualUnits` —
  a quantity like the already-public `budgetedUnits` —, `eacMethod`, `currencyCode`) remain in the summaries.
  Money on the wire is a plain `number` of minor units (`BIGINT` amounts → `Number(x)`, the `Decimal(18,4)`
  cost rate → `x.toNumber()`). Fully additive and behaviour-preserving: unset fields keep today's behaviour
  and nothing touches the CPM engine, recalc, or baseline capture.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - EV2b: wire the **Earned-Value read endpoint** (ADR-0042 §2). A new `cost:read`-gated
  `GET /organizations/:orgSlug/plans/:planId/schedule/earned-value` returns the plan's P6 Earned-Value
  analysis (BAC, PV/BCWS, EV/BCWP, AC/ACWP → SV, CV, SPI, CPI → EAC, ETC, TCPI, VAC) per activity, rolled
  up over the WBS tree, and as a plan total. It is a **pure read**: it consumes the persisted CPM dates
  plus the cost / %-complete inputs and runs the dependency-free `computeEarnedValue` module — no lock, no
  recompute, no engine write, so the recalc parity gate is untouched.

  **RBAC:** `cost:read` is Planner + Org Admin only, so a Viewer/Contributor never reads the commercially
  sensitive money through a schedule read (403); an unknown/cross-org plan is a 404 (anti-IDOR), resolved
  from the caller's own memberships before any load.

  **Baseline cost snapshot (the ADR-0025 amendment):** baseline **capture** now freezes each activity's
  budgeted cost — `Σ assignments (budgetedCost ?? round(budgetedUnits × costPerUnit)) + budgetedExpense`
  — into `baseline_activities.budgeted_cost`, giving the active baseline a committed PV reference. A plan
  with no cost data snapshots an integer `0` (a real "no budget"), so a baseline captured now always
  stores a value; only a pre-EV baseline (SQL NULL) makes the read report `costBaselineMissing` and fall
  back to the live budget for PV. Additive and behaviour-preserving — the CPM engine, recalc, and the
  general reads are unchanged, and cost stays out of every non-`cost:read` response.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Earned Value is now proven against the P6-class conformance fixture (EV3, ADR-0042 / ADR-0035 §29). A
  new fixture→EV adapter (`earned-value-adapter.ts`) grounds `computeEarnedValue` in real fixture cost and
  %-complete data — resource `price_per_unit`, assignment `budgeted_units`/`actual_units`, and `expenses`
  rows for `A4200`/`A7100`/`A8010`/`A6100`/`A3010`/`A10300` plus their two real WBS-summary ancestors
  (`W4000`/`W7000`) — with a first-principles golden (BAC/PV/EV/AC → SPI/CPI/EAC to the minor unit) and
  three differentials proving a flipped option changes the output: the `percentCompleteType` flip on
  `A4200` (the fixture's own physical-vs-duration divergence case), the `eacMethod` flip, and the
  cost-baseline present/absent flip. The `%-complete-type` (`pct_physical`/`pct_units`) and cost/EV
  (`cost_*`) halves of the capability matrix's deferred row flip to ✅ (resource curves, cost
  accrual/period trending, and activity steps stay ⚪, named later rungs). ADR-0035 gains an **Accepted**
  **§29** (percent-complete-type & earned-value semantics) plus **N22–N24**.

  The Earned-Value module and read endpoint also gain the **N24** read-time data-quality signal: a new
  `costWarningCount` on `PlanEarnedValue` / `PlanEarnedValueResult` counts leaf activities that show
  booked actual cost/units while apparently not started — surfaced, never rejected, so spend-without-
  progress (the exact CV signal) is visible rather than silently accepted. Additive field; `0` when no
  activity triggers it.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - **EV4a — conditional per-role cost reads (ADR-0042).** The money **amount** fields are readable again on
  the general entity responses, but ONLY when the caller holds `cost:read` (Planner + Org Admin),
  org-scoped — a Viewer/Contributor still NEVER sees cost. This supersedes the earlier EV2a "remove cost
  from all reads" cut with the security reviewer's preferred conditional-field-inclusion, and unblocks the
  EV4 web edit forms (which must read the current cost to prefill and not clobber it on save).

  Re-exposed (as `number | null` on the wire; `null` = unset OR caller-not-permitted): resource
  `costPerUnit`; assignment `budgetedCost` / `actualCost`; activity `budgetedExpense` / `actualExpense`.
  The gate is threaded via a `canReadCost` boolean the service computes once from the already-resolved
  organisation (`principal.can('cost:read', org.id)` — never `canAnywhere`, to avoid a cross-tenant IDOR)
  and passes to each response DTO's `.from(entity, canReadCost)` mapper. Every read path that returns these
  entities (resource get + list, activity get + list + plan-activities list, assignment list) gates
  consistently and **fails closed** — a non-`cost:read` caller gets `null` for every cost field. The
  `cost:read`-gated Earned-Value endpoint (EV2b) is unchanged. The `%`-complete / units / EAC / currency
  fields are unaffected (they were never gated). No schema, engine, or write-DTO changes.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - External / inter-project dates now persist and flow into the CPM recalc (ADR-0043 / ADR-0035 §30, M1).
  An activity carries two optional calendar-day fields `externalEarlyStart` (an SNET-shaped forward lower
  bound, floored at the data date) and `externalLateFinish` (an FNLT-shaped backward upper bound) — imported
  commitments gating it from another project; either, both, or neither may be set. They are **soft** bounds,
  never mandatory pins: the engine clamps early start UP to / late finish DOWN to them on the existing
  forward/backward passes and flags the activity external-driven, never setting `constraintViolated`. A new
  plan scheduling option `ignoreExternalRelationships` (default `false`, byte-parity) drops every external
  bound so a plan can be viewed on its own logic vs. gated by its neighbours. Boundary reject: an external
  late finish before the external early start when both are set returns **422** `EXTERNAL_FINISH_BEFORE_START`
  (N26), with a nullable-safe DB CHECK backstop. The recalc + `GET …/schedule/summary` roll-up expose an
  `externalDrivenCount` (engine-derived on a recalculation). Additive DTO/response fields on the activity and
  plan resources; new shared type fields on `ActivitySummary`, `PlanSummary`, and `PlanScheduleSummary`. The
  no-external / option-off path is byte-identical.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`21818b7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/21818b7af12c16f481d7547d6f9c1d0464a05a2c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Expose the **multiple-float-paths** analysis over REST (ADR-0035 §19), closing the one deferred piece of
  M6-F6. `GET /organizations/:orgSlug/plans/:planId/schedule/float-paths?target=&maxPaths=` returns the
  ranked contiguous driving chains into a target activity — path 0 the driving chain (relative float 0),
  branch paths in non-decreasing relative-float order, bounded by `maxPaths` (default 10, max 50). It is a
  read-only analysis (`schedule:read`, every member): it recomputes the schedule live through the same
  engine-input builder `recalculate` uses, so it can never drift from a recalculation, and never persists.
  Relative float is returned in working days. 422 if the plan has no start date; 404 if the target activity
  is not active in the plan; 400 if `target` is missing or not a UUID. Adds the shared `PlanFloatPath` /
  `PlanFloatPaths` types. Also a conformance-matrix reconcile: the Start-On/Finish-On both-pass pin, the
  N11 zero-working-hour hang guard, the N16 lag-horizon cap, and the minute-granular baseline (S01) are
  confirmed in-engine and marked supported (their notes had gone stale after the M1 minute rework).

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`a763a54`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a763a5488370935dfaa44b6dc68198f2706270a4) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Resource **levelling** is now proven against the P6-class conformance fixture and its summary counts are
  surfaced on the HTTP schedule-summary (M7 levelling rung, ADR-0041 / ADR-0035 §28). The conformance
  adapter gains an opt-in `honorLevelling` demand-model build (capacity from `max_units_per_hour`, demand
  from every active assignment's `units_per_hour`); scenario **S10** runs as a runnable **leveled-date**
  differential (NL-CRANE600 A6100/A6200 + NL-HYDROPUMP A7700/A7730 serialise; mandatory A10100/A10500 are
  never moved) with the pure early/late/float layer byte-identical to S01 (Q2), plus a first-principles
  levelling golden. The `Resource levelling` capability row + S10 flip ✅ in the capability matrix, and
  ADR-0035 §28 (levelling semantics) + N21 (negative-capacity reject) are Accepted.

  The schedule summary (`PlanScheduleSummary` / `PlanScheduleSummaryDto`, both the recalculate result and
  the read endpoint) now carries `leveledActivityCount`, `levelingWindowExceededCount`,
  `selfOverAllocatedCount` and `leveledProjectFinish` — a read-time aggregate over the plan's engine-owned
  leveled columns, `0` / `null` when the plan does not level (`levelResources` off — the byte-identical
  parity path). Additive fields only; no behaviour change when levelling is off.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`7b29ccb`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7b29ccb64208a29aed92836dc46bc35cb691a05b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - L1 resource-levelling schema fields wired through the API (ADR-0041, the additive DARK slice). Threads
  the already-landed schema columns through `@repo/types`, the DTOs, and the service/repository write paths
  so they round-trip without changing any behaviour. Client-settable inputs: `resources.maxUnitsPerHour`
  (capacity ceiling, null = uncapped, N21 `@Min(0)`), `activities.levelingPriority` (levelling tie-break,
  null = unset), and the plan options `plans.levelResources` / `plans.levelWithinFloatOnly`. Engine-owned
  overlay (response-echo only, never accepted from a write DTO): `activities.leveledStart` /
  `leveledFinish`, `levelingDelayDays` (echoed from stored `levelingDelayMinutes`), `levelingWindowExceeded`,
  and `selfOverAllocated` — all null/false until the L2 levelling pass writes them. Fully additive and
  byte-parity: with levelling off (the default) nothing runs and every plan recalculates unchanged. The L2
  engine pass and L3 conformance follow.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`7952f5e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7952f5e1c60119ff7ffb31f34908e401dfc2731e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - CPM engine now schedules **Level-of-Effort** activities (M5-epic F1–F2, ADR-0035 §21). An LOE is a
  hammock: its dates are derived from the span of its earliest SS-predecessor start to its latest
  FF-successor finish, in a post-pass after the network is computed. An LOE **never drives or bounds a
  neighbour, never appears on the critical path or the project-finish/longest-path sets, and never inherits
  negative float** (its late dates are pinned to its early dates, so total float and free float are a
  non-negative 0). An LOE with no resolvable span — missing an SS predecessor or an FF successor — is
  **produced at a defined fallback and flagged** (N12), never rejected: a new engine-owned
  `activities.loe_no_span` boolean, written by the recalc's batched write and exposed as `loeNoSpan` on the
  activity schedule response and the `ActivitySummary` shared type, with a plan-level `loeNoSpanCount` on
  the schedule summary. With no `LEVEL_OF_EFFORT` activity present the new pass is a no-op and the
  golden/parity path is byte-identical; existing rows read `false` until the plan is recalculated.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`816d0a0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/816d0a09f262a1076f1a0aa1cd38b9590d2eec9b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - M7.1 resource-model schema foundation (ADR-0039, the resource dimension of the CPM engine). Adds an
  org-scoped `resources` library (a sibling of the calendar library: name, optional code, a
  `kind` enum LABOUR/EQUIPMENT/MATERIAL, an optional own `calendarId`) and a `resource_assignments`
  join (activity ↔ resource with `budgetedUnits` + an `isDriving` flag), plus a new `RESOURCE_DEPENDENT`
  `ActivityType` member and an engine-owned `resource_driver_missing` flag on `activities` (its writer is
  the M7.2 engine rung). DB invariants: partial-uniques enforce ≤1 driving assignment per activity and no
  duplicate active `(activity, resource)`; a CHECK backs the N14 non-negative-units reject. Fully additive
  and byte-parity — with no resource present, every existing plan recalculates unchanged. `@repo/types`
  mirrors the new `ActivityType` member. Schema + migration only; the resources module, assignment API,
  and §23 scheduling follow.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`62d7a97`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/62d7a974d752249fefa31ee7fea7e45e92a3e179) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - M7.1 resources module + resource-assignment API (ADR-0039, the resource dimension of the CPM engine).
  Adds an org-scoped resource library and the activity↔resource assignment join, mirroring the calendars
  module (soft-delete, cursor pagination, optimistic locking, deny-by-default RBAC + org scoping).

  New endpoints (all org-scoped): `POST/GET /organizations/:orgSlug/resources`,
  `GET/PATCH/DELETE /organizations/:orgSlug/resources/:resourceId`,
  `POST/GET /organizations/:orgSlug/activities/:activityId/assignments`, and
  `PATCH/DELETE /organizations/:orgSlug/assignments/:id`. New permissions: `resource:read` (every member)
  and `resource:create/update/delete/assign` (Planner + Org Admin only).

  Service-enforced invariants (ADR-0039): same-org for a resource's calendar and an assignment's
  activity/resource (the FK only scopes to the target table); `budgetedUnits` rejects negatives (N14);
  a resource in use by an active assignment can't be deleted (`RESOURCE_IN_USE`), and the existing
  `CALENDAR_IN_USE` guard now also counts resources; at most one driving assignment per activity — setting
  a driver is an in-transaction move; a `MATERIAL` resource may never drive. Adds the shared
  `ResourceKind` / `ResourceSummary` / `ResourceAssignmentSummary` types + a `RESOURCE_ERROR` map. The
  driving-resource-calendar scheduling (§23) and the `resource_driver_missing` writer follow in M7.2.

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Resource loading curves (M7 rung 5, ADR-0044 F3 / ADR-0035 §31) — **the final capability-matrix slice**.
  Each resource assignment gains a settable `curveType` (`UNIFORM` (default) / `BELL` / `FRONT_LOADED` /
  `BACK_LOADED` / `DOUBLE_PEAK`) — a named P6 loading curve — plus a new pure read-model
  (`resource-histogram.ts`) that distributes each assignment's `budgetedUnits` across its effective span
  (`start + assignment-lag → finish`, on the activity's own calendar, ADR-0037) per the named 21-point
  profile and aggregates a **units-over-time histogram per resource**, **conserving units** exactly
  (`Σ buckets === Σ budgetedUnits`). It moves **no CPM date**, owns **no engine column**, and does **NOT**
  feed the levelling pass this rung (Q2). `UNIFORM`/absent is a **flat** load — byte-identical to a
  flat-rate distribution — so the parity gate is trivial. `compute.ts` and `level.ts` are untouched.

  - **API (`@repo/api`)** — the create/update assignment DTOs, the assignment response DTO, and the
    assignment repository/service all carry `curveType` (reuses the existing `resource:assign` permission;
    a plain enum, not cost-gated). New `GET …/schedule/resource-histogram` endpoint (`schedule:read` — the
    units histogram is **schedule data, not cost**, Q5) with a `granularity` param (`DAY`/`WEEK`/`MONTH`)
    and offset paging over the per-resource series; the `meta` carries the shared bucket axis, series total,
    and `curveNormalisedCount` (N29). The new pure `computeResourceHistogram` read-model is a dependency-free
    sibling of `float-paths.ts` / `earned-value.ts`.
  - **Types (`@repo/types`)** — `ResourceCurveType` / `RESOURCE_CURVE_TYPES`, the histogram response types
    (`ResourceHistogram*`, `HistogramGranularity`), and `curveType` on `ResourceAssignmentSummary`.
  - **Conformance** — a new `resource-histogram-adapter.ts` reads the fixture's `resource_curves` +
    `assignments.curve`; the built-in profile constants are asserted **byte-equal to the fixture's
    profiles** (self-baselined, no external oracle, ADR-0034). Goldens prove **AS0026** (FRONT_LOADED,
    2400 u), **AS0042** (BACK_LOADED, 640 u), **AS0015** (BELL, 1200 u) and **AS0043** (DOUBLE_PEAK, 560 u)
    distribute to the exact profile shape and sum to `budgetedUnits`, plus a UNIFORM-vs-FRONT_LOADED
    differential (`resultsDiffer`), the assignment-lag case (**AS0027**), and **N29** (a profile not summing
    to 100 ⇒ normalise to the budget, units conserved, counted). The `res_curve_bell` /
    `res_curve_front_loaded` / `res_curve_back_loaded` / `res_curve_double_peak` capability tags flip ✅ —
    **closing the matrix (34 ✅ / 0 ⚪)**; ADR-0035 gains an **Accepted §31** + N29.
  - **Web (`@repo/web`)** — a **loading-curve picker** (Uniform / Bell / Front-loaded / Back-loaded /
    Double-peak) on the resource-assignment dialog and a **Resource histogram** read view (a bar chart with
    a keyboard-navigable data-table equivalent for WCAG 2.2 AA), behind the new **off-by-default**
    `VITE_RESOURCE_CURVES` flag; the picker round-trips through the assignment create/update mutation.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`afd4690`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/afd4690ed6832ff43b4e551e530346bbaaaaec68) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - CPM engine now schedules **resource-dependent** activities on their driving resource's calendar (M7.2,
  ADR-0035 §23 / ADR-0039). When a `RESOURCE_DEPENDENT` activity has a driving resource assignment, the
  schedule service resolves the activity's calendar port to that **resource's** calendar before the pass
  runs (fallback chain: driving-resource calendar → the activity's own calendar → the plan default); the
  engine then treats the activity exactly like a `TASK` for logic, so its duration advances and its float
  is measured on the resource's calendar. A `RESOURCE_DEPENDENT` activity with **no** driving assignment is
  **produced at the fallback calendar and flagged** (§23), never dropped: a new engine-owned
  `activities.resource_driver_missing` boolean, written by the recalc's batched write and exposed as
  `resourceDriverMissing` on the activity schedule response and the `ActivitySummary` shared type, with a
  plan-level `resourceDriverMissingCount` on the schedule summary. With no `RESOURCE_DEPENDENT` activity
  present the resolution is skipped entirely and the golden/parity path is byte-identical; existing rows
  read `false` until the plan is recalculated.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`7074b77`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7074b7703ff1b9bf784676a87c5a692a49741bc6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - WBS activity hierarchy foundation (M5-epic F5, ADR-0038 / ADR-0035 §24). Activities gain an adjacency-list
  `parentId` (a nullable self-reference) and a new `WBS_SUMMARY` activity type, the groundwork for
  WBS-summary rollup. The create/update API accepts `parentId` and the response echoes it; the service
  validates it is an **active `WBS_SUMMARY` in the same plan** (a foreign/cross-plan/deleted id reads as 404) and that re-parenting introduces **no cycle** in the WBS tree. A **WBS summary carries no logic**:
  the dependency-create path rejects a link whose endpoint is a summary (422). Governed by the new ADR-0038
  (adjacency-list over a materialised path; parent tree acyclic + same-plan, orthogonal to the dependency
  DAG). Schema-only + validation — the rollup engine (F6) and flagged web surface (F8) follow; every
  existing activity reads `parentId = null`, so the path is behaviour-preserving.

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`f62a361`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f62a361a998822e07fdcda1d9b061d230a43f969) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - CPM engine now rolls up **WBS-summary** activity dates from their branch (M5-epic F6–F7, ADR-0035 §24).
  A `WBS_SUMMARY` carries no logic (it has no dependencies); in a post-pass after the network is computed —
  running **after** the Level-of-Effort derivation and **deepest-first** so nested summaries resolve
  child-before-parent — each summary's dates are derived from its **direct children** in the `parentId`
  tree: earliest child start to latest child finish. A summary **never drives a successor, never appears on
  the critical path or the longest-path set, and never defines the project finish**; its late dates are
  pinned to the rolled-up early dates, so total float and free float are a by-convention 0. An **empty**
  summary (no children) collapses to the data date. The engine's `EngineActivity` gains a `parentId` input
  (the WBS containment tree, orthogonal to the dependency graph). With no `WBS_SUMMARY` activity present the
  new pass is a no-op and the golden/parity path is byte-identical. The engine-conformance harness now
  schedules the fixture's three summaries (W4000/W5000/W7000), building the `parentId` tree from the
  fixture's dotted `wbs` codes; supported activities rise from 124 to 127 (relationship counts unchanged —
  summaries carry no logic).

- [#93](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/93) [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Weighted activity steps (M7 rung 5, ADR-0044 F2 / ADR-0035 §33). An activity gains a **weighted progress
  step checklist** (`activity_steps` child table — `seq` / `name` / `weight` / `percentComplete`) whose
  weight-weighted mean `Σ(w·p)/Σw` becomes the activity's **PHYSICAL** %-complete and **wins** over the
  manual `physicalPercentComplete` when steps are present. Steps feed the ADR-0042 `PHYSICAL` Earned-Value
  measure only — they **never change a CPM date**; with no steps the manual field stands exactly (the
  byte-identical parity path, so the existing EV goldens stay green). The engine (`compute.ts`) and the
  levelling pass (`level.ts`) are untouched; the pure resolver already in `earned-value.ts`
  (`rollupPhysicalPercent`) is unchanged — this change only adds layers around it.

  - **API (`@repo/api`)** — a steps sub-resource following the reference-template layering
    (controller → service → repository, deny-by-default, org-scoped): `GET …/activities/:activityId/steps`
    (list active, seq-ordered) and `PUT …/activities/:activityId/steps` (`{ version, steps: [...] }`
    bulk-replace, Q3) — retained rows updated in place, new ones appended, removed ones soft-deleted, the
    server assigns `seq`, and the parent **activity's** `version` is optimistic-locked (stale ⇒ 409). Reuses
    `activity:update` (a step is activity-write) — no new permission. **N28** (a step `percentComplete`
    outside 0–100 ⇒ 422 `STEP_PERCENT_OUT_OF_RANGE`) and a negative `weight` are DTO-boundary rejects,
    backstopped by DB CHECKs. The EV read (`schedule.service.getEarnedValue` + `loadEarnedValueActivities`)
    loads each activity's active steps into the `PHYSICAL` rollup and reports a plan-level
    **`stepWeightZeroCount`** (N27 — all-zero-weight ⇒ manual fallback, never a divide-by-zero), mirroring
    `costWarningCount`. The soft-delete cascade is wired into `HierarchyLifecycleService` (steps sweep and
    restore with their activity under the same `delete_batch_id`, both directions).
  - **Types (`@repo/types`)** — new `ActivityStep`, `ActivityStepInput`, `ReplaceActivityStepsRequest`;
    `PlanEarnedValue` gains `stepWeightZeroCount`.
  - **Conformance** — the EV adapter reads the fixture's `steps` and attaches them to A4200 / A7100; new
    goldens assert the weighted-mean rollup **A4200 → 35.0005%** (the fixture's own
    `prog_rd_vs_pct_divergence` — steps-physical ≠ its 40% duration-%) and **A7100 → 0%**, a
    steps-present-vs-manual differential (`resultsDiffer`), and the N27 fallback + count. **N28** is
    DTO-tested. The `code_steps` capability tag flips ✅ (33 ✅ / 1 ⚪ — only resource curves remain);
    ADR-0035 gains an **Accepted §33** + N27/N28.
  - **Web (`@repo/web`)** — an `ActivityStepsEditor` (editable name / weight / %-complete rows with
    add/remove/reorder) opened from the activities table row menu behind the new **off-by-default**
    `VITE_ACTIVITY_STEPS` flag, showing the rolled-up physical % and a "steps override the manual %" note,
    wired to the bulk-PUT mutation (TanStack Query).

  Deferred (the last ADR-0044 slice, not in this change): **resource loading curves** (F3), the one
  remaining ⚪ capability row.

### Patch Changes

- [#91](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/91) [`239aa77`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/239aa77b8dd89fafe9ec07b73e1c0db69f224b5b) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - WBS-summary soft-delete now cascades its `parentId` subtree (M5-epic F7.5, ADR-0038 / TECH_DEBT [#36](https://github.com/HuttonHomeHub/SchedulePoint_1/issues/36)).
  Soft-deleting an activity resolves its active WBS subtree breadth-first — a leaf is just itself; a
  `WBS_SUMMARY` sweeps every descendant it heads — and stamps the whole subtree plus every incident
  dependency link with one `deleteBatchId`, so restoring the summary reactivates the branch together and
  a descendant deleted in an earlier batch is not resurrected. The restore guard is hardened
  symmetrically: an activity reactivates only while **both** its plan and (if grouped) its WBS-summary
  parent are active, so a separately-deleted child cannot come back under a still-deleted summary
  (`409 PARENT_DELETED`). Upholds ADR-0038's "no active row under a deleted ancestor" invariant on the
  `parent_id` axis, closing the gap before summaries become planner-creatable (F8). Service-only; a
  plan with no summaries is unaffected (every leaf resolves to itself).
- Updated dependencies [[`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`272eb42`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/272eb420313809d0867ef81753ae4c705f631005), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`21818b7`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/21818b7af12c16f481d7547d6f9c1d0464a05a2c), [`a763a54`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a763a5488370935dfaa44b6dc68198f2706270a4), [`7b29ccb`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7b29ccb64208a29aed92836dc46bc35cb691a05b), [`7952f5e`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7952f5e1c60119ff7ffb31f34908e401dfc2731e), [`816d0a0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/816d0a09f262a1076f1a0aa1cd38b9590d2eec9b), [`62d7a97`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/62d7a974d752249fefa31ee7fea7e45e92a3e179), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1), [`afd4690`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/afd4690ed6832ff43b4e551e530346bbaaaaec68), [`7074b77`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7074b7703ff1b9bf784676a87c5a692a49741bc6), [`481d063`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/481d063a2c65722901dc8f66d6d08d710a1f88a1)]:
  - @repo/types@0.13.0

## 0.14.0

### Minor Changes

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - CPM engine now computes **free float** (M6-F1, ADR-0035 §17–§20): how far each activity can slip without
  delaying the early start of any successor. It is measured on the activity's own working calendar
  (ADR-0037 §4), computed alongside total float, persisted to the new engine-owned `activities.free_float`
  column by the recalc's batched write, and exposed as `freeFloat` (whole working days) on the activity
  schedule response and the `ActivitySummary` shared type. An open end (no successors) carries its total
  float; free float is always ≤ total float. Existing rows read `null` until the plan is recalculated, and
  the golden/parity path is byte-identical.

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Selectable critical-path definition (M6-F2, ADR-0035 §17–§20). Plans gain two options:
  `criticalPathDefinition` (`TOTAL_FLOAT`, the P6 default, or `LONGEST_PATH`) and `criticalFloatThreshold`
  (whole working days, default 0). Under `LONGEST_PATH` the engine flags the contiguous chain of driving
  ties running back from the latest-finishing activities, so an open-ended, hugely-negative-float activity
  is no longer critical though it is under `TOTAL_FLOAT ≤ 0`. The threshold widens the total-float critical
  band. Both are echoed on the plan response and accepted on plan update; defaults are behaviour-preserving
  (the golden path and existing critical sets are unchanged). Conformance scenario **S07** now runs as a
  criticality-only differential.

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Make-open-ends-critical option (M6-F4, ADR-0035 §20). A new plan flag `makeOpenEndsCritical` (default
  off) flags every open-ended activity — one with no predecessors or no successors — as critical, OR-ed
  with the active critical definition so it only ever adds open ends, never a mid-chain member. It is
  threaded through recalculation, echoed on the plan response, and accepted on plan update. Default off
  is behaviour-preserving (existing critical sets unchanged). Conformance scenario **S08** now runs as a
  criticality-only differential.

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Selectable total-float measure (M6-F3, ADR-0035 §18). A new plan option `totalFloatMode`
  (`FINISH` — the P6 default — `START`, or `SMALLEST`) chooses how `totalFloat` is measured: late−early
  finish, late−early start, or the lesser. It is computed on the activity's own working calendar,
  threaded through recalculation, echoed on the plan response, and accepted on plan update; the default
  `FINISH` is behaviour-preserving (existing float is byte-identical).

  Documented semantic: because float is measured on the activity's own calendar for both sides
  (ADR-0037 §4), the three modes coincide for unprogressed activities and diverge only for progressed
  ones — so the conformance fixture's mixed-calendar S13 divergence is deliberately not reproduced (a
  P6 multi-calendar-measurement artefact; see the capability matrix and ADR-0035 §18).

### Patch Changes

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - ALAP zero-free-float refinement (M6-F5, ADR-0035 §11). An activity flagged As-Late-As-Possible is now
  placed as late as its successors allow, so its **`freeFloat` is 0** — the machine-readable signal of that
  placement — while its pure `earlyStart`/`lateStart`/`totalFloat` stay untouched (display-only, per §11).
  An open end with no successors falls back to its late dates. Completes the M4 ALAP flag with the
  free-float pass, flipping the `con_alap` and `float_zero_free` capability rows to supported.

- [#89](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/89) [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Multiple float-path analysis (M6-F6, ADR-0035 §19). A new pure, read-only engine function
  `computeFloatPaths(activities, edges, options, target, maxPaths)` returns the ranked **contiguous
  driving chains** into a target activity — path 0 the driving chain (relative float 0), later paths
  entered at increasing total float — bounded by `maxPaths` and a per-chain depth guard. Every activity
  belongs to exactly one path (a partition, not a total-float sort). Conformance scenario **S11** now
  runs as a path-shape assertion into the fixture target A12500. Engine-only; the read endpoint is
  deferred (see the plan and `docs/DECISIONS.md`).
- Updated dependencies [[`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a), [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a), [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a), [`a283c0c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a283c0c2064e48b531e35cc911be018696275d3a)]:
  - @repo/types@0.12.0

## 0.13.0

### Minor Changes

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add **Expected Finish** scheduling (M4-F5, ADR-0035 §9). A new per-activity `expectedFinish` target
  date plus a plan-level `useExpectedFinishDates` option: when the option is on, the CPM forward pass
  **recomputes** an in-progress activity's remaining work so its early finish lands on its expected
  finish (the day's working-end boundary), floored at the rescheduled start — a past target collapses the
  remaining to zero. When the option is off, or for a not-started/complete activity, the target is
  ignored and the schedule is byte-identical to the pure-progress path.

  `expectedFinish` is client-settable on the activity create/update DTOs and exposed on the activity
  response + shared `ActivitySummary`; `useExpectedFinishDates` is set via `UpdatePlanDto` and exposed on
  the plan response + shared `Plan` type, threaded through the recalculate contract like the progress
  recalc mode. The recalc log carries an `expectedFinishAppliedCount`. Two additive columns (a nullable
  activity date and a defaulted plan boolean) — no data migration; the golden suite is unchanged. The
  conformance golden (A6200) and the S12 on/off differential land with the F6 conformance slice.

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Mandatory constraints now **produce-and-flag** instead of being silently parked (M4-F2, ADR-0035 §7).
  `MANDATORY_START`/`MANDATORY_FINISH` still pin their date with the same MSO/MFO arithmetic, but when a
  pin drives an activity earlier than its logic allows the engine now **produces the (impossible)
  schedule as pinned and flags it** — a new engine-owned `constraintViolated` boolean on each activity —
  surfacing the broken relationship as negative float on the predecessor, and never repairing it. A pin
  the network can satisfy is not flagged.

  The schedule summary's dishonest `parkedConstraintCount` is **replaced** by two honest counts:
  `constraintViolationCount` (mandatory pins that broke logic) and `constraintWarningCount` (the N15 case
  — a Start-No-Earlier-Than dated before the data date, honoured but unable to pull work back). The
  recalc response, read summary, and structured recalc log all carry the new counts; the summary strip
  shows "Constraint conflicts" / "Constraint warnings" figures with accessible explanations in place of
  the old "Parked constraints" figure. Plans with no mandatory constraints are byte-identical (the
  golden suite is unchanged) and report both counts as zero.

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Activities can now be flagged **Schedule As-Late-As-Possible** (M4-F4, ADR-0035 §11). The new
  `scheduleAsLateAsPossible` boolean is a **display-only** placement preference: a flagged activity is
  rendered at its late-based position (its already-computed late dates), while the pure
  `early*`/`late*`/`totalFloat` schedule stays a pure function of the network — it is never a date
  constraint. The zero-**free**-float refinement (place only as late as successors allow) lands in M6;
  until then the late-based position is the render target.

  The flag is client-settable via the create/update DTOs, exposed read-only on the activity response and
  the shared `ActivitySummary`, threaded into the engine seam, and read on the recalc load. Additive,
  defaulted column — no data migration; the golden suite is unchanged (a new A9400-style golden pins the
  non-interference contract). The on-canvas editor for the flag is a later slice.

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Activities can now carry a **secondary schedule constraint** (M4-F3, ADR-0035 §10). The primary
  constraint drives the forward pass (early dates) as before; the new
  `secondaryConstraintType`/`secondaryConstraintDate` pair drives the backward pass (late dates) — the
  canonical pairing is a forward primary + a backward secondary (e.g. an SNET that moves the early start
  plus an FNLT that tightens the late finish). A secondary of a forward-only kind (SNET/FNET) is a
  documented no-op on the backward clamp, and an activity with no secondary is scheduled byte-identically
  (the golden suite is unchanged).

  The pair is client-settable via the create/update DTOs with the same both-or-neither pairing rule as
  the primary (mirrored by a DB CHECK constraint), exposed read-only on the activity response and the
  shared `ActivitySummary`, and read on the recalc load. Additive, nullable columns — no data migration.

- [#84](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/84) [`3111809`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3111809cb46eb8c51848493ff6837dad6f717fbd) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Plan-level progress recalc mode (M2, ADR-0035 §1). Plans now carry a
  `progressRecalcMode` — `RETAINED_LOGIC` (default), `PROGRESS_OVERRIDE`, or
  `ACTUAL_DATES` — exposed on the plan response and settable via `PATCH` (like
  `schedulingMode`), and threaded into the CPM recalculation. It governs how an
  in-progress activity's remaining work treats predecessor logic when progress is
  out of sequence. Behaviour-preserving by default; an unprogressed plan is
  unaffected.

- [#84](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/84) [`3111809`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3111809cb46eb8c51848493ff6837dad6f717fbd) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Progress write boundary hardening (M2, ADR-0035 §6). The progress endpoint now
  accepts `remainingDurationDays` (converted to stored minutes; null derives it
  from percent complete) and validates actuals against the plan's data date:

  - **N07** — an actual start/finish after the data date is rejected
    (`ACTUAL_AFTER_DATA_DATE`).
  - **N08** — a complete activity with no actual finish has its finish repaired to
    the data date (logged warning).
  - **N18** — remaining > 0 on a complete activity is repaired to 0 (logged warning).

  N06 (finish before/without start) is unchanged. Actuals never move.

- [#84](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/84) [`3111809`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3111809cb46eb8c51848493ff6837dad6f717fbd) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Progress ingestion web controls (M2, ADR-0035), behind `VITE_PROGRESS_INGESTION`
  (off by default). When enabled:

  - The progress editor gains a **remaining duration** input (blank derives it from
    percent complete) plus **suspend / resume** dates for a paused activity — with
    client-side validation mirroring the API (resume ≥ suspend).
  - Plan settings gain a **recalc mode** picker — Retained Logic / Progress Override
    / Actual Dates — persisted with a targeted PATCH and applied on the next
    recalculation.

  The activity read model now exposes `remainingDurationDays`, `suspendDate`, and
  `resumeDate` (`@repo/types` + the activity response DTO), so the editor seeds and
  round-trips a stored value even with the inputs hidden. The engine, the settable
  API fields, and the plan recalc-mode column were already live; this slice only
  adds the flag-gated authoring UI.

- [#85](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/85) [`399afc8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/399afc8893dd2f50441a0a922edf3571961beab8) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Surface progress-repair warnings and clarify the progress editor (M2 follow-up,
  ADR-0035 §6).

  - The progress endpoint (`PATCH …/activities/:id/progress`) now returns
    `meta.warnings` (a `ProgressWarning[]`) when it repairs a complete activity —
    `COMPLETE_WITHOUT_FINISH` (finish set to the data date) or
    `REMAINING_ON_COMPLETE` (remaining forced to zero). The write still succeeds and
    `data` reflects the corrected value; an ordinary report omits `meta`. Adds a
    reusable single-resource `ResourceEnvelope` for `{ data, meta }` responses.
  - The web progress editor announces those repairs on save, and a note makes clear
    the remaining/suspend/resume fields reschedule the remaining work rather than
    change the derived status.

- [#82](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/82) [`f382196`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f382196bc0d38fceec1938e8a30f5504389708ec) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Per-activity working-time calendars (M5, ADR-0037). Each activity can now carry its own
  `calendarId` (create/update/response API + shared `ActivitySummary`) — `null` inherits the plan
  default. The CPM engine moved to an **absolute working-instant** axis so each activity's duration,
  float, and dates are measured on **its own** calendar: a 24/7 commissioning activity inside a 5-day
  plan works across weekends, and a relationship's `PREDECESSOR`/`SUCCESSOR` lag now resolves to the
  endpoint activity's calendar (completing M3's forward-wiring). A plan where every activity inherits
  the plan calendar recalculates **byte-identically** (the golden suite is the parity gate). The
  activity calendar is validated in-org under the calendar advisory lock (like the plan picker), and
  the recalculation resolves each distinct calendar once (O(distinct calendars), not O(activities)).

### Patch Changes

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Conformance harness M4 flip (M4-F6). The differential adapter now **feeds** the fixture's advanced
  constraints instead of dropping them: the secondary constraint (§10), expected finish (§9) and
  as-late-as-possible (mapped to the placement flag, §11) are carried, and the mandatory pins pass
  through as produce-and-flag constraints (§7). Scenario **S12 (Expected Finish)** is now a runnable
  differential — it runs the S02 progressed network with the option on, so `resultsDiffer(S12, S02)`
  proves the fixture's A6200 lands on its expected finish. New negative-case assertions cover **N10**
  (an impossible mandatory pair is produced and flagged, never repaired) and **N15** (a constraint
  before the project start warns without pulling work back). The capability matrix flips the five M4
  rows (mandatory / expected-finish / secondary ✅, ALAP 🟡 with the M6 free-float note, zero-duration
  task ✅) plus S12, N01/N03, N10 and N15.

  Also refines Expected Finish (§9) to apply to **any incomplete activity** — an in-progress one's
  remaining and a not-started one's full duration — matching the ADR's A6200 (not-started) example; the
  backward pass uses the resized span so late dates stay consistent. Byte-parity of the golden suite is
  preserved (a new first-principles A6200 golden pins the resize).

- [#86](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/86) [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Engine: distinguish a zero-duration `TASK` from a milestone by **type**
  (`isMilestone`), not `duration === 0` (M4-F1, ADR-0035 §22). A zero-duration task
  keeps a real start + finish and is scheduled as a task; the project-finish
  tie-break's milestone privilege now keys off the milestone type. The change is
  date-neutral in the current model (the golden suite stays byte-identical) and
  expresses §22's intent in code.
- Updated dependencies [[`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb), [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb), [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb), [`a4ff745`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a4ff745def49f3ff70b463cd48884c16ad72bedb), [`3111809`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3111809cb46eb8c51848493ff6837dad6f717fbd), [`3111809`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/3111809cb46eb8c51848493ff6837dad6f717fbd), [`399afc8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/399afc8893dd2f50441a0a922edf3571961beab8), [`f382196`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/f382196bc0d38fceec1938e8a30f5504389708ec)]:
  - @repo/types@0.11.0

## 0.12.0

### Minor Changes

- [#80](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/80) [`1cdc8b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1cdc8b1d5ef80ddf6caa94fe90fff6b4c307893e) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Per-relationship lag calendars (M3, ADR-0036 §6). Dependencies gain a `lagCalendar`
  field (`PREDECESSOR` / `SUCCESSOR` / `TWENTY_FOUR_HOUR` / `PROJECT_DEFAULT`, default
  `PROJECT_DEFAULT`) exposed on the create/update/response API, with a lag-calendar selector
  on the dependency editor (and a lag-calendar label in the Logic panel's link lists). The CPM
  engine now measures each edge's lag on that calendar: `TWENTY_FOUR_HOUR` schedules the lag as
  **elapsed** time (e.g. concrete cure's `168h` = 7 elapsed days, not 7 working days), while the
  other three coincide with the plan calendar today (Predecessor/Successor become distinct once
  per-activity calendars land in M5). The default path is unchanged — a plan with no 24-Hour
  lag recalculates byte-identically.

### Patch Changes

- Updated dependencies [[`1cdc8b1`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/1cdc8b1d5ef80ddf6caa94fe90fff6b4c307893e)]:
  - @repo/types@0.10.0

## 0.11.0

### Minor Changes

- [#65](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/65) [`5e4e1a8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5e4e1a88b56e6e561102d80129a711ecdcaeec8c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: scheduling modes — mandatory project start + Visual planning (ADR-0033)

  Delivers ADR-0033's scheduling model. The **mandatory project start (M1)** is a live product
  change; the **Visual-planning surface (M2–M4)** ships behind the default-off `VITE_SCHEDULING_MODES`
  flag until enablement.

  **M1 — Mandatory project start (live):**

  - A plan can no longer exist without a start date. A backfill+NOT-NULL migration sets
    `plans.planned_start` for existing plans (CQ-6 chain: earliest active constraint date → actual
    start → creation day) and makes the column NOT NULL. `CreatePlanDto.plannedStart` is required (422
    without); `UpdatePlanDto` rejects an explicit `null` (the data date can be moved, never cleared).
    The web plan form requires it, and the ADR-0032 "first draw anchors to today" hack is gone.

  **M2–M4 — Visual planning (behind `VITE_SCHEDULING_MODES`):**

  - A plan-level `schedulingMode` (**Early** = computed-earliest CPM, **Visual** = hand-placed) with a
    toolbar mode selector, and a Planner-owned `Activity.visualStart` placement input fed through the
    engine's second, forward-only effective-Visual pass (placements pin the bar and push unplaced
    successors; the pure-network pass still owns early/late/float).
  - A Visual-mode canvas drag hand-places `visualStart` (no implicit SNET constraint); Early mode keeps
    the SNET path. Engine-owned conflict flags surface as an on-canvas warning triangle (shape, not
    colour-only) with a spoken read-out — placements are flagged, never auto-moved.
  - Navigation/data split: a "Go to date" view jump distinct from the persisted "Project start" anchor.
  - A read-only **Late-start overlay** renders bars from the late dates for float analysis (editing
    suppressed while on).

  Flag-off, the TSLD renders exactly as before.

### Patch Changes

- [#64](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/64) [`c073c75`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/c073c750d7c329286bd3106cb3f5e6dc3501ceb0) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - feat: scheduling-modes M0 dark foundations (ADR-0033)

  Additive, behind-the-flag foundations for the scheduling-modes feature — **no user-visible change**
  (nothing sets `visual_start` yet and no UI reads the flag; existing plans recalc identically):

  - **Schema (additive, reversible):** a `SchedulingMode` enum + `Plan.schedulingMode` (default `EARLY`),
    the Planner-owned `Activity.visualStart` placement input, and four engine-owned outputs
    (`visualEffectiveStart/Finish`, `visualConflict`, `visualDriftDays`) modelled like the CPM columns.
  - **Engine:** a second, forward-only _effective-Visual_ CPM pass — honours each `visualStart` exactly,
    pushes successors from the feasible finish, and emits the conflict/drift outputs. The pure
    forward/backward pass is untouched, so `early*`/`late*`/float stay a pure function of the network
    (proven by a golden-parity test).
  - **Recalc wiring:** `visual_start` feeds the engine and the four outputs are persisted by the same
    batched `unnest` UPDATE — still out of the optimistic-lock `version`/`updated_at` path.
  - **Flag:** `SCHEDULING_MODES_ENABLED` (`VITE_SCHEDULING_MODES`, default-off), gated on the canvas host.

  The mandatory-`plannedStart` migration and the UI (mode selector, Visual drag, Late overlay, Go-to-date)
  land in later milestones.

- Updated dependencies [[`5e4e1a8`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5e4e1a88b56e6e561102d80129a711ecdcaeec8c)]:
  - @repo/types@0.9.0

## 0.10.1

### Patch Changes

- Updated dependencies [[`32e843f`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/32e843f4136460aa403c26ef45ac4496c82d1f6b)]:
  - @repo/types@0.8.0

## 0.10.0

### Minor Changes

- [#35](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/35) [`76b9041`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/76b9041c995eab9ee711082baf74dbd06cdb6263) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the server core of the single-editor **plan edit-lock** (ADR-0028) — the last precondition to
  enabling the built TSLD editing surface. A new `PlanLock` lease (heartbeat + TTL with explicit
  release; presence = held, absence = free) backs an `edit-lock` sub-resource under a plan:
  GET status, POST acquire (with `takeover`), POST heartbeat, POST request, POST handoff, and DELETE
  release. Lock-precondition failures return a new **423 Locked** (`code: "LOCKED"`), distinct from the
  409 optimistic conflict, with a machine-readable `reason`
  (`PLAN_EDIT_LOCK_REQUIRED | PLAN_EDIT_LOCK_HELD | PLAN_EDIT_LOCK_LOST`). The holder grain is the
  **user** (re-entrant across tabs), and any Planner can **request control** of a live lock and take
  over after a grace window — or immediately if the holder has gone inactive — while an Org Admin can
  override immediately; acquire/request/hand-off/take-over serialise under the existing plan advisory
  lock. New permissions `plan:acquire_lock` / `plan:request_control` (Planner + Org Admin) and
  `plan:override_lock` (Org Admin). `@repo/types` gains the `PlanEditLockStatus` / `PlanEditLockActor`
  contracts and the `PLAN_EDIT_LOCK_*` reason union. No UI yet and no endpoint is pen-gated in this
  slice — inert until the front end and the write-gate land; `main` stays releasable.

- [#35](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/35) [`76b9041`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/76b9041c995eab9ee711082baf74dbd06cdb6263) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the plan edit-lock **write-gate** (ADR-0028, M1 completion). Structural plan
  writes — activity create/update/delete/restore, the positions batch, dependency
  create/update/delete, and schedule recalculate — now assert the caller holds the
  plan edit-lock and return **423 `PLAN_EDIT_LOCK_REQUIRED`** otherwise (for graph
  writes and recalculate the check runs inside the plan advisory-lock transaction).
  The Contributor progress path, all reads, and plan-metadata edits stay ungated,
  and a holder sending a stale row `version` still gets the existing 409 — the two
  are distinct.

  The gate ships **behind a staged-rollout flag `PLAN_EDIT_LOCK_ENFORCED` (default
  off)**: enforcing it unconditionally would 423 the already-shipped, flag-on
  activities-table / dependency-editor / recalculate flows, which don't acquire a
  lock yet. So the whole mechanism lands inert; enforcement is enabled only once the
  front end acquires the pen across every editing entry point (edit-lock M2/M3).
  `main` stays releasable with no user-visible change.

### Patch Changes

- [#37](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/37) [`ce59178`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/ce591786a5e3db36db2b5e061eb2fb4941e05a6c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Harden the (flag-gated) TSLD on-canvas editing surface toward enablement — no
  user-visible change, both editing flags remain off by default.

  - **fix(web):** the coalesced keyboard-nudge now flushes a delta queued _behind_ an
    in-flight write on unmount (previously a `!busyRef` guard could silently drop it).
  - **perf(api):** the edit-lock heartbeat resolves the caller's own holder profile
    from the session instead of a `users` query — the common beat issues zero extra
    DB reads.
  - **test:** a flag-on Playwright harness (`test:e2e:edit`, wired into CI) that serves
    the app with the editing flags on and the API enforcing the lock, with pen-gating,
    single-actor pen-lifecycle, and keyboard-edit journeys (the latter automating the
    `Alt+←/→` history-suppression check on Chromium); plus a route-level `plan-detail`
    gating/reposition-seam test. Operators: see
    `docs/runbooks/tsld-editing-enablement.md` for the enablement procedure.

- Updated dependencies [[`76b9041`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/76b9041c995eab9ee711082baf74dbd06cdb6263)]:
  - @repo/types@0.7.0

## 0.9.0

### Minor Changes

- [#31](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/31) [`fd8de38`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/fd8de385fe7f84c11359871345470e07f8bbc3f7) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add a batch **lane-position** endpoint for the Time-Scaled Logic Diagram (M8 M4, ADR-0026):
  `PATCH /organizations/:orgSlug/plans/:planId/activities/positions`. It moves one or more of a
  plan's activities to new lanes (`laneIndex`) in a single **all-or-nothing** transaction —
  backing on-canvas lane drag and the upcoming auto-arrange. Every id must be an active activity
  in the plan+org (anti-IDOR) and still match its optimistic-lock `version`, or the whole batch
  is rejected (409) and nothing moves. Requires `activity:update` (Planner/Org Admin). It is
  layout only: no dates change and no CPM recalculation runs (x = time is engine-owned; y = lane
  is stored). A `DUPLICATE_POSITION_ID` (422) guards a batch that names the same activity twice.

## 0.8.0

### Minor Changes

- [#29](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/29) [`5c3fbf4`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5c3fbf47d3e900c3e73f9724713e8e677bcbc7c9) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add **live driving arrows** to the Time-Scaled Logic Diagram (M8 M3, ADR-0026).

  The CPM engine now computes, on every recalculate, whether each dependency is **driving** — the
  binding logic tie that sets its successor's early start (CPM/GPM "driver") — and persists it as the
  engine-owned `dependencies.is_driving` (ADR-0022 batched write; never touches `version`/`updated_at`,
  so a recalc stays invisible to optimistic locking). It's exposed as `DependencySummary.isDriving` on
  the dependency API. The flag is derived purely from the forward-pass timing, so computed dates are
  unchanged and the golden CPM suite still holds; an edge with slack, or one whose successor is clamped
  by a constraint above every incoming bound, is non-driving.

  On the TSLD canvas, driving links are now drawn **emphasised** — a heavier solid line — versus a thin
  dashed line for non-driving links, so "which relationships are actually driving the schedule" reads at
  a glance. The weight-plus-dash encoding never relies on colour (WCAG 1.4.1), matching the bar
  criticality cue, and the diagram legend gains **Driving link** / **Non-driving link** entries.

## 0.7.0

### Minor Changes

- [#24](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/24) [`300f386`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/300f38685578f1bc432c9b48051f58bc10c22883) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the baseline schema and permissions (M7, ADR-0025). New `baselines` and
  `baseline_activities` tables: a baseline is a named, frozen snapshot of a plan's
  schedule (the plan of record), and each `baseline_activities` row is a **self-contained
  copy** of an activity's identity and captured CPM dates — `source_activity_id` is a
  plain correlation UUID with **no foreign key**, so a baseline survives the source
  activities' 90-day hard purge and stays faithful even if a live activity is edited or
  deleted. A partial unique `uq_baselines_plan_active` guarantees **at most one active
  baseline per plan** in the database (not just in code); `uq_baselines_plan_name` keeps
  names unique per plan among live rows; both tables carry soft delete + batch restore and
  the documented scoped indexes (the `(baseline_id, source_activity_id)` index is the
  variance join key). Adds the `baseline:read` / `baseline:create` / `baseline:activate` /
  `baseline:delete` permissions (read for every member; write for Planner + Org Admin) and
  the shared `@repo/types` `BaselineSummary` / `BaselineDetail` / `BaselineActivitySnapshot`
  / `BaselineVarianceRow` / `PlanVarianceSummary` contracts. Schema and permissions only —
  the baselines module, variance read model, and web surface land next.

- [#24](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/24) [`300f386`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/300f38685578f1bc432c9b48051f58bc10c22883) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add baseline activate + delete with cascade (M7 Task B2, ADR-0025).
  `POST …/baselines/:id/activate` (200) makes a baseline the plan's active comparison
  baseline: under the plan write-lock it clears the current active row **before** setting
  the target, so the one-active-per-plan partial unique is never momentarily violated;
  it is idempotent and 404s if the baseline was deleted meanwhile. `DELETE …/baselines/:id`
  (204) soft-cascades the baseline and its snapshot rows under one `delete_batch_id`;
  deleting the active baseline simply leaves the plan with none active. Deny-by-default:
  `baseline:activate` / `baseline:delete` (Planner + Org Admin). The
  `HierarchyLifecycleService` now sweeps a plan's baselines (and their snapshot rows) into
  the batch when a plan/project/client is deleted, and restores them with the plan — so a
  baseline never dangles under a soft-deleted plan and comes back on restore with its active
  flag intact.

- [#24](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/24) [`300f386`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/300f38685578f1bc432c9b48051f58bc10c22883) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the baselines capture/list/get API (M7 Task B1, ADR-0025). A new plan-scoped
  `baselines` module (controller → `BaselinesService` → `BaselineRepository`) exposes
  `POST` (capture), `GET` (list, cursor-paginated newest-first) and `GET /:id` (with the
  frozen activity snapshots) under `/api/v1/organizations/:orgSlug/plans/:planId/baselines`.
  Capturing freezes the plan's currently-persisted computed activities as a self-contained
  snapshot **under the plan write-lock** (the same advisory lock as recalculation, ADR-0022),
  so a snapshot is never taken mid-recalculation; the batched `createMany` writes up to a
  plan's worth of snapshot rows in one statement. The plan's **first** baseline is captured
  active; later captures are inactive. Deny-by-default: reads need `baseline:read` (every
  member), capture needs `baseline:create` (Planner + Org Admin); every route re-resolves the
  org scope from the caller's memberships and the plan within it (anti-IDOR). Capturing an
  empty or never-calculated plan is a `422 SCHEDULE_NOT_CALCULATED`; a duplicate name is a
  `409 DUPLICATE_BASELINE`. Activate/delete and the variance read model land next.

- [#24](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/24) [`300f386`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/300f38685578f1bc432c9b48051f58bc10c22883) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the baseline variance read model (M7 Task C1, ADR-0025).
  `GET …/baselines/variance` joins the plan's live activities against the active baseline's
  snapshot on `source_activity_id` and returns per-activity **start/finish/float variance in
  working days** on the plan's calendar (reusing the engine's `workingDaysBetween` /
  `buildWorkingDayCalendar`, ADR-0024), signed so **positive = current later than baseline
  (behind)**, plus a `meta` roll-up (`PlanVarianceSummary`: active baseline id/name,
  `capturedAt`, worst finish slip, and counts behind / added / removed). An activity added
  after capture is `inBaseline: false`; a baselined activity no longer live is a `removed`
  row; a plan with no active baseline returns an empty list with `meta.baselineId = null`.
  The diff is a pure, exhaustively-unit-tested `computeVariance` helper. The read is bounded
  and plan-scoped (no cursor pagination — one build of the calendar, an O(n) join), so it
  stays within the M6/M7 performance budget; a CI smoke exercises it at 500 activities. The
  shared `Paginated` envelope now carries a typed `meta` so a bounded list can return the
  variance roll-up.

### Patch Changes

- Updated dependencies [[`300f386`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/300f38685578f1bc432c9b48051f58bc10c22883)]:
  - @repo/types@0.6.0

## 0.6.0

### Minor Changes

- [#22](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/22) [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the pure `buildWorkingDayCalendar` factory to the CPM engine (M5, ADR-0024):
  a real working-day calendar from a weekday bitmask + dated exceptions (holidays
  and worked-weekends), implemented behind the existing `WorkingDayCalendar` port
  with O(1) week arithmetic + O(log H) binary search over sorted exceptions — no
  day-by-day scan, so recalculation stays within the M6 performance budget. Correct
  by construction: pinned to a naive day-by-day reference by a differential test and
  to the inverse invariant `workingDaysBetween(from, addWorkingDays(from, n)) === n`.
  Still an internal library — nothing consumes it yet; the calendar CRUD module and
  engine wiring land next.

- [#22](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/22) [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the working-day calendar schema and permissions (M5, ADR-0024). New `calendars`
  and `calendar_exceptions` tables: an org-scoped calendar is a 7-bit `working_weekdays`
  mask (Monday…Sunday) plus dated exceptions (holidays / worked weekends), with a
  `working_weekdays > 0 AND <= 127` CHECK, partial-unique names/exception-dates among
  live rows, soft delete + batch restore, and the documented indexes (the active
  `(calendar_id, date)` unique doubles as the engine's exception load). Adds the
  `calendar:read` / `calendar:create` / `calendar:update` / `calendar:delete` permissions
  (read for every member; write for Planner + Org Admin) and the shared `@repo/types`
  `Calendar`/`CalendarException` shapes plus a pure `WorkingWeekdays` bitmask helper (the
  single source of truth the API DTO validates against and the web toggle group binds to).
  Schema and permissions only — the CRUD module and engine wiring land next.

- [#22](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/22) [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the working-day calendar library CRUD API (M5, ADR-0024). A new org-scoped
  `calendars` module (controller → `CalendarsService` → `CalendarRepository`) exposes
  list / create / get / update / delete calendars plus an exception editor
  (add / remove dated holidays and worked-weekends), all under
  `/api/v1/organizations/:orgSlug/calendars`. Deny-by-default: reads need
  `calendar:read` (every member), writes need `calendar:create|update|delete`
  (Planner + Org Admin); every route re-resolves the org scope from the caller's
  memberships (anti-IDOR). The weekday mask is validated 1–127 (422), calendar names
  are unique per org and exception dates unique per calendar (409
  `DUPLICATE_CALENDAR` / `DUPLICATE_EXCEPTION`), updates use optimistic locking, and
  delete is a self-contained soft-cascade over the calendar and its exceptions
  (adding/removing an exception bumps the calendar's version). The delete-in-use
  guard and plan assignment land next (Task C1); nothing consumes a calendar for
  scheduling yet.

- [#22](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/22) [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Wire calendars into plans (M5 Task C1, ADR-0024). Plans gain a nullable
  `calendar_id` (FK to calendars, RESTRICT, partial-indexed); a null calendar means
  all-days-work (M6 back-compat). Each organisation is seeded a **Standard (Mon–Fri)**
  calendar — on org create and backfilled for existing orgs by the migration — and new
  plans default to it. A Planner can assign a plan's calendar via `PATCH plans/:id`
  (`calendarId`, validated to be an active calendar in the same organisation — a
  foreign/unknown id is a 404, indistinguishable from missing; null clears it), and a
  calendar referenced by an active plan can no longer be deleted (409 `CALENDAR_IN_USE`).
  Calendar assignment and the delete-in-use guard serialise on a calendar-scoped advisory
  lock, so a plan can never be assigned a calendar that is being deleted. `Plan.calendarId` is added to `@repo/types` and the plan
  response. Recalculation still ignores the calendar until Task C2 wires it into the
  engine.

- [#22](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/22) [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Wire the working-day calendar into CPM recalculation (M5 Task C2, ADR-0024) — the
  engine now computes **true working-day dates**. `ScheduleService.recalculate` loads
  the plan's calendar (`working_weekdays` + active exceptions) as part of the locked
  recalc snapshot, builds a `WorkingDayCalendar` once via `buildWorkingDayCalendar`, and
  injects it at the existing `ComputeOptions.calendar` port seam — **the pure engine's
  pass code is unchanged**. A plan with no calendar (or a defensively-missing one) uses
  `allDaysWorkCalendar`, so the null path is byte-identical to M6 and the golden suite
  still holds. Early/late start & finish now skip the calendar's non-working weekdays and
  holiday dates, and the project finish absorbs them. The calendar used is recorded in the
  recalc audit log. The calendar maths is O(1) week arithmetic + O(log H) per call (built
  once per recalc), so recalculation stays within the M6 performance budget; a perf smoke
  at 500 activities now also runs on a real Mon–Fri calendar.

### Patch Changes

- Updated dependencies [[`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14), [`5756fa0`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/5756fa0932f7b45ba71a3ae30ee20ef996404a14)]:
  - @repo/types@0.5.0

## 0.5.0

### Minor Changes

- [#20](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/20) [`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Teach the CPM engine the six moderate schedule constraints. The forward pass
  clamps early dates (`SNET`, `FNET`, `MSO`, `MFO`) and the backward pass clamps
  late dates (`SNLT`, `FNLT`, `MSO`, `MFO`), converting each `constraintDate` to a
  working-day offset via the calendar port (ADR-0023). `MANDATORY_START` /
  `MANDATORY_FINISH` are parked as their moderate equivalents (`MSO` / `MFO`) and
  counted in the schedule summary's `parkedConstraintCount`. A constraint that the
  logic cannot satisfy surfaces as negative total float (and criticality), never
  an error.

- [#20](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/20) [`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the CPM engine's forward/backward pass to the pure scheduling library:
  early/late start & finish, total float, and critical / near-critical flags,
  computed in continuous working-day offsets and mapped to inclusive calendar
  dates via the `WorkingDayCalendar` port (ADR-0023). Honours all four
  relationship types (FS/SS/FF/SF) with signed lag and zero-duration milestones,
  proven against a golden suite of hand-worked networks. Still an internal library
  (unwired) — the recalculate endpoint that persists these values lands next.

- [#20](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/20) [`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Expose the CPM recalculation over HTTP: `POST
/organizations/:orgSlug/plans/:planId/schedule/recalculate` (permission
  `schedule:calculate`, Planner + Org Admin). It runs the engine, persists the
  computed columns, and returns the plan schedule summary (`200`); a plan with no
  start date returns `422 PLAN_START_REQUIRED`, and the unreachable DAG-invariant
  breach is logged distinctly and surfaces as an opaque `500`. Covered by an API
  e2e matrix (multi-path critical set, version/updated_by untouched, RBAC 403,
  IDOR/cross-org 404, 422 no-start) and a 500-activity performance smoke.

- [#20](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/20) [`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Wire the CPM engine to persistence (ADR-0022). Add the `schedule` module with a
  `ScheduleService.recalculate` that — under the plan-scoped advisory lock shared
  with the dependency cycle check (ADR-0021) — loads a plan's active activities and
  edges, runs the pure engine, and writes the seven engine-owned columns via a
  single batched raw `UPDATE … FROM unnest(...)` that never touches `version` or
  `updated_at`. Introduce the `schedule:read` (every member) and `schedule:calculate`
  (Planner + Org Admin) permissions. The recalculation is not yet exposed over HTTP —
  the endpoint lands next.

- [#20](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/20) [`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the read-side schedule summary: `GET
/organizations/:orgSlug/plans/:planId/schedule/summary` (permission
  `schedule:read`, every member) returns a plan's computed schedule roll-up from a
  single aggregate over the persisted engine columns — no recompute. It returns the
  identical `PlanScheduleSummary` shape as recalculate (data date, project finish,
  activity/critical/near-critical/parked counts), now a shared type in `@repo/types`.
  Null-safe for a never-calculated plan (null finish) and a plan with no start date
  (null data date).

### Patch Changes

- Updated dependencies [[`9f614f2`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/9f614f22d9e233fb4783c4c81bc01bb9cc5b398c)]:
  - @repo/types@0.4.0

## 0.4.0

### Minor Changes

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the Activity CRUD API — the leaf of the Client → Project → Plan → Activity
  hierarchy and the atomic unit of a schedule. Activities are created and listed
  under a parent plan (`POST`/`GET /organizations/:orgSlug/plans/:planId/activities`,
  cursor-paginated), and read/updated/soft-deleted/restored by id
  (`/organizations/:orgSlug/activities/:activityId` + `/restore`). Following the
  `plans` module: definition writes (name, code, description, type, duration,
  constraint, lane) are Planner + Org Admin only, org-scoped (anti-IDOR), with
  per-plan name and code uniqueness, optimistic locking, and soft-delete/restore
  via the shared four-level lifecycle (top-down `PARENT_DELETED` invariant). A
  milestone's duration is always coerced to 0, and a schedule constraint's type
  and date must be set (or cleared) together. Progress fields (status / % / actual
  dates) and the engine-owned CPM output columns are deliberately not writable
  here — progress gets its own Contributor-capable endpoint next.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the activity authorisation and lifecycle foundation. New permission codes
  `activity:read|create|update|delete|restore` follow the same Planner+Org-Admin
  "write" rule as the rest of the hierarchy, plus a separate
  `activity:update_progress` granted to Contributor upward — the first capability
  that distinguishes a Contributor from a Viewer, letting them report progress
  (status / % complete / actual dates) without being able to change logic. The
  shared `HierarchyLifecycleService` is extended from three levels to four:
  deleting a plan (or project, or client) now cascades to its activities in the
  same `delete_batch_id`, restoring the parent brings them back, and an activity
  can be soft-deleted/restored on its own (restore requires its parent plan to be
  active — `PARENT_DELETED` otherwise). Adds the `ActivitySummary`/`ActivityType`/
  `ActivityStatus`/`ConstraintType` cross-boundary contracts to `@repo/types`. The
  existing 3-level cascade is covered by regression tests.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the activity progress endpoint — `PATCH /organizations/:orgSlug/activities/:activityId/progress`.
  This is the Contributor-capable path: it requires only `activity:update_progress`
  (granted to Contributor upward), so a Contributor can record progress without the
  Planner-only `activity:update` that changes logic or definition — the first
  capability that distinguishes a Contributor from a Viewer. It moves
  `percentComplete` and the actual start/finish dates only; `status` is derived
  server-side (finish/100% → COMPLETE, start/any % → IN_PROGRESS, else NOT_STARTED)
  so it can never contradict the numbers, and an actual finish must have a start and
  cannot precede it (422). Definition endpoints continue to reject progress fields
  and vice-versa.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the `Activity` domain table — the leaf of the Client → Project → Plan →
  Activity hierarchy and the atomic unit of a schedule — plus the `ActivityType`,
  `ActivityStatus` and `ConstraintType` enums and their migration. Each activity is
  plan-scoped with a denormalised `organization_id` (copied from the parent plan),
  soft-delete + `delete_batch_id`, audit columns (TEXT `created_by`/`updated_by`),
  and an optimistic-locking `version`; name — and optional `code` — are unique per
  plan among live rows via partial-unique indexes. The full field set is persisted
  now (definition: type/duration/constraint/lane; progress: status/percent/actuals;
  engine-owned CPM outputs: early/late dates, total float, critical flags; and a
  reserved `calendar_id`) so the deferred dependencies/calendars/CPM/canvas slices
  are additive. Schema + migration only — no module or endpoint behaviour yet.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the Dependency CRUD API — the edges of a plan's schedule network. Dependencies
  are created and listed under a plan
  (`POST`/`GET /organizations/:orgSlug/plans/:planId/dependencies`, cursor-paginated),
  browsed by direction from an activity
  (`GET …/activities/:activityId/predecessors` and `…/successors`), and
  read/updated/soft-deleted by id (`/organizations/:orgSlug/dependencies/:dependencyId`).
  Following the activities module: writes are Planner + Org Admin only, org-scoped
  (anti-IDOR), with both endpoints loaded active and asserted to be in the same plan
  (no cross-plan links), the organisation/plan ids copied from the parent, per-plan
  `(predecessor, successor, type)` uniqueness (`409 DUPLICATE_DEPENDENCY`), a
  self-loop guard (`422 SELF_DEPENDENCY`), optimistic locking (type/lag only — the
  endpoints are immutable), and soft-delete via the shared lifecycle. Responses embed
  the endpoint activity summaries (no N+1). Cycle detection — the DAG guarantee of
  ADR-0021 — lands next.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Guarantee the plan's dependency graph stays acyclic (ADR-0021). Creating a
  dependency now runs its load-check-insert inside one transaction under a
  plan-scoped advisory lock: it loads the plan's active edges, walks forward from
  the proposed successor, and rejects the link with `409 CYCLE_DETECTED` if the
  predecessor is already reachable (which would close a cycle). The lock serialises
  concurrent creates within a plan, so the mirror-insert race (`A→B` ‖ `B→A`)
  resolves to exactly one success and one conflict — a cycle can never be persisted.
  Different plans never contend. A pure `wouldCreateCycle` detector (O(V+E)) is
  unit-tested for self/2-node/longer cycles and large graphs; an e2e race test
  asserts the concurrency guarantee.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Extend the shared HierarchyLifecycleService so soft-delete/restore includes
  activity dependencies (links). Deleting an activity now also soft-deletes its
  incident links (either direction) in the same batch; deleting a plan/project/
  client sweeps every link contained in the affected plans; a dependency can also
  be soft-deleted directly as its own leaf. Restore reactivates a batch's links
  **endpoint-guarded** — only where both endpoint activities are active — so a link
  whose other end was deleted separately stays soft-deleted (a bounded, documented
  edge case). The four-level M3 cascade/restore is unchanged and fully regression-
  covered.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the activity-dependency authorisation and contract foundation (ADR-0021). New
  `dependency:*` permission codes follow the hierarchy rule — `dependency:read` for
  every member, `dependency:create/update/delete` for Planner + Org Admin only
  (deliberately not Contributor). `@repo/types` gains the `DEPENDENCY_TYPES` const
  (FS/SS/FF/SF, source-of-truth kept in lock-step with the API's Prisma enum) and
  the `DependencySummary`/`DependencyEndpoint` contracts the dependency API and web
  logic editor agree on. Documentation: ADR-0021 records the DAG invariant and the
  service-layer cycle-prevention strategy; DECISIONS.md records the permission
  namespace and link cascade/restore behaviour.

- [#18](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/18) [`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the `ActivityDependency` schema — the typed, lagged logic edge between two
  activities that turns a plan's activities (nodes) into a schedule network. The new
  `dependencies` table carries a `DependencyType` enum (`FS`/`SS`/`FF`/`SF`, default
  `FS`) and a signed working-day `lag_days`, with denormalised `organization_id` and
  `plan_id` (both `RESTRICT` FKs, copied from the endpoints, never client input) and
  two `RESTRICT` FKs to `activities` via named self-relations
  (`Activity.predecessorLinks` / `successorLinks`). Follows the house standards: UUID
  v7 PK, snake_case, timestamptz UTC, TEXT audit ids, optimistic-locking `version`,
  soft delete + `delete_batch_id`. Integrity is enforced in the DB as defence in
  depth: a partial-unique index on `(predecessor_id, successor_id, type)` among live
  rows (per-type uniqueness — allows the SS+FF overlap ladder, blocks exact
  duplicates), a `CHECK` forbidding self-loops, and a `CHECK` bounding `lag_days` to
  −3650…3650, plus direction/plan/org and batch-restore indexes. Schema + migration
  only — the CRUD API, `dependency:*` permissions, cycle detection and lifecycle
  cascade land in follow-up tasks.

### Patch Changes

- Updated dependencies [[`7a8ebba`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7a8ebba2b1fe336b9d1e0c95ef302da80db840c6)]:
  - @repo/types@0.3.0

## 0.3.0

### Minor Changes

- [#13](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/13) [`7c96a33`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7c96a3335182f90b0628d44f4c4e31b9748fed49) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the clients REST API — the top level of the Client → Project → Plan
  hierarchy. `GET/POST /organizations/:orgSlug/clients`,
  `GET/PATCH/DELETE /organizations/:orgSlug/clients/:clientId`, and
  `POST .../clients/:clientId/restore`. Reads are open to any member; create/
  update/delete/restore are Planner + Org Admin. Every route resolves the org
  scope from the caller's memberships (404 for non-members), names are unique per
  active org, updates use optimistic locking, and delete is a soft cascade to the
  client's projects and plans (restored together as one batch).

- [#13](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/13) [`7c96a33`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7c96a3335182f90b0628d44f4c4e31b9748fed49) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the plans REST API — the leaf level of the Client → Project → Plan
  hierarchy and the future host of activities and the TSLD. Create and list are
  nested under a parent project
  (`GET/POST /organizations/:orgSlug/projects/:projectId/plans`); item operations
  are flat by id (`GET/PATCH/DELETE /organizations/:orgSlug/plans/:planId` and
  `POST .../plans/:planId/restore`). Plans carry `status` (`DRAFT`/`ACTIVE`/
  `ARCHIVED`, default `DRAFT`) and an optional date-only `plannedStart`
  (`YYYY-MM-DD`, stored without timezone drift and validated as a real calendar
  day). Reads are open to any member; create/update/delete/restore are Planner +
  Org Admin. The parent project is resolved active and in-org first (404
  otherwise) and its organisation id is copied onto the plan; names are unique per
  project among active rows; updates use optimistic locking; delete is a soft
  delete (a plan is a leaf); and restore requires the parent project to be active
  (`PARENT_DELETED` otherwise).

- [#13](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/13) [`7c96a33`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7c96a3335182f90b0628d44f4c4e31b9748fed49) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the projects REST API — the middle level of the Client → Project → Plan
  hierarchy. Create and list are nested under a parent client
  (`GET/POST /organizations/:orgSlug/clients/:clientId/projects`); item operations
  are flat by id (`GET/PATCH/DELETE /organizations/:orgSlug/projects/:projectId`
  and `POST .../projects/:projectId/restore`). Reads are open to any member;
  create/update/delete/restore are Planner + Org Admin. The parent client is
  resolved active and in-org first (404 otherwise) and its organisation id is
  copied onto the project (never taken from input); names are unique per client
  among active rows; updates use optimistic locking; delete is a soft cascade to
  the project's plans; and restore brings the batch back but requires the parent
  client to be active (`PARENT_DELETED` otherwise).

- [#14](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/14) [`34f1604`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/34f160433f80c294f00114ab5c3847aa9ceebd37) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the organisation recycle-bin endpoint (`GET /organizations/:orgSlug/deleted`):
  one deletion-time-ordered, cursor-paginated list of soft-deleted clients,
  projects and plans, each carrying a `canRestore` flag that is false while an
  ancestor is still deleted (surfacing the top-down restore invariant). Reading
  requires hierarchy read (any member); restore stays on the existing per-entity,
  writer-only `.../{id}/restore` routes. Pagination is keyset over the union of the
  three tables by `(deletedAt, id)`.

- [#13](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/13) [`7c96a33`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7c96a3335182f90b0628d44f4c4e31b9748fed49) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the hierarchy authorisation and lifecycle foundation: `client|project|plan`
  read/create/update/delete/restore permission codes (read for every member,
  write for Planner + Org Admin), a shared `HierarchyLifecycleService` implementing
  cascade soft-delete + batch restore (one `delete_batch_id` per delete, top-down
  `PARENT_DELETED` invariant, `NAME_TAKEN` on colliding restore), and the
  `ClientSummary`/`ProjectSummary`/`PlanSummary`/`PlanStatus`/`DeletedHierarchyItem`
  cross-boundary types.

- [#13](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/13) [`7c96a33`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/7c96a3335182f90b0628d44f4c4e31b9748fed49) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the `Client`, `Project`, and `Plan` domain-hierarchy tables (and the
  `PlanStatus` enum) plus their migration — the organisation-scoped containers the
  scheduling features hang off. Each follows the house standards (UUID v7 PKs,
  snake_case columns, timestamptz UTC, soft delete, audit, optimistic-locking
  `version`) and adds two reusable conventions: a denormalised `organization_id` on
  `Project`/`Plan` (copied from the parent for single-column scope/IDOR checks) and
  a `delete_batch_id` correlation column that groups a row and its subtree for
  cascade soft-delete and one-shot batch restore. Parent FKs are `ON DELETE
RESTRICT`; name uniqueness is per immediate parent among live rows via partial
  unique indexes. Schema and migration only — no module/endpoint behaviour yet.

### Patch Changes

- Updated dependencies [[`a3e9e01`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/a3e9e01d4684f945b48cd116374a545d39a7f9bc)]:
  - @repo/types@0.2.2

## 0.2.1

### Patch Changes

- [#8](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/8) [`cfe1d24`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cfe1d2485ff2d1b8deeaf4328c5691754c91da40) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix the API container crashing on boot with `ERR_UNSUPPORTED_NODE_MODULES_TYPE_STRIPPING`.
  `@repo/types` shipped raw TypeScript (its `exports` pointed at `src/index.ts`),
  which tools transpile but plain Node cannot load — so the production image
  crashed when the compiled API `require`d it. `@repo/types` now builds to
  `dist/` (ESM + declarations) and its `exports` resolve to the compiled output at
  runtime, while the `development`/`types` conditions still point at source so
  dev, tests, and typecheck are unchanged. The API and web Docker builds compile
  `@repo/types` before the app, and `turbo dev` depends on it too.

- [#4](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/4) [`d69e335`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/d69e335041f51290b4acdfb107ac22d69de2e510) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix the API container build: `pnpm deploy` now passes `--legacy`. pnpm v10
  changed `pnpm deploy` to require `inject-workspace-packages=true` (or `--legacy`)
  and otherwise fails with `ERR_PNPM_DEPLOY_NONINJECTED_WORKSPACE`, which broke the
  `api` image build. The `--legacy` flag restores the pre-v10 deploy behaviour the
  multi-stage Dockerfile relies on.

- [#9](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/9) [`cd4b43c`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cd4b43cbc8746d886ebed89d2293746d28de8166) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Fix two production-image runtime crashes. The generated Prisma client was missing
  from the deployed image (`pnpm deploy` rebuilds node_modules from the store and
  drops it), so the API crashed with "@prisma/client did not initialize yet" — the
  Dockerfile now regenerates the client inside the deployed tree. And the logger
  no longer crashes in development mode when `pino-pretty` (a devDependency, absent
  from the production image) can't be loaded: it falls back to JSON logging.

- [#7](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/7) [`efbc61d`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/efbc61d3fcc379826607fc289766d93ab9d141ce) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Make the API container self-migrating and publish GitHub Releases. The API image
  now ships the Prisma CLI + schema/migrations and applies pending migrations on
  startup (`prisma migrate deploy`) via its entrypoint, so a fresh database is
  migrated automatically — no out-of-band step. The release workflow now also
  creates a GitHub Release for each `vX.Y.Z` tag so the Releases tab reflects
  published versions.
- Updated dependencies [[`cfe1d24`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/cfe1d2485ff2d1b8deeaf4328c5691754c91da40)]:
  - @repo/types@0.2.1

## 0.2.0

### Minor Changes

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add organisation invitations and a transactional-mail port. Org Admins can
  invite by email with a role (`POST /organizations/:orgSlug/invitations`), list
  pending invites, and revoke them; invitees preview by token
  (`POST /invitations/preview`) and accept (`POST /invitations/accept`) to join.
  Tokens are stored hashed (raw value returned once + emailed), invitations expire,
  and accept is transactional. Adds a `MailService` port with a logging stub
  adapter (the accept URL is also returned so onboarding works without a provider)
  and the shared `InvitationSummary`/`InvitationPreview` contracts to `@repo/types`.
  Introduces a `410 Gone` error for expired/revoked invitations.

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add the organisations tenancy core. New `Organization` and `OrgMember` models
  (the canonical org-scoping foundation: UUID v7, soft-delete, audit, optimistic
  locking, partial-unique slug and one-membership-per-user indexes) and the
  `organizations` module: `POST /api/v1/organizations` (creator becomes Org Admin,
  atomically, with slug uniquification), `GET /api/v1/organizations` (the caller's
  orgs), and `GET /api/v1/organizations/:orgSlug` (404 for non-members —
  anti-enumeration). The auth seam now hydrates a principal's memberships and
  permissions from the database, so `/api/v1/me` returns real memberships and
  `principal.can(permission, orgId)` is enforced. Adds the shared
  `OrganizationSummary` contract to `@repo/types`.

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Add membership management. New endpoints under the organisation scope:
  `GET /api/v1/organizations/:orgSlug/members` (cursor-paginated roster with user
  profiles), `PATCH .../members/:memberId` (change role, Org Admin only, with
  optimistic locking and the last-Org-Admin invariant), and
  `DELETE .../members/:memberId` (soft-delete, Org Admin only, last-admin
  protected). Every route resolves the org scope from the caller's memberships
  (404 for non-members; 403 for insufficient role). Adds the shared
  `OrgMemberSummary` contract to `@repo/types`.

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Harden the invitation-accept flow and fix accessibility gaps found in review.

  API: invitation acceptance now enforces a verified email when
  `AUTH_REQUIRE_EMAIL_VERIFICATION` is on — a single flag that also drives Better
  Auth's `requireEmailVerification`, so the email-match identity check becomes a
  real proof of mailbox ownership the moment the verification-email loop lands
  (default off for the alpha; ADR-0016).

  Web: split the destructive colour into a solid `destructive` (button/chip
  surface) and a readable `destructive-text` for coloured text and state borders,
  so error text, invalid-field borders, and the form error summary meet WCAG AA
  contrast in both themes. The invitation-link field now uses the shared input
  primitive (proper focus ring), and the accept-invite screen announces its
  loading→resolved transitions via a polite live region.

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Establish the core identity & tenancy model and adopt the SchedulePoint
  organisation role set (ADR-0016). `OrganizationRole` is now
  `ORG_ADMIN / PLANNER / CONTRIBUTOR / VIEWER` (replacing the placeholder
  `OWNER / MEMBER / VIEWER`); External Guest is modelled separately, not as a
  member role. The reference-feature role→permission map and RBAC tests are
  updated in step. No runtime behaviour changes yet.

- [#2](https://github.com/HuttonHomeHub/SchedulePoint_1/pull/2) [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf) Thanks [@HuttonHomeHub](https://github.com/HuttonHomeHub)! - Wire up authentication and the current-user endpoint (walking skeleton). Mounts
  Better Auth (`/api/auth/*`, email + password, cookie sessions) behind the
  `AuthContextService` seam, adds the identity tables (`users`, `sessions`,
  `accounts`, `verifications`) as the first migration, and exposes an
  authenticated `GET /api/v1/me` returning the signed-in user and their
  organisation memberships. Adds the shared `MeResponse` / `SessionUser` /
  `OrganizationRole` contracts to `@repo/types`.

### Patch Changes

- Updated dependencies [[`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf), [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf), [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf), [`56a82ca`](https://github.com/HuttonHomeHub/SchedulePoint_1/commit/56a82ca5fe650a70f0792d5b31f66dd964be92bf)]:
  - @repo/types@0.2.0
