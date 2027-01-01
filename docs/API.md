# API conventions

> The conventions every endpoint must follow. The implementation standard is in
> [`docs/REFERENCE_FEATURE.md`](REFERENCE_FEATURE.md) (exemplars:
> `modules/clients`, `modules/notes`, `modules/share`), wired globally per
> [`BACKEND_ARCHITECTURE.md`](BACKEND_ARCHITECTURE.md). Keep this in step with
> the OpenAPI document (`@nestjs/swagger`, served at `/api/docs` outside prod).
> Request models are `class-validator` DTOs; response models are explicit DTOs
> that never expose internal/audit columns.

## Style

- **REST over HTTPS**, JSON request/response bodies (`application/json`).
- Resource-oriented, plural nouns: `/clients`, `/projects`, `/plans`,
  `/activities`. Note the **US spelling** on the wire — `/organizations`, not
  `/organisations` — even though prose in these docs uses British spelling.
- Use HTTP verbs correctly: `GET` (read, safe), `POST` (create), `PATCH`
  (partial update), `PUT` (full replace), `DELETE` (remove).
- All routes are served under the `/api` prefix and a version segment (below).
- **Path identifiers** are the resource UUID by default. A collection with a
  natural, human-readable, immutable key **may** use that key instead (e.g.
  `/organizations/{orgSlug}`); the UUID is still returned in the body.

## Versioning

- URI versioning: `/api/v1/...`. A new **major** version is introduced only for
  breaking changes; additive changes stay within the current version.
- The OpenAPI document is the contract. Breaking changes require an ADR and a
  migration note in `CHANGELOG.md`.
- **The URL version and the package version are two numbers.** `/api/v1` moves only for a breaking REST change.
  The `@repo/api` package version (0.x today) is what Changesets bumps. From 1.0 a breaking change to the public
  contract bumps the package's **major** and does not by itself change the URL; what the contract covers is
  ADR-0190 D1 and [`RELEASE_1_0.md`](RELEASE_1_0.md). After 1.0, a breaking change to `/api/v1` may be made in
  place only with a package major bump, a migration note in the CHANGELOG and an ADR; `/api/v2` is introduced only
  when a program outside this repository depends on v1 (none does today). Removing the four deprecated fields
  below, as a release before the 1.0 cut, is covered by ADR-0190, which is the ADR this section asks for.

### Deprecated fields

A field renamed within a version is added under its new name, kept under its old one, and marked
`deprecated: true` in OpenAPI until the next breaking change, which also needs an ADR (above). Both
carry **one value**, set from one expression, so they cannot disagree. Nothing is deprecated today.

| Removed                                                                                         | Use instead                                      | Where                                                                                                       | Removed in    |
| ----------------------------------------------------------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------- | ------------- |
| `fromEarlyStart`, `toEarlyStart`, `fromEarlyFinish`, `toEarlyFinish` (`docs/TECH_DEBT.md` #405) | `fromStart`, `toStart`, `fromFinish`, `toFinish` | `criticalPath.entered[]` and `.left[]` of `…/revision-compare` and `…/cross-plan-revision-compare`          | `api` 0.106.0 |
| `placementNotAssessableReason`                                                                  | nothing: it could only ever be `null`            | `changes` of `…/revision-compare` and `…/cross-plan-revision-compare`                                       | `api` 1.1.0   |
| `costPhasingApproximatedCount`                                                                  | nothing: it could only ever be `0`               | `…/schedule/earned-value`                                                                                   | `api` 1.1.0   |
| `floatNotComparableCount`                                                                       | nothing: it could only ever be `0`               | `meta` of `…/baselines/variance`; the top level of `…/revision-compare` and `…/cross-plan-revision-compare` | `api` 1.1.0   |

The three `api` 1.1.0 rows, and the **values** removed in the table below, are the one-time exception
[ADR-0215](adr/0215-a-fresh-start-is-a-new-database-and-the-image-refuses-the-old-one.md) D6 records: every
database is replaced at 1.1.0, so the states these described no longer exist, and nothing outside
SchedulePoint calls the API. It is not a precedent.

| Removed value     | Now                                                 | Where                                                                                | Removed in  |
| ----------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------ | ----------- |
| `NETWORK`         | `PLACED` is the only value                          | `meta.basis` of `…/baselines/variance`; `datesBasis` of both revision-compare routes | `api` 1.1.0 |
| `NOT_SNAPSHOTTED` | `SIDE_NOT_SCHEDULED`, `CODE_IS_THE_CORRELATION_KEY` | `notAssessableReason` of a change class                                              | `api` 1.1.0 |
| `NONE`            | `FULL` is the only value                            | `placementSnapshotLevel`, `swimlaneSnapshotLevel` of a baseline                      | `api` 1.1.0 |

This is a removal record. The old names said "early" but held the placed dates when `datesBasis` is `PLACED`;
they were removed (2026-11-08, `RELEASE_1_0.md` row 9) as a release of their own, and a client still reading
them gets `undefined`. The response carries only the four basis-neutral names. A client reading a removed
field the same way gets `undefined`, and one reading a removed value never receives it.

## Response envelope

Successful responses wrap the payload (see `@repo/types`):

```jsonc
// 200 OK
{
  "data": {/* resource or array */},
  "meta": {/* optional: pagination, etc. */},
}
```

`meta` is present only when a handler has something to add — pagination
(`nextCursor`/`hasMore`), a bounded-list roll-up, server configuration the response
would otherwise force the client to hardcode (`GET …/deleted`'s `retentionDays`/
`retentionActive`, ADR-0096), or **`warnings`**: a
machine-readable list of adjustments the server applied to keep a write
self-consistent (the write still succeeds and `data` reflects the corrected
value). Today the progress endpoint (`PATCH …/activities/:id/progress`) emits
`meta.warnings` (`{ code, message }`, `ProgressWarning`) when it repairs a
complete activity — `PROGRESS_WITHOUT_START` (work reported with no start: filled in as the day it was
due to start, or the data date if earlier), `COMPLETE_WITHOUT_FINISH` (finish set to the data date) or
`REMAINING_ON_COMPLETE` (remaining forced to zero) — per ADR-0035 §6. An
ordinary write omits `meta` entirely.

A refused progress save (`PATCH …/activities/:id/progress`, 422 `VALIDATION_FAILED`) names what it
refused in `error.details`, additively: `reason` as always, plus `fields` (the activity fields at
fault, which may hold a stored value the request did not send: `actualStart` and/or `actualFinish` for `ACTUAL_AFTER_DATA_DATE`, `actualFinish` for
`FINISH_WITHOUT_START` and `FINISH_BEFORE_START`, `resumeDate` for `RESUME_BEFORE_SUSPEND`).
`ACTUAL_AFTER_DATA_DATE` also carries `dataDate` and `latestActual`, both ISO calendar days
(`YYYY-MM-DD`; the server reads the data date at refusal time, so it is current even if the client's
copy is stale). Read these keys, do not parse `message`: its wording is not a contract.

### Cross-resource recompute (a write that mutates a sibling)

A few writes deterministically mutate a **second** resource in the same
transaction to keep a shared invariant true; the response body is still the
addressed resource only. The **duration-type triad** (ADR-0040) is the current
case: editing an activity's `durationDays` (when it has a driving resource
assignment with a `unitsPerHour`) recomputes and persists that assignment's
units/rate, and editing a driving assignment's units/rate (with an `editedField`)
can recompute and persist the owning activity's duration — each bumping the
sibling's optimistic-lock `version`. This is documented per-endpoint in the
OpenAPI `description`, and a client that also holds the sibling should **refetch
it** (its `version` has moved, or a later unrelated write to it will 409). The
whole recompute is inert — a plain single-row write — until a driving assignment
carries a rate, so it never surprises a plan that doesn't use resource units.

## Errors

A single, predictable error shape (`ApiError` in `@repo/types`), produced for
every failure by `AllExceptionsFilter`:

```jsonc
// 404
{
  "error": {
    "code": "NOT_FOUND",
    "message": "No plan exists with that id.",
    "details": null,
  },
}
```

- **`code` is the _class_ of failure, not the specific one.** It comes from the
  thrown `DomainError` subclass (`common/errors/domain-errors.ts`) or, for
  framework errors, from the status: `NOT_FOUND`, `CONFLICT`, `FORBIDDEN`,
  `VALIDATION_FAILED`, `GONE`, `LOCKED`, `UNAUTHENTICATED`, `BAD_REQUEST`,
  `PAYLOAD_TOO_LARGE`, `UNSUPPORTED_MEDIA_TYPE`, `RATE_LIMITED`, `INTERNAL_ERROR`. That is the whole set —
  do not expect a per-resource code like `PLAN_NOT_FOUND` on the wire.
- **The specific condition lives in `details.reason`.** This is the field a
  client branches on. Every named code elsewhere in this document —
  `CALENDAR_WRONG_SCOPE`, `RESOURCE_IN_USE`, `GROUP_NOT_ASSIGNABLE`,
  `CALENDAR_ARCHIVED`, `PLAN_EDIT_LOCK_REQUIRED`, … — is a `details.reason`
  value carried by a generic top-level `code`, not a top-level `code` itself:

  ```jsonc
  // 422 — an activity pointed at another project's calendar
  {
    "error": {
      "code": "VALIDATION_FAILED",
      "message": "That calendar belongs to another project.",
      "details": { "reason": "CALENDAR_WRONG_SCOPE", "projectId": "…" },
    },
  }
  ```

  When adding an error, put the branchable discriminator in `details.reason` and
  give it a test — the top-level `code` is too coarse for a client to act on.

- `message` is human-readable and safe to surface; never leak internals or
  stack traces. A 5xx is always the generic `INTERNAL_ERROR` message.
- Validation failures return `422` with field-level `details` from the global
  `ValidationPipe`.

### Status codes

| Code | Use                                                        |
| ---- | ---------------------------------------------------------- |
| 200  | Successful read/update                                     |
| 201  | Resource created (include `Location`)                      |
| 204  | Success, no body (delete, or a lifecycle-flag sub-action)  |
| 400  | Malformed request (including an unreadable body, below)    |
| 401  | Not authenticated                                          |
| 403  | Authenticated but not authorised                           |
| 404  | Resource not found                                         |
| 409  | Conflict (e.g. duplicate, optimistic-lock version clash)   |
| 410  | Gone — the resource existed but has expired (e.g. a token) |
| 413  | Payload too large — body exceeds the boundary cap (below)  |
| 415  | Unsupported charset or content encoding on a body (below)  |
| 422  | Validation failed                                          |
| 423  | Locked — the plan edit-lock precondition failed (ADR-0028) |
| 429  | Rate limited                                               |
| 500  | Unexpected server error                                    |

**`POST :id/<verb>` sub-actions: `200` + the resource, or `204`?** A sub-action that changes what
the resource **is** returns it (`…/clients/:id/restore`, `…/baselines/:id/activate` — a restore
brings a cascade back, an activation moves a per-plan invariant and reports a count the client
cannot derive). A sub-action that flips an **orthogonal lifecycle flag** to a value the caller
already knows returns `204` (`…/archive`, `…/unarchive`, ADR-0053 §4) — the body would carry only
the incremented `version`, and the list the caller is looking at is invalidated either way.

**413 and the JSON body cap.** The body parser runs before any guard, so the limit is chosen by
path and by whether credentials are _presented_ (a session cookie or an `Authorization` header —
presence only; the guard alone decides whether they are good). A request under
`/api/v1/organizations` that presents credentials is read up to **512 KB**, sized so the four
`@ArrayMaxSize(2000)` batch bodies — positions, placements, parents, bulk-delete — fit (the widest,
2,000 placements, is about 356 KB). **Everything else is 64 KB**: the routes a caller with no session
can post to (`csp-report`, `invitations/preview`), guest `share` reads, an anonymous request under
`/organizations`, and authenticated routes outside that prefix such as `/api/v1/staff` and
`/api/v1/crash-reports`. An over-cap
body answers `413` with `{ "error": { "code": "PAYLOAD_TOO_LARGE", … } }`; before #407 it answered
an opaque 500. Because the parser cannot validate a credential, a junk cookie still buys the 512 KB
read before the 401. Multipart uploads are a separate cap (the interchange upload cap, see
Interchange below).

**400 and 415 from the body parser.** A body the parser cannot read is the client's fault and
answers so, in the standard envelope, before any guard: truncated or malformed JSON, a request
aborted mid-body, a length that did not match `Content-Length`, or a corrupt `gzip`/`br`/`deflate`
body is `400 BAD_REQUEST` with the fixed text "The request body could not be read."; a charset or `Content-Encoding` the parser does
not support is `415 UNSUPPORTED_MEDIA_TYPE`. The parser's own message is never echoed (it carries
byte counts and parse positions). Before #412, malformed JSON was already a 400 but **echoed the
parser's message** (Nest turns the parser's `SyntaxError` into a `BadRequestException` carrying it),
and every other case here was an opaque 500 logged as an incident. **JSON is the only body format parsed**: a `application/x-www-form-urlencoded` body is
not read (`req.body` is undefined) — the form parser was removed in #415, having taken 100 KB from
any caller beside the 64 KB promise above. **`/api/auth/*` (Better Auth) is held to the same 64 KB
(#416)**, though it is mounted before the parsers and reads its own body: better-call's node adapter is given
no size limit, so before #416 an anonymous body there was unbounded. A request declaring a
`Content-Length` over 64 KB, or sending a chunked body that passes it, answers the same `413` envelope; a
body within the cap reaches Better Auth as the raw stream it always did. That last case is bounded by
Node's HTTP framing (llhttp: the body ends at its declared `Content-Length`), not by our code; a chunked body is
decoded with its declared charset and `Content-Encoding`, the cap applying to the decoded size, and an unknown
charset is `415`, not a guess.

**423 vs 409 — two distinct concurrency signals.** A **409** is a per-row
lost-update / uniqueness clash (the optimistic `version` guard) — refetch and
retry. A **423** (`code: "LOCKED"`) is the plan **edit-lock** coordination layer
(ADR-0028): someone else holds the single-editor "pen", or the caller's lease was
taken over / expired. The specific condition is a `reason` in `details`:
`PLAN_EDIT_LOCK_REQUIRED` (a structural write without the pen),
`PLAN_EDIT_LOCK_HELD` (acquire/take-over refused — held, or grace not yet
elapsed), `PLAN_EDIT_LOCK_LOST` (the caller's lease was stolen or expired). See
the edit-lock endpoints and the gated-write note below. (Separately, a **409** on
`POST …/edit-lock/handoff` is a state-precondition clash — "no one has requested
control" — not a lock/version conflict; it reads the same "conflicting state" 409
as e.g. restoring a child whose parent is still deleted.)

**A create under a parent answers 404 if the parent was deleted while it ran.**
`POST …/clients/:clientId/projects`, `POST …/projects/:projectId/plans` and the XER import commit
(`POST …/projects/:projectId/interchange/commit`) read the parent, then lock it in the transaction that inserts
(`docs/TECH_DEBT.md` #531). A parent deleted between the two is `404` ("Project not found." /
"Client not found.") and nothing is created; a parent deleted after the lock waits for the create
and then sweeps the new row with its siblings. The OpenAPI 404 on each create says so.

### Plan edit-lock (ADR-0028)

The single-editor "pen" lives under a plan as an `edit-lock` sub-resource. Reads
are open to any member (`plan:read`); acquire/heartbeat/release/hand-off need
`plan:acquire_lock`; request-control and withdrawing it need `plan:request_control`; immediate
override needs `plan:override_lock` (Org Admin).

| Method | Path                                  | Notes                                                                    |
| ------ | ------------------------------------- | ------------------------------------------------------------------------ |
| GET    | `…/plans/:planId/edit-lock`           | Lock status (state, holder, requestedBy, capability flags).              |
| POST   | `…/plans/:planId/edit-lock`           | Acquire/renew; `{ takeover: true }` steals per server policy · 423 held. |
| POST   | `…/plans/:planId/edit-lock/heartbeat` | Renew the holder's lease · 423 `PLAN_EDIT_LOCK_LOST`.                    |
| POST   | `…/plans/:planId/edit-lock/request`   | Register a peer request-control (no transfer).                           |
| DELETE | `…/plans/:planId/edit-lock/request`   | Withdraw your own pending request · 200 + status, idempotent.            |
| POST   | `…/plans/:planId/edit-lock/handoff`   | Holder hands the pen to the requester · 409 if none pending.             |
| DELETE | `…/plans/:planId/edit-lock`           | Release (holder) / force-release (override) · 204, idempotent.           |

**Gated writes.** The structural write endpoints — activity
create/update/delete/restore, `…/activities/positions`, `…/activities/parents`,
`…/activities/placements`, `…/activities/codes`, `…/activities/bulk-delete`, `…/activities/restore-batch/:batchId`, code type and value create/update/delete/restore, dependency
create/update/delete, cross-plan dependency create/delete (on the **successor**
plan), and `…/schedule/recalculate` — additionally require holding the pen and
return **423 `PLAN_EDIT_LOCK_REQUIRED`** otherwise (distinct from the 409 version
clash). The Contributor progress path (`…/activities/:id/progress`), the
`…/schedule/recalculate-after-progress` that follows it, all reads,
and plan-metadata `PATCH …/plans/:id` are **not** pen-gated.

The write-gate is **behind a staged-rollout flag** `PLAN_EDIT_LOCK_ENFORCED`
(default off): the lock mechanism ships inert so it never breaks the existing
(flag-on) activities-table / dependency-editor / recalculate flows, which don't
acquire a lock yet. Ops enable it only once the front end acquires the pen across
every editing entry point (edit-lock M2/M3).

### The planning surface: placement, not mode (one-planning-surface)

ADR-0033 split a plan into `EARLY` (computed-earliest) and `VISUAL` (hand-placed). That split is
**gone**, and three parts of the contract move with it.

**`schedulingMode` is removed from the plan DTOs, and a caller naming it gets a `422`.**
`ValidationPipe` runs with `forbidNonWhitelisted`, so `POST …/projects/:projectId/plans` and
`PATCH …/plans/:planId` both refuse the field rather than dropping it. The difference is the point:
a silently-ignored field would let an old client go on "setting the mode" for ever, succeeding, and
changing nothing. The refusal is total — nothing is created on the create path, and no version is
burned on the update path, because the write never reaches the service. `PlanResponseDto` no longer
carries the field either.

**A placement is `visualStart`, and where a bar is drawn is `visualEffectiveStart` /
`visualEffectiveFinish`.** The two are not the same field and a client must not substitute one for
the other: the first is the planner's input, the second is what the engine's second pass produces
after pushing successors and applying the data-date floor. Clearing a placement is
`visualStart: null` through the minimal placement PATCH; there is no mode to consult and no implicit
constraint written anywhere. `PATCH …/plans/:planId/activities/placements` (documented under **Batch
mutations**) is the plural form.

**A finish milestone's dates mean the END of their day** (ADR-0155). For a `FINISH_MILESTONE`, every
date a client sends (`visualStart`, `constraintDate`, `secondaryConstraintDate`, the external dates)
is read as the end of that day, and every date it reads back (`earlyStart`/`Finish`,
`lateStart`/`Finish`, `visualEffective*`) is the day that closes at its instant. After a task ending
Friday, a finish milestone reads Friday, and sending that Friday as its placement is not a conflict.
Every other activity type, and every actual date, is unchanged.

**A type change keeps a zero-duration activity's instant** (ADR-0162 decision 3). When an activity's
**stored** duration is 0 and `PATCH …/activities/:activityId` changes its `type` into or out of
`FINISH_MILESTONE`, each of `visualStart`, `constraintDate`, `secondaryConstraintDate`,
`externalEarlyStart` and `externalLateFinish` that is stored **and not in the request** is moved one
**calendar** day — earlier into `FINISH_MILESTONE`, later out of it — so the activity keeps its
instant, its successors and its float. The response carries the moved values. So a request that
sends only `type` can rewrite up to five stored dates; that is the point, and it is the only case
in which it happens:

- a date **sent** in the same request, including an explicit `null`, is read in the new type's
  convention and is not moved (you typed it for the new type);
- a type change that does not cross the convention (`TASK` ↔ `START_MILESTONE`, say), a non-zero
  stored duration, or a stored `null` moves nothing;
- the rule keys on the **stored** duration, so `{type: 'TASK', durationDays: 5}` on a finish
  milestone still moves its dates, and the new task starts at the milestone's instant;
- `expectedFinish` is never moved (inert at zero duration);
- the external-date ordering check (422 `EXTERNAL_FINISH_BEFORE_START`) runs on the values that will
  be persisted, moved ones included.

It applies to every other type (`TASK`, `START_MILESTONE`, `HAMMOCK`, `LEVEL_OF_EFFORT`,
`WBS_SUMMARY`, `RESOURCE_DEPENDENT`). The instant is guaranteed kept for the first three only: a level
of effort takes its position from its span, a summary from its branch, and a resource-dependent
activity from its driving resource's calendar, none of which a type change keeps.

**A `type` change into or out of `WBS_SUMMARY` is rejected against ADR-0038, not silently accepted**
(`docs/TECH_DEBT.md` #396). `PATCH …/activities/:activityId {type}` away from `WBS_SUMMARY` while
the activity still parents an active (non-deleted) child is a **422 `PARENT_NOT_SUMMARY`**, naming
the count — the same reason `assertValidParent` throws when a child's own `parentId` is pointed at a
non-summary, read here from the parent's side instead. A `type` change into `WBS_SUMMARY` while the
activity still names an active dependency (as predecessor or successor) is a **422
`SUMMARY_HAS_NO_LOGIC`**, naming the count — the same reason a dependency `create()` throws when a
NEW link targets a summary endpoint (ADR-0035 §24). Move or remove the children, or the links, first;
neither check applies when `type` is unchanged, or the destination type isn't `WBS_SUMMARY` on either
end of the change.

**`resourceAssignmentCount` is counted for zero-duration tasks only** (ADR-0162 decision 6). Every
activity read, list and write response carries it. For a `TASK` whose stored duration is 0 it is the
number of **live** resource assignments the activity holds — an assignment counts when neither it
nor its resource is soft-deleted, the rule the health report and the staff diagnostics use. For every
other activity it is `null`, and `null` means exactly "not counted for this row type", never "none".
Its one reader is **Make milestone**, which applies to zero-duration tasks alone and is offered only
at `0`, because a milestone does no work. It is derived on read from one grouped query per response
(none when the page holds no zero-duration task) and is never stored, so a client re-reads the
activities after it assigns or unassigns a resource. Counting every row failed its cost
condition on a single-tenant plan (`docs/specs/zero-duration-task/m0-measurement.md`, "M4-T1"). The
guest share DTO does not carry it.

**Two engine-owned read fields carry what a placement costs:**

| Field                  | On             | Meaning                                                                                                                                                                                      |
| ---------------------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `remainingFloat`       | activity reads | Whole working days of slack left **from where the bar is placed** — `totalFloat − visualDriftDays`, subtracted in minutes and rounded once on the server. Equals `totalFloat` when unplaced. |
| `visualConflictReason` | activity reads | `EARLIER_THAN_LOGIC` (placed before the earliest feasible start) · `LATER_THAN_BOUND` (the placed finish overran an `SNLT`/`FNLT`/`MSO`/`MFO` ceiling) · `null`.                             |

`visualConflict` survives as `visualConflictReason !== null`, with a database CHECK refusing a row
where the two disagree — **read the reason wherever the sentence or the mark differs by direction**.
Never derive `remainingFloat` client-side from `totalFloat − visualDriftDays`: the difference of two
roundings is not the rounding of the difference, and minutes are persisted for neither input.

**A summary's and a level-of-effort's duration is engine output** (ADR-0197). Every activity read
and the guest share read carry two further fields:

| Field                    | On                         | Meaning                                                                                                                                                                                            |
| ------------------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `derivedDurationMinutes` | activity reads, guest read | Working minutes the derived span of a `WBS_SUMMARY` or `LEVEL_OF_EFFORT` covers, counted by the engine on the activity's own calendar (the plan's when it has none). `null` otherwise — see below. |
| `derivedDurationDays`    | activity reads, guest read | The same, rounded to whole days on the row's day factor — lossy, as `durationDays` is beside `durationMinutes`.                                                                                    |

Both are `null` for every other type, for a summary with no children, for a level-of-effort with no
resolvable span (`loeNoSpan`), and until a recalculation has written them; a summary of milestones
only is a real `0`. The server withholds a stored value from a row whose type is no longer one of
the two, so a type change is never read as a duration before the next recalculation clears it. They
are never accepted on a write and never change `durationMinutes`, which stays the planner's input.

### Baseline variance basis (`placement-baseline-variance`, amending ADR-0025)

`GET …/plans/:planId/baselines/variance`'s `meta.basis: 'PLACED' | null` names which dates the read
compared. `null` only when `meta.baselineId` is `null` (no active baseline — nothing was compared;
nothing is guessed).

- **`PLACED`**: the frozen `placedStart`/`placedFinish` (where the bar sat at capture) against the live
  `visualEffectiveStart`/`visualEffectiveFinish` (where it is drawn now, ADR-0148). A bar that has
  genuinely moved reads as moved; removing a binding constraint and placing the bar exactly where
  the constraint held it does not read as movement, because neither side has changed.

`PLACED` is the only value since 1.1.0. The `NETWORK` basis (the frozen `baselineStart`/`baselineFinish`
against the live `earlyStart`/`earlyFinish`) existed for a baseline captured before placement capture,
and a 1.1 database holds none (ADR-0215 D6; see the removal record above).

`baselineStart`, `baselineFinish`, `currentStart`, `currentFinish` and the start/finish variance
fields are on `meta.basis`; the field names do **not** change with the basis (a field named "early"
holding a placed date would be the silent redefinition ADR-0148 refused elsewhere).
`currentTotalFloat`, `baselineTotalFloat` and `floatVarianceDays` are total float — no baseline has
ever frozen remaining float.

**Float is compared in minutes** (`#318`, ADR-0214). `floatVarianceMinutes` is `current − baseline`
total float in working minutes, exact; `floatVarianceDays` is that figure converted once on the baseline's
frozen `hoursPerDayMinutes`, the same factor the start and finish variance use. **Both are `null`, never
`0`**, when the activity is not in the baseline, was removed, or either side's float was never calculated.
The two float columns are one fact (`total_float` and `total_float_minutes` are null together, a CHECK on
`activities` and on `baseline_activities`), so a float with days and no minutes does not exist. The minutes
are never rescaled: they cannot be recovered from a rounded day.

**The plan's finish against the baseline's** (ADR-0025 Amendment 5). `meta.baselineProjectFinish` is the
latest frozen `placedFinish` (falling back to the row's frozen early `baselineFinish` where it has none) over every row of the active baseline; `meta.currentProjectFinish` is the latest
`COALESCE(visualEffectiveFinish, earlyFinish)` over the plan's live activities (the same fallback, so both sides are on one basis), the same value the schedule
summary's `projectFinish` states; `meta.projectFinishVarianceDays` is their difference in **working days** on the
plan calendar and the baseline's frozen `hoursPerDayMinutes`, positive = later. It is the plan's finish, not
`meta.worstFinishSlipDays` (the largest single activity's), so an activity added or removed since capture moves it.
A slip under half a working day reads `0`. All three are `null` with no active baseline, and the days are `null`
when either finish is. An older API image omits all three, which a client reads as `undefined` (no slip).

`GET …/baselines` and `GET …/baselines/:baselineId` expose the discriminator directly:
`BaselineSummary.placementSnapshotLevel` is `FULL` (the only value since 1.1.0), and each snapshot row's
`placedStart`/`placedFinish`/`visualStart` are null only for an activity nothing had calculated at capture.

`BaselineSummary.swimlaneSnapshotLevel` is the same kind of discriminator for swimlanes (swimlanes
M1-T1b, ADR-0025's sixth amendment): `FULL` on every baseline since 1.1.0 (`NONE` was removed). A capture freezes the plan's swimlane source and level, each activity's
own swimlane, and a verbatim copy of its lane rows for every basis (the organisation export carries all
of it: `baselines`, `baseline-activities` and `baseline-activity-swimlane-lanes`). Read the level, never
the absence of lane copies: a plan nobody laid out freezes none and is still `FULL`.

`BaselineSummary` does not carry the code half, but every capture records it (P6 activity codes M4):
`code_snapshot_level` is `SWIMLANE_TYPE` on **every** capture, and a plan whose source is
`ACTIVITY_CODE` also freezes `swimlane_code_type_id` and, per activity, `code_value_id` (the stored
assignment of that code **verbatim**, a soft-deleted value too), `code_lane_index` and
`code_lane_updated_at` (the activity's code lane for that code and value, both `NULL` when it was never
placed there). Under any other source the three activity columns are `NULL` and that is complete. The
organisation export lists the three activity columns since format 2.3; `code_snapshot_level` is not
exported since 3.0 (it has one value).

### Earned Value planned-value basis (`ev-placed-planned-value`, amending ADR-0042)

`GET …/plans/:planId/schedule/earned-value` phases Planned Value on **one basis per read**, chosen
and the response does not name it. The same rule as variance above, with one difference: there is no
`null` case, because the live-budget fallback always phases on something.

- **Placed** — the frozen `placedStart`/`placedFinish` from the active baseline, and the live
  `visualEffectiveStart`/`visualEffectiveFinish` (ADR-0148) for an activity the baseline does not hold, or
  holds without a placed date, and for a plan with no active baseline. It never falls back to an early date.
  It is the only basis since 1.1.0; the early-date basis for a baseline that recorded no placement was
  removed (ADR-0215 D6).

**An activity's last day is planned.** Every finish above is the inclusive display date (ADR-0023),
so Planned Value phases to the end of that day: a Monday-to-Friday UNIFORM activity is 20% at the end
of Monday, 80% at the end of Thursday and 100% only at the end of Friday, and a data date on the
Friday itself reads 80%. END accrual likewise recognises the cost once the last day has closed
(`docs/TECH_DEBT.md` #425). Before this, the read counted Monday to Thursday and reached 100% a day
early.

`pv`, `sv` and `spi` follow the basis, and so do `eac`, `etc` and `vac` under
`eacMethod = CPI_TIMES_SPI` (the only method that reads SPI). `bac`, `ev`, `ac`, `cv`, `cpi` and
`tcpi` read no date and do not change. A plan with no placement reads byte-identically on either
basis. The resource histogram reads the placed dates too (below).

**Revision comparison states which dates it compared — `datesBasis`** (`#405` (a), ADR-0025
Amendment 3), on both routes and always present: `PLACED`, the frozen `placedStart`/`placedFinish` against
the live effective-Visual span, so a bar moved by placement alone is a move (`REDATED`, the ghosts, the moved
rows' `from`/`toStart` and `from`/`toFinish`, and the completion's finish dates). It is the only value since
1.1.0: `NETWORK` (earliest dates on both sides, when any baseline side predated placement capture) and the
`placementNotAssessableReason` field that reported that case were removed (ADR-0215 D6). It sits in `data` (the
revision comparison has no `meta`) and is deliberately named `datesBasis` rather than `basis`, which is the
variance read's `meta.basis`. The moved rows (`criticalPath.entered` and `.left`) name those four dates
`fromStart`, `toStart`, `fromFinish` and `toFinish`; the former `fromEarlyStart`, `toEarlyStart`,
`fromEarlyFinish` and `toEarlyFinish` were removed (see "Deprecated fields" above). Criticality and float stay
network quantities. The live side reads `visualEffectiveStart`/`Finish` and falls back to the early date for a
row that has none; that fallback is kept rather than proved unreachable, because nothing here establishes that
a live row always carries an effective-Visual span.

**Float on the revision comparison is compared in minutes and shown on one frame** (`#318`, ADR-0214),
on both routes. Each moved row (`criticalPath.entered` and `.left`) carries `fromTotalFloatMinutes`,
`toTotalFloatMinutes` and `floatMovementMinutes` (`to − from`, exact), and its `fromTotalFloatDays`,
`toTotalFloatDays` and `floatMovementDays` are those minutes as whole days on **`dayFactorMinutes`** (the
earlier revision's plan working day, the factor the completion movement is measured on). Each is `null`
where its minutes are, **even when that side's float was calculated in days**: a side with no minutes
reads `null` days, and an activity whose float was never calculated is never `0`. The rows are ordered by `floatMovementMinutes`. The
`CRITICALITY` change-list class lists an activity when its `isCritical` flipped or its float in whole days
on `dayFactorMinutes` differs, both sides holding a float; its labels read `float 2 d (16 h)`,
`critical · float 0 d (0 h)` or `float unknown`. A day-length edit that moves no date therefore moves no
float and lists nothing.

### Removed in 1.1.0: the placement migration report

`GET …/plans/:planId/placement-migration` **no longer exists** and answers 404 from the router. It
listed the constraints a one-time SQL migration had converted into hand-placements on a database
upgraded from before that migration; the 1.1 image starts from a new database
([ADR-0215](adr/0215-a-fresh-start-is-a-new-database-and-the-image-refuses-the-old-one.md) D6), so
there is nothing for it to report, and its table `placement_migrations` is gone. This is a
**one-time exception** to the 1.0 promise, taken with the same decision as the organisation export's
format 3.0 (`ORGANISATION_EXPORT_FORMAT.md`), which dropped the `records-placement-migrations` file
with it. The 1.0 behaviour is at tag `api-v1.0.0`.

### Cross-plan dependencies (ADR-0045)

A **live cross-plan dependency** is an inter-project logic edge whose predecessor
and successor activities live in **different plans of the same organisation**
(inter-project M2). It is a sibling of the intra-plan dependency, kept on its own
resource because it carries **two** plan ids and is derived above the pure engine
(never fed to it). Create is **org-scoped** (not nested under a plan): both plan
ids are derived server-side from the two endpoint activities, so a caller only
supplies the endpoint ids. Listing reuses `dependency:read`; create/delete need
the dedicated **`dependency:link_cross_plan`** (Planner + Org Admin) and hold the
pen on the **successor** plan (the edge's home).

| Method | Path                                               | Notes                                                                                      |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| POST   | `…/cross-plan-dependencies`                        | Link two activities across plans · 422 `CROSS_PLAN_SAME_PLAN` · 409 cycle/duplicate · 423. |
| GET    | `…/cross-plan-dependencies/:id`                    | Fetch one (org-scoped, anti-IDOR 404).                                                     |
| DELETE | `…/cross-plan-dependencies/:id`                    | Soft-delete · 204, pen on the successor plan.                                              |
| GET    | `…/plans/:planId/cross-plan-dependencies`          | The plan's **incoming** cross-plan links (cursor-paginated).                               |
| GET    | `…/activities/:activityId/cross-plan-dependencies` | An activity's links, **both directions** (cursor-paginated).                               |

Anti-IDOR is uniform: a foreign, other-org, or deleted endpoint id is an
indistinguishable **404**. The programme graph is a **plan-level DAG** — a create
that would close a cycle between two plans is rejected **409
`CROSS_PLAN_CYCLE_DETECTED`** (N30), a same-plan edge is **422
`CROSS_PLAN_SAME_PLAN`** (N31), and a duplicate `(predecessor, successor, type)`
is **409 `DUPLICATE_CROSS_PLAN_DEPENDENCY`** (N33). Concurrent mirror creates are
serialised by an **org-scoped advisory lock** so exactly one wins.

**What the downstream bound is derived FROM changed in one-planning-surface
M-H.** The derivation (ADR-0045 §2) folds an upstream predecessor's persisted
dates into the successor's ADR-0043 external instants; it now reads that
predecessor's **placed** span — the effective-Visual start/finish the engine
writes for every activity — rather than its computed **earliest**. A programme
interfaces on where the upstream work is planned to happen, so an upstream bar a
planner has hand-placed moves the interface; before the collapse of the
`EARLY`/`VISUAL` split there was no single column that meant that. The **backward**
direction is deliberately unchanged and is **not** the mirror of this: it reads the
**downstream successor's** computed late start/finish to bound the upstream
predecessor's `externalLateFinish`, because the latest a network tolerates is a
statement about float and a hand-placement is not an input to that question — there
is no such thing as a placed late finish. The pure engine still never sees a cross-plan edge — `computeSchedule`'s
arguments are assembled the same way and the change is entirely in which persisted
column feeds them.

**Both recalculate routes carry it.** The derivation runs inside **ordinary**
single-plan recalculation whenever the plan has any active cross-plan edge, so
`POST …/plans/:planId/schedule/recalculate` is affected as well as
`…/recalculate-programme`. A plan with no cross-plan edges is unaffected in
either route, and no request or response shape changes.

**The weekly update.** `PATCH …/plans/:planId/activities/progress` saves up to 500 progress reports at once, all or
nothing: `{ reports: [{ id, version, percentComplete, … }], dataDate?, planVersion? }`. Each row follows the rules of
`PATCH …/activities/:id/progress`, and a refusal also names `details.activityId`. It needs `activity:update_progress` and
no pen; `dataDate` moves the plan's data date in the same transaction, needs `plan:update` and `planVersion`, and is
audited like any other data date change. A conflict says `PLAN_CHANGED` or `STALE_VERSION`. `meta.warnings` is as for a
single report, with an `activityId` on each.

**After a progress report.** `POST …/plans/:planId/schedule/recalculate-after-progress` does what
`…/schedule/recalculate` does and returns the same summary, for whoever may report progress
(`activity:update_progress`, so a Contributor) and **without the pen**. It writes only the engine's own
columns and bumps no row's `version`. A plan's `scheduleComputedAt` says when it was last calculated, so a
client with the plan open can tell that somebody else's report has moved the dates.

**Near-critical is five working days of the activity's own calendar** (#522, 2026-10-19).
`isNearCritical` is `0 <` total float `≤ 5` working days, where a working day is the hours-per-day
(ADR-0068) of the calendar the activity is scheduled on, the same factor its float is shown in. It
was a fixed 7,200 working minutes before, which made the band 15 working days on an eight-hour
calendar. The flag and `nearCriticalCount` are **persisted by recalculation**, so a plan keeps its
old flags until it is next recalculated; the member and guest reads return the same value.

**The lag is working minutes on its lag calendar, and the dates match one plan** (#385,
2026-09-26). A cross-plan link's lag is stored and applied exactly as an in-plan lag is: `lagDays`
is converted on write to working minutes on the **lag calendar**, and every read divides by the
same calendar's hours-per-day. Until this release it was stored as `lagDays × 1440` whatever the
calendar, so on an eight-hour calendar a one-day lag meant three working days; a migration
re-encoded every stored link. The lag calendar resolves as for an in-plan link, with one
difference two plans force: **`PROJECT_DEFAULT` is the successor activity's plan's calendar**, in
both directions (the link's home plan). `PREDECESSOR` and `SUCCESSOR` are that endpoint's
scheduling calendar, inheriting from **its own** plan; `TWENTY_FOUR_HOUR` is elapsed time.

- **`lagDays`** (request and response): signed whole working days on the lag calendar, rounded
  from the stored minutes on read.
- **`lagMinutes`** (response only): the stored working minutes. A cross-plan link **cannot be
  created with `lagMinutes`** — the request accepts whole `lagDays` only, so no sub-day cross-plan
  lag can be written.

The derived bound is now the engine's own link arithmetic on absolute instants: the lag walks working
time on its calendar, FF/SF durations walk the successor's own calendar, and a Level-of-Effort endpoint
contributes no bound (and is not counted as a never-calculated upstream). A recalculation persists the
placed and late instants each activity is dated from (ADR-0212), and a cross-plan link reads them, so a
downstream plan's dates equal the dates the same link gives inside one plan, including at a milestone next
to weekend work and at work finishing mid-day. A remote plan with no current instants is read as its dates
were before: an upstream finish is the end of its day. **Linked plans' dates change**: most downstream
plans move earlier, and upstream plans regain float, and every linked plan is recalculated once, upstream
first, when the API starts. Residuals, documented and not fixed: a hand-placed upstream bounds its
downstream on its placed dates in both passes (ADR-0148 M-H), and a finish milestone on a different
calendar from the plan keeps the upstream plan's own float basis (ADR-0212 D7).

### Cross-plan revision comparison

`GET …/cross-plan-revision-compare` compares a revision of **one plan** against a
revision of **another** in the same organisation. It exists because an import
always targets a **new plan** (ADR-0050), so a re-issued P6 file arrives as a
sibling plan and not as a baseline — and the plan-nested
`…/plans/:planId/schedule/revision-compare`, which correlates on `activityId`,
has nothing to say about two plans whose UUIDs name nothing in common.

**Org-scoped, not plan-nested**, for the reason stated above for cross-plan
dependencies: a route carrying **two** plan ids has no honest `:planId` segment.

| Method | Path                            | Notes                                                                              |
| ------ | ------------------------------- | ---------------------------------------------------------------------------------- |
| GET    | `…/cross-plan-revision-compare` | `fromPlanId`, `toPlanId` (required) · `from`, `to` (UUID or `live`) · `include[]`. |

`include` is **repeated**, not comma-joined: `?include=changes&include=ghosts`. A comma-joined value
is read as one value, is not in the vocabulary, and is rejected with **422** — the same shape the
plan-nested route accepts. Stated here because it lived only in an inline comment and a test until
the M4 api review asked where a caller was supposed to learn it.

**Matched on `code`, exactly** — no case folding, because
`uq_activities_plan_code` is a case-sensitive btree and folding would manufacture
a collision the product permits. A duplicate code within one plan is not a case
this handles but one the **database refuses**, and an API e2e case asserts that
index still exists rather than trusting it.

**Read `correlation` first.** It reports `matched`, `fromUnmatched`,
`toUnmatched`, `fromUncoded`, `toUncoded` — every count including the zeroes,
because a missing count is indistinguishable from a zero one — plus the rows
themselves, capped with their true totals. `uncodedRows` carries both sides
within **one** cap, and that cap is **split** between them rather than filled
from the old side first: a side with more than the cap of uncoded rows can never
crowd the other out entirely, and a side that cannot fill its half yields the
remainder. The rows exist so a reader can SEE what was left out, which an
all-one-side sample defeats (`docs/TECH_DEBT.md` #263(f)). An activity present on one side only
is reported as added or removed, and cross-plan that is **indistinguishable from
a re-code**; an uncoded row is in **neither** set, because the product does not
know which it is.

**Every activity id resolves in `toPlanId`, the anchor** — the plan the reader
has open. A row that exists only in the other plan carries a **null**
`activityId`, and a client omits its activation control rather than shading it
(ADR-0082): the action does not apply to the object.

Refusals and their reasons:

- **404** — the organisation, either plan, or either revision, **uniformly**. A
  baseline of the **other** plan named on the wrong side is a 404 too: each
  revision is resolved against its own plan, and a 403 would confirm the id names
  a real row somewhere.
- **422 `CROSS_PLAN_SAME_PLAN`** — both sides name one plan. Not a silent
  success: the two routes correlate on **different keys**, so a re-coded activity
  reads as `RECODED` on the plan-nested route and as removed-plus-added here.
- **200 `notAssessableReason: NO_COMMON_CODES`** — the two plans share no code.
  A 200 and not a 4xx: the question was well formed and the answer is a fact
  about the data. No delta is returned, because running one would report every
  old activity as removed and every new one as added.

**No CPM computation.** Both sides are persisted columns, so `computeSchedule` is
not called, not imported and not reachable from this route's module graph, and
nothing is written, locked or pen-gated. That is a **stronger** sentence than the
critical-path test's ("computes read-only, persists nothing"); the two must not be
swapped. The route shares the **global** 100/60 s budget on a rule committed
before the measurement (≤ 250 ms p95 ⇒ the global budget stands); measured
215.2 ms p95 end-to-end at 2,000 activities per side.

### Programme recalculation (ADR-0045 §4)

`POST …/plans/:planId/schedule/recalculate-programme` (`schedule:calculate` —
Planner + Org Admin) recalculates the target plan's **upstream cross-plan
closure** — the plan plus every plan it transitively depends on over cross-plan
edges — in **topological order, upstream-first** (the target last), so the
target's derived inter-project bounds (the live cross-plan derivation, ADR-0045
§2) read fresh upstream dates. Each plan is recalculated with the **existing
single-plan recalc transaction** (its own advisory lock + pen), acquired in the
deterministic topological order (a stable lock order ⇒ deadlock-free). The **pure
engine is untouched**; a plan with **no** cross-plan edges recalculates just
itself (equivalent to `…/schedule/recalculate`). Each derived bound reads the
upstream predecessor's **placed** dates (see "Cross-plan dependencies" above),
which is why a fresh upstream recalculation is what the ordering buys.

Because the solve **writes** every plan in the closure, the default policy
(ADR-0045 Critical Question 3) is **fail-fast**: a pre-flight pass asserts the pen
on **every** closure plan _before any write_, collecting **all** blocked plans and
throwing a single **423 `PROGRAMME_PLANS_LOCKED`** (with the `blockedPlanIds`
list) if any is held by another editor — **nothing is written**. The `200`
response carries the per-plan summaries (in recalculation order) plus a programme
roll-up (`planCount`, and `crossPlanUpstreamMissingCount` — the summed **N32**
warnings for cross-plan edges whose upstream had never been calculated, which
contribute no derived bound and are never an error).

The solve is **synchronous and bounded**: the upstream closure is capped at **50
plans**; a larger programme rejects with **422 `PROGRAMME_TOO_LARGE`** (recalculate
a smaller sub-programme) rather than open an unbounded request. Lifting the cap is
the deferred background/queued-solve slice, not a bigger limit.

| Method | Path                                             | Notes                                                                                                                              |
| ------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `…/plans/:planId/schedule/recalculate-programme` | Recalculate the plan's upstream cross-plan closure in dependency order · 423 `PROGRAMME_PLANS_LOCKED` · 422 `PROGRAMME_TOO_LARGE`. |

### Notes (ADR-0046)

A **note** is an attributed, timestamped, plain-text entry (1–5000 chars, no
markdown) in an entity's thread — the "why" behind a schedule. v1 hangs off
**plans** and **activities** (the model extends to clients/projects later with no
rework). Notes are **org-scoped, audited, soft-deleted**, and cascaded/restored
with their parent by `HierarchyLifecycleService`. Reading needs **`note:read`**
(every member); writing needs **`note:create` / `note:update` / `note:delete`**
(**Contributor upward**, the `activity:update_progress` grant surface). Notes are
**non-structural**: writes are deliberately **NOT pen-gated** (no edit-lock, no
423). On create the caller sends **only `body`** — the organisation, entity type,
plan id (an activity note copies its activity's plan id) and activity id are all
derived server-side from the resolved parent. Threads are **newest-first**,
cursor-paginated.

| Method | Path                                    | Notes                                                                                                            |
| ------ | --------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| GET    | `…/plans/:planId/notes`                 | A plan's PLAN-type notes, newest-first (cursor-paginated). `note:read`.                                          |
| POST   | `…/plans/:planId/notes`                 | Add a note to the plan · 422 empty/whitespace-only or over-long body. `note:create`. **Not pen-gated.**          |
| GET    | `…/plans/:planId/notes/activity-counts` | Per-activity active-note counts for the plan (`ActivityNoteCount[]`), one grouped query (no N+1). `note:read`.   |
| GET    | `…/activities/:activityId/notes`        | An activity's notes, newest-first (cursor-paginated). `note:read`.                                               |
| POST   | `…/activities/:activityId/notes`        | Add a note to the activity · 422 bad body. `note:create`. **Not pen-gated.**                                     |
| PATCH  | `…/notes/:noteId`                       | Edit **your own** note (body + optimistic `version`) · 403 non-author · 409 stale · 422 bad body. `note:update`. |
| DELETE | `…/notes/:noteId`                       | Delete **your own** note (soft) · 204 · 403 non-author. `note:delete`.                                           |

Anti-IDOR is uniform: a foreign, other-org, or deleted parent or note is an
indistinguishable **404**. Edit/delete are additionally constrained to the note's
**author** (`created_by === principal.userId`) — the permission alone is not
enough; anyone else is **403** (Org-Admin moderation of others' notes is out of
v1). The response carries `authorId`, the server-resolved `authorName` (or null),
and `edited` (true once the body has been revised).

### Swimlanes (swimlanes spec §4.12)

A **swimlane** is a labelled, contiguous band of lanes on a plan's diagram. This section covers the
hand-made set; where a plan's swimlanes come from, and how an activity is placed in one, are the
"Swimlane placement" subsection below. Reading
needs **`swimlane:read`** (every member); the writes need **`swimlane:create` / `update` / `delete` /
`restore`** (**Planner and Org Admin**) and are **structural**: each also needs the plan edit-lock pen
(**423**). A swimlane is plan content, so it is soft-deleted on its own, swept with its plan, and never
listed in Recently deleted.

| Method | Path                                            | Notes                                                                                                                                                                                        |
| ------ | ----------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/plans/:planId/swimlanes`                     | The plan's active swimlanes, `ORDER BY position, id`. Cursor-paginated; the default page is the 100-swimlane cap, so it is one page.                                                         |
| POST   | `…/plans/:planId/swimlanes`                     | `{ name, after? }` → 201 · 409 `SWIMLANE_NAME_TAKEN` · 422 bad name or `SWIMLANE_LIMIT` · 404 `after` not an active swimlane of this plan.                                                   |
| PATCH  | `…/plans/:planId/swimlanes/order`               | `{ order: [{ id, version }] }` naming every active swimlane once → 200 with the new order · 409 `STALE_VERSION` (stale version, or a short set) · 404 unknown or foreign id · 422 duplicate. |
| PATCH  | `…/plans/:planId/swimlanes/:swimlaneId`         | Rename: `{ name, version }` → 200 · 409 `STALE_VERSION` or `SWIMLANE_NAME_TAKEN`.                                                                                                            |
| DELETE | `…/plans/:planId/swimlanes/:swimlaneId`         | Soft delete → 204. Optional `?version=N` → 409 `STALE_VERSION`. Audited as `swimlane.deleted`.                                                                                               |
| POST   | `…/plans/:planId/swimlanes/:swimlaneId/restore` | → 200 · 409 `PARENT_DELETED` (plan still deleted) or `SWIMLANE_NAME_TAKEN` · 422 `SWIMLANE_LIMIT`. Audited as `swimlane.restored`.                                                           |

A **name** is trimmed, 1 to 80 characters, with no control characters, and unique among the plan's
active swimlanes **ignoring case** (a soft-deleted name does not block reuse). At most **100** active
swimlanes per plan, counted under the plan advisory lock. `organizationId` is never accepted: it is
copied from the plan, and an unknown property is a 422. Anti-IDOR is uniform: another organisation's
plan is a **404** before anything else; inside the organisation the role is checked next (**403**), and
then another plan's swimlane, a deleted one, or a missing plan is a **404**, answered before 423. The 409
message is fixed text and never echoes a stored name. Create, rename and reorder write no audit row
(the row is durably attributed); delete and restore do (ADR-0073).

#### Swimlane placement

**The plan.** `PATCH …/plans/:planId` gains **`swimlaneSource`** (`NONE`, the default · `MANUAL` ·
`WBS` · `ACTIVITY_CODE`), **`swimlaneWbsLevel`** (1 to 3) and **`swimlaneCodeTypeId`** (a code type
id). The three are one fact, resolved against the stored row and written together: WBS needs a level,
`ACTIVITY_CODE` needs a code type, and any other source has neither. Leaving WBS clears the level,
leaving `ACTIVITY_CODE` clears the type, a lone level on a WBS plan (or a lone type on a code plan)
moves it, and a level or type beside a source it does not belong to, a source without the one it needs
or a level outside 1–3 is **422** (`SWIMLANE_LEVEL_MISMATCH` for the level's pairing,
`SWIMLANE_CODE_TYPE_MISMATCH` for the type's). All three are on the plan response (`swimlaneCodeTypeId`
is `null` unless the source is `ACTIVITY_CODE`). They are presentation: changing them never makes the
plan read as edited since calculated and writes no `plan.settings_changed` row. **Structural**: a
write that carries any of them needs the pen (**423**); a rename on the same route does not.

**Choosing a code.** The code type must be a live code of this plan. Another plan's or organisation's
type, or an unknown id, is **404**, never told apart; a type of this plan that has been deleted is
**422 `SWIMLANE_CODE_TYPE_MISMATCH`**. The code must also have **1 to 100 values in use**: distinct
live values carried by live activities, WBS summaries not counted (a summary is never a member of a
swimlane, so a value only a summary carries would offer an empty band). Otherwise **422
`SWIMLANE_CODE_TYPE_INELIGIBLE`**, with `details: { reason, valuesInUse, limit }` so a client can say
how far over or under it is. The rule is checked when the source or the type **changes**; a request
that restates the stored pair is not refused because the count has since drifted past 100 (assigning a
value is never refused by the source, and the diagram draws what is in use). **Lock order:** a PATCH
carrying any of these fields takes the plan advisory lock first — it waits behind a recalculation, a
codes write or a code type's delete on the same plan, and the type's delete refuses to delete the
source type (**409 `CODE_TYPE_IS_SWIMLANE_SOURCE`**) — then the calendar guard when a calendar is
assigned in the same request, then re-reads the plan and locks the type. A PATCH with none of them
takes no lock.

**The activity.** `POST …/plans/:planId/activities` and `PATCH …/activities/:id` accept
**`swimlaneId`** (a swimlane id, or `null` for "No swimlane"). A swimlane that is unknown, deleted, of
another plan or of another organisation is **404**, never told apart. While the plan's source is
`WBS` the membership is the WBS tree's, so a `swimlaneId` that would change it is **422
`SWIMLANE_SOURCE_IS_WBS`** — the stored value is kept and ignored, so switching back restores it; a
`null` on create, or a value the activity already holds on update, is no write and is not refused.
Every activity response (single, list, and every batch write's answer) carries **`swimlaneId`** and
**`swimlaneLanes`**: `[{ basis, swimlaneId, summaryActivityId, wbsLevel, laneIndex, updatedAt }]`, one
entry per basis the activity has ever been placed against, loaded once per page. Exactly the columns
a basis names are set (`SWIMLANE` → `swimlaneId`; `WBS_SUMMARY` → `summaryActivityId`; `NO_WBS_SUMMARY`
→ `wbsLevel`; `NO_SWIMLANE` → none). An absent entry means "never placed there".

**The positions batch.** Each `PATCH …/plans/:planId/activities/positions` row may carry
**`swimlane: { swimlaneId?, laneIndex }`** — the activity's lane inside its swimlane, 0 to 10,000 —
instead of, or beside, the swimlane-free `laneIndex`. A row needs at least one of the two, so every
body that predates swimlanes is still valid. **There is no `basis`, and one is a 422**: the server
derives it — the swimlane the activity will be in (`SWIMLANE`, or `NO_SWIMLANE`) when the source is
`MANUAL`, the level-L ancestor summary (`WBS_SUMMARY`) or "No WBS group" at that level
(`NO_WBS_SUMMARY`) when it is `WBS` — and upserts one row per basis, which is why switching source
and back finds the old rows. `swimlaneId` in a row files the activity there as well (MANUAL only): a
uuid joins that swimlane, **`null` clears the membership ("No swimlane") and stores the lane against
`NO_SWIMLANE`**, and an omitted one leaves the membership as it is. A member whose stored swimlane
has been deleted is shown under "No swimlane", so an omitted `swimlaneId` writes its lane as
`NO_SWIMLANE` too (200, not 404) and leaves its `swimlaneId` untouched for a restore. A lane write
while the source is `NONE` is **422 `SWIMLANE_SOURCE_NONE`**; a named swimlane in WBS mode is **422
`SWIMLANE_SOURCE_IS_WBS`**, and while it is `ACTIVITY_CODE` a `swimlaneId` is **422
`SWIMLANE_SOURCE_IS_ACTIVITY_CODE`** ("set the activity's code to move it"; the stored value is
kept) — under a code source the lane is stored in `code_swimlane_lanes` at `(the source type, the
activity's live value of it)`, or `(type, null)` for none or a deleted value, never in
`activity_swimlane_lanes` and never in `laneIndex`; an unknown, deleted or foreign swimlane is **404** and, like any failed
row, nothing is written. The server writes exactly the rows it is sent: a client placing a
swimlane's unplaced members sends them in the same batch. A move into another swimlane, or out of
one with `null`, is recorded in the activity's history; a lane written inside the swimlane the
activity is already in is not.

### Codes (p6-activity-codes spec §4.7)

A **code type** ("Area", "Trade") is a plan's own classification, and a **code value** ("L1", "MECH") is
one of its choices, as in a P6 activity code. This is **not** the activity's `code` (its identifier,
P6's Activity ID). A type and its values belong to one plan; there is no organisation-wide library.
Reading needs **`code:read`** (every member); the writes need **`code:create` / `update` / `delete` /
`restore`** (**Planner and Org Admin**) and are **structural**: each also needs the plan edit-lock pen
(**423**). Types and values are plan content, so they are soft-deleted on their own and never listed in
Recently deleted. Values are flat in this release (no parent value).

| Method | Path                                                  | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------ | ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/plans/:planId/code-types`                          | The plan's live types, `ORDER BY position, id`, each with `valueCount` (its live values) and, **unless `?values=none`**, its live `values` (one query for the page). Cursor-paginated (`cursor` is a UUID, **422** otherwise); the default page is the 100-type cap. `?include=deleted` adds deleted rows, **403** without `code:restore`.                                                                                                                                                                                                                     |
| GET    | `…/plans/:planId/code-types/:codeTypeId/values`       | One live type's values, `ORDER BY position, id`, cursor-paginated: `limit` 1–1,000 (default 1,000, the per-type cap, so a live list is one page), `cursor` a UUID that must be a value this listing shows (live, or either state with `include=deleted`), **422** with `details.reason: CODE_CURSOR_UNKNOWN` otherwise rather than an empty page. `?include=deleted` adds the type's deleted values (paged, each with `deletedAt`), **403** without `code:restore`. **404** for a foreign, other-plan, deleted or unknown type, never told apart. `code:read`. |
| GET    | `…/plans/:planId/code-values?id=&id=`                 | Names values by id: **1–100 repeated** `id` (`?id=a&id=b`; a comma-joined list, none or 101 is **422**). Not paged. Each value carries `codeTypeName` and `codeTypeDeletedAt`. **Deleted values and values of deleted types are named** (the caller already holds the id); an unknown, other-plan or other-organisation id is absent from `data`. `code:read`.                                                                                                                                                                                                 |
| POST   | `…/plans/:planId/code-types`                          | `{ name }` → 201 · 409 `CODE_TYPE_NAME_TAKEN` · 422 bad name or `CODE_TYPE_LIMIT`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PATCH  | `…/plans/:planId/code-types/order`                    | `{ order: [{ id, version }] }` naming every live type once → 200 with the new order · 409 `STALE_VERSION` · 404 unknown or foreign id · 422 duplicate.                                                                                                                                                                                                                                                                                                                                                                                                         |
| PATCH  | `…/plans/:planId/code-types/:codeTypeId`              | Rename: `{ name, version }` → 200 · 409 `STALE_VERSION` or `CODE_TYPE_NAME_TAKEN`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| DELETE | `…/plans/:planId/code-types/:codeTypeId`              | Soft delete with its live values in one batch → 204. Optional `?version=N` → 409 `STALE_VERSION`. **409 `CODE_TYPE_IS_SWIMLANE_SOURCE`** while the plan's swimlanes are made from it. Audited as `code_type.deleted`.                                                                                                                                                                                                                                                                                                                                          |
| POST   | `…/plans/:planId/code-types/:codeTypeId/restore`      | → 200 with the type and the values its delete took · 409 `PARENT_DELETED` (plan still deleted) or `CODE_TYPE_NAME_TAKEN` · 422 `CODE_TYPE_LIMIT`. Audited as `code_type.restored`.                                                                                                                                                                                                                                                                                                                                                                             |
| POST   | `…/plans/:planId/code-types/:codeTypeId/values`       | `{ shortCode, description? }` → 201, last in order · 409 `CODE_VALUE_TAKEN` · 422 bad field or `CODE_VALUE_LIMIT`.                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| PATCH  | `…/plans/:planId/code-types/:codeTypeId/values/order` | `{ order: [{ id, version }] }` naming every live value of the type once → 200 · 409 `STALE_VERSION` · 404 · 422 duplicate.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| PATCH  | `…/plans/:planId/code-values/:codeValueId`            | `{ shortCode?, description?, version }` (`description: null` clears; nothing to change is 422) → 200 · 409 `STALE_VERSION` or `CODE_VALUE_TAKEN`.                                                                                                                                                                                                                                                                                                                                                                                                              |
| DELETE | `…/plans/:planId/code-values/:codeValueId`            | Soft delete → 204; optional `?version=N`. Audited as `code_value.deleted`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| POST   | `…/plans/:planId/code-values/:codeValueId/restore`    | → 200 · 409 `PARENT_DELETED` (the plan **or the type** is deleted; the message names which: "Restore Area first.") or `CODE_VALUE_TAKEN` · 422 `CODE_VALUE_LIMIT`. Audited as `code_value.restored`.                                                                                                                                                                                                                                                                                                                                                           |

A **type name** and a **short code** are trimmed, 1 to 80 characters, with no control characters; a
**description** is null or 1 to 255 (a blank one is stored as null). A name is unique among the plan's
live types, and a short code among the type's live values, **ignoring case** (a deleted one does not
block reuse). At most **100** live types per plan and **1,000** live values per type, counted under the
plan advisory lock; the 422 says what to do ("Delete one you no longer use first."). `organizationId`
is never accepted: it is copied from the plan, and an unknown property is a 422. Anti-IDOR is uniform:
another organisation's plan is a **404** before anything else; inside the organisation the role is
checked next (**403**), and then another plan's type or value, a deleted one, or a missing plan is a
**404**, answered before 423. A 409 on a name echoes only the name the caller sent. Create, rename,
edit and reorder write no audit row; delete and restore do (ADR-0073). Deleting a **value** is allowed
while it is in use: the activities that carry it read as having no value, and restoring it brings them
back. Deleting a **type** takes its values in the same batch, and a restore brings back exactly those.

**Setting a value on an activity** is an ordinary activity write. `PATCH …/plans/:planId/activities/codes`
takes `{ activities: [{ id, version, codes: [{ codeTypeId, codeValueId }] }] }`: one to 2,000 activities,
each with the `version` it was read at, and for each the types it means to touch (a type at most once;
`codeValueId: null` clears it, and the field is required, so a typo is never a silent clear). It needs
**`activity:update`** and the pen, takes the plan advisory lock, locks the activities in id order and
the named types and values `FOR SHARE`, and is **all or nothing**: a stale version is **409
`STALE_VERSION`**, an unknown or other plan's activity, type or value is **404** (never told apart), a
value of another type of the plan is **422 `CODE_VALUE_WRONG_TYPE`** ("That value does not belong to
Area."), a deleted value is **422 `CODE_VALUE_DELETED`**, and a repeated activity or type is **422
`DUPLICATE_CODES_ACTIVITY_ID`** / **`DUPLICATE_CODES_TYPE_ID`**. Every named activity's `version` moves,
and the answer is the activities at their new versions with `codes`. The write is not a schedule input,
so computed dates are not made stale. The activity's history records a **`code:<codeTypeId>`** item
holding `{ from, to }` as code **value ids** (`null` for none) under scope `DEFINITION`, one entry per
activity sharing a `batch`.

**Lanes with a codes write (M4-T1).** While the plan's swimlanes come from a code, the same body may
carry **`lanes: [{ id, version, laneIndex }]`** (0 to 2,000, `laneIndex` 0 to 10,000) and
**`lanesCodeTypeId`** (required with `lanes`). Each lane is stored at the basis the activity holds
**after** the write, derived on the server: `(lanesCodeTypeId, the activity's value of it)`, or
`(type, null)` for none or a deleted value. A row in `lanes` that is not in `activities` is a
**lane-only** row: its codes are untouched but it is locked, version-checked and bumped like a mover,
and records no history (the history carries code changes only). The plan's source is re-read under the
plan lock and must be `ACTIVITY_CODE` with that type, or the write is **409
`SWIMLANE_SOURCE_CHANGED`** and nothing is written. Also **422**: an id twice in `lanes`
(`DUPLICATE_LANES_ACTIVITY_ID`), `lanes` without `lanesCodeTypeId` (`LANES_CODE_TYPE_REQUIRED`), an
id in both lists at two versions (`LANES_VERSION_DISAGREES`), and more than 2,000 activities in the
union (`CODES_BATCH_TOO_LARGE`); a single array over its own cap is a plain validation failure with no
`reason`. A stale lane-only version is **409 `STALE_VERSION`** and a foreign or
unknown id is **404**, never told apart. The answer carries the lane-only rows too. There is no
membership route.

**Create with codes (M4-T1).** `POST …/activities` takes **`codes`** (it then needs **`activity:update`**
as well as `activity:create`, since a code is an activity write): `[{ codeTypeId, codeValueId }]`,
0 to 100, a type at most once (**422 `DUPLICATE_CODES_TYPE_ID`**), each value live and of its type
(**422 `CODE_VALUE_WRONG_TYPE`** / **`CODE_VALUE_DELETED`**), an unknown or foreign type or value
**404**. The assignments are written in the create transaction, after the insert and before the
schedule-input stamp (types `FOR SHARE`, then values in id order), so a bar drawn in a code swimlane is
created in it; a create without `codes` issues no extra statement. No lane is written: an unplaced
activity has none, and the next positions batch or codes write stores it. A create that sent `codes`
answers with `codes`, and with `codeSwimlaneLanes` under a code source.

**The batch bound.** `maxItems: 2000` is not the real limit of `PATCH …/activities/codes`: the 512 KB
organisation body limit is, and a body with many types per activity reaches it first (about 4,000
entries). Send a selection, not a plan. **The type list at the caps is a large payload**: 100 types of
1,000 values is about 100,000 values and measured about 2.3 s (a typical 1,500 values, 45 ms). Its
default `limit` is 100, a deliberate exception to the repository's 20, because the cap makes the whole
set one page and a screen needs all of it; `m2-record.md` §9 has the figures.

**Reading values on demand (M3-T0).** The default nesting of `values` in `GET …/code-types` is kept for
compatibility (the seeder and the playbook read it) and **is not what a screen should use**: send
`?values=none` and read one type's values from `…/code-types/:codeTypeId/values` when that type is
opened, and name the ids an activity or a history line holds with `GET …/code-values?id=`. A screen
must not fan out one values request per type: the rate limit is 100 requests a minute per route
handler. `valueCount` counts **live values only, even with `include=deleted`**, and is sent with or without `values`; `m3-record.md` §1 has the measured costs. The
per-type page's default limit (1,000) is a second deliberate exception to the repository's page
sizes, for the reason above: a reorder must name every live value with its version.

**A plan's rows, 1,000 at a time.** `GET …/plans/:planId/activities` and `GET …/plans/:planId/dependencies`
take `limit` 1–1,000 (default 20, `PlanRowsQueryDto`), a deliberate exception to the repository's 100: a
client always reads a plan whole, and 22 pages for one reload of a 2,175-activity plan used up the limit of
100 requests a minute per route in four edits (app review area 3, finding 1).

**`codes` on the activity list.** `GET …/plans/:planId/activities`, the single-activity
`GET …/activities/:activityId` and the codes write add **`codes`**: `[{ codeTypeId, codeValueId }]` ordered by type id, loaded in one query per
page, or for the one activity on the single GET. A type the
activity has no value for has no entry, and a deleted value or type reads as no value. The key is
**absent, not empty, when the plan has no live code type**, so a plan that never used codes answers
exactly as before; once it has one, an activity with no value carries `[]`. **Every other activity
response omits `codes`**, so a client must not replace a cached activity's codes with a response that
has none. An External Guest never receives a code field.

**`codeSwimlaneLanes` (M4-T1)** is sent by the list, the single read, the codes write and a create
that sent `codes`, **only while the plan's swimlane source is `ACTIVITY_CODE`**, only for that source
type, and only the row at the activity's **current** basis: `[{ codeTypeId, codeValueId | null,
laneIndex, updatedAt }]`, at most one entry, `codeValueId: null` for no value or a deleted value, `[]`
for an activity never placed at its basis. **Absent, not empty, under any other source**, whatever
lanes the plan has stored. Rows for a basis an activity no longer has, and for every other type, stay
stored untouched (switching a source, or an activity's value, back finds its layout) but are not sent.
A client applies a lane only when its `codeValueId` equals the activity's current `codes` value of the
type (or both are null); a mismatch counts as unplaced. It is a **read projection, never a request
field**: lanes are written through the positions batch and the codes write's `lanes`. The codes
write reads it after its own upsert, in its transaction. Owner decision 2026-10-30, "current code
only" (`m4-record.md` §1).

**`GET …/plans/:planId/code-types/:codeTypeId/swimlane-lanes` (M4-T1)** returns the same thing for **any
live type of the plan**, for every live activity in one request: `{ data: { codeTypeId, lanes: [{
activityId, codeValueId | null, laneIndex, updatedAt }] } }`, ordered by activity id, at most one lane
an activity. It is what a client reads when the planner switches the swimlanes to another code, because
the activity list only carries the lanes of the code the plan already uses. A member read
(**`activity:read`**, a Viewer included), never an External Guest route. A type that is deleted,
unknown, another plan's or another organisation's is one **404**; a malformed `:codeTypeId` is
rejected by the path pipe (**400**, as any path id). Throttled to 30 a minute. **Deliberately
unpaginated**: at most one row per live activity, bounded by the plan's size (about 5,000
activities; no per-plan activity cap is enforced), and a cursor would force many round trips on a
switch; there is no `meta`. Not a write and not a schedule input.

### Activity change history (ADR-0174)

"Who changed this, and when?" for one activity's own fields, its **links** (recorded on both ends)
and its **resource assignments**. It is **working memory, not an audit trail**: consecutive saves by
one person in one scope merge into one entry (60 s quiet gap, 10 min span), a change undone inside
that window leaves no entry, and the table is not tamper-resistant. A write that records **several
activities as one act** (a group move, levelling's apply, a batch re-parent, a dissolve) writes one
entry per activity sharing a `batch` and **never merges**. Recorded items are **inputs
only** — engine-calculated dates and flags, a link's `is_driving` and the derived status never appear
— and a failed write records nothing, because the entry is written in the write's own transaction.

| Method | Path                               | Notes                                                                                                                                 |
| ------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/activities/:activityId/history` | The activity's history, newest-first, keyset-paginated · 404 foreign / deleted activity · 422 bad cursor or `limit`. `activity:read`. |

`limit` is 1–100 (default 50); `cursor` is opaque. **A page may be short** — entries a reader may not see are removed after the scan — so follow `meta.hasMore`, never the page length. The response is the usual `{ data, meta }`:

- `data[]` — `{ id, actor: { id, name }, scope, firstRecordedAt, lastRecordedAt, editCount, batch, origin,
changes }`. `scope` is `DEFINITION` · `PROGRESS` · `PLACEMENT` · `LOGIC` · `RESOURCES`. `actor.name` is
  resolved at read time, so an erased user reads as the anonymised tombstone (ADR-0085). `batch` is
  `{ id, size }` for an entry written with others (`size` is the number of entries the write made) and
  `null` otherwise. `origin` is `null` for a change made to this activity directly, and otherwise says
  why an entry exists that the actor did not make to it: `ACTIVITY_DELETED` / `ACTIVITY_RESTORED` (a
  link to a **surviving** activity went or came back because the other end was deleted or restored) and
  `SUMMARY_DISSOLVED` (a child promoted when its summary was dissolved). A deleted or restored activity
  has no entry of its own for that: it is in the audit log.
- `changes` is an object **keyed by item**: a field name (`durationMinutes`, `name`, …) holding
  `{ from, to }`; `link:<id>` holding `{ dir: 'IN' | 'OUT', other: { id, code, name }, from, to }`;
  `xlink:<id>` for a **cross-plan** link, the same shape with `other` also carrying `planId` and
  `planName`; `code:<codeTypeId>` holding `{ from, to }` as code value ids (a code set or cleared); and
  `assignment:<id>` holding `{ resource: { id, code, name }, from, to }`. For a link or assignment,
  `from: null` means **added** and `to: null` means **removed**, and the other end or resource is
  named **as it was when recorded** — a later rename never rewrites an entry. Quantities on an
  assignment are canonical fixed-4 decimal **strings** (`"40.0000"`). A description is `{ changed: true }`
  only: its text and digest never leave the server.
- `meta` — `{ nextCursor, hasMore, recordingSince }`; `recordingSince` is the activity's creation instant
  (history is recorded from the start since 1.1.0, ADR-0215), which is what "no changes recorded since …"
  must say.

**Who sees what.** Every organisation member holds `activity:read`, Viewers included; there is **no
route on the External-Guest surface**. Cost is withheld **server-side** from anyone without
`cost:read`: monetary field items are dropped, an assignment's `budgetedCost` / `actualCost` are
absent, and an entry that changed only cost is not returned at all — without shortening the page,
because the filter is part of the keyset scan. A reader without `cost:read` still sees an assignment
**added or removed**, just without the money.

**What is recorded, and what is not.** Every write to an activity's inputs, a link (in-plan or
cross-plan) or a resource assignment is recorded or exempted with a reason, and the coverage census
(`activity-history-coverage.structural.spec.ts`) fails on a write that is neither. A **delete or
restore of an activity** tells each surviving activity its link went or came back, one entry per
survivor (split into entries of at most 16 links for a hub). **No resource-library action produces an
entry**, because none touches an assignment today (delete is refused while a resource is in use,
archive writes no assignment, dissolve acts on groups, which cannot be assigned); the census fails if
one starts to. A deleted cross-plan link's other end is not told when an activity is deleted, because
the cross-plan link is not removed by that delete (`docs/TECH_DEBT.md` #139).

### External-Guest share links (ADR-0051)

Revocable, read-only, per-plan **share links** for someone OUTSIDE the organisation
(no account, no membership). Managing links is a **governance act** gated on
`plan:share` (Planner + Org Admin only). The raw `sp_share_…` token is returned
**once**, on create, inside the guest URL's **fragment** (`…/share#<token>`) — only
its SHA-256 hash is stored, and no list/read response ever carries a token. F-M2
ships the management surface; F-M3 adds the session-less guest **read** surface below.

| Method | Path                              | Notes                                                                                                                                                             |
| ------ | --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `…/plans/:planId/shares`          | Create a link · 201 `{ url, share }` (raw token in `url`'s fragment, once) · 422 `SHARE_EXPIRY_IN_PAST`. `plan:share`.                                            |
| GET    | `…/plans/:planId/shares`          | The plan's links, newest-first — **metadata only, never a token** (id, label, `active`, expiresAt, revokedAt); **unpaginated** (tiny per-plan set). `plan:share`. |
| DELETE | `…/plans/:planId/shares/:shareId` | Revoke a link (immediate; the next guest request 404s) · 204, **idempotent**. `plan:share`.                                                                       |

Anti-IDOR is uniform: a foreign, other-org, or deleted plan — or a share id that is
not this plan's — is an indistinguishable **404**. `organization_id` is copied from
the resolved plan, never from client input. **Non-scheduling**: the CPM engine and
the pen model (ADR-0028) are untouched, and share writes are deliberately not
pen-gated.

#### Guest read surface (F-M3, session-less)

The app's **first unauthenticated data-read** endpoints (ADR-0051 §3–§6). Every route
is `@Public()` (bypasses the session guard) and instead resolves an
`Authorization: Bearer sp_share_<token>` header to its **one plan** via the
`ShareTokenGuard`. There are **no path/query params that select a plan or org** — the
**token is the entire scope**, so there is nothing to tamper with (anti-IDOR by
construction). Reads go through the existing org-scoped repositories, scoped **only** by
the token's `planId` + `organizationId`, and return **field-stripped, read-only** DTOs.

| Method | Path                         | Notes                                                                                                                                                                                                                                                                                                                                                                                            |
| ------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/api/v1/share/plan`         | The plan header (`id`, `name`, `status`, `description`, `dataDate`) + its calendar (weekday mask + exceptions) + the schedule summary (`projectFinish`, activity/critical/near-critical counts) + `swimlanes` (ADR-0205: the live swimlanes as `{ id, name }` in display order; empty unless hand-made or made from a code) + `noSwimlaneName` (only under a code source: `"No <type name>"`).   |
| GET    | `/api/v1/share/activities`   | The plan's activities, **cursor-paginated** (`limit`/`cursor`) — id, code, name, type, duration, CPM early/late dates, the **placed start/finish** (where the bar is drawn — ADR-0163), actual dates, total float, `isCritical`, `isNearCritical` (ADR-0198), lane, the **derived swimlane** (`memberOfSwimlaneId`, `swimlaneLaneIndex` — ADR-0205), and progress (`status`, `percentComplete`). |
| GET    | `/api/v1/share/dependencies` | The plan's logic ties, **cursor-paginated** — id, predecessorId, successorId, type, lag (days and exact minutes), and `isDriving` (ADR-0198: whether the link sets its successor's early start).                                                                                                                                                                                                 |

- **Uniform 404** — any dead / revoked / expired / soft-deleted-grant / deleted-plan
  token resolves to the same `404`, never `401/403` (no oracle).
- **429** — a **tighter rate limit** (30 requests / 60 s) than the global default (100 / 60 s)
  applies to `/api/v1/share/*` only; a burst yields `429`. Both figures are **per IP and per route
  handler**, not per surface (`docs/TECH_DEBT.md` #315): a controller-level `@Throttle` sets each
  handler's limit and `@nestjs/throttler` hashes the handler name into the counter key, so the real
  ceiling across this surface is the figure times its three routes.
- **Headers** — every guest response carries `X-Robots-Tag: noindex, nofollow` and
  `Referrer-Policy: no-referrer` (§2/§5): not crawlable, not a referrer-leak source.
- **Never exposed** — cost / Earned-Value / money, resources / assignments, baselines /
  variance, notes, audit columns (`createdBy`/`updatedBy`/`version`/`deletedAt`/
  timestamps), any user identity, the plan-lock holder, and the token / tokenHash. As of
  ADR-0163: the **placement input, conflict, drift and remaining float**
  (`visualStart`/`visualConflict`/`visualConflictReason`/`visualDriftDays`/`remainingFloat`) —
  a guest is shown where the work sits, never the planner's working notes about why it sits
  there, and a float is analysis rather than the schedule a share link exists to show.
  **Exposed as of ADR-0198:** `isNearCritical` on an activity and `isDriving` on a dependency, the
  engine's own flags, equal to the member read. `isNearCritical` means `0 <` total float `≤ 5` working days
  of the activity's own calendar (its hours-per-day, ADR-0068), so `nearCriticalCount` is smaller on
  shorter-day calendars than it was before 2026-10-19, from each plan's next recalculation
  (`docs/TECH_DEBT.md` #522). `ResourceAssignment.isDriving` (which resource
  drives) is a different field and is **never** exposed.
  **Exposed as of ADR-0205:** the plan's swimlanes (`swimlanes: { id, name }[]` on the plan view, empty
  unless the plan's source is hand-made) and, per activity, `memberOfSwimlaneId` (an id from that list, or
  `null` for "No swimlane") and `swimlaneLaneIndex` (the stored lane for that membership, or `null`).
  Both are **derived** by the member diagram's own rule; the raw `swimlaneId`/`swimlaneLanes`, the plan's
  `swimlaneSource`/`swimlaneWbsLevel`, a swimlane's `position`/`version` and the WBS `parentId` are never sent.
  **Under a code source** (p6-activity-codes M4, owner decision 2026-10-30) the same fields carry the
  code-grouped picture: `swimlanes` lists the type's **values in use** by name (description, else short
  code) in value order, each `{ id, name }` where the id is the value's own opaque identifier (as a
  hand-made swimlane's id is), never the type's;
  `noSwimlaneName` is `"No <type name>"` (e.g. `"No Area"`), exactly as a member's picture reads it; and an
  activity's `memberOfSwimlaneId` is its value's id when that value is a drawn band, else `null`
  (a WBS summary is always `null`), with `swimlaneLaneIndex` its code lane for that band. **Never sent:** the
  type's id, a value's short code or description as fields (only the one name a band is labelled with), `codes`, `codeSwimlaneLanes` or
  `swimlaneCodeTypeId`; a guest learns the band names and who is in each, which is ADR-0205's stated
  residual. `noSwimlaneName` is absent under every other source and when no band is drawn, and an older client reads absence as
  "No swimlane".
- **Read-only** — the persisted CPM columns are read (no engine call); the only write is
  a best-effort, coalesced `last_accessed_at` telemetry touch (at most once / 5 min per
  link), fired-and-forgotten so it never blocks or fails a read.

#### Web surface (F-M4, flagged)

The web surface for both halves ships behind `VITE_GUEST_SHARE_LINKS` (default on; ADR-0051
F-M4): a member **Share links** dialog on the TSLD toolbar (`share` item) that calls the F-M2
management endpoints above — list / create (showing the one-time guest URL with a Copy button) /
revoke, gated on `plan:share` — and a **public `/share` route** (a sibling of the authenticated
shell, no session, no chrome) that reads the token from the URL **fragment**, calls the F-M3 guest
endpoints with the Bearer header (no cookies), and renders the plan read-only. No new API — the flag
only governs whether the web UI exposes the already-shipped endpoints.

### Schedule interchange (ADR-0050)

**Import** a foreign schedule file (a P6 **XER** for M1; MS Project MSPDI later) into a chosen project as a
**new plan**, best-effort and transparently. The parsing/mapping/validation is the pure, engine-free
`@repo/interchange` package; the API module is thin (upload, authz, org-scope). The flow is **two-phase**:
a stateless **dry-run** parses the file and returns an **interchange report** (detected format/version,
mapped counts, and the approximation / repair / drop findings — the runtime instance of ADR-0050's mapping
contract) **without writing anything**, then a separate **commit** creates the plan. Import needs
**`interchange:import`** (**Planner + Org Admin**, a hierarchy-write capability, deliberately not
Contributor); the authoritative org-scope check is on the **target project** (anti-IDOR). Uploads are
multipart with a **byte cap enforced at the boundary** (→ 413 before the file is fully buffered).

| Method | Path                                        | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------ | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `…/projects/:projectId/interchange/dry-run` | Parse an uploaded `file` (multipart) → `200 { data: InterchangeReport }`; **no write**. Optional form fields `globalCalendarScope=PROJECT\|ORG` (default `PROJECT`), `restoreLayout=RESTORE\|IGNORE` (default `RESTORE`), `planName` (1 to 200 characters, default the file's own) and `resourceResolutions` (JSON). 422 unrecognised/malformed/no file or bad option · 413 oversize · 409 `NAME_TAKEN` only for a `planName` you send that is taken: when the file's own name is, the report's `planName` offers a free one. `interchange:import`. |
| POST   | `…/projects/:projectId/interchange/commit`  | Re-parse the uploaded `file` (multipart) and create a plan → `201 { data: { planId, report } }`. Same optional form fields. One transaction (calendars + activities + dependencies), then recalculate. Same 422/413, plus 422 `UNRESOLVED_RESOURCE_COLLISIONS` and 409 `NAME_TAKEN` (the plan name is taken; nothing is created).                                                                                                                                                                                                                   |

The dry-run is **read-only** (returns `200`, not `201` — no resource is created). A parseable file returns
its report **even when it needed repairs** (dangling edge dropped, duplicate `(pred,succ,type)`
de-duplicated, cycle broken, duplicate code suffixed, units coerced — each named in `report.repairs` /
`report.approximations`, never silent). A structurally-impossible file (not XER / malformed / no project)
is a user-safe **422** (`details.reason = UNPARSEABLE_FILE`); a missing `file` is **422**
(`NO_FILE`). Anti-IDOR is uniform: a foreign or other-org project (or a caller who is not a member of the
org) is an indistinguishable **404**; a malformed project id is **400**.

**Read the report tolerantly** (ADR-0162 D9). The report gains fields over time, and the web and API
images are recreated independently, so a client one release behind will meet keys it does not know. The
shared `@repo/interchange` schema a reader uses, `interchangeReportSchema`, drops an unknown key at every
level of the report and validates every known key strictly; `interchangeReportStrictSchema`, which refuses
an unknown key, is for the producer's own tests. The report may carry an optional **`advisories`** array
(`{ code: 'ZERO_DURATION_TASK', entity: 'activity', sourceRef, detail }`), **absent when there are none**:
activities the import brought in faithfully that the planner probably wants to change, such as a task with
no duration. An advisory never changes what is imported and is never filed as an approximation, repair or
drop. Both importers produce one, XER and MSPDI alike, for each activity imported as a task with no
duration (ADR-0162 M5).

The **commit** endpoint is the second phase: it re-accepts the same multipart upload (stateless — `importXer`
is pure + deterministic, so the graph committed equals the one reviewed) and, in **one transaction**, creates
the plan with its calendars, activities and dependencies via the existing repositories (the same
transaction-composition each domain service uses), then **recalculates** the new plan (ADR-0022; the CPM engine
is only invoked). It returns **`201 { data: { planId, report } }`**. **Atomicity:** any failure — an
unparseable file (422 before any write), a persistence rejection (duplicate plan/calendar name, duplicate/cyclic
dependency — the whole transaction rolls back), or a recalculation failure (compensated) — leaves **nothing
created**. Same authz (`interchange:import`), org-scope (anti-IDOR) and byte cap (→ 413) as the dry-run.
Calendars are imported to the M1 weekday-mask contract (intraday shifts approximated to worked weekdays).
After the recalculation the activities are **packed into rows** by the canvas's own packer (ADR-0069), on
the span the canvas draws and keyed by activity code, so the same file lays out the same way every time.
(This said "a deterministic lane per source order" until 2026-09-24: true of phase 1 alone, and stale since
ADR-0069 added the packing.)

**Export** is `GET …/organizations/:orgSlug/plans/:planId/interchange/export/:format` (`xer` or
`mspdi`, any member holding `interchange:export`). It streams the file as an attachment and puts the
export report — what the format could not carry — in the `X-Interchange-Report` header as compact JSON.
Any other format is a **422**. (This route was undocumented here until 2026-09-24.)

The report header is ASCII JSON of at most 2,000 bytes, so any proxy accepts it. `X-Interchange-Report-Findings` is the
number of findings in the whole report; when the header holds fewer, `GET …/interchange/export/:format/report` returns all
of them as `{ data: InterchangeReport }`. A finding with `routine: true` holds for every file of its kind.

**A SchedulePoint XER carries its own layout** (layout-interchange). Each activity's hand-placed start
(`visualStart`) and lane (`laneIndex`) travel in two P6 user-defined fields that only SchedulePoint writes
and reads, labelled exactly `SchedulePoint layout v1: placed start` and `SchedulePoint layout v1: lane`.
An XER export writes them for every activity, with every other table exactly as before; its report names
them as one `approximation`, because another tool shows each activity at its computed dates. An MSPDI
export does not carry them and reports the placements as one `drop`.
On import with `restoreLayout=RESTORE` (the default) both are written as the file carried them; the
packing then leaves every carried lane where it is and places only activities the file left without one.
`restoreLayout=IGNORE` imports the file exactly as one from another tool would be, and a `drop` finding
names what was not applied. The report counts what was restored in `mapped.placements` and
`mapped.lanes` (**absent when zero**, so a foreign file's report is unchanged), and after the commit's
recalculation it adds up to two `approximation` findings: restored placements the logic no longer allows,
and carried lanes whose bars overlap (Arrange lays them out again). Any other file's user-defined fields
are not imported and are reported as one `drop` finding with their count. A malformed layout value is
discarded and counted in a `repair` finding; the import proceeds. An unknown `restoreLayout` value is a
**422**.

**A SchedulePoint XER also carries its swimlanes** (swimlanes M4-T4, ADR-0156's amendment). Three more
user-defined fields on the same `v1` rule: `SchedulePoint layout v1: swimlane` (a task's swimlane name),
`SchedulePoint layout v1: swimlane lane` (its lane inside that swimlane) and, on the project,
`SchedulePoint layout v1: swimlanes` (a JSON object naming the source, the WBS level and the swimlane
names in order). The **reader shipped one release before the writer** (the release carrying M4-T4:
`api-v0.100.0` / `web-v0.199.0`, with `@repo/interchange` 0.14.0), and an XER export now writes them - **only for a plan that
has swimlanes** (a source other than `NONE`, or any hand-made swimlane), so a swimlane-free plan's file is
byte-identical to what it was. A hand-made plan writes the project field with the names in display order
(an empty swimlane included), and each member's swimlane name and its lane inside that swimlane (absent
when it has none). A member of a swimlane that has since been deleted is written as in none. A plan whose
swimlanes come from the WBS writes the project field alone (`source` `WBS`, the `level`, no names): the
WBS the file already carries puts each activity in its swimlane. **Its in-swimlane lanes are not carried**
(they are packed again on import), and hand-made swimlanes kept on a WBS-source plan are **not written**,
because the reader ignores both under a WBS source; the export's `approximation` finding says so. A name the reader would refuse is left out and counted in one `drop` finding; the
export report names the rest as one `approximation`, and an MSPDI export reports the swimlanes as one
`drop`. Under `restoreLayout=RESTORE` the import creates the swimlanes by name in
file order, sets the plan's `swimlaneSource` and `swimlaneWbsLevel`, assigns each activity, and packs the
members inside each swimlane (a lane the file carried is kept). Names are held to the same shape as
`POST …/swimlanes` (1 to 80 characters, trimmed, no control character), are unique ignoring case (a later
spelling is merged into the first and counted), and at most 100 are kept; every refusal is counted in a
`repair` finding. The report adds `mapped.swimlanes` and `mapped.swimlaneMembers` (**absent when zero**).
`restoreLayout=IGNORE` creates none.

**An import carries activity notes** (notes-through-interchange M1, ADR-0046). A P6 `TASKMEMO` row and an
MS Project task's `<Notes>` each become **plain-text notes on the activity** (a summary task's note goes on its
WBS summary), written in the same transaction as the plan and removed with it if the recalculation fails. The
**importing user is the author** of every one, so only they can edit or delete it (ADR-0046's author-only
rule); the thread lists them newest first, which reads the file's order backwards. HTML is converted to text
(block tags become line breaks; `script`, `style` and `head` are dropped with their content; every other tag is
removed), entities are decoded, control characters are removed, a note over 5,000 characters is split at a
paragraph, line or space, and a rich-text (RTF) note is left out. A P6 notebook topic named by a `memo_type`
column on `MEMOTYPE` becomes a `[topic]` first line. At most 20,000 notes are kept per import and the rest
are counted. The report adds `mapped.notes` (**absent when zero**, so a file without notes reports as it
always did) and up to five aggregate findings, each with a count: formatting removed (`approximation`), long
notes split (`approximation`), and notes not imported for a reason (`drop`): no matching activity, rich
text, too large, or over the limit. The `interchange.imported` audit row gains `noteCount`.
The upload itself is capped at 16 MiB, which bounds the note text of one import to about 14 MB.

**An export carries activity notes** (notes-through-interchange M2). Every XER or MSPDI export writes the plan's
active activity notes, oldest first, **bodies only**: no author and no date leave SchedulePoint. An XER gets one
`MEMOTYPE` row (`SPNOTES`, `SchedulePoint notes v1`) and one `TASKMEMO` row per task with notes, holding that
task's notes joined by `<hr>` as escaped HTML, so a SchedulePoint XER re-imports with its notes split back
exactly. An MSPDI gets one `<Notes>` per task (summaries included): several notes on one task are joined with a
rule and **come back as one note**, which the report says. Neither table appears for a plan without notes, whose
file is byte-identical to before. The export report gains `mapped.notes` and aggregate findings: notes written
(`approximation`, naming the missing authors and dates), activities whose notes were joined and characters XML
1.0 forbids that were removed (MSPDI), and, as `drop`, plan notes (no field in either format), notes on WBS
summaries (XER only, because a summary exports as a `PROJWBS` row), and notes past the 20,000 ceiling. The XER
memo tables' column names are an **assumption**: no P6 file with a notebook topic has been read here.
Anyone who can export can already read notes, so this exposes nothing inside the organisation; the file leaves it.

**Resource-name collisions** are the one thing an import will not decide for you. A source resource whose
`code` matches a library row **is** that row — a code is an identifier, and matching one is not a guess. The
ambiguous case is a code that matches nothing while the **name** is already taken: `uq_resources_org_name`
refuses the insert, and both ways out change real data. So the dry-run reports each one in
`report.resourceCollisions` (`{ resourceKey, name, code, existing: { id, name, code, archived } }`, **absent
when there are none**), and the commit takes an answer per resource in the optional `resourceResolutions`
form field — a JSON object keyed by `resourceKey`:

- **`REUSE_EXISTING`** — bind the imported assignments to the library row already there. The file's own rate
  and calendar for that resource are **not** imported, and the calendar is **not created** (below).
- **`CREATE_COPY`** — create a separate resource, renamed `"<name> (imported <date>)"`, so the file's own
  rate and calendar survive.

Either answer is recorded as a `repair` finding on the post-commit report. A collision with **no** answer
fails the commit with **422 `UNRESOLVED_RESOURCE_COLLISIONS`** (`details.collisions` carries the unanswered
list) rather than being guessed: the resource library is org-global, and levelling, over-allocation and
Earned Value all read from one pool — reusing the wrong row discards rates for a crew that may not be the
same crew, and duplicating one splits its demand across two rows that each look half-loaded. Calendars take
a different route on purpose (ADR-0208): an import **reuses** an existing calendar only when a copy would
differ in nothing but its name, and otherwise creates its own, suffixed and reported. Nothing is asked,
because an identical calendar changes no date and a non-identical one is never bound.

**A calendar only matched resources would hold is not created** (ADR-0208 D7). The dry-run and the commit
decide which source resources match the library (a library `code`, a `REUSE_EXISTING` answer, or an earlier
row of the same file) **before** they resolve calendars. A source calendar is left out when it is not the
plan's default, no activity names it, at least one resource holds it, and every resource holding it is
matched: those resources keep the calendar they already have, and an import never writes a matched
resource's calendar. The mapper's `calendar “<name>” was created in the shared organisation library …`
approximation for it is replaced, in the same `approximations` array, by `calendar “<name>” was not
created: the only resources in the file that use it (“<A>”, “<B>” and N more) matched existing resources,
which keep their own calendars`. Its `reason` says either that the calendar each of them already has is the
same as the file's, or that the file gives them a different working week and their work is scheduled on the
calendar the library already holds. No new finding kind or field. `interchange.imported`'s `after`
carries `calendarsSkipped`. A calendar an activity or the plan also uses, or an **inserted** resource holds,
is created (or reused) exactly as before. The dry-run previews an unanswered name collision as an insert, so
before the collision is answered it still shows the calendar as created; the commit, which has the answer,
decides under its own locks and its report is the exact one. Copies earlier imports left in the library are
not touched.

**Imported calendars land in the target project, not the shared library** (ADR-0053 §5). An import
creates each calendar at **`PROJECT`** scope pinned to the target project — so a fresh import adds
**zero rows** to the organisation library and its calendars are deleted with the project. Two
exceptions, both **named in the report**: a calendar an imported **resource** holds is forced to
**`ORG`** (a resource is organisation-global and can hold nothing else), and a source **global**
calendar (P6 `clndr_type = CA_Base`) is created at `ORG` when the caller sends
`globalCalendarScope=ORG` — otherwise it lands in the project with a "promote it if others need it"
finding. **Reuse (ADR-0208).** A source calendar is bound to an existing calendar, with no new
row, when that calendar is active, **unarchived**, in the same tier (and in the target project for
`PROJECT`), carries the file's name or the importer's own `"<name> (imported YYYY-MM-DD)"` variant of it,
and is identical in hours per day, weekly shifts and active exceptions (dates, windows and labels). The
exact name is preferred, then the oldest variant, and one existing calendar serves one calendar of the
file. The report's `repairs` says `calendar “<source>” was matched to the existing calendar “<existing>”`
in the dry-run and in the commit, and the `interchange.imported` audit row carries `calendarsReused` (and
`calendarsSkipped`, above); `calendarCount` and the log's `calendars` stay counts of the calendars in
the **file**, so the number written is the count less the reused and the skipped. A
name the tier holds that is **not** identical (or is archived) is created afresh as
`"<name> (imported YYYY-MM-DD)"` and reported as `was created as` — **never reused by name alone**,
because two calendars sharing a name can have different working weeks. The commit decides again under its own locks, so it can differ from the dry-run when a calendar
changed in between (the post-commit report says what was done). Revisions that reuse a calendar
share it, so editing it changes all of their dates. **Export** emits `clndr_type` from the
stored tier, so an XER export→import round trip preserves it; MSPDI has no equivalent field and
reports the tier as a drop.

**An MSPDI export states a summary's and a Level-of-Effort's derived duration** (ADR-0197). Their
stored duration is `0`, so `<Duration>` for either is the engine-derived `derivedDurationMinutes`
where a recalculation has written one, and the stored value otherwise (the Level-of-Effort drop
finding says which). A task's `<Duration>` is unchanged, the importer reads `<Duration>` for a task
only, so nothing re-imports differently; the XER export is unchanged.

### Calendar scope tiers (ADR-0053)

A calendar belongs to one of two **tiers**: **ORG** (the shared organisation library — the default, and
what every calendar was before ADR-0053) or **PROJECT** (local to one project). Both live on the same
`…/calendars` resource; `scope` + `projectId` are additive fields on every calendar request and response,
so **no existing call changes shape or meaning**.

| Method | Path                                                     | Notes                                                                                                                                                                                  |
| ------ | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/calendars`                     | **+ query** `scope=org\|project\|all` (**default `org`** — today's result set). **+ response fields** `scope`, `projectId`.                                                            |
| GET    | `…/organizations/:orgSlug/projects/:projectId/calendars` | **NEW** — the calendars **usable in** this project: its own PROJECT-scoped ones **plus** every ORG-scoped one. Cursor-paginated. Foreign/unknown project → 404.                        |
| POST   | `…/organizations/:orgSlug/calendars`                     | **+ body** `scope` (default `ORG`), `projectId`. `scope: ORG` additionally requires **`calendar:manage_org`**; `scope: PROJECT` requires an active in-org `projectId` (404 otherwise). |
| PATCH  | `…/organizations/:orgSlug/calendars/:calendarId`         | **+ body** `scope`, `projectId` — the **promote / narrow** path, version-gated, requiring `calendar:manage_org`.                                                                       |
| DELETE | `…/organizations/:orgSlug/calendars/:calendarId`         | Unchanged, except an **ORG**-scoped calendar additionally requires `calendar:manage_org`.                                                                                              |

**Removing a project's unused calendars** (ADR-0208 D5). Two routes back the project screen's
"Remove unused calendars…" action:

| Method | Path                                                            | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------ | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/projects/:projectId/calendars/unused` | `calendar:read`. The project's **own** `PROJECT` calendars, archived included, that no active plan, activity or resource uses (the single delete's own predicate, so "unused" has one definition). Each row is `{ id, name, archived, version, deletedReferencers: { plans, activities } }`; `deletedReferencers` counts the plans and activities in Recently deleted that still point at it, because restoring one of those will ask for this calendar to be restored first. Oldest first, cursor-paginated (`limit`, `cursor`); the cursor is a calendar id, so a malformed one is `422`, and a well-formed cursor that names no calendar returns an empty page (`hasMore: false`). A foreign, deleted or unknown project is `404`. Shared-library calendars are never listed.                                                                                                      |
| POST   | `…/organizations/:orgSlug/calendars/bulk-delete`                | Body `{ ids }`: 1 to 200 unique UUIDs (`422` otherwise). `200 { data: { deleted: [{ id, name, deleteBatchId }] } }`. **All or nothing**, in one transaction: any id that is unknown, already deleted or in another organisation is `404` for the whole request (no existence oracle); `calendar:delete` is required, plus `calendar:manage_org` for a shared-library row (`403`); any calendar still used by an active plan, activity or resource is `409 CALENDAR_IN_USE` with `details.calendars: [{ id, name, plans, activities, resources }]` and **nothing deleted**. Each calendar gets its **own** `deleteBatchId` and its own `calendar.deleted` audit row, shaped like the single delete's, so each one restores alone from Recently deleted (`POST …/calendars/:id/restore`). A `POST` per the activities bulk-delete precedent. Throttled to 10 requests a minute (`429`). |

**New rejections** (every other calendar status code is unchanged):

| Status | `details.reason`                   | When                                                                                                                                                                                                                                                                                                                                             |
| ------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 422    | `CALENDAR_WRONG_SCOPE`             | A PROJECT-scoped calendar was assigned to a plan or activity **outside** its owning project. `details.projectId` names the owner.                                                                                                                                                                                                                |
| 422    | `RESOURCE_REQUIRES_ORG_CALENDAR`   | A PROJECT-scoped calendar was assigned to a **resource** — the pool is org-global (ADR-0039), so a resource may only hold an org-global calendar. `details` carries the offending `projectId`.                                                                                                                                                   |
| 422    | `CALENDAR_SCOPE_PROJECT_MISMATCH`  | `scope: PROJECT` without a `projectId`, or `scope: ORG` with one.                                                                                                                                                                                                                                                                                |
| 409    | `CALENDAR_SCOPE_NARROWING_BLOCKED` | Narrowing an ORG calendar while plans/activities outside the target project — or **any** resource — still use it. **A row in Recently deleted counts** (the foreign keys are `RESTRICT`, so it would block the project's expiry from deleting the calendar): restore it and move it first. `details` carries `{ plans, activities, resources }`. |
| 409    | `DUPLICATE_CALENDAR`               | A name collision **within a tier**. The same name in two different projects, or in a project and the org library, is allowed by design.                                                                                                                                                                                                          |

A calendar id from **another organisation**, soft-deleted, or unknown remains an indistinguishable **404**
at every seam — the tier is never a cross-tenant existence oracle. Scope-filtered listing is a **usability**
filter, not an authorisation boundary: the security control is the server-side write guard, applied at
`plan.calendarId`, `activity.calendarId` and `resource.calendarId` alike.

Deleting a project soft-deletes its PROJECT-scoped calendars (and their exceptions) in the **same batch**,
so restoring the project restores them; ORG-scoped calendars are never touched.

### Calendar hours: shifts and exception windows (ADR-0036 §2, ADR-0067)

Storage is **intraday windows**, not whole days. Both the weekly pattern and a dated exception can be
authored either way, and the two spellings of each pair are **mutually exclusive** — sending both is a
422 naming the pair, because they are two answers to one question.

| Surface         | Shorthand         | Storage form                                  | On read                                    |
| --------------- | ----------------- | --------------------------------------------- | ------------------------------------------ |
| Weekly pattern  | `workingWeekdays` | `shifts: [{weekday, startMinute, endMinute}]` | both — the mask is derived from the shifts |
| Dated exception | `isWorking`       | `windows: [{startMinute, endMinute}]`         | both — `isWorking` is `windows.length > 0` |

The shorthand is lossy on purpose: a mask can say only _whether_ a weekday works, and `isWorking` only
whether a day works at all. A split shift, a half-day Friday and a short-crew shutdown day are visible
only in `shifts`/`windows`. Minutes run from local midnight; **1440 is 24:00**, never a wrap — a night
shift crossing midnight is **two adjacent-day windows**, and nothing pairs them back together on read.

Windows must be sorted, non-overlapping within a day, and `start < end`. An unsorted array is rejected
rather than quietly sorted: storage is order-sensitive, and reordering the author's input hides which
pair they got wrong. An **empty** `windows` array is refused too, so "no working time" has exactly one
spelling (`isWorking: false`, or simply omitting both).

### The standard working day, and what `…Days` fields mean (ADR-0068)

A calendar carries a **standard working day** — P6's `day_hr_cnt`:

| Field                | Where                                         | Meaning                                                              |
| -------------------- | --------------------------------------------- | -------------------------------------------------------------------- |
| `hoursPerDay`        | calendar create/update **request**, and reads | The standard working day in hours, 0.25–24. May be fractional (7.5). |
| `hoursPerDayMinutes` | calendar reads only                           | The stored truth behind it. `1440` is a 24-hour day.                 |

Omitting `hoursPerDay` on a write **derives** it from the weekly pattern being written — the modal
daily working hours among the days that work, or 24 for a calendar with no base week. It is derived
**once, at that write, and stored**: a standing derivation would make the factor a function of the
shift rows, so shortening one Friday would silently reinterpret every stored duration.

**This is the day↔minute factor for every day-denominated field measured on that calendar**, and it
changes what those fields have always meant:

| Field                                          | Measured on                                                                |
| ---------------------------------------------- | -------------------------------------------------------------------------- |
| `durationDays`, `remainingDurationDays`        | the calendar the activity **schedules on** — see the rule below            |
| `levelingDelayDays`, `totalFloat`, `freeFloat` | the same                                                                   |
| `lagDays`                                      | the **relationship's lag calendar** (`TWENTY_FOUR_HOUR` is pinned at 1440) |
| a baseline's `durationDays`                    | the factor **frozen at capture**, not the live calendar                    |

**"The calendar the activity schedules on" is type-gated, and that is the whole of #86.** It resolves
**driving resource → the activity's own → the plan's** (ADR-0039 §4). For every type but
`RESOURCE_DEPENDENT` the first rung is empty, so the answer is the activity's own calendar and the
rule reads exactly as it always did. For a `RESOURCE_DEPENDENT` activity with an active driving
assignment it is the **resource's** calendar — the work happens there, and the engine has measured
that activity's float there since ADR-0039. Until 2026-09-13 these day-denominated fields were
converted on the activity's own calendar regardless, so one row could report a duration and a float
derived on two different day lengths.

A client resolves it without a second request: `drivingResourceCalendarId` rides on the activity
read, `null` for anything not driven and for a driven activity whose driver is missing or inherits.
Assignments are otherwise fetched per activity, so without that field a table, a Gantt grid or a lag
field would need one request per row to learn which day length a number is in.

This reaches `lagDays` too. When `lagCalendar` is `PREDECESSOR` or `SUCCESSOR`, the named endpoint's
calendar is resolved by the same rule — so a lag measured at a driven end converts on that end's
driving resource's calendar. `PROJECT_DEFAULT` and `TWENTY_FOUR_HOUR` are unaffected: neither names
an endpoint.

So `durationDays: 5` on an eight-hour calendar is 2,400 working minutes, not 7,200; and the same
2,400 minutes reads back as `5` there, `2.5` on a sixteen-hour two-shift calendar and `2` (from
1.67) at twenty-four hours. Clients that assumed a day was always 1440 minutes should send
`durationMinutes` / `lagMinutes`, which are exact and unaffected. A **cross-plan** link is the one
exception: it accepts only whole `lagDays` and returns `lagMinutes` read-only (see "Cross-plan
dependencies" above).

Changing a calendar's `hoursPerDay` does **not** rewrite stored durations and moves no dates. It
changes what the same stored minutes are reported as.

### `CALENDAR_WORKING_TIME_UNREACHABLE` (422)

The engine's walk-time sibling of the build-time reject below (`docs/TECH_DEBT.md` #205(b)): a
calendar that HAS working time, placed where the schedule cannot reach it within the engine's
horizon — a blackout longer than the cap, or a window-only calendar whose one working exception
sits years from the dates being walked. (The conformance fixture's CAL-05 was the canonical
case until fixture revision 2 amended its window — `#205(a)`; a fresh catalogue seed now
recalculates. The backward pass reaches this error as readily as the forward one: a window-only
calendar has no representable late date before its window opens.) The walk
throws a typed `WorkingTimeHorizonExceededError`, mapped to 422 `CALENDAR_WORKING_TIME_UNREACHABLE`
at **every** service seam that reaches the working-time walk — five today: **recalculate** (and
the programme variant, via the shared per-plan recalculation), the **critical-path test**,
**float-paths** (it runs the same compute as a recalculation), and **earned-value** and the
**resource-histogram** (both walk per-assignment lag phasing, ADR-0071 §1). Previously the first
two 500ed and the last three still did — the enumeration is now computed
(`horizon-seams.structural.spec.ts`), so a new seam fails CI until it maps the error. `calendarId`
is carried **only when it is unambiguous** (the plan schedules everything on one calendar);
otherwise it is `null` rather than a guess (ADR-0076).

### `SCHEDULE_DATE_OUT_OF_RANGE` (422)

A recalculation stores four absolute instants per activity as whole minutes since 1970 in an `int4`
(ADR-0212), which holds about 4,083 years. A constraint dated far in the future (the DTO accepts any
four-digit year) can push a scheduled date past the year 6050; **recalculate** then answers 422
`SCHEDULE_DATE_OUT_OF_RANGE` with the plan id, where it would otherwise have been an opaque 500 from
the database. Nothing is written.

### `CALENDAR_HAS_NO_WORKING_TIME` (422)

A calendar with an empty week and no working exceptions has no working time at all. It is a valid
thing to store — it is a turnaround calendar mid-authoring — but nothing can be scheduled on it, so
**recalculate** (`POST …/schedule/recalculate`, `…/recalculate-programme`) and **baseline variance**
(`GET …/baselines/variance`) reject with 422 `CALENDAR_HAS_NO_WORKING_TIME`, carrying the calendar's
id and name. Previously these 500ed.

| Method | Path                                              | Notes                                                                                                                                                                                |
| ------ | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `…/calendars/:calendarId/exceptions`              | Add a dated exception. `windows` or `isWorking`; neither ⇒ a holiday.                                                                                                                |
| PATCH  | `…/calendars/:calendarId/exceptions/:exceptionId` | Edit its hours and/or label, gated on the **exception's** `version` (409 when stale) and bumping the **calendar's**. Sending neither `windows` nor `isWorking` edits only the label. |
| DELETE | `…/calendars/:calendarId/exceptions/:exceptionId` | Soft delete.                                                                                                                                                                         |

The exception's **date is not editable**: moving one is deleting it and adding another, which the two
surrounding endpoints already do visibly. `endDate` is returned on every read — storage holds a range,
only a single day is authorable, and a field the client cannot see is a field it cannot be told changed.

A calendar with **no working time at all** — an empty weekly pattern and no working exception — is a
valid thing to be part-way through building, and an impossible thing to schedule on. It is refused at
**recalculation and baseline variance** with a 422 `CALENDAR_HAS_NO_WORKING_TIME` naming the calendar,
not at create: only the engine sees the weekly pattern and the exceptions together.

### Resource hierarchy (ADR-0053 §3)

The org resource pool stays **one flat pool** for scheduling and gains a **navigation tree**: every
resource carries a nullable `parentId`, and a new `ResourceKind` value **`GROUP`** is a
non-assignable grouping node. Every addition is optional and every existing field keeps its meaning,
so **no existing call changes shape**.

| Method       | Path                                             | Notes                                                                                                                                                                       |
| ------------ | ------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET          | `…/organizations/:orgSlug/resources`             | **+ query** `parentId=<uuid>` (a group's direct children) or `parentId=null` (top level); **omitted = today's flat library**. **+ response field** `parentId` on every row. |
| POST / PATCH | `…/organizations/:orgSlug/resources[/:id]`       | **+ body** `parentId` (uuid, or `null` for top level — on PATCH, **omitted** means "unchanged"). `kind` additionally accepts `GROUP`.                                       |
| DELETE       | `…/organizations/:orgSlug/resources/:resourceId` | Unchanged for a leaf. Deleting a **`GROUP`** soft-deletes its whole active **subtree** under one `delete_batch_id`, and its `RESOURCE_IN_USE` count spans that subtree.     |
| POST         | `…/activities/:activityId/assignments`           | Unchanged shape; **new reject** 422 `GROUP_NOT_ASSIGNABLE`.                                                                                                                 |

There is deliberately **no `?tree=true` response**: every row carries its `parentId` and the tree is
acyclic, same-org and ≤ 10 deep by invariant, so a client that pages the library nests it itself.

**New rejections:**

| Status | `details.reason`                 | When                                                                                                                                                    |
| ------ | -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 422    | `GROUP_NOT_ASSIGNABLE`           | A `GROUP` was assigned to an activity, or set as its driver. A group is never an assignment endpoint.                                                   |
| 422    | `RESOURCE_PARENT_NOT_GROUP`      | The proposed `parentId` is an in-org resource that is not a `GROUP`.                                                                                    |
| 422    | `RESOURCE_PARENT_WRONG_SCOPE`    | The proposed parent is in-org but unusable (the guard's fail-closed same-org re-check).                                                                 |
| 422    | `RESOURCE_TREE_TOO_DEEP`         | The move would exceed 10 levels, measured as the new parent's depth **plus the moved subtree's height**. `details` carries `maxDepth`/`resultingDepth`. |
| 422    | `GROUP_HAS_NO_SCHEDULING_FIELDS` | A `GROUP` was given a `calendarId`, `maxUnitsPerHour` or `costPerUnit`. `details.fields` names them.                                                    |
| 409    | `RESOURCE_PARENT_CYCLE`          | The proposed parent is the resource itself or one of its descendants. Nothing is written.                                                               |
| 409    | `RESOURCE_IN_USE`                | Existing code; for a `GROUP` the `count` spans the whole subtree and `details.subtreeSize` says how many rows it covers. Also raised on `kind → GROUP`. |
| 409    | `RESOURCE_GROUP_HAS_CHILDREN`    | `kind` changed **away** from `GROUP` while it still contains rows. Reparent them first.                                                                 |

A `parentId` from **another organisation**, soft-deleted, or unknown is an indistinguishable **404** —
the tree is never a cross-tenant existence oracle.

### Library archive, search & filter (ADR-0053 §4)

Both shared libraries — calendars and resources — gain an **archive** lifecycle and server-side
**search/filter**. Archive is **orthogonal to delete**: an archived row is still entirely valid, keeps
every existing reference live and **keeps scheduling identically**; it is hidden from the default list
and from every picker, and only a **new** usage is refused. Archiving is deliberately **not** blocked by
use — it is the only way to retire a calendar that `CALENDAR_IN_USE` (correctly) refuses to delete.

`archivedAt` (ISO instant or `null`) is an additive response field on every calendar and resource, and
every query param below is optional with a default that reproduces today's result set — so **no existing
call changes shape or meaning**.

| Method | Path                                                     | Notes                                                                                                                                                                       |
| ------ | -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/calendars`                     | **+ query** `q` (name, case-insensitive substring, ≤ 100 chars, trimmed), `archived=exclude\|include\|only` (**default `exclude`**). **+ response field** `archivedAt`.     |
| GET    | `…/organizations/:orgSlug/projects/:projectId/calendars` | **+ query** `q`, `archived` (same semantics). No `scope` — this route's contract is "the calendars usable here".                                                            |
| POST   | `…/organizations/:orgSlug/calendars/:calendarId/archive` | **NEW** — `204`. Body `{ version }` (optimistic; stale → 409). An **ORG**-scoped calendar additionally requires `calendar:manage_org`.                                      |
| POST   | `…/calendars/:calendarId/unarchive`                      | **NEW** — `204`. Same body and permissions. Cannot fail on a name collision: an archived calendar keeps its name.                                                           |
| GET    | `…/organizations/:orgSlug/resources`                     | **+ query** `q` (matches **name OR code**), `kind` (a `ResourceKind`, incl. `GROUP`), `archived`. **+ response field** `archivedAt`. Combines with the existing `parentId`. |
| POST   | `…/organizations/:orgSlug/resources/:resourceId/archive` | **NEW** — `204`. Body `{ version }`. `resource:update`. Archiving a `GROUP` does **not** archive its subtree.                                                               |
| POST   | `…/resources/:resourceId/unarchive`                      | **NEW** — `204`. Same body and permission.                                                                                                                                  |
| POST   | `…/organizations/:orgSlug/calendars/:calendarId/restore` | **NEW (ADR-0195)** — `200` with the calendar detail. No body. `calendar:restore`, plus `calendar:manage_org` for an **ORG** calendar. See "The recycle bin" below.          |
| POST   | `…/organizations/:orgSlug/resources/:resourceId/restore` | **NEW (ADR-0195)** — `200` with the restored root (`costPerUnit` cost-gated). No body. `resource:restore`. See "The recycle bin" below.                                     |

**New rejections:**

| Status | `details.reason`    | When                                                                                                                                                                                                                                                       |
| ------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 422    | `CALENDAR_ARCHIVED` | An archived calendar was bound to a plan, activity or resource. Only a **new** binding is refused — re-submitting the binding the holder already has still succeeds, so an entity already on an archived calendar stays editable.                          |
| 422    | `RESOURCE_ARCHIVED` | A **new** assignment was created against an archived resource. **Editing an existing assignment** (units, rate, cost, curve) still succeeds — maintaining history is not new exposure.                                                                     |
| 409    | `DUPLICATE_*`       | Creating an **active** row on an archived row's name (or a resource's `code`). An archived row keeps its handles, so unarchive can never fail; `details` carries `archivedCalendarId` / `archivedResourceId` so a client can offer "unarchive it instead". |

Archived rows are still counted by the §2 scope-**narrowing** guard (archived ≠ deleted — the reference
is live) and are still swept by the project-delete cascade. Deleting an archived row obeys the ordinary
`RESOURCE_IN_USE` / `CALENDAR_IN_USE` rules — archive does not bypass the delete guard.

The `archived` filter, like `scope`, is a **usability** control and never an authorisation boundary: the
security controls are the write-time rejects above, applied server-side whatever a list returns. `q` is a
case-insensitive substring match bounded by the org filter; there is deliberately no index for it (see
`docs/TECH_DEBT.md` for the measured `pg_trgm` escalation). `%` and `_` in `q` match **literally** — a
resource or calendar named e.g. `50%` is found by searching for `50%`, rather than the characters being
read as wildcards (`docs/TECH_DEBT.md` #337, closed 2026-09-28).

#### Clients gained the same `q` (ADR-0145 D7)

The clients list was the only one of the three that could not be searched — not a missing screen but a
**missing parameter**: the endpoint accepted no `q` at all, so the web side had nothing to call.

| Method | Path                               | Notes                                                                                                                                              |
| ------ | ---------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/clients` | **+ query** `q` (name, case-insensitive substring, ≤ 100 chars, trimmed; blank ⇒ absent). No `archived`, no `scope` — a client has neither column. |

Absent `q` is **byte-identical** to the previous contract: the same `where`, the same page, the same
envelope. The term composes with the org and soft-delete predicates as a spreadable fragment rather
than replacing them, so a soft-deleted or foreign-organisation row can never surface through a search
— which is what the API e2e case asserts, a repository test of the fragment alone being structurally
unable to see it. Over-length `q` is the ordinary `422` from the global `ValidationPipe`; there is no
per-endpoint declaration, matching every other list route.

**No index**, measured rather than assumed and re-measured independently at the ADR-0145 gate:
2.3–7.0 ms at ADR-0053's 5,000-row ceiling for a term matching nothing, across both plan regimes,
against CLAUDE.md §15's 200 ms budget. The escalation trigger is a single organisation past ~2,000
active clients or a p95 past ~20 ms, and the remedy is a `pg_trgm` GIN index on **`name`** — not
`lower(name)`, which cannot serve `ILIKE` at all (`docs/TECH_DEBT.md` #336). `%` and `_` in `q`
match **literally**, the same fix as the two library searches above (`docs/TECH_DEBT.md` #337,
closed 2026-09-28) — a client named e.g. `50%` is found by searching for `50%`.

#### A detail read carries child counts; a list read does not (ADR-0146 D3)

| Method | Path                                           | Notes                                                                                   |
| ------ | ---------------------------------------------- | --------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/clients/:clientId`   | **+ `projectCount?`** — active projects directly under this client.                     |
| GET    | `…/organizations/:orgSlug/projects/:projectId` | **+ `planCount?`, `activityCount?`** — plans directly under it; activities across them. |

Three things about this are decisions rather than shape, and each has a measurement behind it.

**The counts are on the DETAIL reads and are structurally barred from the LIST reads.** Until this
epic `ClientResponseDto` was returned by both `list()` and `get()`, so a field added to it would
have appeared on the list route **without anyone choosing it**. Measured at 2,124 clients / 50,004
projects, Prisma's `_count` on a page emits a grouped subquery with no client restriction:
**14.509 ms against 0.034 ms**, a `Seq Scan on projects` over the whole child table, and
`clients_organization_id_created_at_id_idx` gone from the plan — so a page of clients costs
O(all projects in the installation) and the pagination stops being pagination. The detail reads
therefore return their own DTO classes, pinned by a structural test and by an API e2e case that
asserts the list body has no count on it.

**A count is ABSENT, never zero, when it could not be taken.** `0` is a claim that there are none
(ADR-0126, ADR-0098's "omitted, never zeroed") and no reader can tell a fabricated zero from a real
one. Each is settled independently of the subject read and of its sibling, so a count that fails
never takes the read — or the other count — down with it.

**`activityCount` counts EVERY activity row** — WBS summaries, levels of effort and milestones as
well as tasks. Said in the OpenAPI description and on the screen, because `docs/TEST_PLAYBOOK.md`
records a shipped incident (health metric 10) where a denominator silently included summaries and a
reader accepted a wrong verdict from it. It is also a **two-level** count, as is nothing else here:
an activity hangs off a plan, not off a project.

**There is deliberately no plan count on a client**, and that is a withdrawal rather than an
omission. A count of plans across a client's projects has no stable query plan: measured at 500
projects of 2,000, `Seq Scan on projects` at 4.12 ms, **O(projects in the installation)** rather than
O(this client). The other three counts are `Index Only Scan` at every shape measured, 0.10–0.29 ms,
and need no new index — the soft-delete-scoped partial uniques on `(parent_id, name) WHERE
deleted_at IS NULL` already serve them. `docs/TECH_DEBT.md` #342 carries the two remedies and the
trigger; `docs/specs/page-composition/m5/` carries the run.

### The audit log (ADR-0072)

Two read endpoints over the append-only `audit_events` table. There is no write endpoint and there
never will be — events are recorded by the actions that cause them, inside those actions'
transactions, and the table's triggers refuse `UPDATE`, `DELETE` and `TRUNCATE`.

| Method | Path                                    | Notes                                                                                                                                                          |
| ------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `…/organizations/:orgSlug/audit-events` | **NEW** — the organisation's events, newest first, cursor-paginated. `audit:read` (**Org Admin only**). A non-member 404s before the permission check can 403. |
| GET    | `/api/v1/me/audit-events`               | **NEW** — the caller's OWN events, across every organisation plus the org-less authentication rows. **No permission and no user id** — see below.              |

**`/me/audit-events` takes no user id.** Not an optional one, not a defaulted one: the actor comes
from the session, so there is no parameter a caller could change to read somebody else's history.
That is why the route needs no permission — anti-IDOR by construction rather than by a guard, and it
is what lets a Viewer or Contributor read their own sign-in history without an Org Admin's help.

Ordering is `occurred_at DESC, id DESC` and the cursor is keyset over that pair. `id` breaks the tie
because two events can share a millisecond, and a cursor on time alone would skip or repeat a row at
a page boundary.

**`ipAddress` and `userAgent` are recorded and not returned.** They are evidence for an
investigation, but the ordinary reader here is an Org Admin looking at a membership history, and a
colleague's home IP on that screen is a privacy cost with no matching benefit. Exposing them is a
decision with its own scope; `@repo/types`' `AuditEvent` has no such fields, so the response DTO's
`implements` enforces it rather than describing it.

`changes` is an allow-listed, redacted `{ before, after }` — **both sides always present**, so a
reader can tell "set from nothing" from "unchanged" without knowing the action's semantics — or
`null` for the five authentication actions, whose allow-list is deliberately empty.

#### What earns an event (ADR-0073 C3)

There is no write endpoint, so the vocabulary is the contract. A mutating route records an event
if it passes **either** of two tests, and **no** route records one by default:

- **Durability** — does the product otherwise keep a durable record that this happened, and who did
  it? A create or an ordinary update does (`created_by` / `updated_by`); a **delete or restore** is
  the act that erases its own trace, and a **bulk import** produces hundreds of rows with no
  per-row story. The latter two record.
- **Blast radius** — does this change the rules by which **other people's** work is evaluated? A
  plan's data date, a shared calendar's working time, a library object's availability, and a logic
  **link** all do; an activity's own duration, name, lane or progress does not.

Two consequences a client can rely on. **Editing an activity's own fields is never recorded** —
permanently, not pending — so a screen must not describe that as "not yet". And an action that
sweeps many rows writes **one** event carrying scalar counts, never one per swept row: a delete of a
WBS summary with forty descendants and sixty links is one `activity.deleted` with
`activityCount` / `dependencyCount` and the shared `deleteBatchId`. The same shape now applies to
`client.*` / `project.*` / `plan.*`, which previously carried the batch id and not the size.

One event is written **outside** its write's transaction, and only one: `interchange.imported`. The
import's phase 2 hard-deletes the created plan if the recalculation fails, and `audit_events` is
append-only — so a row written with the graph could outlive its subject and permanently claim an
import that was rolled back. It is written once the import is durable instead. Every other event in
families D–G shares its write's transaction and disappears with it.

Refused mutations record **nothing** in families D–G — no `DENIED` row for a 423 from the edit-lock
or a 409 from an optimistic-lock retry, both of which mean "two people were working at once". A
`DENIED` row is written only where an _attempt_ is itself signal: a refused permission change.

#### Filtering the audit reads (ADR-0073)

Both endpoints accept the same optional narrowing. **Omitting every parameter returns exactly the
page they returned before it existed**, which is what lets the client ship the controls behind a
flag without changing the request.

| Param     | Shape                                                        | Notes                                                                       |
| --------- | ------------------------------------------------------------ | --------------------------------------------------------------------------- |
| `action`  | repeatable; up to the vocabulary size; each an `AuditAction` | Union, not intersection. Repeat the param: `?action=plan.deleted&action=…`. |
| `outcome` | repeatable; `SUCCESS` \| `DENIED` \| `FAILURE`               | Union.                                                                      |
| `from`    | ISO-8601 instant                                             | **Inclusive** lower bound on `occurred_at`.                                 |
| `to`      | ISO-8601 instant                                             | **Inclusive** upper bound, and must not precede `from`.                     |

**An unmatchable value is a 422 naming it — never a 200 with an empty page.** An unknown action or
outcome, more actions than the vocabulary holds, a malformed instant and an inverted range are all
rejected. (The action cap is **derived from the vocabulary**, not a literal: it shipped as a
hand-written `20` and fell behind the moment the coverage rung grew the catalogue, so an ordinary
two-category selection started 422ing. A bound computed from `AUDIT_ACTIONS` cannot drift.) A filter
that silently matches nothing is the `order` lesson (TECH_DEBT #19) in the one context where it is
worse than usual: an audit log answering "no events" to a misspelled filter reads as evidence that
nothing happened.

**`auth.*` actions are refused on the organisation route (422).** Those rows carry no
`organization_id` — authentication happens before an organisation is known — and that read filters
on exactly that column, so the filter could only ever return an empty page. It is also, measured,
the most expensive query the table accepts: with no index on `action`, proving the absence means
walking the whole organisation partition (681–954 ms at 1M rows, against 0.35 ms for the unfiltered
page). Read your own sign-in history on `/me/audit-events`, which is the one place those rows are
answerable.

#### Widening `/me` to attempts against you (ADR-0073 C2)

`GET /api/v1/me/audit-events?include=attempts` additionally returns **failed sign-ins against your
own email address** — `auth.sign_in_failed` rows, which carry neither an organisation nor an actor
and are therefore returned by no other endpoint to anybody.

| Param     | Shape                  | Notes                                                            |
| --------- | ---------------------- | ---------------------------------------------------------------- |
| `include` | repeatable; `attempts` | Omit for exactly the response this route gave before it existed. |

An unknown projection is a **422**, on the same rule as the filter values above.

**How the row becomes yours.** The attempted address is resolved to a user id at **write time**,
into `subject_id`. It is not matched at read time: addresses get reassigned, so a read-time join
would silently move one person's history into another person's account as the mapping changed.

Three consequences worth knowing before relying on this:

- **It is forward-only.** The table refuses `UPDATE` at the database (ADR-0072), so attempts
  recorded before this shipped cannot be attributed and will never appear.
- **An attempt against an address nobody registered is invisible here**, because there is no
  account to attribute it to. That is not a gap to fix — there is no subject.
- **It is not an existence oracle.** The lookup runs on both branches and changes nothing the
  caller can observe about the sign-in; the answer surfaces only in that account holder's own feed.

The organisation log never returns these rows whatever is asked of it.

Filters go into the `WHERE`, never a post-filter over a fetched page, so `limit` is honoured with a
filter that excludes most rows. **No index ships with the filter**; the composite is a per-slice
decision for the coverage milestone, on a fresh measurement (ADR-0073 "Measured, C1").

### The organisation export (ADR-0194)

`POST /api/v1/organizations/:orgSlug/export` streams **everything the organisation holds** as one ZIP
of JSON and CSV. The files, columns, value types and the compatibility promise are
[`ORGANISATION_EXPORT_FORMAT.md`](ORGANISATION_EXPORT_FORMAT.md); this section is the route.

| Aspect       | Rule                                                                                                                                                                                                                                        |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Permission   | `organization:export` — **Org Admin only**. Resolved from the caller's own memberships first: a slug that is not yours answers **404**, never 403, so it is not an existence oracle. A member without the permission gets 403.              |
| Request      | **No body, no query.** Any body is ignored, and the route keeps the 64 KB default body cap rather than the 512 KB org-scoped allowance, since it has no DTO to need it. There are no options: a shape that varies is a shape to promise.    |
| 200          | `Content-Type: application/zip`, `Content-Disposition: attachment; filename="schedulepoint-export-<slug>-<UTC yyyymmddThhmmZ>.zip"` (readable cross-origin; it is in `exposedHeaders`), `Cache-Control: no-store`. **No `Content-Length`.** |
| `403`        | A member of the organisation who is not an Org Admin.                                                                                                                                                                                       |
| `409`        | `error.details.reason` **`EXPORT_IN_PROGRESS`**: another export of this organisation is running. One at a time per organisation; a different organisation is unaffected.                                                                    |
| `409`        | `error.details.reason` **`EXPORT_BUSY`**: this API process is already running 2 exports (for any organisations). Per process, which is the whole cap while the deployment runs one API container. Retry shortly.                            |
| `413`        | A stray request body over the 64 KB default cap. The route reads no body, but the parser runs first.                                                                                                                                        |
| `429`        | **3 requests per 10 minutes**, per client address and for this route alone (the global limit does not apply).                                                                                                                               |
| `401`, `404` | As every `:orgSlug` route.                                                                                                                                                                                                                  |

**A POST, though it creates nothing.** It writes an audit row, and a safe method has no side effects.
More concretely, Better Auth's session cookie is `SameSite=Lax`, which a browser sends on a
cross-site top-level GET and not on a cross-site POST — so a GET could be started from another site
and would spend the admin's throttle and fill the audit log.

**One snapshot.** The archive is read inside a single read-only `REPEATABLE READ` transaction, so an
edit made while it runs is not in it and no link can name an activity the file lacks. Recycle-bin
items, removed members and withdrawn invitations are included with their `deletedAt`. Credentials,
the audit log's IP addresses and browser details, and other organisations' people are never included.

**Nothing is stored.** The file is generated on the request and held nowhere, so there is no
retention rule and no job to poll. It is written one entry at a time with back-pressure all the way
to the database reads, and `manifest.json` (row counts, sizes, SHA-256 of every file) is the last
entry.

**Once the first byte is sent, an error is a destroyed connection, not an error envelope.** Every
refusal above (401, 403, 404, 409, 429, and a 500 from a failure to start) is the standard `{ error }`
body and arrives before any ZIP byte. After the headers are out the status is already 200 and cannot
change, so a failure — or the server being replaced mid-download — resets the connection, and a
client must treat a truncated or reset download as failed. A ZIP's end-of-central-directory record is
written last, so a file that has one is complete and one that does not is not.

**Every export that finishes, or fails inside the process, is audited as `privacy.exported`**
(ADR-0085 D5), written best-effort after the stream ends and outside the snapshot. A process crash
mid-stream, or an audit write that fails, leaves no row. `SUCCESS` means the last byte was handed to the proxy, not that the
browser received it. A download that began and did not finish is `FAILURE` with
`changes.after.reason`: `client_aborted` (the connection closed first), `timeout` or `error`. A
refusal before the first byte records nothing. `changes.after` also carries `formatVersion`, `files`
(the entries the manifest lists), `rows` (records in the JSON files), `bytes` and `includesDeleted`.

### The recycle bin, and what expires (ADR-0096)

`GET /organizations/:orgSlug/deleted` — the organisation's soft-deleted clients, projects, plans,
**resources and calendars** (ADR-0195) in one keyset-paged list, ordered by `deletedAt DESC, id`.
Requires `client:read`; a non-member gets **404**, never 403 (no existence oracle). Restore is
per-entity on the owning resource (`POST …/clients/:id/restore` and siblings,
`POST …/resources/:id/restore`, `POST …/calendars/:id/restore`); **there is no purge route and there
will not be one** — ADR-0096 D1 refuses it structurally, so permanent deletion is only ever the
retention timer's.

A restore that loses a race with the retention timer answers **404** in the normal `NOT_FOUND`
envelope and records nothing: the timer claims the root under a row lock before it deletes
anything, so a restore that arrives afterwards finds the root gone and restores nothing. Unlike a
**409**, this 404 means _gone, do not retry_: the item no longer exists, and only an operator's
backup can bring it back. A restore that wins is never undone, because the timer re-checks the root
inside its own transaction. Restoring an item that is already active stays a no-op **200**.

Each item carries:

| Field                                | Meaning                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind` / `id` / `name` / `deletedAt` | The deleted thing. `kind` is `client`, `project`, `plan`, `resource` or `calendar`.                                                                                                                                                                                                                                             |
| `subtype`                            | **(ADR-0195)** The `ResourceKind` of a resource (`GROUP` is a resource group) or the `CalendarScope` of a calendar; `null` for the hierarchy. Display only, never authorisation.                                                                                                                                                |
| `expiresAt`                          | **(ADR-0195)** When the retention timer WOULD permanently remove the row, or `null` when none ever does. A resource and an ORG calendar: `null`. A PROJECT calendar: its project's `deletedAt + retentionDays` while the project is deleted. Hierarchy rows: `deletedAt + retentionDays`. Served whatever `retentionActive` is. |
| `canRestore`                         | Whether restoring this row alone is legal — false when a live parent is required, or (a resource, plan, project or client) a calendar its deletion uses is deleted.                                                                                                                                                             |
| `deleteBatchId`                      | **The cascade's identity.** Deleting a client stamps ONE id across its projects and plans, and the restore is keyed on it, so those rows return together whatever the caller presses. Null only for a row deleted before batching existed.                                                                                      |
| `blockedBy`                          | What must come back first: `{ kind, relation, id, name, deleteBatchId }`, or `null`. Drawn from the same organisation-scoped query as the row itself, so it can never name anything in another organisation.                                                                                                                    |

`blockedBy.relation` (ADR-0195 D3) is `parent` — the row's immediate parent is deleted (a client, a
project, a resource group, or a PROJECT calendar's project), computed whatever batch the parent is in —
or `calendar`, only ever served for a row with **no** deleted parent: for a resource (a group's root),
the first deleted calendar used by any resource in that row's deletion; for a **plan, project or
client** (ADR-0201 D2), the lowest-id deleted calendar used by any plan or activity in that row's
deletion, **unless that calendar was deleted in the same batch** (it comes back with the row, so it
blocks nothing). Parent first is what keeps a group's members as members, since the web picks a
group's root as the row whose blocker lies outside its batch.

`blockedBy.deleteBatchId` is the field that matters: **equal to the row's own** means the blocker is
part of the same cascade and a single restore of the batch root takes both — the caller should
present them as one deletion. **Different** is the only case a caller must surface, because two
separate restores are genuinely required.

`meta` extends the usual page meta rather than replacing it — this is the first list that is both
truly paged and carries fields that are not a roll-up of the page:

```jsonc
{
  "nextCursor": null,
  "hasMore": false,
  "retentionDays": 90, // the SERVER's period
  "retentionActive": false, // whether anything is actually deleted
}
```

Both are **installation configuration, not organisation data**, and they are served here because a
client that hardcoded the period would be silently wrong on any host that overrode it. Read them
together: `retentionActive: false` is the shipped default, and it means deleted work is kept
indefinitely — a countdown rendered from `retentionDays` alone would state a consequence the
installation does not deliver.

The same two fields ride on every **organisation** response — `GET /organizations`,
`GET /organizations/:orgSlug`, `POST /organizations` and `POST /invitations/accept` — so the shell,
which already reads that list, can word the delete confirmations without a request of its own
(`docs/TECH_DEBT.md` #140). They are **additive** (`retentionActive: boolean`,
`retentionDays: integer`), authenticated like the rest of the response, and are the same installation
values `…/deleted` serves, repeated per organisation rather than per member. They are never on
`/version`, which is `@Public()`. They sit on the organisation deliberately, only because the shell already
loads that list; they become part of `/api/v1` at 1.0, and any further installation-wide setting goes on
a dedicated endpoint, not on the organisation. `retentionActive: false` means items are kept
indefinitely, so `retentionDays` alone is never a countdown.

#### Restoring a resource or a calendar (ADR-0195)

`POST …/resources/:resourceId/restore` and `POST …/calendars/:calendarId/restore` — no body, `200`
with the restored root. They restore exactly the deletion the row belongs to (`deleteBatchId`): a
resource group takes the whole branch deleted with it, a calendar takes the exceptions deleted with
it, and **nothing deleted separately** comes back. They are all-or-nothing: if anything in the
deletion is blocked, nothing is written. Gate order is `403` (permission), `404`, then the refusals
below; restoring an already-active row is a no-op `200` that records nothing. The permissions are
`resource:restore` / `calendar:restore` (Planner and Org Admin), and an **ORG** calendar additionally
needs `calendar:manage_org`. Audited as one `resource.restored` / `calendar.restored` row.

| Status | `details.reason`                                       | When                                                                                                                                                                                                                     |
| ------ | ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 409    | `PARENT_DELETED`                                       | The parent group (or a calendar's project) is still deleted, or the id is a **member** of a group's deletion. `details.blockedBy` is as in the bin.                                                                      |
| 409    | `CALENDAR_DELETED`                                     | A resource in the deletion uses a calendar that is deleted. `details.calendar` is `{ id, name, deleteBatchId }`. Restore the calendar first. The hierarchy restores refuse the same way (below).                         |
| 409    | `NAME_TAKEN` / `CODE_TAKEN`                            | A live row, **archived or not**, holds a name (or a resource's code) the deletion needs. `details.conflicts[]` is `{ field, value, id, archived }`, capped at 5, with `details.total`. Nothing is renamed automatically. |
| 422    | `RESOURCE_PARENT_NOT_GROUP` / `RESOURCE_TREE_TOO_DEEP` | The parent has stopped being a group, or the branch no longer fits under it. `details.parentName` names the parent to fix.                                                                                               |

A name or code taken in the instant between the check and the write (a create takes no lock the
restore holds) is caught by the unique index and answers the same `409`, with `details.reason` set
to `NAME_TAKEN` or `CODE_TAKEN` but **no** `conflicts[]` or `total`: read `reason`, not the list.

A calendar restore also marks every active plan that uses the calendar "edited since calculated", so
its next recalculation uses it again; the scheduling engine itself is untouched.

#### Restoring a client, project, plan or activity onto a deleted calendar (ADR-0201)

| Status | `details.reason`         | When                                                                                                                    |
| ------ | ------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| 409    | `PARENT_DELETED`         | The parent is still deleted. Reported before either calendar reason.                                                    |
| 409    | `CALENDAR_DELETED`       | The batch uses a calendar deleted outside it.                                                                           |
| 409    | `CALENDAR_OTHER_PROJECT` | The batch uses a project calendar that now belongs to another project. `details.calendar.deleteBatchId` is `null` here. |

`POST …/clients/:clientId/restore`, `…/projects/:projectId/restore`, `…/plans/:planId/restore`,
`…/activities/:activityId/restore` and `…/plans/:planId/activities/restore-batch/:batchId` refuse with
**409 `CALENDAR_DELETED`** when the batch they would bring back contains a plan or activity that uses a
calendar which is deleted and was **not** deleted in the same batch. The engine schedules a deleted
calendar as round-the-clock time, so a restore that allowed it would finish the programme early with
nothing on screen to say why (`docs/TECH_DEBT.md` #519). The envelope is the one above:

```jsonc
{
  "error": {
    "code": "CONFLICT",
    "message": "Restore the calendar first.",
    "details": {
      "reason": "CALENDAR_DELETED",
      "calendar": { "id": "…", "name": "Mon-Wed", "deleteBatchId": "…" },
    },
  },
}
```

- **One calendar is named**, the lowest id; restoring it may reveal the next. `name` is `null` only for a
  calendar row that no longer exists.
- The check runs before the first write, so a refusal changes nothing and records no audit event.
- A project's **own** calendars, swept with it, come back with it and are not a blocker; an
  **archived** calendar is live (ADR-0053 §4) and is not one either.
- `PARENT_DELETED` is reported first when both apply.
- **409 `CALENDAR_OTHER_PROJECT`** (ADR-0201 D5) is the second refusal on the same routes: a plan or
  activity in the batch uses an active **PROJECT**-tier calendar that now belongs to a different project
  (the narrowing guard now counts rows in Recently deleted and refuses that narrowing, so the state
  arises only from a narrowing made before `docs/TECH_DEBT.md` #530 was fixed, or by another route).
  `details` carries `calendar` `{ id, name, deleteBatchId }` and
  `projectId`, the project the calendar now belongs to; `calendar.deleteBatchId` is **`null`**, because the
  calendar is live. It is checked after `CALENDAR_DELETED`, and `PARENT_DELETED` outranks both. It is a
  different string from the **422** `CALENDAR_WRONG_SCOPE` a binding write answers with. The cure is to make the
  calendar organisation-wide again (promote, always allowed). Rows restored with no batch id are not checked.
- **A calendar stranded by an older delete is restored with its project (ADR-0201 D6).** A PROJECT-tier
  calendar that was deleted on its own before its project was deleted is not swept with the project,
  and neither restore could go first. A project or client restore therefore brings it back in the same
  transaction, with its exceptions, when a plan or activity in the batch uses it and its project is among
  those restored; a `NAME_TAKEN` `409` is returned first if the project already holds a live calendar of
  that name. A plan or activity restore does not do this: its project is active, so the calendar's own
  restore is open.
- Plans and activities that were **already** live on a deleted calendar before this check are not
  repaired; restoring the calendar still marks their plans "edited since calculated".
- Every restore (including `POST …/calendars/:calendarId/restore` for a PROJECT calendar) takes its
  ancestors `FOR SHARE`, top-down (client, then project), and a client or project delete takes its own
  row `FOR NO KEY UPDATE` before it reads its subtree (ADR-0201 D3, `docs/TECH_DEBT.md` #520). A restore
  and a delete of its ancestor therefore end consistently: either the delete sweeps the restored rows, or
  the restore answers `PARENT_DELETED`. Nothing is left active under a deleted ancestor, and the loser
  waits rather than failing.

### The organisation overview (ADR-0098)

`GET /api/v1/organizations/:orgSlug/overview` — the screen every sign-in already lands on.
Not paginated, and it carries **no `meta`**: there is nothing to add.

**One endpoint, not one per section.** All three sections resolve the same organisation, check
the same permission and read the same database in the same request, so partial failure is not a
real mode — per-section isolation buys nothing and costs a second round trip on the coldest path
in the product.

Two shape rules are load-bearing and worth stating here rather than only in the DTO:

- **`changedBy` is a discriminated union, never a nullable name.** `{ kind: 'MEMBER', name }`,
  `{ kind: 'FORMER_MEMBER' }` and `{ kind: 'UNKNOWN' }` are three different facts. A nullable
  string collapses the last two into an absence a reader cannot tell from a defect. Names are
  resolved **through the organisation's membership**, never through `users` directly — which is
  what stops this endpoint turning an arbitrary user id into a display name.
- **Sections the caller may not read are OMITTED, not zeroed.** `liveInvitationCount` and
  `expiredInvitationCount` are absent without `invitation:read`, **together or not at all** — one
  permission, one read, and "1 has expired" with no idea whether any are live reads as worse news
  than it is. `expiringDeletedCount` is absent unless the caller may restore **and** hierarchy
  retention is armed on this host. A zero is a fact about the organisation; an absence is a fact
  about the reader, and sending `0` would tell a Contributor there is an answer they may not have.
- **Invitations are counted in two, and `pendingInvitationCount` is gone.** That field summed two
  facts a reader acts on differently — one they chase, one they must re-send, because `accept()`
  refuses an invitation past `expiresAt` — and it filtered on `status` alone, so it counted
  soft-deleted rows that `GET …/invitations` excludes. The landing's number and the list it links
  to could therefore disagree. Both now use one shared predicate
  (`modules/invitations/invitation-predicates.ts`), and both counts are computed against a single
  instant so a row expiring between two reads cannot land in neither or in both. They are separate
  counts rather than a total and a subtrahend: the two are different actions, and subtracting two
  separately-read numbers can go negative under concurrency.

- **Each row says whether its figures are current**, in three states that are deliberately not one
  flag. `scheduleComputedAt` is `null` for a plan that has never been calculated;
  `editedSinceCalculated` is true when a **scheduling input** of the plan has changed since it was. "Never calculated"
  and "calculated and then edited" are different facts a planner acts on differently, and a single
  `stale` boolean collapses them into an absence the reader cannot tell from a defect. The third
  state — current — is `scheduleComputedAt` set and `editedSinceCalculated` false, and the screen
  renders **nothing** for it.

  **Every plan response also carries `canReadCost`** — the caller's own `cost:read` in the plan's
  organisation, the check the activity and resource reads redact cost with. Cost fields read `null`
  both when unset and when withheld, so this boolean is the only way to tell them apart; it is per
  caller, not per plan, and read-only (`docs/TECH_DEBT.md` #62). A client talking to an API that
  predates it must treat it as absent and derive the answer from the role.

  **The plan resource carries the same flag.** Every response that returns a plan (`GET`, list,
  create, update, restore) includes a read-only `editedSinceCalculated`, computed by the same rule
  (`isEditedSinceCalculated`), so the plan workspace's status bar and this overview cannot disagree
  (`docs/TECH_DEBT.md` #452). It is not accepted on writes (the whitelist refuses it). A plan never
  calculated reads `false` there too; the workspace tells that state apart from its activities'
  dates.

  The comparison is `schedule_inputs_changed_at > scheduleComputedAt`, in both sections ("Where the
  work stands" and "Recently changed"). `plans.schedule_inputs_changed_at` is stamped, in the edit's
  own transaction, only by a write the CPM engine reads: a duration, type, constraint, progress,
  calendar or WBS-parent change, a link's type or lag, an assignment's rate, units, driver flag or
  join delay, a plan's scheduling options or data date, and an activity, link or assignment created,
  deleted or restored. A lane move, Arrange, a rename, a cost or EV field, a steps edit, a plan's
  name or currency do not stamp it, and nor do `PATCH …/positions` or a placements batch that only
  changes lanes. `changedAt` is deliberately **not** what is compared: it answers "was any row
  written", orders the list, and still advances on a lane move. Calendar, shift and exception edits
  and a resource's `maxUnitsPerHour` or calendar do not stamp the column either, so such a plan can
  read as current when it is not (`docs/TECH_DEBT.md`). It costs **no extra query** — one more
  column on a read that already runs.

  **What it does NOT claim.** It knows only that nothing has been WRITTEN since the calculation, not
  that the dates are right; a plan whose calendar changed under it is stale in every sense that
  matters while this says nothing at all. It rests on a property of the write path —
  `stampScheduleComputedAt` writes `schedule_computed_at` and never `plans.updated_at` (ADR-0022),
  pinned by `schedule/stamp-no-user-columns.structural.spec.ts`, because a recalculation that
  bumped `updated_at` would leave every freshly-calculated plan reporting as edited-since, for ever,
  with nothing looking wrong. And Auto-arrange is a known false positive: it writes `lane_index` on
  every activity it moves, which is an edit by this rule and not one by a planner's.

- **`planStanding` is where each recently-changed programme stands**, and it is **omitted rather
  than emptied** for a caller without `schedule:read` — the same rule as the invitation counts, at
  section granularity. Present-and-empty means "you may see this, and there is nothing to see";
  absent means "this is not yours to see". The gate runs **before the read is issued**, never after
  it returns, so the cost is not paid for an answer that is then deleted. In practice every member
  role holds `schedule:read` (pinned by `common/auth/org-permissions.spec.ts`), so the absent branch
  is unreachable through any role this product can currently mint — it is pinned in the service unit
  suite rather than the API e2e for that reason.

  **It is ordered flagged-first**: any row whose `flags` object is non-empty is promoted to the
  front, and everything behind it keeps the `recentlyChanged` order, stable within each group. The
  rank is a **boolean** rather than a count or a severity — a plan with four visual conflicts is not
  more urgent than one with a broken constraint, and the four flag kinds are not comparable. This
  section used to borrow `recentlyChanged`'s order outright; that made recency, which is intrinsic
  to _what happened and who_, the rule for a section answering _is the programme healthy_, so the
  one place reporting programme health had no say in what a reader saw first
  (`docs/DECISIONS.md`, 2026-09-16).

  It covers exactly the plans `recentlyChanged` covers, and reads **only columns the last
  recalculation persisted**: the **placed** finish (ADR-0148) for `projectFinish`, the flag counts, and the active
  baseline's frozen finish. `baselineMovement` compares the two **on the baseline's basis**
  (`docs/TECH_DEBT.md` #405 (b)): placed against the latest frozen `placed_finish` for a
  baseline. **The CPM engine is not invoked** — `computeSchedule` is not imported by
  the read or by the pure derivation beside it, pinned by
  `modules/overview/plan-standing-engine-free.structural.spec.ts` — so the ADR-0034 recalculation
  parity gate is untouched by construction.

- **`baselineMovement` is a three-valued union, never a nullable number.** `MOVED` carries signed
  `workingDays` (positive is later); `UNCHANGED` carries the baseline it matched; `NOT_ASSESSABLE`
  carries one of five reasons — `PLAN_EMPTY`, `PLAN_NOT_SCHEDULED`, `NO_BASELINE`,
  `BASELINE_HAS_NO_FINISH`, `CALENDAR_UNUSABLE`. A `?? 0` would tell a reader their unbaselined
  programme is exactly on the plan they never captured, so the union has **no numeric fallback** and
  the compiler refuses that shape. The reasons are ordered by what the reader can do about it, so a
  brand-new plan (for which the first three are all true at once) is told the first thing that needs
  doing rather than the last thing that failed.

  **The measurement frame is the revision comparison's**, not a second one: working time on the
  **plan's own calendar**, divided by the **baseline's frozen** hours-per-day factor (ADR-0068,
  ADR-0125 D4). Two numbers on one product derived on different calendars is a worse defect than any
  residual in either. `CALENDAR_UNUSABLE` exists because that frame can legitimately fail for one
  plan — a calendar with no working time at all is reachable from ordinary input
  (`docs/TECH_DEBT.md` #79) — and a per-plan fault must not answer the first screen after sign-in
  with an error for the whole organisation. (Unguarded it is a **500**, because the read builds the
  port with `buildPlanCalendar` rather than the 422-raising `buildPlanCalendarOrReject` the two
  recalculation seams use; either way one emptied calendar among eight would take the landing down
  for every member.)

- **`flags` omits zero-valued keys.** A row printing four zeroes buries the one that is not; an
  absent key means "nothing to report", which is a different statement from "reported: none". The
  response carries **no cost, rate or budget field at any depth**, so `cost:read` changes nothing
  about it — pinned by `modules/overview/plan-standing.cost-keys.structural.spec.ts`, because the
  plausible failure is a later edit adding a money column "for completeness" on the one screen every
  member of the organisation sees.

**"Recently changed" is ordered by `GREATEST(plan, newest activity, newest dependency)`**, not by
`plans.updated_at` — editing an activity does not stamp its plan, and neither does the CPM
recalculation (ADR-0022). An ordering on the plan row alone ranks a plan somebody has been working
in all morning below one whose name was corrected last week, and every row on the screen still
looks correct.

**`?recentPlanIds=<uuid>` (repeatable, at most 5) resolves ids to `recentPlans`** — the browser's
"Jump back in" list. The client stores plan **ids only** and asks for their current names on every
load, which is what makes a rename correct itself and a plan the reader has lost access to
disappear rather than 404 on click. It rides on this request rather than taking one of its own:
that is the constraint that made the section acceptable on the coldest path in the product.

That parameter hands the server ids the caller may have no right to, so **the four ways an id can
fail are indistinguishable by design**: deleted, another organisation's, unreadable, and never
real all produce a byte-identical response. There is no `reason` field, no partial-failure list and
no dropped count, because any of them would turn this into an existence oracle for every plan in
the installation, reachable by any member. `recentPlans` preserves **the caller's order** — that
order is the browser's own recency and the server has no basis to improve on it. A malformed id or
more than five is a **422**: a client sending a non-UUID has a bug rather than a permission
problem, and saying so discloses nothing about the organisation's contents.

### The staff console (ADR-0086), and its one write

`/api/v1/staff/*` is **not part of the customer API**, and the difference is enforced rather than
documented: the routes are guarded by `StaffGuard`, the handler receives a `StaffPrincipal`, and
that type is not assignable to `Principal` in either direction — so a staff route reaching customer
data is a compile error. Three properties follow, and they are unlike the rest of this file:

- **Every non-staff caller gets a uniform `404`, never `403`.** An authenticated member, an Org
  Admin and an allowlisted address that has not verified all get the same answer an unmapped route
  gives — **the same status and the same body** (`{"error":{"code":"NOT_FOUND","message":"Not found"}}`)
  for a signed-in non-staff caller, because `AllExceptionsFilter` replaces Nest's own
  `Cannot GET /api/v1/…` 404 text, which echoed the method and path (`docs/TECH_DEBT.md` #459). A 403
  would tell a prober their guess was interesting. Residue, not claimed away: the controller's throttle
  adds `x-ratelimit-*` headers and a `429` after 30 requests a minute that no other route has, and an
  anonymous caller gets `401` on `/api/v1/staff/*` and `404` elsewhere. On the web side a non-staff
  `/staff` also loads the staff route's code chunk and asks `GET /api/v1/staff/me` (which writes a
  `staff.access_denied` audit row); an address that is not a page does none of those.
- **Every route is audited, including the reads.** The ordinary rule (a read earns no row) is
  deliberately inverted here, because on this surface the read _is_ the privileged act. A route
  census assertion derives this from the path, so a staff route added later is covered the day it
  is written.
- **Tighter throttling than the global limit** — 30 requests a minute, declared once on the
  controller. Declared once, but **counted per route handler**, so the ceiling across the ten
  staff routes is 300 a minute rather than 30 (`docs/TECH_DEBT.md` #315). That matters here because
  every successful hit writes an `audit_events` row and nothing can prune that table.

`POST /api/v1/staff/probe-results` is the surface's **first write** (ADR-0086 D6 claims one already
existed; it did not). It records a canvas performance reading taken **in the operator's own
browser**, and its shape is decided by three rules worth stating here:

- **One row per limb, one `runId` per press.** A scenario may be measured at more than one scale,
  and each scale is its own row. `201` returns the stored rows in limb order — an array, not a
  single row.
- **`runId`, `recordedAt` and `apiVersion` are server-set and are refused from the body** (`422`,
  via `forbidNonWhitelisted`). A client-minted grouping id lets one machine's numbers be filed under
  another's; a browser clock is neither trustworthy nor monotonic against the database's, and it is
  the retention predicate; and the API's version is a claim about a process the browser cannot
  observe.
- **`sweepId` is the one grouping fact the client supplies, and `NULL` is a fact too** (ADR-0130).
  It groups the presses of one **sitting** — one operator's decision to take every reading the probe
  can take — which is unobtainable server-side, because only the client knows four separate POSTs
  were one act. It is validated as a UUID and stored verbatim; the read does not filter on it, and
  the grouping happens client-side over the page already fetched. **Absent means the reading was a
  single press**, and a `DEFAULT` would claim membership of a sitting that does not exist. What a
  forged or reused id can do is bounded and stated in ADR-0130 D3: it can misfile which sitting a
  reading appears under, and nothing else — every row still carries its own server-set `runId`,
  `recordedAt`, `apiVersion` and `recordedByLabel`. `framesPerPhase` rides beside it and says which
  **protocol** produced the row; without it a thirteen-second check and a two-minute measurement are
  indistinguishable months later, and only one of them was ever eligible for a verdict.

**The server stores the samples and the thresholds they were measured against, and does not judge.**
There is no `verdict` field and adding one would be a behavioural change rather than a convenience:
the verdict is derived on read by the one shared judge the CLI also uses, so a row stays readable
against the bar it was actually taken under rather than the bar in force when somebody reads it.

`scenarioId`, `limbId` and `preset` are **shape-checked and deliberately not value-checked**.
`apps/web` and `apps/api` release as separate images (ADR-0027), pulled independently (ADR-0047), so
an enum on the server would `422` a measurement taken by a newer web bundle for the whole skew
window — losing the reading on the one machine that can produce one. `limbKind` is the exception and
carries a value list, because it is a **structure discriminator** a reader dispatches on to
interpret the samples.

`GET /api/v1/staff/probe-results?limit=` (1–100, default 50) reads the history newest first and
answers `{ data, meta: { total } }`. `total` is every stored row, counted in the same transaction as
the page, so a client can tell "fifty is everything" from "fifty is a page" and say "showing 50 of
312". **There is still no cursor**, and that stopped being a bound the day one press could write six
rows: ADR-0130 gave the table a control that writes a whole sitting per press, so fifty rows is
roughly eight sittings. A total names the state without making the older sittings reachable;
`docs/TECH_DEBT.md` **#271** carries the cursor (`meta.nextCursor`/`meta.hasMore`, this file's own
standard), which is what lets a reader walk back into their history. A client talking to an API that
predates `meta.total` must treat it as absent and claim no number.

`GET /api/v1/staff/diagnostics` is the surface's **first read of customer work data**, and it
returns integers only (ADR-0140). Each registry entry answers one named question with how many rows
were examined, how many answer it, and how many plans and organisations those rows fall in. **No
plan, client, project or activity is ever named, at any size**, and nothing is re-identifiable from
"17 of 1,284 across 3 plans".

Beside those counts the row carries the **registry's own literals** — `id`, `label`, `nature` and
`unit` — each a member of a closed union the registry exports, each a fact about the QUESTION and
never about the installation. `unit` says what one examined row IS (`activity`, `plan` or
`history-entry`): the sentence names that noun out loud, and until `docs/TECH_DEBT.md` #362 it was a
hard-coded literal, so the two entries that do not count activities reported their counts as counts
of activities. A closed union rather than free text is what keeps the structural gate able to tell a
registry literal from a value somebody interpolated.

It **narrows ADR-0086 D6** rather than sitting outside it — the SQL reads `activities`, `plans`,
`resource_assignments`, `resources` and `activity_history_entries` — and the narrowing rests on three clauses, of
which the second is load-bearing for anyone reading this file while deciding what to add next:

1. the disclosure is bounded by the **return type**, not by the query's reach;
2. **the route takes no parameter of any kind, ever.** An organisation filter, a plan filter or a
   date range would turn a count into a differencing oracle over customer data — count with org X
   excluded, subtract — and every argument for the route collapses. A structural gate refuses an
   input decorator on the handler, so this is not a convention and a filter is not a small change:
   it is a new decision needing its own ADR;
3. the registry is closed and every entry produces one fixed all-numeric row, so "add a diagnostic"
   cannot become "add a field".

The registry holds **nine** entries since 1.1.0 (seven that described pre-1.1 data were removed with
it, ADR-0215). The three `history-entries-*` entries are the **first time-relative diagnostics**: a fixed 28-day
window written as a SQL literal (a property of the question, never a parameter, so clause 2 holds),
and like every entry they return counts only — nothing of an entry's actor or `changes` is projected.

What it replaces is `docker compose exec db psql` on the host — wider, unaudited, unrated, and
unreachable by the person who needs the number. Like every route here it writes one
`staff.panel_read` row naming the panel and never its contents, and it is throttled at the
controller's 30 / 60 s per handler.

### Browser crash reports (ADR-0211)

`POST /api/v1/crash-reports` is where a signed-in browser reports a screen crash. It is the one
route here that is **authenticated but has no organisation scope and no role check**, like
`GET /api/v1/me`: any valid session may post, no field of the principal is read, and none is stored.
An anonymous request answers `401`, so a crash on a sign-in or share-link screen is not reported.

```text
Request   { name?, message?, stack?, componentStack?, routeId?, boundary?: 'route' | 'app', webVersion? }
Response  200 { "data": { "reference": "7F3A9C" | null } }
          401 no session · 429 more than 10 a minute from one address (the throttler keys on `req.ip`)
          400 unparseable JSON, `null` or a bare string · 413 over 64 KB (both answered before auth)
```

- **Deliberately `200` for any body that parses, and `200` does not mean stored.** The caller is a crashed screen that cannot act on a `422`,
  and one rejected field would lose the whole report, so the body is normalised and dropped rather than
  validated. `reference: null` means nothing was stored or counted: the body was unusable, the table
  already holds its 1,000 distinct crashes (a repeat of a stored crash still counts), or the write
  failed. A client must show a reference only when it is non-null.
- **Cleaned on the server before it is written.** In the message, a URL is reduced to scheme and host
  (a path is where a customer's slug lives), and a rooted path, a host-with-path, any token carrying a
  query, a regular-expression literal, an email (any script), a UUID, a digit run of four or more (any
  script) and a quoted value are replaced; frames keep a same-origin path and nothing else. What it
  cannot recognise survives: an unquoted single word in a third-party message. The browser family and major version come from the `User-Agent` header, which is never stored,
  and no user, organisation, address or correlation id is stored at all. The reference is the first six
  hex characters of the dedupe hash: display only, not unique by contract.
- **Unaudited** (`BROWSER_TELEMETRY` in the audit census), and absent from the organisation export.

`GET /api/v1/staff/crash-reports` is the read: a **staff** route (uniform `404` for anyone else, the
controller's 30 / 60 s per handler, and one `staff.panel_read` row naming the panel `crashes` and never
its contents). It is the Screen crashes panel in the console's Conditions group.

```text
Response  200 { "data": CrashReportRow[], "meta": { total, cap, capReached, seenLast7Days } }
CrashReportRow { id, reference, boundary, errorName, message, routePattern, webVersion, browser,
                 browserMajor, stack, componentStack, count, firstSeenAt, lastSeenAt }
```

- **Newest first, at most 50 rows**, by `last_seen_at` then `id` on the table's one index. `total` is
  every stored crash and `seenLast7Days` the number last reported within seven days, which drives the
  console's "Needs attention".
- **`capReached` means new kinds of crash are not being recorded.** At 1,000 distinct rows a new
  fingerprint is dropped until old ones expire after 30 days; a repeat of a stored one still counts.
  The panel says so in words, because a full table otherwise looks like a quiet one.
- **An empty list means nothing arrived, not that nothing happened:** signed-out and share-link screens
  are not reported.

## Pagination, filtering, sorting

- **Cursor-based** pagination for lists: `?limit=20&cursor=<opaque>`; responses
  include `meta.nextCursor` and `meta.hasMore`.
- Filtering via explicit query params; sorting via `?sort=field&order=asc|desc`.
- **A list declares `order` only if it honours it.** The shared
  `PaginationQueryDto` deliberately does **not** carry `order`: it used to, which
  meant every list advertised a sort-direction param in its OpenAPI while all but
  one ignored it. A documented no-op is worse than an absent feature — the client
  sends `order=desc`, gets a `200`, and reads the wrong page with nothing to
  suggest anything went wrong. Most lists have a fixed direction that is a
  product decision (a member roster reads oldest-first; a note thread reads
  newest-first), and that is fine; it is advertising the opposite that is not.
  To make a list's direction caller-controllable, declare `order` in **that
  list's** query DTO and thread it into the `orderBy` — a `(created_at, id)`
  keyset is direction-agnostic provided both terms flip together. See
  `ListBaselinesQueryDto`, the one list that does.
- Always cap `limit` server-side to a sane maximum.
- A list that is **inherently bounded and caller-owned** (e.g.
  `GET /organizations` — only the caller's memberships, no filters) may return an
  unpaginated array; note the exemption at the endpoint. Revisit if the set can
  grow large.

## Batch mutations

- A batch write uses **`PATCH`** on the collection with an array body whose items each carry
  their own `id` and optimistic-lock `version` — e.g.
  `PATCH …/plans/:planId/activities/positions` with `{ positions: [{ id, laneIndex, version }] }`.
  No verb-in-path (`:batchMove`) and no `POST` (which reads as "create a resource"). A `positions`
  row may instead (or also) carry a `swimlane` lane (see "Swimlane placement").
- Batch writes are **all-or-nothing**: if any item fails its scope check (`404`) or version
  check (`409`), the whole batch is rejected and nothing is written. Cap the array server-side.
- `PATCH …/plans/:planId/activities/parents` with `{ parents: [{ id, parentId, version }] }` is the
  WBS-membership sibling — a `null` `parentId` files the activity back at the top level. `parentId`
  is **required but nullable**: this is a batch of complete rows, not a partial `PATCH`, so an
  omitted field is a validation error rather than a silent "top level". Unlike `positions` it is
  **structural**: `parentId` feeds the engine's WBS rollup, so a committed batch leaves the plan's
  computed dates stale until the next recalculation.
- `PATCH …/plans/:planId/activities/placements` with
  `{ placements: [{ id, version, constraintType, constraintDate, visualStart, laneIndex }] }` is the
  third member of the family: where an activity goes **in time**, and optionally in lane. Every
  field is **required but nullable**, the `parents` rule — an omitted field is a validation error,
  never a silent clear — with one field where null carries a different meaning: a null `laneIndex`
  leaves the lane unchanged, because a bulk time shift moves bars along x and must be able to leave
  y alone. It carries placement fields and nothing else, so a bulk move cannot rename forty
  activities, and a `WBS_SUMMARY` is `422 SUMMARY_NOT_BULK_ELIGIBLE` (a summary's dates are an
  engine rollup, so there is nothing on it to place). **Structural**, like `parents`. A caller
  that sends rows it did not author is `GET …/plans/:planId/schedule/levelling-application`
  (under **Schedule**): its `rows` are this route's rows exactly: send `data.rows` as the `placements` array, and do not
  send when `rows` is empty (the batch takes 1 to 2,000).
- **A batch delete is a `POST`, not a `DELETE`.** `POST …/plans/:planId/activities/bulk-delete`
  with `{ activities: [{ id, version }] }` returns **200** with
  `{ deleteBatchId, activityCount, dependencyCount }`. `DELETE` on the collection has no body in
  any framework a client can rely on, and the rows carry versions; the batch-write `PATCH` rule
  above does not extend to deletion. Every swept row shares **one** `deleteBatchId` — that is the
  point of the endpoint rather than a detail, because it is what makes the undo one restore rather
  than N, and what keeps a link between two deleted activities restorable at all. Leaf-only: a
  `WBS_SUMMARY` is `422`, since deleting one cascades to its whole subtree.
- `POST …/plans/:planId/activities/restore-batch/:batchId` (**200**) reverses it — every activity
  back with its **original id**, so the dependencies between them come back too. Re-creating the
  activities instead would mint new ids and silently drop that logic, which is a different schedule
  wearing the same shape.
- `DELETE …/activities/:activityId` answers **200 with `{ deleteBatchId }`**, not `204`. The id has
  always existed — `cascadeSoftDelete` assigns one per delete, covering the whole subtree when the
  activity is a `WBS_SUMMARY` — but a bodiless response meant a client could not call
  `POST …/plans/:planId/activities/restore-batch/:batchId` on the rows it had just deleted. That is
  why undoing a copied WBS band had no redo (`docs/TECH_DEBT.md` #113): the undo deletes the copy's
  root and lets the cascade run, and the redo needs an id nobody was told. It is one of the few
  `DELETE`s here that is not `204`, and the reason is the "can the caller derive it?" test the
  §"200 or 204" rule applies: this caller genuinely cannot. Note what moved — the **status code**,
  204 → 200. A caller reading the body is unaffected; one branching on the status, or a generated
  client treating 204 specially, is not, and five of this repository's own e2e specs had to change
  `.expect(204)` to `.expect(200)`. This entry said "additive rather than breaking" until the API
  review put that claim next to the diff disproving it (ADR-0076).
- **Single-row deletes take an optional `version`** (`docs/TECH_DEBT.md` #450):
  `DELETE …/activities/:activityId?version=N`, `DELETE …/dependencies/:dependencyId?version=N` and
  `DELETE …/assignments/:id?version=N`, and `POST …/activities/:activityId/dissolve` with a body
  `{ "version": N }`. **Opt-in and additive:** without it every route behaves exactly as before. With it, the
  row is locked inside the delete's own transaction and compared before anything is touched; a row at any
  other version answers **409** with `details.reason: "STALE_VERSION"` and nothing is deleted, audited,
  stamped or recorded, and a row already gone answers 404. This closes the one-round-trip window in which a
  colleague's write could land between undo's re-read and its delete. A query parameter, not a body, on
  `DELETE` (intermediaries handle a `DELETE` body poorly), and not `If-Match` (no route here uses ETags). A
  non-integer or non-positive value is `422`. For a summary the version guards the **root** only; its
  children were covered by the caller's own check (ADR-0176). The `activity.dissolved` audit row now also
  carries `deleteBatchId`, so the `activity.restored` row an undo writes can be joined to the dissolve it
  reversed.
- `POST …/activities/:activityId/dissolve` (**200**) removes a WBS summary's grouping and **keeps
  the work**: its direct children take its own parent, then the now-childless summary is
  soft-deleted, in one transaction. It is a separate endpoint from `DELETE`, not a flag on it,
  because `DELETE` cascades to the whole subtree — the destructive reading must never be the
  default. Restoring a dissolved summary brings back the summary **alone**; the promotion is not
  undone. It returns `{ promoted: [{ id, parentId, version }], deleteBatchId }` rather than `204`, because it
  mutates **sibling rows the caller never named** and bumps each one's `version`: a client cannot
  derive which activities were children, so a bare 204 would leave every cached child stale and
  409-ing on its next save for a reason the user did not cause (the cross-resource-recompute rule
  above, applied to the WBS tree). `deleteBatchId` is the batch the summary's own soft-delete was
  stamped with: `POST …/activities/restore-batch/:batchId` with it restores the summary (same id),
  which is what undoing a dissolve is keyed on. The restore keeps its own gates — `activity:restore`,
  the plan edit-lock (423 once the pen is lost) — so a held id never makes an undo certain. Additive —
  the status and `promoted` are unchanged.
- `POST …/resources/:resourceId/dissolve` (**200**, no request body; returns `{ promoted }`) is the same act for the **resource**
  tree: a `GROUP`'s direct children take its own parent (or the top level), then the group is
  soft-deleted, under the organisation's resource-tree lock. Permission `resource:delete`; a
  non-group is `422 RESOURCE_NOT_A_GROUP`, an unknown, deleted or other-organisation id is `404`.
  It returns `{ promoted: [{ id, parentId, version }] }` for the same reason as the WBS dissolve —
  every promoted child's `version` is bumped. **Unlike the WBS dissolve it is not undone by a
  restore** (ADR-0195 D6): the emptied group appears in Recently deleted and restores **empty**, while the
  promoted resources stay where they were moved. Audited as one `resource.dissolved` row, never `resource.deleted`. A
  **409 `RESOURCE_GROUP_HAS_CHILDREN`** is a backstop only (an active child remained after the
  promotion), not an optimistic-lock clash: nothing was written, and a refetch and retry is safe.
- A batch whose items are individually valid may still be **jointly** invalid. `parents` is checked
  against the **resulting** tree, not the current one, so `[{A→B}, {B→A}]` — two rows that each
  file a childless top-level summary under another — is a `409 PARENT_CYCLE`. Validate the state a
  batch would produce, never row against pre-state. A row naming **itself** as its parent is
  unconditionally invalid input rather than a state-dependent conflict, so it is a distinct
  `422 SELF_PARENT` — `details.reason` is the field a client branches on, and must not mean two
  different things under two different statuses.

## Validation & data types

- Requests validated with `class-validator` DTOs; unknown properties rejected.
- Money is **`BIGINT` minor units** with a per-plan `currencyCode` — never
  floating point — and every money DTO carries an explicit `@Max` ceiling.
  Timestamps are **ISO 8601 UTC** strings.
- **Calendar-day fields** (a date with no time/timezone) are strict `YYYY-MM-DD`
  strings — e.g. an activity's `constraintDate`/`expectedFinish` and its
  **external / inter-project dates** `externalEarlyStart`/`externalLateFinish`
  (ADR-0043 / ADR-0035 §30: imported commitments from another project, gating
  this activity; either/both/neither may be set, and dropped from the schedule
  when the plan's `ignoreExternalRelationships` option is on). A cross-field
  invalid pair returns **422** with a `details.reason` — e.g.
  `EXTERNAL_FINISH_BEFORE_START` when `externalLateFinish` precedes
  `externalEarlyStart` (N26), alongside a nullable-safe DB CHECK backstop.
- A plan's **scheduling options** are booleans on the plan resource
  (`makeOpenEndsCritical`, `useExpectedFinishDates`, `levelResources`,
  `ignoreExternalRelationships`, …); each defaults to a behaviour-preserving
  `false` and is set with a targeted PATCH. The computed `GET …/schedule/summary`
  roll-up carries `externalDrivenCount` (how many activities an external bound
  drove) — engine-derived on a recalculation.
- `projectFinish` — on `GET …/schedule/summary`, the recalculate response and a share link's
  `GET /share/plan` alike — is the **placed** finish: the latest drawn finish, which a hand-placed
  bar can push past the network's earliest finish (ADR-0148, `docs/TECH_DEBT.md` #404).
- With `levelResources` on, the levelled fields (`leveledStart` / `leveledFinish` on each activity,
  and the summary's levelling roll-up) are computed from where each bar is **drawn**: levelling starts
  every participant at its placed start, or its early start when it is unplaced, and a bar it does not
  delay keeps its drawn start (ADR-0166, #413). Levelling never moves a bar; the levelled dates are a
  ghost overlay. The Critical Path Test is the one reader that levels on the network span instead.
- **Levelling follows the links** (`docs/specs/logic-aware-levelling/`): a follower of a delayed
  activity is levelled no earlier than its links allow from where the predecessor is levelled. So
  `leveledStart` / `leveledFinish` / `levelingDelayDays` are non-null where levelling moved the
  activity **for a resource or because a predecessor moved**: an activity that holds no capped
  resource, and a milestone, can now carry them. A mandatory-constrained, started, level-of-effort or
  summary activity is never moved by a link, and an LOE predecessor pushes nothing. Nothing is
  filled back in behind a re-placed activity. **Existing levelled plans show new ghosts and a later
  levelled finish at the first recalculation after release.**
- `leveledProjectFinish` — on `GET …/schedule/summary` and the recalculate response alike — is one
  definition: the latest of each activity's levelled finish, else its **drawn** finish, over
  non-level-of-effort, non-summary activities (`placed-finish.ts`). So a hand-placed bar that holds no
  capped resource counts where it is drawn and the figure is never earlier than `projectFinish`. It is
  `null` unless at least one activity carries a levelled finish. The summary read took `early_finish`
  as the fallback and counted every activity until the logic-aware levelling M1, and it ignored the
  follower knock-on until the engine change above (`docs/TECH_DEBT.md` #427).
- The `GET …/schedule/summary` roll-up also surfaces **cross-plan staleness**
  (ADR-0045 §5 / ADR-0035 §30.7): `scheduleStale` (a boolean — true when an
  upstream cross-plan plan was recalculated more recently than this plan, so a
  programme recalculate is due) and `staleUpstreamPlanIds` (the upstream plan ids
  driving it). Both are **computed on read** (pull; there is no background push)
  and are **present only for a plan with at least one cross-plan link** — a plan
  with no cross-plan edges omits them entirely, so its summary is unchanged. A
  **programme recalculate** (`POST …/schedule/recalculate-programme`), which
  recomputes the upstream closure upstream-first, clears the staleness.
- An activity's **Earned-Value cost inputs** (ADR-0042 / ADR-0044) are settable
  definition fields: `percentCompleteType` (`DURATION` default / `UNITS` /
  `PHYSICAL` — the measure that earns value), `physicalPercentComplete`, the
  minor-unit `budgetedExpense`/`actualExpense` (cost:read-gated in responses),
  and **`accrualType`** (`START` / `UNIFORM` default / `END`, ADR-0044 §32 /
  ADR-0035 §32). `accrualType` governs **when** the activity's cost is recognised
  in the `GET …/schedule/earned-value` read's Planned-Value time-phasing — START
  at its placed start, END at its placed finish, UNIFORM linearly between them —
  and **never changes a CPM date**; `UNIFORM` is byte-identical to the pre-ADR-0044 phasing on the same span. None of these
  feed the scheduler.
- An activity's **weighted progress steps** (ADR-0044 §2 / ADR-0035 §33) are a
  bulk-replace sub-resource: `GET …/activities/:activityId/steps` lists the active
  steps (seq-ordered), and `PUT …/activities/:activityId/steps` with
  `{ version, steps: [{ name, weight, percentComplete }] }` replaces the whole list
  in one transaction (retained rows updated in place, new ones appended, removed
  ones soft-deleted; the server assigns `seq`). `version` is the parent **activity's**
  optimistic-lock version (the replace bumps it; a stale value is a `409`). Steps
  are activity-write data (`activity:update`, no new permission) and the `PUT`
  **requires the plan edit-lock** (ADR-0028 / ADR-0060 §5) like every other activity
  write — a `423` when enforcement is on and the caller does not hold the pen. The
  `GET` is member-level and never gated. When present,
  their weight-weighted mean `Σ(w·p)/Σw` is the activity's **PHYSICAL** %-complete
  and **wins** over `physicalPercentComplete` (feeding the `GET …/schedule/earned-value`
  read only — never a CPM date); with no steps the manual field stands (parity). A
  step `percentComplete` outside 0–100 is a **422** (`STEP_PERCENT_OUT_OF_RANGE`,
  N28) and a negative `weight` a 422; all-zero weights fall back to the manual field
  and raise the read's `stepWeightZeroCount` warning (N27), never a reject.
- A **resource assignment** (`…/activities/:activityId/assignments`) carries a
  settable **`curveType`** (`UNIFORM` default / `BELL` / `FRONT_LOADED` /
  `BACK_LOADED` / `DOUBLE_PEAK`, ADR-0044 §3 / ADR-0035 §31) — the named P6 loading
  curve the resource-histogram read distributes the assignment's `budgetedUnits` by
  across the activity span. It shapes only the histogram — **no CPM date, no
  levelling** — and `UNIFORM` (the default) is a flat load (byte-identical to a
  flat-rate distribution). It is a plain enum (not cost-gated).
- `GET …/schedule/resource-histogram` reads a plan's **resource loading histogram**
  (ADR-0044 §3 / ADR-0035 §31, `schedule:read` — every member; the units histogram
  is **schedule data, not cost**, so it is **not** `cost:read`-gated). A
  `granularity` query param (`DAY` default / `WEEK` / `MONTH`) sets the shared
  time-bucket axis; `limit`/`offset` page over the **per-resource series** (`data`).
  Each assignment's `budgetedUnits` is distributed across its placed (else early) span per its
  `curveType`, **conserving units** (`Σ buckets === Σ budgetedUnits` per resource);
  the response `meta` carries the shared `buckets` axis, `granularity`, the total
  series count, `hasMore`, and **`curveNormalisedCount`** (N29 — assignments whose
  profile did not sum to 100 and were normalised to conserve units). It reads the
  persisted dates only — no recompute, no CPM date moved, no levelling — and counts
  the load where each bar is **drawn**: the activity's `visual_effective_start` /
  `_finish` pair, or its early dates as a whole when either placed end is null
  (#413). The bar's **last day carries load**: the persisted finish is the inclusive display
  date, so the histogram spreads to the end of that day (a five-working-day bar of 10 units is 2
  a day on all five, not 2.5 over four; `docs/TECH_DEBT.md` #423). A
  granularity too fine for the plan's span returns **422**
  (`HISTOGRAM_GRANULARITY_TOO_FINE`); request a coarser one.

- `GET …/schedule/health-check` reads a plan's **DCMA 14-point schedule health
  report** (health M1, `schedule:read` — every member). A pure read over the
  persisted definition and CPM columns: **the CPM engine is not invoked**, no lock
  or transaction is taken, and nothing is written. The `metrics` array is always
  exactly **14 entries, one per `HealthMetricId`, in ordinal order — never
  sparse**; a metric that could not be computed is present with
  `verdict: NOT_ASSESSABLE` and a typed `reason`, never omitted, never a 4xx.
  The per-metric shape is a documented discriminator on `verdict` (a
  `NOT_ASSESSABLE` row has `measured: null`, `detail: null`, empty offenders).
  Thresholds and the offender cap travel **in the payload** — a client never
  restates either. **The response does not vary by role**: it carries no cost,
  rate or budget field at any depth (metric 10 is narrowed to
  resource-assignment existence and says so in `detail.narrowing`), so one URL
  produces one document — a handover artefact. **Rate limit: 71 requests / 60 s
  per IP** (counted per route handler, `docs/TECH_DEBT.md` #315), derived by the
  critical-path test's rule (at most 20 % of a window in worst-case compute time,
  `floor(12 000 / 169 ms)`) from the redundant-link search's worst-case p95
  (`docs/specs/redundant-link-advisory/m0-measurement.md`, ADR-0196). It was the
  global 100 / 60 s while the route was a pure persisted read; it still does not
  invoke the CPM engine, take a lock or write anything, but it now runs one bounded
  graph search, so it no longer earns the default.
  The response also carries **`advisories`** (ADR-0162 D1): an array **always
  present**, one entry per `HealthAdvisoryId` in tuple order (`ZERO_DURATION_TASKS`,
  then `REDUNDANT_LINKS`), kept **outside** the fourteen metrics and **never counted
  in `summary`**, so the DCMA contract above is unchanged. Each entry has the
  metric's own shape — `id`, `name`, `measured`, `offenderCount`,
  `offendersTruncated`, `offenders` — and is **discriminated on `id`** (OpenAPI
  `oneOf`, ADR-0196 D3); the **denominator of `measured` is per advisory**
  (activities for the first, `relationshipCount` for the second). Both are found
  from stored rows whether or not the plan has been calculated.
  `ZERO_DURATION_TASKS` adds `detail.resourced`, the number of those activities that
  have live resource assignments. **`REDUNDANT_LINKS`** (ADR-0196) lists links whose
  removal cannot change any activity's dates or float whatever the durations
  (another chain of links already pushes the successor at least as far); each
  offender is `kind: 'RELATIONSHIP'`, its `activityId` is the successor, and its
  `note` names the type, the lag if any, and the witness ("already implied through
  B"). Its `detail` is `{ rule, unjudged, searchCapped }`: `rule` is the token the
  caveat sentence is keyed on (`DOMINATED_UNDER_ANY_DURATION`), `unjudged` counts the
  links the rule did not check (a level of effort or summary endpoint, a started or
  pinned successor, an endpoint not among the live activities, or links left when the
  deterministic work limit was reached) and is never folded into `offenderCount`, and
  `searchCapped` says the limit was reached. **The `note` is prose for a person, not
  a contract**: its wording may change, so a client prints it and never parses it.
  The witness in it is abbreviated ("through B and C", or "through B, C and 4 more"
  past two names). The offender list is **sorted** by predecessor label, successor
  label, then link id before it is capped at `offenderCap`, so the same plan lists the
  same links first, on screen and on paper. A client must tolerate its absence and
  an `id` it does not know: the web and API images are recreated independently, so a
  new web bundle can meet an API that predates a row, and an old one an API that has
  added one (the web that reads each row by its own id shipped before the API emitted
  `REDUNDANT_LINKS`).

- `GET …/schedule/health-check/critical-path-test` runs **DCMA metric 12, the
  Critical Path Test, as a read-only what-if** (health M6, `schedule:read` —
  every member). **This route runs the CPM engine — twice** — on an in-memory
  copy of the plan graph: a control pass, then a pass with 600 working days
  injected into the front of the critical path, and the verdict from whether
  the control run's completion carrier moved in step. On a plan that levels
  resources each pass is also levelled by the same rule a recalculation uses
  (`docs/TECH_DEBT.md` #248, closed 2026-09-28), so up to four passes run and
  the carrier is judged on the levelled finish. It levels on the **network**
  span, not the drawn one (#413): a recalculation levels from where each bar is
  drawn, this test asks about the logic, so on a plan with hand-placed bars the
  two levelled schedules can differ and the verdict is the network's. Its parity claim is
  deliberately the report route's WEAKER sibling (ADR-0116 D7): it computes
  **read-only and persists nothing** — no lock, no pen, no write path — proved
  by an e2e reading every engine-owned column back after the call. Returns the
  upgraded metric-12 row in the report's own `HealthMetricResult` shape;
  everything injected (amount, tolerance, subject, completion carrier) rides
  `detail`, so the verdict is reproducible by hand. Its own throttle
  (**14/60 s**) is derived from a committed formula and measurement
  (`docs/specs/schedule-health-check/m6-measurement.md`), never copied from
  the float-paths budget. That measurement was of the two network passes; it
  has not been re-taken with levelling added.

- `GET …/schedule/levelling-application` **previews applying the plan's levelled positions as
  placements** (ADR-0167, `docs/specs/apply-levelled-dates/`, M1; `activity:update` — Planner and Org Admin,
  not `schedule:read`, because it exists to feed a write the caller must be able to make and it runs
  the engine twice as a rule, three times when it has to drop a candidate). **Read-only: no lock, no pen, no write, no audit event**; the
  write is `PATCH …/activities/placements`, whose body is `{ placements: [...] }`: send `data.rows`
  as the `placements` array, and do not send when `rows` is empty (that route takes 1 to 2,000). It
  derives what dragging each levelled bar onto its ghost would write, at once, and the consequences
  of writing it. `rows` are that route's exact row shape (`id`, `version`, `constraintType`, `constraintDate`,
  `visualStart`, `laneIndex: null`): **the stored constraint is carried verbatim**, because a row
  is a complete placement and the batch would otherwise clear it, and `version` is the one the
  preview solved, so a later change fails the write with `409` and nothing moves. `visualStart` is
  a **working day on the activity's own calendar**: a resource that frees up part-way through a day
  gives the next working day's start, never the weekend, and `items[].roundedToNextDay` says so.
  **A target the plan's links refuse is not written** — the engine is asked, this route holds no
  rule about links — and is reported in `leftToLogic`, or in `conflictingPlaced` when the bar
  carries a placement of its own (also named there: a placed bar a written row pushes past its own
  placement). **A bar that moved only because the work before it moved gets no row** when it has no
  placement of its own: it follows its links once the rows are written, so a row would pin it to a
  date. It is named in `followingLinks` instead (an additive field; not a conflict, and empty on a
  plan without chains). A **hand-placed** one does get a row, because its own placement is what the
  knock-on made too early, and `items[].reason` says why each row is written: `RESOURCE` (a resource
  delays it, possibly as well as the work before it), or `LINKS` ("the work before it moved").
  **`rows.length` therefore need not equal the number of bars levelling moved**: followers move
  without rows. `leftToLogic` and `conflictingPlaced` are expected to stay near empty.
  **One press is one step:** `remainingAfterApply` is how many bars levelling would still move
  afterwards, and is reported, not chased. A plan that does not level returns empty
  arrays. `projectFinishBefore`/`After` are the **placed** finish (#404) from a real solve of each
  state. `computedFrom.scheduleComputedAt` lets a client refuse a preview older than the schedule it
  is showing. The array is not capped (the batch route takes 2,000). The response carries no cost
  field, so it does not vary by `cost:read`. Own throttle, **10/60 s**.
  - **Why 10:** a judgement, not a measurement. The engine-only figure after logic-aware levelling M2
    (`docs/specs/logic-aware-levelling/m0-measurement.md`, "M2 measurement record": two solves, p95
    ~0.73 s at capacity 8 and ~0.79 s at capacity 2, at 2,000 activities; a third solve when a
    candidate is dropped) gives 15 by the M6 formula, less a third for the graph load that figure
    leaves out and for the dropped-candidate case. No whole-request figure has been taken.
  - **Status codes:** `200`; `403` without `activity:update`; `404` for another organisation's plan,
    a deleted one or a foreign one; `422 PLAN_START_REQUIRED` for a plan with no start date, and the
    recalculation's `422`s for an unreachable calendar; `429` past the throttle.

- `GET …/schedule/revision-compare?from=<uuid>&to=<uuid|live>` reports **what
  entered and left the critical path** between two computed schedules of one
  plan, and how far the completion moved (revision M1, ADR-0125). Asserts
  **both `schedule:read` and `baseline:read`** — the same grant today, so no
  capability changes, and narrowing either later cannot silently leave the route
  open on the strength of the other. `from` is a baseline of this plan; `to` is
  a baseline or the literal `live`, defaulting to `live`. **The CPM engine is
  not invoked** — both sides are already computed and persisted, so the
  ADR-0034 parity gate is untouched by construction; no lock, no pen, no
  transaction, nothing written, no audit event. **It reports what moved and
  never what caused it**: the payload carries no attribution, ranking or
  contribution field at any depth, because per-change attribution was measured
  order-dependent while the total is order-free. Two honesty properties a client
  must carry to its own surface: `completion.carrier` is **not exact** under a
  same-day tie (both sides persist a date; the engine's own carrier rule
  compares minutes), so the carrier is named and the tie-break stated; and
  `settingsVerdict` is **three-valued**, where `UNKNOWN` means one side never
  recorded the criticality rule its numbers came from and **must never render as
  a match**. `from` = `to` is 422 with `details.reason` `SAME_REVISION`; a
  revision of another plan or org is **404, never 403**. `entered`/`left` are
  capped at 200 with the cap and the true totals in the payload. Shares the
  global 100/60 s budget — measured, not assumed: p95 58.7 ms at 2,000
  activities (`docs/specs/revision-compare-delta/m1-f3-measurement.md`). **That
  figure is the delta-only request, which is not the one a client sends**: the
  panel always asks for `changes` and `ghosts`, and until 2026-09-10 the harness
  passed no `include` at all, so the classifier and the two geometry builders
  had never been timed over HTTP (`docs/TECH_DEBT.md` #254). Both configurations
  are now measured back to back in one process, and the client's clears the
  250 ms bar with about a hundred milliseconds of headroom
  (`docs/specs/revision-compare-delta/f3-include-measurement.md`). The **cost of
  the projections is deliberately not published as a ratio**: repeated on one
  machine it moved 1.04x–1.22x, a spread wider than the difference it measures,
  so what travels is that they are a small fraction of a request the bar already
  clears — not a coefficient.
- The same route takes **three opt-in projections** (ADR-0126, ADR-0127), each
  absent unless asked for so a caller that does not opt in receives
  byte-identically the delta-only response.
  - **`?include=changes`** adds the change list — fourteen classes, **total over
    the vocabulary**, so a class is never simply missing. Each carries its own
    assessability: a class that could not be judged says so with a
    `notAssessableReason` and carries **no rows and a zero total that must not be
    read as "nothing changed"**. The reasons are `SIDE_NOT_SCHEDULED` and, on the
    cross-plan route, `CODE_IS_THE_CORRELATION_KEY`; `NOT_SNAPSHOTTED` was removed
    in 1.1.0 (ADR-0215 D6) because every baseline records the shape. Rows are ordered by **time, never by magnitude**;
    each carries `subjectId` (unique within its class — a logic row's subject is
    the dependency, not an activity) and `existsLive`, which the **server**
    answers because a re-laned or progressed activity appears in no delta list at
    all and a client inferring from that absence would state something untrue.
    Capped at the same 200 with the true total beside it.
  - **`?include=progress`** additionally assesses the progress class, off by
    default because it moves on nearly every activity every week.
  - **`?include=ghosts`** adds the change picture's geometry: `ghosts` (where the
    **changed** bars were, in their **frozen** lane, including work no longer in
    the plan) and `links` (which links were added, removed or re-authored).
    Both are bounded by what CHANGED rather than by the plan, and **both are
    capped at the same 200** with the pre-cap count beside them —
    `ghostsTotal`, `linksTotal` — never the client's own arithmetic. Each also
    carries a companion count — `ghostsUndrawable`, `linksUndrawable` — for what
    the old side did not record or the picture cannot anchor; those are **facts a
    client must render**, because a diagram has no "showing N of M", so a picture
    quietly missing rows is unnoticeable in a way a table's footer is not.

    _(This paragraph said "Neither is capped" until 2026-09-11. It described the
    state that shipped for one review cycle before two independent reviews caught
    it — `revision-ghosts.ts` records that history in its own docblock and has
    sliced to the cap since. `docs/TECH_DEBT.md` #263(e).)_

    Each ghost carries the old side's activity **`type`** as well as `isMilestone`
    (additive, 2026-09-24). A finish milestone is dated by the day it closes and
    drawn on that day's **end** (ADR-0155), so a client cannot place a milestone
    ghost from the boolean alone; before the field existed every milestone ghost
    was drawn half a day from its live diamond (`docs/TECH_DEBT.md` #383).

    A ghost of **removed** work on the plan-nested route also carries, additively, its baseline's frozen
    swimlane facts: `frozenSwimlaneId`, `frozenLanes[]` (one entry per basis,
    verbatim) and `frozenAncestorIds` (root first, from the baseline's own parent links). The server
    places nothing: which swimlane the ghost falls in depends on the plan's source today, which the
    client derives. Moved ghosts never carry them, and neither does the cross-plan comparison (its
    removed ghosts are counted).

    When that baseline's frozen source was a code
    (`swimlaneSource: ACTIVITY_CODE`), a removed ghost also carries `frozenCodeTypeId` (the type the
    swimlanes were then made from), `frozenCodeValueId` (its value of that type; `null` is "no value", the
    `No <type>` band) and `frozenCodeLane` (`{ laneIndex }`; `null` is "never placed there"). Again the
    server places nothing: the client draws the ghost in that band at that lane only when today's source is
    **the same type**, the value is still a drawn band, a lane was frozen and it lies inside the band's
    rows; every other case is counted, never derived (p6-activity-codes M4, ADR-0127). A baseline frozen
    under another source carries none of the three, and neither do moved ghosts or the cross-plan comparison.

## Authentication

- Cookie-based sessions via Better Auth (secure, http-only, same-site); ADR-0003.
- The Better Auth handler is mounted at **`/api/auth/*`** (sign-up, sign-in,
  sign-out, session). It is a raw Node handler, mounted before body parsing (its 64 KB body cap
  comes from `boundAuthBody`, #416), and sits outside the versioned `/api/v1` surface.
- State-changing requests require CSRF protection: Better Auth rejects requests
  whose `Origin` is missing or not in the allow-list (`trustedOrigins`, wired to
  `CORS_ORIGINS`) — browsers send `Origin` automatically.
- Deny-by-default: every route is authenticated unless marked `@Public()`. The
  authenticated identity is exposed at **`GET /api/v1/me`** (the current user and
  their organisation memberships).
- Protected routes are guarded server-side; `401`/`403` as per the table above.

### Confirming an email address (TECH_DEBT #88)

`POST /api/v1/email-verification/confirm` — `@Public()`, body `{ "token": string }` (non-empty, at
most 2048 characters; the token is the one in the **fragment** of the emailed link,
`{web}/verify-email#token=…`). Throttled to 10 requests per minute per IP.

It exists because Better Auth's own `GET /api/auth/verify-email` verifies on arrival, so a mail
scanner that fetched the emailed link verified the address for the recipient. The emailed link now
opens a page, and only this `POST` — sent when the person presses **Confirm** — verifies.

| Status | `error.code`                | Meaning                                                                                              |
| ------ | --------------------------- | ---------------------------------------------------------------------------------------------------- |
| `200`  | —                           | `{ "data": { "verified": true } }`. Also returned for an address that is already verified.           |
| `400`  | `VERIFICATION_LINK_INVALID` | Malformed or forged token, or its account no longer exists (one code, so existence is not narrated). |
| `410`  | `VERIFICATION_LINK_EXPIRED` | The token is older than an hour.                                                                     |
| `422`  | `VALIDATION_FAILED`         | Body failed validation (no token, empty, not a string, too long).                                    |
| `429`  | `RATE_LIMITED`              | Too many attempts.                                                                                   |

No session is issued: confirming never signs anyone in. The `auth.email_verified` audit row is
written once, on the press, carrying the caller's IP and user agent.

**The legacy link is shadowed.** `GET` and `HEAD` `/api/auth/verify-email?token=…` (the shape in
emails sent before this change, valid for up to an hour) never verify: they answer `303` to
`{web}/verify-email#token=…` (or `?error=INVALID_TOKEN` with no usable token), with
`Cache-Control: no-store` and `Referrer-Policy: no-referrer`.

**The reset link is a page, and its legacy route is shadowed the same way.** The emailed reset link is
`{web}/reset-password#token=…` (the token never reaches a server until `POST /api/auth/reset-password`).
`GET` and `HEAD` `/api/auth/reset-password/:token` (the shape in emails sent before this change, valid
for up to an hour) do no token lookup: they answer `303` to `{web}/reset-password#token=…` (or
`?error=INVALID_TOKEN` when the token is unusable, including an undecodable path), with
`Cache-Control: no-store` and `Referrer-Policy: no-referrer`. `callbackURL` is ignored.

### Checking a reset link on arrival (spec `reset-link-check`)

`POST /api/v1/password-reset/check` — `@Public()`, body `{ "token": string }` (non-empty, at most 2048
characters; the token from the fragment of `{web}/reset-password#token=…`). Throttled to 10 requests per
minute per IP. It never consumes the token and writes no audit row.

| Status | `error.code`        | Meaning                                                           |
| ------ | ------------------- | ----------------------------------------------------------------- |
| `200`  | —                   | `{ "data": { "usable": boolean } }`.                              |
| `422`  | `VALIDATION_FAILED` | Body failed validation (no token, empty, not a string, too long). |
| `429`  | `RATE_LIMITED`      | Too many attempts.                                                |

`usable` is `true` only when the reset `POST` would get past its token checks: the link exists, has not
expired and its account exists. A link that never existed, expired, was used, or names a deleted account
answers the same `200 { "data": { "usable": false } }`, so the answer says nothing about any account.

### Invitations sent to my confirmed address (ADR-0221)

Two authenticated routes, no organisation role (the caller is not a member yet). They exist for a person
who has confirmed their address and signed in without the emailed accept link.

| Method | Path                                          | Notes                                                                                                                                                                                                         |
| ------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/me/invitations`                      | `{ data: [{ id, organizationName, role, expiresAt }], meta }`, oldest `createdAt` first, cursor-paginated (`limit`, `cursor`); `meta` is `{ nextCursor, hasMore }`. A malformed `limit` or `cursor` is `400`. |
| POST   | `/api/v1/me/invitations/:invitationId/accept` | No body; `200` with the same organisation envelope as `POST /invitations/accept` (`{ data: <organisation with the caller's role> }`). A non-UUID `invitationId` is `400`.                                     |

- **Only where a confirmed address is proof.** Both act only when the host enforces
  `AUTH_REQUIRE_EMAIL_VERIFICATION` **and** the caller's `emailVerified` is true. Otherwise the list is
  `data: []` and the accept is `404`. The invitation token stays the only key on every other host.
- **Yours only, and 404 not 403.** The list holds pending, unexpired invitations to the caller's own address, of
  organisations they are not already in. An id that is unknown, someone else's, or refused by the host condition
  is `404`; `410` (expired, revoked or accepted) and `409` (already a member) are answered only for the caller's own.
- **No secret.** The server holds only the token's hash, so no response, log line, audit row or mail event carries one.
  The audit rows are the link door's `invitation.accepted` and `member.joined`, with `after.acceptedVia: 'verified-address'`.
- `accept` is throttled to 10 requests per minute (`429`), as the confirm route is. The counter is keyed by client IP, not by user: the throttler's default tracker is `req.ip` and `AppModule` configures no other (`ThrottlerModule.forRootAsync`, no `getTracker` override anywhere in `apps/api/src`).

## OpenAPI / docs

- The spec is generated from decorators (`@nestjs/swagger`) and served at
  `/api/docs` in non-production environments.
- Every endpoint documents its request/response schemas, status codes, and auth
  requirement. Treat the generated spec as part of the review.

## Conventions checklist (per endpoint)

- [ ] Correct verb, plural resource, versioned path
- [ ] DTO validation with explicit types
- [ ] Response uses the standard envelope; errors use `ApiError`
- [ ] Auth guard applied (or explicitly public)
- [ ] Pagination for lists; indexes for filter/sort columns
- [ ] OpenAPI annotations complete
- [ ] Tests: unit (service) + e2e (Supertest)
