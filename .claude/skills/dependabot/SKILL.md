---
name: dependabot
description: Take SchedulePoint's open Dependabot pull requests all the way into dev - combine them, re-verify the registered dependency claims, fix what the bumps break, and squash-merge once every check passes. Use when the user asks to handle, review, merge or "tackle" the Dependabot (or dependency update) pull requests.
---

# Dependabot: from open pull requests to merged into dev

The standard is **one pass to merged**. A red `check:claims`, lint or format failure on a Dependabot
pull request is the expected work, not a reason to stop and report (owner, 2026-12-01). Ask the user
only when a bump changes what users see, or needs a decision the repository has not already made.

This covers `dev` only. Nothing here touches `main`, tags or releases; a release is the owner's "Ship
It" (`.claude/skills/ship-it/SKILL.md`).

## 1. Read the batch

```bash
git fetch -q --prune origin
gh pr list --author app/dependabot --state open --json number,title,headRefName,mergeable
```

For each, read the update table in its body (`gh pr view <n> --json body`) and the check runs on its
current head (CLAUDE.md §19.9: dedupe by name, newest run wins). Note every **major** bump.

## 2. Combine them into one branch

Separate Dependabot pull requests all edit `pnpm-lock.yaml`, so merging one conflicts the rest and
each then needs a fresh ~25-minute CI run. Unless there is only one, combine them:

```bash
git checkout -b claude/deps-<yyyymmdd>-<id> origin/dev
git merge --no-edit origin/<each dependabot branch>   # one at a time
```

On a `pnpm-lock.yaml` conflict, take `dev`'s side (`git checkout --ours pnpm-lock.yaml`), finish the
merge, and once every branch is in, regenerate the lockfile in a container:
`pnpm install --lockfile-only --ignore-scripts`. Check each `package.json` change landed. Do not wait
on `@dependabot rebase`: it can take longer than doing this.

A major bump that needs more than a version change (a migration, an ADR) stays out of the combined
branch: leave its pull request open and tell the user what it needs.

## 3. Run the checks, and fix what fails

Run the repository's checks in a throwaway `node:22-bookworm` container on a copy of the tree,
installed with `--frozen-lockfile --ignore-scripts` (CLAUDE.md §19.8 names `pnpm prepush`). On the
owner's 3 GB development box the whole gate does not fit: run the `check:*` gates, then `typecheck`
with `turbo --concurrency=1` and `NODE_OPTIONS=--max-old-space-size=1800`, then unit tests per
workspace, and say in the pull request that web lint was left to CI.

- **`check:claims` names a package:** run
  `pnpm claims:reverify <package> --to <installed version> --write` for each one. If every claim is
  unchanged or only moved, it updates the register; otherwise it writes nothing and prints the ones
  whose cited code changed. For each changed claim, read the old
  and new code it prints and the files that cite it (`citedBy`). If the claim still holds, re-point
  its `lines` and `anchor` at the new code. If the library's behaviour changed, reword the prose that
  cites it (a code comment, or a dated note in an ADR or spec, never a rewrite of what was decided),
  then re-point it. Re-run with `--write --accept <ref>` for each. Never edit the register only to pass the gate.
- **A moved claim** is unchanged text at new lines. When its prose describes behaviour beyond those
  lines ("never rethrows"), skim that package's changelog for the file too.
- **Lint or format failures from a tool bump:** fix the code to the new rule.
- **better-auth:** re-run the used, expired, unknown and user-gone cases in
  `apps/api/test/password-reset.e2e-spec.ts` against a throwaway Postgres (ADR-0074), plus the mail
  specs. **A Docker base image:** build both images and check `/api/v1/health`. **A major:** read its
  changelog or release notes and say what was checked in the pull request.
- **Release tooling** (`@changesets/*`, commitlint, Prettier): run the command it powers once.

If the batch updates runtime dependencies of `apps/api` or `apps/web`, add a patch changeset naming
those apps, or the next release publishes no new image and the updates never reach the live app.

## 4. Open, watch, merge

Push the branch, and open one pull request into `dev` titled `chore(deps): update dependencies
(<date>)`, listing every update, the claims re-read, what changed, and what was run. Then:

```bash
gh pr checks <n> --watch --interval 60
```

Merge only when every check on the current head is `success` after dedupe, `build` included, and the
state is `MERGEABLE CLEAN`: `gh pr merge <n> --squash --match-head-commit <full sha>`.

A job cancelled by its timeout cannot be re-run with the session's token. Push a new commit (merge
`origin/dev` in) or ask the user to press "Re-run failed jobs".

After the merge, close each combined Dependabot pull request with a comment naming the merged one.

## 5. Report

The merged pull request and commit, each update with any claims that changed and what was done about
them, the pull requests closed, anything left open and why, and whether a changeset was added.

Dependabot reads `.github/dependabot.yml` from `main`, so a change to it takes effect only after the
next release.
