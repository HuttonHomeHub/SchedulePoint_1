# Decision log

A lightweight, chronological log of decisions that shape the project but don't
warrant a full [ADR](adr/). Significant, hard-to-reverse architectural choices
get an ADR instead (and may be linked from here).

> Format: newest first. Each entry records **what** was decided, **why**, and
> any **consequences**. Decisions are not edited once recorded — add a new entry
> to change course.

---

## 2027-01-02 — The diagram reads at plan scale, and comes back as it was left

**What was decided** (the owner, from fifteen findings and two pairs of drawings;
[`reviews/app-review/04-reading-and-tidying.md`](reviews/app-review/04-reading-and-tidying.md)).

- **What does not match recedes whole**: bar, nodes, marks, words, and every link that does not join two matches. This ends
  the rule that a dimmed bar keeps its outline at full strength (WCAG 1.4.1). Each shape is still drawn, so criticality is
  still told by more than colour, and the list beside the diagram still says which activities match.
- **Fit has two answers on a plan taller than the window**: every row squeezed on screen, then the dates at reading size. The
  first is a picture with its own painter (`render/overview.ts`), not a mode of the scene: nothing is edited there. Opening a
  plan is unchanged.
- **A plan's view is remembered on the device**, by plan id, in `localStorage` (ADR-0004): zoom and place, colours, View
  switches, the baseline overlay and whether swimlanes show. Never the search, and never the late-start overlay, which
  pauses editing. This replaces "never persisted" for those.
- **A link breaks around the words it passes behind**, rather than the router keeping off them: at a large plan's zoom there is
  often nowhere else for it to go.
- **The WBS band gives overlapping groups a row each, up to six rows.** A level that would need more stays in the diagram as
  bars, with everything below it. On a plan of twelve overlapping blocks that leaves the band with the plan's own line.
- **Fix overlaps** is a third Arrange choice, offered at any size.
- **View ▾ is one narrow column**, two on a short window. What a plan has nothing for is folded at the foot with its reasons.

## 2027-01-01 — The diagram answers the hand: links, drags and right-clicks

**What was decided** (the owner, from sixteen findings and two pairs of drawings;
[`reviews/app-review/03-drawing-and-linking.md`](reviews/app-review/03-drawing-and-linking.md)).

- **A link is a thing to click.** Its card sits beside it, clear of both bars, says in words what the link does, and saves
  a type or a lag at once. Undo takes each back. Away from any bar only: a bar always wins the click.
- **With Link on, a drag from bar to bar is the two clicks.** It makes the same pick, so there is one path to a link.
- **The selection bar names four buttons on a laptop** (Logic, Progress, Edit, Delete) and shows the rest as icons, on one
  line. This amends the rule that every button there carries its name; that no button is hidden still holds.
- **A level of effort and a summary are drawn over what they span as drawn.** Both are derived, so their drawn dates come
  from the drawn dates of their work and not from the network's early dates. Early and late dates are unchanged, and so
  is every stored result but those bars' drawn dates, which the next recalculation writes. In a plan where nothing is
  placed the drawn dates are the early dates, as before.
- **A saved activity goes into the plan's list as it comes back**, merged over the row held, and only the recalculation
  reads the list again.

## 2027-01-01 — The weekly update is a third view of the plan

**What was decided** (the owner, from three drawings on the real app;
[`specs/weekly-progress-sheet/`](specs/weekly-progress-sheet/feature-spec.md)).

- **Update stands beside Diagram and Gantt**, which amends ADR-0059's "two projections of one plan": it is a place to
  report. Only whoever may report is offered it.
- **A week is saved whole or not at all**, in one request with the data date, so a plan is never half reported against a
  date that did not move. It asks for no pen, because neither half did (ADR-0028).
- **Contributors report up to the data date as it stands.** Only a Planner moves it.
- **One step of undo** (ADR-0176), data date included. Moving bars clear of an overlap afterwards stays a step of its own.

## 2027-01-01 — A progress report moves the dates, whoever makes it

**What was decided** (owner's choice of findings, whole-app review area 2,
[`reviews/app-review/02-progress.md`](reviews/app-review/02-progress.md)).

- **A Contributor's report recalculates the plan**, through a route of its own that needs no pen (ADR-0028 kept
  recalculation behind it). The report itself was never pen-gated, and the engine writes only its own columns. Everybody
  else with the plan open sees the new dates within about 20 seconds, and a line saying whose work moved them.
- **Part-done work has a start.** A percentage with no actual start fills one in: the day it was due to start, or the
  data date if that is earlier. The form shows it before saving and it can be changed.
- **Finished work is never critical.** Only the critical mark and its count change; dates and float do not.
- **Progress can be undone**, by whoever holds the edit control. This reverses ADR-0048's exclusion. A report somebody
  else made since is left alone, by the check every step makes (ADR-0176).
- **A summary's progress is worked out from the work in it**, weighted by duration, in the browser. It is not stored, so
  an export still carries none.
- **Lists are in date order within each level of the WBS**, in the Gantt, the activities table and the CSV.
- **Moving the data date warns and does not refuse** when it would fall before reported work (`TECH_DEBT.md` #586).

## 2027-01-01 — Import and export follow the other programs' own formats

**What was decided** (owner's choice of findings, whole-app review area 1,
[`reviews/app-review/01-import-export.md`](reviews/app-review/01-import-export.md)). These adjust ADR-0050's mapping
without changing its shape (one canonical model, a report that hides nothing).

- **A Project file's data date** is its status date; without one, its start date, or the day it was saved once work has
  been reported. The saved date was read first, and every file has one.
- **Exported rows are numbered.** P6 and Project key by integer and our ids are UUIDs, so keys no longer survive a round
  trip; what they connect does, and the tests compare that. FC-7's byte-for-byte pin became "an old export and a new one
  import as the same plan".
- **Exports carry calculated dates and float**, and an XER carries the top WBS row P6 requires. Our own import reads that
  row back as the plan, not as a summary.
- **P6 percent complete is worked out from the durations** when the file does not state it.
- **The report header is capped at 2,000 bytes** and a new route gives the whole report, because nginx refuses a response
  whose headers pass 4 KB.
- **The report is written for planners.** Findings true of every file of a kind are marked `routine`. Its words are not
  pinned by tests; what it reports is.

**Consequence.** Nothing here was checked in P6 or Microsoft Project: no copy was available and no real file is in the
repository. A real file from either should be tried when one turns up.

## 2026-11-30 — `main` is protected: the repository moves to `dev` and `main`

**What was decided** (owner, same day). This **reverses the 2026-09-11 decision not to protect
`main`** (recorded in CLAUDE.md §8 and CONTRIBUTING.md at the time). The repository now works the
way the owner's other projects do:

- `dev` is the integration branch and `main` is what has been released. Pull requests are
  squash-merged into `dev`; `main` only receives `dev`, as a merge commit, at a release.
- Rulesets protect both branches (pull requests only, no force push, no deletion, the `build`
  check required) and the release tags (`api-v*`, `web-v*`, `v*`). The owner imports them on
  GitHub; they are not in the repository.
- `build` is a new summary job at the end of `ci.yml` that needs every other CI job, so the
  rulesets require one name and not a list of job names that goes stale.
- **Changesets, the separate api and web versions and their tags all stay** (ADR-0027 is
  unchanged). Only the version step moves: `pnpm version-packages` runs on `dev` through an
  ordinary pull request, and `release.yml` no longer opens a "Version Packages" pull request on
  `main`. Its checks never ran, so a required check would have blocked every release.
- `release.yml` fails if `main` ever holds a pending changeset, instead of reporting "no release
  to tag" and going green having published nothing.
- Dependabot and Changesets' `baseBranch` target `dev`.
- A release is the owner's "Ship It"; the steps are `.claude/skills/ship-it/SKILL.md`.

**Why.** With no protection, no check could block a merge, and a merge into `main` with a pending
version change published images that the live host pulled by itself. A `dev` branch puts a
deliberate step between finished work and a deployment.

**Unchanged, and deliberately.** Watchtower on the owner's host still pulls `:latest`
(ADR-0047), so a release is live within minutes of the merge into `main`; whether that stays is
the owner's later decision. No ADR: this is process, and no accepted ADR's decision changes.

**Consequences.** `check:frontend-only` and `check:engine-parity` still diff against
`origin/main`, so on a pull request into `dev` they see everything not yet released rather than
that pull request alone. The first release after this entry is the first run of the changed
`release.yml` on `main`; until then its new first step is untested there.

## 2026-11-16 — A reset link says on arrival whether it still works

The cost accepted with #537 (a spent link is found out on submit) is reversed by the product owner. A
new public `POST /api/v1/password-reset/check` reads the link's verification row through Better Auth's
`$context.internalAdapter` (never consuming it) and answers `{ usable }`, one answer for every unusable
case; the token stays in a body. A failed check shows the form. No ADR: a second instance of the
public token-gated route pattern (#88). Spec: `docs/specs/reset-link-check/`.

## 2026-11-16 — The new brand mark, and two sign-in and form fixes from runbook section 1

**What was decided** (product owner, same day). The mark is the owner's logo from the
SchedulePoint_Website repository, tile form, replacing the amber "S" tile: `BrandMark` renders
`/brand/mark.svg` as a decorative image, and the favicon, 32 px icon and Apple touch icon are the
same artwork. Colour literals live only in served SVG files (a served image cannot read CSS custom
properties; `data:` is blocked by the CSP), never in a component. ADR-0077 §3 carries the amendment.

**Two small behaviour fixes shipped with it.** "You have been signed out." now goes away as soon as
the reader presses Sign in, so it no longer sits beside "invalid password". The "N problems — check
the highlighted fields below." count is now read by screen readers only (runbook 1.2): it appeared
at two problems and not at one, which sighted readers took for inconsistency, and the per-field
messages already say everything. The alert and the two-problem threshold are unchanged.

## 2026-11-16 — The automatic emails are branded HTML, hand-written, with a plain-text copy

**What was decided** (owner, same day: "the automatic emails look basic as can be"). The invitation, verification and
password-reset messages are sent as HTML and plain text (`apps/api/src/common/mail/mail-templates.ts`): a navy header with
the SchedulePoint mark and name, a white card, a copper button with navy text (4.98:1; white on that copper is 3.13:1), the
link written out beneath it, and the same wording and footer. The expiry sentences now say "an hour", as every screen does.

**Why hand-written, with no template dependency.** Three messages do not justify MJML or Handlebars, and every dependency is
a liability (§2). Table layout with inline styles is what Outlook needs, and one small `escapeHtml` covers the only
user-controlled value (the organisation name); tests pin it with a hostile name. The mark is a PNG at
`/brand/mark-email.png` on the web origin, taken from the link the message already carries, so the two share an origin and
the mail adapter needs no new setting. The logging adapter is unchanged and never logs a URL or the HTML.

---

## 2026-11-10 — The repository goes down to one branch, and the parked speed-up becomes a patch

**What was decided** (owner's yes, same day). Five branches were deleted because everything they held was already in
`main` or was a closed Dependabot update replaced by #1295: `fix/project-delete-import-race` (every line its commit
added is in `main`; the file differences are later edits on top), `claude/vibrant-dijkstra-tmdl7x` (identical to `main`)
and the three `dependabot/…` branches for #1282, #1290 and #1291.

**The one branch with unfinished work**, `wip/history-numerator-preaggregate`, held a single commit not in `main`,
`64ff45d4`, a possible speed-up for the three staff-console history counts. It is saved whole as
`docs/specs/staff-server-readings/m1-preaggregate-numerators.patch` (`git apply --check` passes on the 2026-11-10
`main`). It was **not measured and not adopted**: gate S-4 refuses its shape, widening a shared gate is an ADR-0105
trigger, and the saving only matters above about 250,000 history rows where the live host holds hundreds. The reopen
condition is unchanged (`m1-measurement.md`, "The pre-aggregate rewrite").

---

## 2026-11-09 — Four dependency overrides, and the boot check refuses a schema it does not read

**What was decided** (owner's yes to the two hardening suggestions of the reconciliation pass, same day).

**Overrides.** `package.json`'s `pnpm.overrides` (the first the repo has) pins `dompurify` `^3.4.17`, `fast-uri`
`^3.1.9`, `qs` `^6.16.1` and `seroval` `~1.6.11`. Each parent's own range already admits the patched version
(`jspdf` optional `^3.3.1`, `ajv` `^3.0.1`, `express` `^6.16.0`, `router-core` `^1.6.7`), so the override only
chooses within a range the parent accepts; resolved to `3.4.17`, `3.1.9`, `6.17.1` and `1.6.12`. `pnpm audit --prod`
went from **37 advisories (1 critical, 20 high, 11 moderate, 5 low) to 16 (11 high, 5 moderate, none critical)**.
The 16 left are `brace-expansion` (9), `browserslist` (2), `minimatch` (1), `baseline-browser-mapping` (1), all
dev-time under ESLint and Babel; `mysql2` (2), a MySQL adapter the product never loads; and `deepmerge-ts` (1), Prisma's
CLI config loader. The `dompurify` critical was never reachable (jsPDF's `html()` is not called), so this is
tidiness for the audit and for whoever reads it, not an exposure closed. The overrides must be removed when the
parents' own ranges move past them; `check:claims` and `check:licenses` are unaffected.

**Preflight.** `parse_database_url` dropped Prisma's `schema` parameter, and `classify_database` reads `public.`
only, so a pre-1.1 database living in another schema read as an empty `public` and was accepted as fresh. The
check now refuses first (`boot.database_refused`, reason **`other_schema`**, the usual three lines, nothing read
and nothing written) when `DATABASE_URL` names a schema other than `public`; `schema=public`, an empty value and no
parameter behave as before. **This is a small amendment to ADR-0215 D2's list of refusal states**, recorded here
rather than by editing the ADR (CLAUDE.md §6). It does refuse a fresh database someone placed in another schema on
purpose; the shipped compose files all use `schema=public`, so the supported deployment is unaffected, and the
message says what to change. Two cases were added to `scripts/backup-restore-check.sh` (a fresh database behind
`schema=archive` is refused with no file written and no credential in the output; `schema=public` proceeds), and
`docs/DEPLOYMENT.md` and `docs/OBSERVABILITY.md` list the new reason.

## 2026-11-09 — The reconciliation pass at the 1.1.0 boundary (last full pass 2026-11-07)

**Why now.** The fresh-start epic (ADR-0215) closed with 1.1.0 on 2026-11-09 and the owner asked for the pass
the same day. `check:reconcile-due` did not fire on its own: on the full clone, which this pass fetched with
`git fetch --unshallow`, it reads "2 of 215 ADRs since, threshold 8", so the epic boundary was the trigger,
as on 2026-10-26 and 2026-10-31. The pass ran over `5ab4811c..HEAD` (798 files: 1.0.0, 1.1.0, the 48-flag
retirement, one baseline migration) with four read-only reviewers (docs, register, agents and policy files,
security) whose findings were verified before they were applied. `pnpm check:counts`, `check:claims`,
`check:doc-links`, `check:flags`, `check:adr-coverage`, `check:spec-status` and `check:debt-status` were green
throughout.

**Found wrong, and corrected in place.**

- **`CLAUDE.md` §17 said the backup service exists "only in a compose file the operator edits by hand".**
  `docker-compose.release.yml` ships the service, the `/backups` mount and the closed database port
  (`backup:` at line 191, mount at 180, no `5432` published); only a host on an older copy of that file needs the
  hand edit. Two more lines (`VITE_GANTT_VIEW` "default-on", `VITE_PASSWORD_RESET`) described retired flags as live.
- **The agents still briefed reviewers on flags that no longer exist** (`test-engineer.md` told its reader never to
  weaken "flag-off parity suites"; `devops-reviewer.md`, `ux-reviewer.md`, `component-reviewer.md`,
  `performance-reviewer.md` and `ui-architect.md` repeated it), **listed `invitation-accept` as a public route**
  (only `POST invitations/preview` is `@Public()`; accept needs a session), and **said nothing of the boot
  `preflight`** or the single baseline migration (`devops-reviewer.md`, `database-architect.md`).
- **About a dozen documents described flags as live or the 1.0 shapes as current**: `ARCHITECTURE.md` §8,
  `DEVELOPMENT.md`, `apps/web/README.md` (which also still said the routes are file-based), the edit-lock
  runbook, `TOOLBAR_ROADMAP.md` (a rollback path to a placeholder bar that no longer exists), `DEPLOYMENT.md`,
  `TESTING.md`, `PROCESS.md`, the PR template, `DESIGN_SYSTEM.md`, `API.md` (export format "2.3") and three
  nullability claims in `DATABASE.md` that 1.1 made NOT NULL. Code comments that said the same were corrected
  (`env.ts`, `share-token.guard.ts`, `scripts/check-flags.mjs`).
- **The register had drifted by line number and by premise.** 62 cites in 15 rows were re-pointed, each only after
  the text at the old line in `5ab4811c` was shown identical to the text at the new line. Rows whose facts 1.1.0
  changed were rewritten: #118, #118a and #256 (migrations that no longer exist), #120 and #401 (the host's tables
  and plans were recreated or discarded), #507 (1.0 has shipped), #298 (the chain is 18 suites, so its trigger
  fired), #366 and #374 (the placement-migration precedent was deleted), #264 (50 suites, not 51), #502, #100,
  #204, #75 and #373.

**Recorded, not fixed.**

- **`docs/TECH_DEBT.md` #577** is new: 13 test files still mock `LIBRARY_SCOPING_ENABLED`, which `env.ts` no
  longer exports, and `flagDefaultOn`/`flagDefaultOff` have no caller.
- **`pnpm audit --prod` reports 37 advisories** (1 critical, 20 high, 11 moderate, 5 low; 38 on 2026-11-07),
  re-read by reachability. The one that sat on the API's request path, `body-parser` `GHSA-27r3-jxmh-p828`, is
  closed: the lockfile holds only `body-parser@2.4.0`. What remains on the request path is `qs` under Express
  (`GHSA-6pq8-jxhm2-2vcw`, `qs.stringify` with `arrayFormat: 'comma'`), which nothing in `apps/api/src` calls. The
  critical is still `dompurify` under `jspdf`, reachable only through jsPDF's `html()`, which the product never
  calls. Overrides for `jspdf`/`dompurify`, `fast-uri` and `seroval` are a cheap hardening and are the owner's call.
- **Security review of the 1.1.0 API changes: no blocking findings.** The boot `preflight` never writes (every
  probe runs read-only), fails closed, never prints the password and cannot be injected. One suggestion stands: it
  reads `public.` only and drops Prisma's `?schema=`, so a pre-1.1 database in another schema would read as fresh.
  The shipped compose files use `schema=public`, so the supported deployment is unaffected.
- **`providers.tsx` nests the error boundary inside the query and theme providers**, so a throw in either is not
  caught; both are trivial today, noted in #577.

**What the pass did not find.** Counts (28 modules, 40 models, 1 migration, 1,884 web files, 48 suites, 215 ADRs) and
all 11 manifest descriptions were right; the three exemplars exist; `ARCHITECTURE.md` §10's four unbuilt ADRs are
still unbuilt.

**Two things it did not establish.** `docs/DATABASE.md` was spot-checked for nullability rather than read
end to end (about 1,950 lines), and the register rows in the compact table were out of the register reviewer's
method, so they were not re-read.

## 2026-11-09 — #576 is closed as not a race, and why a register row's trace was wrong

**What was decided.** `docs/TECH_DEBT.md` #576 (a project delete soft-deleting a plan an import committed in
between) is closed without a code change to the delete. The row, raised from the fresh-start M3-T0 trace, said the
delete resolves its plan list and then soft-deletes plans by `projectId`, so an import committing between the two
statements leaves a soft-deleted plan with live activities, unlocked.

**What was read.** `lockProjectRowForDelete` takes the project row `FOR NO KEY UPDATE` before the plan list is read
(`hierarchy-lifecycle.service.ts`, project branch). The two ways a plan is created, `PlansService.create` and
`InterchangeService.commit` (`interchange.service.ts`, about line 320), each hold the project `FOR SHARE` for their
whole transaction (#531), and the two lock modes conflict. Either the import commits first, and the delete then
reads and cascades its plan and activities, or the delete commits first and the import's locking read finds the
project deleted and refuses 404. `hierarchy-create-race.e2e-spec.ts` already drove this interleave (an import held
at its plan insert, a project delete started against it); it now also asserts that no live activity is left under
the swept project. The m3-inventory trace had not looked at the import's own lock.

**What stays.** The project delete's `updateMany` by `projectId` is kept: were a plan ever outside the resolved
list, stamping it is safer than leaving it active under a deleted project. The Baseline criticality columns stay
nullable: a plan never recalculated has no mirror, and making them NOT NULL is a schema decision that remains the
owner's. Three comments that cited the race as live were corrected.

## 2026-11-09 — The retired painter and gesture modes are deleted with what only they reached (#575)

**What was decided.** `visualRefresh`, `timeTrueLinks` and `linkRouting` are removed from the scene and the
overlay outright rather than left always-true, and the handle-origin `linking` gesture is removed with
everything that only it reached. Each was checked against every producer first: `TsldCanvas` and the export
(through `sceneLayers`) set all three `true`, the two perf-probe scenes and the layout objective set them `true`,
and the only `false` callers were tests and two hand-run A/B harnesses.

**Judgement calls, because the row did not name them.**

- **The `link` rubber-band overlay, `liveLink` and `edgeAnchor` go too.** `linking` was entered only by a handle
  press, so they were unreachable the moment that path went; keeping them would have left the same trap the row
  complains about.
- **The selected-link slack chip is deleted, not kept.** It ran only on the legacy path and the link language
  already labels every waiting link, so the row's own comment called it "two marks for one fact".
- **`startHandle` / `finishHandle` stay as hit kinds.** The Link tool's click reads only `body` hits, so an edge
  zone press is ignored in link mode; collapsing the two kinds into `body` would make that press pick a
  predecessor. That is a behaviour change, not a deletion, so it is left for a decision. `TsldCanvas` keeps
  downgrading an unarmed edge zone to a body hit, which is what lets a press there reposition.
- **The routing A/B harnesses report one number.** `link-routing-bench.ts` and `crossing-probe.ts` compared
  routing off against on; there is no off any more, so they print the single remaining route.

**Evidence the shipped picture did not move.** The pre-change painter, given the three flags `true`, and the new
painter produce byte-identical call logs for the golden's maximal and minimal scenes. The maximal snapshot did
not change; the minimal snapshot did, because that scene had been painting the legacy mode.

**No changeset**: nothing a user sees changes.

---

## 2026-11-09 — The ten Dependabot bumps (#1282–#1291) are taken together

**What was decided.** #1282–#1291 land as one change off `main`, as #1262 did on 2026-11-07, at the
versions Dependabot proposed (installed pinned exactly, then the carets restored): `@nestjs/{common,core,
platform-express,testing}` 12.3.3, `@nestjs/config` 12.1.0, `@nestjs/swagger` 12.1.0, `better-auth` 1.7.18 (api and
web), `lucide-react` 1.70.0, `tailwindcss` and `@tailwindcss/vite` 4.3.4, `vite` 8.3.6, `@vitejs/plugin-react` 6.2.1,
`@swc/core` 1.16.22, `rimraf` 6.1.4, `vitest` and `@vitest/coverage-v8` 5.1.0 (the pnpm catalog moves with them),
`@hookform/resolvers` 7.0.3, `globals` 17.14.0, `fast-xml-parser` 5.12.0 and `@tanstack/react-virtual` 3.14.26. `better-call` moved 1.4.4 to
1.4.5 and `@better-auth/core` to 1.7.18 transitively.

**Claims re-read, not re-stamped.** All 74 registered citations on the eight re-stamped packages were compared
block by block against the old tarballs: 64 byte-identical at the same lines, 9 byte-identical at new lines
(ranges updated; `email-verification.mjs`, `index.mjs`, `internal-adapter.mjs`, two in `lucide-react.d.ts`), and
1 changed. The changed one is `sign-in.mjs:339-351`: `createEmailVerificationToken` now receives `{ userId: user.id }`;
the claim (re-send only when `sendOnSignIn`, then 403) still holds, and its anchor now quotes the new call. The
two `issuer` claims (ADR-0107 D2, schema T7) hold word for word.

**A behaviour change worth knowing, not reachable today.** In 1.7.18 the `updateTo` (change-email) branch of
`GET /verify-email` binds the token to a `userId` and no longer creates a session for a caller who is not signed
in. `user.changeEmail` is not enabled and the ordinary branch is unchanged, so nothing here changes. The comment
in `email-verification.service.ts` that said enabling it "creates a session" now says what 1.7.18 does.

**Taken with the rest, on the owner's say: #1286 (`@hookform/resolvers` 6.0.2 to 7.0.3).** Its one breaking change is the typebox adapter (peer
`typebox` ^1 instead of `@sinclair/typebox`); the code uses only `zodResolver`, and `zod/` in the two tarballs is
byte-identical, so nothing the product uses changes.

**No changeset**, as with #1262: nothing a user sees changes.

## 2026-11-09 — 1.1.0 is released, and the owner switched without the practice run, discarding the 1.0 data

**What happened.** PR #1292 (`feat(release)!: ship SchedulePoint 1.1.0, the fresh start`) and the Version Packages
PR #1293 were merged on 2026-11-09; the Release run on `bad52e5b` tagged `api-v1.1.0` and `web-v1.1.0` and
published both images, all three jobs green. The live switch on the owner's server followed the same day.

**What the owner decided, and it did not follow the guide.** The guide planned a practice run on a spare machine
(M4-T2), a final 1.0 backup kept off the server, and the old database kept 30 days as the way back. The owner chose
instead to **discard all 1.0 data with no practice run**: everything in it was test data. On the server (stack
folder `/apps/schedulepoint`, database in a **folder**, not a named volume):

1. With the stack stopped, the database folder was moved aside: `/apps/schedulepoint/db` →
   `/apps/schedulepoint/db-1.0-old`. That folder has **since been deleted**.
2. Dockge **Update** (`docker compose pull` then `up -d`). 1.1.0 started on an empty folder: the version check
   printed `1.1.0` and the health endpoint answered 200.
3. The owner signed up again and created the organisation.

**What was met on the way, and what it means.**

- **Staff console hidden at first.** `STAFF_EMAILS` admits an address only once it is **confirmed**, regardless
  of `AUTH_REQUIRE_EMAIL_VERIFICATION` (ADR-0086), and the confirmation mail had not yet arrived. The owner set
  `email_verified = true` for their own row by SQL through `docker exec`; the confirmation mail then arrived and
  confirmed it anyway. The rule is now stated where an operator will look (`docs/DEPLOYMENT.md`, the staff
  console and the owner's deployment; the start-fresh guide, Part 3).
- **Mail at first boot.** The first boot logged that the SMTP transport (`smtp.resend.com:465`) was not reachable
  because verification timed out; after a stack restart it logged "mail transport reachable". Treated as a
  transient first-boot timeout; a row is opened only if it recurs.
- **A stale `UPDATE-HELD.txt` dated 2026-10-26** was in the backups folder (psql could not resolve host `db`, a
  start-up timing issue, not permissions or disk). Safe to delete.
- **First 1.1 backup:** `BACKUP FINISHED`, then `CHECK PASSED` (1 organisation, 1 user). Retention hierarchy
  expiry stays armed from `.env`.

**Why it is recorded.** The rehearsal was the plan's check on the guide, and it did not run, so the guide is
marked "used once, never rehearsed" rather than verified (`docs/specs/fresh-start-1-1/m4-rehearsal.md`). The
owner's layout (bind-mount folders, Dockge, a root terminal with no `sudo`) is recorded as **the canonical
deployment until the product scales** (`docs/DEPLOYMENT.md`, "The owner's deployment"), and the operator guides
now give the folder form beside the named-volume one. `docker-compose.release.yml` is **not** changed: the owner
chose docs only, because changing where it keeps the database would point anyone else using it at an empty one.

**Consequences.** There is no way back to the 1.0 data: the old folder is gone, and the 1.0 nightly copies still
in the backups folder can only be restored by the 1.0.0 image and age out under the 30-day tidy-up. From 1.1.0,
ADR-0190 holds in full (ADR-0215 D7).

---

## 2026-11-08 — The fresh start ships as 1.1.0, and the "wipe at 1.0" plan is superseded

**What was decided.** The product owner approved the spec, schema design and plan in
`docs/specs/fresh-start-1-1/` (clickable questions, 2026-11-08). Six decisions came with the brief:

- **OD-1.** 1.0.0 stays a private dress rehearsal; the fresh start ships as **1.1.0** for `api` and `web`, its
  notes calling it "the first public release; needs a fresh, empty database". "Public" is a label only: there is
  one user.
- **OD-2.** Wipe everything stored (accounts, organisations, clients, projects, plans, calendars, resources, audit
  log). The operator's `.env` is kept. A final backup whose `check` has passed is taken first.
- **OD-3.** The method is a **new empty database**, not a wipe command and not an automatic wipe. The migrations
  are squashed into one baseline, and the 1.1.0 image **refuses to start against a pre-1.1 database**, pointing
  at a plain-English guide.
- **OD-4.** Remove code that exists only for rows older versions wrote, and tidy schema leftovers inside the
  baseline. Kept: the CSP legacy report-body parser, soft delete, the recycle bin, retention, backups, the edit
  lock, XER/MSPDI import.
- **OD-5.** Retire all 48 remaining web feature flags and the Playwright configs that pin flags off. Keep
  `flagDefaultOff`, `check:flags` and the ADR-0084/0088 process. API runtime switches stay.
- **OD-6.** One release: everything ships together; nothing goes out half done.

Four answers followed the questions the spec and design raised:

- **Q1 (spec) → option E.** The fields, enum values, route and organisation-export file that can no longer be
  produced are **removed** in 1.1.0 (spec §4.6; `schema-design.md` §12 P-c, the placement-migration endpoint, and
  narrowed level enums). It is recorded in ADR-0215 as a **one-time exception** to ADR-0190 D1/D2: no outside
  consumer, one user, test data, a fresh database. It is not a precedent.
- **Q2 (spec) → release freeze.** No Version Packages pull request is merged while the epic is open.
- **Version → 1.1.0, not 2.0.0**, kept after the owner was told that rollback by tag-pinning does not cross this
  release and that every existing database is refused (`schema-design.md` §12 Q5). Same exception.
- **Everything else took the stated defaults**, including `schema-design.md` §12: Q3 (the baseline-criticality
  NOT NULL only once the #492 race is traced), Q4 (`check` loads and counts a 1.0 copy with a "restorable only by
  1.0" note) and Q6 (a permanent catalogue gate is a separate follow-up, not this epic).

**Supersedes.** The 2026-11-08 entry "The last pre-1.0 batch, a fresh start at 1.0, and the checklist closed"
recorded "All plans will be wiped when I roll out 1.0". The wipe now happens at **1.1.0**, as a new database. That
entry is not edited (this file's own rule); the same sentence in `docs/RELEASE_1_0.md` is corrected in M4.

**Why.** The 1.0 wipe was described as the owner's own step and nothing was built for it. Doing it as a squashed
baseline behind a refusing image lets 84 migrations, 48 compiled-on flags and the old-data code paths go in one
reviewed release, with the old database left untouched and the way back one volume line.

**Consequences.** ADR-0215 (Proposed until M4) carries the reasoning. The guide `docs/guides/start-fresh-on-1-1.md`
is a draft that M4's rehearsal verifies. No changeset until M4 T3.

---

## 2026-11-08 — SchedulePoint 1.0 is cut

**What was decided.** With every line of `docs/RELEASE_1_0.md` done, owner-decided or not for 1.0 (#1278), and the
last 0.x release published (`api` 0.106.0, `web` 0.202.0, Release run 42477009347), the product owner was asked as a
clickable question whether to cut 1.0 now and answered **"Yes, cut 1.0 now"**.

**How.** Exactly as `docs/RELEASE_1_0.md` "How the cut works" and ADR-0190 D4 describe: one changeset,
`'@repo/api': major` and `'@repo/web': major`, whose text is the 1.0 release note; the Version Packages pull request
then takes both to 1.0.0, and its merge tags `api-v1.0.0` and `web-v1.0.0` and publishes the images. With the
owner's automatic updater on, that merge is the production deploy. Rollback is pinning `API_IMAGE_TAG=0.106.0` and
`WEB_IMAGE_TAG=0.202.0`.

**Consequences.** From 1.0, a breaking change to the promises in `docs/RELEASE_1_0.md` ("What 1.0 promises
afterwards") bumps the major (`CLAUDE.md` §10). The fresh-start wipe of the owner's plans (2026-11-08, above) remains
the owner's own step, after a backup whose check has passed.

---

## 2026-11-08 — The last pre-1.0 batch, a fresh start at 1.0, and the checklist closed

**What was decided.** Asked which work to do before 1.0 (clickable questions, each with a size and a
recommendation), the product owner chose **#574** (`body-parser` 2.4.0, #1274), **checklist row 9** (remove the four
deprecated revision-comparison fields as a release of their own, #1275) and **#318** (float stored and compared in
minutes, #1277, ADR-0214). Declined for 1.0: #419, #294, #477, #490 and #573. On the two open checklist decisions:
**row 8**, the Dell's 45.9 frames a second counts, with the older Surface reading (26.0) listed under "Known limits at
1.0"; **row 12**, the automatic API breaking-change check is **not** needed for 1.0 (#507 tracks it).

**A fresh start at 1.0.** Answering #318's first question, the owner said: "All plans will be wiped when I roll out
1.0. Only I have used it so far so happy for it to start afresh. Same goes for any backwards compatibility
elsewhere." So #318 stores exact float from now on and does not rescale or mark older baselines (they read "Float
change unknown" until the wipe), and nothing before 1.0 needs to keep working after it. The wipe is the owner's act
on their server, after a backup whose check has passed; it is not part of the cut's automation
(`docs/RELEASE_1_0.md`, "How the cut works", step 5).

**Consequences.** Every line of `docs/RELEASE_1_0.md` is now done, owner-decided or not for 1.0, and its stale line
citations, rollback versions and "Known limits at 1.0" are brought up to date. 1.0 itself is still the owner's call.

---

## 2026-11-07 — The reconciliation pass (last full pass 2026-10-31)

**Why now.** Product-owner approval on 2026-11-07, one week after the previous pass, over the batch that shipped
in between (ADR-0211 browser crash reports, ADR-0208 D7, the `features/tsld` import refactor, the eight-row
batch released as `web` 0.201.0 and `api` 0.104.0, and the first #565 milestones). `check:reconcile-due` did not
fire: it warns that this is a shallow clone and skips its ADR count, so the trigger was the approval. The pass
ran over `origin/main` at `5ab4811c`; the #565 (cross-plan instants) and #569 (large-text dock) work still on
open branches was left alone by instruction, as were the banner counts in `CLAUDE.md` and `README.md`, the
hand-off file and the owner's parked items.

**Found wrong, and corrected in place.**

- **The agent policing security did not know the crash sink exists.** `grep -c` for ADR-0211 or "crash" returned 0
  across all fifteen `.claude/agents/` files, the headline of five passes running. `security-reviewer.md` now
  carries the one authenticated, org-less, unaudited write (`POST /api/v1/crash-reports`, not `@Public()`), what
  must never be stored on it, and the staff read's rule. Its `@Public()` list was re-checked and is still
  complete: `crash-reports.controller.ts` is deliberately not public, so "the CSP sink is the only
  unauthenticated write" still holds.
- **`ui-architect.md` still said `features/tsld` importing other features "breaks ADR-0026 §8 and is tracked as
  #548"**, a day after #548 closed and §8 was amended; it now names the amended rule and the ESLint refusal of
  `features/activities` (`apps/web/eslint.config.js:61-80`).
- **`ARCHITECTURE.md` §10 named three swept tables**; `RETENTION_TABLE_NAMES` (`packages/types/src/index.ts:63`)
  and `BACKEND_ARCHITECTURE.md:134` have four. `crash_reports` added.
- **`CLAUDE.md` §17 said "Five panels exist"** for the staff console; `apps/web/src/features/staff/ui/` holds nine
  panel components. Reworded with the 2026-08-09 figure kept as history.
- **Register pointers moved by the day's edits**, corrected with the re-read date: #105 (`render-export-image.ts`
  `EXPORT_LEGEND` `:234` to `:239`), #117 (`staff.controller.ts` read route `:196` and `:166` to `:199`), #118b
  (`retention-sweep.e2e-spec.ts:97` to `:98`), #257 (`staff.controller.ts` write `:324` to `:359`), #264
  (`scripts/e2e-local.sh` port loop `:214` to `:224`), #342 (`ClientDetail` `:300-303` to `:435-438`) and #517
  (`app.module.ts` guards `:160-163` and `:161-162` to `:165-166`). None resolved.

**Recorded and not fixed.**

- **`pnpm audit --prod` reports 38 advisories (1 critical, 21 high, 11 moderate, 5 low), and nothing in the
  repository records that it was ever run**: no CI step, no register row, no mention in `SECURITY_STANDARDS.md`.
  Read by reachability, most are not exposed. The critical and four others are `dompurify@3.4.13` under
  `jspdf@4.2.1`, and the product never calls jsPDF's `html()` (`export/pdf.ts` embeds a PNG), which is the path
  that sanitises. `seroval` under TanStack Router is a server-rendering deserialiser the SPA does not run;
  `mysql2` under `better-auth` is its MySQL adapter, and no `mysql2` import exists in `apps/api/src`;
  `brace-expansion`, `browserslist`, `minimatch` and `baseline-browser-mapping` sit under ESLint and Babel in
  `packages/config`; `fast-uri` is under `@hookform/resolvers`' `ajv` (a path this pass did not trace).
  **Two are on the API's request path and are the ones to read:** `body-parser@2.3.0` (`GHSA-27r3-jxmh-p828`,
  denial of service on trailing bytes, fixed in 2.4.0; the version is pinned in `scripts/dependency-claims.json`,
  so a bump also moves `check:claims`) and `qs` (`GHSA-6pq8-jhm2-2vcw`, a throw on `arrayFormat: 'comma'`
  stringify, and no `arrayFormat` or `qs` import exists in `apps/api/src` or `apps/web/src`). Reported to the product owner as a row to file, not filed here.
- **`docs/specs/long-press-hint/` is headed "Approved" after it shipped** (`web` 0.201.0, #1258). No ADR cites it,
  so `check:spec-status` has nothing to refuse; left as it is.
- **Step 5a not run**: the clone is shallow, as on 2026-10-31. Step 7 not run.

**Negative results.** Every gated count (29 modules, 43 models, 82 migrations, 1,922 web files, 49 suites, 212
ADRs), `check:claims` (171 claims), `check:flags`, `check:spec-status`, `check:adr-coverage`, `check:doc-links`
(2,880 links) and `check:playbook` (52 plans) are green. The four unbuilt ADRs (0009, 0010, 0011, 0013) still have
no dependency in any manifest (`bullmq`, `ioredis`, `@aws-sdk`, `@opentelemetry`, Radix, CASL and shadcn all
absent). All eleven manifest descriptions are accurate. The three exemplar modules exist, model pins read
Opus/Sonnet/Haiku as §19.14 says, and the toolchain versions the docs name (NestJS 12, React 19, Tailwind 4,
PostgreSQL 17, Zod 4, Prisma 6) match the manifests. Rows #562, #563, #568 and #570 were re-read against the code
and are accurate; every row from #545 to #567 listed in the register's closed table reads closed, and #565, #569 and #570 are the in-flight ones.

**Consequences.** `docs/RECONCILE.md` records 2026-11-07 as the last pass in all three places.

## 2026-11-01 — The View ▾ panel's radio rows stay 24 px under a finger (#561)

**What was decided.** The product owner was offered three ways to settle `docs/TECH_DEBT.md` #561 and chose
**(c), leave the rows as they are**. (a) A taller `View ▾` panel under a coarse pointer (about 470 px, against
SC-13's 420 px bar). (b) Folding the Zoom level and Colour-by groups by default under a coarse pointer.
(c) Leave the rows at 24 px.

**Why it is acceptable.** The rows (`TOGGLE_ROW` in `apps/web/src/features/tsld/toolbar/tsld-toolbar-items.tsx`)
clear WCAG 2.2 SC 2.5.8 (24 px) but not the house 44 px finger rule, which the checkbox rows beside them meet
since #558. Growing them measured 462 px for the Diagram panel, 42 px over the bar, and the Gantt's at 538 of 600.

**Consequence.** The house rule has an exception: these two radio groups (Zoom level and Colour-by in the
`View ▾` panel). SC-13's 420 px `View ▾` bar (`assertViewPanelFitsTheFloor`) is unchanged. #561 is closed by
decision and its number is in the Closed ledger. Reopen only on a mis-tap report on either group, and then
with the bar decision taken at the same time.

## 2026-11-01 — A finger user is told about press-and-hold, once (long-press hint, TECH_DEBT #211)

**Decided** (spec `docs/specs/long-press-hint/`, owner-approved with every recommended answer):
the tip stays until dismissed and then never returns on that device (`schedulepoint-hints`, key
`touch-gestures`); the help sheet is renamed "Diagram shortcuts and gestures" / "Gantt shortcuts
and gestures"; the Touch section is always shown.

**Taken while building, on review:** the account-menu item is the neutral "Shortcuts and gestures"
(it opens either view's sheet); the tooltip row and the tip both say "icon button", because that is
what the long-press names; there is no double-tap row, since nothing double-taps in the diagram; and
the tip is raised when the first touch **completes** (`pointerup`, then one animation frame), not on
`pointerdown`, so the strip never changes the layout under the press that summons it. The trigger
keys on `pointerType` (ADR-0177 D1), not a media query.

**Consequence:** touching journeys that measure geometry before their first tap acknowledge the tip
with `acknowledgeTouchHint` (`apps/web/e2e-support/test.ts`). No flag, no schema, no API.

---

## 2026-11-01 — Browser crash reports shipped (ADR-0211), and what building it corrected

A signed-in screen crash now reaches staff: the router's default boundary and `AppErrorBoundary` both
call `reportCrash`, the server cleans and deduplicates into `crash_reports`, and the console shows it
as **Screen crashes** with the reference the planner was shown. Closes #551.

- **The problem statement was half wrong, as the spec's section 0 recorded.** `AppErrorBoundary`
  almost never fires, because the router wraps every match in its own boundary
  (`defaultErrorComponent`), so hooking only the boundary the TODO named would have closed #551 on
  paper and left it open. `FRONTEND_QUALITY.md` and `FRONTEND_ARCHITECTURE.md` still said no route had
  an error component; both are corrected.
- **A full table must not read as a quiet one.** The owner's answer to Q2 (the top line says "Needs
  attention" while any crash was reported in the last 7 days) left one hole: at the 1,000-row cap a
  new kind of crash is dropped, so the list can look steady while new problems go unseen. The panel
  says so in words ("Not recording new kinds of crash") and `meta.capReached` carries it. The top line
  is deliberately not changed by the cap: that was the owner's rule to make.
- **The staff module declares no raw SQL** (`staff-boundary.structural.spec.ts`), so the 7-day and
  total counts are two Prisma `count`s rather than the two scalar subqueries `docs/DATABASE.md`
  suggested. Same two index probes; the rule held.
- **A page load is now seven audited reads** (it was six), and a Refresh adds seven rows to a table
  that refuses `DELETE`. The pins moved with it (`STAFF_PAGE_READS`, the controller's throttle
  arithmetic: ten handlers, 300 a minute).
- **`isChunkLoadFailure` moved to `lib/`** so the reporter no longer imports from `app/` (the M2
  performance review).

## 2026-10-31 — P6 activity codes M7: ADR-0210 filed, and the reconciliation pass at the epic boundary

**What was decided.** The product owner confirmed ADR-0210's outline as written (fourteen decisions and the
measured misses they had accepted) and, when told that an XER or MSPDI export leaves out a plan's codes and its
code swimlane source without a word in the report, chose **"say so in the report"** over "record it only". That
fix is a code change with a patch changeset, so M7 was not documentation-only after all: it carries one release.

**What the gate pass checked against the code, not the documents.** The plan's amendment list fitted what shipped
with two corrections: the guest change belongs to **ADR-0205** (which amends ADR-0051 §4), so the note went there
and ADR-0051's status line points at it; and **ADR-0156's** planned "fourth source value" has not shipped, so its
note says the field is unchanged until M6. ADR-0025's note records the smaller freeze that shipped (the swimlane
code's value and lane), not the full freeze Q1 asked about. ADR-0194's note names both format numbers (2.2 in `api`
0.102.2, 2.3 in `api` 0.103.0, read from the release tags). The rollback runbook matched the code apart from two
words: "api 0.103.x" now includes the current release, and the screen says "One per value of <code>", not "By code".
The epic spec's "codes are dropped and counted when pasted into another plan" never applied: a paste into another
plan is refused before any write (`clipboard.ts`), recorded in ADR-0210's alternatives.

**The reconciliation pass (`docs/RECONCILE.md`, last full pass 2026-10-26).** Found wrong: the silent export loss
above; every reviewer agent ignorant of codes, and `security-reviewer.md`'s guest rule false for a code-grouped
plan; ROADMAP's ADR-0207 entry still "ships with the next release" (it shipped in `api` 0.102.0); `DATABASE.md`'s
"twenty-one" soft-deleted models (23, with `CodeType` and `CodeValue`); `PROJECT_BRIEF.md` and `BACKLOG.md` calling
codes a follow-on; two `scripts/surface-contract.json` rows still `gap`s that said the dialogs "land in M2-T9".
Register rows: none resolved. Corrected in place: #74 (the 60 s override is at eight sites, not two), #279 (two
`<Tabs` consumers, both in modal dialogs, so its "latent" conclusion holds), #549 (code-sourced plans too), #552
(b)'s line, #557 (its trigger named a file that does not exist) and #562 (title, and a trigger M3 has passed).
Pointer drift only, recorded and not fixed: #121, #202, #211, #263, #320, #358, #366, #560. Not run: step 5a's
one-commit query (the clone is shallow). Negative results are in the RECONCILE.md row.

**Consequences.** One patch release for the export report (`api`; the export file's bytes are unchanged). M5 and
M6 still wait for a real P6 export.

## 2026-10-26 — Notes through XER and MSPDI shipped, and what the build corrected in the spec

**What was decided.** The approved spec was built as ADR-0209 with every default. Three spec claims were corrected by
reading the code, and are recorded so the next reader does not re-derive them:

- **The import transaction has 15 s, not 5 s.** `PrismaService` sets `TRANSACTION_TIMEOUT_MS` (`prisma.service.ts:25`,
  `:58`); the first harness used a bare client and stopped M1 against the wrong limit. The real path measured p50 5.6 s
  and at most 5.9 s with 20,000 notes, so one atomic transaction stood.
- **20,000 notes of 1,000 characters cannot reach the API.** The upload is capped at 16 MiB
  (`interchange.constants.ts:24`), which bounds one import's note text to about 14 MB.
- **The XER parser loses blank lines inside a memo** (`xer-parser.ts:306`), which the spec had not recorded. Pinned by a
  unit case, not changed.

Review findings (bidirectional characters, a byte-bounded paged export read, notes of deleted activities, a throttle on
the plan export route) were folded; the ledger and the red-first table are in the ADR.

**Consequences.** Remarks now leave SchedulePoint in every export. The report states the count, and the ADR names the
P6 assumptions (FC-7) that an owner-supplied file would settle.

## 2026-10-26 — #539 built: a milestone keeps its instant, and what building it found

**What was decided.** The approved spec ([`docs/specs/milestone-cross-calendar/`](specs/milestone-cross-calendar/),
[ADR-0207](adr/0207-a-milestone-stays-where-its-logic-puts-it.md)) was built in four milestones on one branch. Beyond
the spec: a placed finish milestone reads back the day typed (a Sunday placement cannot be dated from its
instant); the cross-plan read of a remote finish milestone is two rules, the end of its last working minute
early and midnight late; the pending set gained the plans at either end of a cross-plan link to a zero-span
activity (the database-architect found the upstream plan the spec's first draft missed); and a rollback must
delete the marker row.

**Why it is recorded.** Four things the spec said were wrong or incomplete, each found by running the code:
the mirror case needs a longer parallel task or every activity floats 0; a finish milestone's late date needs a
clause or it can never read Sunday; ranking the project finish by kept instants moved a plan's finish a Monday
(zero-span rows are ranked rolled); and a single "midnight" read left twelve cross-plan twin rows a third of a
day off. The frozen levelling hashes changed only on milestone instants; each was diffed against the parent
commit before it was replaced.

**Consequences.** Baselines show the correction as variance (Q3 A). The twin has no weekend calendar
(`docs/TECH_DEBT.md` #555), and the #421 marker has no rollback section (#556). Whether a milestone can be
dragged onto a non-working day was not exercised and is left to a journey.

---

## 2026-10-26 — One draft-and-commit behaviour for typed fields (#495)

**What was decided.** The behaviour `SizeField` found (a draft held until Enter, blur or an arrow step; Escape
heard on `window` in the capture phase; a lost draft reported) is `useCommittedDraft`
(`components/ui/use-committed-draft.ts`). `SizeField` is built on it unchanged, and `TextField` gains an opt-in
`commitOn="enter-or-blur"` mode, typed so it requires `value` and `onCommit` and forbids `onChange`, `onBlur`,
`onKeyDown` and `defaultValue`. The default mode is the same `<Input>` expression as before. The Schedule
settings critical float threshold is the first consumer. No new ADR (Q3): an ADR-0188 Consequences line
records it.

**Why.** The threshold field had hand-rolled a third copy of the pattern with no Escape discard, and the
Escape-before-blur fix was private to `SizeField`.

**Consequences.**

- Escape in the threshold field now discards a typed value. Whether it saved before was not established by reading
  (it depends on whether closing the native `<dialog>` blurs the field before it unmounts); the new
  `e2e/schedule.spec.ts` step measures it.
- A blur with no typed text no longer re-commits in the threshold field (the old `onBlur={commit}` ran on every
  blur and re-parsed the shown text). Intended and benign: nothing was typed, so nothing changes.
- A rejected entry (`5x`) stays beside its error because `onCommit` returns `'keep'`; a save in flight shows the
  committed text, not the old server value.
- A gated commit field commits nothing, so a second Enter during the save is inert, where it used to re-run the
  commit.

---

## 2026-10-26 — The shortlist after the reconciliation pass: two fixes now, four specs approved with every default

**What was decided.** After the 2026-10-26 reconciliation pass the product owner chose from the hand-off's shortlist:

- **Build now, no spec needed:** #550 (every activity create takes the plan lock and re-checks the plan; the
  backend-performance review added the re-check) and #371 (one shared esbuild helper for the measurement scripts).
- **Specify first, then approved the same morning with every recommended default:**
  - **#539**, `docs/specs/milestone-cross-calendar/`: a zero-duration activity keeps its driving bound as an instant
    in both passes; a finish milestone in its calendar's time off shows the day the work ends (Q1 A); a lag on
    another calendar is walked from the kept instant (Q2 A); frozen baselines show the correction and the changelog
    says so (Q3 A). New ADR-0207.
  - **#495**, `docs/specs/typed-field-commit/`: one committed-draft behaviour shared by `SizeField` and `TextField`'s
    new opt-in `commitOn` (Q1); the Schedule settings threshold field adopts it (Q2); recorded here and as an
    ADR-0188 amendment line, not a new ADR (Q3).
  - **Notes through XER and MSPDI**, `docs/specs/interchange-notes/`: the importer is an imported note's author (Q1);
    one memo per activity under one SchedulePoint topic (Q2); notes over 5,000 characters are split, not cut (Q3);
    every export carries notes (Q4). New ADR-0209.
  - **Leftover imported calendars**, `docs/specs/import-calendar-tidy/`: an import reuses a calendar only when its
    content and name lineage match (Q1); revisions sharing a reused calendar stay linked, with no "always copy"
    option (Q2); the same rule in the organisation library (Q3); "Remove unused calendars…" is built now, with
    calendars only a deleted plan uses listed unticked (Q4). New ADR-0208, amending ADR-0053 §5.
- **Not now:** the ten Dependabot pull requests opened on 2026-10-26 (#1153 to #1162) are left for a later session.

**Why.** #539 and #550 are real defects; the notes gap had real demand on 2026-10-22; the calendar pile-up is
clutter every re-import adds. #495 and #371 are cheap now and only get dearer.

**Consequences.** ADR numbers are reserved in build order: 0207 (#539), 0208 (calendars), 0209 (notes). #539's plan
forbids a release between its M2 and M4, so no Version Packages pull request is merged while it is half-built.

---

## 2026-10-26 — Reconciliation pass: the agents had not heard of swimlanes, and the register's pointers had drifted

**What was done.** The pass in `docs/RECONCILE.md` at the swimlanes epic boundary (ADR-0204 to ADR-0206, the 43
commits since 2026-10-19). On a full clone `check:reconcile-due` reads 3 ADRs since against a threshold of 8, so the
trigger was the epic boundary, not the count. Every computed gate was green before it started (`check:counts`,
`check:claims`, `check:adr-coverage`, `check:debt-status`, `check:doc-links`, `check:spec-status`, `check:flags`,
`check:playbook`, `check:doc-register`, `check:format`). For the first time since 2026-10-05, **step 4 covered every
open row** (131 rows, read against the code in four batches), and steps 5a and 7 were run.

**What was found wrong.**

- **The agents, a fourth time.** `grep -c 'ADR-0204\|ADR-0205\|ADR-0206\|swimlane' .claude/agents/*.md` returned 0
  for all fifteen files, after an epic that added a table, a guest widening, a refusal order and a sub-3:1 boundary
  rule by decision. Nine now carry one or two lines each: `security-` (the swimlane refusal order; what guests do
  and never see), `api-` (the swimlane error codes; the derived `basis`), `backend-performance-` (the plan lock and
  `FOR SHARE`), `accessibility-` (the ~2:1 rule is deliberate; a shaded item's reason), `ux-` and `component-reviewer`
  (ADR-0204's reason-echo), `database-architect` (lane rows per basis, the restore exception, the expiry order),
  `test-engineer` (the seeds and the `afterAll` clear) and `ui-architect` (the projection seam and #548).
- **The register's pointers.** No open row was found resolved, but about forty cite a line, a count or a file that
  has moved: the plan lock has 18 call sites in six modules, not 14 in five (swimlanes added two); `toolbar-band.tsx`
  is deleted (#149); thirty measurement scripts are now forty (#371). Partly resolved and rewritten to what is left:
  #204 (c) is closed by ADR-0135; #245 (a test now exists for A11); #268 (eleven suites share `throttle-reset.ts`);
  #312 (the backfill is done; the citation gate is not); #320 (d) (the diagnostics and export routes do set a
  timeout); #329 (the rows share `RowSubject`). #306 has a fourth consumer, `SwimlaneGutter`.
- **`CLAUDE.md` §4 called `scripts/` "bootstrap, etc."**; there is no bootstrap. **`FRONTEND_ARCHITECTURE.md` said
  cross-feature reuse lives in shared layers** without the `features/tsld` exception ADR-0206 recorded (#548). A
  measurement script's docblock claimed it bulk-inserts dependencies (#330), and `e2e-local.sh` said a seeding pass is
  covered by a lock only the script itself takes.
- **Step 5a's own query needs a full clone.** On the shallow clone it reported all 2,343 files as single-commit,
  dated 2026-10-22; `RECONCILE.md` now says so.

**New rows.** #551 (a browser render crash is only logged to the console; the telemetry facade the TODO names was
never written) and #552 (three small UI slips: "Retry" in two places where every other screen says "Try again", a
hand-rolled button in the Gantt error state, and dark-theme fallbacks in the painter's palette).

**Negative results.** All gated counts agree (27 modules, 38 models, 77 migrations, 1807 files, 49 suites, 206 ADRs;
50 playbook plans); the four unbuilt ADRs are still unbuilt (no `bullmq`, `ioredis`, `redis`, `@aws-sdk` or
`@opentelemetry` in any manifest); all eleven manifest descriptions are accurate; `API.md`'s swimlane routes,
limits, permissions, audit actions, guest fields and XER labels match the code; the agents' model pins match §19.14;
the three `REFERENCE_FEATURE.md` exemplars still exist and still fit. Step 5a read the global policy files of both
apps (bootstrap, filters, interceptors, guard order, query client, providers, auth client, theme) and found them
sound apart from #551. Step 7 reviewed the four pull requests between the last pass and the swimlanes gate review
(#1103, #1107, #1109, #1110): nothing blocking. The swimlane UI uses one name throughout and sets no colour inline.

**Scope, stated honestly.** Rows whose evidence needs the owner's server or devices (#75, #100, #154, #261, #283,
#293, #401, #502, #509 and the hardware halves of others) were not judged, by the hard rule. Arbitrary Tailwind sizes
in `TsldPanel.tsx`, `TsldLegend.tsx` and `activity-bottom-panel.tsx` were noticed and not checked against the sizing
ratchet. The four pre-swimlane pull requests were reviewed by reading, not with a browser keyboard pass.

---

## 2026-10-25 — Swimlanes are closed at the gate pass, and the three known gaps stay follow-ons

**Recorded at swimlanes M5** ([ADR-0206](adr/0206-a-swimlane-is-a-projection-of-lanes.md)). Seven
reviewers read the whole epic (`6fe69268..4d541256`): accessibility, component, UX, front-end
performance, API, security and back-end performance. **None found a blocking defect.** Folded in the
M5 PR: the WBS-source reason on the Activities table and the Gantt cell now names a way forward
(ADR-0204); "Follows the WBS" and the column's source type are each defined once for both grids; the
table's note is hidden below `lg` with its column; the swimlane list's OpenAPI default says 100, its
delete documents the 422, and `docs/API.md` states the real check order (another organisation 404,
then the role 403, then the plan or swimlane 404, then 423).

**Not taken, with the reason:**

- Showing the WBS swimlane's name in the table and Gantt instead of "Follows the WBS": the approved
  plan specifies the latter (M4-T2), and the diagram, editor and listbox name it.
- Importing `SWIMLANE_GROUND` in the guest view from the feature's index: the index also re-exports
  `features/activities`, which would pull it into the guest page's chunk. The deep import stays.
- One shared stem for the five WBS-source sentences: each gives a different way forward on purpose.
- The in-swimlane placement's cost when one swimlane holds most of a 2,000-bar plan with many unplaced
  members, and lane rows never being pruned: unmeasured, recorded in ADR-0206's consequences.

**New rows:** #548 (`features/tsld` imports other features, ADR-0026 §8, including one the epic
added), #549 (the Gantt view says nothing when the swimlane list fails), #550 (a top-level activity
create does not take the plan lock).

**The owner's answer (2026-10-25):** asked whether to build any of the three known gaps now (#547, guest
swimlanes on a WBS-source plan, full membership in a WBS-source XER export), the owner chose **"None
now"**. They stay recorded follow-ons.

## 2026-10-24 — Tidy and Re-layout keep work inside its swimlane, and the extra height is accepted

**Decided by the product owner** (this session), shown the cost in
[`docs/specs/swimlanes/m0-reading.md`](specs/swimlanes/m0-reading.md): swimlanes cannot share a row,
so a partitioned search ends taller. Re-layout 35 to 54 rows on the torture plan and 14 to 16 on the
power plant, Tidy 24 to 50 on the torture plan. The owner chose **"Accept it"**: build M2-T6 as designed,
with no height limit, and have the Arrange dialog say that Tidy and Re-layout keep each activity inside
its swimlane. The limits `OPTIMISE_MAX_ACTIVITIES = 300` and `RELAYOUT_MULTISTART_MAX_ACTIVITIES = 150`
stand (M0-T4's verdict). Nothing is exposed yet: the partition is passed only while swimlanes are shown.

## 2026-10-23 — The CI keeps the browsers' system packages between runs

**Decided by the product owner** (this session), choosing the recommended option after the time limit
and retries below hit their own limit on PR #1116: the apt mirror stayed slow for 18 minutes and three
tries fetched only 57 of 142 MB. The downloaded packages are now restored from and saved to the
Actions cache, so most runs download nothing. Spec D4–D6:
[`docs/specs/ci-browser-install/feature-spec.md`](specs/ci-browser-install/feature-spec.md).

## 2026-10-23 — The CI browser install gets a time limit and retries

**Decided by the product owner** (this session), choosing the recommended option: the "Install
Playwright browsers" step stalled for the job's full 30 minutes on six CI runs (2026-10-22/23) and
passed on every re-run. Each try now gets six minutes, up to three tries, under a 20-minute step
ceiling. Caching the browsers was offered and not chosen. Spec:
[`docs/specs/ci-browser-install/feature-spec.md`](specs/ci-browser-install/feature-spec.md).

## 2026-10-22 — Swimlanes are commissioned; the spec is approved with SQ-7 "yes"

**Decided by the product owner** (this session), superseding the "not commissioned" line of the
entry below: labelled swimlanes on the diagram are wanted, and
[`docs/specs/swimlanes/`](specs/swimlanes/) is approved for building.

- **SQ-1** "Swimlane" is the word; "lane" keeps meaning one row. **SQ-2** both sources, chosen per
  plan (by hand, or one per WBS group at a chosen level). **SQ-3** a plan with swimlanes opens with
  them shown; turning them off lasts until you leave the plan. **SQ-4** guests see swimlanes.
  **SQ-5** a drag stops at a WBS swimlane's edge. **SQ-6** faint stripes on alternate swimlanes, as
  well as the dividing line.
- **SQ-7 "yes"** (the one change from the defaults): baselines record each activity's swimlane from
  the start, so M1-T1b (columns on `baseline_activities`, a level on `baselines`) is in scope.
- **Also decided this session:** a `SYSTEM` actor reads "System" in the Audit log (#536); #543 is
  fixed by reporting dropped notes only, with carrying them left to the backlog item.

---

## 2026-10-22 — The lag handle and the node stay different sizes; the ordering is pinned, not derived (#369)

**Decided (default, tech debt #369):** no visual change. The row reported `NODE_RADIUS` and
`LAG_HANDLE_R_ACTIVE` both 5; `NODE_RADIUS` has been 7.5 since NetPoint grammar M2-T2 (read in
`render-model.ts`), so the active handle (5) is already smaller than the node. Deriving the handle
radii from the node would move pixels, so `geometry.constant-derivation.test.ts` pins
`LAG_HANDLE_R < LAG_HANDLE_R_ACTIVE < NODE_RADIUS` instead. **Consequence:** a change to either side
that lets them meet fails a test rather than shipping silently.

---

## 2026-10-22 — The four import findings are fixed, and a plan-name clash refuses the dry-run (tech debt #540–#543)

**Fixed** (all four rows from the NetPoint import session, none adds surface):

- **#542:** the XER calendar drop finding no longer names hours-per-day, which the adapter imports
  (ADR-0068); it names hours-per-week and base-calendar inheritance, matching MSPDI.
- **#540:** calendar names are probed by prefix (`CalendarRepository.findTakenNamesWithPrefixes`), as
  resources already were, so a same-day re-import sees the `(imported <date>)` variant it took.
- **#541:** the commit maps a `P2002` on the plan insert to the hand-made path's own 409 `NAME_TAKEN`
  (`plans/plan-name-conflict.ts`, shared). **Default chosen: the dry-run refuses with that same 409**
  when a live plan already holds the name, rather than adding a report finding kind, because a new kind
  is a report-contract change (ADR-0105) and the import cannot proceed under that name anyway. The
  probe ignores soft-deleted plans, as the partial unique index does. The import dialog renders the
  envelope message in its alert under the file picker, so no UI changed. Offering the next free name
  instead remains open should the owner prefer it.
- **#543 (report half only, the owner's decision):** both adapters name activity notes as one aggregate
  `drop`. #543 is closed; carrying notes is the `docs/BACKLOG.md` item.

---

## 2026-10-22 — #536: a SYSTEM actor reads "System"; the preview floors days left like the bin

**Decided by the product owner** (2026-10-22): the Audit log names a `SYSTEM` actor **System** (the
clear-out's `hierarchy.expired` rows read "Unknown" on the owner's server). `ANONYMOUS` stays "Not
signed in" and a genuinely unlabelled actor stays "Unknown". The days-left disagreement (preview
"due in 5 days", bin "Expires in 4 days" for 4.98 days) is resolved by making the host preview floor
as the bin does, the default offered; both now answer the same question the same way. Tech debt
#536 is closed.

---

## 2026-10-22 — Swimlanes wait; the NetPoint import session's findings are recorded (tech debt #539–#543)

**Decided by the product owner** in the "Netpoint import format" session (2026-10-22), while turning
a NetPoint programme into an XER for import:

- **Swimlanes:** offered a swimlane feature spec, both, or regrouping the WBS by system, the owner
  chose **regroup the WBS by system**. A labelled-swimlane diagram is not commissioned; it is
  recorded in `docs/BACKLOG.md` as demand for a future spec.
- **#539:** "yes log the app bug on tech debt" — the cross-calendar milestone dating defect. It was
  written on that session's branch only and is merged with this entry.

**Recorded without a decision** (the session offered to log or fix them and the owner did not
answer): #540 (a same-day re-import fails on a calendar name the importer did not check) and #541
(the dry-run does not check the plan name). Also recorded: #542 (every XER import wrongly reports
hours-per-day as not imported) and #543 (activity notes are dropped silently by both formats), plus
two backlog items (carry notes; clean up an import's calendars). One observation with no row: on an
import the owner had laid out by hand, pressing Tidy replaced the rows and the owner found the result
"too messy"; Tidy shows a preview first, so this is recorded as one judgement, not a defect.

---

## 2026-10-22 — Three shared-gate and Gantt specs approved, and the rest of the shortlist (tech debt #276, #299, #538, #326, #308, #306, #249)

**Decided by the product owner**, who said "fix them all unless there is a valid reason not to" for
the hand-off's shortlist, then approved three specs with every default:

- **#276** (`docs/specs/gate-failure-output/`): a failing `pnpm prepush` gate prints its whole log when
  it is short, and its failure lines plus its tail when it is long.
- **#299** (`docs/specs/ci-command-roster/`): "fix them all" is the decision #299's trigger names, so
  `check:ci-roster` gains the converse rule, reversing ADR-0160 CQ-2's "this instance only". CQ-2:
  `pnpm build` gets a written CI-only reason rather than a new `prepush` stage.
- **#538** (`docs/specs/gantt-cell-reason-on-press/`): a read-only Gantt cell shows its reason on
  **double-click, double-tap and F2** (CQ-1's default), not on a single click, which selects the row.

**Declined, with the reason:** #306 (a), renaming the focus-handoff hook, changes an exported hook's
public contract (an ADR-0105 spec trigger) for no change in behaviour. #326, #308, #306 (b)–(c) and
#249 add no surface and are fixed without a spec.

---

## 2026-10-21 — The reset link carries its token in the fragment, and an expired link is found out on submit (tech debt #537)

**Decided by the product owner, approving `docs/specs/reset-link-fragment/` with every default.** The
emailed reset link is `{web}/reset-password#token=…`, composed from the token (not Better Auth's `url`),
so the token reaches no server, proxy log or `Referer` until the form is submitted. The library's
`GET /reset-password/:token` is shadowed with a permanent `303` to the fragment form, doing **no token
lookup** (no validity oracle, no database read per GET); the web stopped sending `redirectTo`.

**The cost, accepted:** a spent or expired link is reported when the form is submitted (as "That link is
no longer valid"), not on arrival — the alternative was a new public token-check endpoint for a
one-hour edge. No flag, no ADR: a second instance of #88's pattern.

---

## 2026-10-21 — Five specs approved with all defaults (#165, #72, #354 + #280, #116 item 3, #537)

**Decided by the product owner.** This session the owner chose to fix #313, #354, #280, #116 item 3,
#537, #72 and #165. #313 was narrowed first (PR #1091). The five specs under `docs/specs/` —
`screen-tidy-165`, `checkbox-field-adoption`, `gate-invocation-repairs`, `shaded-reason-visible`,
`reset-link-fragment` — were approved with every default taken:

- `CLAUDE.md` §19.8 names `pnpm prepush:push` as the gate to run.
- Shaded menu items print their reason inline, and the five labelled toolbar controls get a reason
  tooltip too.
- An expired reset link is reported on submit.
- Delete for notes and baselines moves behind the row's `⋯`, the same rule as clients, projects,
  plans and resources (ADR-0145 D2) — two presses for a destructive action, everywhere.

**The stale-row lesson, from the #165 spec.** Items (b) and (e) of #165 were already fixed — (b) by
page-composition M3 on 2026-09-17, (e) by staff-console-design M0 (ADR-0143) — and four of (d)'s six
Deletes had moved under ADR-0145 D2. The register row and the hand-off had recorded none of it, so the
brief repeated two fixed items as live work. Re-reading the code, not the row, is what found it
(CLAUDE.md §19.11); the row now closes (b) and (e) by record and narrows (d) to the two buttons that
were really left. Also corrected there: the row's claim that `SegmentedControl` also serves the plan
workspace mode row was false.

---

## 2026-10-20 — `**Verified:**` dates the whole row, and the register's checker can now see it (tech debt #247, #302, #410)

**Decided by the product owner, taking the default for Q1 of `docs/specs/register-gate-repairs/`.**
A `**Verified:**` date means "this whole row was last checked in full on this date", not "the
subject of one sentence was confirmed". So `unverified` beside a date is a contradiction, and every
other status needs a date or must be restatused `unverified` — the rule `check:debt-status` A8 now
enforces as A8a and A8b. The alternative (a date confirms the subject only) would have deleted A8a
and was an ADR-sized decision about what a status means; it was not taken.

**Why it surfaced now.** A8 had never fired: `fieldValue` read only a field that opened its line, and
the register writes `**Status:** open · **Verified:** …` inline, so `Verified` read `null` on all 141
rows. Widening the reader (header lines only, field at the start or after `·`) made 134 `Verified`
dates visible and exposed seven rows with a non-`unverified` status and no date (#110, #225, #261,
#282, #283, #284, #342). Each was re-read against what it cites and dated in the same change; none
had to be restatused. `check:claims` also stopped printing a dead-registration note and exiting 0
(ADR-0164 D5): it fails, and there were zero dead entries to delete.

**Consequence.** A future header written with `|` or `—` between fields, or a field on a continuation
line that does not itself open with a field, is unread; the `fieldValue` docblock says so.

---

## 2026-10-20 — The verification link confirms on a press; the old library route is shadowed (#88)

**Decided.** The owner approved `docs/specs/verify-email-confirm/spec.md` with both defaults: **pressing
Confirm does not sign the person in** (the link would otherwise be a sign-in credential for whoever holds
a forwarded or shared mailbox), and the token travels in the URL fragment.

- The emailed link is now `{web}/verify-email#token=…`. The page verifies nothing until Confirm is
  pressed; the press `POST`s the token to `/api/v1/email-verification/confirm`, which calls Better Auth's
  own verifier (its public `handler`, with the caller's user agent and `x-forwarded-for` forwarded so the
  `auth.email_verified` audit row keeps its evidence).
- Better Auth's `GET /api/auth/verify-email` verifies on arrival and cannot be switched off, so it is
  **shadowed** by a plain Express handler registered before the library mount (`app-setup.ts`): `GET` and
  `HEAD` answer `303` to the page and never verify. That protects the emails already in inboxes at deploy,
  which carry the old URL for up to an hour. A library hook was rejected: it would rest on hook semantics
  for a route the library owns, where this is an ordinary Express fact.
- No new ADR: page-plus-POST is the shape ADR-0074 already uses for reset, and the shadow is one handler.
  ADR-0074 carries a short amendment note.

**Not changed.** The invitation link was already safe behind a real button press. The password-reset
link's redirect still carries the raw token on a `Location` header; that is the library's route, out of
this change's scope, and is tracked as `docs/TECH_DEBT.md` #537.

---

## 2026-10-20 — The owner did the three host steps: backups on, export taken, clear-out switched on (1.0 rows 5, 6, 7)

**What was done, on the owner's server, guided step by step.** The owner lifted their own "no hands-on
testing" rule for this sitting and asked to do the three host steps in order.

- **Backups (row 5).** The `backups` folder was made (owner uid 1000, mode 700), the `backup` service and
  the API's `/backups` mount were added to the compose file (with full paths, matching the file's own
  style; the database port was already closed and a database password already set), and the stack was
  deployed. The first copy, `schedulepoint-2026-10-20T1601Z.dump` (1.0 MB), was taken at 16:01 UTC and
  `backup check` printed **`CHECK PASSED`** (4 organisations, 4 users, 31 clients, 29 projects, 48 plans,
  5,795 activities, equal to the live database). The `.env` (four lines) is saved in the owner's password
  manager.
- **Export (row 6).** The owner downloaded `schedulepoint-export-wood-group-20261020T1615Z.zip` (12,898
  records) and opened `clients.csv` (27 clients, 25 of them in Recently deleted) and `plans.csv` (46
  plans); both read correctly.
- **Clear-out (row 7).** The compose file lacked the `RETENTION_HIERARCHY_ENABLED:
${RETENTION_HIERARCHY_ENABLED:-false}` pass-through, so it was added first (it changes nothing by
  itself; `printenv` then read `false`). The preview listed 9 Wood Group test clients deleted on
  2026-07-21 (9 projects, 10 plans, 26 activities). A fresh copy, `schedulepoint-2026-10-20T1632Z.dump`,
  passed `check`, the owner switched `RETENTION_HIERARCHY_ENABLED=true` on, and the log showed
  `hierarchy expiry ARMED` and 9 `expired a deleted subtree` lines. The preview then read "Nothing is
  waiting to be removed"; the Audit log shows 9 **Permanently deleted** rows; Recently deleted shows the
  90-day countdown. `…T1632Z` is the copy to restore from if anything removed that day is wanted back.

**What the guides got wrong on a real server, fixed the same day.** Stacks live in `/apps` there, not
`/opt/stacks`; two hyphens (`--rm`) were joined into one dash by copying; the folder owner read `node node`
rather than `1000 1000`; the database lives in a folder, not a volume; and the clear-out guide said
"stop and ask" where adding the missing pass-through line is a safe, two-minute edit. The Audit log names
the system actor **Unknown**, not **System** as the guide said, and the bin's "Expires in" rounds down
where the preview's "due in" rounds up: both recorded as `docs/TECH_DEBT.md` #536.

**Consequences.** Rows 5, 6 and 7 of `docs/RELEASE_1_0.md` are Done. `docs/TECH_DEBT.md` #511 (the copy
before an update, unmeasured) is closed by the first real timings: 4 s and 1 s for a 1.0 MB copy against the
API's 300 s start period. The backup side has no step left for the owner: Parts 3 and 4 of the guide are for
the day they are needed, the weekly glance at the `backup` container is routine, and an off-site copy
(#509) stays deferred on its trigger, so today's copies share the database's disk. The three host steps leave the
hand-off's parked list. Any update that changes the database on that server now takes a copy first and
is held if it cannot. The device check sheet and the alerts (#100) stay parked.

---

## 2026-10-20 — The Logic tab shades a pen-less Planner's Edit and Remove (tech debt #535)

#64's split, applied to the dependency rows. A Planner whose pen was taken keeps Edit and Remove on
every row, `aria-disabled` and described by the one reason sentence; a Viewer keeps the table with
no Actions column. Unmounting the buttons dropped a focused button's focus to `<body>`. The panel
withholds that sentence while there are no rows, since the Add a link form below it already says it.
The edit and remove dialogs stay mounted and close, so the browser returns focus to the opener.

## 2026-10-19 — Row editing: two idioms kept, and #64's split built (tech debt #64, #69)

**#69 — keep both row-edit idioms, and write the rule.** The assignment row edits in place and the
dependency row opens a dialog; the owner kept both. The rule, now in `docs/DESIGN_SYSTEM.md` beside
the list/manage archetype: a row is edited **in place** when its fields fit on the row (resource
assignments), and opens a **dialog** when the edit needs a picker or more than one step
(dependencies, in the Logic tab). Nothing moves. #69 is closed.

**#64 — a Viewer keeps the summary; a Planner whose pen is taken keeps shaded editors.** Built as
the 2026-10-19 answer below describes. Role is told from pen by `ScopeGate.roleDenied`, set only by
the definition gate's role refusal, which `ActivityEditorSession` passes to the panel as
`roleCanWrite`. ADR-0083 D5's "delete the summary branch" is narrowed to that decision (see the
dated note on ADR-0083's step 5). #64 is closed.

---

## 2026-10-19 — Reconciliation pass: the agents again, and a bin that now holds rows the clear-out never touches

**What was done.** The pass in `docs/RECONCILE.md` over the 64 commits since 2026-10-15 and ADR-0195 to ADR-0203
(`check:reconcile-due` fired at 9 against a threshold of 8). Every computed gate was green before it started
(`check:counts`, `check:claims`, `check:playbook`), so what follows is what they cannot see.

**What was found wrong.**

- **The agents, again.** `grep -c '0195\|0196\|0197\|0198\|0199\|0200\|0201\|0202\|0203'
.claude/agents/*.md` returned 0 for all fifteen files. Six now carry one or two lines each: `component-`,
  `accessibility-` and `ux-reviewer` (ADR-0202: a skeleton when the settled shape is known, a spinner for a gate
  or an action, one sentence outside any busy subtree, the gate that declares every spinner), `security-reviewer`
  (ADR-0198's two guest flags and what stays excluded; ADR-0195 D5's per-entity restore permissions),
  `database-architect` (ADR-0201's calendar-deleted refusal and lock order; library rows never expire) and
  `api-reviewer` (ADR-0196's advisory union). ADR-0199, 0200 and 0203 are left out for now: they are painter, export and
  layout facts, no reviewer was shown to need them, and an agent file is paid for on every run.
- **`docs/guides/switch-on-the-clear-out.md` and `docs/DEPLOYMENT.md` said an item that has sat in Recently deleted
  for 90 days is permanently removed.** ADR-0195 D4 put resources and organisation-wide calendars in the same bin and
  gave them no expiry, so the sentence an owner reads before switching the clear-out on was wider than the code.
  Both now say which rows are not on the clock (a project's own calendars go with the project,
  `hierarchy-expiry.runner.ts`). `CLAUDE.md` section 17 already scopes the expiry to clients, projects and plans.

**Register rows #521 to #534 (not edited here; another task owns them).** Their claims were read against the
code and almost all hold. Three things for that task: **#532** counts seven plain-text first-load states, but
`ActivityLogicPanel`'s two ("Loading predecessors…", "Loading successors…") are `DataTable` skeletons today
(`DependencyTable.tsx` passes `loadingLabel`; the test still finds the sentence because the skeleton speaks it), so
five remain, and `resource-strip-panel.tsx` is `components/layout/workspace/resource-strip-panel.tsx:386`, not `:324`.
**#531** ends with a second `**Next:**` line ("a fix is shared with the hierarchy … not a calendar patch") that
belongs to #520. **#530** names `countActivePlansOutsideProject`, which is `countActivePlansUsingOutsideProject`
(`calendar.repository.ts:746`), and cites `calendars.service.ts:1029-1049` for the guard, now `:1043-1060`; the
`resources` count it also says is missing from the guard's reach does exist as `countActiveResourcesUsingCalendar`
but counts active rows only, so the row's conclusion stands. #527's `bulk-move.ts` lines are `:50-51`.

**Negative results.** All gated counts agree (26 modules, 35 models, 75 migrations, 1694 files, 47 suites,
203 ADRs; 48 playbook plans); `check:claims` passes 152 claims against the bumped dependencies and
`docs/HANDOFF.md` records each bump's prose as re-read; the four unbuilt ADRs are still unbuilt (no `bullmq`,
`ioredis`, `redis`, `@aws-sdk`, `@opentelemetry`, `@casl` or `@radix-ui` in any manifest); all eleven manifest
descriptions are accurate (the `@repo/layout` one is unaffected by ADR-0203); the NestJS 12 upgrade left no
"NestJS 11" in a live document; `API.md` describes the guest flags, the advisory union, `derivedDurationMinutes` and
the two restore routes as built; `DESIGN_SYSTEM.md`'s loading section names three gates that exist
(`loading-states.structural.test.ts`, `data-table.sample.structural.test.ts`). Rows #518 to #520 were read and #521, #522,
#526, #527, #530, #532 and #534 were checked against the code (#523, #524, #525, #528 and #529 were only read); #64 and #271 carry their 2026-10-17 and 2026-10-19 notes.

**Scope, stated honestly.** Steps 1 to 3, 5 (the nine ADRs' documents) and 6 are complete. Step 4 is a sample (the
fourteen newest rows read, seven of them checked against code, the rows the window closed, #64 and #271), not all of the register. Step 5a was not run. Step 7
was not run: every pull request in the window was reviewed at merge.

---

## 2026-10-19 — Four owner answers on the 2026-10-18 follow-ups (tech debt #522, #523, #533, #534)

**#522 — a real five working days.** The default duration is five working days of the activity's own
calendar, not five calendar days. (Handled by its own task; recorded here with the other three.)

**#523 — fix the amber now.** `--plot-warning` sits outside sRGB, so the contrast gate computed a
colour the screen clamps. It is re-solved in gamut at the same contrast floors rather than waiting
for the next change to the criticality ladder.

**#533 — keep the schedule health spinner.** The panel waits on a server computation, and a skeleton
of ADR-0116's fixed check rows would look settled when nothing is. It stays a `Spinner`, and the
reason is written where `loading-states.structural.test.ts` declares it.

**#534 — wire the props.** `ActivityEditorSession` passes `planActivitiesLoading` and
`planActivitiesError` to the Members tab, so its skeleton and error branches are reachable and tested
through the editor, instead of deleting them.

## 2026-10-19 — Three product-owner answers after the Dependabot batch (tech debt #64)

**#64 — a Viewer keeps the one-line summary on an assignment row.** This answers the one question the
row was blocked on (its 2026-09-11 assessment). A Viewer, who can never write, keeps today's read-only
summary line, so nothing changes for them. A Planner whose pen is taken mid-edit (ADR-0028), the
transient state where the eight editors currently unmount and drop focus to `<body>` (WCAG 2.4.3), gets
the editors kept and shaded through the existing `FieldGateProvider`, with `writeReason` passed down so
every shaded control states why (ADR-0082). So `AssignmentRow` must tell "cannot write by role" from
"cannot write right now". The work is ADR-0083 D5's M3, about an afternoon. Sequence it with #69 as
the row says.

**Password reset stays sequential.** better-auth 1.7.10 makes a reset all-or-nothing only when the
adapter runs transactions. Ours does not (`prismaAdapter` without `transaction: true`). A crash part-way
through a reset therefore spends the link but leaves the old password in place and nobody signed in:
it fails closed. The owner chose to leave it. No row is filed.

**The reconciliation pass runs first thing next session.** `check:reconcile-due` warns that 9 ADRs
have been filed since the 2026-10-15 pass, against a threshold of 8 (`docs/RECONCILE.md`).

---

## 2026-10-18 — Four product-owner answers from the 2026-10-17 batch (tech debt #58, #519, #271, #382)

**#58 — the ruler's month tint follows the `Month bands` switch.** The tint the ruler now carries is drawn
only when the planner has Month bands on, so the default look of the diagram is unchanged and the ruler
and the canvas bands are always switched together. Shipped in #1042 (the #58 close note in
`docs/TECH_DEBT.md` gives the contrast figures).

**#519 — a restore brings back the project's own calendars too.** Restoring work onto a deleted calendar is
refused with a reason that names the calendar (ADR-0201), and the undo step is kept so it can be retried.
The owner added one exception to the refusal: a project calendar that was deleted on its own before its
project was, and that a restored plan uses, now comes back with the project or client, because otherwise
neither could ever be restored first. Shipped in #1050.

**#271 — probe-history paging: not now.** The panel's history read returns a true total (shipped with #273
in #1043), so it no longer guesses whether the list was cut. Cursor paging to reach older sittings is not
being built now; #271 stays open for it.

**#382 — Re-layout's multi-start search runs on plans of up to about 150 activities.** The owner first chose
about 60 and then replaced that with about 150, superseding the spec's "at most 1.5× today's rows" rule.
Accepted knowingly: on the 147-activity stress fixture the wait grows from about 5 s to about 28 s
(cancellable, and the dialog now says so) and its rows from 24 to 35 (FC-R5, recorded as accepted). Larger
plans and Tidy are unchanged. ADR-0203; shipped in #1052.

---

## 2026-10-18 — Loading skeletons: three open questions answered by the product owner (tech debt #234, #341)

**1. A column heading may slide sideways when the rows arrive, on a column whose width the data decides.**
Accepted. The loading skeleton cannot know how wide a name or an email will be, so on a column that is not
fixed-width (`auto`, `bounded`, or undeclared) the heading's sideways position is reported and not graded, the
same way SC-3 already treats those columns' widths. The vertical position is still graded. Two further things
are recorded as "absent by construction, reported", never as a silent pass: the page subject's heading on a
detail page (a skeleton cannot know the name) and the empty Actions heading. Growth below the last placeholder
row stays accepted, as the spec already said. The spec's SC-2 keeps its original wording with a dated note.

**2. Two columns keep the widest-value sample and are accepted as documented exceptions.** Calendars "Working
days" reserves 190 px against 102 px settled (88 px over) and Plans "Status" 71 px against 57 px (14 px over).
A sample the width of the widest possible value always over-reserves for ordinary data, and a narrower sample
would clip the wide case instead, so no single sample reaches 8 px. The 8 px rule is unchanged for every other
`fit` column; these two are recorded as exceptions with the measured numbers, not as passes.

**3. A page that is still loading always says exactly one "Loading…" sentence.** On the client and project
pages the table below the heading can finish before the heading's own read does, and the page used to fall
silent in that window. Now the table's own sentence speaks while its list is outstanding, and the heading's
sentence ("Loading client…" / "Loading project…") speaks only once the table has settled. Both settled: nothing.

**Consequences.** The instrument's judge was changed to match decision 1 after the second reading was seen;
that is stated in `docs/specs/loading-skeletons/m7-after-measurement.md` (third reading). The headings below the
Members and Plans tables still fail: the shift is wholly inside the table body but is not shown to be row count
alone, and they are reported as failing rather than waved through.

**Update, later the same day (fourth reading).** Sizing placeholder rows to the small control a settled row holds made
Plans pass. Members still fails, and the owner **accepted its residual SC-2 shift as a known gap**: its placeholder
rows stay 4 to 8 px per row shorter than a real one because the roster's role `Select` is form-height. SC-4 is met
at 11 of 11 sites. Tech debt #532 carries the follow-up.

---

## 2026-10-17 — `/forgot-password` takes no `?email=`; the unproduced prefill is deleted (tech debt #242)

**What was decided.** Option (b) of the row: the route's validator, the screen's `useSearch` and
`RequestPasswordResetForm`'s `email` prop are removed. A link carrying `?email=` still opens the screen; the
field starts empty. Spec and plan: `docs/specs/forgot-password-email/`.

**Why.** Nothing in the application ever wrote the parameter — it was specified by analogy with
`/verify-email`, which has real producers. Carrying the address would put what a stranger typed into a URL
(history, Referer) or change `SignInForm`'s public contract, for a kindness nobody measured (ADR-0142).

**Consequences.** Both route-search census gates drop to eight validators. Specify option (c) (navigation
state, not the URL) against a measured drop-off if the want returns.

## 2026-10-17 — A plural keyboard nudge is one undo step when its selection is one (tech debt #116)

**What was decided.** `bulkPlacementCommand` takes an optional `coalesceKey`; `bulkMoveCoalesceKey(ids)` builds
it from the **sorted id set**. Only the keyboard's plural nudge sets it (through `moveMany`'s `coalesce`
option), so writes of the same selection whose last keypresses were within 500 ms of one another collapse to
one step spanning the first `before` and the last `after`. The 500 ms is measured **between keypresses**, not
between write completions: the nudge writes after a 150 ms debounce and a bounded wait (up to 2 s) for the
previous write to show in the props, so by completion time two taps 200 ms apart look seconds apart and the
history's own window would never fold them. `moveMany` therefore passes the burst's last keypress time as
`pressedAt` and `usePlanEditHistory.record` accepts it as `options.at`. The drag and apply-levelling pass no
key and are unchanged. The product owner chose this over one step per committed burst (CQ-1 (b)).

**Why this reverses a "deliberately not".** The command's docblock refused coalescing because merging two bulk
moves would restore a set nobody selected, the union of two selections. That objection is about
_different_ sets. A key derived from the sorted ids makes two different sets unequal by construction, and the
history only merges steps with equal keys (`use-plan-edit-history.ts`), so an overlap resolve or another
selection's move between two bursts blocks the merge. The single-bar nudge already folds its bursts the same
way, so a planner who taps `Alt+→` three times gets one step for twelve bars as they do for one.

**No ADR.** It reuses ADR-0048's coalescing and ADR-0080's `moveMany` seam with no new mechanism; the reversal
is one docblock, now rewritten. If the owner wants it recorded as an ADR the outline is in
`docs/specs/nudge-plural-selection/spec.md` §4.8.

---

## 2026-10-17 — A menu's opener and its focus-restore target are two refs (tech debt #229)

**What was decided.** `Menu` takes a required `openerRef` beside `restoreFocusRef`. A primary press on the
opener is ignored by the outside-press listener, and its `click` is swallowed at `document` capture and closes
the menu through the same focus-restoring path Escape uses. `null` means a menu with no trigger control.

**Why two refs.** They answer different questions — which press means "close", and where focus goes — and they
differ exactly where the defect lived: a split button's `tabIndex={-1}` caret opens the menu while focus returns
to the main half, and a row's `⋯` opens it while focus returns to the row. Deriving the opener from
`restoreFocusRef` would have left the caret broken, stopped the main half closing the menu, and swallowed a row
click under a context menu. Required rather than optional so a sixteenth menu must decide.

**Consequences.** Four open-only triggers (`RowActionsMenu`, `GanttRowMenu`, the Explorer `⋯`,
`ActivitiesTable`'s row button) needed no change because `Menu` owns the click. A press that starts on the
opener and is dragged off before release now leaves the menu open (no `click` arrives); that is the native
button contract and is accepted.

## 2026-10-17 — In a tree picker, a candidate that would close a cycle is shaded in a checklist and omitted from a select

**What was decided.** The WBS Members panel lists summaries; the ones that already contain the subject are shown
shaded with a visible reason (`aria-disabled`, click cancelled, still in the tab order). The Breakdown `<select>`
omits them. Recorded as an Amendment to ADR-0063 (spec C-1b reversed), not a new ADR.

**Why.** The server already refused every cyclic batch (`409 PARENT_CYCLE`); the old reason for excluding
summaries ("two paths, one unchecked") was stale. What was missing was client feedback. A checklist row has room
for a reason and a search that hides the row makes "No activity matches" false; an `<option>` cannot carry one.

**Consequences.** The table's bulk assign still excludes summaries, by choice. One pure module
(`features/wbs/model/wbs-tree.ts`) answers the question for both pickers.

## 2026-10-17 — Deleted resources and calendars are restorable from Recently deleted (ADR-0195)

**What was decided.** Both libraries join the bin; the restore is per-entity, batch-keyed and all-or-nothing. A name or
code clash is refused naming the holder, a deleted calendar blocks a resource's restore, and a dissolved group restores
empty. Library rows never expire.

**Why.** The batch stamp and the confirmations already promised a restore the product did not have.

**Consequences.** See ADR-0195. A plan restored onto a since-deleted calendar is recorded as debt, not fixed here.

---

## 2026-10-16 — A blur with no related target is one rule for every container that goes (tech debt #481)

**What was decided.** ADR-0135's container rule lives in `useContainerUnmountHandoff` and nowhere else: focus
inside is recorded as it happens, a blur with no related target keeps the record and is re-read a frame later,
and the hand-off acts only if focus was dropped. `HistoryResultStrip` and `SelectionActionsBar` no longer keep
their own copies. The bar's body now mounts only while it has a context, so its removal is an unmount.

**Why.** The copies disagreed about that blur. Measured in Chromium on 2026-10-16: the strip's already worked,
but the bar's record was cleared by every change of `context`, so a refetch that rebuilt the context while focus
stayed on a bar command, followed by the selection going, left focus on `<body>`.

**Consequences.** After a click on blank space a later deselect no longer pulls focus to the canvas. The bar's
wrapper is still in the document when its cleanup runs, so the hook asks the document where focus is and ignores
its record; focus on `<body>` is "somebody else's", and a reader who has moved on stays where they are. The record
(and its one-frame staleness after a click on blank space) matters only for a wrapper already detached or for a
`focusWasInside()` caller such as the strip's withdrawn follow-up button, where it is narrow and accepted.

---

## 2026-10-16 — The default database password is made visible, not refused (tech debt #514)

**What was decided.** The product owner chose the warning tier of the security review of #514. The API logs one
`database.default_password` WARN at start-up when the password in `DATABASE_URL` is `app` (silent under
`NODE_ENV=test`, never logs the password or the URL), and the backup guide's password section is now
recommended and says how to check. `POSTGRES_PASSWORD` is **not** made required in the compose file and nothing
refuses to boot.

**Why.** The database port is closed (ADR-0192 D10), so only containers in the stack reach `db`; the one scenario a
strong password stops is lateral movement from the web container. A required variable (`${POSTGRES_PASSWORD:?}`)
would stop every compose command on an existing installation that never set one, and changing the password there
is an `ALTER USER` as well as an `.env` edit.

**Consequence.** Making it required for new installations only stays an option if the warning is ignored in
practice; it is not a tracked row.

---

## 2026-10-15 — Reconciliation pass: the reviewers had not heard of backups or the export, and a hosting decision was still open

**What was done.** The pass in `docs/RECONCILE.md`, three days after the last, over ADR-0189 to ADR-0194 (the backup
service, the clear-out preview, the organisation export) and the new `organization-export` module, `backup` compose
service and `docs/guides/`. Every computed gate was green before it started (`check:counts`, `doc-links`,
`adr-coverage`, `claims`, `flags`, `spec-status`, `playbook`, `debt-status`), so what follows is what they cannot see.

**What was found wrong.**

- **The agents again.** `grep -c '0192\|0193\|0194' .claude/agents/*.md` returned 0 for all
  fifteen files. The six that police these surfaces now carry the standing facts: `security-reviewer` (the export
  census and its exclusions; backups hold password hashes and session tokens; the release compose publishes no database
  port), `devops-reviewer` (the `backup` service, the `/backups` mount as the switch for the pre-update copy, the hold),
  `api-reviewer` (the one route with no envelope), `backend-performance-reviewer` (the 10-minute snapshot, two per
  process; the unmeasured pre-update copy, #511), `database-architect` (a new model or column must be classified in
  `export-columns.ts` or `export-census.structural.spec.ts` fails) and `test-engineer` (the backup round trip and the
  export's structural suites).
- **`ARCHITECTURE.md` section 11 still said the hosting platform is "still an open decision"**, which
  `docs/TECH_DEBT.md` #5 settled on 2026-08-01 and `CLAUDE.md` section 17 has said since 2026-08-04. The mirror image of
  the failure section 17 records, in the one section of that file nobody had reopened. It also made no mention of the
  `backup` service or the closed database port. Section 2 named neither the export module nor the two operator commands
  (`src/cli/clear-out-preview.ts`, `backup/schedulepoint-backup.sh`).
- **`README.md` said the Gantt's start-edge resize "is deliberately absent (ADR-0095 D4)"**; ADR-0170 lifted that and it
  shipped in `web` 0.157.0 (`apps/web/CHANGELOG.md:478`, `bar-drag.ts`). `CLAUDE.md` section 1 was corrected for exactly
  this on 2026-09-23 and the front door was not looked at: the same sibling omission `RECONCILE.md` section 1 warns about.
- **`docs/DEVELOPMENT.md` said `docker compose up -d` starts "db + api + web"** and now also starts `backup`, which
  shows unhealthy if `./backups` does not exist as the developer's own folder (the dev compose file says so). It now
  says so too. `docs/README.md` indexed none of `guides/`, `ORGANISATION_EXPORT_FORMAT.md`, `RELEASE_1_0.md` or
  `HANDOFF.md`; `apps/api/README.md` listed neither `cli/` nor `backup/` nor the backup-fixture script.
- **Moved line citations, three kinds.** `CLAUDE.md` section 17 cited `interchange.service.ts:1134-1139` for the
  failure compensation, which is now `compensate` at `:1274-1311` (the code moved 150 lines; the copies in ADR-0096 and
  an older `DECISIONS.md` entry are historical and left). `docs/RELEASE_1_0.md` cited `docker-compose.release.yml:74`
  and `:161` for the image tags (now `:86` and `:234`), `CLAUDE.md:620`, `:660`, `:783` and `:789` (all pointing at
  unrelated lines) and `packages/types/src/index.ts:3186-3192` (now `:3201-3207`). The `CLAUDE.md` citations now name
  the section instead of a line, because that file is edited more often than any other.
- **`docs/RELEASE_1_0.md` said backup and export were "missing"**, quoted `web` 0.190.2 / `api` 0.89.4 as today's
  versions (they are 0.192.0 / 0.94.0) and gave row 5's time as "about 25 minutes, then 30 to 45" where the guide says
  Part 2 takes 10 to 15 (`docs/guides/back-up-and-restore.md:16, 281`). All four corrected; the specs under
  `docs/specs/database-backup/` are historical and untouched.
- `docs/BACKEND_ARCHITECTURE.md` said "two jobs run today" without saying the heartbeat is a third timer of the same
  shape (`ARCHITECTURE.md` section 10 says three), and held a "large payloads never stream through the API" standard
  with no word that the export is the deliberate exception. `docs/DATABASE.md` said nothing about what a schema change
  owes the backup or the export census. Both now do.

**Negative results.** All gated counts agree (26 modules, 35 models, 74 migrations, 1654 files, 47 suites, 194 ADRs);
the four unbuilt ADRs are still unbuilt (no `bullmq`, `ioredis`, `redis`, `@aws-sdk`, `@opentelemetry`, `@casl` or
`@radix-ui` in any manifest); all eleven manifest descriptions are accurate; the three `REFERENCE_FEATURE` exemplars
exist; `DEPLOYMENT.md` "Backups", "Retention" and the export proxy section, `API.md` "The organisation export" and
`CLAUDE.md` section 17's backup, retention and export bullets all agree with the code (compose files, the
`organization:export` permission, `MAX_CONCURRENT_EXPORTS = 2`, the 10-minute ceiling, the 3-per-10-minutes throttle,
`Export data` in `org-destinations.tsx`). Register rows #507 to #517 and #492 were re-read against the lines they cite
and are accurate.

**Scope, stated honestly.** Steps 1 to 3, 5 (the documents the change touched) and 6 are complete. Step 4 is a sample
(the eleven newest rows and #100, #492, #474, #16), not all 214. Step 5a was not run. Step 7 was not run by this pass: it had no way to launch reviewers, so the diff of
`#985`/`#987`/`#991`/`#998`/`#1000` is left to the orchestrator.

---

## 2026-10-14 — The clear-out and the organisation export are approved, the clear-out first

**What was decided.** The product owner approved the specs and plans in `docs/specs/recycle-bin-clear-out/` (pre-1.0
requirement (c), `docs/RELEASE_1_0.md` row 7) and `docs/specs/organisation-export/` (requirement (b), row 6), each with
every default. For the clear-out: it is switched on by one line in the server's `.env` on a day the owner chooses, and
the shipped default stays off; a preview command lists what the first run would remove; delete confirmations say
that items are removed after 90 days on a server where the clear-out is on (plan M3); no organisation needs extra
notice. For the export: recycle-bin items, removed members and withdrawn invitations are included, each with its
deletion date; the audit log is included as the Audit log screen shows it, without IP addresses or browser details;
the entry point is an "Export data" rail link for Org Admins, with the Members page as the fallback. The clear-out is
built first.

**Why.** The clear-out is smaller, fixes a restore-versus-sweep race found while specifying it, and cannot be
switched on until the owner's backup check passes, so it is built while the owner sets up backups.

**Consequences.** The clear-out reaches every server switched off; nothing is permanently deleted until the owner
edits `.env`. The export format becomes a 1.0 promise once 1.0 is cut, so it ships before the cut.

---

## 2026-10-14 — Database backup is approved, with a copy before each update and the database port closed

**What was decided.** The product owner approved the spec and plan in `docs/specs/database-backup/` (pre-1.0
requirement (a), `docs/RELEASE_1_0.md` row 5), with these answers: the practice on the server is the safe `check`
only, and the full restore is proved by CI; copies go to a `./backups` folder on the same server; a copy is taken
**automatically just before an update changes the database**, and if that copy cannot be made the update is held
with the database untouched; and the release stack **stops publishing the database port**.

**Why.** Updates install themselves and change the database unattended, so the nightly copy alone could be a day
old when a bad release lands. The open database port was found while reading for backups and costs one deleted
line to close.

**Consequences.** Two items move into scope (spec §4.10 and §4.12; plan M1 and M2). A full disk can now stop an
update that changes the database, by design; the guide tells the owner how to free space or go back a version. A
database tool connected from another computer stops working. Setting a database password stays optional, because
on an existing installation it needs a command as well as an `.env` edit.

---

## 2026-10-13 — Pre-1.0 batch 2 is approved, and 1.0 requires backups, the organisation export and the clear-out

**What was decided.** The product owner chose four items for the next batch (#505 contrast themes, defining what 1.0
means, #500 with #504, #501 with #506) and approved the spec and plan in `docs/specs/pre-1-0-batch-2/` as written,
with these answers: the batch writes down what 1.0 means but does **not** cut 1.0; a tested database backup and
restore, a whole-organisation export, and the recycle bin's 90-day permanent clear-out are all **required** before
1.0, each specified on its own after this batch; the diagram keeps its own colours under a Windows contrast theme.

**Why.** The original brief promised all three for version 1, and no document said what 1.0 requires, so "before 1.0"
had no end.

**Consequences.** `docs/RELEASE_1_0.md` (Milestone 1) lists the three as required lines, not known limits, and
`PROJECT_BRIEF.md` keeps them. Three specs follow this batch. The two jobs parked earlier today stay parked and are
listed on the checklist without a position.

---

## 2026-10-13 — The two owner tasks from the hardening pass are parked, not dropped

**What was decided.** At the close of the pre-1.0 hardening pass the product owner parked the two tasks
it left for them, so they are kept rather than lost:

1. **Setting up the mail and uptime alerts** on the host, with `docs/guides/set-up-alerts.md`
   (about 15 minutes; the test step loses any real mail sent during it, so do it at a quiet time).
   Closing `docs/TECH_DEBT.md` #100 waits on an alert observed on the owner's phone.
2. **Running the device check sheet**, `docs/specs/pre-1-0-hardening/device-check-sheet.md`
   (about 1½–2 hours in two sittings: the Surface, then the PC). Its answers go into a
   `device-check-results.md` beside it, and each "wrong" becomes a row or a fix. Its contrast-theme
   steps are the confirmation `#505` waits on.

**Consequences.** Neither is work a session can do, and a session does not raise either again until the
owner brings it up. Both stay findable from `docs/HANDOFF.md` ("Parked by the owner"), from #100, and
from #505. #505 can still be fixed from the code before the sheet is run, since its defect is read from
the source; the sheet would then confirm the fix rather than the fault.

## 2026-10-12 — Real-time collaborative editing is not in 1.0

**What was decided.** Asked whether to specify real-time collaborative editing (several planners editing one
plan at once) as the headline feature for 1.0, the product owner answered "No, drop it". It had been parked on
2026-10-11 as the candidate 1.0 headline and listed as a Could-have and a future possibility in
`docs/PROJECT_BRIEF.md` §8 and §19; both entries now carry this decision.

**Consequences.** No spec is written and nothing is built. The single-editor model stands: one planner holds the
pen at a time, with peer hand-off (ADR-0028). A later session should not propose it again unless the owner raises
it. In the same answer the owner left the toolbar tweaks (#499) for later and took none of the older waiting items, so the next build is chosen from the hardening pass and the open rows.

## 2026-10-12 — The toolbar as a grid closes: boxes out, tracks in, one column withdrawn

**What was decided.** The `toolbar-grid` epic is closed and filed as ADR-0189, "A shape on the toolbar is a
control". The deck's group pills, row marks, Export/Share ring and dashed locked outline are gone; groups are split
by dividers; a choice of one (Colour, Diagram | Gantt) is a recessed track and Undo, Redo and Recent edits one joined
track; a glyph beside a word is a step quieter than the word. The shared lead column was **withdrawn by the owner
after M0** because it fit at 2160 px and wider only, and both of the owner's screens are 1912 wide, so M4 was never
built. The owner signed off on seeing the after photographs: "Signed off but minor tweaks required at some point".
The tweaks are unspecified and filed as `docs/TECH_DEBT.md` #499 to be asked about, not guessed.

**Why, and what it cost.** At 1912 on a mouse Earned value moved from the bar into the Analysis menu (the ladder
re-derivation spent its width on Baseline's word), and with a touch pointer and Link armed the DO row wraps to two
lines at 1280 and 1440 where it was one (`m-final-measurement.md` §0). Both were shown to the owner before sign-off.

## 2026-10-12 — Reconciliation pass: the reviewer agents had never heard of the last twelve ADRs

**What was decided.** The pass `check:reconcile-due` called due on a full (unshallowed) clone: twelve ADRs
since 2026-10-05 (ADR-0177 … ADR-0188), against a threshold of 8. Every other computed gate was green before
it started (`check:counts`, `check:claims` at 143 claims, `check:adr-coverage` 188 of 188, `check:debt-status`
167 detailed rows, `check:spec-status`, `check:flags`, `check:doc-links`, `check:e2e-roster`,
`check:web-bundle`), so every finding below is something those gates cannot read. Four read-only agents ran
the steps (two explorers, an api-reviewer, a component-reviewer) and **each finding was re-read at the cited
line before it was written down**.

**What it found wrong.**

1. **No file in `.claude/agents/` mentioned ADR-0179, 0181, 0185 or 0188** (`grep -c` per file: zero in all
   fifteen), so no reviewer knew the 1024 × 600 floor, the retired single pane, the toolbar's promotion rule
   or the divider's size box. Five lines were false, not just silent: `component-reviewer.md` told every
   component review that `tier` and `showLabel` "must stay two" (both deleted, ADR-0185 M7) and that deck
   groups are captioned (`Deck.tsx`: no caption since M6); `ui-architect.md` described a context drawer
   deleted on 2026-09-01 and a surviving `tier` field; `performance-reviewer.md` justified the canvas's
   IntersectionObserver by the retired below-`md` pane; `accessibility-reviewer.md` still asked for contrast
   "in BOTH light and dark". The fifth consecutive pass whose highest-yield step was the ungated one.
2. **`TOOLBAR_ROADMAP.md` still described the `Early | Visual` mode switch** ADR-0148 deleted, in a file
   edited the day before (#915) whose own callout records it being wrong twice. Two web docblocks
   (`plan-workspace-toolbar.tsx`) carried the same switch and a "two-row … Flag-off" toolbar.
3. **Amendments were recorded one way only.** Nine of the twelve ADRs amend an older one, and neither the
   older ADR's header nor its `CLAUDE.md` §16 line recorded 0180→0030/0092, 0186→0094, 0187→0031/0186,
   0188→0118/0173/0183, 0178→0143/0145, 0182→0143, 0184→0146 or 0185→0110, nor #456's amendment of ADR-0140
   (in its body only). `docs/adr/README.md` showed ADR-0177 as Proposed. `check:adr-coverage` checks that a
   line exists, not what it says. ADR-0030's own header still said the single pane "stays as a reflow
   fallback" two days after ADR-0181 removed it.
4. **The register:** **#474** read open over a built remedy (`useOverflowTabStop`, #915); **#492**'s "can
   deadlock a recalculation" holds for the hierarchy cascade only, because `remove`, `bulkDelete` and
   dissolve all take `acquirePlanWriteLock`, which the recalculation also holds, and the row omitted the
   restore writers of the same shape; **#16** still called `web-v0.90.1` "the current tag".

**Negative results.** The four accepted-but-unbuilt ADRs are still unbuilt (no `bullmq`, `ioredis`,
`@aws-sdk` or `@opentelemetry` in any manifest). #405, #449, #450 and #456 agree with their code, tests and
`docs/API.md`; #440's three writers are ordered; #493–#495 are real; #442, #470, #473 and #476 are built;
ADR-0187's and ADR-0188's code matches the ADRs; no single-pane branch survives in the web code. About ninety
implementation plans are still headed Draft. That is not a finding: ADR-0131 scoped the gate to specs after
measuring the plans (#274). No new code defect; #492's real half was already on the register.

**Consequences.** Four documentation pull requests, one logical change each: the ADR back-links with this
record; the agent files; the toolbar and divider documents; the register rows. No row filed. An amendment
back-link check (an ADR named under another's **Amends** appears in that ADR's header) is a candidate gate,
noted here and not built, because a shared gate needs its own spec (ADR-0105).

---

## 2026-10-11 — Placement batches and the recalculation lock activity rows in id order, not by taking the plan lock (#440)

**What was decided.** The lock-free multi-row writers (`updatePlacements`, `updateLanePositions`) and the
recalculation's `writeResults` first lock their rows with `SELECT … ORDER BY id FOR NO KEY UPDATE`
(spec [`specs/correctness-sweep/`](specs/correctness-sweep/spec.md), D2.1). A single `DELETE` of a WBS summary,
which sweeps activities and dependencies, takes the plan advisory lock as `bulkDelete` already does.
**Why not the plan lock for placements.** The recalculation holds it while the engine computes, so every drag
would queue behind that window. **Why not the row's remedy.** `ORDER BY` inside the `unnest` does not set
the lock order: the measured plan is a hash join. The hazard reproduced (3 `40P01` in 200 rounds; 0 after).
**Consequence.** A new raw `UPDATE activities` must call the seam or declare `lock-order: plan-lock` with a
reason; a structural spec refuses one that does neither. The ids are written `IN (SELECT … unnest(…))`, not
`= ANY(array)`, which was 8 times slower under contention for a cause not isolated
([`m2-measurement.md`](specs/correctness-sweep/m2-measurement.md)).

---

## 2026-10-11 — A shared calendar or resource stamps every plan that uses it (#449)

**What was decided.** A calendar working-time edit (shifts, working week, `hours_per_day`, any exception write)
and a resource calendar or capacity-ceiling edit mark the plans that use the edited object "edited since
calculated" (spec [`specs/correctness-sweep/`](specs/correctness-sweep/spec.md), D1.1 to D1.3).
**D1.1.** A ceiling edit stamps only plans that use the resource and have levelling on, because levelling is the
ceiling's only reader; a resource calendar edit stamps every plan that uses it. **D1.2.** An `hours_per_day`-only
edit stamps: the engine never reads it, but the recalculation write converts float and drift to days with it. A
false positive is honest, a miss is the defect. **D1.3.** A calendar's plan set is plans on it directly, plans with
an active activity on it, and plans with an active assignment of an active resource on it; cross-plan successors
are not fanned out, which matches every existing stamp. **Why.** The overview and the status bar said figures
were current after an edit that had moved them. **Consequence.** A calendar used widely locks that many plan rows
until commit, in id order; measured at 1,262 plans as about 30 to 60 ms
([`m1-measurement.md`](specs/correctness-sweep/m1-measurement.md)).

---

## 2026-10-08 — The layout is designed from 1024 × 600 up; the phone is not a design target

**What was decided.** The standing responsive rules stop saying "mobile-first" and say "designed from a laptop or
11-inch tablet up (1024 × 600), content still reflows below" (ADR-0179, spec
[`specs/minimum-viewport/`](specs/minimum-viewport/feature-spec.md)). Height floor 600; a "Continue anyway" way
through the below-1024 notice, remembered per device; the signed-in app only; upright tablets see the notice; 1024 kept.
**Why.** The same instruction was given three times and each time adopted inside one epic, so the next epic read the
rules and designed small-screen first again. **Consequence.** The reflow obligation (WCAG 1.4.10, 1.4.4) stays; the
phone-width designed-layout gates are retired in M2.

---

## 2026-10-06 — A staff probe may load member-surface code to measure delivery, never member data

**What was decided.** The staff console's plan-loading probe (`docs/TECH_DEBT.md` #433) loads the plan screen's
**code** inside the `/staff` document, through the same two loaders a bookmarked plan URL calls at boot
(`preloadPlanDeepLinkChunks` in `app/router.tsx`). It opens no plan, calls no member route and makes no `/api/`
request beyond what a plain reload of `/staff` makes; the journey records the request paths of a plain reload and
requires the press to land on the same set. ADR-0086 D1 is about the **principal**: a `StaffPrincipal` reaches no
customer data, and nothing here mints another or calls a member service.

**Why.** The question is whether the live server makes a reload pay round trips for hashed code, and the only
place that can be answered is a real browser behind every proxy. Code files are public static assets any visitor can
already fetch (they are served before sign-in), so loading them discloses nothing; loading a **plan** is what ADR-0086
D1 forbids, and the probe has no way to name one. An iframe of a plan URL was refused for the product's own reason
(`X-Frame-Options: DENY`) and because it would call member routes as the staff member.

**Consequences.** The probe imports `app/router` only through a dynamic import from a lazily loaded runner, so the staff chunk
does not carry it. If a reviewer judges "staff loads member code" to move a boundary, this becomes a short ADR and the
design does not change. **The first version of the classifier was wrong in the way verification exists to catch:** it
trusted an exposed `responseStatus`, and Chromium reports a revalidated file as `200` with `transferSize` ~300 and no body, so
every revalidated file read as downloaded (`docs/specs/staff-server-readings/m2-measurement.md`).

---

## 2026-10-05 — Debt-register completeness: the 17 lost numbers are recovered, not exempted

**What was decided.** `check:debt-status` gains A11 (`docs/TECH_DEBT.md` #453): every number from 1 to the
highest in use is a live row or a ledger line. The 17 numbers found missing below 62 (6, 19, 22, 24–27, 36,
38, 39, 41, 44, 47, 50, 52, 54, 61) were **recovered into the ledger from `git log -S` and this file**, not
frozen behind an exemption list (product owner, 2026-10-05, answering the spec's CQ-1). Git answered all 17,
so the exemption mechanism was not built. Numbers 19 and 61 had each been used twice and carry a footnoted
second line, as 83 does. The ledger parse is now the one contiguous table under `## Closed numbers`, which
moved `#343`, `#360` and `#362` out of `### 294.`'s table. **Known limit, pinned by a test:** deleting the
single highest row is not seen, because the ceiling is read from the file.

---

## 2026-10-05 — The first time-relative staff diagnostic: a fixed window is a property of the question

**What was decided.** The three `history-entries-*` diagnostics (`docs/specs/staff-server-readings/`, M1)
count against `now() - interval '28 days'`, the first registry entries to read the clock. The window is a
SQL literal exactly like the 512-byte threshold, never a parameter, so ADR-0140's "no caller input" clause
and gate S-3 hold unedited. Two further choices ride on it: history on a soft-deleted activity **is**
counted (`soft-delete: any-state`, because volume is the question), and nothing distinct about _people_ is
counted (no `count(DISTINCT actor_user_id)`).

**Why.** ADR-0174's volume estimate is owed a reading around 2026-11-01 and the product owner cannot run a
terminal. Before the feature has recorded for 28 days the window is not yet full, so H-1 states that when
`examined === affected`, keyed on the entry id.

**Consequences.** Two of the six statements read 524 and 538 ms at 1,000,000 history rows (over the 500 ms
bar) and ship anyway. **Two triggers, stated together:** the whole press crosses ADR-0140 D7's ~800 ms at
roughly 250,000–300,000 rows (which reopens the throttle decision), so the entries' re-arm observable is H-1
`examined` ≥ 250,000; the per-statement 500 ms bar is crossed near 950,000. See `m1-measurement.md`.

---

## 2026-10-05 — The ten Dependabot bumps are taken together, at the versions Dependabot proposed

**What was decided.** #807–#816 land as one change off `main`, the way #731 took the previous eight
(product-owner approval, 2026-10-05): `@nestjs/{common,core,platform-express,testing}` 11.2.7 (#807 and
#809 together, so Nest stays on one version), `globals` 17.13.0, `@swc/core` 1.16.13, `@types/node`
22.20.5, `vite` 8.3.2, `turbo` 2.11.6, `@tanstack/react-query` 5.104.0, `@tanstack/react-router`
1.170.41 (with `router-core` 1.171.34; `history` unchanged at 1.162.4), `nestjs-pino` 5.2.1,
`fast-xml-parser` 5.11.2, `vitest` 5.0.3, `lucide-react` 1.49.0 and `react-hook-form` 7.89.0. The ten
PRs are closed as superseded.

**Held to the proposed versions, not the newest in range.** A plain `pnpm install` resolved four of the
carets past what the PRs offered — `nestjs-pino` **5.3.1** (a minor nobody had reviewed),
`lucide-react` 1.52.0, `react-query`/`query-core` 5.104.1 and `turbo` 2.11.7 — and none of those
projects' release notes were readable from the container (GitHub access is scoped to this repository,
and their tarballs carry no changelog). The approval covered the ten bumps, so the lockfile was taken
to exactly those versions: install with the four pinned exactly, then restore the carets and install
again, which keeps the locked versions because they satisfy the ranges. The specifiers in
`package.json` are Dependabot's. The newer releases will arrive as ordinary Dependabot PRs.

**Claims re-read, not re-stamped.** All 57 claims on the eight pinned packages were checked by
comparing each cited block in the old tarball (`npm pack <pkg>@<old>`) with the installed new version:
every block is **byte-identical**. Only `react-hook-form`'s seven moved (its bundle grew ~90 lines
above them), and their line ranges are updated. Of the 26 cited files, 19 are byte-identical across the
bump; `lucide-react`'s differ only in the licence header and `.d.ts` doc order; `link.js` reworked
`selectLinkState` but its cited destructuring (lines 53–60) is unchanged and still threads
`ignoreBlocker` into navigation (line 166), so the unsaved-work-guard spec's sentence still holds. No
prose needed changing. `turbo` 2.11.6 still honours `agentGuidance: false` — no `AGENTS.md` was written
by the gate runs.

**No changeset**, as with #731: nothing a user sees changes, so no release is cut for it; the new
versions ship in the next release's images.

## 2026-10-05 — Reconciliation pass: three register rows lost by accident, and a session read that cost a CI run

**What was decided.** The pass `docs/HANDOFF.md` and `check:reconcile-due` both called due — twelve ADRs
since 2026-09-29 (ADR-0165 … ADR-0176). Every computed gate was green before it started (`check:counts`,
`check:claims` at 133 claims, `check:adr-coverage` 176 of 176, `check:debt-status` 166 detailed rows,
`check:spec-status`, `check:flags`, `check:doc-links`, `check:playbook` at 44 plans), so every finding
below is something those gates cannot read. Steps 1–7 were run by read-only agents and **each finding was
re-read at the cited line before it was written down**; the hand-off itself was verified against `git log`,
the tags and both manifests first (web 0.170.3, api 0.87.1; #827–#831 on `main`).

**What it found wrong.**

1. **Three open register rows were deleted by accident.** `98532284` (#729) removed **#336** (the
   documented `pg_trgm` escalation names an index the query cannot use), **#338** (two `<summary>`
   treatments) and **#340** (`ParseUuidPipe` hand-rolled for a stale reason) with no ledger line and no
   fix — its message closes #334, #412, #414, #415 and #418 only. All three still hold in the code
   (`uuid.ts:26` still throws its own message; `calendar.repository.ts` still emits `name ILIKE`). Restored
   verbatim with a note. Nothing gates this: `check:debt-status` reads the rows that exist and cannot see
   one that vanished. A ledger-completeness check ("every number below the highest is a row or a ledger
   line") would have caught it; filed as `#453` rather than built, because it is a shared gate.
2. **Six ledger lines said "this change"**, which stops pointing anywhere once merged — two of them
   quoting commit subjects that never landed (#423, #425). Each now names its PR and commit. **#447**
   led with `VersionLedger`, which ADR-0176 removed.
3. **#435 contradicted itself** ("429 … confirmed above" under a paragraph measuring zero 429s), and
   **#418** still read open with its remedy shipped; its own exit test (a clean `scale-2000` seed) had
   never been run. It was run here — clean, with 2,128 of 2,160 activities parented — and the row closed.
4. **Line citations had moved** in #429, #432, #437 and #438; #437 had also become the open half of a
   recorded decision (ADR-0173 D5) without saying so. **#405** still carried its two closed parts struck
   through, against the register's own rule. And `activity.repository.ts`'s `updatePlacements` docblock
   claimed the plan advisory lock, which its caller does not take — the comment was wrong, not #440.
5. **ADR status drift:** `docs/adr/README.md` listed ADR-0169 as Proposed (the ADR says Accepted), and
   ADR-0048 and ADR-0146 did not record that ADR-0176 and ADR-0165 amend them, in their own Status line
   or in `CLAUDE.md` §16 — the shape every other amended ADR follows.
6. **The agents, for the fourth pass running, were where the stale beliefs lived.**
   `performance-reviewer.md` told every review the entry graph was "roughly twice" 200 KB — false since
   ADR-0171 re-floored it to 180,121 bytes on 2026-10-02 — and knew nothing of the split it now polices.
   `backend-performance-reviewer.md` listed four advisory locks against five (ADR-0174's history lock).
   `database-architect.md` said "soft delete everywhere" (20 of 35 models carry `deletedAt`) and, like
   `security-reviewer.md`, did not know ADR-0172's gate or ADR-0174's history table; `test-engineer.md`
   did not know ADR-0175's fixture. `RECONCILE.md` §6 and `.claude/agents/README.md` miscounted the
   agents' own section headings, and §1 quoted 42/43 against today's 47/48.

**The carried-forward finding: `/me` and the base suite.** HANDOFF recorded the base suite's census at
67 → 69 `GET /me` per 60 s after #827, and a 429 on #831's CI. The CI annotations name it: ADR-0175's guard
reported `429 RATE_LIMITED on GET /api/v1/me` on `[chromium] tsld` and `[firefox] activities`. CI runs
the base suite on **three** browsers against one API, but the failing chromium test ran before any other
browser, and a local run of chromium twice back to back passed — so the bucket filled on chromium alone,
on hardware faster than this container. ADR-0175 D3 says to remove redundant reads before raising a
limit, and this one was redundant: `sessionQueryOptions` has `staleTime: 0`, so each of thirteen
`useSession()` call sites refetched `/me` on mount and on every window focus, and #827 made every plan
switch a remount. The shared options **must** keep `0` — sign-in, sign-up and a password change call
`fetchQuery(sessionQueryOptions)` to replace a cached `null`, and a non-zero value would bounce a fresh
sign-in back to the sign-in screen (verified red). So the fix is observer-level: `useSession()` treats
`/me` as fresh for 30 s, the app's default. The census fell **65 → 31** with all 23 tests green. Shipped as
its own `fix(web)` PR; recorded as `#455`. It also halves the per-office load behind one NAT address that
`#446` describes, without changing that row's subject.

**Step 7** reviewed #827 and #829's web halves (no specialist review had seen them): nothing blocking;
the follow-ups are `#454`.

**Negative results.** All eleven manifest descriptions hold; no absent library is named; the four
accepted-but-unbuilt ADRs (0009–0011, 0013) are still unbuilt; the three `REFERENCE_FEATURE` exemplars
exist; `docs/API.md` and `docs/DATABASE.md` document #829's field and #799's column; `VITE_UNDO_REDO`
survives only in history; and the four global-policy files added since the last pass have accurate
docblocks.

**The Dependabot batch (#807–#816) is put to the product owner**, not merged: five of the ten fail
`check:claims` because the bumped packages are pinned in `scripts/dependency-claims.json`, so they cannot
go green one at a time. The #731 approach (one combined PR, claims re-verified) is the recommendation.

---

## 2026-10-04 — "Edited since it was calculated" is a scheduling input changing, stamped by the writers

**What.** The overview's `editedSinceCalculated` compares `schedule_computed_at` with a new plan column,
`plans.schedule_inputs_changed_at`, in both of its sections. The activity, dependency, cross-plan, assignment and
plan services stamp it through one helper, `markScheduleInputsChanged`, only when a field the engine reads changed
value, plus on every create, delete and restore. A lane move, Arrange, the overlap resolve, a rename, a cost and a
steps edit do not stamp it. Calendar, shift and exception edits and resource limits are not stamped yet
(`docs/TECH_DEBT.md` #449; product owner, CQ-1 (a)). Spec: `docs/specs/edited-since-calculated/`.

**Why.** `updated_at` answers "was a row written", so a lane move after a recalculation made the overview say the
figures "may have moved" about figures that cannot have. The rule also missed deletions, because its laterals
filtered deleted rows.

**D-2: `clock_timestamp()`, not `now()`.** `now()` is the edit transaction's start, so an edit that began before a
recalculation and committed after it was stamped earlier than `schedule_computed_at` and was missed. The wall clock
in the edit's last statement fails toward a spurious flag instead. The database-architect's first design used `now()`.

**D-4: no ADR.** It narrows one read-model flag inside ADR-0098 and adds no pattern other modules must copy beyond a
helper whose obligation the compiler (`Record<keyof …Patch, …>` classification maps) and a structural spec enforce.

**Rejected.** Layout writes that skip `updated_at` (breaks the `@updatedAt` rule and hides lane moves from Recently
changed, fails open for the next layout field); a content digest compared at read time (a per-plan scan on every
overview load); a database trigger on input columns (DATABASE.md forbids triggers for application logic, and its
column lists would duplicate the engine select with no compile-time tie).

---

## 2026-10-01 — Levelling follows the links, and the product owner chose to make the worst case fast before shipping

**What.** The logic-aware levelling epic (`docs/specs/logic-aware-levelling/`, ADR-0168) shipped as M0 (measure
and pin), M1 (one levelled finish), M2 (Pass C and the apply rule), M2.5 (a speed-up) and M3 (copy, catalogue
and journey). Levelling still places each activity from its anchor, then a new pass moves followers by their
links. CQ-1 (a): a hand-placed follower moves too. CQ-2 (a): one count, no schema change. CQ-3 (a): no
back-fill of the gaps the pass leaves.

**Why.** Measured on the shipped engine before any change, the ghosts of followers could start before their
predecessors finished, one press of Apply left 236 of 236 clashes on the 2,000-activity plan at capacity 2,
and the strip's Levelled finish was early by two days on the M0 fixture and five working days on the seeded
`plan:capability-levelling`. Full re-levelling in link order was rejected (CQ-3) because it changes plans
where nothing is pushed, so no structural gate could prove what had not moved. M0 counted what that costs:
2 of 315 pushed participants leave a gap at the seeded capacity, 143 of 571 at capacity 2.

**Consequences.** Existing levelled plans show new ghosts and a later levelled finish at their first
recalculation after release. Pass C cost 1.2x to 1.4x on the scale plan but **1.97x on a plan with 1,910
activities on one resource**, over the epic's own 1.5x stop. The choice put to the product owner was to ship
with the finding recorded or to speed it up first, and the owner chose to speed it up (M2.5): 1.32x after,
with no output changed and three differentials against the frozen old code. A profile showed the cost was
mostly the calendar's `Date` round trip rather than the sort the review had suspected, which is why the
change touched `working-time-calendar.ts` and not only the profile. Two claims in the spec were corrected by
the measurement (C11 and C17) and two were added (C20, C21).

---

## 2026-09-30 — The placed-load epic was decided in four cuts, and metric 12 kept the network

**What.** #413 shipped as four commits (M0 reference results and red cases, M1 levelling, M2 the
histogram, M3 the ghost), with ADR-0166 written last, once the spec was Approved. Levelling takes a
required `anchor`; a recalculation passes `PLACED` and DCMA metric 12 passes `NETWORK`.

**Why.** The product owner chose "Follow placed bars" for the histogram, the strip and levelling
together. Metric 12 tests the logic, and a placement is stay-and-flag, so anchoring it on a placed
carrier could FAIL a sound network (spec C6, Q2 answered "no"). M0 also found that the spec's own
premise C5 was real (a successor of progressed work drawn late on an unplaced plan), so #421 was fixed
first rather than narrowing the parity claim.

**Consequences.** On a plan with hand-placed bars the what-if's levelled schedule and the
recalculation's can differ, and the metric's verdict is about the network. An "Apply levelled dates"
command remains a separate, unspecified feature (Q1 (c)). #422 records a Late-overlay carry-over
found on the way.

---

## 2026-09-30 — Body-parser failures are tagged by an error handler, and why the wrapper went

**What.** `tagBodyParserErrors` (`apps/api/src/common/http/body-parser-errors.ts`) is a
four-parameter Express error middleware mounted once after both JSON parsers, not a wrapper around
each parser's `next`. Express calls a four-parameter layer only while an error is being passed, so a
request whose body parses never runs this code.

**Why.** With the wrapper, PR #729's base Playwright suite failed on CI, mostly in Firefox: after
sign-up the onboarding heading never appeared, and `/` never redirected to sign-in. `main` passed
the same suite. It did not reproduce locally in Chromium (34/34, twice), and this container has no
Firefox. So it was bisected with temporary commits on the PR:

- main's `app-setup.ts` → green;
- the PR's `app-setup.ts` with only the removed `urlencoded` parser restored → still red;
- the error-handler version → green on all ten checks.

**What is not known.** How the wrapper broke the journey. Its success path passes `undefined`
straight to the original `next`, and reading it finds no fault. The fix was chosen because it does
not depend on that reading. The evidence is one CI run per step, which is enough to act on but not a
mechanism. If a later change puts code on the request path of every call, the lesson is the same:
prefer a shape that is not on the success path at all.

## 2026-09-29 — Correction: malformed JSON was never a 500

**What was decided.** The reconciliation pass entry below says `entity.parse.failed` "still reaches
the opaque-500 branch", and `#412` was filed on that. **It was half wrong.** Nest's router error layer
rewrites any `SyntaxError` into `new BadRequestException(err.message)` before a filter runs
(`@nestjs/platform-express` `adapters/express-adapter.js:447-448`, where NestJS 11 had it in `@nestjs/core`'s router). body-parser's JSON failure is a `SyntaxError`,
so malformed JSON was always a **400, but one echoing the parser's text**. The other cases the pass
named (charset, encoding, corrupt compression) really were 500s.

**How it was found, which is the point.** The claim was established by reading the filter, not by
sending a request. So was the first fix: it passed all 20 filter unit cases and still echoed the
text, because a unit spec that calls `filter.catch()` directly never runs Nest's router.
`body-limit.e2e-spec.ts` caught it on its first run. That is §19.8's e2e half doing exactly what it
says it is for, and ADR-0076 Class 3 in the pass that exists to find Class 3. The entry below is
left as written; `#412`'s closing note and `docs/API.md` now say what was true.

---

## 2026-09-29 — Reconciliation pass: the fix for one parser error left its siblings, and the one-line register dropped its qualifiers

**What was decided.** The pass `docs/HANDOFF.md` said was due — ten ADRs since 2026-09-23
(ADR-0155 … ADR-0164). `check:reconcile-due` could not count them here (this worktree is a shallow
clone, and the gate says so rather than guessing); the ADR files were counted directly. Every
computed gate was green before it started (`check:counts`, `check:claims` at 119 claims,
`check:adr-coverage` 164 of 164, `check:spec-status`, `check:flags`, `check:doc-links`,
`check:debt-status` 157 detailed rows), so every finding below is prose or a default those gates
cannot read. Steps 1–7 were run by five read-only agents and **every finding recorded here was
re-read at the cited line by the orchestrator** before it was written down.

**The pass's shape: a fix made narrowly correct, with its siblings left as they were.**

1. **`#407` taught the exception filter one body-parser error and left the others as 500s.**
   `isBodyTooLarge` (`all-exceptions.filter.ts:30-36`) matches `entity.too.large` only. The installed
   `body-parser@2.3.0` also throws `entity.parse.failed` (`lib/read.js:166`), `entity.verify.failed`,
   `charset.unsupported` and `parameters.too.many`, and all of them still reach the opaque-500 branch.
   So truncated JSON is logged as a server fault, the same shape `#407` was filed for. Filed as
   **`#412`**.
2. **The same file's comment promised 64 KB to anonymous callers, and the form parser takes 100.**
   `app-setup.ts:114` mounts `urlencoded({ extended: true })` with no limit. body-parser's default is
   `102400` (`lib/utils.js:61-63`), and no route reads a form body. `docs/API.md:148`'s "Everything
   else is 64 KB" is true of JSON only. Filed as **`#415`**.
3. **`#405` said the resource histogram "is not part of this row" and tracked it nowhere.**
   `loadResourceHistogramAssignments` (`schedule.repository.ts:660-691`) still selects only early
   dates. Every other reader moved to placed dates on 2026-09-29. Filed as **`#413`**, as a
   product-owner question, because the leveller shares the basis (`engine/level.ts:165`).
   `#405` itself had closed all three parts while its title and trigger still described them as
   open. It is retitled to what is actually left: the breaking field rename.

**The one-line §16 (#723) lost decision-bearing qualifiers.** The generator kept only the first word
of each ADR's status line. So ADR-0071 rendered as `(?)`, and six more lost an "amended by" or
"superseded" clause: ADR-0017, 0023, 0024, 0051, 0091 and 0092. The worst case is **ADR-0033**,
whose one-liner still advertised "Early/Visual authoring" nine days after ADR-0148 removed the
modes. Its own header did not say it was amended either, which is the ADR-0134 gap the 2026-09-23
pass found, one ADR along. All seven are restored from the files' status lines, and ADR-0033's
header now names ADR-0148.

**The gate-list table missed two gates again.** `docs/TESTING.md`'s "Before you push" table lacked
`check:format` (#719) and `check:web-bundle` (#705). It had been re-derived on 2026-09-13 for exactly
this reason (`#191`). `docs/PROCESS.md`'s completion criteria still gave the pre-§19.8
`pnpm lint && pnpm typecheck && pnpm test`, which is the wording that already cost a CI round. Both
are corrected. Deriving the table from `package.json` is recorded there as the fix nobody has built.

**Agents.** `security-reviewer.md` knew nothing of the body caps (#407) or ADR-0163's guest widening.
`api-reviewer.md`'s status-code list omitted 413. Both are updated, including the two "not yet true"
rows above, so the reviewers will catch them rather than assume them. Model pins match §19.14.

**Smaller.**

- `DESIGN_SYSTEM.md` and a `paint.ts` docblock described M5's fan-out and dashed lag-run in the
  present tense. Both were retired: ADR-0151 D4 retired fan-out, and no link is dashed.
- `ARCHITECTURE.md` §10 said "no user file uploads" beside an importer that takes multipart uploads.
  They are parsed in memory and discarded.
- `TESTING.md` quoted "thirty-three suites"; there are 46.
- Four `dependency-claims.json` registrations were orphaned by #721's deletion of the reset-timing
  row. They are removed (115 claims, then 118 once this pass registered its own three new citations). Every behaviour they backed is still covered by a live
  claim.
- `#336`'s line cite had moved and is now a symbol.
- `#411`, the ESLint cache row, gains the observed instance: 14 spurious errors replayed from a cache
  filled before `prisma generate`. It also gains the mechanism, read from `lint-result-cache.js:56`
  and `:182`.
- New row **`#414`**: `prepush.sh` writes every run's log to one fixed `/tmp` path, so concurrent
  builders read each other's failures.

**Negative results.**

- The three `REFERENCE_FEATURE.md` exemplars exist and are representative. Its illustrative tree
  names files `clients` does not have, but its own text already concedes this.
- No manifest names an absent library, and the twelve `description` fields are true.
- `ARCHITECTURE.md` §10's unbuilt ADRs are all still unbuilt, and ADR-0155–0164 are all built.
- #724's API.md text matches the code on the placed-date readers.
- ADR-0164's `--max-warnings=0` is in all nine lint scripts.
- The register sample (about 55 of 157 detailed rows, 26 checked against code) found every
  2026-09-28/29 closure true in code.

**Could not be verified here.**

- The rest of the register, by the sample's own count.
- Step 5a's first-commit dates, which need a full clone. Its candidates were chosen by reading.
- Whether Better Auth's node handler bounds its own request bodies. Nothing of ours caps `/api/auth/*`.
- #334 M2's effect. Its M0-harness re-measurement is still owed.

---

## 2026-09-29 — A per-instance external store is allowed to keep row state out of memoised columns

**What.** A hand-rolled external store read through `useSyncExternalStore` is permitted in the
frontend for one purpose: keeping **row-level volatile state** (a selection, an open menu) out of
memoised `DataTable` columns, so a change re-renders the one row it belongs to rather than every
row. It is created **per component instance** (`useState(createStore)`), **never a module
singleton** — two tables, or two tests, must not share state — and each leaf subscribes to a
boolean snapshot of its own row's slice. Precedent: `unsaved-work-provider.tsx`; first use
`features/activities/lib/activities-table-store.ts` (`docs/TECH_DEBT.md` #334, M2).

**Why.** `docs/FRONTEND_ARCHITECTURE.md` says "no store installed", which is still true (no library
is added). The alternatives fail here: `useState` read by closure in a cell makes `columns` change on
every tick, and a context re-renders every consumer on any change.

**Consequences.** A memoised `columns` array obliges every input a cell reads to be in the memo
deps or read through a subscribing leaf (`Column.cell` TSDoc). Anything wider than row-level
volatile state still belongs in TanStack Query, the router or local state (ADR-0004).

---

## 2026-09-29 — Model routing is pinned in config, and CLAUDE.md §16 is one line per ADR

**What.** Four changes, chosen by the product owner to cut AI usage without lowering the
standard: (1) `CLAUDE.md` §16 becomes one line per ADR, with the previous narratives archived
verbatim in [`ADR_REGISTER_HISTORY.md`](ADR_REGISTER_HISTORY.md); (2) a Sonnet **builder** agent
and a Haiku **explorer** agent join `.claude/agents/`, with the planners kept on Opus; (3) the
main session runs Sonnet for build-and-ship stretches and Opus for planning; (4) a fresh session
starts at each batch or epic boundary from [`HANDOFF.md`](HANDOFF.md). Recorded as `CLAUDE.md`
§19.14.

**Why.** Measured rather than assumed. `CLAUDE.md` was 603 KB (~150k tokens), and §16 was 534 KB
of it — and that file is loaded into every session and every agent run, ~300 agent runs in the
one session that found it. Every builder, however small its task, paid for the whole ADR
register before reading its brief. The session itself had reached ~640k tokens of context,
re-read on every turn. And the transcript showed builder runs split 20 on Opus (sent to
`general-purpose`, which inherits the session model) against 16 on Sonnet (passed explicitly) —
a policy that depended on remembering to pass a parameter.

**Consequences.** `CLAUDE.md` falls to ~103 KB. ADR-0147's gate is unchanged: it requires one
bolded entry per ADR and each line is one. ADR-0147 D7 (§16 is checked, not generated) still
holds — the one-liners were generated once and are hand-maintained from here. The archive is
not kept in step with new ADRs; each ADR file is the authoritative account. Rejected: moving §16
out of `CLAUDE.md` entirely (the gate would have to read a different file, a shared-gate change)
and lowering reviewer effort (the gate passes catch real blocking defects nearly every epic).

---

## 2026-09-23 — The seed catalogue gains a sixth tier: reference programmes

**What was decided.** A `reference` tier joins ADR-0066's five, holding whole programmes transcribed
from a published source. Its first plan is PMA's NetPoint power-plant example
(`apps/seed-cli/src/references/netpoint-power-plant.ts`), supplied by the product owner to answer
"does our app align with NetPoint?". `SeedActivity` gains an optional `laneIndex`, forwarded on
create only when stated, so every other tier still leaves the row to the server.

**Why a tier and not a capability family.** The capability tier caps a plan at fifteen activities so
a person can check it by hand (`capabilities/coverage.spec.ts`), and that cap is right. This plan has
58 and demonstrates no single feature; it is checked against its source picture. Exempting it from
the cap would have weakened the one rule that keeps that tier readable.

**What it found on first seeding.** The critical set matched the picture's red chain exactly and no
placement conflicted, so the model agrees. The **picture** did not: at the zoom NetPoint labels
everything, ours labels nothing (`docs/TECH_DEBT.md` #378), with three smaller differences
(#379–#381). The comparison exists to produce findings like these.

**Consequence.** `--tier all` includes reference plans only when no `--family` is given, because a
family filters capabilities and a reference plan belongs to none.

---

## 2026-09-23 — Reconciliation pass: the pitch moved, the modes went, and the docs kept both

**What was decided.** The pass `check:reconcile-due` asked for — nine ADRs since 2026-09-17
(ADR-0146 … ADR-0154), threshold eight. Every computed gate was green before it started
(`check:counts`, `check:claims` at 114 claims, `check:adr-coverage` 154 of 154 in §16,
`check:debt-status` 149 rows), so every finding below is prose those gates cannot read.

**The pass's shape: two decisions landed in code and not in the documents describing them.**

1. **The lane pitch is 60 and nothing but the constant said so.** NetPoint-layout M1 took the pitch
   ADR-0151 had left to the product owner (`render/geometry.ts:53`, `LANE_HEIGHT = 60`), and no ADR
   records M1 — ADR-0152–0154 cover M2–M5. ADR-0151's file and §16 entry still read "the pitch is 52",
   and **five** web comments still called the lane row **28 px** (`minimap.ts`,
   `minimap-axes.structural.test.ts`, `TsldCanvas.tsx`, `TsldPanel.editing.test.tsx`,
   `viewport.reveal.test.ts`) — two geometries stale. Comments corrected, an _Amended by_ line added
   to ADR-0151, and `arrange-lanes.ts`'s "13 of 27 … 420 px" now points at `#365`, which had
   questioned that figure without listing the docblock carrying it.
2. **ADR-0148 deleted the scheduling modes and the docs kept describing them as live.**
   `ux-reviewer.md` still instructed every UX review that "two planning modes exist" — so the agent
   would have flagged copy that correctly omits a choice the product no longer has.
   `COMPONENT_LIBRARY.md` presented `Early mode | Visual mode` as the live mode row; the §16 ADR-0134
   entry described its `SNET` branch as live (`cell-commit.ts` deleted it — ADR-0148 lists ADR-0134 in
   its _Amends_, and ADR-0134's own header did not know); and `BACKLOG.md` still withheld the Gantt
   start-edge resize for a mode-dependent meaning that stopped existing on 2026-09-21. Five toolbar
   docblocks pointed at a `mode-early` item that is gone.

**Older drift the same reading found.** The `CLAUDE.md` §1 banner and `README.md` called the Gantt
"read-only by design … editing deferred" **five weeks** after ADR-0095 made it a working surface —
`ROADMAP.md` had been corrected, the two front doors had not. Both quoted **37** seeded plans against
`pnpm check:playbook`'s **40**; the copies now point at the command rather than restating a number
they do not own (ADR-0076's standing instruction). `ARCHITECTURE.md` §10 and
`backend-performance-reviewer.md` named one or two background timers where there are three
(`hierarchy-expiry.service.ts`, ADR-0096), and the agent cited "ADR-0009 D2", which does not exist —
the triggers are ADR-0087 D2.

**The register.** `#75` — the row two epics' owed paint readings point at (`m6-gate-pass.md:42`
says in terms "the owed reading stays with #75") — did not mention either reading: FC-L5 and FC-N8
are untaken, and every fps figure in the row pre-dates ADR-0151's row and NetPoint's links. It now
says so at its head, and so do §17 and `performance-reviewer.md`, which were teaching "MET" about a
painter that no longer ships. `#75`'s 2026-08-03 "there is no §16 in ADR-0026" point now carries a
pointer to its own 2026-09-01 retraction, four hundred lines below it. `#371` recounted: **30**
scripts against the **23** at the commit that filed it — the next epic added seven the next day.
Rows `#342`, `#363`–`#367` and `#369`–`#374` spot-checked against the code and accurate.

**Negative results.** The three `REFERENCE_FEATURE.md` exemplars exist; no manifest names an absent
library, and no manifest installs `bullmq`/`ioredis`/`redis`/S3/OpenTelemetry/CASL; §16's entries
for ADR-0146–0154 match their files' status lines. Step 7 was **not** run: the NetPoint-layout epic
had four specialist reviews at its M6 gate pass today (`docs/specs/netpoint-layout/m6-gate-pass.md`)
and nothing else unreviewed has landed.

**Could not be verified here:** FC-L5/FC-N8 themselves (product-owner hardware), and whether
NetPoint-layout M1's other decisions — `Dates` on by default, the centre item — amend an ADR (the
`Dates` toggle is ADR-0054's). The spec's "amends ADR-0054 §5" is ADR-0154's, and is recorded in
that file's _Amends_ line; nothing records M1's, which is the same gap as the pitch, one decision
along, and is left for the owner of that epic rather than guessed at here.

---

## 2026-09-21 — The screenshot fixture could not exhibit the defect it was built to show

**What was decided.** `seedDense` (`apps/web/scripts/shoot.mjs`) ties each phase's **first** task back
to the previous phase, so the seven phases start at different dates.

**Why.** The entry below closes `docs/TECH_DEBT.md` #364 and records that nobody had photographed the
gaps. Photographing them produced two pixel-identical pictures, and the reason had nothing to do with
the fix. Every phase's task 0 had no predecessor, so all seven started on the data date, all seven
summaries rolled up to the same start, and `packLanes` sorts by `(startDay, endDay, id)` — so the long
summaries sorted **last among the day-0 starters** and were already placed above every task. Confirmed
in `psql` rather than inferred: both runs put the 8 summaries in lanes 7–14 and the tasks in 0–6,
byte-identical. The fixture had accidentally produced the fix's own answer.

**That is the finding, not the fixture bug.** #364's cost depends on **where** the band-only lanes
land, which is a property of the plan: on the imported Unit 300 programme they are scattered (highest
drawn bar in lane 26, 13 of 27 lanes band-only, 420 px); on a plan whose phases all start together
they are at the end and cost nothing. `cheap-levers.md` said that had to be measured rather than
assumed, and this is the same statement arriving from the other side.

**Consequences.** Staggered, the fixture exhibits it and the before/after is photographed: **drawn
extent 4 lanes → 2** (56 px), and the empty band-only row that sat _between_ two rows of work is gone,
along with the long vertical link that reached down past it. Measured in `psql` on both runs, not read
off the images. A real programme's phases stagger, so the fixture is also more representative than it
was — the concurrency the shot exists to show is preserved, because the cross-phase links still feed
each phase from the middle of the last.

**The general shape.** A fixture is an instrument, and an instrument that cannot exhibit the defect
reports a green picture indistinguishable from a fixed one. This one would have been read as "the fix
does nothing" — or, had the images been taken only after, as "the fix works". Neither would have been
supported by anything on screen.

---

## 2026-09-21 — Auto-arrange packs what the scene paints, and appends the band's summaries

**What was decided.** `computeArrangeChanges` stops packing every activity. The rule moves to a pure
`features/tsld/model/arrange-lanes.ts`, which packs `wbsBand.sceneActivities` into lanes `0..N-1`
and then packs the summaries the WBS band draws and appends them at `N`
(`docs/TECH_DEBT.md` #364, closed).

**Why.** The packer and the band disagreed about what the diagram contains, and neither file was
wrong on its own: `computeArrangeChanges` packed every dated activity, and `deriveWbsBandSource`
then removed from the scene exactly the summaries the band draws. So band on, the rows reserved for
those summaries painted nothing — and a lane's index fixes its y, so they are not spare capacity.
Measured on the 144-bar Unit 300 programme, **13 of 27 lanes held nothing but band-drawn
summaries**, scattered through the picture rather than stacked at the end, with the highest drawn
bar in lane 26. The drawn extent falls **27 → 12 lanes, 420 px** at `LANE_HEIGHT` 28
(scale-500 31 → 18, scale-2000 33 → 18).

**Why appended rather than dropped.** Dropping them is one lane cheaper still — 12 against 30 on
that fixture — and leaves each summary at whatever stale lane it had, so a planner who arranges with
the band **on** and then turns it **off** meets same-lane time overlap, the condition
`render/lane-overlap.ts` exists to detect (#24c). The choice was recorded as a genuine product
decision until the extent was measured, and **the measurement removed it**: `worldExtent` reports
the **max lane among the activities it is given** and `TsldPanel` gives it `wbsBand.sceneActivities`,
so appended rows are invisible band-on and both shapes give the same 12-lane extent. Appending costs
nothing where the planner is looking and removes the hazard outright.

**Consequences.** Band **off**, `deriveWbsBandSource` returns the input array by identity, so the
band set is empty and this is the pre-#364 call over the pre-#364 items — structurally the same
answer rather than a second implementation that happens to agree. The band-off packing is pinned by
its own case, which passes both before and after the change; the three cases that discriminate were
verified red against the single pack first. `@repo/layout` is **not** touched: the full band
assignment is read out of `packLanes` by handing it a sentinel current lane no pack can produce,
rather than exporting a second entry point for it.

**And the probe's model of the rule is now asserted against the rule.** `lane-travel-probe.ts`
computed lever 2b itself, written before the shipped module existed — so `cheap-levers.md`'s figures
could have described a packing nothing ships. It now calls `computeLaneArrangement` on every fixture
carrying a band and **throws** on any disagreement, verified by mutating the shipped `base` and
watching it name the activity and both lanes. That is ADR-0124's finding — a measurement taken with
a copy of an instrument measures the copy — applied before it could bite.

**Still owed.** Nobody has photographed the gaps, and #363 (Auto-arrange has no end-to-end coverage
at all) is unchanged by this.

---

## 2026-09-20 — `git add -A` is unsafe while an agent is writing

**What was decided.** A commit made while a background agent holds files open stages **named
paths**, never `-A`. The agent's output is committed deliberately, in its own commit, with a
message describing it.

**Why.** Commit `68bbb82c` is titled _"cost the placement diagnostics, and correct what the gate
cost"_ and its message is entirely about `EXPLAIN ANALYZE` timings and a wrong prediction about a
security gate. It also carries, silently, the largest design change in the one-planning-surface
epic: a new foundation milestone, a withdrawn parity claim, a rebuilt overlay model and a new
falsification condition. The `feature-analyst` had written them between the moment I checked
`git status` and the moment I ran `git add -A`.

The second half is worse than the first. The **next** commit, `c17d9113`, states in its message
that _"the spec and the falsification conditions are still being revised; this commit carries the
plan alone"_. The first clause was false when it was written — both had landed one commit earlier
— and the second was true, which is exactly what made the first plausible. So the history now says
a design revision happened in a performance commit, and says it did not happen in the commit that
claims to be waiting for it.

**Consequences.** The record is corrected here rather than by rewriting: the commits are pushed, the
branch is shared with an open pull request, and a force-push to tidy a message would cost more than
the inaccuracy does. `git log` for these two commits is therefore wrong about its own contents, and
this entry is the pointer. Nothing in the tree is wrong — the revision is complete and correct, and
`c17d9113` really did carry the plan.

**The general shape.** `git status` is a measurement, and a measurement taken before another writer
finishes is stale by the time it is acted on — the same class as `docs/TECH_DEBT.md` #119a's
sweep-measures-the-tree-it-runs-against finding, one tool along. `-A` then widens a stale reading
into a silent one, because it stages what it finds rather than what was seen. Staging named paths
makes the gap visible: files the agent wrote simply are not in the commit, and turn up dirty
afterwards, which is a question rather than a wrong sentence.

---

## 2026-09-19 — Look in the log you already collected

**What was decided.** A journey that fails once inside `scripts/e2e-sweep.sh` is diagnosed from the
**per-suite log the sweep already wrote** (`.e2e-logs/`, and the `/tmp/sweep-<suite>.log` the run
names on its way out) before any hypothesis is formed. `docs/TECH_DEBT.md` #347's two halves were
both fixed this way, and neither needed the reproduction I thought it needed.

**Why.** That row recorded the `narrow-shell` failure as unreproduced and named the TSLD legend as a
"plausible" second `Data date`, adding that the screenshot had been cleaned. The screenshot had; the
**log had not**, and Playwright prints every element a strict-mode violation matched. Opening it took
one command and disproved the hypothesis twice over: the legend cannot render on that surface at all
(`chromeless` is unconditional since ADR-0088 D3 retired both workspace flags), and the real second
element is ADR-0106's axis-marker pill in the ruler band — a decision taken _after_ the assertion was
written, which is why the assertion aged into ambiguity rather than being wrong when it shipped.

**The shape it turned out to be.** Not accumulated state and not flakiness: a **race**. Both elements
match `getByText('Data date', { exact: true })` once the canvas has painted, so the assertion was
green only when it beat the paint — which it did three times standing alone and lost once on a loaded
machine running 46 suites. Inserting a 2.5 s settle reproduces it on every run. That is the useful
discriminator: _an intermittent failure that a delay makes deterministic is a race, and a delay is
cheaper to try than a reproduction you have to wait for._

**The sibling half is the opposite and worth the contrast.** `staff` fails **deterministically on a
clean database** and passed only because the local machine had written sittings earlier — so the two
symptoms looked identical in the sweep and had nothing in common. One was cured by making the
assertion's precondition its own, the other by naming the element instead of matching its text.

**The transferable rule.** ADR-0058 says verify the claim; ADR-0081 extends it to a plan's tasks and
ADR-0142 D4 to a plan's remedies. This adds the cheapest case: **before recording something as
unreproduced, check what the failing run already wrote down.** A row that says "not reproduced" when
the evidence is on disk is worse than one that says nothing, because it tells the next reader the
expensive path is the only path.

---

## 2026-09-19 — A gate measures what it is given

**What was decided.** The page-composition journey's fixture seeds a **second** invitation carrying
a 58-character address and `ORG_ADMIN`, the longest of the four `ROLE_LABELS`; and the Members
`Email` column is declared `width: 'auto'` with its measurement in its docblock.
`docs/TECH_DEBT.md` #344's FC-4 is recorded **FAILED** rather than amended.

**Why.** The M5 UX review asked whether any of the seven candidates measured at M2 had been tried
against a longer real address or a longer role. None had. Every reading behind FC-4 came from one
shape — `invited-<13 digits>@example.com` and `Planner` — so the gate had never been asked the
question the product is asked on its first real day. Widening the fixture falsified the condition on
the first run.

**The number is small and decides everything.** `fit` shrink-wraps a column to its widest cell, so
`Org Admin` takes Role from **65px to 82px**, Email falls **280px → 263px**, and 263px is below the
width a **33-character** address needs. Both rows then wrap at 1280 — including the short one M3
judged clean. So M3's PASS was not a wrong measurement; it was a correct measurement of a fixture
that could not exhibit the case.

**Why `auto` is not an excuse here.** ADR-0146 D3 reserves `auto` for a column somebody decided may
wrap, with the reason written down. An email address is unbounded by the data model: no width can
promise it one line, and the only alternative — truncation — hides the reader's own data. The
sweep now prints it as a _tolerated_ wrap rather than passing silently, so the declaration is
visible in every run. Two other remedies were costed and declined: moving the table to the grid's
wide span at 1280 re-opens the whole Members composition for one column at one width and **would
not remove the declaration** (a long enough address wraps in the wide track too), and un-declaring
`Role` lets a four-value vocabulary wrap, which is what `fit` exists to prevent.

**The transferable rule.** ADR-0058 says verify the claim; ADR-0081 extends it to a plan's tasks and
ADR-0142 D4 to a plan's remedies. This adds the input: **a falsification condition is only as strong
as the fixture it was judged against, so a condition about content wants the worst content the
product can hold, chosen before the condition is judged rather than after it passes.** The failure
mode is silent and flattering — the gate is green, the measurement is honest, and the population it
measured was the easy one.

**What else the sitting settled.** FC-5 clause 1 PASS (0 of 11 screens narrower at 1280/1646/1920,
every `mainWidth` byte-identical to `m0/drift-*.json`) and FC-6 PASS (320px reflow, in the same
journey run). FC-5's cited baseline `m3/drift-1646.json` **does not exist and never did** — written
when the plan expected M3 to take a drift reading, which it did not, and unnoticed because nobody
reads a baseline citation until they try to judge against it. Corrected in place.
`docs/specs/table-wrap-coverage/m5/verdict.md` carries every figure and the three instruments of my
own that were wrong first.

---

## 2026-09-19 — A gate's roster is the thing to check, not its condition

**What was decided.** `docs/TECH_DEBT.md` #344's wrap gate judges a wrapped cell by **the column's
own `width` declaration** and never by whether its table has spare width; its screen list is
declared once in `apps/web/e2e-page-composition/screen-roster.ts` and read by all four sweeps; and
`width: 'auto'` becomes observable in the DOM (`data-col-width`) so the rule is a fact rather than a
convention. The superseded three-screen assertion is deleted rather than kept beside it.

**Why.** The register row's first reading blamed the gate's **condition** — it concluded Members
escaped because its table has no slack. That was wrong, and reading the gate's source rather than
its name is what corrected it: the gate swept `calendars`, `resources` and `clients`, and **never
visited the screen**. Three of ten.

**FC-2 was stated three ways and only one of them was in the body.** The test's title said
`no table cell wraps while its table has room`; its failure message printed
`${path} has a cell wrapping inside a table with room`; the canonical condition in
`page-composition/feature-spec.md:375` has **no slack clause at all**; and the body asserted no
wrap, on three screens, checking slack nowhere. A sentence in a title and a sentence in an error
string, neither implemented, and one of them is what a reader takes away from a red run.

**A slack rule would have been a gate incapable of failing**, which is the measurement that settled
it: **zero of the nine wraps in the measured estate sit in a table with positive slack**
(`m0/README.md` §2). It would have excused this epic's defect and the audit log's deliberate one
alike.

**Three consequences worth keeping.**

_The M8 verdict that missed it was evidenced by a reading taken two milestones earlier._ ADR-0146's
FC-2 is recorded PASS in `m8-verdict.md:16` against `m2-measurement.md`, and the estate M8 left is
not the estate M2 measured. A condition judged once and quoted afterwards is a claim like any other
(ADR-0058) — and this is the first recorded instance of that shape inside a falsification table.

_`width: 'auto'` is now load-bearing._ It still compiles to no CSS, and deleting it from a column
that needs it turns a gate red — verified against `AuditEventList`, the one place in the product
that deliberately wraps. A line whose whole documented property was "this changes nothing" now
changes something, and `data-table.tsx` says so where somebody tidying it will read it.

_Arming the gate found a defect in the gate._ `getComputedStyle(el).font` serialises to the **empty
string** in Chromium whenever a longhand it cannot express is non-initial — Tailwind's `text-sm`
sets `line-height`, so it is empty for every cell here. The journey's clone measured at the document
default 16px against the product's 14px: every string ~14 % too wide, and a `text-xs` sub-line at
16px rather than 12px ~33 % too wide. `measure-column-fit.mjs` never had it, because it copies the
longhands. Two implementations of one rule (ADR-0065), and **arming the limb is what made them
answer the same question**. The duplication is `docs/TECH_DEBT.md` #345.

**Two of my own mistakes are recorded because the corrections are the useful part.**

The first response to that finding was to change the **product** — stacking the folded facts rather
than letting them reflow — on the theory that making the two detectors agree was a layout problem.
It reproduced unchanged, and that failure is what sent the diagnosis one level down. Reverted: the
layout it would have changed is the one M2's measurement had already chosen.

And renaming the table's caption to fix a real duplicate-accessible-name defect broke four locators
in `e2e-overview/members.spec.ts`, a suite this work never touched. `scripts/e2e-sweep.sh` exists
for exactly this and its own docblock records three prior instances; I ran the suite CI would have
named and not the sweep, which is what that docblock says never works. Found by a specialist review.
**Three of the four would have failed loudly; the fourth would have passed vacuously**, because
`toBeHidden()` on a name that no longer exists matches nothing — the more dangerous half, and the
reason that file now names its positive control.

## 2026-09-17 — Reconciliation pass: the register's one `unverified` row is now measured

**What was decided.** A second pass, one day after the 2026-09-16 one and at the product owner's
request. `check:reconcile-due` was **not** firing (0 ADRs since, threshold 8) and nothing had landed
on `main`, so this is recorded for what it was: not a fresh full sweep but the completion of the one
step the previous pass did by sample. That pass said so in its own record — step 4 verified the rows
this week's ADRs could have moved, not all 125 — and this is the rest of that.

**The substantive output is one row, and it is the one the register itself said to check first.**
`#324` was the only `unverified` row in the register, filed that way deliberately: the mechanism
(`forced-colors: active` suppresses `box-shadow`, not `outline`) was documented behaviour, and the
claim nobody had tested was whether **this product** loses its focus ring there. Nothing in this
repository has ever run under forced colours — no `@media (forced-colors: active)` block, no
`forced-color-adjust`, and `forcedColors` set in none of the 43 Playwright configs.

Measured in Chromium against the production build, focusing by keyboard so `:focus-visible` applies:
under `forced-colors: active` the control computes `box-shadow: none` and `outline: none/0px`, and a
screenshot of its box is **byte-identical before and after `Tab`**. Without forced colours the
`0 0 0 2px` ring is present and the pixels differ. So the product does lose its only focus indicator
— WCAG 2.2 §2.4.7, level A. The row moves `unverified` → `open` with the run attached, and **no
remedy is designed**, because the fix touches a shared primitive across 61 occurrences in 49 files
and the row's own instruction was one run before any remedy.

The probe is **not committed**. A Playwright config is an ADR-0105 trigger, and building a gate
before the decision it would guard is the wrong order.

**Everything else checked came back correct, which is most of this record.** The three
readings-dependent deferred rows were re-examined against their own triggers and none has fired:
`#283` wants a _further_ probe disagreement and none has been taken since 2026-09-10; `#261` wants a
§9 proposal or a display materially larger than 1920×1080; `#282` wants somebody to want a graded
verdict at Fit. `#257` had already been narrowed correctly on 2026-09-10 — ADR-0128 shipped a staff
`@Post`, so its old "no write anywhere" sentence is stale while its actual subject (D6's unbuilt
"send a test message" route) survives. `#299` was re-run rather than read: `pnpm prepush` prints no
`format` line, so `format:check` is still absent from the local gate. Every computed gate is green
and unchanged, which is expected rather than reassuring — the tree has not moved since the previous
pass, so they were re-derived over identical inputs.

**Consequence.** The register now holds **no `unverified` rows**: 125 rows, 90 open, 30 deferred,
5 standing. That is a state worth noting precisely because ADR-0120 introduced `unverified` as an
honest admission rather than a parking space, and a register that accumulates them stops meaning
anything.

## 2026-09-16 — Reconciliation pass: an ADR missing from the register, and a CI shape five days stale

**What was decided.** The pass was run at the ADR-0145 epic boundary, on the product owner's
instruction to ship the epic first and then reconcile. `check:reconcile-due` had been warning at
**8 ADRs since 2026-09-11 against a threshold of exactly 8** (0138–0145) — the second consecutive
pass triggered at its own threshold rather than by a person noticing.

**What it found.** Five corrections, and for the third consecutive pass the highest-yield step was
the one with no gate behind it.

- **ADR-0144 was absent from `CLAUDE.md` §16** while being Accepted, filed, listed in
  `docs/adr/README.md` and cited by number — the **eighth** instance of the class `#291` tracks and
  the third found by a person doing the comparison by hand. Written and `#291` updated. That row's
  own prediction ("it will not stay clean") has now held three times out of three.
- **`.claude/agents/devops-reviewer.md` described the pre-ADR-0138 CI.** It said "one `e2e` job …
  42 Playwright suites **sequentially** … about 46 minutes", five days after the job was split into
  `e2e-api` plus four parallel `e2e-web` shards at 12.2–12.3 min. The dangerous half is not the
  timing: a new flag-on journey now needs a **shard condition** as well as a step, and
  `check:e2e-roster` fails without one — so the agent that reviews workflow changes would not have
  said so. Rewritten from `ci.yml` and ADR-0138's measured figures, with the suite count deleted
  rather than restated (`check:counts` owns it).
- **Two stale invariants in `.claude/agents/accessibility-reviewer.md`.** It asked for contrast to
  be checked "across light/dark", more than a month after ADR-0097 left `THEME_SELECTORS` a
  one-element list — an instruction that sends a reviewer looking for a block that does not exist —
  and named three surface scopes where `token-contrast.test.ts` has **seven**, the two most often
  forgotten (`canvas`, `print`) being the two that are not DOM. Its `aria-disabled` rule was also
  correct-but-incomplete in exactly the way that produced ADR-0145's largest gate-pass finding, so
  it now names both halves: the `aria-disabled:opacity-60` that `Button`'s CVA does **not** supply,
  and that `pointer-events-none` belongs on a transient state and makes a **resting** one
  pointer-unreachable. The same "both themes" claim was live in `DESIGN_SYSTEM.md`'s colour rules
  and is corrected there too.
- **`ci.yml` claimed four themes and a picker.** The step name read "all four themes" and its
  comment "once per picker option — light, dark, corporate". The **suite** had been rescoped
  correctly by ADR-0097 and says so in its own docblock; only the description beside it had not,
  which is the copy a reader of that file meets. Renamed and rewritten from the suite's own words.
- **`#292`'s heading was the stale part of a careful row.** Its body says its numbers are "kept as
  taken" and explains its units; its **heading** asserted "The web entry chunk **is** 372 kB gzip"
  in the present tense. Measured today: 386,324 gzip bytes, with the entry graph at 426,581 against
  404,744 on 2026-09-11. The heading now states the problem, which does not go stale. Its substance
  was re-checked and holds exactly — still two `lazy()` boundaries, still no `manualChunks`.

**A sixth was found by reading a day-one file (step 5a) and is filed rather than fixed.**
`common/validation/uuid.ts` justified hand-rolling a UUID matcher on the grounds that
`ParseUUIDPipe` rejects v7. Against the installed `@nestjs/common@11.2.3` that is false twice over:
its options type is `'3' | '4' | '5' | '7'`, and `isUUID`'s default `'all'` pattern is the same
canonical shape our regex matches. The docblock is corrected and the citation registered in
`scripts/dependency-claims.json`; the **code** is not touched, because what still differs is the
rejection message that the API e2e specs assert on — `#340`. Reading a comment is free; swapping a
pipe on the strength of one is the failure step 2 exists to catch, inverted.

**Negative results, which are part of the record.** Steps 1, 2 (manifests), 3 and 6 (exemplars)
found nothing: the gated counts agree, both app READMEs have deleted their count copies and defer
to the gate, all eleven `package.json` descriptions are accurate, and every library the docs have
historically over-claimed (Radix, CASL, OpenTelemetry, BullMQ, Redis, S3, `lib/telemetry.ts`) is
still absent. `RECONCILE.md`'s banner and its Passes table agreed on 2026-09-11 — checked, because
this file records having drifted about its own drift control before. Step 7 found no unreviewed
diff and none was manufactured: ADR-0145's gate pass had just run six specialists over the only
candidate.

**Consequences, and the uncomfortable one.** **Two of this pass's own instruments were wrong before
any document was.** An ad-hoc row counter reported the register at **121 rows** where
`check:debt-status` says **124** — it could not match the suffixed rows `118a`, `118b`, `119a` — and
that undercount had already been reported to the product owner before the gate contradicted it. Then
a hand-written sweep claimed **144 ADRs missing from `docs/adr/README.md`**, because that index links
by filename rather than naming `ADR-00nn`; `check:adr-coverage` is green and the index is fine. Both
are the same error in the same session: writing a private counter instead of asking the gate that
owns the number, which is precisely what `RECONCILE.md` §1 records its own hand-written `ls`
commands doing, three times. The rule already exists and was not followed by the person applying it.

## 2026-09-16 — A health section orders by health, and a borrowed order is not a neutral one

**What was decided.** `planStanding` promotes rows carrying any engine flag to the front, then keeps
the `recentlyChanged` order behind them, stable within each group. It overturns a written argument
in `overview.service.ts` that the section should borrow "Recently changed"'s order outright.

**Why the old argument does not survive.** It read: _"the reader has just read that order, the two
sections are about the same plans, and a second ordering rule would be a second opinion about which
work matters most."_ The first clause is true and the third is the error — it treats a borrowed rule
as a neutral one. Recency is **intrinsic** to "Recently changed", which answers _what happened and
who_; it is **inherited** by "Where the work stands", which answers _is the programme healthy_. So
the only section on the landing reporting programme health had no say in what its reader saw first.
That is not a second opinion being avoided; it is the section never having had a first one.

**What was measured, before and after, in one sitting on one fixture.** Q7 ("is anything flagged in
the schedule?") sat at **y = 1398** at 1646 and **1378** at 1920, against a 1,000 px fold — the
fixture's one plan with a broken constraint was sixth, under five healthy ones. After: **831** and
**811**. FC-1 goes **6 of 7 → 7 of 7 at both widths**, which is the condition met for the first time
since it was written. Section geometry, page height (1,451 px), FC-4's four widths and FC-5's single
request are **identical** either side — the change costs no layout at all
(`docs/specs/organisation-landing-portfolio/m7-flagged-first.md`).

**The rank is a boolean, deliberately.** Not a count and not a severity: a plan with four visual
conflicts is not more urgent than one with a broken constraint, the flag kinds are not comparable,
and ranking them would be exactly the invented opinion the old argument was right to warn about.
Both mutations — no promotion, and promotion by flag count — were verified red against the tests
before the green was trusted.

**What it costs, recorded rather than buried.** Since the two-column landing (2026-09-16) these two
sections sit side by side rather than stacked, so their orders now disagree where a reader can see
both at once. Accepted: the lists answer different questions, and matching orders bought agreement
by making one of them answer neither.

**A correction this turned up.** `m6-two-column.md` said Q7 was below the fold "because that section
is ordered by movement magnitude and a flagged plan can sit anywhere in it". It is ordered by
**recency** and always has been — `orderedStanding` maps over `recentlyChanged`, which is
`ORDER BY changed_at DESC`. A decision-bearing claim asserted from memory rather than read
(ADR-0076 Class 3), and it mattered: it named the wrong rule as the one that would have to change,
in the sentence explaining why the question was deferred. Corrected in place.

---

## 2026-09-14 — §19.9 stops naming a number, because the number made a wrong shortcut look right

**What was decided.** The check-roster paragraph in §19.9 no longer states how many checks a pull
request should carry. It states the rule instead: **the roster is a property of the pull request,
not of the repository**, so read the list and require every survivor of the dedupe to be
`completed`/`success`, whatever the length.

**Why, and it is not simply that the number went stale.** §19.9 said "the list is ten entries" and,
in the `cancelled` paragraph, "`total_count` reads **11** where the repository has ten checks" —
which teaches arithmetic as a duplicate detector. #595 falsified that on 2026-09-14: `total_count`
was **11 with eleven distinct names and nothing stale**, because editing `.github/dependabot.yml`
adds a validation check served by Dependabot's own API. A reader applying the sentence would have
gone hunting for a stale run that did not exist — and the counting habit is precisely what the
dedupe rule replaces, in the one section that is this repository's **only** merge gate (§8: `main`
carries no branch protection).

**What was established rather than assumed.** Ten checks are declared by workflows here — `ci.yml`
has four jobs, `e2e-web` fanning out to four shards (seven checks), plus `pr-title.yml` and
CodeQL's two entries. The eleventh is declared in no workflow at all; its `details_url` is
`dependabot-api.githubapp.com`, and it appears only when that file is touched.

**Why no gate, against ADR-0058's usual preference.** The fixed ten _could_ be derived from
`.github/workflows/`. Doing so would keep a number accurate while leaving the advice wrong, since
the failure here was a reader counting to ten and legitimately finding eleven. The number was never
the thing worth protecting, so prose is the right instrument and the paragraph now says so.

**Consequences.** Other occurrences of "ten checks" were checked and deliberately left: most are a
different ten (`pnpm prepush`'s gate count, itself now 22), and the rest are dated measurements in
historical `docs/specs/` plans and a `docs/TECH_DEBT.md` row, which are records of what was true
when written and are not rewritten.

---

## 2026-09-14 — The deployed count is not a zero, and #86 is rewritten to what is left

**What was decided.** `docs/TECH_DEBT.md` #86's last owed item, M0-T3 — a count of affected rows
against the **deployed** database — was taken through the ADR-0140 staff diagnostics panel and
recorded in both measurement records. The row is then **rewritten down to what is left** (M0-T4's
unmeasured timing limb) and renamed, per this register's own rule for a partly-done row. Its number
is **kept rather than ledgered**, because several ADRs cite `#86` and a live row resolves better
than a ledger line.

**The reading**, taken by the product owner against API 0.64.0 at `2026-09-14T06:39:30.570Z`:
`day-factor-divergence` examined 2 / affected 2; `inherited-day-factor` examined 164 / affected 19;
one plan and one organisation each; 8 ms and 3 ms.

**Why it matters more than a bookkeeping close.** M0-T3 was written expecting a zero — the task says
so in as many words, that a zero "is the strongest possible argument for CQ-1 and must not be left
unstated". It is not a zero. Twenty-one activities on the one live installation held stored
day-denominated figures derived on a day length that disagreed with the schedule they were measured
against, so the product owner's "the correct number wins" decision was taken on real rows rather
than on a fixture. **The panel's first press justified the panel.**

**Three things the reading does NOT establish, recorded because each reads stronger than it is.**
2 of 2 is not a rate — on a population of two, "both of them" is the honest phrasing. The 8 ms and
3 ms are not the query-cost limb: those triggers were derived against a 102,000-activity synthetic
and this host holds 164, so they are untested rather than cleared. And there is one installation,
so nothing here generalises.

**The consequence that is actionable.** `resolveDayFactors` runs inside the recalculate transaction
(`schedule.service.ts:461-465` → `writeResults`), so a deployed fix corrects a row only when its
plan is next recalculated. The 21 counted rows still hold their old figures until then. On a
single-tenant installation "who to tell" is the person reading the panel, and what to tell them is
which plan to recalculate — which is a sharper reading of the panel's own `retrospective` copy than
the copy itself gives.

**What #86 keeps.** M0-T4's ≤ 5 ms p95 limb is **deferred, not closed**, with the deployed count as
the reason (a driven population of two, and the no-driver path skipped by construction) and a
written trigger to reopen. "Very hard to see it mattering" is not a measurement, and this register
exists because that sentence has been wrong before.

## 2026-09-11 — Reconciliation pass: the agents were briefed on a product two versions back

Run because `check:reconcile-due` fired at **exactly** its threshold — eight ADRs (0129–0136) since
the 2026-09-08 pass, against a threshold of eight. Eight is deliberately a number the gate reaches
often (ADR-0120 derived it from p75 = 7.50, firing on 3 of 11 historical intervals), and that is
affordable only because it **warns** rather than blocks.

**Every finding this pass was in `.claude/agents/`, and that is the headline.** Steps 1–5 came back
essentially clean — the count gates hold, `check:debt-status` covers the register mechanically since
ADR-0120, the 2026-09-03 verification sweep did the row-by-row, and three spot-checks of register
rows returned **correct** documents I nearly "fixed". Step 6, the one step with no gate behind it at
all, returned seven files. The runbook predicted this in as many words — _"an agent asserting a stale
invariant is worse than one asserting none"_ — and it is the second consecutive pass whose entire
yield is that step.

**`performance-reviewer.md` held three wrong beliefs about the surface it exists to police**, and two
of them contradicted each other **inside the same file, six lines apart**. It quoted the 2026-08-03
readings as current and called the Fit judder "the open question"; six lines later it said the
ADR-0026 hardware envelope _"has never been measured on real hardware"_. Both cannot be true, and the
second is simply false — three reading sets now exist (2026-08-03 §9b, 2026-09-08 §9c, and **five
sittings on 2026-09-10**, `docs/TECH_DEBT.md` #75 item 6), which together withdraw "missed at Fit at
2,000" and put the gate at **MET**: 60.0 fps at Week at both 500 and 2,000, 32.2 fps at Fit
fullscreen against a 30 fps floor. What is genuinely unmeasured is the **iPad-class half**, which is
a much narrower claim than the one the file was making. It also cited **`TECH_DEBT #59` twice as a
live row** — a number folded into #75 months ago, explicitly so that closing one could not leave the
other stale, which is the failure the folding was meant to prevent arriving by citation instead.

**And it carried the only surviving copy of a figure this repository had already discredited.** Its
checklist said _"Respect budgets (~200KB initial, ~150KB/route gzipped)"_. The delivery-gates spec
(C3, 2026-09-11) rejected that number in writing — _"a number nobody has ever measured"_ — and
derived the real floor from a build: the entry graph is **404,744 bytes gzip**, roughly **twice** the
quoted budget. The epic corrected `docs/FRONTEND_QUALITY.md`, shipped `check:bundle-size` to gate it,
and never looked at the agent quoting the same figure. An agent briefed that way would report the
shipped application as more than double budget on every review it ever ran.

**`feature-analyst.md` was instructing every new spec to add a feature flag.** Its bullet read _"A
user-visible surface lands behind a `VITE_*` flag, default-off, with parity suites"_ — and **ADR-0088
D1 retired that reasoning** on 2026-08-10: Vite inlines `import.meta.env.VITE_*` at build time,
`docker-publish.yml` passes none, so every published image carries every flag at its default and an
operator has never been able to switch one off. Eight consecutive epics have shipped **no flag** and
said so citing that ADR. This is the most consequential of the seven, because it is upstream of every
other document: it shapes the spec, which shapes the plan, which shapes the code.

The same premise survived in two more files as the phrase **"flag-off parity suites are the rollback
contract"** (`component-reviewer.md`, `test-engineer.md`). There is no operator rollback for such a
suite to be the contract _for_, and ADR-0088 measured what one has actually caught here: **once**,
ever (ADR-0070's `+1d` rounding), against seventeen flags with no off-branch test at all. The rule
that survives is narrower and still load-bearing — convert or retire the harness **in the same
commit**, never strand it — so the bullets now say that instead.

Three stale counts, each pointing at a computed gate rather than being re-typed with today's number:
`test-engineer.md` **"15 Playwright configs"** (wrong by nearly 3×), `database-architect.md` **"27
real models"** (31), `feature-analyst.md` **"73 ADRs"** (136). ADR-0076 made these a gate precisely
because a fresh number rots the same way the stale one did; the fix is a pointer at
`pnpm check:counts`, not a better number. And `security-reviewer.md` knew nothing of
`pnpm check:licenses`, shipped the same week — including its sharpest rule, that a package under this
repository's own `@repo/` scope appearing in the resolved tree is a **finding, not a skip**.

**Two findings outside the agents.** `docs/TESTING.md`'s "Before you push" — the canonical pre-push
runbook, which CLAUDE.md §19.8 points at **by name** — does not mention `pnpm format:check` anywhere,
and no local gate runs it (`prepush.sh` derives its roster from the `check:*` scripts; the
lint-staged hook only touches **staged** files). It failed CI twice in one session on 2026-09-11, the
second time **one commit after the register row recording the gap was filed** (#299). The row existed
and the runbook it was about had never been told. And `CLAUDE.md`'s **ADR-0134 entry still said "the
ADR is filed, M3 is building"** for work that had shipped in the same pull request —
`cell-commit.ts:204-209` writes both branches the ADR specifies. The changeset beside it had the
sequence right; the register entry did not.

**The negative result is worth recording too.** Step 7 asks for specialist agents over a _real,
unreviewed_ diff, and there is none: #508 had its four-specialist gate pass, and everything since is
documentation. Manufacturing a review of already-reviewed code would have produced a line in this
table and no information. The RECONCILE banner and its newest table row already agreed and the table
was already sorted newest-first, so the note I was carrying to "fix the unsorted table" was itself
stale — the fourth correct document this pass nearly corrected.

## 2026-09-08 — Reconciliation pass: an agent was told the audit log does not exist

Run because `check:reconcile-due` fired (eight ADRs since the 2026-08-30 pass, against a threshold of
eight). The runbook's own step 6 says _"an agent asserting a stale invariant is worse than one
asserting none"_, and this pass is the argument for that sentence.

**`security-reviewer.md` carried, as a standing instruction, "there is no append-only audit log yet
(#14)".** ADR-0072 shipped one on 2026-08-03 — `audit_events`, append-only **in the database** via
`BEFORE UPDATE OR DELETE` / `BEFORE TRUNCATE` triggers declared `ENABLE ALWAYS` — and ADR-0073 widened
it to seven families under a route census. This is not stale prose in a document nobody reads: it is a
belief held by the agent this repository points at every endpoint, auth and data-access change, and it
sits in the bullet headed _"Known and accepted, so don't re-report as new"_. An agent holding it would
never check that a new privileged route reaches the log — which is the census's entire subject, and
the thing ADR-0086 D5 inverts the usual rule for on the staff console.

Two more defects in the same section, found by re-deriving rather than reading: the **`@Public()` list
was missing three routes**, including the CSP report sink — the product's only unauthenticated
**write** — and it knew nothing of **`StaffPrincipal`**, whose "staff reaching customer data is a
compile error" property is exactly the structural argument the neighbouring `GuestPrincipal` bullet
already makes. All three corrected.

**The same wrong belief was in a second file.** `docs/BACKLOG.md` still listed "Append-only audit log
(TECH_DEBT #14)" under **Platform foundations not yet built**, justified by "row attribution and
structured logs are not an audit trail" — which is the argument that was _accepted and acted on_,
still being offered as a reason to start. `#14`'s own ledger row has said "(a) and (a2) are **closed**
by ADR-0072" throughout. **It is the second time that section has listed a shipped capability as
unbuilt** — mail transport was the first, on 2026-08-05 — in the one file that decides what gets built
next, so the correction is written up beside its predecessor rather than quietly deleted.

**Retention drifted by exactly one table, and the shape of the miss is the interesting part.**
ADR-0128 added `perf_probe_results` to `RETENTION_TABLES`, and `ARCHITECTURE.md`, `BACKEND_ARCHITECTURE.md`
and `CLAUDE.md` §17 all still described a two-table sweep — `CLAUDE.md`'s framed as _"enforced on two
tables and not on the third"_, which with three enforced is not merely stale but confusing. That epic
had **already found and fixed this identical omission one layer down**: its `retention.configured` boot
line named two tables when there were three, and its test used `objectContaining`, which cannot catch an
omission. The code was fixed with a derived assertion; the prose saying the same wrong thing was not
swept. `DEPLOYMENT.md` and `.env.example` **were** updated at the time, so this was a partial sweep
rather than none — which is harder to notice than a clean miss.

**`#247` re-verified and deliberately not fixed.** `A8` — the assertion refusing a row that is both
`unverified` and carries a `Verified:` date — still cannot fire: measured, `Verified` appears **8
times and 0 times at column 0**, which is all `fieldValue` can see, and the contradiction it exists to
catch is live in `#117` right now. The fix is small and obvious. It is **not** taken here because
`check-debt-status.mjs` is a shared gate, which is an ADR-0105 trigger making the full spec mandatory
— the same rule that kept `#260`'s judge fix out of yesterday's commit.

**Step 7 earned its place again.** A component review of the day's genuinely unreviewed diff passed
with nothing blocking, and found that `test-helpers.tsx`'s toolbar fixture still defaults
`compareOverlay: false` — diverging from production hours after ADR-0127 D8b flipped it, under a
docblock quoting "the neutral starting point", which is the phrase that flip retired one file over.
Annotated rather than changed: it pairs with `hasRevisionPair: false`, so both values render
identically and altering it would be churn.

**Also:** an orphaned entry in `scripts/dependency-claims.json` that the gate itself flagged (its cited
row had been resolved); and this runbook's own claim that every `.claude/agents/` file carries a
**SchedulePoint invariants** section, which greps to five false misses — those five head the same
content **SchedulePoint context**.

**Scope, stated rather than implied.** Steps 1–3 and 5–8 were completed. **Step 4 was a sample**: five
of the register's forty-two `unverified` rows were re-checked against the code (`#75`, `#193`, `#247`,
`#156`, `#253`) and all five were accurate — `#156` and `#253` correctly closed in the ledger, `#193`'s
docblock half resolved and its export half still live, `#247` exactly right. The other thirty-seven
were not re-verified this pass and remain `unverified`, which is what that status means.

## 2026-09-05 — A build contract is transitive, and its exclusion had a shelf life

`check:build-contract` (ADR-0019) checked one level and `dependencies` only, with `devDependencies`
excluded in writing and `@repo/seed` named as the one package built for a build-time reason that the
gate _"stays quiet about"_. That was correct reasoning when it was written: `@repo/seed` had no
`@repo/*` dependency of its own, so there was nothing beyond it to reach.

Moving the fixture tier into `@repo/seed` gave it one — `@repo/engine-conformance` — and **the web
image stopped building**. Nothing reported it. The gate could not, being two exclusions away from the
edge; `pnpm prepush` could not, because a local checkout already had the missing `dist/`, which is
precisely what the web Dockerfile's own comment says it will hide. It surfaced in CI, in an unrelated
pull request, minutes into a clean image build, naming a module that exists.

**The decision** is that the required set becomes a **closure** rather than a list, seeded from two
places and computed as two obligations, because they are two different obligations:

- a **Dockerfile** owes the closure over its app's runtime `dependencies` **and** whatever it has
  already chosen to build — putting a package in the chain is a declared intent to compile it, and
  compiling it needs everything it imports;
- the **CI e2e step** owes only the closure over the apps' runtime dependencies, because it runs the
  app from source and builds no image.

The first draft conflated them and demanded `@repo/seed` of a step that neither builds an image nor
imports it — a gate failing for a reason that is not a defect, which is how gates get deleted rather
than fixed (ADR-0058).

**No ADR**: ADR-0019's decision is unchanged and this widens the gate that enforces it. What is worth
carrying is the shape rather than the fix. Every previous instance of this class in the register is a
**document** describing the code wrongly. This is a **gate** whose written exclusion was accurate on
the day it was written and silently stopped being so — and a deferral whose premise has lapsed reads
exactly like one whose premise still holds (ADR-0114). The exclusion did not need re-reading because
the gate looked correct; it needed re-reading because something it named had changed underneath it,
which nothing was watching for.

Verified red four ways before being accepted, each restored to green: the real defect, the
pre-existing CI half, a **brand-new** transitive edge synthesised for the purpose — the last being
the only one that proves the closure rather than the single fix — and the COPY defect below.

**It took two commits, and the second is the one worth reading.** The first widened only the _build_
obligation, on a comment asserting that a package reached through the closure _"is already COPYd by
whichever manifest names it"_. That is false — being named in another package's manifest does not put
your manifest in the image — and it was written into the gate **in the same sitting as the commit
about not asserting things without checking them**. CI found it one layer deeper: the chain now
reached `@repo/engine-conformance` and _its_ build died on missing types, beside the only honest
clue, `WARN Local package.json exists, but node_modules missing`. COPY and build take the same set.

**And one check, run before it changed anything, stopped the gate being rewritten around a worse
rule.** `pnpm --filter '<app>...' list --depth -1` looks like the authoritative answer to "which
manifests does this image need". It is not: for `@repo/api...` it names seven packages while
`apps/api/Dockerfile` COPYs four and builds correctly. pnpm tolerates an absent workspace manifest —
it simply does not link that package — so what an image needs is not what pnpm _could_ link but what
that image actually **compiles**. The API image is the control that settles it, and it was only
consulted because the web result looked too neat to accept on its own.

---

## 2026-09-01 — Verifying the register, and what a register is wrong about

Forty-two rows sat `unverified` — ADR-0120's honest default for rows nobody had read — and two rows
had already been found wrong about themselves in the preceding day's work. So the whole set was
checked against the code by six parallel agents, each told the repository's own rule: _verify the
claim; do not trust the document._ No ADR: this records a measurement and its corrections, and the
one thing it points at that needs building is a shared gate, which needs its own spec (ADR-0105).

**The headline is that a register is wrong in more ways than "the defect was fixed".** Four distinct
failure modes turned up, and only the first is the one anybody expects:

1. **Already fixed and never closed.** `#132` was fixed on 2026-09-01 in a commit whose own message
   names `#132`, and the row survived the diff untouched while its neighbours were ledgered. `#165c`
   the same, one level down — the row is legitimately still open, so the closed ITEM inside it is
   harder to see than a closed row would be. `#64` is the sharpest: ADR-0083's own step 8 says
   _"delete #64 and #66"_, and **#66 was closed while #64 was not** — a half-executed instruction,
   which leaves the register asserting a defect the ADR beside it records fixing.
2. **Premise lapsed.** `#149`'s nested-landmark item describes an `<aside>` that no longer exists
   anywhere in the app; its `ResizeObserver` item describes one `Toolbar` no longer has; its
   `MenuItem.itemId` item argues against "a wider API for one caller" when there is now **no**
   caller. `#155`'s remedy names a deleted suite and a deleted constant.
3. **Citations that rot in place.** `#142` points at `app-header.tsx:86` for a link that file no
   longer contains; `#76` cites `render-model.ts:784` in a file that is now 128 lines; `#86` cites
   an ADR section that does not exist; `#99` labels a dependency version two bumps stale.
4. **Numbers that were never right.** `#215`'s "eight consumers" was an undercount when filed;
   `#184`'s thirteen spreads are fourteen; `#71`'s "clears 4.5:1 in all three themes" was wrong on
   both halves — there is one theme, and the pairing measured 3.01:1 and was a live 1.4.3 failure.

**Two findings outrank the corrections.**

`#117` **carried no `**Status:**` line at all, and the gate reported "71 rows, 71 with a status, 0
without".** The cause is in the shared parser: `sections(md, level)` ends a section at the next
heading of the **same level only**, so that `###` row's body ran 1,115 lines to the next `###` and
picked up its neighbour's status on the way. **A9 — the control assertion written to answer "did we
read less than we think?" — cannot see it**, because it compares heading _counts_ (71 = 71) and the
defect is in _body boundaries_. That is ADR-0120 D5's own class, inside the gate ADR-0120 built to
close it, and it is the second time that gate has been wrong about its own reach. Filed as **#231**;
the immediate hole is closed by writing the status line the gate could not demand.

And **the correction in ADR-0026 §9b was itself wrong.** It declared "ADR-0026 §16" a phantom. It is
not: §9 reads "on the **§16** target hardware envelope", and its neighbouring sentences use the same
unqualified style for cross-document references ("the mitigation **PROJECT_BRIEF §17** mandates").
`PROJECT_BRIEF.md` §16 Deployment carries the Supported-browsers bullet — desktop plus iPad-class
tablets — which is exactly the envelope §9 names. So the drift was never an invented number: it was
a reference to **another document's** section re-attached to this one, and then to a ≤ 4 ms budget
neither document states. **A citation that resolves at its origin and stops resolving the moment it
is copied** is a subtler failure than a phantom and a commoner one. The worst consequence was live
and outward-facing: `.claude/agents/performance-reviewer.md` taught the false budget to a reviewer
agent as fact.

**What the sweep cost and what it bought.** Six agents, ~1.6 M tokens, about twenty minutes of wall
clock. It closed two rows, rewrote two down to what actually remains, corrected wrong claims in
fourteen, filed one new defect, and normalised 41 drifted headings. It also **changed what got
built**: three fixes that looked cheap were disproved before being started — `#229`'s two "XS each"
halves are both refactors and one has a proposed mechanism that is simply wrong, and `#227`'s gate
half is a shared-gate change. Not verifying would have shipped all three.

**The transferable rule is narrow and worth stating.** `docs/RECONCILE.md` already says _verify the
claim_. What this pass adds is **who to trust least**: a row's own account of its own discharge. Five
of the six failure instances above are a row describing where its remedy went — into a milestone, an
ADR step, a later epic — and being wrong about it. Nobody re-reads a row after fixing what it
describes, so that sentence is the one nothing in the process ever checks.

---

## 2026-09-01 — The context drawer is deleted, and ADR-0097 D2 is closed as not wanted

`docs/TECH_DEBT.md` #156. No ADR: nothing is designed here. ADR-0101 already decided that an editor
is a dialog and not a drawer; this is that decision followed to the end of the mechanism it left
behind, on the product owner's call between the two exits #156 itself named.

**What went.** `components/layout/drawer/` entirely — `drawer-subject.tsx` (the registration
context, its `show`/`focusRailButton` controls and `ContextDrawerEmpty`), `context-drawer.tsx`,
`use-context-drawer-prefs.ts` and their suites — plus `drawer-entry-point.test.tsx`, the `drawer`
member of `CHROME_SLOT_NAMES` with its slot in `ChromeSlotHost` and `test-chrome-host.tsx`, the
shell's trailing grid column, its `onShellKeyDown` Escape rung and the `shellWidth` ResizeObserver
that existed only to clamp the drawer's width. The shell grid is two columns; the band's §4a
zero-width argument is unchanged, because an `auto` column with no child was already zero wide —
which is precisely how it sat unused without anyone noticing.

**The row's own premise had gone stale, and the correction made the work larger.** #156 said "the
drawer itself is very much alive: it holds the Project Explorer". ADR-0109 D2 docked the Explorer
into its own leading-edge column on 2026-08-25, so by the time the row was acted on the drawer held
nothing at all — making `ContextDrawer`, its persisted preference and the chrome slot dead too,
none of which the row or the question put to the product owner described. Cause 3 from the
2026-08-30 entry above, four days later, in the row that entry's own sweep left standing: a
milestone that moves something does not go back and edit the rows that describe where it used to
be. Taking the smaller scope would have left new dead code in the commit that deleted dead code.

**Three tests were deleted rather than kept green.** They asserted that Escape wrote no collapse to
`schedulepoint-context-drawer` — a key nothing writes now, so they would have passed against
anything. One case is **kept and retargeted**: the shell root must still not swallow Escape or fold
the Explorer, whose fold state is a persisted preference of its own. That is a live risk with no
mechanism behind it, which is exactly when an assertion beats a paragraph.

**Every citation of a deleted file was repaired, not left dangling** — `panel-surface.structural.test.ts`'s
pinned positive list (which would have thrown, and was the first thing the deletion had to answer
to), four docblocks that cited `context-drawer.tsx` or `drawer-subject.tsx` as a precedent, and two
that pointed a reader at `drawer-entry-point.test.tsx`. Historical specs and ADRs are left alone:
they record what was true when they were written. `docs/FRONTEND_ARCHITECTURE.md` **states the
absence** rather than dropping the sentence — a reader who remembers the drawer needs to be told it
is gone, not left to infer it from silence.

---

## 2026-08-30 — A register row is a claim frozen at the moment it was written

`docs/TECH_DEBT.md` #219. No ADR: this records a finding and a method, and the one thing it points
at that would need building is a shared gate, which needs its own spec (ADR-0105).

**The trigger was recommending work that was already done.** Asked what was worth doing for polish
and correctness, three candidates were drawn from the register and put to the product owner. One of
them — `#109`, `bulkDelete` under the plan-wide lock — had been fixed three weeks earlier. It was
recommended without opening the code, in the same message that warned the reader the register
drifts. ADR-0076 Class 3, against this repository's own register.

**So the sweep was a measurement, not a tidy-up.** Seven rows were checked against the code by hand:
six were fixed and never closed, one was reported fixed by an automated pass and is half fixed.
Three distinct causes, none of them forgetfulness — the fix landed inside an epic named for
something else (`#109`); the subject was deleted rather than fixed (`#134`, `#147`, both describing
a width ladder ADR-0109 D1 removed); or the premise lapsed under a later decision (`#146`, which
exists because Graphite M3 moved a control ADR-0109 D2 moved back).

**Cause 3 has no available cue, and that is the transferable part.** Nobody was wrong at any point
in `#146`'s life. A milestone that fixes something does not go back and edit the rows that
complained about it, so a row goes stale silently and by default. `docs/RECONCILE.md`'s rule —
verify the claim, do not trust the document — has been applied to prose and to specs' problem
statements; this is the same rule for the register, which is the artefact that decides what gets
picked up next.

**The residue is stated as a known-unknown rather than classified.** Only 35 of ~105 rows make a
status claim a parser can find. Three classifiers were written and returned three different
answers — and the second matched the word "closed" inside `#169`'s own sentence explaining that a
neighbouring row would _read as_ closed when half closed. Scanning prose for a verdict is the
fourth instance of that mistake here, made while auditing the register for exactly this class of
error. So ~70 rows are recorded as unverified rather than having an agent classify them and the
answers written in as fact.

**One calibration worth keeping.** An automated sweep reported `#169` FIXED and it is half fixed:
the empty strip is gone because ADR-0109 D2 put a fold control in that row, and the duplicated gate
the row also names is untouched, verbatim, at two lines of one file. Six sibling closures in the
same batch verified and held. **A report about the register is a document like any other** — the
cheap step is opening the file the row cites, and it is what produced all seven results.

**Also found: a grep for known-deleted names cannot find a citation of a name nobody remembers
deleting.** `#193`'s 2026-08-25 pass searched for `ToolbarOverflow`, `toolbar-ladder.ts` and
`computeLadder` and corrected four docblocks. Two more citations of the same class were sitting
beside them — `companionsOf` (justifying a live invariant in two places, in `defineToolbar` and in
its own test) and `isWidthConstrained` (cited with a `Toolbar.tsx:81-84` that resolves to neither
that symbol nor anything like it). Both went with the ladder. The instrument that would find them is
the opposite direction — resolve every backticked identifier in a comment against the tree — which
is `#177`/`#183`'s shape turned on this repository's own symbols instead of a dependency's.

---

## 2026-08-30 — Paper follows the reader, and the document owns the identity

`docs/TECH_DEBT.md` #217. No ADR: this settles two questions about an existing deliverable and adds
no surface.

**A printed programme prints the columns the reader chose.** The print surface mapped over all of
`GANTT_COLUMNS` while the screen hides Predecessors by default, so paper ignored the choice. That
was invisible while the column printed an em dash on every row; the moment it carried real names it
would have grown every existing plan's document a wide column overnight — the change that column's
own docblock says nobody asked for. This is ADR-0103/#167's rule ("the export is MY picture, not a
fixed one") applied one artefact along, and the alternative — a fixed column set — is a document
that disagrees with the screen it was printed from.

**Sort order is deliberately NOT included in that.** The surface takes the default WBS order
whatever the grid is sorted by, and its docblock gives the reason: a programme two people print
from the same plan should be the same document. Columns are "which facts do you want on the page";
sort is reproducibility. Following the screen on one and not the other is a distinction worth
stating, because "make paper match the screen" would have taken both.

**The document owns the plan's identity; the picture owns the picture.** The printed diagram named
the plan twice, six lines apart, in two date formats — the DOM heading and the band painted into
the embedded PNG. `PrintSurface.tsx`'s docblock shows the duplication was deliberate when it
shipped, and it survived because nothing photographed that document until 2026-08-29. The heading
wins because it is real, selectable text that a browser's print outline can see; the band keeps the
legend, which means nothing outside the picture, and the "scaled to fit" note, which is a fact
about that raster alone. `renderExportImage`'s new `bandContent` is defaulted, so the standalone
PNG and PDF — which leave the product and must name themselves — are unchanged.

**Two new inputs are required rather than optional, and that is the finding.** `barDateSource`'s
docblock in the same file records this exact failure once already: props threaded onto the surface
while the input type stayed silent, so the only production caller could not pass them. The
Predecessors defect is that shape a second time. Optional is what both have in common, so
`dependencies` and `hiddenColumns` are required — the ADR-0070 `hoursPerDay` pattern, adopted for
the same reason. It cost ~15 test call sites, which now each state what the reader chose.

## 2026-08-29 — Carrying the typeface to the layers that opt out of the cascade

`docs/specs/typeface-outward-artefacts/`. No ADR: this applies an existing decision (IBM Plex Sans,
chosen 2026-08-24) to layers it never reached, and the gate is ADR-0058's standing instruction
rather than a new position.

**The mechanism, and why not the obvious alternatives.**

- **Print: one declaration on `.tsld-print-container`, not `body` inheritance and not per-sheet.**
  The finding worth keeping is the one a future reader would otherwise re-derive: `body`'s own
  `font-family: var(--font-sans)` resolves **on body**, so a later `[data-surface="print"]` rebind
  of that token — the obvious way to give paper its own face — is **silently ignored**. That is
  ADR-0102's alias trap in a new costume, and it is why the family is declared at the element
  `print-document.ts` already stamps the scope on. The two feature stylesheets that used to name
  `'Inter'` are deleted rather than corrected; a DOM surface should declare nothing.
- **Canvas: one `FONT_STACK` string, not a token read at paint time.** `measure.ts` keys its width
  memo by text alone and says so — sound only while the font is constant. A per-paint token read
  would make that unsound silently. It lives in `geometry.ts` because
  `geometry-is-a-leaf.structural.test.ts` pins that file's imports with an exact `toEqual`.

**A deviation from the plan, taken on the product owner's instruction.** The plan's T7 said the
authoring document should name **no face inline** — a document that does not restate a value cannot
disagree with it. Asked directly, the product owner chose "fix it **and** gate it". So
`DESIGN_SYSTEM.md` names the face and `typeface-reach.structural.test.ts` parses its claim and
asserts it against `--font-sans`. Both designs are drift-proof; this one keeps the document useful
to read at the cost of a gate, and the gate is what makes the naming safe. Recorded because the
shipped shape differs from the approved plan and the reason is not in the plan.

**The favicon is a named exception**, also the product owner's call: one glyph at 16 px in browser
chrome, and the one outward artefact a gate scoped to `apps/web/src` structurally cannot reach
(`docs/TECH_DEBT.md` #216).

**And the harness that photographs paper was not photographing paper.** `shoot.mjs` revealed the
print container with `display: block` in page script and never emulated print media, so `@media
print` never applied — it had been showing the SCREEN's treatment of a print document, and would
have shown the RIGHT face throughout the whole time this defect existed. Fixed, and the shot list
gained the two print documents it had never had: the printed diagram and the printed programme, the
two artefacts a planner actually hands over. Both reported a content defect in their first picture
(`docs/TECH_DEBT.md` #217). The emulation reset is unconditional at the top of the shot loop rather
than paired with each reveal, because `emulateMedia` is a **context** setting that survives
navigation and this harness shares one page across the list — so the one-line fix leaked paper media
into four later shots before the two new ones made it visible.

---

## 2026-08-29 — Fix-slice M-E/M-F: the small decisions the ADR does not carry

Three calls from the fix-slice epic (`docs/specs/fix-slice-2026-08/`) worth a line each; the
epic's primitive decision is ADR-0117 and the CAL-05 campaign is
`specs/fix-slice-2026-08/m-e0-measurement.md`.

**No changeset for the fixture amendment, on a structural ground.** `@repo/engine-conformance`
sits in `.changeset/config.json`'s `ignore` list, so a changeset for it is not merely unneeded
but impossible — and nothing releasable changes in M-E (the fixture is test infrastructure; the
engine, the API and every image are untouched). Recorded because the plan said "changeset patch
@repo/engine-conformance (confirm which packages version)" and the confirmation answered _none_.

**The orphan `.xer` mirror was hand-amended rather than left or deleted.** The generator does not
emit it and nothing in the repository reads it, but it encodes CAL-05's window (name + daily
serials 46300–46311), so leaving it would create exactly the stale-mirror drift the epic's own
consistency gate exists to stop — one file over, in the one artefact no gate covers. Amended in
step (serials 46296–46325); deletion was not taken because the file is part of the vendored
benchmark's provenance (ADR-0034).

**The export marker row is reserved unconditionally.** With both marks off the strip is empty
paper rather than absent, so the export's geometry never depends on which `View ▾` toggles a
planner had on — a conditional row would make the WBS band's offset (and every downstream
sampling constant) a function of scene state, which is how the journey's old restated `110`
constant went wrong the first time.

## 2026-08-28 — Reconciliation pass: one register, two numbering styles, and a seam fixed once

Run at the correctness programme's boundary (ADR-0116 + the polish pass + the four-phase
programme, released `web-v0.112.0`/`api-v0.55.1`/`web-v0.113.0`), on the product owner's "what
next" with the fix slice deliberately sequenced after it — the programme had itself found ~6 stale
register rows while working, so a fix slice chosen off the un-trued register would have been
aimed by stale claims. Full findings in [`RECONCILE.md`](RECONCILE.md)'s table; three worth
carrying:

**The debt register held two numbering styles and they collided.** Modern rows are `## NNN.`;
three rows filed in the em-dash style (`## #NNN —`) reused **182/183/184**, numbers the dot style
had already spent — so `#182` resolved to two different debts depending on which grep you ran, and
one in-register cross-reference already pointed at the wrong one. The em-dash trio is renumbered
**#207/#208/#209** with tombstone notes in both directions and every external citation updated
(two specs, ADR-0110, one journey docblock). The collision class is exactly the ADR-0079/ADR-0071
number-collision failure, one document over.

**The #205(b) fix was one correct pattern applied to a seam and not its neighbours** — the step-7
api review's blocking finding. `WorkingTimeHorizonExceededError` was mapped to the typed 422 at
recalculate and the critical-path test, and **three more public read routes reached the same walk
and still answered raw 500s**: float-paths (via `computeFloatPaths` → `computeSchedule`),
earned-value and resource-histogram (both via ADR-0071 per-assignment lag phasing). All three now
map through the one `rejectIfWorkingTimeHorizonExceeded` mapper, and the enumeration stopped being
remembered: `horizon-seams.structural.spec.ts` scans the service for walk-entry calls and fails on
any method missing the mapper — verified red naming exactly the three offenders before the fix.
OpenAPI on all four routes, a `docs/API.md` section, and the existing e2e case extended to prove
float-paths live.

**The component review's blocking finding is filed rather than folded, and the reason is
ADR-0105.** The `Surface tone="panel"` + trailing-border pairing is a verbatim literal in four
places and drifted once inside the very commit under review; the fix is a `PanelSurface`
primitive, which changes a shared primitive's public surface — an ADR-0105 trigger — so it is
`docs/TECH_DEBT.md` **#210** with the reviewer's full enumeration, not a mid-pass commit. The
review's cheap nits were folded: the `getSceneLenses` optional-call tolerance now states in its
comment that it serves only cast-based test doubles today, `PaintSceneOptions` carries the
extend-this-not-the-signature rule, and the `#173` font-load bust gained the two tests it never
had (`MeasureCache.clear()`, and the `document.fonts.ready` wiring — the latter verified red by
disabling the bust). Steps 1–3, 5 and 6 verified clean; step 4 also fixed `menu.tsx`'s `busy`
docblock, which cited `ToolbarOverflow` for parity — a component ADR-0109 D1 deleted.

**And running the pass's own gate closed `#119a`'s three-session mystery.** The mandatory
`e2e-local.sh api` run failed — captured in full this time, per that row's standing instruction —
and the log names the cause: a leftover `resource_assignments` row in the shared `app_test`
failing `activities.e2e-spec.ts`'s `beforeEach` for all 45 tests at once, because **twenty** specs
swept `activities` without sweeping assignments first (the #119 defect one table along, in files
whose own comments record the class). The fails-once-passes-on-re-run signature finally has a
mechanism: the files run in sequence and a later suite that does sweep assignments deletes the
poison, so every re-run was clean and every re-run destroyed the evidence. All twenty specs fixed.

## 2026-08-25 — Reconciliation pass: the cadence itself had stopped

Run at the product owner's request after the `workspace-chrome-fit` epic, with two subjects they
added by name. Full findings in [`RECONCILE.md`](RECONCILE.md)'s table; the three worth carrying:

**The pass cadence had stopped and nothing noticed.** Eleven ADRs (0100–0110) landed between
2026-08-20 and 2026-08-25 with **zero** passes recorded, against a rule that says "at each epic
boundary" and a prior cadence of one every 1–4 days. Each epic looked complete on its own, which is
exactly why the gap was invisible: there is no single document a reader could have opened and found
wrong. The `RECONCILE.md` banner said "Last full pass: 2026-08-20" and was **true**.

**A document the previous pass had just fixed was wrong again four days later.**
`TOOLBAR_ROADMAP.md`'s first substantive paragraph was corrected on 2026-08-20 from a stale `row`
union; ADR-0109 then deleted the **tool rail** it named and the **`⋯` overflow** it described, so by
2026-08-25 it documented two mechanisms that no longer exist in the tree. The lesson is not "check
harder" — a pass had checked, and the epic after it broke the correction. It argues for what the
paragraph now says: if it goes wrong a third time, delete it and let `Deck.tsx`'s own docblock be
the single description.

**The product owner's testing hypothesis was falsified, and the real number was somewhere else.**
They asked whether we over-test locally, suspecting the many `check:*` gates. Measured: those ten
cost **10.4 s between them — 2.2%** of the gate. `pnpm test` is **345.6 s** and `lint` **112.7 s**,
96% of an ~8-minute run for a one-line web change, and **both are expensive by configuration rather
than necessity** (no `eslint --cache`; all 552 web test files on every run). Recorded as `#191` with
the CI comparison that decides it — CI's equivalent job is 11 m 22 s, so the local gate buys a round
trip rather than latency — and deliberately **not acted on**, because `prepush.sh` is a shared gate
and editing it fires an ADR-0105 trigger.

**Also fixed here:** `CLAUDE.md` §19.12's wake-up wording, which said "arm a wake-up **before the
turn can end**" — advice that permits arming last, and arming last is how a session lost two hours
on 2026-08-25. ADR-0076 Class 3: correct advice that cannot work. The rule now says _first action of
the turn_, and records that the mechanism which actually held is the instruction living **inside the
fired message**, not in this repository — with the honest caveat that it is not a gate and cannot be,
since nothing in CI can observe whether a session re-armed.

**And the fix produced a second instance of the same defect within the hour, which is why it is
recorded rather than quietly corrected.** The re-armed message carried a terminal condition
requiring the work to be "merged and released — tag and publish job confirmed". This change has **no
changeset**, so merging it opens no Version Packages PR and cuts no release: the exit test could
never pass, and a loop whose exit test cannot pass does not stop, it re-arms forever while looking
diligent. ADR-0076 Class 3 committed inside the fix for ADR-0076 Class 3. §19.12 now says to check a
terminal condition is _reachable_ before arming it.

### 2026-08-20 — Reconciliation pass at the ADR-0099 epic boundary

**What it found**, in the order the runbook walks:

**The count gate was passing over two stale numbers in a file it already reads.**
`docs/ARCHITECTURE.md` said "28 models … 48 migrations are committed" against 29 and 57 — not an
ungated copy but a **gated file whose sentence no pattern matched** (`across (\d+) migrations` and
`\+ (\d+) migrations` do not see "48 migrations are committed"). Seventy-five lines above the stale
figures, that file claims the gate "has never covered this file", which stopped being true in the
commit that wrote it. `docs/DATABASE.md` carried the same two numbers behind a "(counted
2026-08-09…)" note — the advice this gate exists to replace. Patterns widened to a bare noun plus one
optional adjective, which was not speculative: the first widening still missed "48 **committed**
migrations" in the run that proved the point. Third distinct way this gate has been wrong about the
same six numbers.

**Five register rows were annotated CLOSED in their titles**, which the register forbids in bold on
line 10 — and the previous pass deleted two of that shape and left five. #113 said CLOSED in its
title and **open** in its status line. Two more were falsified by the epic (#126's "the segments
carry no icon field at all"; #129's "the 56 px header row is the last recoverable band"). All seven
verified against the code, deleted, ledgered.

**#133 was re-measured rather than re-worded**, because every figure it held described the two-row
surface M5 deleted and two of its three named remedies have since been removed from the product. On
the merged strip at 1646 a coarse pointer costs **two commands off the row, one of them
`next-conflict`** — which carries the highest rank on the strip, so the padding costs more than any
ranking can defend. The geometry is gated; the budget is not.

**`DESIGN_SYSTEM.md` still described the palette ADR-0099 replaced, one day later** — "Navy chrome
around a light working canvas", `#14213D`, `#f8f9fa`, four ratios computed against those grounds,
against live tokens that are dark graphite on dark graphite. That is the governing document for
colour. Rewritten as the **rule**, pointing at `token-contrast.test.ts` instead of holding figures,
because restating numbers it does not own is how it came to be wrong about all of them.
`TOOLBAR_ROADMAP.md`'s first substantive sentence named a `row` union the codebase does not have;
`.claude/agents/ui-architect.md` asserted a top bar deleted three weeks earlier; `ROADMAP.md` said
the docked editor "is deferred to its own epic" one paragraph after describing the epic that shipped
it; and `BACKLOG.md`'s **top line** described that editor as unbuilt on the day it shipped.

**Step 7 blocked, and the sharpest finding was a claim of mine.** Three specialists over the 1,075
lines written after the M10 gate pass — code no reviewer had seen. The drawer's new Escape rung
answered presses belonging to nested confirmations, so dismissing "Delete note" closed the editor
under it; and the new programmatic entry point opened silently, where the modal it replaced was
announced by the platform. Both fixed with tests verified red. Then: `plan-status-bar.test.tsx`
asserted the bar had "no coverage at all, direct or indirect" — disproved in one command, because
`plan-workspace-toolbar.test.tsx` mounts `TestChromeHost` and reads the bar's own label. An
unverified claim **about missing verification**, inside the milestone whose subject is exactly that,
and repeated into `CLAUDE.md` and ADR-0099. Corrected in all three.

**The lesson, which is not a new one:** every gate that failed here failed by **wording** or by
**scope**, never by arithmetic. A gate is only ever pointed at the copies somebody remembered.

---

### 2026-08-20 — Four milestones lost their headline task to re-reading the problem

**Decision.** A plan's **problem statement** is re-verified at the start of each milestone, the same
way its citations are (`CLAUDE.md` §19). Recorded here because Graphite made the case four times in
a row rather than once.

M7 was to re-host the canvas dock into the status bar; ADR-0092 had already put the dock where it
belongs and the re-host would have **reversed** that decision. M8's §A15 asked which of two Gantt
layouts to build; ADR-0095 had shipped the grid beside the chart, so the answer was neither. M9 was
empty on the same test. And M6 was the mirror image — a task recorded as done that had not been
done at all.

**Why the process could not catch it.** Everything here re-verifies a **solution's** claims. Nothing
was re-verifying a problem's, because a milestone that fixes something does not go back and edit the
spec that complained about it. A stale problem statement makes no false claim a reader can check; it
simply describes a world that has moved on, and the plan still reads as work owed.

**Consequence.** Each of those milestones still shipped something, and something smaller and
different from what its plan named — a status bar of facts, a grid splitter, a screenshot that found
a defect twelve days older than the epic. Writing the withdrawal down was the milestone's product in
two of the four cases, which is the part that feels like nothing and is not.

---

### 2026-08-20 — Two guesses about React's effect ordering, and a probe that settled it

**Decision.** The activity editor's chrome swap suppresses the modal by a **derived** condition
(_no modal while a drawer could hold this instead_), not by a latch cleared in an effect.

**What was measured, after reasoning failed twice.** Opening the editor asks the shell to show the
drawer; the shell can only agree one commit later, and in that gap `modalShell` rendered `open`. The
first guess was that this was harmless. The second was that a `useLayoutEffect` would beat it —
wrong, because React flushes a commit's **passive** effects before the re-render a layout effect
schedules, so `Dialog`'s `showModal()` still ran, focus still went into the top layer, and the next
commit still unmounted it. A probe in `progress-entry.spec.ts` recorded the actual sequence — the
button still connected, `document.activeElement` the body, `in BUTTON[Close dialog]` → `out` →
`dialog removed` — which named the top-layer restore in one run.

**Consequence.** The derived form covers a second case the latch did not: a planner who has
deliberately pointed the drawer at the Explorer no longer gets a modal popped over their choice. It
also carries no state, so the `setState`-in-an-effect lint rule has nothing to object to — the latch
was committed red and caught on the next run.

---

### 2026-08-18 — A flag's class was wrong, and the gate that checks it cannot see the shape

**Decision.** `VITE_NAV_TREE` retires (ADR-0098 M0), and its register entry records that it had been
filed **class B** — a one-line guard — while `authed-layout.tsx:15` was
`if (NAV_TREE_ENABLED) return <AppShell />;`: an early return selecting between two whole layouts,
which is the **class A** shape by ADR-0088's own definition.

**Why it matters more than one flag.** ADR-0088 replaced a retirement _calendar_ with a
_classification_, and class A — "the flag selects which of two different JSX roots a component
returns" — is the class that ratchets: `classACap` is set at the measured count and lowered after
each retirement, so an alternative surface beyond the cap fails CI while the conversation is still
cheap. That mechanism was reading a number it could not compute. `detect-alternative-surfaces.mjs`
matches ternaries returning JSX and is blind to early returns — this file's own `$classA-note` says
so — so the measured count was 2 where the true count was 3.

**What was NOT done, deliberately.** `classACap` was not raised. Retiring in the same commit keeps
the detected count at 0 and leaves the cap untouched; raising a ratchet for a flag that is leaving
would be the wrong direction, and the register says a raise needs an ADR.

**The residue.** The detector's blind spot is unfixed and is now written down where the next curator
will meet it. Two flags were found by a person reading code, not by the gate — which is the same
observation ADR-0088 made about `check-flags.mjs` matching `'true'` and `'false'` identically, one
mechanism along.

---

### 2026-08-18 — Reconciliation pass at the ADR-0095 epic boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the boundary of the
Gantt-editing epic, whose M5 completion released as `web-v0.92.0` the same day. The previous pass was
2026-08-17, so the three-month floor was nowhere near — this ran on the epic-boundary trigger, and the
argument for running it anyway is that three findings existed before it started. Documentation, plus
four product fixes the specialist gate found. All seven automated gates were green throughout, so every
finding below comes from the manual half.

**1. The application grew a scheduler, and four documents still said it had not.** ADR-0087 shipped
`common/operational/retention-sweep.service.ts` on 2026-08-10 — one hourly `setInterval`, `.unref()`'d,
no Redis — beside `heartbeat.service.ts`'s own timer, and its D2 **narrows** ADR-0009 rather than
superseding it. `ARCHITECTURE.md` §10's ADR-0009 row still read _"No queue, no Redis. All work is
synchronous."_ The same hole was in its sibling `.claude/agents/backend-performance-reviewer.md`, whose
async invariant is a correct negation that had never heard of the sweep — found by RECONCILE §1's own
standing instruction to check siblings when patching a claim, which is the second consecutive pass that
instruction has paid for. Both wrong readings are expensive and in opposite directions: one invites
building a scheduler that already exists, the other invites putting a durable, retryable job on one that
has neither property.

**2. Three register rows outlived their work, and two broke the register's own rule.** #136 and #137
were annotated `CLOSED 2026-08-18` — the one thing the file's opening paragraph forbids in bold, because
a row that says it is done is a row a reader still has to read — and #135 was fixed on 2026-08-17 and
never closed at all. All three are deleted and entered in the Closed-numbers ledger, which exists so the
ADRs citing them do not dangle. Row 1's suite count was re-derived: **33**, against the 30 recorded ten
days earlier. The rule-breaking half is the notable part: the annotations were written by the same hand
that had read the rule that forbids them, one day earlier.

**3. Two claims in `CLAUDE.md` were false, one of them load-bearing.** Its ADR-0095 entry still named the
columns chooser, Indent/Outdent, Insert and view memory as unbuilt — three days after they shipped and
one day after they released. And §17 asserted _"There is no hard-delete or data-erasure path"_, while
`interchange.service.ts:1134-1139` really does hard-delete on a failed import. The substance was right
(it cannot be aimed at existing data) and the absolute phrasing was wrong in a way that matters:
**ADR-0073 C3.4 decided where to write `interchange.imported` precisely because that delete exists**, so
a reader taking the sentence literally cannot follow that argument. `BACKLOG.md`'s top item described a
delivered epic as unstarted, contradicting its own convention that a backlog listing finished work is
worse than none.

**4. Step 7 earned its keep for the fifth pass running, and the fourth finding was mine.** Three
reviewers were pointed at PR #327 — the M5-completion diff, which had shipped with no gate pass, which
is the ADR-0081 gap one epic after that decision was written. All three blocked.

- **Indent, Outdent and Insert had no keyboard path at all** — WCAG 2.1.1, Level A. The row-menu
  trigger is `tabIndex={-1}`, correctly, and that was paid for by a comment saying keyboard users reach
  the same actions through the row's selection. **That was true when M5-T3 shipped** and was made false
  by T4/T5, which added three items that exist only in this menu because the docked bar cannot honour
  them. Not a wrong decision — a correct justification that decayed, with nothing watching it.
- **The reparent write announced nothing**, on success or on failure, though `WbsBulkAssignBar` and
  `ActivityMembersPanel` both announce the identical ADR-0063 M4b batch.
- **`collapsedWithheld` was computed, documented as "reported" in two places, and read by nobody** —
  eight lines below the link cap's own comment reading _"Either the count is visible or there is no
  cap."_ Its unit test passed throughout, because it drives the pure function the UI never called.
- **A false coverage claim of my own**: `TsldPanel.a11y.test.tsx` justified asserting only the shortcut
  _request_ by citing two covering tests — one file that did not exist and one e2e spec that mentions no
  shortcut. Both citations were written in the commit that made them false. ADR-0076 Class 3, inside a
  diff whose commit message invoked the discipline.

All four are fixed with regression tests **verified red first**; the non-blocking remainder is register
row **#138**.

**5. One near-miss, recorded because the method matters.** #135 was almost reported as an unwired fix
because the grep for its host used `features/plan-workspace/` — a directory that does not exist (the
real path is `components/layout/workspace/`). The absence of a match is not evidence when the path is
wrong, and a pass whose whole method is grep-then-read has to treat an empty result as a question.

**Consequences.** `ARCHITECTURE.md` §10 and the backend-performance agent now describe the scheduler
honestly and name ADR-0009's reopening trigger. The Gantt's structure gestures are keyboard-operable and
announced. Both caps in `GanttPanel` now say what they withheld. `PlanShortcutsHelp` has the test that
was claimed for it. Nothing in the release pipeline changed.

---

### 2026-08-17 — Reconciliation pass at the ADR-0088 D3 flag-retirement boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the boundary of the
flag-retirement epic. Three epics had shipped since the 2026-08-13 pass (ADR-0093, ADR-0094, this
one). Documentation only; no product behaviour changed.

**1. The mail claim's third copy — and it is the expensive reading.** `docs/ARCHITECTURE.md` §10 still
said the mail port "exists with a **logging** implementation only; no transport is configured, so
invitation emails are logged rather than sent". `SmtpMailService` has shipped for weeks and the
deployed host sends. `CLAUDE.md` §17 was corrected on 2026-08-04 and `docs/BACKLOG.md` on 2026-08-05
— **this file was never opened**, which is [`RECONCILE.md`](RECONCILE.md) §1's own sibling
instruction failing for the third time. BACKLOG's correction records exactly what this wording costs:
it "is the reading that leads someone to build a second mail path". It was sitting in the
architecture document the entire time.

**2. ADR-0012 names CASL, which has never existed in this repository.** Its Decision puts
permission→capability logic in a policy layer "evaluated with **CASL**". CASL is in no `package.json`
and no source file. Same species as ADR-0006's shadcn/ui + Radix clause, which got a status-line
correction on 2026-08-04 while its sibling went unchecked. The reason no gate caught it is
**structural**: `ARCHITECTURE.md` §10 lists ADRs that are _wholly_ unbuilt, and ADR-0012 is mostly
built — every module depends on its guard — so a partly-built ADR's dead clause has nowhere to be
seen. §10 now states that limitation in its own text, and ADR-0012 carries the ADR-0006 treatment.

**3. Nine ADRs still called the product "Blank App"** — the pre-rename template name, ADR-0001 among
them, i.e. the ADR that defines the ADR process. Corrected in place: this changes no decision, only
the name of the product each decision is about. The two surviving mentions (`CHANGELOG.md` and this
log's 2026-07-09 entry) are the record of the rename itself and stay.

**4. Register row 31 described two RETIRED flags as live — and I created half of that the same day.**
It read "`VITE_CANVAS_TOOLBAR` ships dark during build", default-off, "only the default-on flip awaits
product sign-off", with "three layered flags" as its impact. Both flags are retired; neither is in
`env.ts`. Its only live content was three fast-follows. I deleted `VITE_CANVAS_WORKSPACE` that morning
and never asked the register what it said about it — the runbook's "also run a partial pass when you
resolve a register row" trigger, unfired by the person best placed to fire it. The pattern is worth
more than the incident: **the author of a change is the worst-placed person to notice what it
invalidates elsewhere**, which is the argument for the pass existing rather than for trying harder.
Row 31's item (d) — an empty plan **hides** commands rather than shading them with a reason — is also
now the minority answer in its own codebase, since ADR-0082 (menus) and ADR-0083 (fields) both settled
the opposite way; it is a spec↔code reconciliation now, not a matter of taste.

**5. Row 16's blocker is discharged, and nothing said so.** It forbids enabling
`AUTH_REQUIRE_EMAIL_VERIFICATION` until a web bundle carrying ADR-0074 M2 is live. That shipped in
`web-v0.75.0`; the host auto-pulls every release (ADR-0047) and the current tag is `web-v0.90.1` —
sixteen releases past. What remains is one operator action, not engineering work. A row whose blocker
has quietly been met reads exactly like one still blocked, and so stays a priority below whatever is
being built — the failure ADR-0085 named when it insisted an unconditioned `M` carries a written
trigger.

**6. The sixth shadcn/ui claim, and a rule followed rather than overridden.** The 2026-07-08 stack
entry in this file still credits shadcn/ui; the 2026-08-04 pass corrected five documents and left it.
It was annotated in place and then **the annotation was reverted**, because this file's own header
says decisions are not edited once recorded — a new entry is the sanctioned way to correct course, and
this is that entry. Recorded explicitly so the next reader does not "fix" it by annotating: the entry
is accurate about what was decided on 2026-07-08, and ADR-0006's status line is where the outcome
lives. The tension is real — a reader of that entry alone still meets a library we do not use — and it
is resolved in favour of the log's integrity, deliberately rather than by omission.

**Clean.** Every count correct, so step 1 found nothing — the 2026-08-13 deletions held.
`package.json` descriptions accurate. The agent invariants naming absent libraries (BullMQ, Radix,
shadcn/ui) are all correct **negations**. The three `REFERENCE_FEATURE` exemplars exist. The four
wholly-unbuilt ADRs are still unbuilt, with no dependency installed for any of them.

**Method note.** Step 7 ran against this session's **own** unreviewed diff — the 27 converted
Playwright specs and the CI/config changes — rather than against something already reviewed.

---

### 2026-08-13 — Reconciliation pass at the ADR-0092 epic boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the boundary of the
workspace-chrome epic. Documentation and tooling only; no product behaviour changed.

**Three findings, and the third is why this pass produced a gate rather than a list of edits.**

**1. The runbook disagreed with the gate it defers to.** §1 tells the reader to run
`find apps/web/src -type f | wc -l`, which answers **937**. `check:counts` derives ts/tsx only and
answers **932** — on the one figure the runbook explicitly says the gate owns. A reader following the
step meets a number the gate would reject, and has no way to tell which is wrong. The command now
matches the derivation.

**2. The sibling nobody looked at.** `apps/api/README.md` carried four stale counts — 20 modules
against 22, 27 models against 29, 47 migrations against 54, 32 e2e specs against 40 — each stated
twice, in the banner and again in the structure block. `apps/web/README.md` had the _identical_
defect and was fixed on 2026-08-09 by deleting its copies and pointing at the gated source. The API
README was never opened. That is verbatim what §1 warns about in its own words — _when you patch a
gate, ask whether the same hole is in its siblings_ — and the warning was written by the pass that
left this one. Three further ungated restatements went the same way: `BACKEND_ARCHITECTURE.md`,
`TESTING.md`, and `.claude/agents/feature-analyst.md`, which is worse than a document because it
asserts a module count into **every spec it writes**.

**3. The third repeat, and the gate it finally earned.** `ROADMAP.md` was silent on **ADR-0087
through ADR-0092**. The 2026-08-04 pass found it silent on 0067–0073. The 2026-08-09 pass found it
silent on 0074–0085 and recorded the reason in the register: _"the same failure as the two rows
below, two epics later, which is why that check is a numbered step and not a habit."_ It **was** a
numbered step. It failed anyway, because a numbered step is still a human remembering.

So it is now `pnpm check:adr-coverage`. Three decisions inside it are worth keeping:

- **It is aimed at `ROADMAP.md`, not at `CLAUDE.md`'s register**, which was complete on all three
  occasions. The two answer different questions — _what did we decide?_ versus _where is the product
  going?_ — and only the second rots silently, because nothing downstream breaks when a shipped
  capability is missing from it. A gate aimed at the healthy copy would have been green all three
  times.
- **The exemption register is set at the measured floor of 39**, not at an aspirational number. That
  is ADR-0058's own lesson about the coverage ratchets (API 74% / web 87%, not 80%): a gate that
  fails on day one gets deleted rather than fixed. Sixteen of the 39 are explicitly marked **debt,
  not decision** — shipped capabilities the roadmap never picked up — so the register reads as a
  queue rather than as an endorsement.
- **It fails both ways.** An exemption for an ADR that _is_ cited is also an error, because a stale
  exemption is a licence for the next ADR to claim it by copying its neighbour.

Verified red first, against ADR-0092 itself.

**Also:** the CI comment beside `check:claims` said "34 citations" against a register of 49 — the
gate's own defect class, one layer out. The number was removed rather than corrected, since nothing
gates a comment.

**What was clean**, and checked rather than assumed: the four accepted-but-unbuilt ADRs (0009 queues,
0010 caching, 0011 object storage, 0013 metrics/tracing) are still unbuilt — no `bullmq`, `ioredis`,
`redis`, `@aws-sdk/client-s3` or `@opentelemetry/api` in any manifest; the three
`REFERENCE_FEATURE.md` exemplars all exist; both agent files that name absent libraries do so as
**correct negations** ("there is no queue", "there is no Radix"); and `STAFF_EMAILS` is documented in
`.env.example` as well as `docker-compose.yml`.

**Step 7** — the specialist agents over recent work — was satisfied by the epic's own M6 gate pass
earlier the same day: ux, accessibility, component and performance over the whole ADR-0092 diff,
which found four defects and is recorded in that ADR.

---

### 2026-08-09 — Reconciliation pass at the ADR-0086 epic boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the boundary of the
staff-console epic. Documentation and tooling only; no product behaviour changed here — the epic's
own M6 fold, which did change behaviour, is a separate commit.

**Two findings are worth carrying beyond their fix.**

**A gate can be wrong about the same numbers in more than one way, and each way looks like the gate
working.** `docs/ARCHITECTURE.md` said **20 feature modules** against 22 — found by reading it, which
is the method ADR-0058 exists to replace. It was ungated for two independent reasons: the file was
not in `check:counts`'s target list, and its wording ("feature modules") differed from the stage
banner's ("API modules"), so adding the file alone would not have caught it. Widening for both then
exposed a third hole in the same script — each pattern matched only the **first** occurrence in a
document, and `CLAUDE.md` states the module count twice, so its repository-layout tree could rot
behind a green check. Every one of these was a _fixed instance_ rather than a _fix_: the previous
pass, hours earlier, had patched a line-wrap bug in one of six patterns and left the other five. The
lesson recorded here is to ask **"is this class closed?"** rather than "is this instance fixed?"
whenever a gate is corrected. Both new cases were verified red before the fix landed.

**An instruction that cannot be followed is not a weaker instruction; it is a deferral wearing a
test's clothes.** `DEPLOYMENT.md` told the operator to keep the superseded mail cron "until you have
watched the new path alert on the real host at least once". A relay does not break to a schedule, so
that condition retires the cron either never or on a day nobody is watching — leaving the
replacement deployed and unproven indefinitely, which is a worse state than either alternative. The
fix is not softer wording but a **procedure that induces the failure**: confirm the heartbeat first
(it proves outbound POSTs leave the container at all, so a failure there is learnt without breaking
mail), point `MAIL_SMTP_URL` at a dead port, trigger one send, watch, confirm the durable row
landed, restore. `TECH_DEBT` #100's closing condition carried the same unfireable wording and was
amended to match. Where a document asks an operator to _observe_ something, check that the
observation can be **caused**.

Also folded: the same section still opened by recommending the superseded cron with its replacement
thirty lines below; `TECH_DEBT` #8's CSP flip advice rested on one person walking every route with a
console open, when this epic shipped the sink that collects violations from every visitor; and two
debt entries both numbered `102`, the newer renumbered to `117` across six files.

---

### 2026-08-09 — Reconciliation pass at the ADR-0083/0084 epic boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the boundary of the
shade-don't-hide epic, and fold every finding. Documentation and tooling; the product behaviour
changed only where a milestone had already changed it.

**What it found — one finding, in three costumes.** The gate was right and aimed at a quarter of its
subject.

`pnpm check:counts` has re-derived `CLAUDE.md`'s six stage-banner figures since ADR-0076, and it has
worked: the banner was correct. The same figures also sat in three ungated documents. The **front
door** — `README.md`, the first thing any reader meets — said **73 ADRs against 85** and 23
Playwright suites against 29, five days after a parenthesis reading "counted 2026-08-04".
`apps/web/README.md` was wrong about three of four. `docs/FRONTEND_ARCHITECTURE.md` restated a module
count it does not own.

Widening the gate to the front door then found it **passing for the wrong reason**. `README.md` wraps
as `23 flag-scoped\n> Playwright suites`, and exactly one of the six patterns carried the
`\s*>?\s*` that survives a line break — so somebody had met this problem, fixed the pattern in front
of them, and left the other five to be discovered by a wrong number surviving a green check. That is
the ADR-0077 M0 shape one gate along, and it is now impossible by construction: the patterns are
built from phrases by a helper that makes every space tolerant.

The two internal copies were **deleted** rather than gated. A document restating a number it does not
own has no reason to hold one, and correcting them would have had to pick silently between two
counting methods that disagree (`find … | wc -l` says 897 where `check:counts` says 893).

**What else.** `ROADMAP.md` was silent on **ADR-0074 through ADR-0085** — the identical failure the
2026-07-31 and 2026-08-04 rows record, two epics later, which is why it is a numbered step rather
than something to remember.

**And step 7 earned its keep again**, this time by looking at the flags. `env.ts` declares 58 `VITE_`
flags and calls `flagDefaultOff` **zero** times: every one is default-on, i.e. a rollback contract,
and no decision anywhere said when a contract ends. Fourteen recorded no enablement date in any
artefact — docblock, ADR or git. That became **ADR-0084** and `pnpm check:flags`, which caught its
own ADR's D4 stated backwards on its first run. Separately, `docs/BACKLOG.md`'s "Privacy operations
`M`" turned out not to be work but an unresolved collision with the audit log's `ENABLE ALWAYS`
triggers — **ADR-0085**.

**Consequences.** `check:counts` covers two documents and its patterns tolerate wrapping.
`check:flags` joins the CI doc-gates. `RECONCILE.md` gains the rule the pass produced: _when you
patch a gate, ask whether the same hole is in its siblings — and point a new gate at every copy of
the claim, not the one in front of you._

---

### 2026-08-04 — Reconciliation pass at the ADR-0073 epic boundary

**What was decided.** Run the pass ([`RECONCILE.md`](RECONCILE.md), ADR-0058) at the audit-log
epic's boundary, and fold every finding rather than filing them as debt. Documentation-only; no
application code changed.

**What it found.** More, and worse, than the two passes before it — and the pattern is that the
documents nobody opens rot fastest.

- **Every headline count was wrong**, in a banner that had said "recounted 2026-08-01" three days
  earlier. Modules 19→20, models 25→27, migrations 42→47 (and the same file's layout tree said 41,
  disagreeing with its own banner), ADRs 70→73, suites 19→23, seeded plans 36→37. One epic shipped
  in between. The lesson is written into the runbook: **a count is a measurement with a timestamp**,
  and the date is the claim, not the word "recounted".
- **`apps/web/README.md` was never opened by any previous pass.** It said "**Status: foundation
  only. No application features are implemented yet**" beside 748 source files and 27 feature
  modules; it credited **shadcn/ui**; and its structure block listed **`lib/telemetry`**. Those last
  two are, by name, the exact examples ADR-0058 cites as what the pass exists to catch — sitting
  undisturbed in the file the checklist did not name. The runbook's §1 file list now names it, along
  with three others it had also missed.
- **ADR-0006's shadcn/ui + Radix clause was never adopted**, and no ADR said so. A reader following
  the register would have copied in primitives the codebase deliberately hand-rolls on the APG. The
  decision body is left intact (`CLAUDE.md` §6 — never rewrite an ADR); the correction is carried on
  its **status line**, which is the existing amendment convention (ADR-0023/0024).
- **Three of `CLAUDE.md` §17's stated limitations were false.** There _is_ an append-only audit log
  (ADR-0072/0073, shipped the day before). There _are_ data-export paths — XER/MSPDI via
  `GET …/export/:format`, plus CSV/PNG/PDF and the printed programme. The mail port is _not_ a
  logging stub — `SmtpMailService` ships and is selected whenever `MAIL_SMTP_URL` is set. A section
  headed "Known limitations" listing capabilities the product has is worse than no section: it is
  the direct cause of building a thing twice.
- **Hosting was settled on 2026-08-01 and four documents still called it open** — `CLAUDE.md` §1 and
  §17, `README.md`, and `DEPLOYMENT.md`, whose banner also called itself "the process the foundation
  supports" while running every release to a live host. This is the mirror of the usual failure: a
  **settled decision reading as work owed**. Both directions cost the same.
- **`ROADMAP.md` was silent on ADR-0067 through ADR-0073** — seven ADRs, five flag flips, the whole
  audit epic. That is the 2026-07-31 pass's finding recurring one epic later, which is itself the
  finding: noticing a class of drift does not prevent the next instance. **`ARCHITECTURE.md` never
  mentioned the audit log** at all, though an append-only table defended by `ENABLE ALWAYS` triggers
  is a structural property of the system; it now has its own §7 subsection.
- **Four agents were wrong in the way the runbook warns is worst.** `ui-architect` prescribed
  shadcn/ui; `backend-performance-reviewer` told reviewers to demand work be offloaded to a BullMQ
  that does not exist; `database-architect` and `test-engineer` pointed at the reference template and
  two spec files ADR-0057 **deleted**. An agent asserting a stale invariant is worse than one
  asserting none, because it is confident.
- **Five debt rows described expired premises.** #8 "CSP not finalised" actually means the web app
  serves **no `Content-Security-Policy` header at all** — the highest-value unclaimed security
  control in the repo, understated by its own title for a year. #37 listed the canvas WBS summary bar
  as outstanding five days after ADR-0063 shipped it — **in a different shape**, so the remediation
  column was stale by being _answered differently_, not by being done. #12 described a private-repo
  risk this public repo does not carry, framed for a template it is not. #1 and #7 still described
  the foundation stage.
- **This runbook had drifted about its own drift control** — the banner said the last pass was
  2026-07-28, its own table said 2026-07-31.

**Consequences.** The counts, the four false claims and the register corrections are folded here.
Two items are handed on rather than fixed in a documentation pass: the **missing CSP** (#8, rewritten
to say what is actually absent and how to ship it report-only first) and **cross-browser coverage**
(#1, rewritten to name the two or three journeys worth running on another engine rather than all 24).

**Step 7 found two blocking defects, and they are the best argument the runbook has.** The audit
epic was not eligible for step 7 — six specialists had already reviewed it in C4.1 — so the pass
targeted **PR #225** (SMTP transport, the verification loop, compose credential wiring), which landed
standalone with no review pass and no entry in this log, and which introduced the application's first
outbound network transport. Security and devops, working independently, found the same first defect.

1. **The verification token was written to the log on the default path.** `LoggingMailService` logged
   the full `verifyUrl` at `info`, and it is selected whenever `MAIL_SMTP_URL` is unset — which its
   docblock called "i.e. development" and which is in fact the state of a **production** host whose
   operator has not configured SMTP, i.e. the running deployment (#16). Better Auth mints a token on
   every sign-up regardless of `AUTH_REQUIRE_EMAIL_VERIFICATION`, and Pino's redact list covers fixed
   `req.*` paths and would never have masked a hand-built field. So a live, single-use token that
   marks an address verified — the exact proof of mailbox ownership invitation-accept trusts
   (ADR-0016 §5) — went into a retained, shipped log stream. **Fixed:** the stub now takes
   `isProduction` and withholds the link there, naming the misconfiguration instead. The regression
   test was verified to fail against the old code first. Note the shape: the invitation path had
   _always_ withheld its `acceptUrl`. One correct pattern, applied to a control and not its
   neighbour — the ADR-0064/ADR-0067 finding, again.

2. **"A verification failure fails the sign-up" was false**, in three places that asserted it — the
   adapter's docblock, `better-auth.ts`'s port contract, and `docs/DEPLOYMENT.md`. Better Auth calls
   the port through `runInBackgroundOrAwait`, which catches and logs without rethrowing, in both
   branches, with no option this app can set to change it. **Corrected rather than redesigned:** the
   throw is right at that seam and is kept, the claims built on it are withdrawn, and the
   operator-signal gap is #94. Why it survived is the part worth recording — the only test drives the
   adapter _directly_, so it proves the throw and structurally cannot see the layer that swallows it.
   A guarantee tested one level below where it is claimed is not tested.

Restructuring the sign-up so a failure genuinely aborts is a design change and goes through
`docs/PROCESS.md`, not through this pass.

---

### 2026-08-03 — The deprecated day float field is removed, not carried

**What was decided.** `relativeFloat` (days) is deleted from the float-paths response, one release
after it shipped deprecated in `api-v0.38.0`. `relativeFloatMinutes` is the only float figure, and
there is deliberately no replacement day form.

**Why, given the entry below explicitly chose to retain it.** That decision rested on one clause —
"removing it would break any existing reader for no gain" — and the clause was checkable. There are
no readers: the web client has only ever read the minutes field, and the product owner confirmed no
external consumers. With the cost side empty, what was left is a field that returns a **plausible
wrong number**. On an eight-hour calendar, one working day of relative float came back as `0`. That
does not look like a fault; it looks like "this branch is on the driving path", which is a different
and confident claim. Deprecation protects the reader who looks at the docs; deletion is enforced by
the compiler.

**Why no day field replaces it.** A float path can span activities on different calendars, and after
ADR-0068 a day is a per-calendar quantity. The envelope therefore has no single factor to divide by
— picking one and being wrong for the others is precisely what the removed field did. Conversion
belongs to the caller, which knows the calendar it is presenting on.

**Consequences.** A breaking response-shape change against a published version, so a changeset says
so and the API e2e now asserts the **absence** of the property rather than merely not checking it —
a future "convenience" day field cannot come back without that failing first. Two web-side siblings
of the same defect were fixed alongside: the resource assignment row's derived-duration preview was
also dividing by a flat 1440 (telling an eight-hour planner a one-day derivation was "0.3 days"),
and the "render minutes without a day factor" arithmetic existed in three copies, now one.

**How it was caught.** Not by a gate — by asking, after the epic shipped, whether any flat-1440
arithmetic was left in the app. Two of the three fixes here were live defects nothing was testing,
and the third was a docblock that had gone on describing the old behaviour after the code changed
under it, one method along from the fix that changed it.

---

### 2026-08-02 — Float paths ship as a panel with one-path emphasis, in both views

**What was decided.** Audit finding **F4** — the engine computes multiple float paths and
`GET …/schedule/float-paths` exposes them, and nothing in `apps/web/src` referenced the endpoint —
resolves as a **surface**, not a written-off capability. `VITE_FLOAT_PATHS` is default-on. The spec
and plan are [`docs/specs/float-paths-surface/`](specs/float-paths-surface/); the product owner's
answers to its three critical questions are in that spec's §7 (CQ-1 panel + one-path emphasis, CQ-2
require a selection and offer a suggestion, CQ-3 render on the target's calendar and disclose it).

**Why a panel and not a lens.** The question a planner is asking is compression planning — "if I
shorten the critical path, what binds next, and by how much?" — and the answer is a **ranked list
with a number on each row**. A canvas lens can colour bars; it cannot say `+2d 4h`. Emphasis is the
panel's companion, not its substitute: selecting a row dims everything off that chain.

**In both views, deliberately.** ADR-0059 M6's rule is "shade what only the canvas can do, never
what both views can". A float path is an **analysis over the persisted schedule**, not a canvas
gesture — the Gantt can render it as well as the canvas can, so shading it there would have been
that rule read backwards. The emphasis set is derived **once** by the workspace and handed to both
(the ADR-0063 `wbs-band-source` rule), pinned by
`float-paths-view-agnostic.structural.test.ts` rather than left as a convention.

**Consequences worth knowing.** The endpoint runs a full `computeSchedule` per request — it is not a
persisted read-model like earned value or the histogram — so the hook's `enabled` is the whole cost
story (it fetches only while the panel is open) and the security gate's per-IP `@Throttle`
(20 / 60 s) was taken as the server-side backstop. `staleTime` is nonetheless **0**: a stale float
path is a wrong float path, not an old one, and a recalculate already sweeps `scheduleKeys.all`.
**The CPM engine is not imported** — no scene field, no paint branch, and a paint-spy test asserts
the painter is handed `undefined` when no path is selected — so the ADR-0034 parity gate is
structurally untouched.

**What building it revealed.** The unit defect recorded in the F4 M0 entry below (a flat 1440
divisor against per-calendar total float), and a **pre-existing** defect this epic did not
introduce: the Gantt never fed the workspace selection, so every surface deriving from it was blind
to a bar clicked in the chart. The five specialist gates then found twelve blocking defects in code
that had already passed a human read — the ADR-0064 §7 shape again — the largest being a missing
chain member styled unactivatable with `pointer-events-none`, which a keyboard `Enter` walks
straight past.

---

### 2026-07-28 — Printing the Gantt: a print document, not a print stylesheet

**What was decided.** `Print` mounts a purpose-built `GanttPrintSurface` into a detached container
on `document.body` rather than styling the live view for paper. Recorded in
[ADR-0059 §6](adr/0059-gantt-view-rendering-substrate-and-the-view-seam.md).

**Why, and what turned it up.** M4 was planned as "a print stylesheet that paginates rows and
repeats the ruler per page". Building it surfaced the reason that could not work: **the live panel
virtualizes**, so a print stylesheet would emit a programme cropped to whichever ~40 rows happened
to be scrolled into view — and the app shell's clipped panes (ADR-0029/0030) would crop it further.
A document that looks authoritative and silently omits work is worse than no print at all, and it
is the exact failure a view built for people who don't read logic diagrams exists to avoid.

The detached-container pattern was already in the codebase — the TSLD Browser-Print path used it —
so this was less an invention than noticing an existing convention and extracting it
(`lib/print-document.ts`, `styles/print-document.css`). Three things fell out for free once the
document was ours to shape: every row renders, the span fits the page (`fitPxPerDay`, the inverse
of `chartWidth` — paper cannot be panned), and a real `<thead>` makes the browser repeat the
headings **and the time ruler** on every page with no pagination code at all.

**What was deliberately not done.** The in-app **PDF** button is not wired to the Gantt. It embeds
a raster from `renderExportImage`; a DOM Gantt cannot be rasterised by it. That was verified by
reading `export/pdf.ts`, not assumed. Browser print-to-PDF covers the need today, so a native Gantt
PDF is its own spec rather than a task smuggled into this one.

**A first attempt that was wrong.** The first fix was a `usePrintExpansion` hook that un-virtualized
the live panel on `beforeprint`. It was written, then deleted: it would have fought the shell's
clipping ancestors with `!important` overrides, and left the print output dependent on the live
DOM's layout. The detached surface makes the whole class of problem not exist.

---

### 2026-07-28 — The Gantt's review pass, and the control that was lit but did nothing

**What was found.** Reviewing the Gantt epic before flipping `VITE_GANTT_VIEW` default-on turned up
one blocking defect, and it was not in the Gantt: `setZoomPreset` in the toolbar context delegated
**only** to the canvas control handle (`canvasControlRef.current?.zoomToPreset(level)`). That handle
is null while the Gantt is mounted. So in the Gantt the zoom presets were **enabled and silently
inert** — a user clicking "Quarter" and seeing nothing change has no way to tell a broken feature
from a slow one.

**Why it was there.** The Gantt consumes the zoom preset (ADR-0059 §2 — the time axis is shared,
not reimplemented), so the control genuinely should work in both views. But the preset is _state_
that lives in `useTsldCanvasUiState`, while the toolbar had only ever needed to _command the
canvas_, which then reported back. Adding a second consumer of that state exposed the asymmetry.

**The fix, and the line drawn.** `setZoomPreset` now sets the shared state first and commands the
canvas second. Stepping, fitting and go-to-date are canvas **viewport** commands with no Gantt
meaning — the Gantt's chart already spans the plan — so they shade with a reason (`canvasActive`)
rather than sitting enabled. Pinned by `features/gantt/toolbar-in-gantt.test.tsx`.

**Worth recording about the pass itself.** It ran **inline** rather than through the specialist
subagents the ADR-0053 M6 and ADR-0056 M7 passes used. Those passes' value was independent eyes;
this one had one pair, and the plan says so rather than implying otherwise.

---

### 2026-07-28 — The documentation rebaseline pass, and what it found

**What ran.** The first full reconciliation pass under
[`RECONCILE.md`](RECONCILE.md) / [ADR-0058](adr/0058-drift-control-and-the-reconciliation-pass.md),
over four sittings. Every document in `docs/`, `README.md`, `CLAUDE.md` and the twelve agent
definitions was checked claim-by-claim against the repository. Shipped as PR #180
(`api-v0.29.0` / `web-v0.54.0`).

**What was found wrong.** Recorded here because ADR-0058's argument is that the findings, not the
diff, are the evidence the pass is worth repeating:

- **A coverage bar asserted in four places that had never once been measurable.**
  `docs/TESTING.md`, `docs/FRONTEND_QUALITY.md`, `CLAUDE.md` §7 and the PR template all required
  ≥ 80% on changed code. `@vitest/coverage-v8` was not installed, so `--coverage` failed outright
  and CI never invoked it. The bar had been quoted, in good faith, in review after review.
- **`passWithNoTests: true` in both apps**, commented "no app tests exist yet (foundation stage)",
  beside 2,429 passing tests. A broken `include` glob would have turned the suite green having run
  nothing — the gate would have failed silently in the one direction that matters.
- **Five documents specified libraries that are not installed:** Radix (via shadcn/ui), CASL,
  OpenTelemetry, BullMQ/Redis, S3, and a `lib/telemetry.ts` facade that was never written.
  `DESIGN_SYSTEM.md` specified nine primitives — toasts, tabs, charts, pagination, skeletons among
  them — that do not exist.
- **`API.md` documented the error contract with a `BILL_NOT_FOUND` example** inherited from a
  predecessor product, and never stated the one fact a client author most needs: the wire `code` is
  a generic class, and the branchable discriminator lives in `details.reason`.
- **Every README badge, the clone command and the security-advisory link pointed at
  `HuttonHomeHub/blank-app`** — a repository that does not exist.
- **The specialist agents, pointed at nine unreviewed commits**, found four defects invisible to
  their author: a live unlinked `aria-describedby` on the cross-plan client picker, a
  `SelectField.renderControl` escape hatch that could not pass a `ref` and so could not do the only
  job it existed for, a latent copy of a just-fixed bug in `Sheet`, and an overstated claim in this
  file.

**What the pass itself got wrong.** Two things, both instructive.

First, **the brief said "all documentation" and the third slice covered only the documents that
carried blank-template language** — the other eight were checked for that phrasing and not verified
claim-by-claim. Caught by the reader, not by me, and it became its own batch.

Second, and worse: **the pass corrected five documents that claimed shadcn/ui and left the claim
standing in `apps/web/package.json`**, where it shipped in the release the pass itself cut. The
checklist said "for each library a doc names, confirm it" and the manifests are not docs, so nothing
sent anyone there. `RECONCILE.md` step 2 now sweeps every manifest `description` with a one-line
grep. The whole audit is seven strings; the cost of checking them is nil, which is exactly why it
was never done.

**The general lesson**, consistent with the four passes that preceded this one: the drift is never
in the parts anyone is looking at. It is in the sentence that reads correctly, in the file nobody
opens, asserting something that was true when written.

---

### 2026-07-27 — Tech-debt register reconciled against the code

**What happened.** Every row in `docs/TECH_DEBT.md` was checked against the repository rather than
against memory. Nine rows were deleted as fully resolved, four rewritten to describe only what is
left, one corrected outright, and the file gained a rule about how it is meant to be maintained.
49 rows → 40.

**The worst finding was not in the register.** `CLAUDE.md` — the operating manual, which the system
prompt tells every assistant overrides its defaults — opened with **"Current stage: foundation in
place, application features not yet built … Do not assume domain code exists."** At the time it said
that, the repository held 19 API modules, 25 Prisma models across 41 migrations, ~570 web source
files, 15 Playwright suites and 56 ADRs. §17 repeated it ("No application/domain code exists yet")
and added a second false claim: that the web app has no entry point so CI builds only the API. CI
has built both and run Playwright for months. An instruction to distrust the code, in the one file
guaranteed to be read first, is the most expensive possible place for a stale sentence.

**Why the register rotted.** Two mechanics, both visible in the diff. First, rows were annotated
`**RESOLVED**` instead of deleted — nine had accumulated, and several were resolved in the title
while the remediation column still described the work as outstanding, so the row disagreed with
itself. Second, partial completion was recorded by prefixing "(a) RESOLVED" rather than rewriting
the row, so a row's title stopped describing its contents. Both make the register longer and less
true at the same time, which is the failure mode that matters: a backlog nobody trusts is not read,
and a backlog that is not read rots faster.

**The rule now written into the file.** Delete resolved rows; the commit and this log are the
history. When part of an item lands, rewrite the row to be about the remainder and rename it to
match. Reconcile after each epic while the context is fresh, verifying against the codebase — most
rows name a file or a flag, so checking costs a grep.

**Sampled and confirmed still accurate**, so the register is not wholesale unreliable: the four
dependency-pin rows (ESLint 9, Prisma 6, TypeScript 5, CodeQL public-only) all match
`dependabot.yml` and the workflow gate; #15 (no `Location` header, no envelope decorator helper),
#18 (no buildx layer cache), #20 (keyset cursor resolved before the scope filter), #21 (no
required-field indicator, no route focus/title manager, no `EmptyState`, no `DateField`), #43, #49,
#53 and #56 were each verified open by inspection.

---

### 2026-07-27 — `SelectField` lands, and stops at the sites that are genuinely different

**Decision.** `components/ui/form.tsx` gains `SelectField`, the enumerated sibling of `TextField`.
Sixteen hand-assembled call sites move onto it. Five groups deliberately do not, each named in
TECH_DEBT #42 with its reason. The register row is rewritten from "not extracted" to the residue.

**What the survey found.** The row said the idiom was hand-assembled "~6×". It was **33×** across 15
files — and two local helpers (`PlanScheduleOptionSelect`, `BucketSizeSelect`) had already been
extracted independently, which is itself the symptom. More usefully, the copies had drifted: some
error paragraphs carried `role="alert"` and some didn't, one hint was rendered but never linked to
its control, and one screen put the same id on two mutually-exclusive paragraphs. Duplication is not
the cost of a repeated idiom — divergence is, and it only shows up when you line the copies up.

**Two API decisions.** `errorRole` is opt-in rather than always-on, because the two kinds of error
differ: a validation message revealed on submit is already announced by `FormErrorSummary`, while a
failed options query appears with no user action and needs a live region. Making both announce would
double up the common case. And unlike `TextField`, a hint and an error render **together** — several
call sites already did that, and the hint (what the control does) stays useful while the error (why
this value won't do) is showing.

**Why it stops where it does.** The unmigrated sites are not leftovers. The flag-forked pickers carry
their own busy/optimistic state, so moving them changes behaviour rather than lifting markup. The
optimistic-select family is _richer_ than `SelectField`, not a degenerate copy of it — the right move
is to rebuild that helper on the primitive, not flatten it. Two more are latent defects (a duplicated
id, a raw `<select>` whose hand-copied chrome has drifted from the primitive) that deserve their own
change rather than being smuggled into a refactor where nobody would review them.

---

### 2026-07-27 — The recycle bin merges in the database, not the service

**Decision.** `RecycleBinRepository` replaces three `findMany`s and a service-side merge-sort with one
`UNION ALL … ORDER BY (deleted_at DESC, id ASC) LIMIT`. TECH_DEBT #22's over-fetch half closed; its
other half — "the web shows only the first page" — was already fixed and the row was stale.

**Why now, given the row said "if it ever gets hot".** Because the one consumer pages the whole thing.
The recycle-bin screen uses `apiFetchAllPages`, following the cursor to the end, so reading
`3 × (limit + 1)` rows to return `limit` was not a cost paid once — it was paid per page, every time
the screen opened. That is a different calculation from the one the register recorded.

**Deliberately not done: indexes.** A partial `(organization_id, deleted_at DESC, id) WHERE deleted_at
IS NOT NULL` on all three tables would make this genuinely cheap, and it is the obvious next step —
but deleted rows are a small minority of each table and nobody has profiled this screen. Shipping
three indexes on reasoning alone, inside a refactor, is what CLAUDE.md §15 means by premature. It is
documented in the repository as the measure-first escalation.

> **Superseded 2026-08-18 (ADR-0096 D6).** The three indexes shipped, after the profiling this
> paragraph asked for: one screen open on the largest seeded organisation went **1,208 ms → 466 ms**
> at 8,773 deleted rows, and the expiry's idle scan **13–19 ms → 0.7–1.4 ms**. A fourth candidate
> index was **rejected** on the same measurement. Read the paragraph above as the reasoning that
> deferred them, not as the current state.

**Consequence.** The hand-written keyset is now ours to keep correct, so the e2e gained the case that
would break it: a cascade stamps a client, its project and its plan with **one** `deleted_at`, so
ordering falls entirely to the id tiebreaker and every page boundary lands mid-batch across three
different tables. It pages that one row at a time and checks the result matches the unpaged read.

---

### 2026-07-27 — A dialog closes only on its own close event

**Decision.** The `Dialog` primitive compares `event.target` to its own element before calling
`onClose`, for both `close` and `cancel`. TECH_DEBT #50 closed; the reopen-the-parent workaround
comes out of the share-links e2e, and a new `dialog.test.tsx` pins the nesting.

**Why it happened.** `close` does not bubble, so the nesting looked safe. But React listens at the
root in the **capture** phase, and capture reaches every ancestor on the way _down_ — bubbling or
not. The inner dialog's close was therefore delivered to the outer dialog's handler, and confirming
a share-link revoke or a baseline delete tore down the dialog that had launched the confirmation.

**Why in the primitive.** The alternative on the register was portalling `ConfirmDialog` outside the
parent's subtree. Comparing the target is smaller, needs no portal target or focus-restoration
rework, and fixes every nesting **inside `Dialog`** — including ones nobody has written yet — rather
than the two that had been noticed. `ConfirmDialog` is built on `Dialog`, so one guard covers both.

**Correction (same day).** That paragraph originally claimed the guard fixed "every nesting", full
stop. It did not: `Sheet` is a **second**, structurally identical native-`<dialog>` primitive, and it
did not get the guard. No consumer nests a dialog inside a `Sheet` today — the Project Explorer
drawer renders its dialogs as siblings of `{children}` — so the bug was latent rather than live, but
that avoidance is a convention, not a property of the primitive. Caught by the
accessibility-reviewer agent, which traced the claim instead of taking it. `Sheet` now carries the
same guard and a regression test **verified to fail without it**. The general lesson: "one guard
covers both" was true of the two components I was looking at, and the word "every" quietly extended
it to a third I had not.

**Consequence.** A dialog's `onClose` now means "this dialog closed", which is what every call site
already assumed. The regression test asserts the parent survives **and** that `onOuterClose` was
never called — the second half matters, because a parent that merely re-renders open would pass a
visual check while still firing its host's close side effects.

---

### 2026-07-27 — A list declares `order` only if it honours it

**Decision.** `order` comes off the shared `PaginationQueryDto` and moves onto `ListBaselinesQueryDto`,
the single list that actually reads it. Every other list keeps its fixed direction and stops
advertising a param it discards. `docs/API.md`'s pagination section and the three `@ApiOperation`
descriptions that apologised for the ignored param are updated to match. TECH_DEBT #19 closed.

**Why.** The param was in the base DTO, so it appeared in every list's OpenAPI while one endpoint
implemented it. A client sending `order=desc` got a `200` and the wrong page — the failure mode of a
documented no-op is that it looks exactly like success. The fixed directions themselves were never
the problem: a member roster reading oldest-first and a note thread reading newest-first are product
decisions, and both are right. Advertising the opposite is what was wrong.

The alternative — implementing `order` across all ~15 lists — was rejected as scope invented by the
bug rather than requested by anyone. A `(created_at, id)` keyset does reverse correctly when both
terms flip together (baselines proves it), so any list can opt in later by declaring `order` in its
own DTO. None currently needs to.

**Consequence.** Because the API rejects unknown query params (`forbidNonWhitelisted`), sending
`order` to a list that does not declare it is now a `422` instead of being ignored — accepted, and
the point: a wrong answer becomes a visible error. No SchedulePoint client sends it. The rule is
now enforceable by reading one DTO rather than by remembering a caveat.

---

### 2026-07-27 — `verify-template.sh` restores what was there, not what was committed

**Decision.** The template verifier no longer cleans up with `git checkout -- schema.prisma`. It
copies the schema to a temp file before appending the reference model, restores from that copy, and
verifies the restore with `cmp` — keeping the backup and naming its path if the restore ever fails.
It also refuses to start if `src/modules/reference` or `test/reference.e2e-spec.ts` already exists,
since cleanup deletes both unconditionally. TECH_DEBT #52 closed.

**Why.** `git checkout --` restores the _committed_ file, so running the verifier while a migration
was in progress silently discarded the uncommitted schema work — it did exactly that once during
ADR-0053 M1. CI never saw it because CI's tree is always committed, which is precisely what makes
this class of bug survive: the environment that would catch it is the one environment where it
cannot happen.

**Consequence.** The script is now safe on a dirty tree, which also makes it _useful_ on one —
checking that the template still compiles against an in-progress model is exactly when you want to
run it, and the old behaviour punished you for trying. Deliberately **not** taken: the alternative
of refusing to run while the schema is dirty. It would have prevented the data loss, but by
removing the capability rather than fixing it.

---

### 2026-07-27 — The Prisma datamodel stops describing indexes it cannot describe

**Decision.** `Activity` drops its `@@index([parentId])`. The database's index on that column has
always been the **partial** `idx_activities_parent_id … WHERE deleted_at IS NULL AND parent_id IS
NOT NULL`, created in raw SQL by the ADR-0038 migration. Prisma has no syntax for a partial index,
so the model-level declaration was never describing that object — it was declaring a **second,
full** index that no migration builds and no query needs. It is now documented in the model's
comment block only, which is what the later partial-index siblings (`resources.parent_id`,
`calendars.project_id`) already do. No runtime effect: the database is unchanged, and the index the
queries use was always the migrated one.

**Why now.** The drift was cosmetic in isolation but it cost us a gate. `prisma migrate diff
--exit-code` was non-zero on `main`, so the one command that can tell you "the datamodel and the
migrations have parted company" could not be trusted to mean anything. With the false positive gone
the check is wired into CI (`prisma:check-drift`, in the `e2e` job — it already has a freshly
migrated Postgres, so the check costs one command and no new service). TECH_DEBT #54 closed.

**Consequence.** Editing a model without writing the matching migration now fails CI instead of
surfacing as a surprise `prisma migrate dev` on the next contributor's machine. The check is blind
to everything Prisma cannot express — partial indexes and uniques, CHECK constraints, GiST EXCLUDE
constraints — which this repo uses heavily and by convention keeps in raw SQL. Those objects are
absent from **both** sides of the diff, so the gate neither validates nor trips on them; they stay
governed by review and the documenting model comments. The gate covers columns, types, tables,
relations and full indexes, which is where silent drift actually happens.

---

### 2026-07-27 — Toolbar labels are a policy, not a side-effect of priority

**Decision.** `ToolbarItem` gains `showLabel?: 'always' | 'auto' | 'never'` (default `'auto'`), and
the `Toolbar` primitive's render path reads **only** that — never `tier` (TECH_DEBT #61, now
closed). `tier` goes back to answering exactly one question: what demotes into `⋯` first.

`'auto'` is the behavioural half: the row labels its auto items only when it measurably has room,
recomputed from the container width on every resize. The measurement is deliberately taken **off
the layout tree** — a canvas `measureText`, memoised per font+string — because the obvious
implementation (render labels, measure, retract if they don't fit) is a feedback loop that a
`ResizeObserver` turns into a per-frame flip-flop. Costing labels against the container's width,
which does not change with what we render inside it, removes the cycle rather than damping it. A
32px promotion margin absorbs the estimate's error and stops labels toggling as a user drags a
window edge; where no 2D context exists the row stays icon-only, which is the pre-existing
behaviour. Promotion is all-or-nothing per row: a partially-labelled group reads as inconsistency
rather than as a response to width, and the M0 measurement found the rows sit decisively on one
side or the other (~0.1px of slack at 1280px, 760–1000px at 1680–1920px).

**Consequences.** Two registries now declare their intent explicitly: the TSLD bar's four primary
buttons (Early/Visual mode, Add, Recalculate) and every item in the floating selection-actions bar
pin `'always'`, since their names are the affordance. Everything else is `'auto'` and gains a label
on wide monitors that it never had before — the ~1000px of Row-2 slack at 1920px that M0 measured
and nothing consumed. `selection-actions.tsx`'s own comment used to gloss `tier: 1` as "(visible
labels)", which is the conflation stated out loud; it now says which property does which job.

**Decision.** M7 (tsld-toolbar-canvas-refinements, ADR-0056) ran the deferred specialist review
pass (ux/accessibility/component/performance) over the M2–M5 diff and folded its two blocking
findings before flipping the flag: (1) the M3 day/month gridline tokens measured ~1.1:1 contrast
against each other across all three themes — imperceptible, failing WCAG 1.4.1 — fixed by widening
the lightness/alpha separation (not introducing hue, so colour-blind reading is unaffected) rather
than a line-weight change, which would have inverted the day→month→year crispness/weight
hierarchy; (2) the M2 zoom ceiling (`MAX_PX_PER_DAY` 60 → 200) was reachable via wheel/pinch/button
zoom even with the flag off, contradicting the documented byte-for-byte parity contract — fixed by
threading the ceiling through every zoom-scale clamp (`clampPxPerDay`/`zoomAt`/`fitToContent`/
`stepZoom`/`zoomToPreset`) as a **required** parameter (mirroring the existing `presetOf`/
`isAtPreset` `width` pattern), with a new `LEGACY_MAX_PX_PER_DAY = 60` constant preserving the
pre-epic ceiling for the flag-off path. `VITE_CANVAS_TIME_AXIS` then flipped default-on and
ADR-0056 moved to Accepted.

**Consequences.** The flag-off rollback (`VITE_CANVAS_TIME_AXIS=false`) stays byte-for-byte the
pre-epic surface — confirmed by the full unit suite plus the existing counting-stub budget tests.
Two pre-existing test suites (`tsld-toolbar.test.tsx`'s flag-off registry, which now explicitly
pins `CANVAS_TIME_AXIS_ENABLED: false`; `TsldCanvas.test.tsx`/`TsldPanel.test.tsx`'s zoom-handle
round-trips) needed a realistic mocked container width, since jsdom's all-zero
`getBoundingClientRect` had let every range-anchored preset collapse to the same clamped scale — a
latent test-environment gap the default-on flip surfaced, not a product regression.

---

### 2026-07-27 — Header three-column grid: centred while it fits, filling when it does not

**Decision.** `HeaderContents` (feature-spec.md §4.9, tsld-toolbar-canvas-refinements M6, ADR-0056)
became a `grid-cols-[minmax(0,1fr)_minmax(0,auto)_minmax(0,1fr)]` grid instead of a flex row with
`flex-1`/`ml-auto`, so the org switcher + nav sit at the true midpoint between the brand and the
account chip rather than merely absorbing whatever space the edges leave. The contract: **centred
while it fits, filling when it does not** — `min-w-0` on every cell plus the nav's own
`overflow-x-auto` means a long org name or a crowded nav scrolls internally rather than pushing the
account chip off-screen or breaking the grid layout. The org switcher itself gained a
`max-w-[12rem]` + `truncate` cap (a new optional `className` prop) so an unusually long
organisation name shifts the centre point by a bounded amount rather than an unbounded one.

DOM order (drawer → brand → org switcher → nav → account) is unchanged from the previous flex
markup — no `order-*`, no absolute positioning — so the pinned tab order (`e2e-designed-chrome`'s
tab-order journey) holds by construction; both `AppHeader` (flag-off shell) and `AppHeaderRow`
(the `VITE_DESIGNED_CHROME` band row) render the identical inner grid, with only their own
height/measure-cap wrapper classes differing. Verified visually at 1280/1440/1920px, with and
without the drawer button, and with a deliberately long org name, in both flag states of
`VITE_DESIGNED_CHROME`.

**Consequences.** Unflagged, independent of `VITE_CANVAS_TIME_AXIS` and every other milestone in
the epic. No behavioural change — same links, same roles, same tab order — only the layout
mechanism moved from flex-grow/margin-auto to a grid.

---

### 2026-07-20 — TSLD canvas nav (Stage B review): Isolate split-button + visible conflict chip

**Decision.** Folding the Stage-B specialist-review findings for the canvas-nav slice (spec
`docs/specs/canvas-nav/`, `VITE_CANVAS_NAV`, still default-off pending M4) settled two interaction
choices worth recording:

- **Isolate is a toggle-with-mode split button, not a plain menu-button.** The main button carries
  `aria-pressed` and directly **starts/exits** isolation (off → the current/last mode; pressed → exit);
  a separate chevron opens the Full / Driving / Stop menu (ArrowDown/Up on the main button is the
  keyboard equivalent). This deviates deliberately from the sibling menu-buttons (Colour-by omits
  `aria-pressed`) so a pressed button exits rather than re-opening the menu — the comment on
  `IsolateControl` pins the intent so a later refactor doesn't "align" it away.
- **Next-conflict surfaces a VISIBLE `role="status"` chip** ("Conflict 2 of 5 · constraint conflict")
  beside the button, since 4 of the 5 flag types have no on-canvas badge; the polite full announcement is
  kept. The chip is a **presentational** registry item (never a roving stop, self-hides unless a conflict
  is being cycled), and Next-conflict has **no** Visual-mode gate — its flags occur in Early mode too.

**Why.** Addresses the ux/a11y review (dead-end pressed toggle; reason invisible to sighted planners)
without a new architectural boundary. **Consequences.** Frontend-only; the CPM engine + recalc parity
gate are untouched, and flag-off stays byte-for-byte today's toolbar/canvas/a11y tree.

### 2026-07-19 — TSLD canvas insight lenses: client render state, not an ADR

**Decision.** The three canvas insight lenses (Filter/Colour-by/Baseline overlay, spec
`docs/specs/canvas-lenses/`) are **client render state layered on the existing canvas** (ADR-0026)
and the toolbar registry (ADR-0031) — no new architectural boundary — so they get this log entry
rather than an ADR. Two sub-decisions recorded here:

- **Colour-by taxonomy (v1).** Three modes — **Criticality** (default; byte-for-byte today's fills),
  **Total-float bucket** (`critical ≤0 / low 1–5 / medium 6–20 / high >20`, null → neutral), and **WBS
  group** (deterministic first-appearance id→palette cycle). Driving-resource colouring is deferred
  (needs `VITE_RESOURCES`); the colour machinery is mode-generic so it drops in additively. Every mode
  keeps the critical outline + a text Legend (never colour-only, WCAG 1.4.1), and pairs each band with a
  contrast-safe label ink (≥4.5:1 both themes) via `TsldScene.barInk`.

- **Scene lens-layer contract.** The lenses extend `TsldScene` with **optional, default-absent**
  fields — `dimmedIds` / `barFill` / `barInk` / `baselineGhosts` — so the flag-off / no-lens-active paint
  is byte-for-byte identical (proven by the paint-parity test). Ghost geometry reuses the shipped
  `useBaselineVariance` rows (no new fetch) and is culled by `visibleIds` like the live-bar layer. Lens
  fills + the Legend re-resolve on a theme switch via a shared `useThemeVersion` hook.

**Why.** Reuses shipped data + the established toolbar/scene seams; keeps the CPM engine and its recalc
parity gate untouched. **Consequences.** Behind `VITE_CANVAS_LENSES` (on by default 2026-07-19);
`=false` restores the placeholders + today's paint. Driving-resource is a tracked fast-follow.

### 2026-07-19 — Auto-deploy via an opt-in, host-side Watchtower pull (ADR-0047)

**Decision.** Close the "shipped but not live" gap (TECH_DEBT #29) with an **opt-in**
[Watchtower](https://containrrr.dev/watchtower/) service shipped **dormant** in
`docker-compose.release.yml` behind a compose `autodeploy` profile. It polls GHCR and
pulls + recreates **only the label-enabled** `web`/`api` containers (never `db` or itself)
on a moved `:latest`, reusing the host's `docker login ghcr.io` credentials via a mounted
read-only Docker config; the API self-migrates on recreate (ADR-0018), so the pull is the
whole deploy. `WATCHTOWER_MONITOR_ONLY` offers notify-without-update (a manual gate).

**Why.** The production topology is a self-hosted Dockge stack behind NPM + Cloudflare
tracking `:latest`; the host isn't publicly reachable and the images are private. A
host-side poll needs no inbound exposure and no CI-held host credentials — unlike a GHCR
webhook-receiver (custom endpoint on a non-public host) or a CI-side SSH deploy (long-lived
host creds as CI secrets), both rejected. Dormant/opt-in keeps auto-deploy a deliberate,
per-host operator choice (auto-deploy to prod is outward-facing).

**Consequences.** A release reaches an opted-in host within one poll interval; the manual
`pull && up -d` and monitor-only both remain available. Watchtower needs the Docker socket
(root-equivalent) — accepted, and the reason it is label-scoped and dormant. Rollback is
unchanged (pin the previous version tag). Full runbook in `docs/DEPLOYMENT.md` → "Automatic
redeploy (Watchtower, opt-in)".

---

### 2026-07-19 — Notes: polymorphic single table, `plan_id` on every note, fail-closed parent CHECK (ADR-0046)

**Decision.** Threaded notes are a **single polymorphic `notes` table** (ADR-0046), not
per-entity tables: a `NoteEntityType` discriminator (`PLAN`/`ACTIVITY`; `CLIENT`/`PROJECT`
reserved) + nullable typed parent FKs (`plan_id`, `activity_id`) + a raw-SQL CHECK
`ck_notes_exactly_one_parent` written as `CASE entity_type … ELSE false` so a future enum value
inserted before its CHECK branch **fails closed** (never silently unenforced). A **denormalised
`plan_id` on every note** (an activity note carries its activity's `plan_id`) doubles as the
PLAN-note parent pointer (the `Activity` precedent) **and** the cascade key, so the
`HierarchyLifecycleService` plan-cascade is one join-free `updateMany WHERE plan_id IN (…)` with
no double-count; restore rides the parent's `delete_batch_id` with **no endpoint guard** (a note
has exactly one parent — the `activity_steps` precedent, unlike a dependency's two endpoints).

**Why.** The locked requirement is "drop client/project in later with no rework" — a polymorphic
table extends via a nullable column + one CHECK branch + one cascade sweep, where per-entity
tables would fork the module/table/component/cascade per type. Typed FKs (not a bare
`entity_id`) keep real referential integrity.

**Consequences.** `plan_id` does double duty (parent + scope) — documented, not to be "fixed"
into two columns; it goes nullable via a safe expand-only ALTER only when a parent-less
client/project note lands. Body is plain text 1–5000 (`ck_notes_body_length` backstop). The CPM
engine is untouched (notes are non-scheduling; migration is byte-parity). Author-ownership on
edit/delete, `updated_by` on edit, optimistic-`version` 409, and copy-scope-from-parent are
**service-layer** invariants the DB cannot enforce (M2). Full ADR: `docs/adr/0046-polymorphic-entity-notes.md`.

### 2026-07-17 — L1 resource-levelling schema: `leveling_priority` is nullable (NULL = unset), not defaulted

**Decision.** The client-settable levelling tie-break `activities.leveling_priority` (ADR-0041 §1,
lower = higher priority) is stored **`INT?` — NULLABLE with NO default**, where **NULL = unset** (the
planner has expressed no priority preference). The engine defines NULL ordering: **NULL sorts last /
neutral**, after every explicit integer (documented as ADR-0035 §28). The engine-owned leveled overlay
follows the established engine-column precedents: `leveled_start`/`leveled_finish` are `DATE?` mirroring
`early_start`/`early_finish`; `leveling_delay_minutes` is `INT?` (NULL = "not yet levelled") mirroring the
nullable engine ints `total_float`/`free_float`/`visual_drift_days`; `leveling_window_exceeded` and
`self_over_allocated` are `BOOLEAN NOT NULL DEFAULT false` mirroring `constraint_violated`/
`resource_driver_missing`. `resources.max_units_per_hour` is `DECIMAL(18,4)?` with **NULL = uncapped**
and a nullable-safe `>= 0` CHECK (N21). The two plan flags are `BOOLEAN NOT NULL DEFAULT false`.

**Why.** A `DEFAULT` on `leveling_priority` was deliberately rejected: since lower = higher, a `DEFAULT 0`
would silently make every existing activity **top priority**, and any other constant is an arbitrary
sentinel — either way conflating "no preference" with a real priority value. Nullable-no-default is the
optional-Planner-input precedent already set by `expected_finish`/`visual_start` (vs the always-present
`lane_index`/`schedule_as_late_as_possible` zero/false defaults), keeps the add metadata-only (no backfill),
and lets the engine own NULL ordering in one documented place. NULL `max_units_per_hour` = uncapped is the
parity-preserving default (an uncapped resource is never over-allocated, so the levelling pass has nothing
to resolve and the default recalc stays byte-identical); a `DEFAULT 0` would mean "zero capacity" and
silently over-allocate every existing resource. No plan-level count columns were added: the over-allocation
counts are computed in the schedule summary at read time, exactly like `constraintViolationCount`.

**Consequences.** L1 is fully additive and dark — nothing reads the new columns until the L2 engine pass
lands, and the migration replays clean (verified: `migrate deploy` + an empty schema diff apart from the
pre-existing `parent_id` partial-index declaration drift, and the N21 CHECK rejects a negative
`max_units_per_hour` while accepting NULL and 0). ADR-0035 gains a §28 (levelling semantics, incl. the
NULL-priority ordering) + N21, Accepted with the L3 conformance rung. `@repo/types`/DTOs (L1 later task)
must keep `leveling_priority` nullable and omit the engine-owned leveled columns from write DTOs.

### 2026-07-16 — M4-F8 duplicate-relationship policy: reject per-(pair, type), not per-pair

**Decision.** The "duplicate relationship is rejected" contract (ADR-0035 §13, N04) is scoped to an
**exact duplicate — the same ordered predecessor→successor pair _and_ the same relationship type**,
enforced by the write-path partial-unique index `uq_dependencies_pred_succ_type`. A **different-type**
relationship between the same pair (an FS **and** an SS) is **permitted**. A second FS on an existing
A→B FS is rejected `409 DUPLICATE_DEPENDENCY`; an SS on that pair is allowed (`201`).

**Why.** The fixture's N04 wording ("only one relationship per pair") was a simplification. P6 permits
one relationship of **each of the four types** between a pair, and the FS+SS **ladder**/overlap is a
standard construction technique (start B a bit after A starts, finish B a bit after A finishes) we
deliberately keep. N04's actual intent — never silently dedupe, always reject a _true_ duplicate — is
fully satisfied by per-(pair, type) uniqueness, so no destructive per-pair migration is warranted.

**Consequences.** ADR-0035 §13 gains an M4-F8 amendment paragraph; the CAPABILITY_MATRIX N04 and
section-1 topology rows flip to ✅. The behaviour already shipped with the dependency write-path — the
existing `test/dependencies.e2e-spec.ts` case (dup FS → 409, SS on the same pair → 201) is the
regression guard; the conformance N04 case points to it rather than duplicating the assertion.

### 2026-07-16 — M2 recalc modes: finish-side float + Actual-Dates = max(data date, actual start)

**Decision.** Two semantics for M2 progress ingestion (ADR-0035 §1):

1. **Total float is measured on the finish side** — `workingTimeBetween(earlyFinish, lateFinish)` on
   the activity's own calendar, replacing the previous start-side `lateStart − earlyStart`. For an
   **unprogressed** activity the two spans are equal (byte-identical goldens), but for a **progressed**
   activity the early-start-to-early-finish span is the _remaining_ work, so only the finish side
   reports float on the work that's left.
2. **Actual Dates mode** schedules an in-progress activity's remaining from **`max(data date, actual
start)`** (dropping all predecessor logic). Because N07 forbids an actual after the data date, the
   actual start is always ≤ the data date, so Actual Dates **coincides with Progress Override for the
   fixture's past-dated actuals** (S04 differs from S01 but equals S03 here). The two modes diverge
   only for a future actual start — an engine-level case the boundary rejects.

**Why.** Finish-side float is the P6 meaning for progressed work and is provably parity-preserving for
the planned case. Scheduling remaining from the actual start (rather than into the past) is the only
physically-sensible "actuals never move" reading; there is **no external oracle** (ADR-0034), so this is
SchedulePoint's documented golden and may be revised if a specific P6 behaviour is later required.

**Consequences.** S02/S03/S04 are runnable conformance differentials; S03 ≠ S02 is the definitive
retained-vs-override discriminator. Suspend/resume (ADR-0035 §4) is the one M2 clause still open.

### 2026-07-16 — M5 per-activity calendars: float on the activity's own calendar; activity → plan → 24/7 resolution

**Decision.** With per-activity calendars (ADR-0037), two semantics are locked:

1. **Total float** is measured on the **activity's own** calendar
   (`activityCalendar.workingTimeBetween(earlyStart, lateStart)`), not the plan calendar — matching
   P6 / ADR-0035. It is identical to today when an activity inherits the plan calendar, and changes
   the meaning of the day-denominated `total_float` column only for **mixed-calendar** plans.
2. **Calendar resolution order** is `activity.calendarId → plan.calendarId → null (all-days-work)`.
   A null activity calendar inherits the plan default; a null plan calendar is 24/7.

**Why.** Float in the activity's own working time is what a planner on that crew's calendar expects
("3 days of slack" = 3 of _their_ working days). Inheritance keeps the common case zero-config and the
all-inherit path byte-identical (the golden-suite parity gate). Both are the least-surprising choices
and match the P6 model the conformance fixture benchmarks against.

**Consequences.** The engine moved to an absolute-instant axis (ADR-0037) so the two calendars can
coexist. S05 (successor-calendar lag) became a runnable conformance differential; the per-relationship
lag-calendar capability row is now ✅. Resource calendars / LOE / WBS-summary remain separate M5-epic
rungs. Window-only calendars (turnaround/crane-hire) are honoured per-activity only once in-window
placement lands (an M5-epic edge case) — the conformance adapter keeps those on the plan calendar and
notes it, never silently mis-scheduling.

### 2026-07-15 — M3 lag-calendar scope: only the 24-Hour half is a differential (setting-sensitive → M5)

**Decision.** M3 (per-relationship lag calendars, ADR-0036 §6) realises **only the 24-Hour
(elapsed) lag calendar** as a runnable conformance differential. The fixture's
`lag_calendar_setting_sensitive` case (scenario S05, Predecessor-vs-Successor) is **re-scoped to
M5**, correcting the M3 acceptance in the implementation plan.

**Why.** S05 needs the predecessor and successor to schedule on **different** calendars for the
lag-calendar setting to change any date — i.e. per-**activity** calendars, which ADR-0024
deferred to M5. In M3 all activities schedule on the single plan calendar, so `PREDECESSOR`,
`SUCCESSOR` and `PROJECT_DEFAULT` all resolve to the same calendar; only `TWENTY_FOUR_HOUR`
(elapsed time) is behaviourally distinct. Claiming S05 in M3 would be a false differential (its
output can't differ from S01). The product owner approved landing all four enum options now
(Pred/Succ forward-wired, honest microcopy) with only 24-Hour asserted.

**Consequences.** The capability-matrix "Per-relationship lag calendar" row is **🟡** (24-Hour ✓,
setting-sensitive → M5); scenario **S06** is a runnable differential (`resultsDiffer(S06, S01)`),
**S05** stays `todo` → M5. The lag DTO/enum surface is complete now, so M5 adds no new API
surface — it only makes Pred/Succ resolve to distinct per-activity calendars. Engine detail: the
lag `applyLag` anchor→instant conversion is START/FINISH-aware (ADR-0023) so the forward/backward
walks invert across a non-working gap (no spurious negative float); undefined lag calendar stays
the literal `anchor + lag` fast path, so the golden suite is byte-identical.

### 2026-07-13 — On-canvas TSLD activity labels (extension within ADR-0026 D1)

**Decision.** The TSLD canvas now draws each activity's label (`{code} {name} · {n}d`) directly
on the diagram (spec `docs/specs/tsld-activity-labels.md`), realising the on-canvas text ADR-0026
D1 named-and-budgeted ("text is the dominant cost, and is budgeted") and deferred. It is an
**extension within ADR-0026 — no new ADR** (ui-architect confirmed: it changes no
coordinate/viewport/state/interaction/a11y decision, adds no dependency or data model, and the
DOM-overlay alternative is the very option ADR-0026 rejected). Key choices:

- **Canvas `fillText`, not a DOM overlay.** Activity labels have independent x's, move on both
  axes, and are far more numerous than the ruler's pooled labels (whose one-`translateX`/frame
  trick doesn't generalise) — canvas text folds into the single O(visible) base-layer repaint.
- **One shared identity builder.** `activityLabel(a)` (`code name`) in `render/a11y.ts` feeds
  `describeActivity`, `chainNeighbour`, **and** the bar label (`activityBarLabel` = identity +
  ` · Nd`), so the visible label and the accessible name never disagree on _which_ activity a bar
  is (WCAG 2.5.3). Duration is supplementary visual detail; the identity stays the shared prefix.
- **Adaptive placement, culled + LOD-gated.** Inside a wide-enough bar (truncated + ellipsised to
  fit — no clip needed), beside a short bar/milestone when the same-lane neighbour leaves room,
  else suppressed; hidden below `LABEL_MIN_PX_PER_DAY`. The visible set is bucketed by lane and
  x-sorted **once per frame** (O(v log v)) for the beside-neighbour x — never a per-label scan.
- **Contrast by paired tokens.** Inside text uses each fill's `*-foreground` token
  (`--color-primary/destructive/warning-foreground`); beside text uses `--color-foreground`. A
  new `render/measure.ts` memoises `measureText` widths (font-stable, keyed by text) so a label
  measures at most once ever.

**Consequences.** A sixth **"Labels"** view toggle (default on) joins the five existing ones; the
render model gains a pre-built `label: string` at the `to-render-model.ts` seam (stays enum-free).
The four label text tokens are recorded in `docs/DESIGN_SYSTEM.md`. Perf re-verified honestly on
the ADR-0026 real-Chromium spike **after correcting its label path** (the harness had drawn a bare
`fillText` on 2–6-char labels — it never exercised truncation, the width cache, or lane placement;
it now measures realistic `{code} {name} · {n}d` labels through the same code the painter runs):
**p95 9.4ms draw at 2,000 activities** (median 6ms), versus a **3.6ms** labels-off baseline in the
same harness — comfortably inside the ADR-0026 60fps CPU draw budget (≤16ms) with ~40% headroom.
(The earlier "3.9ms" figure was the labels-off draw mislabelled as with-labels; it is corrected
here.) The painter also computes each visible activity's screen rect **once per frame** (shared by
the bar/label/selection layers) to keep that headroom. No backend, schema, or auth change.
Single-locale LTR text is a documented v1 limitation (the shared builder is the future bidi/locale
seam).

### 2026-07-12 — Navigator in-tree CRUD: `Menu` primitive + shell-layer coordinator seam (ADR-0029 Phase 2)

**Decision.** In-tree create/rename/delete for the Project Explorer (ADR-0029's
named Phase 2, spec `docs/specs/navigator-in-tree-crud.md`) is built as an
**extension within ADR-0029 — no new ADR** — introducing two reusable pieces:
(1) a hand-rolled **`Menu`/`MenuItem`** design-system primitive
(`apps/web/src/components/ui/menu.tsx`) implementing the WAI-ARIA APG "Menu Button"
pattern on semantic HTML (portal-rendered, roving focus, Esc/click-away/Tab
dismissal, focus-return to the trigger) — **no new npm dependency**, mirroring the
`Dialog` focus conventions; and (2) a **`NavigatorCrud` coordinator** in the
composition layer (`apps/web/src/components/layout/navigator/`) that owns the
create/rename/delete dialogs and mutations. The shared tree emits CRUD **intents**
through a feature-local `NavigatorCrudContext` seam, so `features/navigator` never
imports a sibling feature (the coordinator is the single place that imports
clients/projects/plans) — honouring "features → shared, never sideways".

**Why.** The read-only navigator (Phase 1) forced writers out to a management page
and back to shape the hierarchy — the exact context-loss the navigator exists to
remove. ADR-0029 pre-designed the RBAC seam and explicitly named context-menu CRUD,
and this adds **no endpoint, data-model, or cross-cutting-standard change** (it
reuses the existing endpoints, form dialogs, `ConfirmDialog` cascade copy, mutation
hooks, optimistic locking, and soft-delete/Recently-Deleted flow), so it does not
clear the ADR bar. The only genuinely new artifact is the `Menu` primitive, hence
this log entry + its addition to the component inventory.

**Consequences.** Expansion state was **lifted to the shell** (shared by both rails
and the coordinator) so a freshly-created child can be revealed via `expandPath`;
selection remains a pure projection of the URL (ADR-0029), so a new **plan**
navigates (deep-link reveal selects it) while new **folders** are revealed by
expansion, not force-selected. Ships behind `VITE_NAV_TREE_CRUD` (off by default)
and additionally gated by write RBAC. Playwright journeys + the default-on flip
land as a separate, clearly-scoped follow-up once every a11y/journey gate is green.

### 2026-07-10 — Activity dependencies: `dependency:*` permission set + link cascade behaviour

**Decision.** For the M4 dependencies slice (ADR-0021, spec
`docs/specs/activity-dependencies.md`): (1) authorise logic edits with a **new
`dependency:*` permission namespace** — `dependency:read` granted to every member
(alongside the other `*:read`), `dependency:create/update/delete` to **Planner +
Org Admin only** (the same "hierarchy write" rule; deliberately **not**
Contributor). (2) When an activity (or an ancestor plan/project/client) is
soft-deleted, its **incident/contained dependencies are soft-deleted in the same
`delete_batch_id`** and reactivated on restore — but restore is **endpoint-guarded**:
a link is only reactivated when **both** its endpoints are active, so a link whose
other end was separately deleted stays soft-deleted (a bounded, documented edge
case). A directly-deleted dependency gets its own fresh batch and has **no
standalone restore endpoint** in this slice.

**Why.** A distinct `dependency:*` set keeps authorisation and audit legible
("who may edit the network" is separate from "who may edit an activity") and is
future-guest-friendly, at the cost of four extra permission codes — cheap. Folding
links into the existing cascade batch keeps delete/restore symmetric with the rest
of the hierarchy (one batch id, one transaction) rather than inventing a second
mechanism; the endpoint-guard prevents a restore from resurrecting a link to an
activity that no longer exists.

**Consequences.** `HIERARCHY_READ`/`HIERARCHY_WRITE` in
`apps/api/src/common/auth/org-permissions.ts` carry the new codes (unit-tested:
Contributor gets `dependency:read` only). The shared `HierarchyLifecycleService`
gains a `dependency` leaf and link-aware cascade/restore (A3) — touching
already-shipped M3 code, so it ships with full M3 regression coverage. These two
choices are recorded here rather than as ADRs (the DAG invariant, which _is_
cross-cutting, is ADR-0021); promote them if a reviewer judges them broadly
load-bearing.

### 2026-07-10 — Activity progress: dedicated endpoint, derived status, paired-constraint invariant

**Decision.** An activity's **progress** (percent complete + actual start/finish)
is reported through a dedicated `PATCH .../activities/:id/progress` endpoint that
requires only `activity:update_progress` (Contributor upward), separate from the
Planner-only `activity:update` that changes logic/definition. `status`
(`NOT_STARTED/IN_PROGRESS/COMPLETE`) is **not** client-settable — it is derived
server-side: a finish date (or 100%) → COMPLETE, a start date (or any %) →
IN_PROGRESS, else NOT_STARTED. Actual dates may be cleared with `null`; an actual
finish requires an actual start and cannot precede it (422). The definition
endpoints never accept progress or CPM-output fields, and this endpoint never
accepts definition fields.

**Why.** The brief's role model gives a **Contributor** the ability to record
progress without editing the schedule's logic — this endpoint + permission is the
first concrete realisation of that split (the first capability separating
Contributor from Viewer). Deriving `status` from the measurable numbers makes a
contradictory state (e.g. `COMPLETE` at 20%) unrepresentable, so clients send one
signal (%/dates) rather than two that can disagree. Using the actual-start signal —
not only the percentage — lets an activity be _in progress at 0%_ (started, no
measurable work yet), which construction planning needs.

**Consequences.** `UpdateActivityProgressDto` carries only `percentComplete`,
`actualStart`, `actualFinish`, `version`. The constraint type/date pairing is
enforced on key-presence in the service **and** by a DB `CHECK`
(`ck_activities_constraint_pair`) as defence-in-depth. The web progress editor
(C2) gates on `activity:update_progress` and shows the derived status read-only.

### 2026-07-10 — Recycle bin: one org-scoped `/deleted` endpoint over a keyset-merged union

**Decision.** Surface the hierarchy's soft-deleted rows through a single
org-scoped endpoint, `GET /organizations/:orgSlug/deleted`, that returns
clients, projects and plans together as a discriminated `DeletedHierarchyItem`
list (`kind`, `id`, `name`, `deletedAt`, `canRestore`), newest-deleted first and
cursor-paginated. It lists **every** soft-deleted row (not just batch roots) and
marks `canRestore = false` when an ancestor is still deleted, so the UI can show
the whole removed subtree and steer the user to restore the parent first
(surfacing the top-down `PARENT_DELETED` invariant without a failed request).
Reading it needs `client:read` (any member, consistent with the active-list
reads); restore keeps its existing per-entity, writer-only endpoints
(`POST .../{id}/restore`). Pagination is keyset over the union: each table is
queried for its own top `limit + 1` by `(deletedAt desc, id asc)` and the
service merge-sorts and slices; the id tiebreaker gives a total order across the
three tables (uuids are globally unique) and keeps a single cascade batch — which
shares one `deletedAt` — deterministically ordered and safe to page.

> **Amended 2026-08-18 (ADR-0096).** Two things above are no longer the shape. Each item now also
> carries `deleteBatchId` and `blockedBy`, and `meta` carries `retentionDays`/`retentionActive`; see
> `docs/API.md`, which is where this endpoint is documented rather than here. And the steering has
> **inverted**: the response still lists every soft-deleted row, but the client groups them by
> `deleteBatchId` and shows one row per deletion, because "restore the parent first" describes work
> the product already does — a cascade restore is keyed on that batch. The only case that still
> needs the message is a blocker in a _different_ batch, which is why `blockedBy` carries its own
> batch id rather than only a name.

**Why.** The "recently deleted" screen is one unified, deletion-time-ordered view
with a per-row restore action; a combined endpoint serves it in one request and
centralises the parent-active (`canRestore`) computation server-side, rather than
making the client fan out to three per-entity `?deleted=true` lists and merge
three cursors. Reusing the existing per-entity restore endpoints avoids a second
way to restore. This resolves the deleted-list shape deferred in the hierarchy
plan (`docs/plans/hierarchy-crud.md`, Task E3 / risk row).

**Consequences.** The `order` query param is accepted but ignored (the list is
inherently newest-first) — the same repo-wide pattern already tracked as
[TECH_DEBT.md](TECH_DEBT.md) #19, now showing up in a new place rather than a
one-off exception. The endpoint over-fetches up to `3 × (limit + 1)` rows per
page — fine for the bounded recycle-bin set; if it ever grows hot, a raw
`UNION ALL` keyset query is the next step (TECH_DEBT.md #22). No new ADR: it
composes existing patterns (org scope resolver, `{ data, meta }` envelope,
soft-delete, RBAC) without changing a cross-cutting standard.

---

### 2026-07-09 — Hierarchy: denormalised org id + cascade soft-delete via a batch id

**Decision.** For the Client → Project → Plan hierarchy (and every descendant
table that follows it): (1) **denormalise `organization_id`** onto Project and
Plan — copied from the parent inside the create transaction, never from client
input — in addition to the parent FK; (2) implement delete as a **cascade soft
delete stamped with a shared `delete_batch_id`**, done in the service layer
inside one transaction (parent FKs stay `ON DELETE RESTRICT`), so restoring a
row restores exactly the batch it was deleted with. Restore is **top-down**:
a row can only be restored while its parent is active (`PARENT_DELETED`
otherwise). Both mechanics live in one shared `HierarchyLifecycleService`.

**Why.** Denormalised org id makes every scope/IDOR check and org-scoped query a
single indexed-column filter with no 2–3 table join (the invariant "a child's
org equals its parent's" is enforced in code). A batch id gives symmetric,
one-click cascade restore that matches the brief's soft-delete/restore-for-
planners intent and 90-day retention, without a DB cascade that would hard-delete.

**Consequences.** Recorded in [DATABASE.md](DATABASE.md) (schema, indexes) and
carried by ADR-0008/0012/0016 unchanged (no new ADR). If a second consumer
copies the cascade helper (e.g. the Activities slice), promote both conventions
to a short ADR then. The partial `delete_batch_id` indexes and the shared helper
are the enforcement points.

---

### 2026-07-09 — Web walking skeleton: code-based routing + a tsconfig-extends workaround

**Decision.** For the first web slice, define the TanStack Router route tree in
**code** (`createRoute`/`createRouter` in `apps/web/src/app/router.tsx`) rather
than the file-based route generator that `docs/FRONTEND_ARCHITECTURE.md` names as
the default. Separately, `apps/web/tsconfig.json` extends the shared preset via a
**direct relative path** (`../../packages/config/tsconfig/react.json`) instead of
the `@repo/config` package name.

**Why.** (1) The repo's `web` build is `tsc --noEmit && vite build`; the
file-based generator emits `routeTree.gen.ts` at dev/build time, which would need
to exist before the typecheck step — fragile in a clean CI checkout. Code-based
routing is first-class in TanStack Router, fully type-safe, and needs no codegen
step, keeping the build deterministic. (2) Vite's rolldown transform does not
resolve tsconfig `extends` through pnpm's `node_modules` symlink, so the preset's
own relative `extends` chain mis-resolved; a direct relative path resolves on real
paths for both `tsc` and the bundler.

**Consequences.** Routes are registered centrally; screen components live in
`routes/` and are wired in `app/router.tsx`. Migrating to file-based routing later
is mechanical (move each route object into a file) and can be revisited if the
route count grows. The tsconfig deviation is localised to `apps/web` and
documented inline.

---

### 2026-07-09 — Generalise the repository into a domain-neutral base ("Blank App")

**Decision.** Repurpose this repository from the Bills product into **Blank App**,
a reusable, domain-neutral starter to base future applications on. Renamed the
workspace (`bills` → `blank-app`) and the package scope (`@bills/*` → `@repo/*`),
generalised the resource-scoping model from "household" to "organisation", and
replaced product-specific docs (README, ROADMAP, BACKLOG, worked example) and
guidance with neutral equivalents. Domain assumptions (e.g. money-as-minor-units)
are now framed as **conditional** guidance rather than baked-in rules.

**Why.** The same production-grade foundation — tooling, CI/CD, containers,
architecture, standards, delivery process, agents, and the canonical feature
template — is valuable across many applications, not just one product. A clean
base avoids re-inventing it per project and keeps the quality bar consistent.

**Consequences.** No application/domain code exists; the schema has no models.
Starting a real app means replacing the product-facing docs and building the
first feature from the reference template (`docs/REFERENCE_FEATURE.md`). The
`@repo/*` scope is a convention teams may rename per fork.

---

### 2026-07-09 — Establish a formal delivery process for features

**Decision.** Introduce [`docs/PROCESS.md`](PROCESS.md): every new requirement
goes through business understanding → functional requirements → technical
analysis → solution design → implementation planning, is approved, and only then
implemented. Added feature-spec / implementation-plan templates, a worked
example, a Definition of Ready/Done (Feature Completion Criteria), and a
`feature-analyst` agent; wired the criteria into the PR template and CLAUDE.md.

**Why.** Prevent idea→code shortcuts; ensure every feature is understood,
designed, reviewed, and shipped to the same bar; make the method repeatable and
discoverable for humans and AI assistants.

**Consequences.** Slightly more up-front work per feature, repaid in fewer
reworks and clearer history. The process itself is versioned and evolves via
normal doc updates (and an ADR if it changes architecturally).

---

### 2026-07-08 — Adopt the requested stack for the foundation

**Decision.** Build the repository foundation around Turborepo + pnpm, React +
Vite (Tailwind v4 / shadcn/ui / Lucide), NestJS, PostgreSQL + Prisma, REST +
OpenAPI, Better Auth, Vitest/Supertest/Playwright, Docker + GHCR, GitHub
Actions, and SemVer via Conventional Commits + Changesets.

**Why.** A cohesive, TypeScript-end-to-end stack with strong typing, mature
tooling, and good local/CI ergonomics; matches the product's needs and the
team's direction.

**Consequences.** Established the monorepo layout, shared config/types packages,
and all tooling. Recorded the weightier choices as ADR-0002 (monorepo) and
ADR-0003 (auth).

---

### 2026-07-08 — Money stored as integer minor units

**Decision.** Represent monetary amounts as integers in minor units (e.g.
pence) with an explicit currency code; never floating point.

**Why.** Avoids binary floating-point rounding errors in sensitive data.

**Consequences.** DTOs, Prisma models, and UI formatting must follow this;
documented in [API.md](API.md) and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

---

### 2026-07-08 — Defer hosting-platform choice

**Decision.** Keep deployment platform-neutral for now (container-first) and
decide the concrete host later.

**Why.** Insufficient information at the foundation stage; premature lock-in is
costly.

**Consequences.** Tracked in [TECH_DEBT.md](TECH_DEBT.md) and the
[roadmap](ROADMAP.md); `docker-publish` targets GHCR so any container platform
can consume the images.

---

### 2026-07-11 — TSLD editing gesture-routing policy (M2)

**Decision.** On-canvas editing uses **one explicit "Add activity" mode** plus
**hit-zone routing** for everything else inside the default Select mode: empty
canvas → pan (M1, unchanged), bar body → reposition, bar end grab-zone →
dependency-draw, click → select. Only create-by-drag genuinely competes with pan,
so only it gets a mode toggle.

**Why.** Smallest mode surface, zero regression to the M1 pan/zoom path, and
discoverable affordances — see `docs/archive/design/tsld-m2-editing.md` §1 and ADR-0026 D5.

**Consequences.** Hit classification is a pure `classifyHit` helper shared by paint
and pointer so they can't diverge; the gesture machine is a pure reducer. Revisit
if a fuller tool palette proves more discoverable.

### 2026-07-11 — Interim TSLD editing concurrency posture (M2)

**Decision.** Until a plan edit-lock exists, on-canvas editing ships **behind the
`VITE_TSLD_EDITING` flag (off by default)** and relies on **optimistic-locking
`version` 409s surfaced as a non-destructive conflict banner** — never a silent
overwrite.

**Why.** No edit-lock yet; the flag + version-409 banner is the safe interim path
(`docs/archive/design/tsld-m2-editing.md` §3; plan risk "Editing ships before the edit-lock").

**Consequences.** Editing is dark in the default build. The lock (or hardened
concurrency) is the prerequisite to enabling the flag; tracked on the TSLD roadmap.

### 2026-07-11 — Defer client-side link legality pre-check (M2 Slice 2.3)

**Decision.** On-canvas dependency-draw highlights **any** other activity as a drop
target during the rubber-band; it does **not** yet run a client-side cycle/duplicate
**pre-check** to ring only _legal_ targets (ADR-0026 D5's "live legality feedback").
Illegal drops are caught authoritatively by the API (cycle/duplicate → 409) and shown
in the non-destructive conflict banner.

**Why.** The graceful-degradation path (server rejects, banner explains) is correct and
already in place; a live client pre-check duplicates server reachability logic and adds
per-move cost. Deferred to keep Slice 2.3 focused; the ADR contract is otherwise met.

**Consequences.** A user can attempt an illegal link and learn it's illegal only on
drop. Tracked as a follow-up to add the client pre-check (reusing the canvas's existing
`RenderEdge[]`) so the ring reflects legality before release.

**Addendum (follow-up delivered).** The client pre-check now ships (`render/link-legality.ts`):
a pure `linkLegality(pred, succ, type, edges)` mirrors the server invariants (self / duplicate
per `(pred,succ,type)` / cycle via successor→predecessor reachability, ADR-0021). During a draw
the hovered target rings by legality — legal solid, illegal dashed in the critical colour (colour
AND dash, WCAG 1.4.1) — and an illegal drop is short-circuited locally (banner + live region, no
doomed POST). `RenderEdge` gained `type` for the duplicate check. The server stays authoritative;
the pre-check only pre-empts drops the loaded graph already proves illegal.

### 2026-07-11 — Driving-edge definition (TSLD M3)

**Decision.** A dependency edge is **driving** iff its forward timing bound equals its
successor's computed early start — i.e. it is (one of) the binding relationship(s) that
set the successor's start. Computed in the engine from the forward-pass maps as a pure
O(E) post-step (no change to the forward/backward passes), persisted per edge as the
engine-owned `dependencies.is_driving` (ADR-0022 batched write; never touches
`version`/`updated_at`), exposed as `DependencySummary.isDriving`.

**Why.** Matches the CPM/GPM "driver" the TSLD promises ("drivers at a glance") and is
derivable with no extra graph traversal. When a constraint clamps a successor's start
above every incoming bound, no edge matches → none drives (the constraint drives),
which is the correct read. Reading only the forward maps means the computed dates are
unchanged, so the golden CPM suite still holds (parity preserved).

**Consequences.** `is_driving` is recomputed on every recalculate and is false until the
first calculation (or for any edge carrying slack). No new ADR — this is a local,
reversible engine-output refinement within ADR-0022's contract; recorded here per the
plan's "short ADR/DECISIONS entry" for the engine change.

**Accessible representation.** The driving distinction is not colour-only on the canvas
(heavier-solid vs thin-dashed) and is carried in **text** in the keyboard-accessible logic
editor (a "Driving" column in the predecessors/successors table — the fuller conforming
alternative). Folding a per-activity driving summary into the canvas's parallel listbox
description (`describeActivity`, alongside the existing "critical" cue) is **deferred to M5**
(accessibility hardening) — a tracked deferral, not a silent gap (CLAUDE.md §13).

**Addendum (M3 close-out).** M3 and M4 shipped their engine/schema/DTO/canvas/endpoint/
packer during the CPM + M2-editing slices; a survey confirmed only one live-refresh gap
remained. `useRecalculate` now also invalidates `dependencyKeys.byPlan`, so the driving-arrow
styling re-pulls after a **reposition-in-time / create-activity** edit (which recalc but don't
otherwise touch the dependency cache — link mutations already invalidate it themselves). The
server always recomputed/persisted `is_driving` correctly; this was purely a client-cache
staleness fix. With it, TSLD **M3** (live critical path + driving arrows) and **M4** (layout
persistence + auto-pack) are complete.

### 2026-07-11 — Free-2D bar drag over dominant-axis lock (TSLD M4)

**Decision.** On the TSLD canvas a body drag moves a bar in **both axes at once** — dx → a
new start day (an **SNET** constraint, recalcs) and dy → a new `laneIndex` (layout only, no
recalc). On drop it commits as **one** optimistically-locked write reporting **only the axes
that changed**: a lane-only move is the minimal `{ laneIndex, version }` PATCH (no recalc); a
time move (± lane) is one `PATCH …/activities/:id` carrying the SNET constraint (and the lane),
followed by the existing recalc. This supersedes the earlier dominant-axis-lock proposal.

**Why.** The user chose direct 2D manipulation as the most literal "drag it where you want it"
model. The two-write concern that had motivated axis-lock **dissolves for a single activity**
(M4's scope — multi-select stays deferred): the single-activity endpoint already accepts the
SNET fields + `laneIndex` + `version` atomically, so there is no ordering/atomicity gap. Per-axis
rounding (`round(dy / LANE_HEIGHT)`, `round(dx → day columns)`) gives a half-cell dead-zone on
each axis, so a mostly-horizontal drag doesn't accidentally re-lane (and vice-versa) — the main
free-2D risk, mitigated without extra threshold machinery.

**Consequences.** No new ADR and no amendment to ADR-0026 (D5/D6 already decide lane persistence
without recalc). Reversible: re-introducing axis-lock would be a gesture-machine-only change. The
keyboard equivalent for the new lane axis (`Alt+↑/↓` in the parallel listbox) ships in the same
slice (WCAG 2.1.1); the in-canvas time nudge and full keymap remain M5 work. The **batch
positions** endpoint is reserved for auto-pack (4.3) and future multi-drag, **not** the single-bar
path.

### 2026-07-11 — Auto-pack lane batch: all-or-nothing concurrency posture (TSLD M4)

**Decision.** "Auto-arrange lanes" repacks the drawn activities into the fewest
non-overlapping-in-time lanes with a pure, deterministic greedy first-fit
(`render/auto-pack.ts`, sorted by `(startDay, endDay, id)`, inclusive-finish per ADR-0023)
and persists **only the minimal set of lane changes** through the batch positions endpoint,
which is **all-or-nothing with per-row optimistic locking**: a single stale `version` refuses
the whole write (409), surfaced via the non-destructive conflict banner with auto-arrange-
specific copy. The action is opt-in (toolbar button + confirm dialog; **no undo yet**), is
**not** optimistically previewed (a bulk reorder reconciles on refetch), and triggers **no
recalc** (lane is layout, ADR-0026 D6). Undated activities are excluded (no x-span to pack).

**Why / contrast with ADR-0022.** The _engine-owned_ CPM batched write bypasses optimistic
locking because the engine is authoritative over the columns it writes; this _user-authored_
layout batch **enforces** it because the planner's `version` is exactly what concurrency must
protect — two planners auto-arranging the same plan must not silently clobber each other.
All-or-nothing matches the mental model: the pack is one operation, and a partial pack could
leave overlapping bars.

**Consequences.** No new ADR (ADR-0026 D5/D6 already decide opt-in auto-pack + layout-without-
recalc). The packer is pure and exhaustively unit-tested and never persists. Undo, and a manual
multi-drag (the batch endpoint's other future consumer), remain follow-up work.

### 2026-07-11 — TSLD accessibility model & canonical keymap (M5)

**Decision.** The TSLD's parallel accessible surface is a single `sr-only` `role="listbox"` driven by
**`aria-activedescendant`** (not roving `tabindex`) over the `aria-hidden` canvas, with the **canvas
ring** as the visible focus and **focus-follows-viewport** panning the minimum distance to keep the
ring on-screen (WCAG 2.4.7 / 2.4.11). The canonical keymap, focused on that listbox and documented
in-app via a `?` shortcuts sheet: `↑/↓/Home/End` navigate; `[`/`]` jump driving-first to the
predecessor/successor (trace the driving path); `Space` announces logic-tie + driving detail
(Tier 2); `Enter` opens the logic editor (Tier 3); edit keys (behind `VITE_TSLD_EDITING`): `Alt+↑↓`
lane, `Alt+←→` SNET day nudge, `n` create. The per-keystroke announcement stays lean (name, dates,
lane, float, critical); driving/ties are on demand, never folded into every keystroke.

**Why.** With the listbox `sr-only` and the visible focus being the _canvas ring_ (not a DOM
outline), roving `tabindex`'s payoff (a native focus ring, simple `:focus` styling) is worthless,
while `aria-activedescendant` keeps **one tab stop** and **one source of truth** — `selectedId`
drives the active option _and_ the ring, so keyboard and visual focus cannot diverge. This refines
the _technique_ ADR-0026 D7 named loosely ("roving tabindex", positioned proxies); the _architecture_
D7 fixed (parallel DOM over an aria-hidden canvas, canvas ring, `useAnnounce`) is unchanged.

**Consequences.** No new ADR and no D7 reversal — a local, reversible ratification. Chain navigation
and the three-tier disclosure are pure reads (ship flag-off in 5.1); the edit keymap + the
coalesce-and-serialize nudge policy harden in 5.2. `accessibility-reviewer` leads the WCAG 2.2 AA
sign-off (plan §M5).

---

## Plan edit-lock — web "pen" layer (edit-lock M2, 2026-07-11)

**Context.** M1 shipped the server edit-lock (ADR-0028): the lease endpoints, the 423 `LockedError`
write-gate (inert behind `PLAN_EDIT_LOCK_ENFORCED`), and the peer hand-off model. M2 is its
front-end realisation — the `features/plan-lock/` "pen" that acquires/holds the lock and gates the
on-canvas schedule editing. Three front-end choices needed settling; all confirmed against the M1
staged-rollout discipline (design: `docs/archive/design/plan-edit-lock-web.md`).

**Decisions.**

- **The pen ships behind `VITE_PLAN_EDIT_LOCK` (default off)** — the mirror of the backend's
  `PLAN_EDIT_LOCK_ENFORCED`. Gating the already-shipped, flag-on activities table on `holdsPen` is a
  live behaviour change, so it must land inert. Rollout **ordering** (ADR-0028 §9): enable the FE
  flag first (users take the pen — harmless while the API still accepts non-holder writes), then flip
  enforcement. Off ⇒ `penManaged: false`: no polling, no heartbeat, no banner, `canEditSchedule ===
canWrite` — today's behaviour byte-for-byte.
- **Release-on-unload uses a keepalive `fetch` DELETE on `pagehide`**, not `navigator.sendBeacon`
  (which is POST-only, whereas release is a DELETE — using it would force a new POST-release alias
  into the M1 API). It fires only while holding; the 120 s TTL is the correctness backstop, so a
  missed beacon just costs the next Planner up to one TTL.
- **A 423 (`LOCKED`) is a lock-state event routed to `EditLockBanner`'s lost-control state**
  (invalidate the lock query → drop to read-only + distinct row-10 copy), kept separate from the 409
  `EditConflictBanner` ("changed elsewhere — refresh"). One surface per concern.

Capability flags (`canAcquire/canRequest/canTakeOver/canOverride`) are server-resolved — the client
renders per the flags and never re-derives lock policy. **No new ADR** (ADR-0028 governs the model,
the 423 vocabulary, the staged rollout, and polling); this note records the FE realisation.

**Addendum (M2 build).** The full ten-row banner (peer request / hand-off / take-over / admin
override) shipped **in M2**, not deferred to M3 as the design doc first scoped. The server
endpoints + hooks already exist and the capability flags are live for any Org Admin / post-grace
peer today, so a partial banner would have shown dead affordances; the component + a11y coverage
landed with the controls. What remains M3 is only the multi-actor Playwright hand-off journey
(TECH_DEBT #27). The row-6 grace countdown is an aria-hidden advisory; per-action announcements use
the banner's own `role="status"` live region as the single source (no duplicate `useAnnounce`).

## TSLD editing + edit-lock pen: web flags default ON (2026-07-12)

With every pre-enablement gate green — the flag-on Playwright harness (`test:e2e:edit`),
the a11y sign-off, and the manual cross-browser `Alt+←/→` history-suppression sweep
(Firefox/Safari/Edge, TECH_DEBT #25a) — the two **web** feature flags now **default ON**
in the shipped bundle (`apps/web/src/config/env.ts`): `VITE_TSLD_EDITING` (on-canvas
create/move/link/relane) and `VITE_PLAN_EDIT_LOCK` (the edit-lock "pen"). A new
`flagDefaultOn` reader treats them as enabled unless explicitly set to `false`/`0`
(rollback / opt-out).

The server-side write-gate `PLAN_EDIT_LOCK_ENFORCED` **stays default-off** — the single
deliberate ops switch, enabled only after a bundle with the pen on is live (ADR-0028 §9
ordering; enabling it ahead of the web bundle would 423 the shipped
activities-table / dependency / recalculate flows). This is the ADR-§9-faithful path:
default flips step 1 (pen) and step 3 (canvas) on; step 2 (enforcement) remains config.

Testing split: the existing `playwright.config.ts` suite is pinned **flags-off**
(`VITE_TSLD_EDITING=false VITE_PLAN_EDIT_LOCK=false`) as the read-only / role-only
baseline regression net; the flags-on editing surface keeps its own `playwright.edit.config.ts`
harness. Recorded as an addendum to **ADR-0028 §9** (no new ADR — the model is unchanged;
only the web defaults flipped).

## Informative TSLD canvas — the viewport/command/ruler seam (2026-07-12)

**Context.** The "Informative TSLD canvas" slice (spec
`docs/specs/tsld-informative-canvas.md`, plan `docs/plans/tsld-informative-canvas.md`,
Task B1) adds a multi-row time-scale ruler, zoom presets + zoom −/+, layer toggles, a
TODAY marker and non-working shading — all client-only, within **ADR-0026**. The one
non-obvious architecture point is the seam between a **ref-authoritative viewport**
(ADR-0026 D3: `viewRef` mutated directly on pan/wheel with **no per-frame `setState`**,
repainted by the existing rAF `frame()` loop off `dirtyRef`/`interactionDirtyRef`) and
three new things that must react to that viewport: a DOM ruler that stays pixel-synced to
the bars, a toolbar that **commands** zoom, and a toolbar that **reflects** the active
zoom preset. This entry records that seam. **No new ADR** — it refines, not changes,
ADR-0026 D3/D7 and its "ruler labels are DOM chrome" note.

**Decisions.**

- **View state (zoom preset + 5 layer toggles) is LOCAL component state in `TsldPanel`,
  not URL.** This supersedes the spec's Q2 default and drops plan Task A3 (the URL search
  schema). `mode`/`fitSignal` already live as `TsldPanel` `useState`; the preset and the
  five toggles join them and pass down as props (`viewToggles`, and the active preset for
  the segmented control). _Why:_ the product owner chose it — the view is a transient,
  per-session reading preference, not a shareable document coordinate; keeping it out of
  the router avoids search-param churn/re-render on every toggle and removes a Zod
  parse/round-trip surface for no user-visible gain at this stage. _Consequence:_ the
  configured view is **not** deep-linkable or reload-stable; if shareability is later
  wanted, promoting these to URL search params (ADR-0004) is a localised `TsldPanel` +
  route change. The **live pan/zoom viewport stays ref-authoritative** regardless (it was
  never a candidate for either state home).

- **The ruler is a DOM overlay rendered _inside_ `TsldCanvas`'s host (`containerRef`),
  updated imperatively from the existing rAF `frame()` loop off the same `viewRef` /
  `sizeRef` the painter reads — never from lagged React state.** It sits last in the host
  (a top band, `aria-hidden`, `pointer-events-none` so pan/zoom/click pass through to the
  canvas beneath). Two-tier update, both driven from `frame()`:
  - **Pan (frequent, per-frame): a single pixel-exact `translateX`.** Because `pan()` only
    adds to `originX` at constant `pxPerDay`, every tick's screen x shifts by the _same_
    origin delta; so `bandContainer.style.transform = translateX(originX − buildOriginX)`
    is exact, not approximate — one style write per frame, no re-tile, no allocation.
    (Vertical pan / `originY` never affects the ruler; only `originX`/`pxPerDay` do.)
  - **Zoom / resize / pan-past-buffer (infrequent): re-tile.** A `rulerBuildRef` snapshots
    `{ pxPerDay, originX, width, height }` at the last build. Each frame compares the live
    `viewRef`/`sizeRef` against it: if `pxPerDay` changed (granularity keyed off `pxPerDay`
    changes the day/month/year rows), or the surface resized, or `|originX − buildOriginX|`
    exceeded the pre-tiled off-screen buffer, it rebuilds the tick DOM from the pure
    `rulerTicks(view, size)` (over the visible day span + buffer only — O(visible), never
    O(plan)), resets the transform to 0, and re-snapshots. Ticks are reconciled against a
    reusable element **pool** (update `textContent`/`left`/`width`, hide surplus) so re-tile
    allocates nothing steady-state. _Why imperative, not a throttled `setState`:_ reading
    `viewRef`/`sizeRef` inside the same `frame()` iteration that calls `paintScene`
    guarantees the ruler and the bars are drawn from **one** viewport snapshot per frame —
    they can never desync, even on a fast fling — and it keeps ADR-0026 D3's zero-`setState`
    rule intact for the whole interactive surface (mirroring the canvas painter exactly). A
    declarative ruler with `setState`-on-re-tile was considered and rejected: it re-renders
    on every wheel tick and risks a one-frame bar/ruler skew if a commit lands a frame late.

- **The toolbar commands zoom through a small imperative handle on `TsldCanvas`** (React 19
  `ref` prop + `useImperativeHandle`), not lifted state or a viewport callback:
  `zoomToPreset(level)` and `stepZoom(factor)`. Each calls the pure, centre-anchored
  `zoomToPreset`/`stepZoom` (render-model), assigns the result to `viewRef.current`, and
  sets `dirtyRef`/`interactionDirtyRef` — the same mutate-ref-and-mark-dirty path pan/wheel
  already use. **Fit stays on the existing `fitSignal` prop** (it already re-fits on
  `dataDate` change too — no reason to churn it). _Why a handle:_ a zoom command is a
  one-shot side-effect on a ref-authoritative object; there is no React state to lift, and
  lifting the viewport into state to let the toolbar compute the new view is exactly the
  per-frame-`setState` path ADR-0026 D3 forbids. The handle keeps the mutation inside the
  canvas, off React's render path.

- **The toolbar's active-preset (`aria-pressed`) is fed back by a coarse
  `onZoomStopChange(level)` callback that fires only when `presetOf(pxPerDay)` crosses a
  band boundary — never per frame.** `presetOf` maps a continuous `pxPerDay` to the single
  owning zoom band (boundaries at the geometric midpoints between `ZOOM_STOPS`), so exactly
  one preset is always lit and it changes only on a crossing. A `lastStopRef` holds the
  last-reported band; the crossing check runs **only at the discrete sites that change
  `pxPerDay`** — the wheel handler, `zoomToPreset`, `stepZoom`, and the fit block — not in
  the general per-frame loop (pan never changes `pxPerDay`, so the frequent path never
  touches it). On a crossing it updates `lastStopRef` and calls `onZoomStopChange`, which
  flips one small piece of `TsldPanel` state. _Tradeoff:_ nearest-band-owns means the
  control shows the closest scale even mid-wheel (stable, minimal `setState`) rather than
  going un-pressed between stops (truthful but flickery); the stable reading was chosen and
  matches the spec's C1 "derive pressed state from `presetOf` with a tolerance" risk note.

- **The new per-frame paint inputs enter via `sceneRef`, not new per-frame plumbing.**
  `TsldScene` gains `view: TsldViewToggles` (`{ dayGrid, monthGrid, yearGrid, today,
nonWorking }`), an optional `isWorkingDay: (dayOffset: number) => boolean` predicate (or
  `null` when the plan has no calendar), and `todayOffset: number | null`. These join the
  existing `sceneRef`-rebuild `useEffect` (which already marks dirty on prop change), so
  they are read once per paint off the ref with zero added per-frame allocation. The
  predicate is built at the mapping seam in `TsldPanel` (from the already-loaded
  `CalendarSummary` mask, plus `useCalendar` exceptions in Phase 2) and **must be
  `useMemo`-stable** (keyed on `calendarId` + exceptions) — an inline closure would re-run
  the effect and repaint every render. The render-model core stays calendar-agnostic
  (ADR-0024); `paintScene` calls the predicate only inside its existing culled visible-day
  grid loop (O(visible columns), one batched wash pass **below** the gridlines) and draws
  the today line above bars/below selection. `todayOffset` is `daysBetween(dataDate,
localTodayIso)` computed once in `TsldPanel`.

**Exact seam shape `TsldCanvas` exposes:**

- Props (all optional; absent ⇒ today's read-only surface, byte-for-byte): `viewToggles:
TsldViewToggles`, `isWorkingDay?: ((dayOffset: number) => boolean) | null`, `todayOffset?:
number | null`, `onZoomStopChange?: (level: ZoomLevel) => void`.
- Imperative handle (via `ref`): `interface TsldCanvasHandle { zoomToPreset(level:
ZoomLevel): void; stepZoom(factor: number): void; }`.
- Unchanged: `fitSignal` still drives Fit; `viewRef` stays the sole viewport authority.

**Risk to editing gestures — checked, none.** The gesture machine reads the viewport only
through `machineCtx()` → `viewRef.current`, and all ghost geometry is derived from the live
`viewRef` each interaction frame (`liveGhostRect`/`dayCellRect` take `view`), never cached in
screen px. So a zoom command or ruler update — which only ever _mutate `viewRef.current` and
set dirty_, exactly as pan/wheel already do — cannot desync an in-flight gesture: the ghost
simply re-derives at the new scale on the next interaction frame. The viewport is never moved
out of its ref, so ADR-0026 D3 holds and the M2/M4/M5 gesture, hit-test and focus-follow paths
are untouched. **No new ADR** (ADR-0026 governs the rendering/viewport/a11y architecture; this
records the readability-layer seam within it).

## M4 advanced constraints — acceptance gate & the violation-output contract (2026-07-16)

M4 lands ADR-0035's constraint clauses; this records the decisions the milestone's design gate (F0)
settles, so the engine slices that follow have a fixed contract. See ADR-0035 §7 amendment and the
acceptance-status ledger.

- **Violation output (§7, Q1).** Mandatory produce-and-flag replaces the current _silent parking_ of
  `MANDATORY_START`/`MANDATORY_FINISH` as MSO/MFO. The engine gains an **engine-owned per-activity
  `constraintViolated` boolean** (the pin overrides a stronger logic bound) and a plan-level
  **`constraintViolationCount`** that **replaces `parkedConstraintCount`** (nothing is parked any
  more). N15's soft case (a `START_ON_OR_AFTER` before the data date, honoured-and-noted) is a
  separate plan-level **`constraintWarningCount`**. Produced, never repaired — the boundary neither
  rejects nor rewrites a mandatory constraint. **No standalone ADR** (no new axis/invariant): recorded
  as the ADR-0035 §7 amendment. `constraintViolated` is engine-owned like the other CPM outputs
  (never client-settable), so the security posture matches `isCritical`/`totalFloat`.
- **ALAP modelling (§11, Q3).** As-Late-As-Possible is a **boolean `scheduleAsLateAsPossible`**, not a
  `ConstraintType` enum value — keeping `ConstraintType` strictly date-bearing. It is delivered as a
  display-only zero-free-float placement pass (the free-float=0 _assertion_ defers to M6, matrix
  "M4/M6").
- **Expected Finish shape (§9, Q2).** A plan-level recalc **option** (`useExpectedFinishDates`,
  mirroring M2's `progressRecalcMode`) plus a per-activity **`expectedFinish` date**, reusing M2's
  remaining-duration seam to resize remaining work to hit the target — not a per-activity boolean.
- **Zero-duration task ≠ milestone (§22).** The engine keys milestone-specific behaviour off an
  **`isMilestone(type)`** predicate, not `duration === 0`, so a zero-duration `TASK` keeps a real
  start+finish and loses the project-finish tie-break to a genuine finish milestone at the same
  instant. Delivered first (F1) behind the byte-parity golden gate.
- **Topology reporting (§13/§14) in scope.** F8 (duplicate-edge reject with the pair named; cycle
  reports naming the exact members) is included in M4 as the last, droppable slice.
- **Total-float mode coincidence (§18, M6-F3).** The plan-level `totalFloatMode`
  (`START`/`FINISH`/`SMALLEST`, default `FINISH`) is implemented, but SchedulePoint measures total
  float on the activity's **own** calendar for **both** the start and finish sides (ADR-0037 §4), so
  the three modes **coincide for every unprogressed activity** — advancing start and finish by the
  duration on one calendar preserves the working-time gap. Consequently the conformance fixture's
  mixed-calendar S13 divergence (`A4340/A7710/A11100/A5500`) is **deliberately not reproduced**
  (verified 0/4). The modes diverge only for a **progressed** activity (frozen actual start ⇒ zero
  start-float). P6's start-vs-finish split measures the two sides on different _neighbour_ calendars —
  a multi-calendar-measurement artefact we don't adopt (north-star, not parity). Recorded as the
  ADR-0035 §18 semantic; no standalone ADR (a consequence of ADR-0037's own-calendar-float decision).
- **Float-path output contract (§19, M6-F6).** `computeFloatPaths(activities, edges, options, target,
maxPaths)` is a pure, read-only analysis returning ranked **contiguous driving chains** into a target
  (not activities sorted by total float): `{ index, relativeFloat, activityIds }`, target-first.
  **Path 0** is the target's driving chain (`relativeFloat` 0); each activity's **non-driving**
  predecessors seed a frontier, and later paths pop the lowest-total-float branch and walk ITS driving
  chain through still-unassigned nodes — so every activity belongs to exactly one path and branch paths
  come out by non-decreasing relative float. `relativeFloat` = the entry activity's total float minus the
  target's; it may be **negative** when a branch is more critical than a floating target (a
  constraint-broken predecessor). Bounded by `maxPaths` + a per-chain depth guard (no blow-up on dense
  graphs). The read endpoint `GET .../schedule/float-paths?target=&maxPaths=` (schedule:read; 422 if the
  plan has no start date; 404 for a target not in the plan) now exposes
  it — the analysis recomputes the schedule live via the shared engine-input builder, so it can never
  drift from a recalculate (ADR-0035 §19); no standalone ADR (a read-only analysis over the existing
  schedule + driving edges).
- **Float-path relative float is reported in MINUTES (audit F4 M0, 2026-08-02).** This entry used to
  say "relative float in working days", and that clause was **false in a way that mattered**. The
  read-model divided the engine's working minutes by a flat 1440 while total float is measured on the
  **activity's own** calendar (ADR-0037 §4, ADR-0068) — so on an eight-hour calendar one working day
  of relative float (480 minutes) rounded to **0**, indistinguishable from the driving path, and
  larger values were understated threefold. It never bit because nothing consumed the field;
  **building the F4 surface is what would have made it bite**. The response now carries
  `relativeFloatMinutes` (the engine's figure, unconverted) alongside a retained-and-deprecated
  `relativeFloat` — **superseded 2026-08-03: that day field was removed; see the entry at the top of
  this log.** Readers convert against the calendar they are presenting on, which for the F4
  panel is the **target activity's** (recorded in `docs/specs/float-paths-surface/feature-spec.md`
  §7, CQ-3). The envelope also gained `hasMorePaths`, derived by asking the engine for `maxPaths + 1`
  and slicing — **`engine/float-paths.ts` is unmodified**, pinned by
  `schedule/float-paths.structural.spec.ts`. This is F8's defect one field along, and F8 had named
  this exact conversion as unchecked.
- **TSLD export & print (Stage C1, `VITE_EXPORT_PRINT`, on by default 2026-07-20).** The `export`/`print`
  toolbar placeholders became four **client-side** deliverables — no API/schema/`@repo/types`/CPM-engine
  change, so the recalc parity gate is structurally untouched (spec `docs/specs/export-print/`). Key
  decisions: (a) the **CSV** projects a deliberate **superset** of the responsive activities-table columns
  (a planner/QS export, not table parity), Excel-safe with an OWASP **formula-injection guard** (a leading
  `= + - @` / TAB / CR — or one after only leading whitespace — is apostrophe-prefixed before RFC-4180
  quoting) and a UTF-8 BOM; all-rows by default with a conditional **Matching activities only (N)** item
  when a Stage-A/B lens narrows the set. (b) The **image** exports reuse the shipped `paintScene` against a
  freshly-created **off-screen** canvas (the live `TsldCanvas` is only read via `getViewport()`, never
  repainted) in a **light print palette** (`resolvePrintPalette`, token-derived); **offer both extents** —
  whole-plan and current-view — each with a distinct filename, bounded to an 8192 px/side raster cap +
  scale-to-fit. (c) **PDF** via **lazy `import('jspdf')`** (jspdf@3.0.4, MIT) so it is absent from the
  initial bundle and fetched only on first PDF export (measured: the ~235 KB-gzip jsPDF graph sits in
  separate chunks unreachable from the entry). (d) **Print** uses the **image path** (a print-only
  container + `@media print` stylesheet hiding `#root`), never a CSS print of the live one-viewport canvas
  bitmap. Rejected/deferred: a hand-rolled PDF writer (maintenance/security), app-handled `Ctrl/Cmd+P`
  interception (a documented fast-follow — hijacking the browser print shortcut is a footgun), and
  XER/MSP interchange + the `share` External-Guest link (Stage **C2**). No standalone ADR (client
  render/serialisation on ADR-0026/0031). Follow-ups noted: a CI bundle-budget gate now that the first
  heavy lazy dep landed, and npm-level SBOM for the SPA image (both pre-existing, tracked as tech debt).
- **On-canvas Level of Effort / Hammock (Stage D, `VITE_CANVAS_ACTIVITY_TYPES`, on by default 2026-07-20).**
  The canvas Add split-button's Level-of-effort + Hammock "Coming soon" placeholders collapse into ONE
  live **Level of Effort (hammock)** item that arms a two-click endpoint-pick tool-mode (a mutually-
  exclusive sibling of the ADR-0032 Link tool: a new `'loe'` `EditMode`, a `loePicking` gesture state, a
  `loeSpan` intent). Picking a start driver then a finish driver runs `createLoeSpan`, which composes a
  `LEVEL_OF_EFFORT` activity (0-day) + SS (start→LOE) + FF (LOE→finish) edges as **one undoable command**
  (ADR-0048; undo deletes the LOE, whose edges cascade server-side), rolls back the orphan LOE + refetches
  - clears redo on any sub-mutation failure, then fires the coalesced auto-recalc (ADR-0032). **Frontend-
    only** over the already-shipped LOE engine (M5-epic, ADR-0035 §21) — no API/schema/`@repo/types`/CPM-
    engine change, so the recalc parity gate is structurally trivial. Key decisions: **(Q1)** Hammock is NOT
    a distinct engine type — SchedulePoint's LOE already computes the span-derived hammock (SS-pred start →
    FF-succ finish) and `WBS_SUMMARY` covers the rollup variant, so a raw `HAMMOCK` create is **never wired**
    (the enum would mis-schedule as a TASK); the `'Hammock'` label map stays only for display-honesty of an
    imported activity. **(Q2)** a **single** "Level of Effort (hammock)" item (the P6 vocabulary kept for
    discoverability) rather than two labels. Review-hardened before flip: the armed Add trigger shows "Pick
    start driver" → "Pick finish driver", the item shades below two activities, the tool disarms + announces
    on commit/cancel, and a keyboard-picked start is single-sourced (`useTsldCanvasUiState.loeStartId` +
    a controlled `TsldCanvas.loePickStartId` prop) so it survives a pointer-picked finish (WCAG 4.1.3). A
    distinct engine Hammock (a behaviourally-different span) remains an optional future sub-stage (plan
    M-D3), not built. No standalone ADR (client interaction on ADR-0031/0032/0048).
- **Canvas resource view + over-allocation highlight (Stage E, `VITE_CANVAS_RESOURCE_VIEW`, on by default
  2026-07-20; ADR-0049).** The `resource-view` "Coming soon" placeholder becomes a real Look-row lens that
  toggles a **canvas-axis-aligned demand strip** — a Canvas 2D **sibling layer** (the third ADR-0026 layer:
  scene · interaction · strip) painted by the existing `TsldCanvas` rAF loop from the SAME `viewRef`, so
  bucketed resource-loading bars sit under the diagram's day/week/month columns and pan/zoom with zero
  desync. The band is reserved via `measure()` only when active (`stripBand = active ? RESOURCE_STRIP_HEIGHT
: 0`), with dual dirty flags (`dirtyRef` viewport + `stripDirtyRef` data) and a whole-series
  viewport-independent y-scale; strip _chrome_ (resource picker + reused bucket-size `Select` + reused
  accessible `<table>`) is DOM in a `ResourceStripPanel` docked above the band, strip _bars_ are canvas. A
  sibling `over-allocation` lens rings over-allocated bars with a rising-histogram **shape** badge (warning
  hue, distinct from the constraint pin / conflict / lane-overlap cues; + listbox marker + polite count
  announcement), derived purely from the shipped levelling flags (`levelingWindowExceeded`/
  `selfOverAllocated`) as a default-absent `TsldScene.flaggedIds`. **Frontend-only** over the already-shipped
  resource-histogram read-model (`useResourceHistogram`) — no API/schema/`@repo/types`/CPM-engine change, so
  the recalc parity gate is structurally trivial; flag-off (or curves-off) ⇒ both ids are their placeholders
  and the canvas reserves no band and paints byte-for-byte today's. Gated on `RESOURCE_CURVES_ENABLED` (the
  data source). Review-hardened before flip: the shared `ResourceLoadingTable`/`BucketSizeSelect` extraction
  is now consumed by both the strip and the modal `ResourceHistogram` (no duplication), the chrome no longer
  occludes the band, the over-allocation toggle can't stick on (enabled while active), the strip section has a
  visible focus ring, and integration/hook e2e coverage lands. See ADR-0049.
- **Schedule interchange — Primavera P6 XER import (Stage C2 M1, `VITE_SCHEDULE_INTERCHANGE`, on by default
  2026-07-20; ADR-0050).** Planners import an existing P6 `.xer` into a new SchedulePoint plan, lowering the
  switching cost (PROJECT_BRIEF §8/§17). A **pure, engine-free `@repo/interchange` package** (mirroring the
  `engine-conformance` split) does detect → parse (`%T/%F/%R/%E`, CP1252) → a **format-agnostic canonical
  model** → map to a SchedulePoint import graph → **validate/repair/report** per the ADR-0035 reject/repair/
  report contract (drop dangling edges, de-dup `(pred,succ,type)`, deterministic cycle-break to guarantee
  acyclicity per ADR-0021, disambiguate duplicate codes, coerce hours→working-minutes, and **report every**
  unmapped type / dropped M2 table (PROJWBS/RSRC/TASKRSRC) / non-expressible calendar detail — nothing is
  dropped silently). A thin NestJS `interchange` module exposes a **two-phase** flow — `dry-run` (parse →
  `InterchangeReport`, no write) then `commit` (create the plan via the existing repositories in one batched
  `createMany` transaction, recalculate, return `{ planId, report }`) — behind an `interchange:import`
  permission (Planner + Org Admin) + target-project org-scope (anti-IDOR) + a 16 MiB boundary cap and an
  explicit graph-size ceiling (the DoS backstop). The commit acquires the edit-lock on the new plan for the
  importer so the pen-gated recalc (ADR-0028) succeeds under enforcement, then releases it. Key decisions
  (CQ-1..5): **import only** (the External-Guest share link is a separate future Stage F), **import-first**
  (export deferred), **XER + MSPDI (M3); `.mpp` excluded** (no permissive TS reader), always a **new plan**
  (no merge), and a **pure TS package** (not a Python worker). The **CPM engine and its recalc golden suite
  are untouched** (commit reuses services + calls the unchanged recalculate). Flag-off ⇒ the plan-create
  surface is byte-for-byte today's (no entry, no dialog). See ADR-0050; M2 adds WBS/constraints/progress/
  resources mapping, M3 adds MSPDI, M4 (optional) export.
- **The app shell's root was a minimum, not a height (`min-h-dvh` → `h-dvh`; found by ADR-0059's Gantt
  scale journey, 2026-07-28).** `app-shell.tsx`'s outermost box was `min-h-dvh`, which leaves its
  computed height `auto` — so every `flex-1 min-h-0` beneath it (the shell row, `<main>`, the plan
  workspace, the workspace body) resolved against **content**, not the viewport, and the plan
  workspace region was silently unbounded. The TSLD canvas had shared that container since ADR-0029
  without exposing it: a canvas sizes itself from a `ResizeObserver` and fills whatever it is handed,
  so it cannot report that the box it was handed was wrong. The Gantt's virtualizer measured the same
  container, found its scroller exactly as tall as its own content, and rendered **every** row —
  `clientHeight === scrollHeight`, 101 live rows at 100 activities and 301 at 300, measured in a
  browser. That is precisely the premise ADR-0059 §1 rejected canvas on, so the scale journey was the
  right test and it worked as intended on its first real run.

  Both shell roots take the fix (`AppShell` and the `VITE_NAV_TREE=false` fallback in
  `authed-layout.tsx`, which has to carry it too or a rollback resurrects the bug), and each takes
  **both halves**: the root becomes `h-dvh overflow-hidden` _and_ `<main>` becomes the scroller
  (`min-h-0 overflow-auto`). A fixed root without a scroller is the trap in between — the first
  attempt did exactly that and turned "a screen taller than the viewport scrolls" into "a screen
  taller than the viewport collides", which the flag-off plan workspace demonstrated immediately: its
  canvas region was squeezed to nothing while the empty-state inside it could not shrink, so it
  overflowed onto the docked activities panel. The panel stayed visible and enabled in the
  accessibility tree while every click landed on the canvas — the worst shape a layout bug can take,
  because nothing looks broken. Scrolling `<main>` rather than the document is also the honest model
  for a persistent shell: with a fixed header and rail, scrolling the page moved the chrome away
  anyway.

  That squeeze was a real latent defect of its own, not collateral: `CANVAS_MIN_HEIGHT` had been
  documented as "height always kept for the canvas" since ADR-0030 but was only ever applied to
  clamp the panel's _maximum_, never as an actual floor on the canvas region. It is now a real
  `min-height`, so the column grows past the viewport and scrolls instead of overlapping.

  Held by `e2e-gantt/gantt-scale.spec.ts` (the row count). **No unit test can hold it**, because
  jsdom has no layout: it cannot tell a bounded scroller from an unbounded one, nor a panel from the
  element painted over it.

  _Corrected 2026-08-10 (ADR-0088 D3)._ This sentence also named `e2e-workspace/workspace.spec.ts`
  as holding the collision. Deleting that suite with `VITE_CANVAS_TOOLBAR` prompted a read of it,
  and **it never asserted the collision** — its unique assertion was the panel's WAI-ARIA splitter,
  which was ported into `e2e-toolbar/toolbar.spec.ts`, and everything else it did that suite already
  covered. So the citation was wrong when written, not broken by the deletion: the collision half
  has never been held by a journey. Which is ADR-0058's rule exactly — the claim read as coverage
  for months, and only checking it showed there was none.

- **Resource-dependent activities reach the product (ADR-0035 §23 web surface, 2026-07-28).** §23 was
  Accepted and built in M7.2 — the engine schedules a `RESOURCE_DEPENDENT` activity on its driving
  resource's calendar (ADR-0039), the service resolves that calendar, the conformance slice covers it —
  and **none of it was reachable**: the type was missing from `ADVANCED_ACTIVITY_TYPES`, so the picker
  never offered it, and `resourceDriverMissing` (the produce-and-flag signal for "no driving
  assignment") had no renderer at all. Its only non-test references were a guest-API default and a test
  fixture. A plan could therefore schedule work on the wrong working time and look entirely normal.
  This slice adds the three missing surfaces: the type in the picker, the row badge, and the plan-level
  count (`resourceDriverMissingCount`, which the API had returned unconsumed since M7.2). The
  per-activity calendar picker is **shaded with its reason** for this type rather than left live,
  because the service overrides it — a live control that saves an ignored value is the same
  lit-but-inert defect the Gantt's zoom preset had a week earlier. No schema, API or engine change, so
  the recalc parity gate is untouched. The membership rule for the advanced-types list is now stated
  where it lives: **the engine honours it as labelled** — the bar the constraint selector already held.
  Found by checking the roadmap's "still pending" claim against the code instead of believing it
  (ADR-0058); the same pass corrected the Gantt's "closed the last Must-have" claim, which the brief
  words "read-primary; **edit supported**".

- **The reversed link (ADR-0064 A2) is closed as _unreproduced_, and its likely cause was the Link
  trigger that armed nothing (2026-07-30).** The epic opened on two observations from one driving
  session: six link attempts that created **zero** dependencies, and one link that recorded
  `Reinforce → Set out` after clicking _Set out_ then _Reinforce_. The plan (CQ-1) required the
  second to be diagnosed with evidence before anything was "fixed", because the gesture reducer maps
  the **first** click to the predecessor and carries no inversion on any path — so the cause had to
  be elsewhere, and recording "fixed" for a defect we never explained is the failure ADR-0058 exists
  to name.

  `apps/web/e2e-authoring-flow/link-direction.spec.ts` drives the two-click pick against a real API
  with the pen enforced and the coalesced auto-recalculation live, sweeping the inter-click delay
  across the 500 ms debounce boundary (0 / 250 / 600 / 1500 ms quiescent, 0 / 900 ms with a
  recalculation genuinely in flight — armed by drawing a task on the canvas, since an API-direct
  write would never schedule one). Each bar's click point is **measured**, not assumed: the harness
  walks one canvas column in `select` mode and reads the canvas's own parallel listbox back, then
  re-probes the same two pixels after the pick. That is what makes the outcomes distinguishable —
  no row at all means a click was dropped; a reversed row with a **changed** map means the scene
  moved between the clicks; a reversed row with the map intact means a third mechanism.

  **All seven cases recorded exactly one dependency, in click order, with the map unchanged.** A2
  does not reproduce, and is closed as unreproduced rather than as fixed.

  What the same session's _other_ observation does explain is A1c, and it is now pinned: the Link
  split-button's primary region used to open its type menu and arm **nothing**, so a planner who
  clicked "Link" and then clicked two bars was still in **Add** mode and drew two activities. That
  is where the zero dependencies came from, and it is also the shape most likely to be read as a
  reversal — the click sequence the planner counted was not the sequence the machine received. The
  invariant is therefore stated as a **replacement**, not as "Link arms": arming Link while Add is
  armed leaves Add disarmed, the next canvas click picks an endpoint, and the plan's activity count
  does not change. Asserting only the dependency would pass on a run that _also_ drew two strays.

- **The canvas now says which tool is armed (ADR-0064 M1, 2026-07-31).** Six surfaces landed
  together behind `VITE_CANVAS_AUTHORING_FLOW`, flipped default-on the same day once the flag-on
  journey was green locally: the mode statement band, the link confirmation with its direction and
  Undo, keyboard pick parity for the Link tool, recalculation quiescence during an open pick, and
  the empty-plan state. The defect fixes they sit on — the Link trigger arming its tool, the uniform
  disarm contract, the create popover's visible label and distinct submit — ship **outside** the
  flag, because gating them would mean writing parity suites that pin a bug.

  Three things this epic taught that outlive it. **A `[VERIFIED]` tag is a claim, not a fact**: two
  of this spec's carried one and were wrong, both written by the same person who drove the session
  they came from. **Measure the thing you are about to assert about**: the diagnostic only produced
  an answer once it stopped trusting the pixel it drew at and started asking the canvas which bar
  was there. And **a helper that fixes one hazard can introduce another** — the selection-clearing
  helper added to stop the floating actions bar covering a pick point clicked while Add was still
  armed, opening a create popover over the very points it was protecting.

- **Link corridors now step around bars, and the draw budget turned out to be fiction
  (ADR-0065 / ADR-0064 M2, 2026-07-31).** `VITE_CANVAS_LINK_ROUTING` default-on. The geometry is
  one optional parameter on the existing `routeOrthogonal` rather than a second router, so flag-off
  is byte-identical by construction; the interval index comes from the same `activityRect` the bars
  draw from; the search is bounded and fixed-order because a route that varies between frames reads
  as the diagram twitching.

  The part worth remembering is not the routing. Building the gate meant writing
  `apps/web/scripts/measure-link-routing.mjs`, which paints the real painter against a **real 2D
  context in Chromium** — and the first thing it reported was that the **already-shipped** canvas
  runs at 16.7–23.1 ms p95 at 2,000 activities against ADR-0026 §16's stated ≤ 4 ms. Nobody had
  ever run it. TECH_DEBT #59 has said "the budget has never been measured on the hardware envelope
  it names" for months, and the number was quoted in ADR after ADR as though it were being met.

  Two smaller lessons from the same afternoon. **A budget fixture that does not exercise the code
  it budgets is worse than none** — the first run of `paint.routing-budget.test.ts` reported _zero_
  extra segments, because the fixture's edge offset was an exact multiple of the lane count and
  every "long-range" edge was same-lane. And **a dead branch survives a green suite**: the first
  draft of the five-point fallback ran `candidates.find(free)` after a loop that had already
  returned on any hit, so it could only ever emit the plain elbow. It was caught by reading the code
  back, not by a test — a test would have passed.

- **A hub's comb of verticals became one trunk (ADR-0065 §5 / ADR-0064 M3, 2026-07-31).** Same flag.
  The rule that matters is not the snapping, it is the refusal: a corridor only joins the trunk if
  the trunk x is free across the lanes that corridor crosses, so bundling can never put a line back
  through the bar the milestone before it moved that line off. It also moves the **line only** — the
  lag anchors, their handles and their hit zones are computed before the bundler runs and are not
  passed to it, so the plan's stated M3 risk is answered by what the function can reach rather than
  by care.

  Two things recorded rather than smoothed over. The plan's gate said "if M2 measures badly, M3
  becomes the remedy for the cost" — **it is not**: the painter batches every edge into one path, so
  overlapping verticals cost what separate ones did, and the re-measurement found no change either
  way. M3 stands on legibility alone. And the gate's other input, a ux review of what the remaining
  problem actually is, was **not run** in this session.

- **The enablement review pass found five defects that had passed a human read (ADR-0064/0065,
  2026-07-31).** Five specialists over the combined epic diff; performance passed, the other four
  blocked. What they found, in descending order of how badly it would have bitten:

  1. **A stale link confirmation beside a live Undo.** `lastLink` was guarded by an `atMode` field
     always set to the literal `'link'` and only read inside a `mode === 'link'` branch — a
     condition that can never be false. So once a planner had made one link, **every later arming of
     the Link tool replayed "Linked A → B"**, next to an Undo bound to the top of the command stack,
     which by then was a different, more recent edit. A sentence naming one link beside a button
     that discards another. Now a per-arming generation; the regression test was verified to fail
     against the old guard before being kept.
  2. **Focus restored to a `tabIndex={-1}` node.** Both new split buttons passed
     `restoreFocusRef={triggerRef}` — the caret's ref, deliberately outside the tab order — so after
     picking a type or pressing Escape, the next Tab went wherever raw DOM order led (WCAG 2.4.3).
     `IsolateControl`, in the same file, had always done it correctly with a separate
     `mainButtonRef`. The reviewer reproduced it against the real toolbar rather than reading it.
  3. **The Link tool's pointer picks were silent.** The keyboard path announced inline; the pointer
     path was wired to a raw `setState`. Both **drop** routes came through the same callback,
     including the recalculation-cap drop that fires with no user gesture — so a screen-reader user
     mid-pick got no notice their pick had gone, and their next Enter was read as a fresh
     predecessor. The LOE tool's equivalent handler, twenty lines up, had been right all along.
  4. **A Cancel that could not cancel.** Moving off native `disabled` (correct — SC 2.4.3) gave the
     submit a click guard and shading; Cancel got the `aria-disabled` attribute alone, so it
     announced "unavailable" while staying lit and clickable — and `onCancel` cannot abort the
     in-flight create, so it would have closed the popover and let the activity appear anyway.
     Switching the input to `readOnly` had re-opened Escape as the same route.
  5. **Untested wiring at three seams** — the Undo path, the hold/release pairing, and the
     drop-signal round trip — all covered now, plus the two derived flags.

  The pattern is worth naming: **four of the five are a correct pattern applied to one control and
  not its neighbour.** Not one was a design mistake; every one was an inconsistency inside a diff
  whose own docblocks described the right thing. That is what a specialist gate catches and a human
  read does not, and it is the third epic running where that has been true.

---

## 2026-07-31 — Three defects from the imported Unit 300 programme

The product owner imported a real 18-node / 126-activity P6 programme and reported that most WBS
summaries started on the project data date and drew on the canvas rather than the WBS band, that the
band's rows "didn't tally", and that logic lines "go up and off the canvas and back down". Three
separate defects, each reproduced against the actual file before anything was changed.

**1. `parentId` never reached the CPM engine (the big one, and server-side).**
`ScheduleActivityRow` had no `parentId`, `loadActivities` did not select it, and `toEngineActivity`
did not pass it — so **every** `WBS_SUMMARY` arrived at `computeSchedule` childless and took
ADR-0035 §24's _empty-summary_ branch: collapse to a zero-length point at the data date. Reproduced
end to end: all 18 summaries came back `ES = EF = 2026-03-02` despite every one of them having
between 2 and 13 children. With the seam fixed they roll up correctly (the root now spans
2026-01-05 → 2027-03-04, the whole programme).

Two things about how it hid for so long are worth keeping. First, the empty-summary convention is a
_defined_ answer, so nothing errored, no count was wrong, and the failure rendered as a 2px sliver on
the project start — which reads as a rendering nit, not as the engine being fed the wrong graph.
Second, `compute.wbs.spec.ts` constructs `EngineActivity` objects directly and passes `parentId` in
by hand, so the engine's own rollup suite was green throughout **and would have stayed green through
any fix**. The regression test therefore had to go in at the service seam
(`schedule.e2e-spec.ts`), nested two levels deep so it also pins the deepest-first ordering, and was
verified to fail against the old loader before being kept.

**2. An over-cap WBS summary rendered nowhere.** The band stacks three depths (ADR-0063 §3) and skips
anything deeper; `deriveWbsBandSource` lifted **every** summary out of the scene regardless. So a
depth-3 summary was skipped by one and removed by the other — invisible and unselectable — while
`wbs-band.ts`'s own docblock said it "is still an ordinary bar in the diagram". Fixed by making the
cap one exported predicate (`isWithinBandDepth`) that both halves call, which is the ADR-0065
"one route function, not two" rule applied to a filter. Not what the product owner hit (their tree is
exactly three deep) but found while confirming that it wasn't.

**3. Auto-arrange minimised lane count, not link length — and the measurement refuted the first
hypothesis.** The guess was that `packLanes` was scattering a chain; measured on the real programme it
does the opposite, taking mean |Δlane| per link from 13.0 to 2.3 and lanes from 144 to 13. The
residual problem is real but smaller: first-fit is _indifferent_ between equally-free lanes, so a
successor routinely lands as far as possible from its predecessor. Passing the plan's logic in as an
optional hint — choose the nearest free lane, never open one you would not have opened — gives mean
1.83, halves the links spanning more than five lanes, and uses **exactly the same 13 lanes**. The
hint is one optional parameter of the one packer, absent ⇒ byte-identical, for the reason ADR-0065
gives about `routeOrthogonal`.

Worth recording separately: the state the planner actually meets **on import** is 144 lanes, because
the interchange commit assigns `laneIndex` sequentially by source order. That, not the packer, is the
dominant source of "up and off the canvas". Auto-arrange is the existing remedy and it works; nothing
tells a planner to run it. Left as a product question rather than fixed here, because packing at
import needs computed dates that do not exist until the recalculation that follows the insert.

---

## 2026-07-31 — The seed catalogue (ADR-0066 M0–M5): what a test bed for the _application_ found

The engine has had a conformance harness since ADR-0034, and it proves nothing about the
application: it feeds `computeSchedule` directly and never touches Prisma, a service, a DTO or the
API. The catalogue closes that — 36 documented plans and cases across five tiers, every one created
through the **public REST API** by an ordinary client that signs in, obeys RBAC and holds the pen.

Recorded here because the findings, not the tooling, are the deliverable.

**What it found, per tier.** M1 (the fixture plan) found the seeder producing a plan that _looked_
right and was not, which became TECH_DEBT **#78/#79/#80** — three write-path gaps where the engine
and the storage support something (sub-day durations, window-only calendars, intraday shift
patterns) and **no public write path can create it**. That class is invisible to an engine harness
by construction: the harness never uses a write path. M3 (the pairwise differential) put the engine
in as its own oracle over the API. M4 (scale) fed TECH_DEBT **#75** a realistic scene and changed
its answer. M5 (hostile input) ran 18 negative attempts against the real API and found the
interchange exporter silently downgrading **Level of Effort to a task**.

**The LOE export defect is the epic's premise paying out**, so it is worth the detail. The import
adapter maps `TT_LOE → LEVEL_OF_EFFORT`; the emitter maps `LEVEL_OF_EFFORT → TT_LOE`; both are
correct. `export.service.ts` coerced the type to `TASK` **before the emitter ever saw it**,
justified by a docblock claiming it "matches how the import adapter coerces the same two kinds" — a
sentence that stopped being true when the importer was fixed, and that nothing then re-read.
ADR-0050's mapping-contract table already promised "`TT_LOE` ⇄ `LEVEL_OF_EFFORT`, exact both ways":
**the document was right and the code was wrong**, which is the reverse of the usual drift ADR-0058
is written about. It survived because nothing in the repo looked at both interchange directions at
once — the export suite asserts fields it chose, on plans built for the purpose, and a hand-built
fixture can only lose what its author put in it. The round-trip e2e now sends a _generated_
catalogue plan out and back and diffs everything: 45/45 activities, 64/64 links, 0 type changes.

**And one finding about the catalogue itself.** M4's generator passed every declared shape
assertion — density, WBS depth, milestone fraction, progress front, all correct — while producing a
plan that was **96% critical with an average total float of zero**: one queue, not a programme. No
test caught it. A Postgres query against the live seeded result did. The lesson is the one the
epic exists to make: a generator that asserts its own _inputs_ proves nothing about the _shape of
the answer_, and the check that mattered (`longestChainFraction`, verified failing at 0.992 against
its 0.4 bound before being relied on) had to be written against the computed schedule.

**Two things are deliberately not gates.** A seeded plan that the product refuses is reported as a
**finding**, not an exit code — failing the process would make an operator stop reading exactly
when there is something to read. And a _drop_ in the round-trip diff is not automatically a defect,
because ADR-0050 records what XER cannot carry; only the core network is asserted, the rest is
measured and printed. What **is** gated is `pnpm check:playbook`, which compares
`docs/TEST_PLAYBOOK.md` against `seed --list-plans` in both directions — the second direction being
the one worth the effort, since a plan nobody documented gets seeded, looks plausible, and
demonstrates nothing, which is the exact state the catalogue was built to end.

## 2026-08-01 — The Continental preset keeps 06:00–18:00, every day

The ADR-0067 spec reserved "Continental's exact hours" as a product-owner decision. Building the
preset list showed the question had a wrong premise — a continental rota is a **multi-week cycle**
that a 7-day repeating shift table cannot hold — so the preset was renamed for what it actually
writes rather than for the rota it half-resembles: `Continental days — every day, 06:00–18:00`.

Confirmed as-is. The reason is the shape of the set rather than the hours themselves: the five
presets are Standard week (Mon–Fri 08:00–17:00), Two shift (Mon–Fri 06:00–14:00 + 14:00–22:00),
Continental days, 24/7, and Window-only. Continental is the **only** one covering seven days without
being round-the-clock, which is a real gap the other four leave. Making it two-shift — the obvious
alternative — would have produced two presets differing only by weekend coverage.

Every label carries its hours, so a planner reads what a preset writes before committing to it; a
preset is a **verb** (ADR-0067 §5), so nothing records which one produced a week, and changing this
constant later reinterprets no stored calendar.

## 2026-08-07 — The search field's Escape, and who owns the live region

Two decisions the search-navigation epic (ADR-0079) settled by being driven in a real browser rather
than reasoned about.

**Escape belongs to the field, and the way out is two Escapes.** The alternative — leaving the
canvas's `window` listener unguarded and accepting that a planner sometimes loses an armed tool —
was never seriously available once it was seen happening: it is the ADR-0064 defect verbatim. What
was genuinely open is whether the guard could stand alone. It cannot: with the guard and no second
step, a keyboard planner has **no route at all** to Escape's other meaning, because focus never
leaves the field. The two-step is therefore part of the guard rather than a refinement of it.

**The panel owns "Search cleared.", not the handler.** The obvious place is the callback that clears
the query — it is where the decision is made and where the announcer is already injected. It is
wrong, and invisibly so: the panel's filter effect runs _after_ that commit and blanks the region to
drop the stale count, so the useful message is overwritten a tick later by machinery that is doing
its own job correctly. Owning it at the transition also covers the Clear button, which had been
silent since it shipped.

Both were found by `apps/web/e2e-search-nav/` on its first run. Neither is reachable by a unit test
in this repository.

## 2026-08-08 — Space toggles the selection; the logic summary moves to `i`

The multi-select epic (`docs/specs/canvas-multi-select/`, CQ-1) rebinds a shipped key, which is
worth recording because it is not visible in a diff of behaviour: **both** bindings do something,
so nothing looks broken from either side.

Flag-on, `Space` on the TSLD's parallel listbox adds or removes the focused activity from the
selection — the APG Listbox binding for a multi-selectable list, and the one a planner arriving
from any other list in the product will press. Its previous job, announcing the focused activity's
logic ties and driving detail, moves to **`i`**. That key was verified free against the current
keymap before it was taken (`Enter`, `?`, `[`, `]`, `Space`, `n`, `Alt+*`, `Shift+←/→`, arrows,
Home/End) rather than assumed free.

Two consequences worth stating, because both were decisions rather than fallout:

**`Shift+Arrow` extends vertically only.** `Shift+←/→` is already the ADR-0052 duration nudge, and
this listbox navigates vertically, so the horizontal chord is both taken and meaningless here.
Taking it would have removed a shipped edit accelerator to add a navigation one nobody asked for.

**The keyboard cursor becomes a separate piece of state.** Space toggles the focused row _without
moving focus_, and until this milestone the focused row and the selection were the same thing — so
toggling the primary off would have teleported the cursor to whichever row was added last. The
`activeIdRaw` state exists for that one sentence; flag-off it resolves to `selection.primaryId`,
expression for expression.

The rollback contract is `TsldPanel.multi-select-keyboard.flag-off.test.tsx`, which pins the old
binding rather than merely omitting the new one — a rebinding is the easiest kind of change to
half-revert, and a half-revert leaves `Space` doing nothing with no test failing.

## 2026-08-08 — Copy names disambiguate, and it is deliberately not `disambiguate`

`packages/interchange/src/validate.ts:55-63` already contains a name-disambiguation routine, and
`features/activity-copy/model/clone-naming.ts` contains a second one. That duplication is a
decision, not an oversight, so it is recorded here before somebody helpfully removes it.

They answer different questions. `disambiguate` resolves an **accidental** collision in imported
data — two source rows that happen to share a name — and its output is an apology (`Excavate (2)`);
it exists to get the import through a unique constraint. `freeCopyName` names a **deliberate** act,
and its output is a statement the planner made (`Excavate (copy)`, then `Excavate (copy 2)`); the
word "copy" is the whole point, and a planner reading `Excavate (2)` in their own plan would have
to work out where it came from.

The ADR-0065 argument for one implementation — "two will drift, and the drift is invisible" — does
not apply here, because **this** drift is visible the instant a name renders: it is on screen, in
the table, in the export. What would be invisible is the opposite move, sharing a function and
having one caller's suffix rule quietly change the other's.

Both truncate to `ACTIVITY_NAME_MAX_LENGTH` (200) before appending, because the constraint they are
getting past is the same one and exceeding it is a 422 at write time rather than anything the
reader could have predicted.

## An ADR clause outlives the mechanism it was written for (2026-08-12)

`Start → Finish` could not be drawn on the canvas for about a year, and the reason is worth keeping
because the code was doing exactly what it had been told.

`LINK_TYPES` listed three of the four dependency types and cited **ADR-0026 D5** — _"SF is
dialog-only (the rare inverse)"_. Read the ADR and it says something narrower than the citation
implies. Linking was then an **edge-drag**, whose type came from a **modifier key**, and there are
exactly three: none, Shift, Alt. SF lost the ballot for a slot. It was never a statement about what a
_menu_ should contain.

**ADR-0052 then replaced the edge-drag with the two-click Link tool and its explicit type menu**,
which has no three-way limit. The constraint evaporated; the exclusion did not. Meanwhile the Prisma
enum, `@repo/types`, the CPM engine (ADR-0035's SF arithmetic), the API, the activity editor's Logic
tab and the canvas painter all handled SF — so an SF link scheduled and painted correctly and simply
could not be created on the surface this product is built around, while `docs/PROJECT_BRIEF.md` named
four dependency types as a headline capability.

**Three things to take from it.**

A citation is not evidence — ADR-0076 Class 2 in its natural habitat. The docblock read as
authoritative, named a real decision, and misdescribed it. Opening the ADR took a minute and was the
whole finding.

**A decision has a scope, and the scope is usually a mechanism.** When the mechanism is replaced, the
clauses that hung off it need re-reading rather than inheriting. ADR-0052 amended ADR-0032 M5 by
name; nobody asked what else the edge-drag had been carrying.

**And a subset needs a home in the domain.** The audit found no second instance, which is the useful
result: label maps are `Record<DomainType, string>` and the compiler forces them exhaustive, and
where a surface legitimately offers a subset this codebase already names it in the domain
(`SELECTABLE_CONSTRAINT_TYPES` / `PARKED_CONSTRAINT_TYPES`, which still offers a _present_ parked
value so an imported plan round-trips) or flag-gates it with the reasoning written down (the Add
menu's Hammock / Level-of-effort staging). `LINK_TYPES` was the only place a subset was invented in a
UI file with no domain-level name — which is what made it invisible.

**Process note.** The fix itself did not go through the feature-analyst: it is a bug fix against a
documented capability, not a new requirement, and §7's contract for a bug fix is a regression test
rather than a spec. What it _did_ owe was this entry and the note now in ADR-0026 — the reasoning
originally lived only in a code docblock and a commit message, which is not the register. Recorded
after the product owner asked whether the process had been followed.

---

## 2026-08-19 — A gate that counts its own documentation

**ADR-0097 Landing B**, found while the overview screen was being built, and worth its own entry
because it is the third instance of one shape and the first with a perverse incentive attached.

`token-architecture.test.ts`'s weight ratchet reads every `.ts`/`.tsx` file under `src/` and counts
`font-<weight>` utilities, split into two buckets: what the primitives place (a design system doing
its job) and what screens place (the drift the archetypes exist to absorb). It scanned **raw file
text**. So a docblock explaining _why_ a weight was chosen counted as placing one — which inflated
both numbers, and, worse, meant that writing the reasoning down pushed the gate towards failing. A
gate that penalises its own documentation is a gate somebody eventually works around.

Stripping comments moved the measured buckets to **162 screens / 23 primitives** — one lower in
each. Both ceilings were re-set to the corrected measurement rather than left at the inflated one,
because a ceiling that is one higher than the truth is a free slot nobody decided to grant.

**The shape.** A scan matching prose has now shipped three times here: the Gantt row-rhythm gate
matched `font-size` inside a comment; the overview's own archetype gate reported `OverviewScreen.tsx`
for an `<h1>` that appears only in its docblock; and this one. All three were caught the same way —
by a green gate going red for a reason the code did not support, or a red one for code that was
correct — and all three are fixed the same way. The rule that generalises: **a structural gate reads
code, so it should be handed code.** Comments are the one part of a file guaranteed to talk _about_
the thing being counted.

**What the ratchet did right, on the same day.** The new screen pushed the screen bucket from 165 to
167 — four row links each restating `font-medium` plus a hover colour, an underline and its offset.
The ceiling was **not** raised. The treatment moved into `rowLinkClass` on the `ListRow` primitive
(the `buttonVariants` precedent: a class constant rather than a component, because `components/ui/`
does not import the router), four screen sites became one primitive site, and the screen ceiling
ratcheted **165 → 162**. That is the trade the two-bucket split was designed to make visible, and it
only works because the primitives bucket is also capped — otherwise "move it into a primitive" is an
unlimited escape hatch rather than a decision.

---

## 2026-08-19 — Two of four symptoms had already been fixed

**ADR-0097 Landing C, found before M0's measurement ran** — by checking the spec's own
decision-bearing claims against the code, which is CLAUDE.md §19.10 applied to a document written
for this epic rather than to one inherited from an earlier one.

`docs/specs/design-system-rewrite/command-surface.md` §2 argues that the plan toolbar is a menu bar
rendered as a row, and lists **four symptoms that follow directly from the shape**. Two of them
describe behaviour that **ADR-0091 M7 had already changed**:

- _"Labels are all-or-nothing per row"_ cited `Toolbar.tsx:286-310`, which is `applyLadder` and the
  head of `measure` and has never held a label pass. The label pass is `computeLadder`'s Stage 1,
  and it labels an **importance-sorted prefix** through `affordablePrefix` — labels fall one at a
  time. That is precisely what M7 shipped, in answer to the product owner's "labels should fall one
  at a time rather than all at once".
- _"The `⋯` is an unnamed container for four named commands"_ — `tier: 3` has **one** occupant in
  the plan toolbar (`float-paths`), M7 made tier 3 admitted-last rather than exiled, and ADR-0093
  then returned `clear-visual-placement` inline and the `⋯` left Row 2 entirely.

§3.2's deletion list also names `LABEL_CHROME_PX` and `LABEL_PROMOTION_MARGIN_PX`, both of which M7
already removed — so the list overstates what the reshape buys by naming things already gone.

**This is the third ADR-0091 M7 fix that this one document describes as a live defect.** ADR-0097's
own register entry records the first: the reshape was costed partly on `CHROME_RESIDUAL_PX`
over-charging Row 2 by ~47 px, and M7 had fixed that too, the constant reading `16` today with its
docblock recording the recovery. One stale citation is ADR-0076 Class 2; three in one document, all
from the same milestone, is a pattern — **a spec written from the epics that preceded it inherits
their problem statements, and a milestone that fixed things does not go back and edit the specs that
complained about them.**

**What it costs, stated rather than absorbed.** The corrections are made in place with the withdrawn
claims struck through, because a reader who meets a four-symptom diagnosis weighs it differently
from a two-symptom one. Symptoms 3 (every width decision is a subtraction — `computeLadder`, four
band floors, a 48 px hysteresis, `CHROME_RESIDUAL_PX`, the `⋯` costing) and 4 (two rows) are
**verified accurate**, and the menu-structure argument — that `TOOLBAR_GROUPS` is a closed
seven-member tuple of nouns, verified exactly as cited — was always the stronger half. But the
proposal now has to carry itself on those, and §6 gains a second gate saying so: M0's report is read
against the 120 px of slack **and** against whether what survives justifies replacing the renderer
on the surface with the most test coverage in the product.

**The generalisable half.** A spec's problem statement is a claim like any other, and it goes stale
in the one direction nobody checks: the problem gets fixed and the document keeps complaining. The
rule that follows is cheap — **before building from a spec, re-verify the symptoms, not just the
design.** Everything in this repository's process already re-verifies the _solution's_ citations;
nothing re-verified the _problem's_, and three of them had rotted.

---

## 2026-08-19 — A gate that answered from an `undefined`

**ADR-0097 Landing C M0.** The measurement that withdrew the menu band took **three passes**, and
the two failed passes are worth more than the result.

**Pass 1 said PROCEED with 307 px of slack.** Three faults, all mine:

- The fixture plan was called `Logic` — five characters, **37 px**. `command-surface.md` §5 risk 2
  is, verbatim, _"165 px of slack is thin, and a long plan name eats it."_ I measured the exact term
  a stated risk is about, at that term's most favourable possible value. An ordinary construction
  plan name (`Riverside — Phase 2 Substructure`) measures **227 px**, and that 190 px is most of the
  reversal.
- Menu triggers were identified as **"anything that paints text"**, which swept in both halves of two
  segmented controls and the `finish-chip` read-out — 24 samples, a 25 px chrome spread. Pricing a
  menu from a segment prices the wrong control. The discriminator is `aria-haspopup`, which is what a
  trigger structurally **is**; on that set the spread is **6 px** across five samples, and `view`
  reads 89 px against `m2-item-widths.md`'s 91 px measured two days earlier.
- The verdict was taken from the **median** of that spread. A gate answered from the middle of a
  spread passes on average.

**Pass 2 reported WITHDRAWN — from an `undefined`.** The edit adding `slackAtWidestChrome` to the
report had silently failed to apply, because Prettier had rewrapped the line the find-and-replace was
matching and `str.replace` does not complain when it matches nothing. So the gate evaluated
`undefined >= 120`, which is `false`, which reads as "withdrawn". **The right answer, produced by a
missing number.** Whichever way that lands it is a vacuous gate, and it would have been the third
this session had it not been checked.

The gate now **throws** when it has no number to judge, rather than answering. That is the rule
worth keeping: _a gate that cannot see its own input must refuse, not default_ — because a default
is indistinguishable from a measurement in the report, and "withdrawn" looked exactly as authoritative
as it would have if measured.

**The silent no-op replace is the session's second.** A `docs/TESTING.md` write earlier the same day
also matched nothing, and was reported as done before the loss was noticed. Both were writes not read
back. The habit that follows is cheap and now applied throughout this file's edits: **assert the
match, then read the file back** — a write you did not verify is a claim, not a change.

**What the measurement finally said.** 1619 px against a 1646 px container: 27 px of slack at the
median chrome, **7 px at the worst**, negative from 1440 down. §3.1's strip estimate was right to
within a pixel; its trigger estimate was 47 px light; its identity estimate was 100 px light. Fourth
consecutive epic whose width expectation its own measurement contradicted, and the fourth in the same
direction — an estimate of what a row can hold, made without a browser, comes out optimistic.

## 2026-08-21 — A debt register entry can prescribe a fix that has gone stale

`docs/TECH_DEBT.md` #158 ("the printed and exported diagram is painted on a near-black ground")
carried both a diagnosis and a remedy. The diagnosis was right and had been confirmed by capturing
the downloaded PNG. The remedy — "a `PRINT_GROUND` the function does not read from the DOM at all"
— was **measured before implementing and rejected**.

The register row predates ADR-0102's criticality ladder. Freezing `resolvePrintPalette` to its
existing literals would have shipped **two inverted label pairings**: white ink on the on-schedule
fill at **3.56:1** — the commonest bar in any programme, a WCAG 1.4.3 failure — and near-black on
the warning amber. The light theme had put dark ink on the lightest fill for exactly that reason.
So the prescribed fix would have made the deliverable worse than the state the row was filed
against, while reading as compliance with the register.

**The rule this adds.** `CLAUDE.md` §19 already says to re-verify a spec's PROBLEM statement,
because a problem goes stale when somebody fixes it and the document keeps complaining. This is the
mirror: **a remedy goes stale when the world it was written against moves**, and it goes stale
silently, because nothing re-reads a remedy until somebody implements it. Both halves of a filed
item are claims. #158's diagnosis survived re-verification; its remedy did not.

**What made the difference was one measurement**, twenty lines of throwaway probe resolving the
canvas scope out of `globals.css` and printing live-vs-fallback for every field the print palette
reads. Two of thirty rows came back with a luminance delta of ±0.99 — a complete inversion — and
nothing short of running it would have shown that, because each literal is individually plausible.

**A second, still-live drift was found on the way and the row had not spotted it.**
`PrintSurface.css` pinned three hexes under a comment claiming they were "PINNED to
`resolvePrintPalette()`'s own light fallbacks so the two can't drift". They had. The escape that
comment missed is in its own last sentence: a `@media print` rule cannot read a runtime JS value,
but it **can** read a custom property. Both sides now read one set of `--print-*` tokens.

**And two register rows were stale in the other direction.** #161c and #161d were filed the same
day the release that resolved them shipped — #161d explicitly labelled "the one item here that is a
product-owner question rather than a defect", when the product owner had already been asked and had
already answered. Left standing, it would have sent them a question they had settled that morning.

## 2026-08-21 — The architecture decision inside a debt fix, recorded where it belongs

The entry above this one records a **process** lesson from closing `docs/TECH_DEBT.md` #158 — that
a filed remedy goes stale as readily as a filed problem. That was the transferable finding, and it
is not the architectural call the same commit made. The deferred review pointed out that the call
was living in two docblocks and nowhere a reader would look, which is that commit's own headline
finding — a comment naming its own trigger is not a record — one level up.

So, plainly: **a fourth non-rebound colour token group was introduced.** `--print-ground`,
`--print-ink` and `--print-muted-ink` are declared at `:root`, rebound by no surface scope, and
read by both `resolvePrintPalette()` and the two print stylesheets.

**The alternative was a `[docs]`-worthy sixth surface scope** — `[data-surface="print"]` with a
complete 31-member family, governed by ADR-0097's closure rules like every other scope. It was
costed and deferred, for one reason only: choosing which of the 31 members genuinely differ on
paper is design judgement nobody had done. A second stated blocker — that the image export has no
DOM node to carry the attribute — was **checked and is false**, and is recorded as false in #163 so
it cannot be cited later as evidence the scope is expensive.

**The precedent leaned on was the wrong one, and two reviewers found that independently.** The
justification given was ADR-0077's `--ground`/`--ground-end` pair. But this repo's own written
discriminator is _"if the thing has a semantic sibling in the base vocabulary, rebind it; if it
does not, pack it"_ — and these three have exact siblings. Invoking the _shape_ of a precedent
while skipping the test that authorises it is how an exception becomes a category. The trio is now
enrolled in `OUTSIDE_THE_CLOSURE` under its own `deferredScopes` key, described as what it is: a
surface family truncated to three members, not a pack.

**The accounting gap it walked through is closed.** The closure gate derived its subject from
`@theme inline`, so its real scope was "every colour token exposed as a utility" rather than "every
colour token" — and a `:root` declaration that is never exposed was invisible to it in all four
directions (not rebound, not orphan, not pack, not reset). Measured: 246 colour-ish `:root`
declarations, 182 family-prefixed, 57 exposed, leaving **seven** unaccounted — the four family
roots and these three. A narrow gap, which is why closing it generally was four lines rather than a
project. `token-architecture.test.ts` now sweeps `:root` and requires every colour token to be in a
family or named outside the closure with a reason. There is no third option, which was the point of
computing the closure in the first place.

---

## 2026-08-22 — A shell control whose subject is an organisation is withheld where there is none

> **This decision is now [ADR-0104](adr/0104-a-shell-control-whose-subject-is-an-organisation.md).**
> Promoted on the independent spec check's recommendation and the product owner's ruling: it
> establishes a rule that governs future shell controls, and it carries a Feature Spec, an
> Implementation Plan and three specialist reviews — more than this file is for. The entry stays
> because the ADR is the decision and this is the account of how it was reached, including where
> the author was corrected.

`docs/TECH_DEBT.md` **#165a**. Three of the thirteen authenticated routes are not
organisation-scoped, and the app shell rendered the Project Explorer on all three: ~298 px of
drawer at 1646 saying _"Select an organisation to browse"_ — on `/onboarding`, beside a card asking
the reader to create their first organisation, where there is nothing to select by definition.

**The rule was never missing.** `app-header.tsx`'s below-`lg` Explorer trigger is already
`{shell && orgSlug ? … : null}`. `tool-rail.tsx` already withholds the six organisation
destinations without a slug — and its test is titled _"renders no destinations outside an
organisation — there are none to show"_, forty lines below a Project Explorer button that was
exempt from it. `BrandLink` branches on `orgSlug === undefined` and points at `/`. `OrgSwitcher`
returns `null` with no organisations. **Four correct answers to one question and one wrong one, in
one 48 px rail** — the ADR-0064 §7 / ADR-0093 shape, at the instance where the register's own rule
says extract rather than repeat.

So the shell derives **one fact** — the Explorer has a root — and a second derived from it — a
drawer is on screen — and routes the drawer column, the Escape rung and the below-`lg` `Sheet`
through them, while the **rail derives the same fact from the `orgSlug` it already has**.

That last clause is a correction, made the same day by the component gate and worth keeping rather
than smoothing over. The first attempt passed `explorerAvailable` down as a prop, argued as "the
shell derives it once and both consumers read it" — but the rail already held `orgSlug` and already
derived the identical condition for the destinations one cluster along, so
`<ToolRail orgSlug="acme" explorerAvailable={false} />` typechecked. **Two guards for one fact that
can silently stop agreeing is this row's own defect, moved one level down into a prop list.** One
source, and divergence is unrepresentable.

`NavigatorRail`'s `orgSlug` went the other way and became **required**, for the same reason read
forwards: both production call sites now guarantee one, so the `"Select an organisation to browse."`
fallback was unreachable code carrying the exact sentence the fix exists to remove. Requiring it
turns the shell's guarantee into a compiler check, and the compiler found every fixture.

**Omit, not shade** (ADR-0082). Its third omit clause is this case verbatim — nothing to show at
all, rather than an action shut by a state the reader can change. The objection worth answering is
that a reader on `/account` with three organisations _can_ change the state: they cannot change it
**here**, because picking one in the switcher navigates elsewhere, and that switcher is two rows up
the same rail, unshaded, already being that affordance. A reason sentence would have been the
sentence #165a reports as useless, moved somewhere quieter. The answer is the same on all three
routes, because the discriminator is the **route**, not the reader's account.

**Two rejected shapes, and why.** A fourth `orgSlug ?` at the call site is not an option — it _is_
the defect, and after this fix the same term is needed in four places. Route `staticData` was
rejected on three counts: it encodes an author's intent beside a data requirement and the two can
diverge; it fails silently in both directions on the next route added, whichever way it defaults;
and `staticData` appears nowhere in `apps/web/src`, so it would be a first. `orgSlug`'s presence is
not an inference about intent — every organisation-scoped route carries `$orgSlug` in its path
**and** `ensureOrgMembership` in `beforeLoad`, so the param is the route tree's own statement of
the fact.

**One formulation trap, avoided because it was named before it was written.** The symmetric-looking
derivation `subject === 'explorer' && available` silently deletes an unrelated behaviour: the
drawer falls back to the Explorer when a context registration goes away while `subject` is still
`'context'`, which is a case the shell's own comment exists for. Keying on the active subject would
leave an empty drawer on an organisation route. The term is **availability, not selection**.

**The sharp finding is the Escape rung, and it was proven rather than reasoned.** That rung guarded
on `drawer.collapsed` alone. With the preference set to open and nothing available to show, an
Escape on `/account` called `drawer.collapse()` — which `use-resizable-panel-prefs.ts` persists to
`localStorage` through an effect — and announced _"Project Explorer closed."_ when nothing was
open. The reader's panel preference died on a trip through their account settings, and the evidence
arrived later, on a plan, with nothing saying why. A fix that suppressed the Explorer by collapsing
the drawer rather than by not rendering it would have passed every other assertion and shipped
exactly this. The test asserts `localStorage`, not the screen, because on that route there is
nothing on screen either way: **the write is the whole defect.**

**And the area's own suites used the broken state as their default fixture**, which is most of the
answer to why nobody saw it. `app-shell.test.tsx` mocked `useParams: () => ({})` and then asserted
the Project Explorer navigation IS present — so five of its six cases described the org-less shell,
and every reviewer read them as describing the product. `drawer-entry-point.test.tsx` had the same
default. This is one layer past ADR-0081's finding: not a capability with no entry point, but a
**defect with a suite that pins it**, where the fixture and the defect are the same thing and
nothing can tell them apart from inside.

Two adjacent findings are **filed rather than absorbed** (#168 below-`lg` Escape closing an
invisible drawer; #169 the actions row rendering empty for non-writers), the first because fixing
it would change behaviour on a viewport the new journey does not drive, and both because #165a's
own wording would otherwise read as more closed than it is.

---

## 2026-08-22 — The #165a spec was written after the build, as a check, and it found four things

`docs/TECH_DEBT.md` #165a shipped with a `ui-architect` design pass and three specialist reviews
and **no Feature Spec and no Implementation Plan**. The product owner caught that and ruled one be
produced as a check before merge.

**The sharpest part is not that PROCESS.md was skipped in general.** The parent epic
(`docs/specs/post-theme-consolidation/`) has an approved spec whose own scope table says of W1 —
the milestone that produced #165 — that its output is register rows _"and the work it may generate
is **specified after it runs**"_. #165a is exactly the work W1 generated. The approved document
commits in writing to specifying it, and that step was skipped.

**How it was made a check rather than a rubber stamp.** `feature-analyst` ran in an isolated git
worktree pinned to `52b6003`, the commit before any of this work — so it could read the problem, the
register row and the original code, and could not read the solution. A spec written with the
solution in view rationalises it; that is the whole reason for the worktree.

**It reached the same core design independently**, which is what makes the exercise worth anything:
omit rather than shade, the same rule on all three routes, reject rooting the Explorer at the
last-active organisation, and no `VITE_` flag. It also independently found **both** of the
implementation's two sharpest discoveries — that `drawer.collapse()` would persist a collapse the
reader never asked for, and that `app-shell.test.tsx` mocks `useParams: () => ({})` and then asserts
the Explorer **is** present, so the suite pinned the defect.

**Three of its arguments are better than the ones that were shipped, and are adopted:**

1. **Why the same rule on all three routes** — not "the route is the discriminator" as a principle,
   but a mechanical fact: memberships come from `useOrganizations()`, a **query**, so a
   membership-keyed rule is a _deferred_ rule. The shell would paint without the panel and add it a
   beat later, moving ~298 px on every `/account` load.
2. **Why omit rather than shade** survives ADR-0083, which drew the **opposite** conclusion for form
   fields. The generalisation that settles both: _shade what the reader came to read and cannot act
   on; omit what has no content at all._
3. **Why rooting the Explorer at the last-active organisation is wrong** — it breaks ADR-0029's
   stated invariant that selection is a pure projection of the URL, so the tree and the switcher
   40 px away would disagree about which organisation you are in. And it cannot help `/onboarding`
   at all, so the withholding rule is needed regardless, leaving two rules discriminated by a fact
   the reader cannot see.

**Four things it found that the implementation had missed. Two are fixed here.**

- **The cause was still in place under a fixed symptom.** `app-shell.tsx` called
  `useExpansionState(orgSlug ?? '')`, so every org-less route wrote a
  `schedulepoint-nav-expanded:` key — expansion state for **an organisation named empty string**.
  The shell did not model the absence; it modelled a blank presence, and each consumer then degraded
  on its own. That is #165a's actual cause, and withholding the Explorer without it would have fixed
  what a reader sees and left what the shell believes. `orgSlug` is now `string | undefined` through
  the hook, with no read and no write when it is absent. Regression test verified red.
- **The persistence assertion was too weak.** It checked the resting value, and a rule that
  collapsed and then restored would leave `collapsed: false` on disk having written `true`. It now
  spies `Storage.prototype.setItem` and asserts no write names a collapse at all.
- **`#165(b)`'s photograph is now stale** and must be re-shot rather than designed from — widening
  `<main>` on `/me/activity` changes the layout that row describes. Recorded on the row.
- **`schedulepoint-active-org` is never cleared and carries no user id** — found while costing the
  rejected option. Filed as **#171**; it is the rule ADR-0098 set deliberately for its sibling,
  decided the other way by accident rather than by argument.

**Two of its open questions are answered here rather than left.** The six organisation destinations
stay withheld on `/account` and `/me/activity` (CQ-4) — that is **entailed** by rejecting the
last-active-organisation rooting, since the destinations need a slug for exactly the same reason the
tree does, and the same objection applies. And the brand tile's `/` on `/onboarding` resolving back
to `/onboarding` (Q-5) is a correct self-link: the home resolver sends a reader with no organisation
there, which is where they already are.

**One of its proposed tasks is deliberately NOT built, and the reason is in the fix's favour.** The
plan carries an `M0-T3` structural gate to catch a fourth org-less route arriving later without the
rule. That gate is unnecessary here, because the rule is **derived from the route param rather than
from a list**: `explorerAvailable` is `orgSlug !== undefined`, so any route added under `_authed`
without an `$orgSlug` is covered the day it is written, with nobody remembering anything. Checked
rather than assumed — of the 14 routes under `_authed`, exactly four lack the param (`/`, which only
ever redirects, plus the three this row is about), and a future one would inherit the behaviour by
construction. The failure direction is also the safe one: a route whose param were named differently
would withhold the Explorer rather than wrongly show it. Recorded so the gate is not built later on
the strength of a plan written without sight of the shape.

**One question is left open on purpose**: the check recommends a short **ADR** rather than this
entry, on the ADR-0093 precedent. That is the product owner's call, not the author's — an ADR is permanent and
this establishes a rule without adding a gate. Recorded as a disagreement rather than resolved
quietly.

## 2026-09-01 — The WBS band's derived bucket, and a claim settled by looking

`docs/TECH_DEBT.md` #71 asked for a non-colour cue on the band's derived **Unassigned** bucket,
which was the same rounded rectangle as a real phase in a different fill — so at any width where
`truncateToWidth` drops the label, colour was the only channel left (WCAG 1.4.1).

**Two specialist reviews reached opposite remedies**, and the disagreement was real rather than a
misunderstanding. Accessibility wanted the fill kept and a dashed outline added, on the reasoning
that a dash "stays visually distinct at any bar height/width above a couple of px", and objected to
the bracket because `derivedLabel` was `--background` — the canvas ground itself — so removing the
fill would paint the name invisible. UX wanted the bracket, matching the Gantt's stated vocabulary,
and answered that objection by moving the ink.

**What settled it was a mockup, not an argument.** Both treatments were drawn on a real canvas at
five bar widths using the product's own `oklch()` tokens read through `getComputedStyle`, its
geometry constants, `truncateToWidth` copied verbatim, and its 11px IBM Plex Sans — with one
control, **Remove colour**, which is the actual 1.4.1 test. At 12px with colour withdrawn the
dashed outline reads as a slightly textured block rather than a different kind of object, because
`--muted-foreground` and `--foreground` are both mid-greys once hue is gone. The product owner's
words were that they could not see the dashed line and it "looks similar to what we have today".

So a reasoned claim from a specialist review was falsified by rendering it. Worth recording for
the same reason ADR-0090's and ADR-0091's width estimates are: **the review was careful, cited its
sources, and was wrong about what a thing looks like** — which is not a class of question reading
can answer.

The accessibility objection was not wrong, only scoped to a careless version of the bracket: the
ink and the fill are one change, and the spec says so.

**Process notes.** The change moves what `token-contrast.test.ts` asserts, so ADR-0105 made it
spec-first (`docs/specs/wbs-bucket-bracket/`) rather than a register row. The spec corrected three
claims in its own brief — most usefully that the band has a golden paint log to re-baseline (it has
none; `paint.wbs-band.test.ts` is its first paint-level test) and that it appears in the screenshot
harness (it does not: `wbsBand` is absent from `DEFAULT_VIEW_TOGGLES`, so the band has never been
photographed by anything).

## 2026-11-07 — The ten Dependabot bumps are taken together, at the versions Dependabot proposed

**What was decided.** #1246–#1255 land as one change off `main`, the way #731 and #807–#816 did
(product-owner approval, 2026-11-07): `@nestjs/{common,core,platform-express,testing}` 12.3.2 with
`@nestjs/swagger` 12.0.5 (#1246 and #1248 together, so Nest stays on one version) and `@nestjs/cli`
12.0.11, `typescript-eslint` 8.72.1, `@tanstack/react-virtual` 3.14.24, `@hookform/resolvers` 6.0.2,
`better-auth` 1.7.14 (api and web), `@tanstack/react-query` 5.105.0, `nodemailer` 10.3.1,
`react-hook-form` 7.91.0 and `@playwright/test` 1.64.1.

**Held to the proposed versions.** The ten were installed pinned exactly, then the carets were
restored and the install re-run, so the lockfile keeps the proposed versions and the specifiers are
Dependabot's. The transitive set moved with them as in the PRs' own lockfiles (`multer` 2.5.0,
`file-type` 22.2.0, `@tokenizer/inflate` 0.5.2, `@better-auth/utils` 0.5.1, `@better-fetch/fetch`
1.3.3, `@tanstack/virtual-core` 3.19.9, `query-core` 5.105.0); `strtok3` resolved to 10.7.0 where the
PR lockfile had 10.6.3, a transitive of `file-type` that no approved bump names.

**Claims re-read, not re-stamped.** Every claim on the ten bumped packages with a registered
citation (75 of the 171) was compared block by block against the old tarball (`npm pack <pkg>@<old>`):
54 are byte-identical and 21 moved or changed. Seventeen blocks are byte-identical at new line numbers,
and their ranges are updated. Two blocks changed and were re-read: `better-auth`'s
`resetPassword` now hashes into a local before `resetCredentialPassword` (same order, same effect), and
`requestPasswordReset`'s expiry reads `|| 3600` rather than `|| 3600 * 1` (still one hour) — so the
R5 anchor and the `reset-link-fragment` spec's table cell now quote the new text. `react-hook-form`'s
`updateValidAndValue` gained guards around the same `setFieldValue(name, defaultValue)` call the
activity-editor-seeding spec cites, so its range is re-cut and the sentence still holds.
`@playwright/test` 1.64.1 still launches the container's Chromium at `/opt/pw-browsers/chromium`
(`PLAYWRIGHT_CHROMIUM_PATH`), measured with a one-off `chromium.launch` and no install.

**No changeset**, as with #731: nothing a user sees changes, so no release is cut for it.
