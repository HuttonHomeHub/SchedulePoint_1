# ADR-0138: A shard count is set by where the constraint changes hands

- **Status:** **Accepted** — 2026-09-12
- **Date:** 2026-09-12
- **Amended:** 2026-10-12 (`docs/TECH_DEBT.md` #491) — the four shards were re-packed from fresh
  durations and the budget re-derived; the count stays four. See "Amendment 2026-10-12" at the end
  of this file.
- **Amended:** 2026-11-13 — the fifth web shard was built after a shard was cancelled by its
  30-minute timeout; the count becomes five. See "Amendment 2026-11-13" at the end of this file.
- **Amended:** 2026-12-07 — the five shards were re-packed on eight runs' medians after both
  restated triggers fired; the count stays five. See "Amendment 2026-12-07" at the end of this file.
- **Amended:** 2026-12-09 — a sixth web shard, the owner's choice, because the slowest web shard set every
  pull request's CI time; the count becomes six. See "Amendment 2026-12-09" at the end of this file.
- **Deciders:** product owner ("Approve — build it", 2026-09-12, on the four-shard spec); this pass
  (the milestone slicing, the approval gate's verdict, and every measurement that changed a number)
- **Extends:** ADR-0058 (a gate that fails on day one gets deleted rather than fixed), ADR-0076
  Class 1 and Class 3 (an uncomputed count; a claim asserted and never checked), ADR-0093 (a census
  needs a pinned positive case), ADR-0105 (a shared gate is a full-spec trigger), ADR-0110 D5 (a gate
  is finished when the defect it names has made it fail), ADR-0136 (a rule is enforced where the
  artefact lands, and the roster is derived)
- **Supersedes:** nothing.
- **Spec:** [`docs/specs/ci-sharding/`](../specs/ci-sharding/)
- **Measurement:** [`docs/specs/ci-sharding/m4-measurement.md`](../specs/ci-sharding/m4-measurement.md)

## Context

`.github/workflows/ci.yml` declared three jobs, and one of them — `e2e` — ran **46 `test:e2e`
invocations as sequential steps on a single runner**. It was the critical path of every CI round
trip, at **40–47 minutes across four samples**. On a repository whose one merge gate is a human
reading check runs (`CLAUDE.md` §19.9, and §8: `main` carries no branch protection), that is the
cost of every correction, however small.

The obvious remedy is a matrix, and the reason this needed an ADR rather than a workflow edit is
that **the obvious remedy has a ceiling, and the ceiling is not where a reader looks for it.**
`docs/TECH_DEBT.md` #301 filed the problem with a table whose "critical path" column was the slowest
**end-to-end job** — the right quantity for a row about that job, and the wrong one for choosing a
shard count, because the `quality` job runs alongside and this epic does not touch it. Measured
against **whole-CI wall clock**, three shards buy 13.0 min and four buy 12.7: a gap of **sixteen
seconds**, not the minute and a half the row implied. Past four, nothing improves at all.

So the question is not "how far does this shard?" but **where does the constraint change hands?** —
and the answer was knowable before a line was written.

## Decision

**D1 — Split `e2e` into `e2e-api` and a four-entry `e2e-web` matrix.** Four, because that is where
the slowest web shard drops below `quality` and the binding constraint passes to a job this epic
does not touch. A fifth shard spends a runner to buy nothing. `fail-fast: false`, because the whole
value of sharding is lost if one red shard cancels the other three and hides what they would have
said.

**D2 — The assignment is a per-step `if:` condition, not a suite list in the matrix.** The 44 steps
carry load-bearing comments — which flag each suite pins, which defect it was written for — and a
list of script names in a `matrix` entry carries none of that. This is the same ruling
`check:ci-roster` already made for the gate steps (ADR-0136), extended to the suite steps.

**D3 — The assignment is derived, and the derivation is checked by a second one.** Longest-
processing-time-first over measured durations, with a name tie-break so it is reproducible.
`check:e2e-roster` then recomputes the four shard totals **from `ci.yml`'s own conditions** and
compares. Two derivations from different inputs reaching the same answer is the property; an
eyeballed assignment has no such property.

**D4 — The balance is printed and never asserted.** No gate in this epic carries a wall-clock bar.
Five samples of the same unchanged job span 14.5 %, and two of the slowest changed no test and no
workflow at all — so a duration assertion here would fail on a slow runner and be deleted rather
than fixed, which is ADR-0058's rule verbatim. A suite with no recorded duration is charged the
**largest** measured, never zero: a zero lets a new suite ride free in a packing.

**D5 — A timeout is a per-job runaway guard derived from that job's own expected duration, not a
per-epic constant.** See §"The defect this epic shipped" below; this clause exists because the first
version was a per-epic constant and it cancelled a healthy job.

**D6 — The 499 s API suite is deferred on a named, measured trigger**, not on "it is a different
mechanism". Splitting it buys **zero** whole-CI wall clock while `quality` sits underneath it. The
trigger is `quality` dropping below 690 s in two consecutive runs.

**D7 — No changeset and no release.** Nothing under `apps/` changes in any slice, so no image, no
migration, no bundle and no product behaviour is affected. The epic's terminal condition is
"merged", not "released".

## Consequences

**Measured, 2026-09-12: 40–47 min → 29.6 min (two jobs) → 12.2–12.3 min (four shards, n = 2).**
Between 3.3× and 3.8× faster, against the range rather than against a point. In both sharded runs the
slowest end-to-end job is below the **same run's** `quality` — 662 against 735, and 677 against 731 —
a within-run comparison that between-run variance cannot move, so **the end-to-end work is no longer
CI's critical path**, which is what the epic was for. Which end-to-end job is slowest **changes
between the two runs** (a web shard, then the API job), which is §1.3's prediction landing rather
than noise: at four shards those two are neck and neck and the constraint has passed to `quality`.
Every figure is in the measurement document with its sample size beside it.

**A hole closed that predated the sharding.** Nothing had ever asserted that `ci.yml`'s 44 web steps
matched `apps/web/package.json`'s 44 scripts; they agreed by hand. `check:ci-roster` reads root
`check:*` gates and stops there, and `check:counts` counts `e2e-*` **directories** — a different
quantity, since two suites share `./e2e-account` — so that count can be right while a suite is
unwired. Neither could see this in either direction. The gate shipped **before** the shards
deliberately: the roster lands before the roster gets more complicated.

**Runner queue time, §1.5's honest unknown, is answered: 1–4 seconds per job**, across both sharded
runs. It does not dominate, so the stated lever (fewer shards) never had to fire. Bounded rather
than over-read: public repository, no competing run in flight, `cancel-in-progress` capping
self-contention. A second contributor running concurrent PRs is the condition to re-measure.

**A named open assumption is closed, and its answer was not the worried one.** §1.4 left it unknown
whether the 410 s between the fastest and slowest pre-epic run lands in the web suites, the API
suite or the setup, and flagged that if it were the web suites the shard budget would have less
headroom than it looked. Four measurements of each segment say it is in **all** of them — web total
1,616–2,049 s (21 %), API suite + pairwise 426–640 s (33 %), per-shard fixed cost 86–112 s (23 %).
The reference run was a high draw across the board, which is why the instruction to a future reader
is "re-measure `W`" rather than "re-measure the slow suites".

**Refining the packing is now known to be below the noise.** Packed spread **17 s**; measured
suite-time spread **156 s and 123 s** across the two runs — and the same shard, on the same commit
thirteen minutes later, swings by up to **27 %**. The web total itself is measured four times at
**1,616–2,049 s, a 21 % range**, with the shipped budget packed from the top of it. D4's refusal to
assert a duration anywhere is that number's direct consequence.

## What this epic got wrong, and how each was caught

Recorded because the pattern is the useful part: **instruments and documents were wrong more often
than the code was.**

**1 — The gate printed a correct-looking summary with two regex bugs in it.** `stepsIn` shipped a
group that ran past the end of its own step, pairing step N's shard with step N+1's script; the fix
for that — `[ \t]+(?!run:|- )` — does not work and looks like it does, because the quantifier
backtracks one space so the lookahead lands on a space rather than on the dash. Written
`(?![ \t]*(?:run:|- ))` the test is made at the line's start with nothing to backtrack into. Neither
was visible against the real workflow, which cannot exhibit either, and neither was caught by
reading the expression. Both went red against a fixture. This is ADR-0110 D5's whole argument: a
gate is finished when it has been **made to fail** by the defect it names.

**2 — Two assertions could not fail, and a mutation sweep found them.** M1's prefix-guard case was
green against its own mutation **and** its docblock's stated reason was wrong: `(?![:\w-])` does not
stop `test:e2e` matching inside `test:e2e:minimap` (the greedy optional group already handles that);
what it stops is a neighbouring script whose name merely begins the same way, `test:e2e-smoke` or
`test:e2extra`, which would make the **base** suite read as wired by a step running something else.
M2's `missingFrom` "sorted" case passed an input that was already sorted, so deleting the `.sort()`
left it green.

**3 — `check-build-contract` read only the first build step**, by a non-global `exec`. Proven rather
than assumed: with `@repo/layout` deleted from the second job's step, the gate printed
`Build contract OK — 5 shared package(s) built by every consumer`. M2 created the second step, so
this defect was **created and found inside the same milestone**.

**4 — The defect this epic shipped.** M2's first CI run cancelled `End-to-end tests (web)` at
30m08s, on a `timeout-minutes: 30` added in the same commit and described there as "a runaway guard,
not a bar". It was a bar, and it fired on a job doing exactly what it was designed to do. The
approved spec says 30 "on each e2e job" and derives it against "a ~11 min projection" — sound for the
**end** state, and silent about the **intermediate** state that milestone creates, where §1.3 of the
same document projects the web job at 35.8 min. **The guard sat below the projection in the document
containing both numbers**, and nobody put them side by side, including me, twice: once writing the
commit that added it and once reading the spec line that specified it. D5 is the correction.

**5 — The approval gate fired, and the re-derivation it produced was wrong in the other direction.**
M2 landed at 29.5 min against 35.8 projected, 17.5 % under. Diagnosed as sampling rather than
modelling: M0's reference put the web total at 2,049 s, near the top of the 1,610–2,096 s range the
pre-split samples imply. Re-deriving from M2's 1,616 s gave a worst shard of 425 s; measured, it ran
**556 s — 31 % above**. So two single-sample estimates, one 17 % high and one 31 % low, from the same
variance. **The conservative budget held (556 < 593) and the re-derivation would have been
exceeded** — an argument for packing from a pessimistic sample rather than tuning to the latest one.
The verdict was PROCEED either way, because both figures sit below `quality`.

**6 — The projection that depended on the disputed number was wrong; the one that did not was
right.** M2's whole-CI projection is a function of the web total, and it was out by 17 %. M3's is a
function of `quality`, which the epic does not touch, and it was out by 3 %. That is a property of
the model's inputs rather than luck, and it is the reason D1's ceiling argument survived a badly
sampled `W`.

**7 — The approved plan's own closing instruction was wrong about this repository.** Task 4.2 said
to keep `docs/TECH_DEBT.md` #301 and mark it `closed`. `docs/TECH_DEBT.md`'s stated rule is that
rows are **deleted** when done, and `check:debt-status` A2's vocabulary is
`open`/`deferred`/`standing`/`unverified` with no `closed` in it — so following the plan would have
failed the gate. The plan's underlying worry is right and is served differently: the ledger entry
points at the measurement document, which carries the corrected ceiling, so a reader following the
number reaches the right place.

**8 — And the spec created a drift finding in the act of flagging one.** §4.9 records, carefully and
as a service to the next reconciliation pass, that ADR-0137 is absent from `CLAUDE.md` §16 — the
ADR-0132 finding (`docs/TECH_DEBT.md` #291) recurring. **It is not absent.** The register entry
landed in `3c4a6161` at 22:50 on 2026-09-11 and the spec's claim was written in `0825fe0a` at 00:30
on 2026-09-12, **100 minutes later, against a tree that already had it.** ADR-0076 Class 3, in a
paragraph whose subject is exactly that class, written by the same hand in the same session. Nobody
would have caught it by reading, because the paragraph reads as diligent; it took one `grep`. The
spec's note is corrected in place rather than deleted, because the corrected version is more
instructive than a clean file.

## Options considered

- **Do nothing.** Rejected: 46 minutes is the cost of every correction on a repository whose merge
  gate is a person reading a check list.
- **Two, three, six or eight web shards.** Two and three leave the web side on the critical path;
  six and eight spend runners to buy nothing, because `quality` is underneath. Four is where the
  constraint changes hands.
- **Merge suites to reduce the step count.** Rejected: it changes what a red check means and takes
  away the per-suite flag pinning the suites exist for. `scripts/e2e-local.sh` and
  `scripts/e2e-sweep.sh` are byte-unchanged across this epic, checked rather than asserted.
- **Concurrency within one runner** (Playwright workers). Rejected: the suites share one database,
  so parallelism inside a job is a data race rather than a speed-up. Sharding gives each job its own
  disposable Postgres, which is what makes the split safe.
- **A computed packer that rewrites `ci.yml`.** Rejected for now: generated workflow YAML would
  destroy the load-bearing per-step comments (D2), and §5.2's 9:1 ratio says the packing is not where
  the remaining seconds are.

## Re-open triggers

Derived, so a future reader checks them rather than re-arguing the shard count: web total above
2,372 s; browser install above 128 s; `quality` below 690 s in two consecutive runs (the API-suite
trigger, D6); or the measured shard spread ceasing to dominate the packed spread.

**The CPM engine is not imported and no migration runs**, so the ADR-0034 recalculation parity gate
is untouched in its honest form: there is nothing here to hold parity for. `apps/` contributes zero
files to this epic's diff.

## Amendment 2026-10-12 — the four shards are re-packed, not widened (`docs/TECH_DEBT.md` #491)

**What happened.** The first re-open trigger fired: the web total re-harvested from run
`38290423490` is 3,567 s across 50 suites against 2,372 s, and the committed assignment had drifted
to suite sums of 657 / 1,070 / 995 / 845 s, which put shard 2's 1,172 s above `quality`'s 1,103 s.

**Decision (product owner, 2026-10-12: "Just rebalance four").** D1's rule is unchanged and its
output stays four. The `if: matrix.shard == N` conditions were re-assigned by a longest-processing-time
pack of `scripts/e2e-durations.json`, keeping the three production-build suites together: suite sums
**893 / 891 / 891 / 892 s**. No fifth shard and no three-run re-measure first; the five-shard design
is kept as the documented alternative in [`docs/specs/e2e-fifth-shard/`](../specs/e2e-fifth-shard/).

**The budget moved with it.** `SHARD_BUDGET_SECONDS` is 752 s (the API job's 857 s less a shard's
~105 s fixed cost; it was 593 s from a 690 s API job). A four-way pack is ~892 s a shard, **above
that budget**. That is stated rather than hidden: the gate prints and never asserts it (D4), and the
gap is the argument for five.

**Trade-off, on one sample.** The worst shard projects to ~1,000 s of wall time against `quality`'s
1,103 s, about 10 % clear, and the 27 % swing recorded under Consequences would cross it. Accepted by
the owner.

**Re-open trigger added.** A CI run in which a web shard is slower than `quality` again: build the
five-shard design (M0's measurement first, as its plan says). The earlier triggers stand.

## Amendment 2026-10-13 — re-packed on three runs' medians, and the trigger restated (pre-1-0-hardening M1)

**Evidence.** The 2026-10-12 pack projected 893 / 891 / 891 / 892 s of suite time from one run. Four
runs since measured the slowest web shard at 1,178 / 1,064 / 1,136 / 1,157 s (runs 38302288727,
38314679272, 38315222823, 38317448630), shard 4 each time. Per-step timings from the last three show
why: each shard's fixed cost (job wall less its suite steps) was 90-174 s over twelve shard-runs, median
114 s, with **no consistent shard-4 overhead**. The plan had assumed one; the data says shard 4 was slow
because its suite sum was 923-1,036 s, the suites having outgrown the single run they were packed from.
Run 38317448630's base `test:e2e` took 272 s against ~390 s on the others, which is why per-suite
**medians** are used.

**The re-pack.** `scripts/e2e-durations.json` now holds those medians (3,760 s across 50 suites) and a
longest-processing-time pack, with `csp`, `forced-colors` and `splitting` kept as one unit, gives suite
sums of **936 / 936 / 953 / 935 s**. With the uniform 114 s fixed cost the projected shard walls are
**1,050 / 1,050 / 1,067 / 1,049 s**, an 18 s spread against the 30 s target. The `if: matrix.shard == N`
conditions and the `ci.yml` comment were rewritten from it.

**Why the 2026-10-12 trigger can no longer be met.** "A web shard slower than `quality`" fired on all
four runs, and no four-way pack satisfies it: `quality` fell to 676-698 s on the last two runs while the
web suites sum to ~3,760 s, ~1,050 s a shard even when perfectly balanced.

**Trigger, decided by the product owner on 2026-10-13.** Build the five-shard design in
[`docs/specs/e2e-fifth-shard/`](../specs/e2e-fifth-shard/) when the slowest web shard's median over three
consecutive runs exceeds 1,250 s, or any shard is cancelled by its 30-minute timeout. The earlier
re-open triggers stand.

**Acceptance, to be recorded after merge.** The three runs that follow should show the slowest shard
below 1,147 s on at least two of three and the four shards within ~120 s. That is a reading, not a gate
(D4); if it is missed a tech-debt row is opened rather than a third re-pack on one reading.

**Acceptance reading, 2026-10-13 (pre-1-0-hardening M1 Task 1.2 step 4).** Four `ci.yml` push runs on
`main` after the re-pack (job wall, seconds; run 38379259195 for #964 was cancelled by the next push
and is excluded):

| Run (PR)           | Shard 1 | Shard 2 | Shard 3 | Shard 4 | `quality` | Slowest shard | Spread |
| ------------------ | ------- | ------- | ------- | ------- | --------- | ------------- | ------ |
| 38362835289 (#962) | 1,032   | 1,067   | 1,057   | 1,031   | 688       | 1,067         | 36     |
| 38371797515 (#963) | 1,062   | 1,061   | 964     | 856     | 899       | 1,062         | 206    |
| 38379361804 (#965) | 994     | 828     | 1,036   | 1,063   | 671       | 1,063         | 235    |
| 38388415840 (#966) | 1,024   | 837     | 1,047   | 912     | 1,058     | 1,047         | 210    |

- **Slowest shard below 1,147 s: met on 4 of 4** (1,047 to 1,067 s; before the re-pack it was
  1,136 to 1,178 s).
- **The four within ~120 s: missed on 3 of 4** (spreads 36 / 206 / 235 / 210 s). The shortest shard
  rotates (4, 4, 2, 2), so the spread tracks run-to-run variation in the suites, not a shard that the
  pack under-filled. Per the plan, no second re-pack is made on this reading; the gap is recorded as
  `docs/TECH_DEBT.md` #502 with its own trigger.
- The fifth-shard trigger above is not near: the slowest shard's median over these four runs is about
  1,062 s against 1,250 s.

## Amendment 2026-11-13 — a fifth web shard, after a shard was cancelled by its timeout

**Trigger.** The 2026-10-13 amendment named two: the slowest web shard's median over three consecutive
runs above 1,250 s, or any shard cancelled by its 30-minute timeout. The second fired on PR #1357:
"End-to-end tests (web shard 2)" was cancelled at 16:26:06Z after starting 15:55:53Z, with every suite
it had run passing and six still to run.

**Evidence** (job logs read with `gh api`, step time taken as step start to next step start).

- Run 43447550605 (PR #1355, head f9057c4b, all four shards green): suite steps summed to 1,570 /
  1,643 / 1,164 / 1,016 s, 5,392 s in all, against 3,950 s recorded in `scripts/e2e-durations.json`
  (2026-10-13). Job wall was 1,657 / 1,740 / 1,262 / 1,121 s, so shards 1 and 2 were already inside
  about 5 minutes of the timeout while passing.
- PR #1357 (head 63a84cb3): shard 1 took 1,539 s and shard 2 was cancelled at 1,813 s with 1,725 s of
  suite steps done. The two PRs' figures for one suite differ by up to about 30 %.
- What grew: base `test:e2e` 389 to 510-660 s, `edit` 124 to 527-604 s (five two-user pen-handoff
  journeys with real 45-54 s waits, in web 1.9.0), `workspace-chrome` 510 to 745-823 s, `multi-select`
  29 to 168-183 s. One more 130 s journey is about to land in `edit`.
- Fixed cost (job wall less suite steps): 87-105 s on #1355 and 88-100 s on #1357.

**Why four cannot hold.** 5,392 s plus the planned 130 s is 5,522 s. A perfect four-way pack is
~1,380 s of suite time and ~1,480 s of wall time, so no four-way pack meets the 1,350 s (22.5-minute)
ceiling the re-pack was asked to meet, which leaves 25 % under the timeout. The owner chose a fifth
shard over raising the timeout on 2026-11-13, having declined one on 2026-10-12.

**Decision.** D1's count becomes five. A longest-processing-time pack over the new durations, with
`csp`, `forced-colors` and `splitting` kept as one unit on shard 1, gives suite sums of 1,089 / 1,109 /
1,108 / 1,108 / 1,108 s and, with ~97 s of fixed cost, a projected ~1,205 s a shard (20 minutes).
`timeout-minutes: 30` is kept; it is ~1.5 times the projection. `scripts/e2e-durations.json` carries the
new figures with their provenance: one run, not a median, because it is the only fully green run
since the editing suite grew. The `ci.yml` comment, `CLAUDE.md` §19.9 (eleven checks, five shards),
`CONTRIBUTING.md`, `.claude/agents/devops-reviewer.md` and `docs/TESTING.md` were updated with it.

**Triggers, restated.** Any shard's job wall above 1,350 s on a run whose head is otherwise green, or
any shard cancelled by its timeout again, or the recorded durations found to be more than ~25 % below
a fresh measurement (`docs/TECH_DEBT.md` #590, which records that the 2026-10-13 figures had drifted to
73 % of measured with nothing gating it). The 2026-10-13 trigger of 1,250 s on the median of three
runs stands as a reading; nothing asserts it.

**Acceptance, to be recorded after merge.** Read the first three green `ci.yml` runs on `main` per
`CLAUDE.md` §19.9: the slowest shard's wall below 1,350 s on each. That is a reading, not a gate (D4).

## Amendment 2026-12-07 — the five shards re-packed on eight runs' medians

**Trigger.** Both of the 2026-11-13 restated triggers fired. Web shard 2's job wall was above 1,350 s on
green heads, at 26-27 minutes in 13 of the 40 CI runs read on 2026-12-07; and web shard 1 was cancelled
by its 30-minute timeout on PR #1419 (2026-12-01, 21:53:35Z to 22:23:50Z, every suite it had run
passing). The re-run of that pull request passed with shard 1 at 18 minutes, so the timeout was the
shard's spread, not a hang.

**Evidence.** The jobs API of the eight most recent CI runs whose five web shards all passed (47764029005, 47764281568, 47764410688, 47764465770, 47764525268, 47764589016, 47764692343, 47764760838;
Dependabot pull requests of 2026-12-07). Each suite's figure is its step's start-to-completion time,
and `scripts/e2e-durations.json` now holds the **median of the eight**, not one run: the single run
behind the 2026-11-13 figures is what drifted. The 51 web suites sum to 5,907 s. Over the
2026-11-13 assignment those medians give suite sums of 1,019 / 1,467 / 1,063 / 1,183 / 1,175 s, which is the shard 2 CI was showing.
Fixed cost (job wall less suite steps) was 76-127 s across the forty jobs, median 101 s.

**Decision.** The count stays five and the timeout stays 30 minutes. The pack is the smallest change
to the 2026-11-13 assignment that balances it: three suites leave shard 2 (`authoring-flow` and
`recently-deleted` to shard 3, `gantt` to shard 1), with `csp`, `forced-colors` and `splitting` still
one unit on shard 1. Suite sums become 1,185 / 1,180 / 1,184 / 1,183 / 1,175 s; with the 101 s fixed cost, a projected
1,286 / 1,281 / 1,285 / 1,284 / 1,276 s a shard, about 21.4 minutes and under the 1,350 s ceiling. A full
longest-processing-time pack reaches the same balance but moves 39 of the 51 suites.

**Triggers stand as restated on 2026-11-13.** Re-harvest from several runs, not one, when they fire
again.

## Amendment 2026-12-09 — a sixth web shard

**Why.** No trigger fired: every shard was inside the 1,350 s ceiling on most runs and none was cancelled.
The reason is D1's own question, where the constraint sits. On the six most recent green CI runs before this
change (48265910567, 48267023622, 48272777710, 48278009195, 48312938094, 48317293249; 2026-12-09) the
slowest web shard took **1,358-1,587 s** and set the whole run's wall time (1,363-1,599 s), while `quality`
took 1,004-1,288 s and `e2e-api` 988-1,279 s. The web shards were still the critical path, by about five
minutes. The owner chose six on 2026-12-09.

**Decision.** D1's count becomes six; the timeout stays 30 minutes. The pack is the fewest moves from the
2026-12-07 assignment over the same medians (`scripts/e2e-durations.json`, 5,907 s): twelve suites move to
shard 6 and none moves between the other five. From shard 1, `gantt` and `axis-markers`; from 2, `public`,
`library`, `assignment-lag` and `unsaved-work` (`edit`, 942 s, stays alone with `authoring`, and is the
floor no pack can go under); from 3, `narrow-shell` and `copy-paste`; from 4, `multi-select` and `account`;
from 5, `activity-editor` and `minimap`. `csp`, `forced-colors` and `splitting` stay one unit on shard 1.
Suite sums **988 / 980 / 984 / 986 / 986 / 983 s**; with the 101 s median fixed cost, a projected
~1,085 s a shard, about 18 minutes. Five of the six shards each give up about 200 s, so it takes at least
two moves from each (four from shard 2, whose suites beside `edit` are small); a full
longest-processing-time pack reaches no better balance and moves most of the suites.

**What changed with it.** `matrix.shard` and twelve `if:` conditions in `ci.yml`, with its comment;
`CLAUDE.md` §19.9 (twelve checks, six shards) and §16; `.claude/agents/devops-reviewer.md` (nine jobs, six
shards); `docs/TESTING.md`. `CONTRIBUTING.md` names no count. The `build` job's `needs` names `e2e-web`, so
it covers the sixth matrix entry with no edit.

**What to expect.** At ~1,085 s a web shard sits at or under `quality` and `e2e-api` on most runs, so the
constraint passes to them, which is where D1 says a count stops. A seventh shard would buy nothing until
those two jobs are shorter.

**Measured on this pull request's own run** (run 48421371911, head 07f1a28a, every job green; job wall,
seconds, with suite steps in brackets): shard 1 1,053 (959), shard 2 1,179 (1,021), shard 3 1,315 (1,216),
shard 4 1,053 (961), shard 5 991 (878), shard 6 915 (819). `quality` 955 and `e2e-api` 1,272. Whole run
1,321 s, against 1,363-1,599 s on the six runs above. Fixed cost was 92-158 s, median 98 s. Five shards came
in at or under the ~1,085 s projection. Shard 3 did not, because its base `test:e2e` step took 638 s against
the 499 s median, which is one run's reading. The 1,350 s trigger did not fire. If the base suite stays near
640 s, re-harvest the medians from several runs before re-packing, as the 2026-12-07 amendment says. On this
run the slowest web shard and `e2e-api` finished within 43 s of each other, so the constraint is changing
hands, as D1 predicts.

**Triggers stand as restated on 2026-11-13.**
