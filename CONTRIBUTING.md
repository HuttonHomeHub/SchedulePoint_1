# Contributing to SchedulePoint

Thank you for contributing! This guide explains how we work. It complements the
project operating manual, [`CLAUDE.md`](CLAUDE.md), which is the source of truth
for standards.

## Code of Conduct

By participating you agree to uphold our [Code of Conduct](CODE_OF_CONDUCT.md).

## Getting set up

See [`docs/DEVELOPMENT.md`](docs/DEVELOPMENT.md). The short version:

```bash
corepack enable          # provides pnpm
./scripts/setup.sh       # deps, .env, local Postgres
pnpm dev
```

A local database volume from before 1.1 must be recreated: 1.1 replaced the migration history with one
baseline, so `prisma migrate deploy` cannot upgrade it (`docker compose down -v`, then start again).
`scripts/e2e-local.sh` resets its own `app_test` by itself when it finds one.

## Workflow

1. **Find or open an issue** describing the change. Search first to avoid
   duplicates.
2. **Branch** from up-to-date `dev`: `feat/<slug>`, `fix/<slug>`,
   `docs/<slug>`, or `chore/<slug>`.
3. **Make small, focused commits** using
   [Conventional Commits](https://www.conventionalcommits.org/). `pnpm commit`
   launches an interactive prompt if you'd like help.
4. **Add tests** for new behaviour and a **regression test** for every bug fix.
5. **Update documentation** touched by your change (docs/, README, CLAUDE.md).
6. **Add a changeset** for user-visible changes: `pnpm changeset`.
7. **Open a pull request** into `dev` and fill in the template.

## Before you push

Your change must pass locally what CI enforces:

```bash
pnpm prepush
```

It runs formatting, lint, typecheck, unit tests and every `check:*` gate, and names what failed
(`docs/TESTING.md`, "Before you push").

Git hooks (Husky) run `lint-staged` and commitlint automatically, but running
the full suite yourself avoids CI round-trips.

## Commit message format

```text
<type>(<scope>): <subject>

[optional body — the "why", wrapped at 100 cols]

[optional footer(s) — e.g. "Closes #123" or "BREAKING CHANGE: ..."]
```

- **Types:** `feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert`
- **Scopes:** `web, api, config, types, db, ci, docs, deps, release, repo`
- Imperative, lower-case, no trailing period, subject ≤ 100 chars.

Examples:

```text
feat(api): add a recurring job scheduler
fix(web): prevent double-submit on the sign-up form
docs(repo): document the release process
```

## Pull request expectations

- One logical change per PR; keep diffs reviewable.
- CI green, at least one approving review, and CODEOWNERS satisfied.
- Rebase on `dev` rather than merging it in; we **squash-merge** into `dev` with a
  Conventional Commit title. `main` only receives `dev`, as a merge commit, at a release.
- UI changes include before/after screenshots and note accessibility impact.

## Branch protection (required checks)

`dev` and `main` are protected by rulesets (since 2026-11-30, reversing the 2026-09-11 decision
not to protect `main`; `docs/DECISIONS.md` has both entries, and CLAUDE.md §8 the rules).

- Changes reach `dev` and `main` only through pull requests; no force push, no deletion.
- **One required check, named `build`.** It is the last job in
  [`.github/workflows/ci.yml`](.github/workflows/ci.yml) and passes only when every other CI job
  succeeded, so the rulesets never list the individual job names. That is deliberate: this
  section used to list those names for a ruleset to copy, and the list went stale twice (a deleted
  job, then a job split into shards), and a required check whose name never reports leaves every
  pull request pending for ever. A job added to `ci.yml` must be added to `build`'s `needs`.
- `main` accepts merge commits only; `dev` accepts squash or merge.
- The release tags (`api-v*`, `web-v*`, `v*`) cannot be moved or deleted.
- CodeQL and the PR-title check run on every pull request and are **not** required checks; read
  them before merging (CLAUDE.md §19.9).

## Reporting bugs & requesting features

Use the [issue templates](.github/ISSUE_TEMPLATE/). For security issues, do
**not** open a public issue — follow [`SECURITY.md`](SECURITY.md).

## Questions

Open a [discussion](https://github.com/HuttonHomeHub/SchedulePoint_1/discussions). Thanks
again for helping make SchedulePoint better!
