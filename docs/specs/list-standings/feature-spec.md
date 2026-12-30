# Feature Spec: finish and baseline movement on the project and client lists

- **Status:** Approved
- **Author(s):** Claude Code, for James Ewbank (product owner)
- **Date:** 2026-12-30
- **Related ADR(s):** none new. Reuses ADR-0098 (omit, never zero), ADR-0125 D4 (the movement's frame), ADR-0148 (placed finish)

Item 9 of the ten fixes the product owner asked for on 2026-12-30: "Project and client lists say very little. Fix: add
finish date and progress against baseline."

## Problem

A client's page lists its projects by name alone; a project's page lists its plans by name, status and data date. To
learn which plan is late, a planner opens each one. The overview knows, but only for the eight changed most recently.

## What changes

- **Project page, Plans:** two columns, **Finish** and **Against baseline** ("12 working days later", "On baseline",
  "No baseline", "Not calculated").
- **Client page, Projects:** three columns, **Plans** (how many), **Latest finish**, and **Against baseline** ("2 of 3
  plans later", "None later", "No baselines").
- The words come from `standing-copy.ts`, and the figures from the calculation behind the overview's "Where the work
  stands", so no two screens can disagree.

## API

`GET /api/v1/organizations/:orgSlug/plan-standings?projectId=…` or `?clientId=…`, exactly one of them.

- Returns `PlanStanding[]` (now carrying `projectId`) for that parent's active plans, newest first, at most 50, with
  `meta.hasMore`. Archived plans are left out, as on the overview.
- Needs `client:read` and `schedule:read`. A parent that does not exist, is deleted, or is another organisation's is a
  404, indistinguishably. Neither or both parents, or a malformed id, is a 422.
- Read-only. No schema change and no engine: every column is one the last recalculation stored.

## Edge cases

- The lists never wait for this read. Its cells are blank until it answers, and if it fails the columns are left out.
- More than 50 plans under a client: the two calculated columns are left out for that page, because a partial "latest
  finish" would be wrong.
- A plan edited since it was calculated says so after its movement.

## Tests

API: both parents, the cap, archived and deleted plans, another organisation's parent, each role, and the 422s.
Web: the wording, a pending read, a failed read, and the over-50 case.
